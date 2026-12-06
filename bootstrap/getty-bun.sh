#!/bin/sh
# getty-bun.sh: the POSIX starter of Getty's Bun runtime (Linux, macOS).
#
#   sh <root>/bootstrap/getty-bun.sh run <entry> [args...]         ensure, then exec the pinned Bun
#   sh <root>/bootstrap/getty-bun.sh run-ready <entry> [args...]   as run, but skip (exit 0) if not installed
#   sh <root>/bootstrap/getty-bun.sh run-mcp <entry> [args...]     as run for a stdio MCP server, never installs:
#                                                                  waits for the slot, else a stub server
#   sh <root>/bootstrap/getty-bun.sh ensure                        install the pinned Bun if missing
#   sh <root>/bootstrap/getty-bun.sh status                        one JSON object on stdout
#
# Contract: bootstrap/README.md and docs/plan.md in getty-bun. stdout belongs to the
# entry; every starter failure is one "getty-bun: " line on stderr and exit 1 (run-mcp:
# the line, then the stub server).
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

default_mirror=https://github.com/oven-sh/bun/releases/download
nl='
'

# run-mcp: a host that sees its MCP server end before initialize may block it (Claude
# Code: about 15 minutes), so in that mode every failure becomes the stub server below.
mcp=
pin_version=
if [ "${1-}" = run-mcp ]; then mcp=1; fi

fail() {
  printf 'getty-bun: %s\n' "$1" >&2
  if [ -n "$mcp" ]; then mcp_stub "$1"; fi
  exit 1
}

usage() {
  fail "usage: getty-bun.sh run <entry> [args...] | run-ready <entry> [args...] | run-mcp <entry> [args...] | ensure | status"
}

