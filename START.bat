@echo off
title HashStamp local server
cd /d "%~dp0"

echo.
echo  HashStamp needs http://localhost (wallets block file://)
echo.

where py >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8765"
  echo  Serving at http://localhost:8765
  echo  Keep this window open. Press Ctrl+C to stop.
  echo.
  py -m http.server 8765
  goto :eof
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8765"
  echo  Serving at http://localhost:8765
  echo  Keep this window open. Press Ctrl+C to stop.
  echo.
  python -m http.server 8765
  goto :eof
)

where npx >nul 2>nul
if %errorlevel%==0 (
  start "" "http://localhost:8765"
  echo  Serving at http://localhost:8765
  echo.
  npx --yes serve -l 8765
  goto :eof
)

echo  Could not find Python or npx.
echo  Install Python, then run this file again.
pause
