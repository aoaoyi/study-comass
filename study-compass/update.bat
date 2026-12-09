@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在更新 Study Compass（你的笔记和设置不会受影响）...
git pull --ff-only
if errorlevel 1 (
  echo.
  echo 更新没有成功。请确认已安装 Git，并且这个文件夹是用 git clone 下载的。
) else (
  echo.
  echo 更新完成。如果 Study Compass 正在运行，请退出后重新打开。
)
pause
