@echo off
setlocal
cd /d "%~dp0"

echo [1/4] Creando entorno virtual Python (.venv)...
if not exist ".venv\Scripts\python.exe" (
    python -m venv .venv
)

echo [2/4] Instalando dependencias Python...
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" -m pip install -r requirements.txt

echo [3/4] Instalando dependencias y compilando frontend React...
pushd frontend
call npm install
call npm run build
popd

echo [4/4] Compilando ejecutable NitroWebPDF.exe...
set "CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if exist "%CSC%" (
    "%CSC%" /nologo /target:winexe /out:"NitroWebPDF.exe" /win32icon:"app_icon.ico" /reference:System.Windows.Forms.dll /reference:System.Net.dll "Launcher.cs"
    echo Compilacion completa: NitroWebPDF.exe listo.
) else (
    echo No se encontro csc.exe; puedes iniciar el programa con Abrir_EditorPDF.bat o python server.py.
)

echo.
echo Instalacion finalizada. Haz doble clic en NitroWebPDF.exe para abrir la aplicacion.
pause
