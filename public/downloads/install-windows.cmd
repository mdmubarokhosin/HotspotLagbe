@echo off
REM ============================================================
REM Hotspot Lagbe - Windows helper installer  
REM Runs on the OWNER'S Windows PC (not on the router).
REM It prepares a device config for your OpenWrt router/box:
REM   1. asks for claim code (shown in Owner App -> Add device)
REM   2. asks for model + mode
REM   3. writes hd-setup.env which setup.sh consumes on the router
REM After this, copy hd-setup.env + setup.sh to the router
REM (scp) and run:  sh setup.sh --model <model> --mode <mode>
REM ============================================================
setlocal enabledelayedexpansion
title Hotspot Lagbe Setup Helper

echo.
echo   Hotspot Lagbe - OpenWrt setup helper
echo   =================================
echo.

set /p CLAIM=Claim code (Owner App: Add device): 
set /p MODEL=Model slug (e.g. cudy_wr3000): 
set /p MODE=Mode (own-router / setup-box): 
if "%MODE%"=="" set MODE=own-router
set /p NAS=NAS ID (leave blank to auto-generate): 
if "%NAS%"=="" set NAS=HD-%RANDOM%%RANDOM%

set GATEWAY=portal.example.com
if not "%HD_API_BASE%"=="" set GATEWAY=%HD_API_BASE%

> hd-setup.env (
  echo HD_CLAIM_CODE=%CLAIM%
  echo HD_NAS_ID=%NAS%
  echo HD_GATEWAY_HOST=%GATEWAY%
  echo HD_API_BASE=%HD_API_BASE%
  echo HD_MODEL=%MODEL%
  echo HD_MODE=%MODE%
)

echo.
echo [ok] hd-setup.env written.
echo.
echo Next steps:
echo   1) Copy setup.sh + hd-setup.env to the router:
echo        scp setup.sh hd-setup.env root@192.168.1.1:/root/
echo   2) SSH into the router and run:
echo        cd /root ^&^& sh setup.sh --model %MODEL% --mode %MODE%
echo.
echo Test mode note: OTP and payments are simulated in this build.
echo.
pause
