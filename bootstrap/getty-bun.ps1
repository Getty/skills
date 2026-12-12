# getty-bun.ps1: the Windows starter of Getty's Bun runtime (Windows PowerShell 5.1 and
# PowerShell 7).
#
#   powershell.exe -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File <root>\bootstrap\getty-bun.ps1 <command>
#     run <entry> [args...]         ensure, then run the pinned Bun on <root>\<entry>
#     run-ready <entry> [args...]   as run, but skip (exit 0) if Bun is not installed yet
#     run-mcp <entry> [args...]     not supported here: fails (MCP servers on Windows: k13)
#     ensure                        install the pinned Bun if missing
#     status                        one JSON object on stdout
#
# Contract: bootstrap/README.md and docs/plan.md in Getty/agent-bun-runtime; behavior and
# exit codes are those of getty-bun.sh. stdout belongs to the entry; every starter failure
# is one "getty-bun: " line on stderr and exit 1. Keep this file pure ASCII with LF line
# endings: Windows PowerShell 5.1 reads a file without BOM in the ANSI code page.
#
# >>> getty-bun pin: generated, do not edit >>>
# version 1.4.5
# target linux-x64 bun-linux-x64.zip 94559b3b528995a49452f9f2404cec74f2efd7d06e0a000a8cd214b02c3666eb bun-linux-x64/bun
# target linux-x64-baseline bun-linux-x64-baseline.zip dcb23a18a1c2fff12d57bcef696dbbb42eb67fde29f43816ecb595459a24c463 bun-linux-x64-baseline/bun
# target linux-aarch64 bun-linux-aarch64.zip 18656a3bf0ea5641f5796ae4213b75255579a70a0fded2f337933785568cdf84 bun-linux-aarch64/bun
# target darwin-x64 bun-darwin-x64.zip a4972e778cce4b6a194d7d289f326aa61576d71d80b7a53e9da2f3739566e5fd bun-darwin-x64/bun
# target darwin-aarch64 bun-darwin-aarch64.zip b5d6bc2e13caf14e57c89661e89efd073ff16165b41bfe43882616410609cd10 bun-darwin-aarch64/bun
# target windows-x64 bun-windows-x64.zip 815ab45ec7f549abf87e6869584b506eab088e24225683957b7e150b47d6de30 bun-windows-x64/bun.exe
# target windows-x64-baseline bun-windows-x64-baseline.zip 3c081c73865e7a3453a9d514cc2ba3d699880621bcf67bb17241ff5194cb1d4b bun-windows-x64-baseline/bun.exe
# <<< getty-bun pin <<<

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# --- failures and output -----------------------------------------------------------

# A starter failure: the main body prints the message as one "getty-bun: " line, exit 1.
function Fail([string]$Message) {
    $e = [System.Exception]::new($Message)
    $e.Data['getty-bun'] = $true
    throw $e
}

# The .NET exception behind PowerShell's wrappers (MethodInvocationException and kin) and
# a task's AggregateException.
function Get-Cause($Exception) {
    $e = $Exception
    while (($e -is [System.Management.Automation.RuntimeException] -or $e -is [System.AggregateException]) -and $null -ne $e.InnerException) {
        $e = $e.InnerException
    }
    $e
}

# One line as UTF-8 bytes with LF on a standard stream, independent of the console code page.
function Write-Bytes([System.IO.Stream]$Stream, [string]$Text) {
    $bytes = [System.Text.UTF8Encoding]::new($false).GetBytes($Text + "`n")
    $Stream.Write($bytes, 0, $bytes.Length)
    $Stream.Flush()
}

