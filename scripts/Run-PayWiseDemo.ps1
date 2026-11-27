#requires -Version 5.1
[CmdletBinding()]
param(
    [ValidateRange(1024, 65535)][int]$WebPort = 9517,
    [ValidateRange(1024, 65535)][int]$ApiPort = 9518
)

$ErrorActionPreference = 'Stop'
$gh = (Get-Command gh -CommandType Application -ErrorAction Stop).Source
$pythonLauncher = (Get-Command py -CommandType Application -ErrorAction Stop).Source
$npm = (Get-Command npm.cmd -CommandType Application -ErrorAction Stop).Source
$node = (Get-Command node -CommandType Application -ErrorAction Stop).Source

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "A required command failed (exit code $LASTEXITCODE)." }
}

function Assert-PortAvailable([int]$Port) {
    $test = New-Object System.Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $Port)
    try { $test.Start() } finally { $test.Stop() }
}

if ($WebPort -eq $ApiPort) { throw 'Use different frontend and API ports.' }
Assert-PortAvailable $WebPort
Assert-PortAvailable $ApiPort
$homePath = [Environment]::GetFolderPath('LocalApplicationData')
if (-not $homePath) { throw 'Local AppData is unavailable.' }
$root = Join-Path $homePath ("PayWiseDemo\" + [Guid]::NewGuid().ToString('N'))
$checkout = Join-Path $root 'PayWise'
[void](New-Item -ItemType Directory -Path $root)
Invoke-Checked $gh @('repo', 'clone', 'kshitijsharmaaa/PayWise', $checkout, '--', '--branch', 'stabilization/paywise', '--single-branch')

$backend = Join-Path $checkout 'backend'
$frontend = Join-Path $checkout 'frontend'
$venv = Join-Path $root 'venv'
Invoke-Checked $pythonLauncher @('-3.12', '-m', 'venv', $venv)
$python = Join-Path $venv 'Scripts\python.exe'
Invoke-Checked $python @('-m', 'pip', 'install', '-r', (Join-Path $backend 'requirements.txt'))

# Explicit settings isolate the demo from any inherited database or SMTP configuration.
$demoSettings = @'
import os
os.environ["DEBUG"] = "true"
os.environ["ALLOWED_HOSTS"] = "127.0.0.1,localhost"
os.environ["EMAIL_HOST"] = ""
os.environ["EMAIL_PORT"] = "587"
os.environ["EMAIL_TIMEOUT"] = "10"
os.environ["DEFAULT_FROM_EMAIL"] = ""
os.environ.pop("SECRET_KEY", None)

from config.settings import *

DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
PASSWORD_RESET_EMAIL_CONFIGURED = False
FRONTEND_URL = "http://127.0.0.1:__WEB_PORT__"
CORS_ALLOWED_ORIGINS = [FRONTEND_URL]
'@
$demoSettings = $demoSettings.Replace('__WEB_PORT__', [string]$WebPort)
[IO.File]::WriteAllText((Join-Path $backend 'config\demo_local.py'), $demoSettings)
$seed = @'
from datetime import date
from secrets import token_urlsafe
from django.contrib.auth import get_user_model
from employees.models import Department, Designation, Employee

password = token_urlsafe(24)
users = get_user_model().objects
for username in ("demo_hr", "demo_approver"):
    users.create_user(username=username, password=password, is_staff=True)
employee = users.create_user(username="demo_employee", password=password, email="demo@example.test")
department = Department.objects.create(name="Demo Operations")
designation = Designation.objects.create(title="Demo Analyst", department=department)
Employee.objects.create(user=employee, employee_id="DEMO-001", first_name="Demo",
                        last_name="Employee", email="demo@example.test", department=department,
                        designation=designation, hire_date=date(2024, 1, 1),
                        date_of_birth=date(1995, 1, 1), address="Synthetic demo address")
print("Local demo accounts: demo_hr, demo_approver, demo_employee")
print("Local demo password: " + password)
'@

$apiProcess = $null
$webProcess = $null
$oldApi = [Environment]::GetEnvironmentVariable('VITE_API_BASE_URL', 'Process')
Push-Location $backend
try {
    Invoke-Checked $python @('manage.py', 'migrate', '--settings=config.demo_local', '--noinput')
    $seed | & $python manage.py shell --settings=config.demo_local
    if ($LASTEXITCODE -ne 0) { throw 'Could not create isolated demo accounts.' }

    Set-Location $frontend
    Invoke-Checked $npm @('ci')
    $env:VITE_API_BASE_URL = "http://127.0.0.1:$ApiPort/api"
    Invoke-Checked $npm @('run', 'build')

    $apiProcess = Start-Process $python -WorkingDirectory $backend -ArgumentList @(
        'manage.py', 'runserver', "127.0.0.1:$ApiPort", '--noreload', '--settings=config.demo_local'
    ) -PassThru
    $webProcess = Start-Process $node -WorkingDirectory $frontend -ArgumentList @(
        'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', $WebPort, '--strictPort'
    ) -PassThru

    $url = "http://127.0.0.1:$WebPort/"
    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        if ($apiProcess.HasExited -or $webProcess.HasExited) { throw 'A demo server stopped during startup.' }
        try {
            [void](Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2)
            $ready = $true
            break
        } catch { Start-Sleep -Seconds 1 }
    }
    if (-not $ready) { throw 'The demo server did not respond.' }
    Write-Host "Demo workspace: $root"
    Start-Process $url
    [void](Read-Host 'Press Enter to stop both demo servers')
} finally {
    foreach ($process in @($webProcess, $apiProcess)) {
        if ($null -ne $process -and -not $process.HasExited) {
            Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
        }
    }
    [Environment]::SetEnvironmentVariable('VITE_API_BASE_URL', $oldApi, 'Process')
    Pop-Location
}
