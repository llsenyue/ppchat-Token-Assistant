$ErrorActionPreference = "Stop"

Write-Host "Installing dependencies..." -ForegroundColor Cyan
npm install | Out-Null

Write-Host "Packaging for win32 x64..." -ForegroundColor Cyan
npx electron-packager . ppchat-token --platform=win32 --arch=x64 --out=dist --overwrite --icon=icon.ico

Write-Host "Done. Output in dist/ppchat-token-win32-x64/" -ForegroundColor Green
