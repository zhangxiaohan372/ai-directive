$targets = @(
  @{ url='http://localhost:5173/?theme=dark'; name='01_home_library_dark.png'; size='1440,900' },
  @{ url='http://localhost:5173/?theme=light'; name='01_home_library_light.png'; size='1440,900' },
  @{ url='http://localhost:5173/?theme=dark#study-materials-section'; name='01_home_library_cards_scrolled.png'; size='1440,1200' },
  @{ url='http://localhost:5173/?login=1&theme=dark'; name='02_student_login.png'; size='1440,900' },
  @{ url='http://localhost:5173/study?theme=light'; name='03_study_quiz_dual_page.png'; size='1440,900' },
  @{ url='http://localhost:5173/study?theme=light&verified=1'; name='03_study_quiz_light.png'; size='1440,900' },
  @{ url='http://localhost:5173/study?theme=dark'; name='03_study_quiz_dpr125.png'; size='1440,900'; dpr='1.25' },
  @{ url='http://localhost:5173/study?theme=dark'; name='03_study_quiz_dpr150.png'; size='1440,900'; dpr='1.5' },
  @{ url='http://localhost:5173/analytics?theme=dark'; name='04_mastery_analytics.png'; size='1440,900' },
  @{ url='http://localhost:5173/analytics?theme=light'; name='04_mastery_analytics_light.png'; size='1440,900' },
  @{ url='http://localhost:5173/studio?theme=dark'; name='05_material_extract_studio.png'; size='1440,900' },
  @{ url='http://localhost:5173/study?drawer=sheet&theme=dark'; name='06_answer_sheet_drawer.png'; size='1440,900' },
  @{ url='http://localhost:5173/study?drawer=tree&theme=dark'; name='07_knowledge_tree_drawer.png'; size='1440,900' }
)

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$tempDir = 'C:\Users\zxh\AppData\Local\Temp'
$destDir = 'D:\studySpace\ai-directive\docs\screenshots'
$artifactDir = 'C:\Users\zxh\.gemini\antigravity\brain\e6c39cba-78f7-40f2-8f4d-f0a36a37020e\screenshots'

if (!(Test-Path $destDir)) {
  New-Item -ItemType Directory -Path $destDir -Force | Out-Null
}
if (!(Test-Path $artifactDir)) {
  New-Item -ItemType Directory -Path $artifactDir -Force | Out-Null
}

foreach ($t in $targets) {
  $tempFile = Join-Path $tempDir ('shot_' + $t.name)
  $destFile = Join-Path $destDir $t.name
  $artifactFile = Join-Path $artifactDir $t.name
  $winSize = if ($t.size) { $t.size } else { '1440,900' }
  $dprArg = if ($t.dpr) { "--force-device-scale-factor=$($t.dpr)" } else { "" }

  Write-Host "Capturing $($t.name) (size: $winSize, dpr: $($t.dpr))..."
  if ($dprArg) {
    & $chrome --headless --no-sandbox --screenshot="$tempFile" --window-size="$winSize" $dprArg --virtual-time-budget=3000 "$($t.url)" | Out-Null
  } else {
    & $chrome --headless --no-sandbox --screenshot="$tempFile" --window-size="$winSize" --virtual-time-budget=3000 "$($t.url)" | Out-Null
  }

  if (Test-Path $tempFile) {
    Copy-Item $tempFile $destFile -Force
    Copy-Item $tempFile $artifactFile -Force
    $sz = (Get-Item $destFile).Length
    Write-Host "  -> Saved: $destFile ($sz bytes)"
  } else {
    Write-Host "  -> Failed: $($t.name)"
  }
}