function ConvertTo-JsonString([string]$Value) {
    '"' + $Value.Replace('\', '\\').Replace('"', '\"') + '"'
}

# Line breaks and tabs as spaces, as getty-bun.sh's one_line.
function ConvertTo-OneLine([string]$Text) {
    $Text.Replace("`n", ' ').Replace("`r", ' ').Replace("`t", ' ')
}

# --- environment and target --------------------------------------------------------

# Drive-absolute (C:\ or C:/) or UNC (\\server\share, \\?\...).
function Test-AbsolutePath([string]$Path) {
    if ($Path.StartsWith('\\', [System.StringComparison]::Ordinal)) { return $true }
    if ($Path.Length -lt 3 -or $Path[1] -cne ':' -or ($Path[2] -cne '\' -and $Path[2] -cne '/')) { return $false }
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.IndexOf($Path[0]) -ge 0
}

# GETTY_HOME if set (absolute), else the user profile's .getty (never $HOME: Git Bash sets
# HOME to a /c/Users/... path).
function Get-GettyHome {
    $h = $env:GETTY_HOME
    if ($null -eq $h) {
        $userProfile = [Environment]::GetFolderPath('UserProfile')
        if ([string]::IsNullOrEmpty($userProfile)) { Fail 'cannot find the user profile directory; set GETTY_HOME to an absolute path' }
        return [System.IO.Path]::Combine($userProfile, '.getty')
    }
    if (-not (Test-AbsolutePath $h)) { Fail ("GETTY_HOME must be an absolute path, got '" + $h + "'") }
    if ($h.IndexOfAny([char[]]((0..31) + 127)) -ge 0) { Fail 'GETTY_HOME contains control characters' }
    while ($h.Length -gt 3 -and ($h.EndsWith('\', [System.StringComparison]::Ordinal) -or $h.EndsWith('/', [System.StringComparison]::Ordinal))) {
        $h = $h.Substring(0, $h.Length - 1)
    }
    $h
}

function Get-LockWait {
    $w = $env:GETTY_BUN_LOCK_WAIT
    if ($null -eq $w) { return 300 }
    if ($w.Length -eq 0 -or $w.Trim([char[]]'0123456789').Length -ne 0) {
        Fail ("GETTY_BUN_LOCK_WAIT must be a whole number of seconds, got '" + $w + "'")
    }
    $w = $w.TrimStart([char]'0')
    if ($w.Length -eq 0) { return 0 }
    if ($w.Length -gt 9) { return 999999999 }
    [int]$w
}

function Assert-Architecture {
    $arch = $env:PROCESSOR_ARCHITEW6432
    if ([string]::IsNullOrEmpty($arch)) { $arch = $env:PROCESSOR_ARCHITECTURE }
    if ($arch -eq 'AMD64') { return }
    $supported = ': getty-bun.ps1 supports windows-x64 and windows-x64-baseline'
    if ($arch -eq 'ARM64') { Fail ('unsupported target windows-aarch64 (PROCESSOR_ARCHITECTURE ARM64)' + $supported) }
    if ([string]::IsNullOrEmpty($arch)) { Fail ('unsupported target windows-unknown (PROCESSOR_ARCHITECTURE is not set)' + $supported) }
    Fail ('unsupported target windows-' + $arch.ToLowerInvariant() + ' (PROCESSOR_ARCHITECTURE ' + $arch + ')' + $supported)
}

# kernel32 through Add-Type, which compiles: install and status only, never the fast path.
# False when it cannot load (no compiler). Constrained Language Mode never gets here: an
# earlier .NET call is refused and the main catch ends the starter (k16).
function Initialize-Kernel32 {
    try {
        if ($null -eq ('GettyBun.Kernel32' -as [type])) {
            Add-Type -Namespace GettyBun -Name Kernel32 -MemberDefinition ('[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(uint feature); ' +
                '[DllImport("kernel32.dll")] public static extern uint SetErrorMode(uint mode);')
        }
        return $true
    } catch {
        return $false
    }
}

# PF_AVX2_INSTRUCTIONS_AVAILABLE (40); false whenever the probe cannot run (see
# Initialize-Kernel32, an old Windows).
function Test-Avx2 {
    if (-not (Initialize-Kernel32)) { return $false }
    try { return [bool]([GettyBun.Kernel32]::IsProcessorFeaturePresent(40)) } catch { return $false }
}

# SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX added to the process error mode, which
# child processes inherit: a probe that crashes ends without a Windows Error Reporting
# dialog while the install lock is held. Returns the previous mode, or nothing.
function Set-ProbeErrorMode {
    if (-not (Initialize-Kernel32)) { return }
    try {
        $old = [GettyBun.Kernel32]::SetErrorMode(3)
        $null = [GettyBun.Kernel32]::SetErrorMode($old -bor 3)
        return $old
    } catch {
        return
    }
}

function Restore-ErrorMode($Mode) {
    if ($null -eq $Mode) { return }
    try { $null = [GettyBun.Kernel32]::SetErrorMode($Mode) } catch { }
}

function Get-InstallTarget {
    if (Test-Avx2) { 'windows-x64' } else { 'windows-x64-baseline' }
}

# --- pin ---------------------------------------------------------------------------

# The pin block of this file (format: bootstrap/README.md): exact string comparisons only.
# The platforms field is empty when the block has no platforms line.
function Read-Pin([string]$Path) {
    try { $lines = [System.IO.File]::ReadAllLines($Path) } catch { Fail ('cannot read the starter ' + $Path + ' to find its pin') }
    $pin = @{ file = $Path; version = ''; platforms = ''; targets = @{} }
    $inBlock = $false
    foreach ($line in $lines) {
        if ($line -ceq '# >>> getty-bun pin: generated, do not edit >>>') { $inBlock = $true; continue }
        if (-not $inBlock) { continue }
        if ($line -ceq '# <<< getty-bun pin <<<') { break }
        if ($line.StartsWith('# version ', [System.StringComparison]::Ordinal)) {
            $pin.version = $line.Substring(10)
        } elseif ($line.StartsWith('# platforms ', [System.StringComparison]::Ordinal)) {
            $pin.platforms = $line.Substring(12)
        } elseif ($line.StartsWith('# target ', [System.StringComparison]::Ordinal)) {
            $fields = $line.Substring(9).Split([char]' ')
            if ($fields.Count -eq 4) { $pin.targets[$fields[0]] = $fields }
        }
    }
    if (-not $inBlock) { Fail ('no pin block in ' + $Path) }
    if ($pin.version.Length -eq 0) { Fail ('the pin block in ' + $Path + ' has no version line') }
    $pin
}

# target, archive, sha256, member
function Get-PinTarget($Pin, [string]$Target) {
    if (-not $Pin.targets.ContainsKey($Target)) { Fail ('the pin block in ' + $Pin.file + ' has no line for target ' + $Target) }
    $Pin.targets[$Target]
}

# --- slot --------------------------------------------------------------------------

# ready: the receipt's first three lines name this pin's version and the target and
# bin\bun.exe is a non-empty file; missing: no slot; mismatch: anything else. No JSON
# parse, no hashing, no Bun start.
function Get-SlotState([string]$Slot, [string]$Version, [string]$Target) {
    if (-not [System.IO.Directory]::Exists($Slot)) {
        if ([System.IO.File]::Exists($Slot)) { return 'mismatch' }
        try { $null = [System.IO.File]::GetAttributes($Slot) } catch { return 'missing' }
        return 'mismatch' # a dangling link or junction
    }
    $receipt = [System.IO.Path]::Combine($Slot, 'receipt.json')
    $exe = [System.IO.Path]::Combine($Slot, 'bin', 'bun.exe')
    if (-not [System.IO.File]::Exists($receipt) -or -not [System.IO.File]::Exists($exe)) { return 'mismatch' }
    try { if ([System.IO.FileInfo]::new($exe).Length -eq 0) { return 'mismatch' } } catch { return 'mismatch' }
    # The bytes as they are (Latin-1: no BOM skipped, no decoding); three whole LF lines, as
    # getty-bun.sh reads them (a CRLF receipt is a mismatch there too).
    try { $text = [System.Text.Encoding]::GetEncoding(28591).GetString([System.IO.File]::ReadAllBytes($receipt)) } catch { return 'mismatch' }
    $head = "{`n" + '  "version": "' + $Version + "`",`n" + '  "target": "' + $Target + '",'
    if ($text.StartsWith($head, [System.StringComparison]::Ordinal) -and
        ($text.Length -eq $head.Length -or $text[$head.Length] -ceq "`n")) {
        return 'ready'
    }
    'mismatch'
}

# The fast path, without AVX2 detection: the first slot of windows-x64 and
# windows-x64-baseline that exists (an x64 install that died with an illegal instruction
# left only a baseline slot), with its state. A mismatching windows-x64 slot is the answer,
# never skipped for a ready baseline one. Nothing when neither exists.
function Find-Slot([string]$BunDir, $Pin) {
    foreach ($target in 'windows-x64', 'windows-x64-baseline') {
        if (-not $Pin.targets.ContainsKey($target)) { continue }
        $slot = [System.IO.Path]::Combine($BunDir, $Pin.version, $target)
        $state = Get-SlotState $slot $Pin.version $target
        if ($state -cne 'missing') { return @{ target = $target; slot = $slot; state = $state } }
    }
}

function Fail-Mismatch([string]$Slot, [string]$Version, [string]$Target) {
    Fail ('slot ' + $Slot + ' does not match the pin ' + $Version + ' ' + $Target + ' (receipt.json or bin\bun.exe); it is left untouched, remove it to reinstall')
}

function Get-ReceiptText([string]$Version, [string[]]$Fields, [string]$BinarySha256, [string]$VerifiedAt) {
    (@(
        '{',
        ('  "version": "' + $Version + '",'),
        ('  "target": "' + $Fields[0] + '",'),
        ('  "archiveSha256": "' + $Fields[2] + '",'),
        '  "contractVersion": 1,',
        ('  "archive": "' + $Fields[1] + '",'),
        ('  "member": "' + $Fields[3] + '",'),
        ('  "binarySha256": "' + $BinarySha256 + '",'),
        '  "executable": "bin/bun.exe",',
        ('  "verifiedAt": "' + $VerifiedAt + '"'),
        '}'
    ) -join "`n") + "`n"
}

# --- install -----------------------------------------------------------------------

# The empty file every Bun start gets as --config, so Bun reads no bunfig.toml from the
# working directory (for a hook, the user's project). Created once, version-independent:
# an empty temporary file renamed into place (a lost race only drops the temporary file).
# Anything but an empty regular file there fails closed and is left untouched.
function Initialize-BunConfig([string]$BunDir) {
    $dir = [System.IO.Path]::Combine($BunDir, '.config')
    $path = [System.IO.Path]::Combine($dir, 'bunfig.toml')
    if (-not [System.IO.File]::Exists($path) -and -not [System.IO.Directory]::Exists($path)) {
        $temp = $path + '.' + $PID
        try {
            $null = [System.IO.Directory]::CreateDirectory($dir)
            [System.IO.File]::WriteAllBytes($temp, [byte[]]@())
        } catch {
            Fail ('cannot create ' + $path + ': ' + (Get-Cause $_.Exception).Message)
        }
        try {
            [System.IO.File]::Move($temp, $path)
        } catch {
            $cause = Get-Cause $_.Exception
            try { [System.IO.File]::Delete($temp) } catch { }
            if (-not [System.IO.File]::Exists($path)) { Fail ('cannot create ' + $path + ': ' + $cause.Message) }
        }
    }
    $empty = $false
    try { $empty = [System.IO.File]::Exists($path) -and [System.IO.FileInfo]::new($path).Length -eq 0 } catch { }
    if (-not $empty) { Fail ($path + " is not an empty file (Bun's --config for every start); it is left untouched, remove it") }
    $path
}

# The install lock: the lock file opened with FileShare.None, retried until the deadline.
# Returns the open FileStream, or nothing when the wait ran out.
function Enter-Lock([string]$Path, [int]$WaitSeconds) {
    $deadline = [DateTime]::UtcNow.AddSeconds($WaitSeconds)
    while ($true) {
        try {
            return [System.IO.File]::Open($Path, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
        } catch {
            # Held means a sharing or lock violation (0x80070020, 0x80070021); any other
            # failure is one. .NET on Linux reports a held lock as EWOULDBLOCK (11): pwsh test
            # runs only.
            $cause = Get-Cause $_.Exception
            $code = $cause.HResult
            $held = $cause -is [System.IO.IOException] -and ($code -eq -2147024864 -or $code -eq -2147024863 -or
                ($code -eq 11 -and [System.IO.Path]::DirectorySeparatorChar -ceq '/'))
            if (-not $held) { Fail ('cannot open the lock file ' + $Path + ': ' + $cause.Message) }
        }
        if ([DateTime]::UtcNow -ge $deadline) { return }
        Start-Sleep -Milliseconds 200
    }
}

# Diagnostics for a waiter; never ownership (README "Install lock and .installing"): a
# complete temporary file, then a rename in the same directory. processStartToken is the
# process creation time as a FILETIME, environmentId the machine name and the user SID.
function Write-Installing([string]$Path, [string]$InstallId, [string]$Version, [string]$Target) {
    $name = 'powershell'
    $start = 'null'
    $environment = 'null'
    try {
        $me = [System.Diagnostics.Process]::GetCurrentProcess()
        $name = $me.ProcessName
        $start = '"start-filetime:' + $me.StartTime.ToFileTimeUtc() + '"'
    } catch { }
    try {
        $sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        if (-not [string]::IsNullOrEmpty($sid)) { $environment = ConvertTo-JsonString ([Environment]::MachineName + '/windows/' + $sid) }
    } catch { }
    $text = (@(
        '{',
        '  "schemaVersion": 1,',
        ('  "pid": ' + $PID + ','),
        ('  "processName": ' + (ConvertTo-JsonString $name) + ','),
        ('  "processStartToken": ' + $start + ','),
        ('  "installId": "' + $InstallId + '",'),
        ('  "environmentId": ' + $environment + ','),
        ('  "requestedVersion": "' + $Version + '",'),
        ('  "target": "' + $Target + '"'),
        '}'
    ) -join "`n") + "`n"
    $temp = $Path + '.' + $PID
    try { [System.IO.File]::WriteAllText($temp, $text) } catch { Fail ('cannot write ' + $temp + ': ' + (Get-Cause $_.Exception).Message) }
    # The lock holder is the only writer: an old record (a killed holder's) goes first, since
    # File.Move on .NET Framework does not overwrite.
    try {
        if ([System.IO.File]::Exists($Path)) { [System.IO.File]::Delete($Path) }
        [System.IO.File]::Move($temp, $Path)
    } catch {
        Fail ('cannot write ' + $Path + ': ' + (Get-Cause $_.Exception).Message)
    }
}

# Removes .installing and its temporary file; never fails.
function Remove-Installing([string]$Path) {
    foreach ($file in $Path, ($Path + '.' + $PID)) {
        try { [System.IO.File]::Delete($file) } catch { }
    }
}

# The archive into $Part, bounded like getty-bun.sh's curl (--speed-limit 1024
# --speed-time 60): no response within 60 s, or less than 60 KiB in a 60 s window, aborts
# the download (tests pass a shorter window). Each read is waited for by the starter, not by
# ReadWriteTimeout (not honored on every .NET). Bytes already in $Part (an interrupted
# install's) are resumed with an HTTP Range request: 206 from that offset appends, any
# other success (a server that ignores the range, file://) writes the file over, and 416
# leaves it as it is, as curl -C - does: the checksum decides. A failed or interrupted
# download keeps $Part for the next install, except a 206 for another offset.
function Save-Archive([string]$Url, [string]$Part, [int]$WindowSeconds = 60) {
    [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.ServicePointManager]::SecurityProtocol -bor [System.Net.SecurityProtocolType]::Tls12
    $windowMs = $WindowSeconds * 1000
    $minBytes = 1024 * $WindowSeconds
    $slow = 'download of ' + $Url + ' failed: less than ' + $WindowSeconds + ' KiB in ' + $WindowSeconds + ' s (below 1 KiB/s)'
    $offset = [long]0
    try { if ([System.IO.File]::Exists($Part)) { $offset = [System.IO.FileInfo]::new($Part).Length } } catch { }
    $request = $null
    $response = $null
    $body = $null
    $file = $null
    $done = $false
    try {
        # Redirects are followed here, not by .NET (k93): .NET Framework (5.1) follows an
        # https URL's redirect to http://, so an https mirror must not lead to a request in
        # plain text; every hop of it stays on https, checked before the next request. Only
        # http and https are followed, at most 50 hops (both .NETs' default). The response
        # window covers the whole chain, as .NET's own redirects did: each hop's Timeout is
        # what is left of it. ReadWriteTimeout bounds the body's reads only and stays.
        $secure = ([System.Uri]$Url).Scheme -eq 'https'
        $current = $Url
        $hops = 0
        $waited = [System.Diagnostics.Stopwatch]::StartNew()
        while ($true) {
            $left = $windowMs - $waited.ElapsedMilliseconds
            if ($left -le 0) { Fail ('download of ' + $Url + ' failed: no response within ' + $WindowSeconds + ' s (' + $hops + ' redirects)') }
            # http(s) gives an HttpWebRequest, file:// a FileWebRequest without UserAgent,
            # ReadWriteTimeout and ranges; the stall bound below applies to the stream of either.
            $request = [System.Net.WebRequest]::Create($current)
            $request.Timeout = [int]$left
            if ($request -is [System.Net.HttpWebRequest]) {
                $request.UserAgent = 'getty-bun'
                $request.ReadWriteTimeout = $windowMs
                $request.AllowAutoRedirect = $false
                if ($offset -gt 0) { $request.AddRange($offset) }
            }
            try {
                $response = $request.GetResponse()
            } catch {
                $cause = Get-Cause $_.Exception
                if ($offset -gt 0 -and $cause -is [System.Net.WebException] -and $cause.Response -is [System.Net.HttpWebResponse] -and
                    [int]$cause.Response.StatusCode -eq 416) {
                    Close-Quietly $cause.Response
                    $done = $true
                    return
                }
                throw
            }
            if (-not ($response -is [System.Net.HttpWebResponse])) { break }
            $status = [int]$response.StatusCode
            if ($status -lt 300 -or $status -gt 399) { break }
            $location = $response.Headers['Location']
            try { $request.Abort() } catch { }
            Close-Quietly $response
            $response = $null
            if (@(300, 301, 302, 303, 307, 308) -notcontains $status -or [string]::IsNullOrEmpty($location)) {
                Fail ('download of ' + $Url + ' failed: the server answered ' + $status + ' from ' + $current + ' without a redirect to follow')
            }
            $next = [System.Uri]::new([System.Uri]$current, $location)
            if ($secure -and $next.Scheme -ne 'https') {
                Fail ('download of ' + $Url + ' failed: refused the redirect from ' + $current + ' to ' + $next.AbsoluteUri + ', which is not https')
            }
            if ($next.Scheme -ne 'http' -and $next.Scheme -ne 'https') {
                Fail ('download of ' + $Url + ' failed: refused the redirect from ' + $current + ' to ' + $next.AbsoluteUri + ', which is not http or https')
            }
            $hops++
            if ($hops -gt 50) { Fail ('download of ' + $Url + ' failed: more than 50 redirects') }
            $current = $next.AbsoluteUri
        }
        $append = $false
        if ($offset -gt 0 -and $response -is [System.Net.HttpWebResponse] -and [int]$response.StatusCode -eq 206) {
            $range = $response.Headers['Content-Range']
            if ($null -eq $range -or -not $range.StartsWith('bytes ' + $offset + '-', [System.StringComparison]::Ordinal)) {
                try { [System.IO.File]::Delete($Part) } catch { }
                Fail ('download of ' + $Url + ' failed: asked for the bytes from ' + $offset + ', the server sent the range ' + $range + '; the partial download was discarded')
            }
            $append = $true
        }
        $body = $response.GetResponseStream()
        if ($append) {
            $file = [System.IO.File]::Open($Part, [System.IO.FileMode]::Append, [System.IO.FileAccess]::Write, [System.IO.FileShare]::Read)
        } else {
            $file = [System.IO.File]::Create($Part)
        }
        $buffer = [byte[]]::new(65536)
        $clock = [System.Diagnostics.Stopwatch]::StartNew()
        $windowBytes = 0
        $received = [long]0
        while ($true) {
            $read = $body.ReadAsync($buffer, 0, $buffer.Length)
            while (-not $read.Wait([int][Math]::Max(0, $windowMs - $clock.ElapsedMilliseconds))) {
                if ($windowBytes -lt $minBytes) { Fail $slow }
                $windowBytes = 0
                $clock.Restart()
            }
            $n = $read.Result
            if ($n -le 0) { break }
            $file.Write($buffer, 0, $n)
            $windowBytes += $n
            $received += $n
            if ($clock.ElapsedMilliseconds -ge $windowMs) {
                if ($windowBytes -lt $minBytes) { Fail $slow }
                $windowBytes = 0
                $clock.Restart()
            }
        }
        $file.Flush()
        # An early end of the body is a failed download, as curl's exit 18: the bytes so far
        # stay in $Part for the next install to resume.
        $expected = $response.ContentLength
        if ($append -and $range -match '/([0-9]+)$') { $expected = [long]$Matches[1] - $offset }
        if ($expected -ge 0 -and $received -lt $expected) {
            Fail ('download of ' + $Url + ' failed: the body ended after ' + $received + ' of ' + $expected +
                ' bytes; the partial download stays for the next install')
        }
        $done = $true
    } catch {
        $cause = Get-Cause $_.Exception
        if ($cause.Data.Contains('getty-bun')) { throw }
        Fail ('download of ' + $Url + ' failed: ' + $cause.Message)
    } finally {
        # Abort first: closing a response with unread data may wait for the rest of it.
        if (-not $done -and $null -ne $request) { try { $request.Abort() } catch { } }
        if ($null -ne $file) { Close-Quietly $file }
        if ($null -ne $body) { Close-Quietly $body }
        if ($null -ne $response) { Close-Quietly $response }
    }
}

# SHA256 through .NET: Get-FileHash on 5.1 is a script function that ignores this
# script's ErrorActionPreference.
function Get-Sha256([string]$Path) {
    $sha = $null
    $file = $null
    try {
        $sha = [System.Security.Cryptography.SHA256]::Create()
        $file = [System.IO.File]::OpenRead($Path)
        [System.BitConverter]::ToString($sha.ComputeHash($file)).Replace('-', '').ToLowerInvariant()
    } catch {
        Fail ('cannot compute the SHA256 of ' + $Path + ': ' + (Get-Cause $_.Exception).Message)
    } finally {
        if ($null -ne $file) { Close-Quietly $file }
        if ($null -ne $sha) { Close-Quietly $sha }
    }
}

# The archive holds exactly the member plus directory entries of its parents; extracts
# the member by name.
function Expand-Member([string]$Zip, [string]$Member, [string]$Destination, [string]$Url) {
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    try { $archive = [System.IO.Compression.ZipFile]::OpenRead($Zip) }
    catch { Fail ('cannot list the entries of the archive from ' + $Url + ': ' + (Get-Cause $_.Exception).Message) }
    try {
        $found = @()
        foreach ($entry in $archive.Entries) {
            $name = $entry.FullName
            if ($name -ceq $Member) { $found += $entry; continue }
            if ($name.EndsWith('/', [System.StringComparison]::Ordinal) -and $Member.Length -gt $name.Length -and
                $Member.StartsWith($name, [System.StringComparison]::Ordinal)) { continue }
            Fail ("unexpected entry '" + $name + "' in the archive from " + $Url + ' (expected only ' + $Member + ')')
        }
        if ($found.Count -ne 1) {
            Fail ('the archive from ' + $Url + ' holds the member ' + $Member + ' ' + $found.Count + ' times, expected once')
        }
        try { [System.IO.Compression.ZipFileExtensions]::ExtractToFile($found[0], $Destination, $false) }
        catch { Fail ('cannot extract ' + $Member + ' from ' + $Url + ': ' + (Get-Cause $_.Exception).Message) }
    } finally {
        $archive.Dispose()
    }
}

# bun --version with its own empty stdin (never the host's input) and its stderr discarded
# (the starter's stderr carries one getty-bun line at most), as getty-bun.sh does; the same
# Bun flags and environment as the entry (Invoke-Bun). Bounded, since the install lock is
# held: a probe still running after $TimeoutSeconds is killed through its process handle.
function Invoke-Probe([string]$Exe, [string]$Config, [int]$TimeoutSeconds = 60) {
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $Exe
    $psi.Arguments = ConvertTo-CommandLine @(('--config=' + $Config), '--no-env-file', '--version')
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    try { $p = [System.Diagnostics.Process]::Start($psi) }
    catch { return @{ code = $null; text = ''; error = (Get-Cause $_.Exception).Message; timedOut = $false } }
    try {
        Close-Quietly $p.StandardInput
        $null = $p.StandardError.ReadToEndAsync()
        $text = $p.StandardOutput.ReadToEndAsync()
        if (-not $p.WaitForExit($TimeoutSeconds * 1000) -or -not $text.Wait(5000)) {
            try { $p.Kill() } catch { }
            $null = $p.WaitForExit(5000)
            return @{ code = $null; text = ''; error = ('did not finish within ' + $TimeoutSeconds + ' s and was stopped'); timedOut = $true }
        }
        $p.WaitForExit()
        @{ code = $p.ExitCode; text = $text.Result.Trim(); error = $null; timedOut = $false }
    } finally {
        $p.Dispose()
    }
}

# The --version probe, retried once after about 1 s when Bun does not start or fails
# (antivirus may hold a fresh exe), never after a timeout. result: ok, illegal-instruction,
# fails or version.
function Test-Bun([string]$Exe, [string]$Version, [string]$Config) {
    $illegalInstruction = -1073741795 # STATUS_ILLEGAL_INSTRUCTION, 0xC000001D
    $r = Invoke-Probe $Exe $Config
    if (-not $r.timedOut -and $r.code -ne 0 -and $r.code -ne $illegalInstruction) {
        Start-Sleep -Seconds 1
        $r = Invoke-Probe $Exe $Config
    }
    if ($r.code -eq $illegalInstruction) { return @{ result = 'illegal-instruction'; detail = 'illegal instruction, STATUS_ILLEGAL_INSTRUCTION' } }
    if ($r.timedOut) { return @{ result = 'fails'; detail = ($Exe + ' --version ' + $r.error) } }
    if ($null -ne $r.error) { return @{ result = 'fails'; detail = ($Exe + ' --version could not start: ' + $r.error) } }
    if ($r.code -ne 0) { return @{ result = 'fails'; detail = ($Exe + ' --version exited with ' + $r.code) } }
    if ($r.text -cne $Version) { return @{ result = 'version'; detail = $r.text } }
    @{ result = 'ok'; detail = '' }
}

# Directory.Move of the whole staged slot, retried on sharing violations for about 10 s
# (antivirus); never a copy into the slot.
function Move-Directory([string]$From, [string]$To) {
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    while ($true) {
        if ([System.IO.Directory]::Exists($To) -or [System.IO.File]::Exists($To)) {
            Fail ('slot ' + $To + ' appeared during the install; it is left untouched')
        }
        try {
            [System.IO.Directory]::Move($From, $To)
            return
        } catch {
            $cause = Get-Cause $_.Exception
            if ([DateTime]::UtcNow -ge $deadline -or -not ($cause -is [System.IO.IOException] -or $cause -is [System.UnauthorizedAccessException])) {
                Fail ('cannot publish ' + $To + ' (rename from ' + $From + ' failed: ' + $cause.Message + ')')
            }
        }
        Start-Sleep -Milliseconds 250
    }
}

# File.Move of the verified archive into staging, retried on sharing violations for about
# 10 s like Move-Directory (antivirus may scan the fresh download).
function Move-Archive([string]$From, [string]$To) {
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    while ($true) {
        try {
            [System.IO.File]::Move($From, $To)
            return
        } catch {
            $cause = Get-Cause $_.Exception
            if ([DateTime]::UtcNow -ge $deadline -or -not ($cause -is [System.IO.IOException] -or $cause -is [System.UnauthorizedAccessException])) {
                Fail ('cannot move ' + $From + ' to ' + $To + ': ' + $cause.Message)
            }
        }
        Start-Sleep -Milliseconds 250
    }
}

function Remove-Tree([string]$Path) {
    $deadline = [DateTime]::UtcNow.AddSeconds(10)
    while ([System.IO.Directory]::Exists($Path)) {
        try { [System.IO.Directory]::Delete($Path, $true) }
        catch {
            if ([DateTime]::UtcNow -ge $deadline) { return }
            Start-Sleep -Milliseconds 250
        }
    }
}

# One target under its lock: 'ready', or 'illegal-instruction' when the staged Bun cannot
# run on this CPU (nothing published, staging removed, lock released).
function Install-Target($Pin, [string]$BunDir, [string]$Target, [int]$WaitSeconds, [string]$Config) {
    $version = $Pin.version
    $fields = Get-PinTarget $Pin $Target
    $sha256 = $fields[2]
    $slot = [System.IO.Path]::Combine($BunDir, $version, $Target)
    $state = Get-SlotState $slot $version $Target
    if ($state -ceq 'ready') { return 'ready' }
    if ($state -ceq 'mismatch') { Fail-Mismatch $slot $version $Target }

    $lockDir = [System.IO.Path]::Combine($BunDir, '.locks', $version, $Target)
    $lockPath = [System.IO.Path]::Combine($lockDir, '.install.lock')
    $installing = [System.IO.Path]::Combine($lockDir, '.installing')
    try { $null = [System.IO.Directory]::CreateDirectory($lockDir) }
    catch { Fail ('cannot create the lock directory ' + $lockDir + ': ' + (Get-Cause $_.Exception).Message) }
    $lock = Enter-Lock $lockPath $WaitSeconds
    if ($null -eq $lock) {
        if ((Get-SlotState $slot $version $Target) -ceq 'ready') { return 'ready' }
        $see = ''
        if ([System.IO.File]::Exists($installing)) { $see = '; see ' + $installing }
        Fail ('timed out after ' + $WaitSeconds + ' s waiting for the install lock ' + $lockPath + $see)
    }
    $stage = $null
    $wroteInstalling = $false
    try {
        # Another process may have published while this one waited.
        $state = Get-SlotState $slot $version $Target
        if ($state -ceq 'ready') { return 'ready' }
        if ($state -ceq 'mismatch') { Fail-Mismatch $slot $version $Target }

        # Every entry of this target's staging directory belongs to an install that held this
        # lock and is gone (a killed process, a power loss): the holder's own entry does not
        # exist yet, and no install stages without the lock. One delete of the path built
        # here, no listing; Directory.Delete removes a junction or symlink there without
        # following it (both .NET Framework and .NET), File.Delete a file. Silent: a leftover
        # that resists stays for the next holder and never fails the install (k64).
        $stagingRoot = [System.IO.Path]::Combine($BunDir, '.staging', $version, $Target)
        try { [System.IO.Directory]::Delete($stagingRoot, $true) }
        catch { try { [System.IO.File]::Delete($stagingRoot) } catch { } }
        $id = [System.IO.Path]::GetRandomFileName().Replace('.', '')
        $stage = [System.IO.Path]::Combine($stagingRoot, $id)
        try { $null = [System.IO.Directory]::CreateDirectory([System.IO.Path]::Combine($stage, 'slot', 'bin')) }
        catch { Fail ('cannot create a staging directory in ' + $stagingRoot + ': ' + (Get-Cause $_.Exception).Message) }
        $wroteInstalling = $true
        Write-Installing $installing $id $version $Target

        $mirror = $env:GETTY_BUN_MIRROR
        if ([string]::IsNullOrEmpty($mirror)) { $mirror = 'https://github.com/oven-sh/bun/releases/download' }
        $url = $mirror.TrimEnd('/') + '/bun-v' + $version + '/' + $fields[1]
        # The archive downloads into the store, where an interrupted install leaves it for
        # the next one to resume; only the holder of this target's lock touches it.
        $partDir = [System.IO.Path]::Combine($BunDir, '.downloads', $version, $Target)
        $part = [System.IO.Path]::Combine($partDir, $fields[1] + '.part')
        try { $null = [System.IO.Directory]::CreateDirectory($partDir) }
        catch { Fail ('cannot create the download directory ' + $partDir + ': ' + (Get-Cause $_.Exception).Message) }
        Save-Archive $url $part
        $got = Get-Sha256 $part
        if ($got -cne $sha256) {
            try { [System.IO.File]::Delete($part) } catch { }
            Fail ('checksum mismatch for ' + $url + ': sha256 ' + $got + ', pinned ' + $sha256 + '; nothing was published')
        }
        $zip = [System.IO.Path]::Combine($stage, 'archive.zip')
        Move-Archive $part $zip

        $stagedExe = [System.IO.Path]::Combine($stage, 'slot', 'bin', 'bun.exe')
        Expand-Member $zip $fields[3] $stagedExe $url
        $probe = Test-Bun $stagedExe $version $Config
        if ($probe.result -ceq 'illegal-instruction') { return 'illegal-instruction' }
        if ($probe.result -ceq 'fails') { Fail ('the Bun from ' + $url + ' does not run (' + $probe.detail + '); nothing was published') }
        if ($probe.result -ceq 'version') {
            Fail ("version mismatch: the Bun from " + $url + " reports '" + $probe.detail + "', pinned " + $version + '; nothing was published')
        }

        $receiptPath = [System.IO.Path]::Combine($stage, 'slot', 'receipt.json')
        $verifiedAt = [DateTime]::UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", [System.Globalization.CultureInfo]::InvariantCulture)
        $receipt = Get-ReceiptText $version $fields (Get-Sha256 $stagedExe) $verifiedAt
        try { [System.IO.File]::WriteAllText($receiptPath, $receipt) }
        catch { Fail ('cannot write ' + $receiptPath + ': ' + (Get-Cause $_.Exception).Message) }
        $versionDir = [System.IO.Path]::Combine($BunDir, $version)
        try { $null = [System.IO.Directory]::CreateDirectory($versionDir) }
        catch { Fail ('cannot create ' + $versionDir + ': ' + (Get-Cause $_.Exception).Message) }
        Move-Directory ([System.IO.Path]::Combine($stage, 'slot')) $slot

        # Published. Free the lock before anything starts Bun again: an entry never holds it.
        Remove-Installing $installing
        $wroteInstalling = $false
        $lock.Dispose()
        $lock = $null
        Remove-Tree $stage
        $stage = $null

        $exe = [System.IO.Path]::Combine($slot, 'bin', 'bun.exe')
        $probe = Test-Bun $exe $version $Config
        if ($probe.result -cne 'ok') {
            $detail = $probe.detail
            if ($probe.result -ceq 'version') { $detail = "reports '" + $probe.detail + "', pinned " + $version }
            Fail ('the published Bun ' + $exe + ' does not run (' + $detail + '); the slot ' + $slot + ' stays as published')
        }
        return 'ready'
    } finally {
        if ($wroteInstalling) { Remove-Installing $installing }
        if ($null -ne $lock) { $lock.Dispose() }
        if ($null -ne $stage) { Remove-Tree $stage }
    }
}

# Detect, then install; an AVX2 build that dies with an illegal instruction falls back to
# the baseline build under its own lock (as Bun's own install.ps1 does).
function Install-Pinned($Pin, [string]$BunDir, [string]$Config) {
    $wait = Get-LockWait
    $target = Get-InstallTarget
    $errorMode = Set-ProbeErrorMode # restored before the entry starts
    try {
        $result = Install-Target $Pin $BunDir $target $wait $Config
        if ($result -ceq 'illegal-instruction' -and $target -ceq 'windows-x64') {
            $target = 'windows-x64-baseline'
            $result = Install-Target $Pin $BunDir $target $wait $Config
        }
    } finally {
        Restore-ErrorMode $errorMode
    }
    if ($result -ceq 'illegal-instruction') {
        Fail ('the Bun for ' + $target + ' does not run on this CPU (illegal instruction, STATUS_ILLEGAL_INSTRUCTION); nothing was published')
    }
    @{ target = $target; slot = [System.IO.Path]::Combine($BunDir, $Pin.version, $target) }
}

# --- run ---------------------------------------------------------------------------

# One command line from arguments, each quoted by the CommandLineToArgvW rules (the MSVC
# runtime parses alike): Windows PowerShell 5.1's .NET has only ProcessStartInfo.Arguments.
function ConvertTo-CommandLine([string[]]$Arguments) {
    $backslash = [char]92
    $quote = [char]34
    $line = [System.Text.StringBuilder]::new()
    foreach ($argument in $Arguments) {
        if ($line.Length -gt 0) { $null = $line.Append([char]32) }
        if ($argument.Length -gt 0 -and $argument.IndexOfAny([char[]](9, 10, 11, 32, 34)) -lt 0) {
            $null = $line.Append($argument)
            continue
        }
        $null = $line.Append($quote)
        $slashes = 0
        foreach ($c in $argument.ToCharArray()) {
            if ($c -ceq $backslash) { $slashes++; continue }
            if ($c -ceq $quote) { $null = $line.Append($backslash, 2 * $slashes + 1) }
            elseif ($slashes -gt 0) { $null = $line.Append($backslash, $slashes) }
            $slashes = 0
            $null = $line.Append($c)
        }
        $null = $line.Append($backslash, 2 * $slashes).Append($quote)
    }
    $line.ToString()
}

function Close-Quietly($Stream) {
    try { $Stream.Dispose() } catch { }
}

# k13: a host that ends this PowerShell by its pid alone (TerminateProcess, a hook timeout
# that does not end the tree) would leave bun.exe running. So bun.exe goes into a job
# object whose one handle this process holds and never closes: when this process ends,
# however it ends, Windows closes the handle and JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE ends
# bun.exe. JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK keeps Bun's own children out of the job,
# so this job never ends a child the entry starts (a detached daemon); whether that child
# outlives the hook depends on other jobs (a host's, an ssh session's).
# kernel32 needs C#, and Add-Type compiles it on every call (0.5 to 14 s), so the class is
# compiled once into <GETTY_HOME>\cache\getty-bun\ and only loaded from there by run and
# run-ready (Invoke-Bun), which never compile: a host timeout shorter than the build would
# otherwise end every call. The build, and one load of the DLL, run in ensure (also on a
# ready slot, which is how a slot of an older starter gets it) and after an install, once
# the slot is published.
# One file per CLR major version: Windows PowerShell 5.1 builds a .NET Framework assembly,
# pwsh 7 one against its own .NET, which 5.1 cannot load. Built under a temporary name and
# renamed, so a partly written file never carries the final name; a lost race drops its own
# build, and a build that got its name removes the temporary files of killed builds (this
# name, .<pid>.tmp, in this directory only). A failed compile leaves <dll>.failed and is not
# tried again (remove it to retry). Bump the class's number with any change to its source:
# the file name carries it.
# Best effort: any failure (build, load, the job calls) runs Bun as before, with no output.
function Install-JobType([string]$Dll) {
    if (-not [System.IO.File]::Exists($Dll)) { Build-JobType $Dll }
    # Then load it once, also one built earlier: the first load of a new DLL took up to 12 s
    # under pwsh 7 and about 0.1 s under 5.1 with Defender on (a scan of the file, suspected),
    # later loads 3 to 7 ms (measured), so that time falls into ensure or the install, not
    # into the next hook's run.
    if ([System.IO.File]::Exists($Dll)) {
        try { $null = [System.Reflection.Assembly]::UnsafeLoadFrom($Dll) } catch { }
    }
}

function Build-JobType([string]$Dll) {
    if ([System.IO.File]::Exists($Dll + '.failed')) { return }
    $dir = [System.IO.Path]::GetDirectoryName($Dll)
    $temp = $Dll + '.' + $PID + '.tmp'
    try {
        $null = [System.IO.Directory]::CreateDirectory($dir)
        try {
            Add-Type -OutputAssembly $temp -OutputType Library -WarningAction SilentlyContinue -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace GettyBun {
    public static class Job1 {
        [StructLayout(LayoutKind.Sequential)]
        struct BasicLimit {
            public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass, SchedulingClass;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct ExtendedLimit {
            public BasicLimit Basic;
            public ulong ReadOps, WriteOps, OtherOps, ReadBytes, WriteBytes, OtherBytes;
            public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
        }
        [DllImport("kernel32.dll")] static extern IntPtr CreateJobObjectW(IntPtr attributes, IntPtr name);
        [DllImport("kernel32.dll")] static extern int SetInformationJobObject(IntPtr job, int infoClass, ref ExtendedLimit info, int length);
        [DllImport("kernel32.dll")] static extern int AssignProcessToJobObject(IntPtr job, IntPtr process);
        [DllImport("kernel32.dll")] static extern int CloseHandle(IntPtr handle);
        static IntPtr held;
        // JobObjectExtendedLimitInformation (9); KILL_ON_JOB_CLOSE 0x2000, SILENT_BREAKAWAY_OK 0x1000.
        public static bool Bind(IntPtr process) {
            IntPtr job = CreateJobObjectW(IntPtr.Zero, IntPtr.Zero);
            if (job == IntPtr.Zero) return false;
            ExtendedLimit info = new ExtendedLimit();
            info.Basic.LimitFlags = 0x3000;
            if (SetInformationJobObject(job, 9, ref info, Marshal.SizeOf(typeof(ExtendedLimit))) == 0 || AssignProcessToJobObject(job, process) == 0) {
                CloseHandle(job);
                return false;
            }
            held = job;
            return true;
        }
    }
}
'@
        } catch {
            try { [System.IO.File]::WriteAllBytes($Dll + '.failed', [byte[]]@()) } catch { }
            return
        }
        [System.IO.File]::Move($temp, $Dll)
        foreach ($stale in [System.IO.Directory]::GetFiles($dir, [System.IO.Path]::GetFileName($Dll) + '.*.tmp')) {
            try { [System.IO.File]::Delete($stale) } catch { }
        }
    } catch {
    } finally {
        try { [System.IO.File]::Delete($temp) } catch { }
    }
}

# Bun with stdin and stdout as raw byte copies, never through PowerShell's pipeline or
# `&` (5.1 does not pass the end of stdin to a native program); stderr inherited.
# Returns Bun's exit code once Bun has ended and its stdout is copied; the host's stdin is
# not waited for (a host may keep it open).
function Invoke-Bun([string]$Exe, [string[]]$Arguments, [string]$JobDll) {
    # .NET Framework writes the console input encoding's preamble into a redirected stdin;
    # with the UTF-8 code page that is a BOM in front of the hook's input.
    $inputEncoding = [Console]::InputEncoding
    if ($inputEncoding.CodePage -eq 65001 -and $inputEncoding.GetPreamble().Length -gt 0) {
        try { [Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false) } catch { }
    }
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $Exe
    $psi.Arguments = ConvertTo-CommandLine $Arguments
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardInput = $true
    $psi.RedirectStandardOutput = $true
    # The job class (k13, Install-JobType): loaded before the start when it was built, never
    # built here; bound right after the start, while Bun is still starting up. Kept inline with
    # a type literal: a function returning the type cost 5.1 about 15 ms more per run (measured).
    $job = $false
    if ([System.IO.File]::Exists($JobDll)) {
        try {
            $null = [System.Reflection.Assembly]::UnsafeLoadFrom($JobDll)
            $job = $true
        } catch { }
    }
    try { $child = [System.Diagnostics.Process]::Start($psi) }
    catch { Fail ('cannot start ' + $Exe + ': ' + (Get-Cause $_.Exception).Message) }
    if ($job) { try { $null = [GettyBun.Job1]::Bind($child.Handle) } catch { } }

    $toChild = $child.StandardInput.BaseStream
    if ($toChild -is [System.IO.FileStream]) {
        # Process buffers its stdin FileStream (4096 bytes) and CopyToAsync never flushes:
        # write unbuffered, so input reaches Bun while the host keeps stdin open.
        $toChild = [System.IO.FileStream]::new($toChild.SafeFileHandle, [System.IO.FileAccess]::Write, 1)
    }
    $fromChild = $child.StandardOutput.BaseStream
    $stdout = [Console]::OpenStandardOutput()
    $inCopy = [Console]::OpenStandardInput().CopyToAsync($toChild)
    $outCopy = $fromChild.CopyToAsync($stdout)

    $inClosed = $false
    if ([System.Threading.Tasks.Task]::WaitAny([System.Threading.Tasks.Task[]]@($inCopy, $outCopy)) -eq 0) {
        Close-Quietly $toChild # end of input reaches Bun
        $inClosed = $true
    }
    while (-not $child.WaitForExit(100)) {
        if (-not $inClosed -and $inCopy.IsCompleted) {
            Close-Quietly $toChild
            $inClosed = $true
        }
        if ($outCopy.IsFaulted) { Close-Quietly $fromChild } # our stdout is gone: let Bun's writes fail
    }
    # Bun has ended: finish its stdout. The stdin copy is abandoned, never awaited; its
    # write to the dead child fails inside the task and is never observed.
    $null = [System.Threading.Tasks.Task]::WaitAny([System.Threading.Tasks.Task[]]@($outCopy))
    try { $stdout.Flush() } catch { }
    $child.ExitCode
}

# --- main --------------------------------------------------------------------------

# This script's arguments as the process received them (k51). -File hands the arguments
# after the script path to PowerShell's parameter binding, which re-parses those that start
# with "-" before they reach $args: pwsh splits -x:foo into -x and foo and drops --%, and
# -x: takes the next argument as its value. The process's argument vector (split by the
# C runtime's rules from its command line) is untouched by that. So when this process
# was started with -File and this script, the arguments are the ones after the script path
# there; otherwise (the script called inside another PowerShell session) they are $args.
# Which script -File started is not told by the vector's file name alone: an outer script
# of the same name, started with -File, that calls this one in process (`& ...`) would hand
# this one its own arguments (k70). So the caller says whether this script is the -File
# script ($FileCall, decided at script level below); the vector only says where the
# arguments start.
# Limit: -File can fail on a dash argument before this script runs (exit 1, PowerShell's
# own "argument "name" is not valid" message), which no reading of the vector recovers.
# Windows PowerShell 5.1 called directly rejected a lone "-" (CI 46027293350 and
# 46031834399) and passed "-:foo" (CI 46031834399); pwsh 7 called directly passed a lone
# "-" and rejected "-:foo" (CI 46031834399). So on Windows pass no lone "-" and nothing
# that begins with "-:" (README, Windows starter, entry arguments).
function Get-Arguments([string]$ScriptPath, [object[]]$Bound, [bool]$FileCall) {
    if (-not $FileCall) { return [string[]]$Bound }
    $argv = [Environment]::GetCommandLineArgs()
    $leaf = $ScriptPath.Substring($ScriptPath.LastIndexOfAny([char[]]'\/') + 1)
    # The host stops reading its own parameters at -File (also -f, -fi, -fil; - -- or /),
    # so the first one is the host's.
    for ($i = 1; $i -lt $argv.Count - 1; $i++) {
        if ($argv[$i] -notmatch '^(?:--?|/)(?:f|fi|fil|file)$') { continue }
        $path = $argv[$i + 1]
        if ($path.Substring($path.LastIndexOfAny([char[]]'\/') + 1) -eq $leaf) {
            if ($i + 2 -lt $argv.Count) { return [string[]]$argv[($i + 2)..($argv.Count - 1)] }
            return
        }
        break
    }
    [string[]]$Bound
}

function Invoke-GettyBun([string]$ScriptPath, [string[]]$Argv) {
    $Argv = @($Argv)
    $command = ''
    if ($Argv.Count -gt 0) { $command = $Argv[0] }
    # No file name: under Git Bash the user called getty-bun.sh, which forwards here.
    $usage = 'usage: run <entry> [args...] | run-ready <entry> [args...] | run-mcp <entry> [args...] (not on Windows) | ensure | status'
    if ($command -ceq 'run' -or $command -ceq 'run-ready') {
        if ($Argv.Count -lt 2) { Fail ('usage: ' + $command + ' <entry> [args...]') }
    } elseif ($command -ceq 'run-mcp') {
        # getty-bun.sh's stdio server mode; here it fails before anything else runs (k13).
        Fail ('run-mcp is not supported by ' + $ScriptPath + ': MCP servers through the PowerShell starter (and the Git Bash forwarding) are not available yet (k13)')
    } elseif ($command -ceq 'ensure' -or $command -ceq 'status') {
        if ($Argv.Count -ne 1) { Fail $usage }
    } else {
        Fail $usage
    }
    # BUN_OPTIONS would add Bun flags (a --preload, too) after --config and --no-env-file;
    # the others load code or move it outside the plugin: a preload, the inspector, module
    # resolution, a code cache, the macOS webview host (k40). Removed from this process, so
    # the probe and the entry inherit the environment without them; never through
    # ProcessStartInfo.EnvironmentVariables, which throws on names that differ only in case
    # (Path and PATH under MSYS or Cygwin). [NullString]::Value, not $null: PowerShell hands
    # $null to a string parameter as "", and from .NET 9 on (pwsh 7.5+) "" keeps an empty
    # variable instead of deleting it (an empty BUN_INSPECT_PRELOAD is a preload of "").
    # The user's values are kept first (docs/adr/0014): each variable below that is set, and
    # BUN_RUNTIME_TRANSPILER_CACHE_PATH, goes to GETTY_BUN_ORIG_<name>, marked by
    # GETTY_BUN_ENV_SAVED=1, so a target the entry starts later gets them back (the SDK's
    # restoreUserEnv). Only the outermost starter saves: with the marker set (a nested starter,
    # the Git Bash forwarding from getty-bun.sh) the values seen here are the cleaned ones.
    # Windows cannot tell an empty variable from an unset one before pwsh 7.5, so an empty
    # value is not kept there.
    if ($null -eq [Environment]::GetEnvironmentVariable('GETTY_BUN_ENV_SAVED')) {
        foreach ($name in @('BUN_OPTIONS', 'BUN_INSPECT_PRELOAD', 'BUN_INSPECT',
                'BUN_INSPECT_CONNECT_TO', 'NODE_PATH', 'NODE_COMPILE_CACHE', 'BUN_INTERNAL_WEBVIEW_HOST',
                'BUN_RUNTIME_TRANSPILER_CACHE_PATH')) {
            $value = [Environment]::GetEnvironmentVariable($name)
            if ($null -ne $value) { [Environment]::SetEnvironmentVariable('GETTY_BUN_ORIG_' + $name, $value) }
        }
        [Environment]::SetEnvironmentVariable('GETTY_BUN_ENV_SAVED', '1')
    }
    # Every case variant (k37): an inherited environment can hold BUN_OPTIONS and bun_options
    # side by side (set from Git Bash, MSYS or Cygwin), Bun 1.4.5 on Windows reads either, and
    # one removal by name takes only the first match. So once per variant found.
    $envNames = @([Environment]::GetEnvironmentVariables().Keys)
    foreach ($name in @('BUN_OPTIONS', 'BUN_INSPECT_PRELOAD', 'BUN_INSPECT',
            'BUN_INSPECT_CONNECT_TO', 'NODE_PATH', 'NODE_COMPILE_CACHE', 'BUN_INTERNAL_WEBVIEW_HOST',
            'BUN_RUNTIME_TRANSPILER_CACHE_PATH')) {
        foreach ($envName in $envNames) {
            if ($envName -ieq $name) { [Environment]::SetEnvironmentVariable($name, [NullString]::Value) }
        }
    }
    # 0 turns Bun's transpiler cache off, where unset lets Bun write one into the user's
    # cache directory for an entry that is not a bundle (k46); set after its variants are gone,
    # which a set alone would leave beside it.
    [Environment]::SetEnvironmentVariable('BUN_RUNTIME_TRANSPILER_CACHE_PATH', '0')

    $gettyHome = Get-GettyHome
    $null = Get-LockWait
    $pin = Read-Pin $ScriptPath
    # A platforms line without windows: nothing to do here, before any target detection.
    if ($pin.platforms.Length -gt 0 -and -not (' ' + $pin.platforms + ' ').Contains(' windows ')) {
        if ($command -ceq 'status') {
            Write-Bytes ([Console]::OpenStandardOutput()) ('{"pin":' + (ConvertTo-JsonString $pin.version) + ',"target":null,"slot":null,"state":"undeclared"}')
            return 0
        }
        $what = $command + ' skipped'
        if ($command -cne 'ensure') { $what += ' ' + (ConvertTo-OneLine $Argv[1]) }
        Write-Bytes ([Console]::OpenStandardError()) ('getty-bun: platform windows is not declared in the pin of ' + $ScriptPath +
            ' (platforms ' + $pin.platforms + '); ' + $what)
        return 0
    }
    Assert-Architecture
    $bunDir = [System.IO.Path]::Combine($gettyHome, 'runtimes', 'bun')
    $found = Find-Slot $bunDir $pin

    if ($command -ceq 'status') {
        if ($null -ne $found) {
            $target = $found.target
            $slot = $found.slot
            $state = $found.state
        } else {
            $target = Get-InstallTarget
            $null = Get-PinTarget $pin $target
            $slot = [System.IO.Path]::Combine($bunDir, $pin.version, $target)
            $state = Get-SlotState $slot $pin.version $target
        }
        Write-Bytes ([Console]::OpenStandardOutput()) ('{"pin":' + (ConvertTo-JsonString $pin.version) + ',"target":' + (ConvertTo-JsonString $target) +
            ',"slot":' + (ConvertTo-JsonString $slot) + ',"state":' + (ConvertTo-JsonString $state) + '}')
        return 0
    }
    if ($null -eq $found -and $command -ceq 'run-ready') {
        # Never installs: no lock, no staging, no download, nothing written. No CPU detection
        # either (Add-Type compiles C# on every hook): the line names the first candidate,
        # windows-x64, the slot an install on an AVX2 CPU publishes.
        $target = 'windows-x64'
        $null = Get-PinTarget $pin $target
        $slot = [System.IO.Path]::Combine($bunDir, $pin.version, $target)
        Write-Bytes ([Console]::OpenStandardError()) ('getty-bun: Bun ' + $pin.version + ' ' + $target + ' is not installed yet (' + $slot +
            '); run-ready skipped ' + (ConvertTo-OneLine $Argv[1]))
        return 0
    }
    $config = Initialize-BunConfig $bunDir
    $jobDll = [System.IO.Path]::Combine($gettyHome, 'cache', 'getty-bun', 'job1-clr' + [Environment]::Version.Major + '.dll')
    if ($null -eq $found) {
        $found = Install-Pinned $pin $bunDir $config
        Install-JobType $jobDll # after an install: the slot is published, the lock released
    } elseif ($found.state -cne 'ready') {
        Fail-Mismatch $found.slot $pin.version $found.target
    } elseif ($command -ceq 'ensure') {
        Install-JobType $jobDll
    }
    if ($command -ceq 'ensure') { return 0 }

    # run, run-ready: the consumer root is the parent of this starter's directory, never the cwd.
    $root = [System.IO.Path]::GetDirectoryName([System.IO.Path]::GetDirectoryName($ScriptPath))
    $entry = $root + [System.IO.Path]::DirectorySeparatorChar + $Argv[1].Replace([char]'/', [System.IO.Path]::DirectorySeparatorChar)
    $rest = @()
    if ($Argv.Count -gt 2) { $rest = $Argv[2..($Argv.Count - 1)] }
    $exe = [System.IO.Path]::Combine($found.slot, 'bin', 'bun.exe')
    # Bun's flags before the entry, the entry's own arguments untouched after it; the working
    # directory stays the caller's (process.cwd() is part of the SDK's interface).
    Invoke-Bun $exe (@('--no-install', ('--config=' + $config), '--no-env-file', $entry) + $rest) $jobDll
}

# This script is the process's -File script when nothing called it: no invocation line
# (an in-process call shows its `&` line, -Command its command) and no calling script
# ($MyInvocation.PSCommandPath names it; empty under -Command too, so not alone). Both are
# properties: Get-PSCallStack, which this used first, loads Microsoft.PowerShell.Utility,
# +86 to +295 ms per run-ready hook, the two properties +5 to +14 ms (k70). Executed on
# Windows test machine (Windows 11 build 26300, 5.1.26100, pwsh 7.6.9), 2026-12-08: true for -File
# (direct, cmd /c, nested in -Command), the polyglot and the Git Bash forwarding; false
# for -Command &, dot-sourced, -EncodedCommand and an outer -File script calling with &
# or dot-sourcing.
$fileCall = [string]::IsNullOrEmpty($MyInvocation.Line) -and [string]::IsNullOrEmpty($MyInvocation.PSCommandPath)
$exitCode = 1
try {
    $result = @(Invoke-GettyBun $PSCommandPath @(Get-Arguments $PSCommandPath $args $fileCall))
    if ($result.Count -ne 1 -or $result[0] -isnot [int]) { Fail ('internal error: ' + $result.Count + ' values instead of one exit code') }
    $exitCode = $result[0]
} catch {
    # Constrained Language Mode (AppLocker or WDAC script enforcement) refuses the .NET calls
    # this starter is made of (k16). Checked here, not up front, so FullLanguage pays nothing:
    # every path from the top reaches a refused call ([Environment] in Get-Arguments or
    # Invoke-GettyBun, [System.Exception] in Fail) before anything is written, and no inner
    # catch is on the way. Get-Cause and Write-Bytes are refused too, so this comes first.
    # Write-Error is the one way to stderr left there (5.1 adds its error block around the
    # line); Continue keeps the script's 'Stop' from making it a terminating error.
    if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
        Write-Error -Message ('getty-bun: PowerShell runs ' + $PSCommandPath + ' in ' + $ExecutionContext.SessionState.LanguageMode +
            ' mode; the starter needs FullLanguage (AppLocker or WDAC script enforcement must allow this script)') -ErrorAction Continue
        exit 1
    }
    $cause = Get-Cause $_.Exception
    $message = $cause.Message
    if (-not $cause.Data.Contains('getty-bun')) { $message = 'unexpected error at line ' + $_.InvocationInfo.ScriptLineNumber + ': ' + $message }
    try { Write-Bytes ([Console]::OpenStandardError()) ('getty-bun: ' + $message.Replace("`r", ' ').Replace("`n", ' ')) } catch { }
    $exitCode = 1
}
exit $exitCode
