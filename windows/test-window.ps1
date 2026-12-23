# CI: installs the shortcuts, opens the app from one, closes the window and checks that the server stops too.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\install.ps1" -NoOpen
if ($LASTEXITCODE) { throw 'install failed' }
$link = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Game Gallery.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
"$($s.TargetPath) $($s.Arguments)"
function Alive { try { (Invoke-RestMethod http://127.0.0.1:8765/api/version -TimeoutSec 3).version } catch { $null } }
$app = Start-Process $s.TargetPath $s.Arguments -PassThru
foreach ($i in 1..60) { if (Alive) { break }; Start-Sleep .5 }
if (-not (Alive)) { throw 'server did not start' }
Start-Sleep 20
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$img = New-Object Drawing.Bitmap $b.Width, $b.Height
[Drawing.Graphics]::FromImage($img).CopyFromScreen(0, 0, 0, 0, $img.Size)
$img.Save("$root\window.png")
$m = New-Object IO.MemoryStream; $img.Save($m, [Drawing.Imaging.ImageFormat]::Jpeg)
$t = [Convert]::ToBase64String($m.ToArray()); for ($i = 0; $i -lt $t.Length; $i += 4000) { "IMG:" + $t.Substring($i, [Math]::Min(4000, $t.Length - $i)) }
$edge = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*GameGallery*' -and $_.CommandLine -notlike '*--type=*' }
if (-not $edge) { throw 'app window did not open' }
$w = Get-Process -Id $edge.ProcessId
"window: $($w.MainWindowTitle) handle $($w.MainWindowHandle)"
if ($w.MainWindowHandle -eq 0) { throw 'no window' }
[void]$w.CloseMainWindow()
if (-not $app.WaitForExit(40000)) { throw 'launcher kept running after the window closed' }
Start-Sleep 1
if (Alive) { throw 'server kept running' }
'closed cleanly'
