$ErrorActionPreference='Stop'
$origin='http://127.0.0.1:4181'
$token=(Get-Content -LiteralPath (Join-Path $PSScriptRoot '../../.samples/management-token.txt') -Raw).Trim()
$reply=Invoke-RestMethod -Uri "$origin/local-launch" -Method Post -ContentType 'application/json' -Headers @{Origin=$origin;Authorization="Bearer $token"} -Body '{}' -MaximumRedirection 0
if($reply.code -notmatch '^[A-Za-z0-9_-]{43}$'){throw 'Studio did not issue a launch code.'}
Start-Process "$origin/#open=$($reply.code)"
