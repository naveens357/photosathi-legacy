<#
  Opens the built proposal in Word, sets the Harvard - Anglia reference
  style, updates every field (citations, bibliography, captions, contents
  and figure and table lists), saves the .docx and exports the PDF beside it.

  Word has to do this step: only Word can format CITATION and BIBLIOGRAPHY
  fields in its own reference style and work out page numbers.
  install-harvard-style.ps1 must have been run once on this computer,
  because Microsoft 365 Word no longer offers Harvard - Anglia without it.

  Usage:
      powershell -File update-fields.ps1 <proposal.docx> [<proposal.pdf>]
#>
param(
  [Parameter(Mandatory = $true)][string]$Docx,
  [string]$Pdf = [IO.Path]::ChangeExtension($Docx, ".pdf")
)
$ErrorActionPreference = "Stop"
$Docx = (Resolve-Path $Docx).Path
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open($Docx, $false, $false)
  # Word saves this choice in the document, so it stays Harvard when the
  # file is opened and edited later.
  $doc.Bibliography.BibliographyStyle = "Harvard - Anglia"
  # Two passes: the first fills citations, the bibliography and caption
  # numbers, which move text between pages, and the second puts the final
  # page numbers into the contents and the figure and table lists.
  for ($pass = 1; $pass -le 2; $pass++) {
    $doc.Fields.Update() | Out-Null
    foreach ($toc in $doc.TablesOfContents) { $toc.Update() | Out-Null }
    foreach ($tof in $doc.TablesOfFigures) { $tof.Update() | Out-Null }
  }
  Write-Output ("style: " + $doc.Bibliography.BibliographyStyle)
  Write-Output ("sources in Word's source manager: " + $doc.Bibliography.Sources.Count)
  $doc.Save()
  # 17 = wdExportFormatPDF
  $doc.ExportAsFixedFormat($Pdf, 17)
  $doc.Close($false)
  Write-Output "updated $Docx"
  Write-Output "exported $Pdf"
}
finally {
  $word.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
