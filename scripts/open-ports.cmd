@echo off
rem Lets a phone on the same private Wi-Fi reach the API (4000) and the mobile app server (8081).
rem Windows asks for administrator approval. To undo: Remove-NetFirewallRule -DisplayName "Cleaning Plan"
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -Command "if (-not (Get-NetFirewallRule -DisplayName 'Cleaning Plan' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -DisplayName 'Cleaning Plan' -Direction Inbound -Protocol TCP -LocalPort 4000,8081 -Action Allow -Profile Private | Out-Null }; Get-NetFirewallRule -DisplayName 'Cleaning Plan' | Format-Table DisplayName, Enabled, Profile, Action; Get-NetConnectionProfile | Format-Table Name, NetworkCategory"
echo If NetworkCategory says Public, change this Wi-Fi to Private in Windows settings.
pause
