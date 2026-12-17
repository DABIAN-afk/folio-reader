@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 纸页 · Folio 纸质书阅读器...
python server.py --open
pause