# The stub: a JSON-RPC server without tools on stdin/stdout, one message per line, until
# end of input (exit 0). Only the top-level "id" and "method" count (the scan tracks depth
# and strings); every request gets an answer with its id verbatim, notifications none, a
# line that is no JSON object is skipped. initialize echoes the client's protocolVersion.
# shellcheck disable=SC2016 # awk code, expanded by awk
mcp_stub_awk='
function jstr(s,   o, i, c, k) {
  o = ""
  for (i = 1; i <= length(s); i++) {
    c = substr(s, i, 1)
    if (c == "\\" || c == "\"") o = o "\\" c
    else if ((k = index(ctrl, c)) > 0) o = o sprintf("\\u%04x", k)
    else o = o c
  }
  return "\"" o "\""
}
function val(d, t) {
  if (d == 1 && key[1] == "id") id = t
  else if (d == 1 && key[1] == "method") method = t
  else if (d == 2 && inp && key[2] == "protocolVersion") pv = t
}
function parse(s,   n, i, j, c, d, t, done) {
  id = ""; method = ""; pv = ""; inp = 0; d = 0; done = 0
  n = length(s)
  for (i = 1; i <= n; i++) {
    c = substr(s, i, 1)
    if (c == " " || c == "\t" || c == "\r") continue
    if (d == 0) {
      if (done || c != "{") return 0
      d = 1; obj[1] = 1; expk[1] = 1
      continue
    }
    if (c == "\"") {
      for (j = i + 1; j <= n; j++) {
        t = substr(s, j, 1)
        if (t == "\\") j++
        else if (t == "\"") break
      }
      if (j > n) return 0
      t = substr(s, i, j - i + 1)
      i = j
      if (obj[d] && expk[d]) { key[d] = substr(t, 2, length(t) - 2); expk[d] = 0 }
      else val(d, t)
    } else if (c == "{" || c == "[") {
      d++; obj[d] = c == "{"; expk[d] = obj[d]; key[d] = ""
      if (d == 2) inp = obj[2] && key[1] == "params"
    } else if (c == "}" || c == "]") {
      if (obj[d] != (c == "}")) return 0
      if (--d == 0) done = 1
    } else if (c == ",") {
      expk[d] = obj[d]
    } else if (c != ":") {
      for (j = i; j <= n; j++) if (index(",]} \t\r", substr(s, j, 1))) break
      val(d, substr(s, i, j - i))
      i = j - 1
    }
  }
  return done
}
function reply(r) {
  printf "{\"jsonrpc\":\"2.0\",\"id\":%s,%s}\n", id, r
  fflush()
}
BEGIN {
  for (k = 1; k < 32; k++) ctrl = ctrl sprintf("%c", k)
  info = "\"capabilities\":{\"tools\":{}},\"serverInfo\":{\"name\":\"getty-bun-stub\",\"version\":" \
    jstr(ENVIRON["getty_bun_stub_version"]) "},\"instructions\":" jstr(ENVIRON["getty_bun_stub_note"])
}
{
  if (!parse($0) || id !~ /^("|-?[0-9])/ || method !~ /^"/) next
  m = substr(method, 2, length(method) - 2)
  gsub(/\\\//, "/", m)
  if (m == "initialize") {
    if (pv !~ /^"/) pv = "\"2025-06-18\""
    reply("\"result\":{\"protocolVersion\":" pv "," info "}")
  } else if (m == "tools/list") reply("\"result\":{\"tools\":[]}")
  else if (m == "tools/call") reply("\"result\":{\"content\":[]}")
  else if (m == "ping") reply("\"result\":{}")
  else reply("\"error\":{\"code\":-32601,\"message\":\"Method not found\"}")
}'

# Becomes the stub by exec, so the host's PID answers and a signal ends it by default.
# The traps go first: BusyBox sh may run its awk applet in this process, handlers kept.
# mawk reads a pipe in blocks unless -W interactive; other awks answer line by line.
mcp_stub() {
  trap - EXIT HUP INT TERM
  getty_bun_stub_version=${pin_version:-unknown}
  getty_bun_stub_note="getty-bun could not start this MCP server: $1. It runs as a stub without tools for this session; the real server is there from the next session once that is resolved."
  LC_ALL=C
  export getty_bun_stub_version getty_bun_stub_note LC_ALL
  set -- awk
  case $(awk -W version 2>/dev/null </dev/null) in
    mawk*) set -- awk -W interactive ;;
  esac
  exec "$@" "$mcp_stub_awk"
}

# Under Git Bash, MSYS2 and Cygwin the PowerShell starter owns the slot and its lock, so
# this starter hands every call to the getty-bun.ps1 next to it, arguments unchanged, by
# exec: exit code, stdin, stdout and stderr are PowerShell's. The one exception is a stdin
# that is a character device but no terminal (/dev/null, but also /dev/zero, /dev/urandom,
# /dev/full or /dev/clipboard, which PowerShell then reads as empty input): PowerShell
# gets an empty pipe instead, and its exit code becomes this shell's. Must not return.
forward_to_powershell() {
  _ps1=${0%.sh}.ps1
  [ -f "$_ps1" ] || fail "under $os this starter forwards to $(one_line "$_ps1"), which is missing"
  command -v cygpath >/dev/null 2>&1 || fail "under $os this starter needs cygpath to forward to $(one_line "$_ps1")"
  _ps1w=$(cygpath -w -a -- "$_ps1" 2>/dev/null) || _ps1w=
  [ -n "$_ps1w" ] || fail "cygpath cannot convert $(one_line "$_ps1") to a Windows path"
  # Windows PowerShell 5.1 by its fixed path; SYSTEMROOT is a Windows path.
  _ps=
  _sr=${SYSTEMROOT:-${SystemRoot-}}
  if [ -n "$_sr" ]; then
    _sr=$(cygpath -u -- "$_sr" 2>/dev/null) || _sr=
  fi
  if [ -n "$_sr" ] && [ -x "$_sr/System32/WindowsPowerShell/v1.0/powershell.exe" ]; then
    _ps=$_sr/System32/WindowsPowerShell/v1.0/powershell.exe
  else
    _ps=$(command -v powershell.exe 2>/dev/null) || _ps=$(command -v pwsh.exe 2>/dev/null) || _ps=
  fi
  if [ -z "$_ps" ] || [ ! -x "$_ps" ]; then
    fail "under $os this starter needs Windows PowerShell: no executable \$SYSTEMROOT/System32/WindowsPowerShell/v1.0/powershell.exe, powershell.exe or pwsh.exe on PATH"
  fi
  # A POSIX GETTY_HOME becomes the Windows path PowerShell needs; an empty or relative one
  # passes unchanged, so getty-bun.ps1 rejects it as getty-bun.sh would.
  case ${GETTY_HOME-} in
    /*)
      _gh=$(cygpath -w -- "$GETTY_HOME" 2>/dev/null) || _gh=
      [ -n "$_gh" ] || fail "cygpath cannot convert GETTY_HOME '$(one_line "$GETTY_HOME")' to a Windows path"
      GETTY_HOME=$_gh
      export GETTY_HOME
      ;;
  esac
  # No MSYS path conversion of the arguments. Both variables reach PowerShell, Bun and the
  # entry (bootstrap/README.md, "Windows starter").
  MSYS_NO_PATHCONV=1
  MSYS2_ARG_CONV_EXCL='*'
  export MSYS_NO_PATHCONV MSYS2_ARG_CONV_EXCL
  # Under MSYS a native program whose stdin is /dev/null (MSYS's name for a NUL handle, as
  # Bun's stdin "ignore" gives) may block reading it; an empty pipe reads as end of input
  # (bootstrap/README.md, "Limit: Git Bash with a NUL stdin"). So a stdin that is a
  # character device but no terminal becomes an empty pipe; a terminal, pipe, file or
  # closed stdin still goes to PowerShell by exec.
  if [ ! -t 0 ] && [ -c /dev/stdin ]; then
    # Nothing to clean up here, and the signal trap's message would be wrong once Bun runs.
    trap - EXIT HUP INT TERM
    : | "$_ps" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$_ps1w" "$@"
    exit $?
  fi
  exec "$_ps" -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$_ps1w" "$@"
}

# Staging and the .installing record of this process; removed on every exit. A running
# download and its watchdog (children of this shell, not yet reaped) are stopped; the
# partial archive in .downloads stays for the next install to resume.
stage=
installing=
dl_pid=
wd_pid=
on_exit() {
  if [ -n "$wd_pid" ]; then kill "$wd_pid" 2>/dev/null; fi
  if [ -n "$dl_pid" ]; then kill "$dl_pid" 2>/dev/null; fi
  if [ -n "$stage" ]; then rm -rf -- "$stage" 2>/dev/null; fi
  if [ -n "$installing" ]; then rm -f -- "$installing" "$installing.$$" 2>/dev/null; fi
  stage=
  installing=
  dl_pid=
  wd_pid=
}
trap on_exit EXIT
# Clean up before the message: stderr may already be gone when a host kills the hook.
trap 'on_exit; fail "stopped by a signal before Bun started"' HUP INT TERM
# run-mcp ends on a signal with 128 + n, never as a stub; the first handled signal counts
# (two arriving at once may be handled in signal-number order).
mcp_signal() {
  trap '' HUP INT TERM
  exit "$1"
}
if [ -n "$mcp" ]; then
  trap 'mcp_signal 129' HUP
  trap 'mcp_signal 130' INT
  trap 'mcp_signal 143' TERM
fi

# --- target ------------------------------------------------------------------------

unsupported() {
  fail "unsupported target $1${2:+ ($2)}: getty-bun.sh supports linux-x64, linux-x64-baseline, linux-aarch64, darwin-x64 and darwin-aarch64"
}

# First CPU's flags line only: one sed that stops there, no shell loop over the file.
has_avx2() {
  [ -r /proc/cpuinfo ] || return 1
  _l=$(sed -n '/^flags[[:space:]]*:/{p;q;}' /proc/cpuinfo 2>/dev/null) || return 1
  case " ${_l#*:} " in *" avx2 "*) return 0 ;; esac
  return 1
}

# A slot path is taken when anything is there; slot_state decides whether it is usable.
slot_exists() {
  [ -e "$1" ] || [ -L "$1" ]
}

# Needs $platform, $mach, $bun_root and $pin_version.
detect_target() {
  case $mach in
    x86_64 | amd64) arch=x64 ;;
    aarch64 | arm64) arch=aarch64 ;;
    *) arch=$mach ;;
  esac
  case $platform in
    linux)
      case $arch in
        x64) _ld=/lib64/ld-linux-x86-64.so.2 ;;
        aarch64) _ld=/lib/ld-linux-aarch64.so.1 ;;
        *) unsupported "linux-$arch" ;;
      esac
      if [ ! -e "$_ld" ]; then
        for _f in /lib/ld-musl-*.so.1; do
          if [ -e "$_f" ]; then unsupported "linux-$arch-musl" "musl libc $_f, no glibc $_ld"; fi
        done
      fi
      ;;
    darwin)
      case $arch in
        # A shell under Rosetta 2 on Apple silicon reports x86_64; the native Bun runs there.
        x64) if [ "$(/usr/sbin/sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ]; then arch=aarch64; fi ;;
        aarch64) ;;
        *) unsupported "darwin-$arch" ;;
      esac
      ;;
    *) unsupported "$platform-$arch" ;;
  esac
  target=$platform-$arch
  # Linux x64: the first slot that exists of linux-x64, then linux-x64-baseline (a
  # mismatching linux-x64 is taken, and fails closed); the CPU only when neither exists.
  if [ "$target" = linux-x64 ]; then
    if slot_exists "$bun_root/$pin_version/linux-x64"; then
      :
    elif slot_exists "$bun_root/$pin_version/linux-x64-baseline" || ! has_avx2; then
      target=linux-x64-baseline
    fi
  fi
}

# --- pin ---------------------------------------------------------------------------

# The pin block of this file (format: bootstrap/README.md): version, platforms (empty
# when the block has no platforms line) and the target lines.
read_pin() {
  pin_version='' pin_platforms='' pin_targets='' _in=''
  [ -r "$0" ] || fail "cannot read the starter $0 to find its pin"
  while IFS= read -r _l; do
    case $_l in
      '# >>> getty-bun pin: generated, do not edit >>>') _in=1 ;;
      '# <<< getty-bun pin <<<') if [ -n "$_in" ]; then break; fi ;;
      '# version '*) if [ -n "$_in" ]; then pin_version=${_l#'# version '}; fi ;;
      '# platforms '*) if [ -n "$_in" ]; then pin_platforms=${_l#'# platforms '}; fi ;;
      '# target '*) if [ -n "$_in" ]; then pin_targets=$pin_targets$nl$_l; fi ;;
    esac
  done <"$0"
  [ -n "$_in" ] || fail "no pin block in $0"
  [ -n "$pin_version" ] || fail "the pin block in $0 has no version line"
}

# The pin's line for $target: archive, SHA256, member.
pin_target() {
  case $pin_targets$nl in
    *"$nl# target $target "*) ;;
    *) fail "the pin block in $0 has no line for target $target" ;;
  esac
  _r=${pin_targets#*"$nl# target $target "}
  _r=${_r%%"$nl"*}
  pin_archive=${_r%% *}
  _r=${_r#* }
  pin_sha256=${_r%% *}
  pin_member=${_r#* }
}

# A pin with a platforms line that does not list this platform: do nothing, exit 0.
undeclared() {
  if [ "$cmd" = status ]; then
    printf '{"pin":"%s","target":null,"slot":null,"state":"undeclared"}\n' "$pin_version"
    exit 0
  fi
  if [ -n "$mcp" ]; then
    fail "platform $(one_line "$platform") is not declared in the pin of $0 (platforms $pin_platforms); no Bun for $(one_line "$entry")"
  fi
  _what="$cmd skipped"
  if [ "$cmd" != ensure ]; then _what="$_what $(one_line "$entry")"; fi
  printf 'getty-bun: platform %s is not declared in the pin of %s (platforms %s); %s\n' \
    "$(one_line "$platform")" "$0" "$pin_platforms" "$_what" >&2
  exit 0
}

# --- slot --------------------------------------------------------------------------

# state: ready (receipt version and target match the pin, bin/bun is a non-empty
# executable), missing (no slot), mismatch (anything else). Reads the first three lines
# of the canonical receipt (bootstrap/README.md); no JSON parse, no hashing, no Bun start.
# An empty bin/bun would "run" as an empty script with exit 0, so it is a mismatch.
slot_state() {
  if [ ! -e "$slot" ] && [ ! -L "$slot" ]; then
    state=missing
    return 0
  fi
  state=mismatch
  if [ ! -f "$slot/receipt.json" ] || [ ! -r "$slot/receipt.json" ] ||
    [ ! -f "$slot/bin/bun" ] || [ ! -x "$slot/bin/bun" ] || [ ! -s "$slot/bin/bun" ]; then
    return 0
  fi
  _r1='' _r2='' _r3=''
  {
    IFS= read -r _r1
    IFS= read -r _r2
    IFS= read -r _r3
  } <"$slot/receipt.json"
  if [ "$_r1" = "{" ] &&
    [ "$_r2" = "  \"version\": \"$pin_version\"," ] &&
    [ "$_r3" = "  \"target\": \"$target\"," ]; then
    state=ready
  fi
  return 0
}

fail_mismatch() {
  fail "slot $slot does not match the pin $pin_version $target (receipt.json or bin/bun); it is left untouched, remove it to reinstall"
}

ensure_slot() {
  slot_state
  case $state in
    ready) return 0 ;;
    mismatch) fail_mismatch ;;
  esac
  install
}

# run-mcp never installs (no lock, staging or download): it polls the slot about every
# 0.25 s for at most $mcp_wait seconds, for the install a SessionStart ensure is running.
mcp_wait_slot() {
  slot_state
  _n=$((mcp_wait * 4))
  while [ "$state" = missing ] && [ "$_n" -gt 0 ]; do
    if sleep 0.25 2>/dev/null; then
      _n=$((_n - 1))
    else
      sleep 1
      _n=$((_n - 4))
    fi
    slot_state
  done
  case $state in
    missing) fail "Bun $pin_version $target is not installed yet ($slot); run-mcp waited $mcp_wait s for it and serves a stub for $(one_line "$entry")" ;;
    mismatch) fail_mismatch ;;
  esac
}

# --- install -----------------------------------------------------------------------

need_tools() {
  # macOS has no flock(1); its perl takes the same flock(2) lock (take_lock).
  _lt=flock
  if [ "$platform" = darwin ]; then _lt=perl; fi
  for _t in "$_lt" mktemp; do
    command -v "$_t" >/dev/null 2>&1 || fail "$_t not found on PATH; it is needed to install Bun into $slot"
  done
  # The extractor: Info-ZIP unzip (without an archive, -Z1 prints its usage and exits 0;
  # BusyBox's unzip has no -Z), else bsdtar, else a python3 that can import the modules
  # it needs (python3-minimal cannot). BusyBox's unzip is never used: its list drops a
  # leading ../ or / from names, which check_members must see.
  if command -v unzip >/dev/null 2>&1 && (no_unzip_options && unzip -Z1 </dev/null >/dev/null 2>&1); then
    unzipper=unzip
  elif command -v bsdtar >/dev/null 2>&1; then
    unzipper=bsdtar
  elif command -v python3 >/dev/null 2>&1 &&
    python3 -I -c 'import zipfile,zlib,shutil' </dev/null >/dev/null 2>&1; then
    unzipper=python3
  else
    fail "no Info-ZIP unzip, bsdtar or python3 found on PATH (BusyBox unzip is not used); one is needed to install Bun into $slot"
  fi
  if command -v sha256sum >/dev/null 2>&1; then
    hasher=sha256sum
  elif command -v shasum >/dev/null 2>&1; then
    hasher=shasum
  else
    fail "neither sha256sum nor shasum found on PATH; one is needed to install Bun into $slot"
  fi
  if command -v curl >/dev/null 2>&1; then
    fetcher=curl
  elif command -v wget >/dev/null 2>&1; then
    fetcher=wget
  else
    fail "neither curl nor wget found on PATH; one is needed to install Bun into $slot"
  fi
}

# python3 as the extractor: "l <zip>" lists the names, one per line, control characters
# as ^X the way unzip -Z1 shows them, so no name spans two lines; "x <zip> <member>"
# writes that member to stdout. -I keeps the user's cwd (a zipfile.py there) and PYTHON*
# variables out.
py_zip='import sys,zipfile
z=zipfile.ZipFile(sys.argv[2])
if sys.argv[1]=="l":
 e=lambda n:"".join(c if " "<=c!="\x7f" else "^"+chr(ord(c)^64) for c in n)
 sys.stdout.buffer.write("".join(e(n)+"\n" for n in z.namelist()).encode("utf-8","replace"))
else:
 import shutil;shutil.copyfileobj(z.open(sys.argv[3]),sys.stdout.buffer)'

# Options the caller's environment would add to the extractor: Info-ZIP reads UNZIP and
# UNZIPOPT (unzip), ZIPINFO and ZIPINFOOPT (unzip -Z), bsdtar TAR_READER_OPTIONS and
# TAR_WRITER_OPTIONS. They could hide an entry, select another member, convert the binary
# as text or change how names are decoded. Called only in a subshell, so the entry still
# gets them; python3 runs with -I, which ignores the PYTHON* variables.
no_unzip_options() {
  unset UNZIP UNZIPOPT ZIPINFO ZIPINFOOPT TAR_READER_OPTIONS TAR_WRITER_OPTIONS
}

# The names in $archive_file, one per line; a name's control characters come escaped
# (unzip -Z1 and python3: ^J, bsdtar: \n).
list_archive() (
  no_unzip_options
  case $unzipper in
    unzip) unzip -Z1 "$archive_file" ;;
    bsdtar) bsdtar -tf "$archive_file" ;;
    *) python3 -I -c "$py_zip" l "$archive_file" ;;
  esac
)

# Writes the member $pin_member of $archive_file to stdout.
extract_member() (
  no_unzip_options
  case $unzipper in
    unzip) unzip -p "$archive_file" "$pin_member" ;;
    bsdtar) bsdtar -xOf "$archive_file" "$pin_member" ;;
    *) python3 -I -c "$py_zip" x "$archive_file" "$pin_member" ;;
  esac
)

one_line() {
  printf '%s' "$1" | tr '\n\r\t' '   '
}

# _h: the SHA256 of file $1.
sha256_of() {
  if [ "$hasher" = sha256sum ]; then
    _h=$(sha256sum 2>/dev/null <"$1") || fail "sha256sum failed on $1"
  else
    _h=$(shasum -a 256 2>/dev/null <"$1") || fail "shasum -a 256 failed on $1"
  fi
  _h=${_h%% *}
}

# _json: $1 as a JSON string literal (callers reject control characters first).
json_string() {
  _s=$1 _o=
  while :; do
    case $_s in
      *[\\\"]*) ;;
      *) break ;;
    esac
    _p=${_s%%[\\\"]*}
    _c=${_s#"$_p"}
    _c=${_c%"${_c#?}"}
    _o=$_o$_p\\$_c
    _s=${_s#"$_p"?}
  done
  _json=\"$_o$_s\"
}

install() {
  need_tools
  mkdir -p -- "$lock_dir" 2>/dev/null || fail "cannot create the lock directory $lock_dir"
  (: >>"$lock") 2>/dev/null || fail "cannot open the lock file $lock"
  # The lock is held only inside this group: fd 9 closes when the group ends, before
  # any exec of Bun, so an entry never inherits it.
  {
    install_locked
  } 9>>"$lock"
}

# Takes the exclusive flock(2) lock on fd 9, waiting at most $lock_wait seconds: exit 0
# locked, 3 timed out, anything else failed. The lock belongs to the open file, which this
# shell keeps on fd 9, so it outlives the flock or perl process that took it.
take_lock() {
  if [ "$platform" != darwin ]; then
    flock -x -w "$lock_wait" -E 3 9 2>/dev/null
    return
  fi
  # shellcheck disable=SC2016 # perl code, expanded by perl
  perl -e 'use strict; use Fcntl qw(:flock); use Time::HiRes qw(time sleep);
    open(my $h, ">>&=", 9) or exit 1;
    my $end = time + $ARGV[0];
    until (flock($h, LOCK_EX | LOCK_NB)) {
      exit 1 unless $!{EWOULDBLOCK};
      exit 3 if time >= $end;
      sleep 0.05;
    }
    exit 0;' "$lock_wait" 2>/dev/null
}

install_locked() {
  take_lock
  _rc=$?
  if [ "$_rc" -ne 0 ]; then
    slot_state
    if [ "$state" = ready ]; then return 0; fi
    if [ "$_rc" -eq 3 ]; then
      _see=
      if [ -f "$lock_dir/.installing" ]; then _see="; see $lock_dir/.installing"; fi
      fail "timed out after $lock_wait s waiting for the install lock $lock$_see"
    fi
    fail "cannot lock $lock ($_lt exit $_rc)"
  fi
  # Another process may have published while this one waited.
  slot_state
  case $state in
    ready) return 0 ;;
    mismatch) fail_mismatch ;;
  esac

  mkdir -p -- "$staging_root" 2>/dev/null || fail "cannot create the staging directory $staging_root"
  stage=$(mktemp -d "$staging_root/XXXXXXXX" 2>/dev/null) || {
    stage=
    fail "cannot create a staging directory in $staging_root"
  }
  write_installing

  url=$mirror/bun-v$pin_version/$pin_archive
  # The archive downloads into the store, where an interrupted install leaves it for the
  # next one to resume; only the holder of this target's lock touches it.
  part_dir=$bun_root/.downloads/$pin_version/$target
  part=$part_dir/$pin_archive.part
  mkdir -p -- "$part_dir" 2>/dev/null || fail "cannot create the download directory $part_dir"
  if [ "$fetcher" = curl ]; then
    fetch -C -
    # 33: the server ignored the range, and curl wrote nothing; start the file over.
    if [ "$_rc" -eq 33 ]; then
      rm -f -- "$part" 2>/dev/null
      fetch
    fi
  else
    # wget -c starts the file over by itself when the server ignores the range.
    fetch -c
  fi
  if [ "$_rc" -ne 0 ]; then
    _err=
    if [ -s "$stage/download.err" ]; then _err=$(cat -- "$stage/download.err" 2>/dev/null); fi
    fail "download of $url failed ($fetcher exit $_rc): $(one_line "$_err")"
  fi

  sha256_of "$part"
  if [ "$_h" != "$pin_sha256" ]; then
    rm -f -- "$part" 2>/dev/null
    fail "checksum mismatch for $url: sha256 $_h, pinned $pin_sha256; nothing was published"
  fi
  archive_file=$stage/archive.zip
  mv -- "$part" "$archive_file" 2>/dev/null || fail "cannot move $part to $archive_file"

  check_members
  mkdir -p -- "$stage/slot/bin" 2>/dev/null || fail "cannot create $stage/slot/bin"
  extract_member </dev/null 2>/dev/null >"$stage/slot/bin/bun" 9>&- ||
    fail "cannot extract $pin_member from $url ($unzipper failed)"
  chmod 755 "$stage/slot/bin/bun" 2>/dev/null || fail "cannot chmod $stage/slot/bin/bun"

  # The same isolation as the entry's start below (main unsets BUN_OPTIONS and others).
  _v=$("$stage/slot/bin/bun" --config=/dev/null --no-env-file --version </dev/null 2>/dev/null 9>&-) ||
    fail "the Bun from $url does not run ($stage/slot/bin/bun --version failed); nothing was published"
  [ "$_v" = "$pin_version" ] ||
    fail "version mismatch: the Bun from $url reports '$(one_line "$_v")', pinned $pin_version; nothing was published"

  sha256_of "$stage/slot/bin/bun"
  _now=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  printf '{\n  "version": "%s",\n  "target": "%s",\n  "archiveSha256": "%s",\n  "contractVersion": 1,\n  "archive": "%s",\n  "member": "%s",\n  "binarySha256": "%s",\n  "executable": "bin/bun",\n  "verifiedAt": "%s"\n}\n' \
    "$pin_version" "$target" "$pin_sha256" "$pin_archive" "$pin_member" "$_h" "$_now" \
    2>/dev/null >"$stage/slot/receipt.json" || fail "cannot write $stage/slot/receipt.json"

  mkdir -p -- "$bun_root/$pin_version" 2>/dev/null || fail "cannot create $bun_root/$pin_version"
  if [ -e "$slot" ] || [ -L "$slot" ]; then
    fail "slot $slot appeared during the install; it is left untouched"
  fi
  mv -- "$stage/slot" "$slot" 2>/dev/null || fail "cannot publish $slot (rename from $stage failed)"

  on_exit
}

# Downloads $url into $part with the fetcher's extra arguments "$@" (resume); _rc is the
# fetcher's exit code. -q (first) and --no-config: no ~/.curlrc or wgetrc changes the
# download. The fetcher runs in the background beside a watchdog that stops it once this
# shell is gone, so a SIGKILL of the starter leaves no download running for more than
# about a second; a signal this shell traps stops both through on_exit. Neither holds the
# lock (fd 9) nor the caller's stdin, stdout or stderr.
fetch() {
  if [ "$fetcher" = curl ]; then
    set -- curl -q -fsS -L --connect-timeout 30 --speed-limit 1024 --speed-time 60 "$@" -o "$part" "$url"
  else
    set -- wget --no-config -q -T 60 "$@" -O "$part" "$url"
  fi
  "$@" </dev/null >/dev/null 2>"$stage/download.err" 9>&- &
  dl_pid=$!
  _me=$$
  (
    while kill -0 "$_me" 2>/dev/null; do sleep 1; done
    kill "$dl_pid" 2>/dev/null
  ) </dev/null >/dev/null 2>&1 9>&- &
  wd_pid=$!
  wait "$dl_pid"
  _rc=$?
  dl_pid=
  kill "$wd_pid" 2>/dev/null
  wd_pid=
}

# The archive is a zip (bsdtar would read tar, cpio and more) and holds exactly the member
# plus directory entries of its parents.
check_members() {
  # shellcheck disable=SC2046 # split od's four hex bytes into $1..$4
  set -- $(od -An -tx1 -N4 "$archive_file" 2>/dev/null)
  [ "${1-}${2-}${3-}${4-}" = 504b0304 ] ||
    fail "the archive from $url is no zip archive (it does not begin with PK\\003\\004)"
  _list=$(list_archive </dev/null 2>/dev/null 9>&-) ||
    fail "cannot list the entries of the archive from $url ($unzipper failed)"
  _found=0
  _rest=$_list$nl
  while [ -n "$_rest" ]; do
    _e=${_rest%%"$nl"*}
    _rest=${_rest#*"$nl"}
    if [ "$_e" = "$pin_member" ]; then
      _found=$((_found + 1))
      continue
    fi
    case $_e in
      */) case $pin_member in "$_e"?*) continue ;; esac ;;
    esac
    fail "unexpected entry '$(one_line "$_e")' in the archive from $url (expected only $pin_member)"
  done
  [ "$_found" -eq 1 ] ||
    fail "the archive from $url holds the member $pin_member $_found times, expected once"
}

