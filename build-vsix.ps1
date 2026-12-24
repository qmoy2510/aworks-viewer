# 설치 파일(.vsix)을 만든다. Node.js가 없어도 된다.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$utf8 = New-Object System.Text.UTF8Encoding($false)
$info = [System.IO.File]::ReadAllText("$PSScriptRoot\package.json", $utf8) | ConvertFrom-Json
$escape = { param($text) [System.Security.SecurityElement]::Escape($text) }

$manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="$($info.name)" Version="$($info.version)" Publisher="$($info.publisher)" />
    <DisplayName>$(& $escape $info.displayName)</DisplayName>
    <Description xml:space="preserve">$(& $escape $info.description)</Description>
    <Categories>$($info.categories -join ',')</Categories>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="$(& $escape $info.engines.vscode)" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
  </Assets>
</PackageManifest>
"@
$contentTypes = '<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json" /><Default Extension=".js" ContentType="application/javascript" /><Default Extension=".css" ContentType="text/css" /><Default Extension=".svg" ContentType="image/svg+xml" /><Default Extension=".md" ContentType="text/markdown" /><Default Extension=".vsixmanifest" ContentType="text/xml" /></Types>'

$output = "$PSScriptRoot\$($info.name)-$($info.version).vsix"
if (Test-Path $output) { Remove-Item $output }
$zip = [System.IO.Compression.ZipFile]::Open($output, 'Create')
try {
	$parts = [ordered]@{ '[Content_Types].xml' = $utf8.GetBytes($contentTypes); 'extension.vsixmanifest' = $utf8.GetBytes($manifest) }
	$folderFiles = Get-ChildItem "$PSScriptRoot\src", "$PSScriptRoot\media", "$PSScriptRoot\syntaxes" -File | ForEach-Object { "$($_.Directory.Name)/$($_.Name)" }
	foreach ($file in @('package.json', 'README.md', 'extension.js') + $folderFiles) {
		$parts["extension/$file"] = [System.IO.File]::ReadAllBytes("$PSScriptRoot\$file")
	}
	foreach ($name in $parts.Keys) {
		$stream = $zip.CreateEntry($name).Open()
		$stream.Write($parts[$name], 0, $parts[$name].Length)
		$stream.Dispose()
	}
} finally {
	$zip.Dispose()
}
Write-Host "만든 파일 : $output"
