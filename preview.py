import io
import json
import re
import sqlite3
from contextlib import closing
from PIL import Image, ImageOps
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

DATABASE = Path(__file__).resolve().parent / "references.sqlite3"
MAX_UPLOAD = 8 * 1024 * 1024


def save_reference(data, name, phone, notes, submission):
    with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as source:
        if source.width * source.height > 24_000_000:
            raise ValueError("Image too large")
        photo = ImageOps.exif_transpose(source).convert("RGB")
        photo.thumbnail((2400, 2400))
        photo.info.clear()
        output = io.BytesIO()
        photo.save(output, "WEBP", quality=90)
    with closing(sqlite3.connect(DATABASE)) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS submissions (
            id TEXT PRIMARY KEY, name TEXT, phone TEXT, notes TEXT,
            image BLOB NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )""")
        db.execute("INSERT INTO submissions(id,name,phone,notes,image) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
                   (submission, name, phone, notes, output.getvalue()))


class Boutique(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(Path(__file__).parent / "public"), **kwargs)

    def reply(self, status, message):
        payload = json.dumps({"message": message}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if self.path != "/api/references":
            return self.send_error(404)
        if self.headers.get("Origin") not in {"http://127.0.0.1:8000", "http://localhost:8000"}:
            return self.send_error(403)
        length = self.headers.get("Content-Length", "")
        if not re.fullmatch("[0-9]{1,8}", length) or int(length) > MAX_UPLOAD + 8192:
            return self.reply(413, "Choose an image up to 8 MB.")
        if self.headers.get_content_type() != "application/octet-stream":
            return self.reply(415, "Choose a JPEG, PNG or WebP image.")
        try:
            body = self.rfile.read(int(length))
            header, image = body.split(b"\n", 1)
            values = json.loads(header)
            name, phone, notes, key = (values[k].strip() for k in ("name","phone","notes","key"))
            if not (1 <= len(name) <= 80 and len(notes) <= 700 and re.fullmatch("[a-z0-9-]{36}", key)):
                raise ValueError
            if len(phone) > 24 or not re.fullmatch(r"[+0-9 ()-]+", phone) or not 7 <= len(re.sub(r"\D", "", phone)) <= 15:
                return self.reply(400, "Enter a valid contact number.")
            if len(image) > MAX_UPLOAD:
                return self.reply(413, "Choose an image up to 8 MB.")
            save_reference(image, name, phone, notes, key)
        except (ValueError, KeyError, AttributeError, TypeError, OSError, SyntaxError, Image.DecompressionBombError):
            return self.reply(400, "Check your details and choose a valid image up to 24 megapixels.")
        except sqlite3.Error:
            return self.reply(503, "Could not save your reference. Please try again.")
        self.reply(201, "Your design reference has been saved. Thank you!")

    def send_head(self):
        if urlsplit(self.path).path.rstrip("/") in {"", "/collection", "/services", "/about", "/contact"}:
            self.path = "/index.html"
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

if __name__ == "__main__":
    from studio import run
    run()

