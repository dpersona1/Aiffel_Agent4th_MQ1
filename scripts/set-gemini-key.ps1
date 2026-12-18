# Gemini API 키를 Windows 사용자 환경변수(GEMINI_API_KEY)에 저장합니다. (디자인 작업용, 이 컴퓨터에만)
# 사용법: ① 이 스크립트를 먼저 실행 → ② Google AI Studio에서 키 옆 "복사" 버튼 누르기
#         스크립트가 클립보드를 2분 동안 지켜보다가 키가 들어오면 저장하고 클립보드를 비웁니다.
# 키는 화면·파일·명령 기록(history)에 남기지 않습니다.

function Find-Key {
    $raw = Get-Clipboard -Raw
    if (-not $raw) { return $null }
    # 줄바꿈·이름 같은 글자가 같이 붙어 와도 키 모양(AQ. 또는 AIza로 시작)인 덩어리만 고른다
    return ($raw -split '\s+' | Where-Object { $_ -match '^(AQ\.|AIza)[A-Za-z0-9._\-]{20,}$' } | Select-Object -First 1)
}

$key = Find-Key
if (-not $key) {
    Write-Host "이제 Google AI Studio에서 키 옆의 복사 버튼을 눌러 주세요. (2분 동안 기다려요)" -ForegroundColor Cyan
    for ($i = 0; $i -lt 120 -and -not $key; $i++) {
        Start-Sleep -Seconds 1
        $key = Find-Key
    }
}

if (-not $key) {
    Write-Host "키를 찾지 못했어요. 이 명령을 다시 실행한 뒤 복사 버튼을 눌러 주세요." -ForegroundColor Yellow
    exit 1
}

$head = $key.Substring(0, 3)
[Environment]::SetEnvironmentVariable("GEMINI_API_KEY", $key, "User")
$key = $null
Set-Clipboard -Value " "
Write-Host ("저장했어요! (시작 글자: " + $head + "…) 클립보드도 비웠어요. Claude 앱을 완전히 껐다 켜야 새 키가 적용돼요.") -ForegroundColor Green
