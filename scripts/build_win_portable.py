#!/usr/bin/env python3
"""
打包 Windows 绿色便携版可执行程序（FolioReader.exe）与 GitHub Releases 压缩包。
运行方式：python scripts/build_win_portable.py
"""

from __future__ import annotations

import shutil
import subprocess
import sys
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
BUILD_DIR = ROOT / "build"
DIST_DIR = ROOT / "dist"
RELEASE_DIR = ROOT / "release"
ICON_PATH = BUILD_DIR / "folio.ico"
VERSION = "v1.0.0"


def generate_app_icon(out_ico: Path) -> Path:
    """绘制「纸页 · Folio」专属双页暖陶红应用图标 (.ico)。"""
    out_ico.parent.mkdir(parents=True, exist_ok=True)
    size = 256
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # Warm cotton rounded square card
    d.rounded_rectangle((14, 14, 242, 242), radius=54, fill=(250, 244, 232, 255), outline=(166, 83, 54, 255), width=10)
    # Book hardcover shadow bar
    d.rounded_rectangle((46, 68, 210, 198), radius=14, fill=(91, 69, 52, 255))
    # Left & right open paper pages
    d.polygon([(56, 72), (126, 82), (126, 188), (56, 178)], fill=(253, 251, 246, 255), outline=(166, 83, 54, 255))
    d.polygon([(130, 82), (200, 72), (200, 178), (130, 188)], fill=(246, 235, 220, 255), outline=(166, 83, 54, 255))
    # Subtle coral sticky tab protruding on right edge
    d.rounded_rectangle((196, 102, 220, 126), radius=4, fill=(217, 107, 82, 255))
    # Decorative text lines
    for y in (100, 118, 136, 154):
        d.line([(70, y), (112, y + 4)], fill=(140, 118, 96, 190), width=4)
        d.line([(144, y + 4), (186, y)], fill=(140, 118, 96, 190), width=4)
    # Highlight strip on left page
    d.line([(70, 136), (112, 140)], fill=(244, 200, 66, 230), width=8)

    img.save(out_ico, format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
    print(f"Generated icon: {out_ico}")
    return out_ico


def build_exe() -> Path:
    generate_app_icon(ICON_PATH)
    spec_work = BUILD_DIR / "pyinstaller"
    spec_work.mkdir(parents=True, exist_ok=True)
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    # Bundle static/ directory cleanly into single portable exe
    add_data_sep = ";" if sys.platform.startswith("win") else ":"
    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--name",
        "FolioReader",
        "--icon",
        str(ICON_PATH),
        "--distpath",
        str(DIST_DIR),
        "--workpath",
        str(spec_work),
        "--specpath",
        str(BUILD_DIR),
        "--add-data",
        f"{ROOT / 'static'}{add_data_sep}static",
        str(ROOT / "server.py"),
    ]
    print("Running PyInstaller:", " ".join(cmd))
    subprocess.run(cmd, check=True, cwd=str(ROOT))
    exe_path = DIST_DIR / "FolioReader.exe"
    if not exe_path.exists():
        raise FileNotFoundError(f"Expected {exe_path} not found!")
    print(f"Built portable executable: {exe_path} ({exe_path.stat().st_size / (1024 * 1024):.2f} MB)")
    return exe_path


def package_release_zip(exe_path: Path) -> Path:
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    zip_path = RELEASE_DIR / f"FolioReader-{VERSION}-win64-portable.zip"

    usage_txt = (
        "=========================================================\n"
        "  纸页 · Folio（Windows 绿色便携版）使用说明\n"
        "=========================================================\n\n"
        "1. 双击 FolioReader.exe 即可启动，默认会自动打开你的浏览器。\n"
        "   （请保持弹出的黑色终端窗口开启，关闭窗口即安全退出阅读器。）\n\n"
        "2. 绿色免安装：你拖入的 EPUB / PDF / TXT / Markdown 电子书，以及所有\n"
        "   折角、荧光笔高亮、彩色贴签、页边批注与阅读热度，都会自动保存在\n"
        "   FolioReader.exe 同级目录的 library\\ 文件夹里。\n\n"
        "3. 换电脑时，只要把整个文件夹一起拷走，就能完整保留全部书籍与笔记。\n\n"
        "4. 常用快捷键：\n"
        "   - ← / → / 空格：翻页\n"
        "   - G：全书版面鸟瞰墙\n"
        "   - V：切换双页 / 单页模式（保持固定页码坐标不重排）\n"
        "   - M：目录、高亮、折角与笔记抽屉\n"
        "   - E：一键导出本书阅读笔记为 Markdown (.md)\n"
        "   - T：贴彩色边缘索引贴　|　N：写页边批注\n"
        "   - + / - / 0：等比放大 / 缩小 / 适应窗口\n"
    )

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.write(exe_path, arcname="FolioReader/FolioReader.exe")
        zf.writestr("FolioReader/使用说明.txt", usage_txt.encode("utf-8"))
        if (ROOT / "LICENSE").exists():
            zf.write(ROOT / "LICENSE", arcname="FolioReader/LICENSE")

    print(f"Packaged release zip: {zip_path} ({zip_path.stat().st_size / (1024 * 1024):.2f} MB)")
    return zip_path


def main() -> None:
    exe = build_exe()
    package_release_zip(exe)


if __name__ == "__main__":
    main()