# Diagnostics for a waiter; never ownership (installation-locking.md).
write_installing() {
  installing=$lock_dir/.installing
  _comm=sh _start=null _env=null
  if [ -r "/proc/$$/comm" ]; then IFS= read -r _comm <"/proc/$$/comm"; fi
  if [ -r "/proc/$$/stat" ] && [ -r /proc/sys/kernel/random/boot_id ]; then
    IFS= read -r _stat <"/proc/$$/stat"
    IFS= read -r _boot </proc/sys/kernel/random/boot_id
    set -f
    # shellcheck disable=SC2086 # split the fields after "(comm) "; field 22 is starttime
    set -- ${_stat##*) }
    set +f
    if [ "$#" -ge 20 ]; then
      shift 19
      _start="\"boot:$_boot/start-ticks:$1\""
    fi
  fi
  if [ -r /proc/sys/kernel/hostname ]; then
    IFS= read -r _host </proc/sys/kernel/hostname
    json_string "$_host/linux/uid-$(id -u 2>/dev/null)"
    _env=$_json
  fi
  json_string "$_comm"
  printf '{\n  "schemaVersion": 1,\n  "pid": %s,\n  "processName": %s,\n  "processStartToken": %s,\n  "installId": "%s",\n  "environmentId": %s,\n  "requestedVersion": "%s",\n  "target": "%s"\n}\n' \
    "$$" "$_json" "$_start" "${stage##*/}" "$_env" "$pin_version" "$target" \
    2>/dev/null >"$installing.$$" || fail "cannot write $installing.$$"
  mv -f -- "$installing.$$" "$installing" 2>/dev/null || fail "cannot write $installing"
}

# --- main --------------------------------------------------------------------------

# BUN_OPTIONS adds flags to every Bun start, --preload included and even past --config,
# and the cwd of a hook is the user's project. The others, untouched by --config, load
# code or move it outside the plugin: BUN_INSPECT_PRELOAD (preload), BUN_INSPECT*
# (debugger), NODE_PATH (module path), NODE_COMPILE_CACHE (a code cache), and a macOS
# webview host that replaces the entry. BUN_RUNTIME_TRANSPILER_CACHE_PATH=0 turns Bun's
# transpiler cache off instead of letting Bun pick its default directory in the user's
# cache.
# Done here, before the Git Bash forwarding, so the staging probe, the entry and
# PowerShell's Bun all start with this environment.
#
# The user's values are not lost: before the cleanup, each of these variables (and
# BUN_RUNTIME_TRANSPILER_CACHE_PATH, which is set below) that is set goes to
# GETTY_BUN_ORIG_<name>, and GETTY_BUN_ENV_SAVED=1 marks the copy (docs/adr/0014). Bun
# does not read them, and a target the entry starts later (claude, codex) gets the user's
# environment back from them (the SDK's restoreUserEnv). Only the outermost starter saves:
# with the marker already set (a nested starter, the Git Bash forwarding into PowerShell)
# the variables seen here are the cleaned ones.
if [ -z "${GETTY_BUN_ENV_SAVED+set}" ]; then
  for _n in BUN_OPTIONS BUN_INSPECT_PRELOAD BUN_INSPECT BUN_INSPECT_CONNECT_TO NODE_PATH \
    NODE_COMPILE_CACHE BUN_INTERNAL_WEBVIEW_HOST BUN_RUNTIME_TRANSPILER_CACHE_PATH; do
    # the names are the literals above, so eval sees no outside text
    if eval "[ -n \"\${$_n+set}\" ]"; then
      eval "GETTY_BUN_ORIG_$_n=\$$_n; export GETTY_BUN_ORIG_$_n"
    fi
  done
  GETTY_BUN_ENV_SAVED=1
  export GETTY_BUN_ENV_SAVED
fi
unset BUN_OPTIONS BUN_INSPECT_PRELOAD BUN_INSPECT BUN_INSPECT_CONNECT_TO NODE_PATH \
  NODE_COMPILE_CACHE BUN_INTERNAL_WEBVIEW_HOST
BUN_RUNTIME_TRANSPILER_CACHE_PATH=0
export BUN_RUNTIME_TRANSPILER_CACHE_PATH

_u=$(uname -sm 2>/dev/null) || fail "uname failed"
os=${_u%% *}
mach=${_u##* }
case $os in
  MINGW* | MSYS* | CYGWIN* | *_NT-*) forward_to_powershell "$@" ;;
esac

cmd=${1-}
entry=
case $cmd in
  run | run-ready | run-mcp)
    [ "$#" -ge 2 ] || fail "usage: getty-bun.sh $cmd <entry> [args...]"
    entry=$2
    shift 2
    ;;
  ensure | status) [ "$#" -eq 1 ] || usage ;;
  *) usage ;;
