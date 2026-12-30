# 在真的 Windows 上装好客户端，跑游戏自带的测试并截图：tests/windows.ps1 <安装包文件夹> <输出文件夹>
param($bundle, $out)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
New-Item -ItemType Directory -Force $out | Out-Null
$out = (Resolve-Path $out).Path; $data = Join-Path $out 'data'; $script:bad = 0
function Ok($name, $v, $x = '') { if (-not $v) { $script:bad++ }; Write-Host "$(if ($v) { 'PASS' } else { 'FAIL' }) $name $x" }
function Shot($name) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object Drawing.Bitmap $b.Width, $b.Height
  [Drawing.Graphics]::FromImage($i).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); $i.Save("$out/$name.png")
}
function Run($name, $a, $sec) {
  $p = Start-Process $exe -ArgumentList (@('--data', "`"$data`"") + $a) -PassThru -RedirectStandardOutput "$out/$name.txt" -RedirectStandardError "$out/$name.err.txt"
  $null = $p.Handle; $done = $p.WaitForExit($sec * 1000)
  if (-not $done) { Shot $name; taskkill /PID $p.Id /T /F | Out-Null }
  Get-Content "$out/$name.txt", "$out/$name.err.txt" -Encoding utf8 | Write-Host
  $done -and $p.ExitCode -eq 0
}
# GitHub 的机器没有显卡，画面全靠处理器算，慢很多。所以测试用的那份游戏锁在最低画质，时间放宽到 8 倍；检查的内容不变
$slow = Join-Path $out 'slow/night-workshop'; New-Item -ItemType Directory -Force (Split-Path $slow) | Out-Null; Copy-Item -Recurse games/night-workshop $slow
$j = Get-Content "$slow/game.json" -Raw -Encoding utf8 | ConvertFrom-Json
foreach ($t in $j.tests) {
  $t.timeout *= 8; $t.query += '&quality=low'
  $js = Get-Content "$slow/$($t.file)" -Raw -Encoding utf8
  $js = [regex]::Replace($js, '(?<=, )\d+(?=, \x27)', { param($m) [string](8 * [int]$m.Value) })
  $js = [regex]::Replace($js, '(?<=t\.wait\()[\d.]+(?=\))', { param($m) [string](8 * [double]$m.Value) })
  [IO.File]::WriteAllText("$slow/$($t.file)", $js)
}
[IO.File]::WriteAllText("$slow/game.json", ($j | ConvertTo-Json -Depth 20))
foreach ($g in @($slow, 'tests/fixtures/probe')) {
  Push-Location $g; 7z a -tzip -bso0 "$out/$(Split-Path $g -Leaf).gamepack" * ; Pop-Location
}
$setup = Get-ChildItem $bundle -Recurse -Filter *-setup.exe | Select-Object -First 1
$p = Start-Process $setup.FullName -ArgumentList '/S' -PassThru -Wait; Ok '静默安装' ($p.ExitCode -eq 0) $setup.Name
$exe = "$env:LOCALAPPDATA/Wishfield/wishfield.exe"; Ok '装到了用户文件夹' (Test-Path $exe)
foreach ($g in 'night-workshop', 'probe') { Ok "安装游戏 $g" (Run "install-$g" @('--install', "`"$out/$g.gamepack`"") 60) }
Ok '探针游戏的测试' (Run 'test-probe' @('--mute', '--test', 'probe') 90)
Ok '《深夜工坊》自带的测试' (Run 'test-night-workshop' @('--mute', '--test', 'night-workshop') 1500)
foreach ($s in @(@('library', @('--mute'), 15), @('playing', @('--mute', '--play', 'night-workshop'), 120))) {
  $p = Start-Process $exe -ArgumentList (@('--data', "`"$data`"") + $s[1]) -PassThru; Start-Sleep $s[2]; Shot $s[0]
  Ok "$($s[0])：还开着" (-not $p.HasExited)
  $r = try { Invoke-WebRequest http://127.0.0.1:4330/ -TimeoutSec 5 } catch { $null }
  Ok "$($s[0])：手机页打得开" ($r.StatusCode -eq 200 -and $r.Content.Contains('<title>Wishfield</title>'))
  $null = $p.CloseMainWindow(); Ok "$($s[0])：关窗口就退出" ($p.WaitForExit(10000)); if (-not $p.HasExited) { taskkill /PID $p.Id /T /F | Out-Null }
}
Remove-Item -Recurse -Force $data, "$out/slow", "$out/*.gamepack" -ErrorAction SilentlyContinue
$u = Get-ChildItem "$env:LOCALAPPDATA/Wishfield" -Filter uninstall.exe; $p = Start-Process $u.FullName -ArgumentList '/S' -PassThru -Wait; Start-Sleep 5; Ok '卸载干净' (-not (Test-Path $exe))
if ($script:bad) { Write-Host "$($script:bad) 项没过"; exit 1 } else { Write-Host '全部通过' }
