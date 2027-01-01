# Runs one composed .jsx file inside an Adobe app over COM and prints its result.
# Started by src/windows/transport.mjs with Windows PowerShell 5.1. All values come
# in as parameters, so nothing user-controlled is ever part of the command text.
#
#   stdout  the script's return value, as UTF-8 bytes
#   stderr  on failure: ADOBE_MCP_COM_ERROR <connect|run> 0x<HRESULT> <message>
param(
  [Parameter(Mandatory = $true)][string]$ProgId,
  [Parameter(Mandatory = $true)][string]$Loader,
  [Parameter(Mandatory = $true)][string]$ScriptPath,
  [ValidateSet('DoJavaScript', 'DoScript')][string]$Method = 'DoJavaScript',
  [ValidateRange(0, 600)][int]$BusySeconds = 20
)
$ErrorActionPreference = 'Stop'

# Write bytes straight to the pipes: changing [Console]::OutputEncoding fails without a console window.
function Write-Utf8([System.IO.Stream]$Stream, [string]$Text) {
  $bytes = (New-Object System.Text.UTF8Encoding $false).GetBytes($Text)
  $Stream.Write($bytes, 0, $bytes.Length)
  $Stream.Flush()
}

function Get-RootException($Exception) {
  while ($Exception.InnerException) { $Exception = $Exception.InnerException }
  return $Exception
}

function Stop-WithError([string]$Stage, $Exception) {
  $root = Get-RootException $Exception
  $text = 'ADOBE_MCP_COM_ERROR {0} 0x{1:X8} {2}' -f $Stage, $root.HResult, $root.Message
  Write-Utf8 ([Console]::OpenStandardError()) $text
  exit 1
}

# "Call rejected" means the app was busy and did NOT run the script, so a retry is safe.
$busyCodes = @('80010001', '8001010A')
$clock = [System.Diagnostics.Stopwatch]::StartNew()
function Invoke-WhenReady([scriptblock]$Action) {
  while ($true) {
    try { return (& $Action) }
    catch {
      $code = '{0:X8}' -f (Get-RootException $_.Exception).HResult
      if (($busyCodes -notcontains $code) -or ($clock.Elapsed.TotalSeconds -ge $BusySeconds)) { throw }
      Start-Sleep -Milliseconds 250
    }
  }
}

try {
  $app = Invoke-WhenReady { [Activator]::CreateInstance([Type]::GetTypeFromProgID($ProgId, $true)) }
} catch { Stop-WithError 'connect' $_.Exception }

try {
  # The apps only accept a real object[] holding a plain .NET string.
  $scriptArgs = New-Object 'object[]' 1
  $scriptArgs[0] = $ScriptPath.PSObject.BaseObject
  if ($Method -eq 'DoScript') {
    # InDesign. Called by reflection because PowerShell's own call hides script errors behind a
    # NullReferenceException. 1246973031 = ScriptLanguage.JAVASCRIPT.
    $callArgs = New-Object 'object[]' 3
    $callArgs[0] = $Loader.PSObject.BaseObject
    $callArgs[1] = [int]1246973031
    # Unwrapped: InDesign reads PowerShell's own wrapper around the array as "nothing".
    $callArgs[2] = $scriptArgs.PSObject.BaseObject
    $invoke = [Reflection.BindingFlags]::InvokeMethod
    $result = Invoke-WhenReady { [__ComObject].InvokeMember('DoScript', $invoke, $null, $app, $callArgs) }
  } else {
    # Illustrator and Photoshop. 1 = never show the ExtendScript debugger.
    $result = Invoke-WhenReady { $app.DoJavaScript($Loader, $scriptArgs, 1) }
  }
} catch { Stop-WithError 'run' $_.Exception }

Write-Utf8 ([Console]::OpenStandardOutput()) ([string]$result)
exit 0
