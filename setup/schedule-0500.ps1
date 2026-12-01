# 공장 새벽 시작 (2026-12-01): 단지·실거래 05:00, 단지 상세 04:30, 단지·실거래도 절전 중 깨워 실행.
# 되돌리기: -Revert (07:30 / 07:00, 깨우기 끔). 코드 쪽 시각(scripts/daily/core.mjs 등)도 같이 되돌려야 맞습니다.
#   powershell -ExecutionPolicy Bypass -File setup\schedule-0500.ps1 [-Revert]
param([switch]$Revert)
$market = if ($Revert) { '07:30' } else { '05:00' }
$detail = if ($Revert) { '07:00' } else { '04:30' }
foreach ($x in @(@{ Name = 'Market Daily'; At = $market; Wake = -not $Revert }, @{ Name = 'Detail Daily 7am'; At = $detail; Wake = $true })) {
  $t = Get-ScheduledTask -TaskPath '\LineAuction\' -TaskName $x.Name
  # 로그인 트리거는 그대로 두고 매일 트리거의 시각만 바꿉니다.
  $triggers = @($t.Triggers | ForEach-Object { if ($_.CimClass.CimClassName -eq 'MSFT_TaskDailyTrigger') { New-ScheduledTaskTrigger -Daily -At $x.At } else { $_ } })
  $s = $t.Settings; $s.WakeToRun = $x.Wake
  Set-ScheduledTask -TaskPath '\LineAuction\' -TaskName $x.Name -Trigger $triggers -Settings $s | Out-Null
  $i = Get-ScheduledTask -TaskPath '\LineAuction\' -TaskName $x.Name
  "{0}: 매일 {1}, 깨워 실행 {2}, 다음 실행 {3}" -f $x.Name, $x.At, $i.Settings.WakeToRun, ($i | Get-ScheduledTaskInfo).NextRunTime
}
