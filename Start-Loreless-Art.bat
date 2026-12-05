@echo off
cd /d "%~dp0"
set "LORELESS_ART=1"
set "LORELESS_ART_QUALITY=balanced"
set "LORELESS_ART_UNLOAD_DM=1"
call "%~dp0Start-Loreless.bat"
