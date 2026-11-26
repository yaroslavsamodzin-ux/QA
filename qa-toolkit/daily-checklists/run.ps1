# Щоденний прогін: qa-checklist на нові задачі типу Test з мого фільтра Jira.
# Запускається планувальником (register-task.ps1), можна й руками: powershell -File run.ps1

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$here    = Split-Path -Parent $MyInvocation.MyCommand.Path
$repo    = Resolve-Path (Join-Path $here '..\..')
$logDir  = Join-Path $here 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log     = Join-Path $logDir ("{0:yyyy-MM-dd_HHmm}.log" -f (Get-Date))
$prompt  = Get-Content -Raw -Encoding UTF8 (Join-Path $here 'prompt.md')

# Тільки потрібні тулзи; все інше в -p відхиляється автоматично.
# readonly-guard hook діє і тут — запис у Jira/GitLab заблокований так само, як у звичайній сесії.
$tools = @(
  'mcp__claude-in-chrome',
  'Read', 'Glob', 'Grep', 'Write', 'Edit',
  'Skill', 'ToolSearch', 'PushNotification',  # Artifact у -p недоступний (26.11.2026)
  # Єдина дозволена shell-команда: перенесення завершеної папки в tasks/_done/
  'Bash(powershell.exe -NoProfile -ExecutionPolicy Bypass -File qa-toolkit/daily-checklists/archive-task.ps1 *)'
) -join ','

Set-Location $repo
"=== $(Get-Date -Format s) старт ===" | Out-File -FilePath $log -Encoding utf8

# Hook-и Claude Code на Windows виконуються через Git Bash. Без нього $CLAUDE_PROJECT_DIR у
# команді readonly-guard не розкривається, hook падає і (fail-closed) блокує всі тулзи Chrome.
# Git тут стоїть у D:\Git, а не в Program Files, тому шлях задаємо явно.
if (-not $env:CLAUDE_CODE_GIT_BASH_PATH) { $env:CLAUDE_CODE_GIT_BASH_PATH = 'D:\Git\bin\bash.exe' }

# У Windows PowerShell 5.1 з 'Stop' перший же рядок stderr від claude (попередження, нотатка
# про оновлення) стає NativeCommandError і вбиває скрипт мовчки: у лозі лише «старт», результат 1.
# Тому на час виклику — 'Continue', а будь-який виняток пишемо в лог.
$ErrorActionPreference = 'Continue'
try {
  $prompt | & claude -p --chrome `
    --permission-mode acceptEdits `
    --allowedTools $tools `
    2>&1 | ForEach-Object { "$_" } | Out-File -FilePath $log -Append -Encoding utf8
  $code = $LASTEXITCODE
} catch {
  "!!! виняток: $($_.Exception.GetType().FullName): $($_.Exception.Message)" | Out-File -FilePath $log -Append -Encoding utf8
  $code = 'exception'
}
$ErrorActionPreference = 'Stop'

"=== $(Get-Date -Format s) кінець, exit $code ===" | Out-File -FilePath $log -Append -Encoding utf8

# Логи старші за 30 днів прибираємо
Get-ChildItem $logDir -Filter *.log | Where-Object LastWriteTime -lt (Get-Date).AddDays(-30) | Remove-Item
