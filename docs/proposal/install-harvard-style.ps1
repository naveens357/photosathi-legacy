<#
  Makes Word's Harvard - Anglia reference style selectable again.

  Microsoft 365 Word still ships HarvardAnglia2008OfficeOnline.xsl, but it
  no longer lists it under References > Style, and its automation interface
  refuses it. Word only offers styles whose file answers the newer
  "OfficeStyleKey" question, which this old file does not. This script
  copies Word's own Harvard file to HarvardAngliaKeyed.xsl in the user's
  Word style folder and adds that one answer. The referencing rules in the
  file are not changed.

  Run once per computer, then restart Word. Remove the copied file to undo.

  Usage:
      powershell -File install-harvard-style.ps1
#>
$ErrorActionPreference = "Stop"
$dir = Join-Path $env:APPDATA "Microsoft\Bibliography\Style"
$src = Join-Path $dir "HarvardAnglia2008OfficeOnline.xsl"
if (-not (Test-Path $src)) {
  $src = Join-Path ${env:ProgramFiles} "Microsoft Office\root\Office16\Bibliography\Style\HarvardAnglia2008OfficeOnline.xsl"
}
$dst = Join-Path $dir "HarvardAngliaKeyed.xsl"
$xsl = [IO.File]::ReadAllText($src)
$pattern = '(<xsl:when test="b:Version">\s*<xsl:text>[^<]*</xsl:text>\s*</xsl:when>)'
if ($xsl -notmatch $pattern) { throw "Unexpected style file layout: $src" }
$key = "`n`t`t`t<xsl:when test=""b:OfficeStyleKey"">`n`t`t`t`t<xsl:text>Harvard - Anglia</xsl:text>`n`t`t`t</xsl:when>"
$out = [regex]::Replace($xsl, $pattern, '$1' + $key, 1)
New-Item -ItemType Directory -Force -Path $dir | Out-Null
[IO.File]::WriteAllText($dst, $out, (New-Object Text.UTF8Encoding($false)))
Write-Output "installed $dst"
