from pathlib import Path
import json,shutil,re
src=Path("public")
dist=Path("docs")
root="/Arunachalam-Haute-Couture/"
api="https://qtwjszcmlwbetgabxxnu.supabase.co/functions/v1/studio"
(dist/"images").mkdir(exist_ok=True,parents=True)
(dist/".nojekyll").touch()
def write(name,s):
    (dist/name).parent.mkdir(parents=True,exist_ok=True)
    (dist/name).write_text(s,encoding="utf8")

def static(file):
    s=(src/file).read_text(encoding="utf-8-sig")
    for route in ["about","contact","services","collection"]:
        s=s.replace('href="/'+route,'href="'+root+route+'/')
    s=s.replace('href="/"','href="'+root+'"')
    for asset in ["images/","site.js","admin.js","curtain.js","style.css","admin.css"]:
        s=s.replace("/"+asset,root+asset)
    return s

for file in ["style.css","admin.css","curtain.js"]: write(file,static(file))
html=static("index.html").replace('location.pathname === "/"','location.pathname === "'+root+'"').replace('<script defer src="/catalog.js"></script>','')
for route in ["","collection/","services/","contact/","about/"]:
    write(route+"index.html",html)
write("admin/index.html",static("admin.html"))
admin=static("admin.js")
a=admin.index("  const r=await fetch")
b=admin.index("  if(!r.ok)",a)
admin=admin[:a]+'''  const headers={"Content-Type":"application/json"};
  const token=sessionStorage.getItem("studio");
  if(token)headers["x-studio"]=token;
  if(body && !route)body.version=data.version;
  const r=await fetch("'''+api+'''/admin"+route,{headers,method:body?"POST":"GET",body:JSON.stringify(body)});
  const result=await r.json();
  if(result.token)sessionStorage.setItem("studio",result.token);
  if(r.status===401||route==="/logout"){sessionStorage.removeItem("studio");signedOut()}
'''+admin[b:]
admin=admin.replace('function url(id){','function url(id){\n  if(id.startsWith("https://"))return id;').replace('inbox?"/api/admin/"+item.id','inbox?item.url')
write("admin.js",admin)
site=static("site.js")
site=site.replace("location.pathname.replaceAll",f"location.pathname.slice({len(root)}).replaceAll").replace("link.pathname.slice(1)",f'link.pathname.slice({len(root)}).replaceAll("/", "")')
site=site.replace('const image = name => ','const image = name => name.startsWith("https://") ? name : ').replace('/api/references',api+'/references')
site=site.replace('const catalog = window.catalog;', 'const catalog = await catalogRequest;')
write("site.js",'''(async()=>{
const catalogRequest=fetch("'''+api+'''/catalog",{signal:AbortSignal.timeout(6000)}).then(r=>{
  if(!r.ok) throw Error("Catalog unavailable");
  return r.json();
}).catch(()=>fetch("'''+root+'''catalog.json").then(r=>r.json()));
'''+site+'''
})().catch(()=>{document.querySelector("main").textContent="Unable to load the studio. Please refresh the page."});
''')
seed=json.loads((Path("catalog.json") if Path("catalog.json").exists() else dist/"catalog.json").read_text(encoding="utf8"))
write("catalog.json",json.dumps(seed,indent=2))
files={"boutique-logo.png","silk.webp"}
for section in ["images","collection","services"]:
    for item in seed[section]:
        for key in ["photo","logo"]:
            if item.get(key) and not item[key].startswith("https://"): files.add(item[key]+".webp")
for name in files:
    assert re.fullmatch(r"[a-zA-Z0-9-]+\.(webp|png)",name)
    if (src/"images"/name).exists(): shutil.copyfile(src/"images"/name,dist/"images"/name)
    assert (dist/"images"/name).exists()
print(len(files),"public assets")
