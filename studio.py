import base64, secrets, time, threading, os
from http.cookies import SimpleCookie
from preview import Boutique, DATABASE, Image, ImageOps, io, json, closing, sqlite3, Path, urlsplit, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parent
STATE = ROOT / 'catalog.json'
SECRET = Path.home() / '.arunachalam-admin.txt'
lock = threading.Lock()
sessions, attempts = {}, []

def catalog():
    data=json.loads((STATE if STATE.exists() else ROOT/'defaults.json').read_text('utf8'))

    data.setdefault('categories',['Gowns','Blouses','Sarees','Dresses','Kidswear'])
    return data

def persist(data):
    temp=STATE.with_suffix('.tmp')
    temp.write_text(json.dumps(data,indent=2),encoding='utf8')
    temp.replace(STATE)
    return data

def upload(value, logo=False, cutout=False):
    data = base64.b64decode(value, validate=True)
    if len(data)>8388608:
        raise ValueError
    with Image.open(io.BytesIO(data), formats=['PNG','JPEG','WEBP']) as src:
        if src.width*src.height>24000000:
            raise ValueError
        im=ImageOps.exif_transpose(src).convert('RGBA')
        if cutout:
            if not im.getbbox() or im.getchannel('A').getextrema()[0]>0:
                raise ValueError
            im=im.crop(im.getbbox())
        im.thumbnail((400,400) if logo else (2400,2400))
        im.info.clear()
        key='media-'+secrets.token_hex(16)
        im.save(ROOT/'public'/'images'/(key+'.webp'),quality=91)
        return key

def update(payload):
    data=catalog()
    group=payload['group']
    if group=='categories':
        names=data['categories']
        old=payload.get('old')
        if old is not None and old not in names: raise ValueError
        if payload['action']=='delete':
            if len(names)<2 or old not in names: raise ValueError
            target=payload.get('target')
            for piece in data['collection']:
                if piece['detail']==old:
                    if target not in names or target==old: raise ValueError
                    piece['detail']=target
            names.remove(old)
        elif payload['action']=='save':
            name=' '.join(payload['name'].split())
            if not 1<=len(name)<=40 or name.casefold() in {'all pieces','featured pieces'}: raise ValueError
            if any(n!=old and n.casefold()==name.casefold() for n in names): raise ValueError
            if old is None: names.append(name)
            else:
                names[names.index(old)]=name
                for piece in data['collection']:
                    if piece['detail']==old: piece['detail']=name
        else: raise ValueError
        return persist(data)
    if group not in ('collection','services'): raise ValueError
    items=data[group]
    key=payload.get('id')
    item=next((x for x in items if x['id']==key),None)
    if item is None:
        if key or payload.get('action')!='save':
            raise ValueError
        item={'id':secrets.token_hex(12)}
        items.append(item)
    action=payload.get('action')
    if action=='delete' and len(items)>1:
        items.remove(item)
    elif action in ('up','down'):
        i=items.index(item)
        j=i+(1 if action=='down' else -1)
        while group=='collection' and 0<=j<len(items) and items[j]['detail']!=item['detail']:
            j+=1 if action=='down' else -1
        if 0<=j<len(items):
            items[i],items[j]=items[j],items[i]
    elif action=='save':
        for field in ['name','detail']:
            text=payload[field].strip()
            if not 0<len(text)<=(80 if field=='name' else 200): raise ValueError
            item[field]=text
        if group=='collection' and item['detail'] not in data['categories']:
            raise ValueError
        if payload.get('photo'):
            item['photo']=upload(payload['photo'],cutout='occasion' in item)
            if group=='services': item['room']=''
        if group=='services':
            if payload.get('clear'): item.pop('logo',None)
            if payload.get('logo'): item['logo']=upload(payload['logo'],True)
            if not item.get('photo') and item.get('logo'):
                item['photo']=item.pop('logo')
                item['room']='symbol'
        if not item.get('photo'): raise ValueError
    else:
        raise ValueError
    return persist(data)

class Studio(Boutique):
    def end_headers(self):
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Cache-Control','no-store')
        super().end_headers()

    def send_data(self,data,mime='application/json'):
        if not isinstance(data,bytes): data=json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        if self.command!='HEAD': self.wfile.write(data)

    def token(self):
        cookie=SimpleCookie(self.headers.get('Cookie',''))
        return cookie['studio'].value if 'studio' in cookie else ''

    def authorized(self):
        return sessions.get(self.token(),0)>time.time()

    def send_head(self):
        path=urlsplit(self.path).path.rstrip('/')
        if path=='/admin': self.path='/admin.html'
        if path=='/catalog.js':
            return self.send_data(('window.catalog='+json.dumps(catalog())+';').encode(),'application/javascript')
        if path.startswith('/api/admin'):
            if not self.authorized(): return self.reply(401,'Sign in to continue.')
            if path=='/api/admin': return self.send_data(catalog())
            if not DATABASE.exists(): return self.send_data([])
            with closing(sqlite3.connect(DATABASE)) as db:
                db.row_factory=sqlite3.Row
                if path=='/api/admin/inbox':
                    return self.send_data([dict(r) for r in db.execute('SELECT id,name,phone,notes,created_at FROM submissions ORDER BY created_at DESC')])
                row=db.execute('SELECT image FROM submissions WHERE id=?',(path.split('/')[-1],)).fetchone()
                if row: return self.send_data(row[0],'image/webp')
            return self.send_error(404)
        return super().send_head()

    def do_POST(self):
        if self.path=='/api/references': return super().do_POST()
        if self.headers.get('Origin') not in {'http://127.0.0.1:8000','http://localhost:8000'} or self.headers.get_content_type()!='application/json':
            return self.send_error(403)
        try:
            login=self.path=='/api/admin/login'
            if not login and not self.authorized(): return self.reply(401,'Sign in again.')
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=(2048 if login else 23000000): return self.reply(413,'File too large.')
            payload=json.loads(self.rfile.read(size))
            with lock:
                if login:
                    now=time.time()
                    attempts[:]=[t for t in attempts if now-t<60]
                    if len(attempts)>=8: return self.reply(429,'Try again in a minute.')
                    if not secrets.compare_digest(SECRET.read_bytes().strip(),payload['password'].encode()):
                        attempts.append(now)
                        return self.reply(403,'Incorrect password.')
                    token=secrets.token_urlsafe(32)
                    sessions[token]=now+28800
                    self.send_response(204)
                    self.send_header('Set-Cookie',f'studio={token}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=28800')
                    return self.end_headers()
                if self.path=='/api/admin/logout':
                    sessions.pop(self.token(),None)
                    return self.reply(200,'Signed out.')
                if self.path=='/api/admin':
                    return self.send_data(update(payload))
                return self.send_error(404)
        except (KeyError,TypeError,ValueError,AttributeError,SyntaxError,OSError,Image.DecompressionBombError):
            self.reply(400,'Check all fields and images. Use JPEG, PNG or WebP up to 8 MB and 24 MP. Mannequins need transparent backgrounds.')

def run():
    if not SECRET.exists():
        with SECRET.open('x') as f: f.write(secrets.token_urlsafe(18))
    ThreadingHTTPServer(('127.0.0.1',8000),Studio).serve_forever()