esac

if [ -n "${GETTY_HOME+set}" ]; then
  home=$GETTY_HOME
  case $home in
    /*) ;;
    *) fail "GETTY_HOME must be an absolute path, got '$(one_line "$home")'" ;;
  esac
else
  case ${HOME-} in
    /*) home=$HOME/.getty ;;
    *) fail "HOME is not an absolute path; set GETTY_HOME to an absolute path" ;;
  esac
fi
case $home in
  *[[:cntrl:]]*) fail "GETTY_HOME contains control characters" ;;
esac
while :; do
  case $home in
    / | *[!/]) break ;;
    *) home=${home%/} ;;
  esac
done

lock_wait=${GETTY_BUN_LOCK_WAIT-300}
case $lock_wait in
  '' | *[!0-9]*) fail "GETTY_BUN_LOCK_WAIT must be a whole number of seconds, got '$(one_line "$lock_wait")'" ;;
esac
if [ -n "$mcp" ]; then
  mcp_wait=${GETTY_BUN_MCP_WAIT-20}
  case $mcp_wait in
    '' | *[!0-9]*) fail "GETTY_BUN_MCP_WAIT must be a whole number of seconds, got '$(one_line "$mcp_wait")'" ;;
  esac
  # No octal in $(( )), no overflow: leading zeros go, more than 6 digits is 999999.
  while :; do
    case $mcp_wait in
      0?*) mcp_wait=${mcp_wait#0} ;;
      *) break ;;
    esac
  done
  if [ "${#mcp_wait}" -gt 6 ]; then mcp_wait=999999; fi
fi
mirror=${GETTY_BUN_MIRROR:-$default_mirror}
mirror=${mirror%/}

read_pin

case $os in
  Linux) platform=linux ;;
  Darwin) platform=darwin ;;
  *) platform=$(printf '%s' "$os" | tr '[:upper:]' '[:lower:]') ;;
esac
if [ -n "$pin_platforms" ]; then
  case " $pin_platforms " in
    *" $platform "*) ;;
    *) undeclared ;;
  esac
fi

bun_root=${home%/}/runtimes/bun # GETTY_HOME=/ gives /runtimes, not //runtimes
detect_target
pin_target
slot=$bun_root/$pin_version/$target
lock_dir=$bun_root/.locks/$pin_version/$target
lock=$lock_dir/.install.lock
staging_root=$bun_root/.staging

case $cmd in
  status)
    slot_state
    json_string "$slot"
    printf '{"pin":"%s","target":"%s","slot":%s,"state":"%s"}\n' "$pin_version" "$target" "$_json" "$state"
    exit 0
    ;;
  ensure)
    ensure_slot
    exit 0
    ;;
esac

# run, run-ready, run-mcp: the consumer root is the parent of this starter's directory,
# never the cwd.
case $0 in
  */*) _d=${0%/*} ;;
  *) _d=. ;;
esac
self_dir=$(CDPATH='' cd -- "$_d" 2>/dev/null && pwd) || fail "cannot locate the directory of $0"
root=${self_dir%/*}
case $root in
  *[[:cntrl:]]*) fail "the consumer root $self_dir/.. contains control characters" ;;
esac
if [ "$cmd" = run-ready ]; then
  # Never installs: no lock, no staging, no download.
  slot_state
  case $state in
    missing)
      printf 'getty-bun: Bun %s %s is not installed yet (%s); run-ready skipped %s\n' \
        "$pin_version" "$target" "$slot" "$(one_line "$entry")" >&2
      exit 0
      ;;
    mismatch) fail_mismatch ;;
  esac
elif [ -n "$mcp" ]; then
  mcp_wait_slot
  # Bun would exit 1 before initialize on a missing entry: the stub instead.
  if [ ! -f "$root/$entry" ] || [ ! -r "$root/$entry" ]; then
    fail "entry $(one_line "$root/$entry") is not a readable regular file; run-mcp serves a stub for it"
  fi
else
  ensure_slot
fi
[ -x "$slot/bin/bun" ] || fail_mismatch
# The cwd stays the caller's (the SDK reports it), so Bun must not read its project files:
# --config=/dev/null replaces bunfig.toml (preload, [define]) with an empty config; a
# missing --config file would exit 1 like an entry, and /dev/null exists everywhere,
# with nothing to create. --no-env-file skips .env, .env.local, .env.<NODE_ENV>.
# BUN_OPTIONS and the variables beside it are unset in main (kept as GETTY_BUN_ORIG_*). Entry arguments follow the
# entry path untouched.
exec "$slot/bin/bun" --no-install --config=/dev/null --no-env-file "$root/$entry" "$@"
