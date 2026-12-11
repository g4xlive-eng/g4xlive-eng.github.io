@echo off
cd /d "%~dp0"
if not exist "out\index.html" (
  echo Build output is missing. Run pnpm install and pnpm build first.
  pause
  exit /b 1
)
set "ICMF_NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
where node >nul 2>nul
if %errorlevel% equ 0 (
  node serve.mjs
) else (
  if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" (
    "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" serve.mjs
  ) else (
    echo Install Node.js LTS, then run this file again.
  )
)
pause
