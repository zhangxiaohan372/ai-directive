$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$tempFile = 'C:\Users\zxh\AppData\Local\Temp\shot_home_aligned_dark.png'
$destFile = 'D:\studySpace\ai-directive\docs\screenshots\01_home_library_dark.png'
$artifactFile = 'C:\Users\zxh\.gemini\antigravity\brain\e6c39cba-78f7-40f2-8f4d-f0a36a37020e\screenshots\01_home_library_dark.png'

& $chrome --headless --no-sandbox "--screenshot=$tempFile" --window-size=1440,1100 --virtual-time-budget=3000 "http://localhost:5173/?theme=dark" | Out-Null
if (Test-Path $tempFile) {
  Copy-Item $tempFile $destFile -Force
  Copy-Item $tempFile $artifactFile -Force
  Write-Host "Success: $destFile"
} else {
  Write-Host "Failed to capture"
}
