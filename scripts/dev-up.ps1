<#
.SYNOPSIS
    Starts everything needed to test the project: the local Hardhat node, the contract deploy and
    the web client - each in its own window, in the right order.

.DESCRIPTION
    Replaces the three terminals from the README. The deploy has to wait for the node to answer,
    so the script polls the RPC endpoint instead of guessing a delay, and it runs the deploy in
    this window so the contract address and any error are visible straight away.

    A freshly started node means a clean chain (presentation requirement 5). The users' keys in
    the browser can stay; "Forget all users" in the client's "User keys" panel gives new ones.

.PARAMETER Install
    Run `npm ci` in contracts/ and client/ before starting. Needed only the first time, or after
    package-lock.json changes.

.PARAMETER RpcPort
    Port of the local node. Default 8545.

.EXAMPLE
    .\scripts\dev-up.ps1 -Install
#>
[CmdletBinding()]
param(
    [switch]$Install,
    [int]$RpcPort = 8545
)

$ErrorActionPreference = "Stop"

$root      = Split-Path -Parent $PSScriptRoot
$contracts = Join-Path $root "contracts"
$client    = Join-Path $root "client"
$rpcUrl    = "http://127.0.0.1:$RpcPort"

# the same PowerShell that is running this script (powershell.exe or pwsh.exe)
$shell = (Get-Process -Id $PID).Path
if (-not $shell) { $shell = "powershell" }

function Start-Window([string]$Title, [string]$Directory, [string]$Command) {
    $dir = $Directory.Replace("'", "''")
    Start-Process $shell -ArgumentList @(
        "-NoExit",
        "-Command",
        "`$Host.UI.RawUI.WindowTitle = '$Title'; Set-Location '$dir'; $Command"
    ) | Out-Null
}

function Test-Rpc([int]$TimeoutSec = 2) {
    $body = '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
    try {
        $r = Invoke-RestMethod -Uri $rpcUrl -Method Post -ContentType "application/json" `
                               -Body $body -TimeoutSec $TimeoutSec
        if ($r.result) { return [Convert]::ToInt32($r.result, 16) }
    } catch { }
    return $null
}

function Wait-ForRpc([int]$TimeoutSec = 90) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        $chainId = Test-Rpc
        if ($chainId) { return $chainId }
        Start-Sleep -Milliseconds 700
    }
    throw "The node did not answer at $rpcUrl within $TimeoutSec s. Check its window for errors."
}

# ---------------------------------------------------------------------------

if ($Install) {
    Write-Host "Installing dependencies (npm ci)..." -ForegroundColor Cyan
    Push-Location $contracts; npm ci; Pop-Location
    Push-Location $client;    npm ci; Pop-Location
}

# 1. local blockchain -------------------------------------------------------
if (Test-Rpc) {
    Write-Host "A node is already answering at $rpcUrl - reusing it." -ForegroundColor Yellow
    Write-Host "For a clean chain close that window first, then run this script again." -ForegroundColor Yellow
} else {
    Write-Host "1/3 starting the Hardhat node..." -ForegroundColor Cyan
    Start-Window -Title "Hardhat node" -Directory $contracts -Command "npm run node"
}

$chainId = Wait-ForRpc
Write-Host "    node ready at $rpcUrl (chain $chainId)" -ForegroundColor Green

# 2. deploy -----------------------------------------------------------------
Write-Host "2/3 deploying the contract..." -ForegroundColor Cyan
Push-Location $contracts
try { npm run deploy:local } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw "Deploy failed - see the output above." }

# 3. client -----------------------------------------------------------------
Write-Host "3/3 starting the client..." -ForegroundColor Cyan
Start-Window -Title "Client" -Directory $client -Command "npm run dev"

Write-Host ""
Write-Host "Ready. Open http://localhost:5173" -ForegroundColor Green
Write-Host "In the client (organizer tab): 'User keys (R7)' -> Create user (name + password) -> 'Act as <name>'."
Write-Host "Stop everything by closing the 'Hardhat node' and 'Client' windows."
