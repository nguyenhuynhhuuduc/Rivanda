function Test-TcpEndpoint {
  param(
    [Parameter(Mandatory = $true)][string]$Address,
    [Parameter(Mandatory = $true)][int]$Port,
    [int]$TimeoutMs = 1500
  )
  $client = New-Object System.Net.Sockets.TcpClient
  $pending = $null
  try {
    $pending = $client.BeginConnect($Address, $Port, $null, $null)
    if (-not $pending.AsyncWaitHandle.WaitOne($TimeoutMs)) { return $false }
    $client.EndConnect($pending)
    return $client.Connected
  } catch {
    return $false
  } finally {
    if ($null -ne $pending) { $pending.AsyncWaitHandle.Dispose() }
    $client.Dispose()
  }
}
