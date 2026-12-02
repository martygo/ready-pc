# Prints the PC specs needed by the compatibility calculator, as JSON.
# Written for Windows PowerShell 5.1+. It only reads specs and sends nothing itself.
# The one file it removes is the temporary dxdiag report that it creates.
$ErrorActionPreference = 'Stop'
$warnings = New-Object System.Collections.ArrayList

# If one reading fails, keep going and report it as unknown (null).
function Read-Safe([string]$Name, [scriptblock]$Block) {
    try { & $Block }
    catch { [void]$warnings.Add("$Name could not be read: $($_.Exception.Message)"); $null }
}

# "128 MB" -> 128
function ConvertTo-MB([string]$Text) {
    if ($Text -match '^\s*(\d+)\s*MB') { [int]$Matches[1] } else { $null }
}

$cpu = Read-Safe 'cpu' {
    $p = @(Get-CimInstance Win32_Processor)[0]
    [ordered]@{ name = $p.Name.Trim(); cores = [int]$p.NumberOfCores; threads = [int]$p.NumberOfLogicalProcessors }
}

# Installed memory. "Usable" memory is a bit lower and could fail a requirement unfairly.
$ramGB = Read-Safe 'ram' {
    $bytes = (Get-CimInstance Win32_PhysicalMemory | Measure-Object Capacity -Sum).Sum
    if (-not $bytes) { throw 'no memory modules reported' }
    [math]::Round($bytes / 1GB, 1)
}

$os = Read-Safe 'os' {
    $o = Get-CimInstance Win32_OperatingSystem
    [ordered]@{ name = $o.Caption.Trim(); build = [int]$o.BuildNumber; arch = $o.OSArchitecture }
}

$disks = Read-Safe 'disks' {
    Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object {
        [ordered]@{ drive = $_.DeviceID; freeGB = [math]::Floor($_.FreeSpace / 1GB) }
    }
}

# dxdiag gives the DirectX version, feature levels and dedicated video memory.
$dx = Read-Safe 'dxdiag' {
    $file = Join-Path ([IO.Path]::GetTempPath()) ("specs-" + [guid]::NewGuid() + ".xml")
    try {
        # /whql:off skips the driver signature check, which can go online
        $proc = Start-Process dxdiag.exe -ArgumentList "/whql:off /x `"$file`"" -PassThru
        if (-not $proc.WaitForExit(90000)) { throw 'timed out after 90 seconds' }
        [xml]$report = Get-Content -LiteralPath $file -Raw
        [ordered]@{
            version = $report.DxDiag.SystemInformation.DirectXVersion
            gpus    = @($report.DxDiag.DisplayDevices.DisplayDevice | ForEach-Object {
                [ordered]@{
                    name            = $_.CardName
                    dedicatedVramMB = ConvertTo-MB $_.DedicatedMemory
                    featureLevels   = @("$($_.FeatureLevels)" -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
                }
            })
        }
    }
    finally {
        # The full report has private details, such as the computer name.
        if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
    }
}

$gpus = @()
$dxVersion = $null
if ($dx) { $gpus = @($dx.gpus); $dxVersion = $dx.version }
if ($gpus.Count -eq 0) {
    # Fallback: names only
    $gpus = @(Read-Safe 'gpu' {
        Get-CimInstance Win32_VideoController | ForEach-Object {
            [ordered]@{ name = $_.Name; dedicatedVramMB = $null; featureLevels = @() }
        }
    } | Where-Object { $_ })
}

[ordered]@{
    cpu      = $cpu
    gpus     = @($gpus)
    ramGB    = $ramGB
    os       = $os
    directX  = $dxVersion
    disks    = @($disks | Where-Object { $_ })
    warnings = @($warnings)
} | ConvertTo-Json -Depth 5
