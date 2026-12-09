@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Creates "Study Compass" shortcuts on the desktop and in the Start menu.
rem They start the app without a console window and open it in its own window.
set "PYW="
for /f "delims=" %%i in ('where pythonw 2^>nul') do if not defined PYW set "PYW=%%i"
if not defined PYW for /f "delims=" %%i in ('where pyw 2^>nul') do if not defined PYW set "PYW=%%i"
if not defined PYW (
  echo Python was not found. Install Python 3.9+ from https://www.python.org and tick "Add python.exe to PATH".
  echo 没有找到 Python。请先安装 Python 3.9 以上版本，安装时勾选 "Add python.exe to PATH"。
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "foreach ($dir in @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'))) {" ^
  "  $s = $ws.CreateShortcut((Join-Path $dir 'Study Compass.lnk'));" ^
  "  $s.TargetPath = '%PYW%';" ^
  "  $s.Arguments = '\"%~dp0server.py\" --app';" ^
  "  $s.WorkingDirectory = '%~dp0';" ^
  "  $s.IconLocation = '%~dp0web\icons\app.ico';" ^
  "  $s.Description = 'Study Compass';" ^
  "  $s.Save() }"
echo.
echo Done! Double-click "Study Compass" on your desktop to open it.
echo 完成！双击桌面上的 Study Compass 图标就能打开。
pause
