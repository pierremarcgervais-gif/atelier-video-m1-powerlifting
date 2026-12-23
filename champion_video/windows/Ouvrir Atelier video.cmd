@rem SPDX-FileCopyrightText: 2026 pierremarcgervais-gif
@rem SPDX-License-Identifier: GPL-3.0-only
@echo off
setlocal
cd /d "%~dp0"
title Atelier video - M1
".runtime\python\python.exe" -m champion_video --port 51841
if errorlevel 1 pause
endlocal
