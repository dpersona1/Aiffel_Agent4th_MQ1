# Render API 키를 Windows 사용자 환경변수(RENDER_API_KEY)에 저장합니다.
# 키는 화면에 보이지 않게 입력받고, 파일이나 기록(history)에 남기지 않습니다.
# .mcp.json 의 Render MCP 는 이 환경변수를 읽어서 씁니다.

$secure = Read-Host -Prompt "Render API 키를 붙여넣고 Enter (화면에 안 보여요)" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr).Trim()
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if (-not $key.StartsWith("rnd_")) {
    Write-Host "키가 rnd_ 로 시작하지 않아요. 다시 복사해서 실행해 주세요." -ForegroundColor Yellow
    exit 1
}

[Environment]::SetEnvironmentVariable("RENDER_API_KEY", $key, "User")
$key = $null
Write-Host "저장했어요! Claude 앱을 완전히 껐다 켜야 새 키가 적용돼요." -ForegroundColor Green
