@echo off
echo Deteniendo servidor de NitroWeb PDF Pro...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*d:\EditorPDF*server.py*' -or $_.CommandLine -like '*server.py*' -and $_.ExecutablePath -like '*EditorPDF*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"
echo Listo.
timeout /t 2 >nul
