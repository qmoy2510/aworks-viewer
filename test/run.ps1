# 시험을 실행한다. Node.js가 없어도 되도록 VS Code에 들어 있는 Node로 돌린다.
# -UI : 실제 VS Code를 띄우는 화면 시험까지 실행, -Folder : 화면 시험에 쓸 프로젝트 폴더 (빈 값이면 가상 프로젝트)
param([switch]$UI, [string]$Folder)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$places = @("$env:LOCALAPPDATA\Programs\Microsoft VS Code\Code.exe", "$env:ProgramFiles\Microsoft VS Code\Code.exe")
$command = Get-Command code -ErrorAction SilentlyContinue
if ($command) { $places += Join-Path (Split-Path (Split-Path $command.Source)) 'Code.exe' }
$code = $places | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $code) { throw 'VS Code를 찾을 수 없습니다.' }

$env:ELECTRON_RUN_AS_NODE = '1'
$failed = 0
# 창이 있는 프로그램은 끝날 때까지 기다리지 않으므로, 출력을 넘겨받아 기다린다.
& $code "$PSScriptRoot\parser.test.js" | Out-Host
if ($LASTEXITCODE -ne 0) { $failed++ }
if ($UI) {
	# 지난 시험의 폴더를 지운다. 시험이 끝난 직후에는 로그 파일이 잡혀 있어 다 지워지지 않는다.
	Get-ChildItem $env:TEMP -Directory -Filter 'aworks-viewer-ui-*' | Remove-Item -Recurse -Force -Confirm:$false -ErrorAction SilentlyContinue
	$output = "$env:TEMP\aworks-viewer-ui-$(Get-Date -Format yyyyMMdd_HHmmss)"
	New-Item -ItemType Directory $output | Out-Null
	$arguments = @("$PSScriptRoot\ui.test.js", $output) + @($Folder | Where-Object { $_ })
	& $code $arguments | Out-Host
	if ($LASTEXITCODE -ne 0) { $failed++ }
	Get-ChildItem $output -Directory | Remove-Item -Recurse -Force -Confirm:$false -ErrorAction SilentlyContinue
}
Remove-Item Env:ELECTRON_RUN_AS_NODE
exit $failed
