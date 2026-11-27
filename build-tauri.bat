@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Dong goi ung dung ClSend Tauri v2 (.exe sieu nhe ~3-8MB)
color 0A

echo ======================================================================
echo       CLSEND - DONG GOI WINDOWS (.EXE) BANG TAURI V2 SIEU NHE
echo ======================================================================
echo.

echo [1/4] Dang kiem tra Node.js...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] Khong tim thay Node.js! Vui long cai dat tai: https://nodejs.org/
    goto END
)
echo [OK] Da tim thay Node.js.

echo.
echo [2/4] Dang kiem tra Rust & Cargo...
where cargo >nul 2>nul
if %errorlevel% neq 0 (
    if exist "%USERPROFILE%\.cargo\bin\cargo.exe" (
        set "PATH=%PATH%;%USERPROFILE%\.cargo\bin"
    ) else (
        echo [LOI] Chua cai dat Rust (Cargo) tren may!
        echo Chay lenh sau trong PowerShell de cai Rust nhanh:
        echo   winget install Rustlang.Rustup
        echo Hoac tai tai: https://rustup.rs/
        goto END
    )
)
echo [OK] Da tim thay Rust/Cargo.

echo.
echo [3/4] Dang cai dat thu vien npm...
call npm install
if %errorlevel% neq 0 (
    echo [LOI] npm install that bai.
    goto END
)

echo.
echo [4/4] Dang dong goi ClSend bang Tauri v2 (npm run tauri:build)...
call npm run tauri:build
if %errorlevel% neq 0 (
    echo [LOI] Dong goi Tauri v2 that bai. Hay kiem tra lai WebView2 / Visual Studio C++ Build Tools.
    goto END
)

if exist "src-tauri\target\release\clsend.exe" (
    if not exist "src-tauri\target\release\bundle\portable" mkdir "src-tauri\target\release\bundle\portable"
    copy /Y "src-tauri\target\release\clsend.exe" "src-tauri\target\release\bundle\portable\ClSend-Portable.exe" >nul
)

echo.
echo ======================================================================
echo   THANH CONG! FILE .EXE SIEU NHE DA SAN SANG!
echo ======================================================================
echo - Ban chay ngay khong can cai (Portable): src-tauri\target\release\bundle\portable\ClSend-Portable.exe
echo - Ban cai dat (NSIS / MSI):             src-tauri\target\release\bundle\
if exist "src-tauri\target\release\bundle" (
    start "" "%~dp0src-tauri\target\release\bundle"
)

:END
echo.
pause >nul
