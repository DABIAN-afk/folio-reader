#!/usr/bin/env python3
"""
纸页 · Folio — 本地纸质书空间记忆阅读器服务
零第三方依赖，仅使用 Python 3 标准库。
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import socket
import sys
import threading
import time
import urllib.parse
import uuid
import webbrowser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

IS_FROZEN = getattr(sys, "frozen", False)
if IS_FROZEN:
    # PyInstaller 单文件便携版：静态资源在临时解压包内，书库持久化在 .exe 同级目录 library/
    BUNDLE_DIR = Path(getattr(sys, "_MEIPASS", Path(sys.executable).resolve().parent))
    APP_HOME = Path(sys.executable).resolve().parent
else:
    BUNDLE_DIR = Path(__file__).resolve().parent
    APP_HOME = BUNDLE_DIR

BASE_DIR = APP_HOME
STATIC_DIR = BUNDLE_DIR / "static"
LIBRARY_DIR = APP_HOME / "library"
FILES_DIR = LIBRARY_DIR / "files"
META_DIR = LIBRARY_DIR / "meta"
INDEX_FILE = LIBRARY_DIR / "index.json"

BOOK_ID_RE = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
ALLOWED_FORMATS = {"epub", "pdf", "txt", "md", "markdown"}
DATA_LOCK = threading.Lock()

EXTRA_MIME_TYPES = {
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".wasm": "application/wasm",
    ".epub": "application/epub+zip",
    ".pdf": "application/pdf",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
}


def ensure_dirs() -> None:
    FILES_DIR.mkdir(parents=True, exist_ok=True)
    META_DIR.mkdir(parents=True, exist_ok=True)
    if not INDEX_FILE.exists():
        atomic_write_json(INDEX_FILE, {"books": []})


def atomic_write_json(path: Path, data: dict) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def read_index() -> dict:
    ensure_dirs()
    try:
        return json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {"books": []}


def read_meta(book_id: str) -> dict | None:
    path = META_DIR / f"{book_id}.json"
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def default_meta(book_id: str, title: str, author: str, fmt: str, filename: str) -> dict:
    now = int(time.time() * 1000)
    return {
        "id": book_id,
        "title": title,
        "author": author,
        "format": fmt,
        "filename": filename,
        "createdAt": now,
        "lastOpenedAt": now,
        "currentPage": 1,
        "totalPages": 0,
        "layoutLocked": True,
        "layout": {
            "preset": "classic",
            "pageWidth": 480,
            "pageHeight": 660,
            "fontSize": 16,
            "lineHeight": 1.85,
            "fontFamily": "yahei",
        },
        "dogEars": [],
        "stickyTabs": [],
        "highlights": [],
        "marginNotes": [],
        "pageHeat": {},
    }


class FolioRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:
        # Keep terminal concise while showing errors
        if args and isinstance(args[1], str) and not args[1].startswith(("2", "3")):
            super().log_message(format, *args)

    def guess_type(self, path: str) -> str:
        ext = Path(path).suffix.lower()
        if ext in EXTRA_MIME_TYPES:
            return EXTRA_MIME_TYPES[ext]
        mime, _ = mimetypes.guess_type(path)
        return mime or "application/octet-stream"

    def end_headers(self) -> None:
        # 本地单机服务禁用缓存，确保样式与脚本更新后按 F5 立即生效
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, payload: dict | list, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_error_json(self, message: str, status: int = HTTPStatus.BAD_REQUEST) -> None:
        self._send_json({"error": message}, status=status)

    def _parse_api_path(self) -> list[str]:
        parsed = urllib.parse.urlparse(self.path)
        return [p for p in parsed.path.split("/") if p]

    def do_GET(self) -> None:
        parts = self._parse_api_path()
        if parts and parts[0] == "api":
            self._handle_api_get(parts)
            return
        super().do_GET()

    def do_POST(self) -> None:
        parts = self._parse_api_path()
        if parts and parts[0] == "api":
            self._handle_api_post(parts)
            return
        self._send_error_json("Not found", HTTPStatus.NOT_FOUND)

    def do_PUT(self) -> None:
        parts = self._parse_api_path()
        if parts and parts[0] == "api":
            self._handle_api_put(parts)
            return
        self._send_error_json("Not found", HTTPStatus.NOT_FOUND)

    def do_DELETE(self) -> None:
        parts = self._parse_api_path()
        if parts and parts[0] == "api":
            self._handle_api_delete(parts)
            return
        self._send_error_json("Not found", HTTPStatus.NOT_FOUND)

    def _handle_api_get(self, parts: list[str]) -> None:
        # GET /api/health
        if parts == ["api", "health"]:
            self._send_json({"ok": True, "app": "folio-paper-reader"})
            return

        # GET /api/books
        if parts == ["api", "books"]:
            with DATA_LOCK:
                idx = read_index()
                books = []
                for entry in idx.get("books", []):
                    bid = entry.get("id", "")
                    meta = read_meta(bid) if BOOK_ID_RE.match(bid) else None
                    merged = dict(entry)
                    if meta:
                        merged["currentPage"] = meta.get("currentPage", 1)
                        merged["totalPages"] = meta.get("totalPages", 0)
                        merged["lastOpenedAt"] = meta.get("lastOpenedAt", entry.get("createdAt", 0))
                        merged["layoutLocked"] = meta.get("layoutLocked", True)
                        merged["highlightCount"] = len(meta.get("highlights", []))
                        merged["tabCount"] = len(meta.get("stickyTabs", []))
                        merged["dogEarCount"] = len(meta.get("dogEars", []))
                        merged["noteCount"] = len(meta.get("marginNotes", []))
                    books.append(merged)
                books.sort(key=lambda b: b.get("lastOpenedAt", 0), reverse=True)
            self._send_json({"books": books})
            return

        # GET /api/books/<id>/meta
        if len(parts) == 4 and parts[1] == "books" and parts[3] == "meta":
            book_id = parts[2]
            if not BOOK_ID_RE.match(book_id):
                self._send_error_json("Invalid book id", HTTPStatus.BAD_REQUEST)
                return
            with DATA_LOCK:
                meta = read_meta(book_id)
            if meta is None:
                self._send_error_json("Book metadata not found", HTTPStatus.NOT_FOUND)
                return
            self._send_json(meta)
            return

        # GET /api/books/<id>/file
        if len(parts) == 4 and parts[1] == "books" and parts[3] == "file":
            book_id = parts[2]
            if not BOOK_ID_RE.match(book_id):
                self._send_error_json("Invalid book id", HTTPStatus.BAD_REQUEST)
                return
            with DATA_LOCK:
                idx = read_index()
                entry = next((b for b in idx.get("books", []) if b.get("id") == book_id), None)
            if not entry or not entry.get("storedFile"):
                self._send_error_json("Book file not found", HTTPStatus.NOT_FOUND)
                return
            file_path = FILES_DIR / Path(entry["storedFile"]).name
            if not file_path.exists():
                self._send_error_json("Stored file missing on disk", HTTPStatus.NOT_FOUND)
                return
            data = file_path.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", self.guess_type(str(file_path)))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        self._send_error_json("API endpoint not found", HTTPStatus.NOT_FOUND)

    def _handle_api_post(self, parts: list[str]) -> None:
        # POST /api/books/upload
        if parts == ["api", "books", "upload"]:
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self._send_error_json("Invalid Content-Length")
                return
            if content_length <= 0 or content_length > 250 * 1024 * 1024:
                self._send_error_json("File empty or exceeds 250MB limit")
                return

            raw_filename = urllib.parse.unquote(self.headers.get("X-Filename", "untitled.txt"))
            title = urllib.parse.unquote(self.headers.get("X-Title", "")) or Path(raw_filename).stem
            author = urllib.parse.unquote(self.headers.get("X-Author", "")) or "未知作者"
            fmt = (self.headers.get("X-Format", "") or Path(raw_filename).suffix.lstrip(".")).lower()
            if fmt == "markdown":
                fmt = "md"
            if fmt not in ALLOWED_FORMATS:
                self._send_error_json(f"Unsupported format: {fmt}")
                return

            cover_hue = self.headers.get("X-Cover-Hue", "28")
            body = self.rfile.read(content_length)

            book_id = f"bk_{uuid.uuid4().hex[:12]}"
            stored_name = f"{book_id}.{fmt}"
            now = int(time.time() * 1000)

            with DATA_LOCK:
                ensure_dirs()
                (FILES_DIR / stored_name).write_bytes(body)
                meta = default_meta(book_id, title, author, fmt, raw_filename)
                meta["coverHue"] = cover_hue
                meta["fileSize"] = len(body)
                atomic_write_json(META_DIR / f"{book_id}.json", meta)

                idx = read_index()
                entry = {
                    "id": book_id,
                    "title": title,
                    "author": author,
                    "format": fmt,
                    "filename": raw_filename,
                    "storedFile": stored_name,
                    "fileSize": len(body),
                    "coverHue": cover_hue,
                    "createdAt": now,
                    "lastOpenedAt": now,
                    "currentPage": 1,
                    "totalPages": 0,
                    "layoutLocked": True,
                }
                idx.setdefault("books", []).insert(0, entry)
                atomic_write_json(INDEX_FILE, idx)

            self._send_json({"book": entry, "meta": meta}, status=HTTPStatus.CREATED)
            return

        self._send_error_json("API endpoint not found", HTTPStatus.NOT_FOUND)

    def _handle_api_put(self, parts: list[str]) -> None:
        # PUT /api/books/<id>/meta
        if len(parts) == 4 and parts[1] == "books" and parts[3] == "meta":
            book_id = parts[2]
            if not BOOK_ID_RE.match(book_id):
                self._send_error_json("Invalid book id")
                return
            try:
                content_length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(content_length).decode("utf-8"))
                if not isinstance(payload, dict):
                    raise ValueError("Expected JSON object")
            except Exception as exc:
                self._send_error_json(f"Invalid JSON body: {exc}")
                return

            with DATA_LOCK:
                ensure_dirs()
                existing = read_meta(book_id) or {"id": book_id}
                existing.update(payload)
                existing["id"] = book_id
                atomic_write_json(META_DIR / f"{book_id}.json", existing)

                # Sync summary into index.json if this book is in the library index
                idx = read_index()
                changed = False
                for entry in idx.get("books", []):
                    if entry.get("id") == book_id:
                        for key in ("title", "author", "currentPage", "totalPages", "lastOpenedAt", "layoutLocked"):
                            if key in existing:
                                entry[key] = existing[key]
                        changed = True
                        break
                if changed:
                    atomic_write_json(INDEX_FILE, idx)

            self._send_json({"ok": True, "meta": existing})
            return

        self._send_error_json("API endpoint not found", HTTPStatus.NOT_FOUND)

    def _handle_api_delete(self, parts: list[str]) -> None:
        # DELETE /api/books/<id>
        if len(parts) == 3 and parts[1] == "books":
            book_id = parts[2]
            if not BOOK_ID_RE.match(book_id):
                self._send_error_json("Invalid book id")
                return
            with DATA_LOCK:
                idx = read_index()
                kept = []
                removed = None
                for entry in idx.get("books", []):
                    if entry.get("id") == book_id:
                        removed = entry
                    else:
                        kept.append(entry)
                if not removed:
                    self._send_error_json("Book not found", HTTPStatus.NOT_FOUND)
                    return
                idx["books"] = kept
                atomic_write_json(INDEX_FILE, idx)

                stored = removed.get("storedFile")
                if stored:
                    fp = FILES_DIR / Path(stored).name
                    if fp.exists():
                        fp.unlink(missing_ok=True)
                mp = META_DIR / f"{book_id}.json"
                if mp.exists():
                    mp.unlink(missing_ok=True)

            self._send_json({"ok": True, "deleted": book_id})
            return

        self._send_error_json("API endpoint not found", HTTPStatus.NOT_FOUND)


def find_open_port(host: str, preferred_port: int) -> int:
    for port in range(preferred_port, preferred_port + 20):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    return preferred_port


def main() -> None:
    parser = argparse.ArgumentParser(description="纸页 · Folio 本地阅读器服务")
    parser.add_argument("--host", default="127.0.0.1", help="监听地址 (默认 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="监听端口 (默认 8765)")
    parser.add_argument("--open", action="store_true", help="启动后自动打开默认浏览器")
    parser.add_argument("--no-open", action="store_true", help="启动后不自动打开浏览器")
    args = parser.parse_args()

    ensure_dirs()
    port = find_open_port(args.host, args.port)
    url = f"http://{args.host}:{port}"

    server = ThreadingHTTPServer((args.host, port), FolioRequestHandler)
    print("=" * 56)
    print("  纸页 · Folio — 模拟纸质书空间记忆阅读器")
    print("=" * 56)
    print(f"  访问地址：{url}")
    print(f"  本地书库：{LIBRARY_DIR}")
    print("  保持此窗口运行即可持续阅读，按 Ctrl+C 或关闭窗口退出。")
    print("=" * 56)

    should_open = (args.open or IS_FROZEN) and not args.no_open
    if should_open:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n正在关闭服务...")
        server.server_close()


if __name__ == "__main__":
    main()
