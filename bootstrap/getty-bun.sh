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
# Contract: bootstrap/README.md and docs/plan.md in Getty/agent-bun-runtime. stdout
# belongs to the entry; every starter failure is one "getty-bun: " line on stderr and
# exit 1 (run-mcp: the line, then the stub server).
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
# download or package tool and its watchdog (children of this shell, not yet reaped) are
# stopped, and the tool is waited for, so it writes nothing after the staging directory is
# gone (timeout(1) hands the signal on to its command's process group and waits); the
# partial archive in .downloads stays for the next install to resume. A /var/tmp directory
# dnf created for this run goes too (dnf_tmp_clean).
stage=
installing=
dl_pid=
wd_pid=
dnf_tmp_before=
dnf_lock_hashes=
install_end=
dl_secs=
on_exit() {
  if [ -n "$wd_pid" ]; then kill "$wd_pid" 2>/dev/null; fi
  if [ -n "$dl_pid" ]; then
    kill "$dl_pid" 2>/dev/null
    wait "$dl_pid" 2>/dev/null
  fi
  if [ -n "$dnf_tmp_before" ]; then dnf_tmp_clean; fi
  if [ -n "$stage" ]; then rm -rf -- "$stage" 2>/dev/null; fi
  if [ -n "$installing" ]; then rm -f -- "$installing" "$installing.$$" 2>/dev/null; fi
  stage=
  installing=
  dl_pid=
  wd_pid=
  dnf_tmp_before=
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
        x64 | aarch64) ;;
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
  # macOS x86_64: the first slot that exists of darwin-x64, then darwin-aarch64; sysctl only
  # when neither exists (a shell under Rosetta 2 on Apple silicon gets the native Bun).
  if [ "$target" = darwin-x64 ]; then
    if slot_exists "$bun_root/$pin_version/darwin-x64"; then
      :
    elif slot_exists "$bun_root/$pin_version/darwin-aarch64" ||
      [ "$(/usr/sbin/sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ]; then
      target=darwin-aarch64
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

# The pin line, slot, lock and staging directory of $target.
target_paths() {
  pin_target
  slot=$bun_root/$pin_version/$target
  lock_dir=$bun_root/.locks/$pin_version/$target
  lock=$lock_dir/.install.lock
  staging_root=$bun_root/.staging/$pin_version/$target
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
  if command -v sha256sum >/dev/null 2>&1; then
    hasher=sha256sum
  elif command -v shasum >/dev/null 2>&1; then
    hasher=shasum
  else
    fail "neither sha256sum nor shasum found on PATH; one is needed to install Bun into $slot"
  fi
  # The fetcher: curl, else a wget that takes --no-config (GNU Wget 1.16 or later);
  # BusyBox's wget (Alpine's) has no --no-config and is never used.
  fetcher=''
  if command -v curl >/dev/null 2>&1; then
    fetcher=curl
  elif command -v wget >/dev/null 2>&1 &&
    wget --no-config --version </dev/null >/dev/null 2>&1; then
    fetcher=wget
  fi
  # The extractor: Info-ZIP unzip (info_zip), else bsdtar, else a python3 that can import
  # the modules it needs (python3-minimal cannot). BusyBox's unzip is never used: its list
  # drops a leading ../ or / from names, which check_members must see.
  unzipper='' unzip_bin=unzip unzip_from=''
  if command -v unzip >/dev/null 2>&1 && info_zip unzip; then
    unzipper=unzip
  elif command -v bsdtar >/dev/null 2>&1; then
    unzipper=bsdtar
  elif command -v python3 >/dev/null 2>&1 &&
    python3 -I -c 'import zipfile,zlib,shutil' </dev/null >/dev/null 2>&1; then
    unzipper=python3
  fi
  if [ -z "$fetcher" ]; then
    if [ -n "$unzipper" ]; then
      pkg_hint curl
      fail "neither curl nor wget found on PATH (BusyBox wget is not used); one is needed to install Bun into $slot$_hint"
    fi
    pkg_hint "curl unzip"
    fail "neither curl nor wget found on PATH (BusyBox wget is not used), nor $no_extractor (BusyBox unzip is not used); both are needed to install Bun into $slot$_hint"
  fi
  # Last: Info-ZIP unzip from the distribution's own package, fetched into the staging
  # directory under the lock (distro_unzip) and removed with it.
  if [ -z "$unzipper" ]; then
    distro_unzip_ready || {
      pkg_hint unzip
      fail "no $no_extractor found on PATH (BusyBox unzip is not used); one is needed to install Bun into $slot$_hint"
    }
    unzipper=unzip
  fi
}

no_extractor='Info-ZIP unzip, bsdtar or python3'

# $1 is Info-ZIP's unzip: -v without an archive prints its version banner, which names
# Info-ZIP, and exits 0; BusyBox's unzip has no -v and exits 1. (-Z1 without an archive,
# the probe up to 0.3.0, ends in a segmentation fault with RHEL 8's unzip 6.0-48.)
info_zip() (
  no_unzip_options
  _o=$("$1" -v </dev/null 2>/dev/null 9>&-) || exit 1
  case $_o in
    *Info-ZIP*) exit 0 ;;
  esac
  exit 1
)

# distro: the package tool of this Linux distribution from os-release (ID, then each
# word of ID_LIKE): apt, dnf, zypper, pacman or apk; empty when unknown. The file is read
# line by line, never sourced.
distro_family() {
  distro=
  [ "$platform" = linux ] || return 0
  _f=/etc/os-release
  [ -r "$_f" ] || _f=/usr/lib/os-release
  [ -r "$_f" ] || return 0
  _id='' _like=''
  while IFS= read -r _l || [ -n "$_l" ]; do
    case $_l in
      ID=*) _id=${_l#ID=} ;;
      ID_LIKE=*) _like=${_l#ID_LIKE=} ;;
    esac
  done <"$_f"
  set -f
  # shellcheck disable=SC2086 # ID_LIKE is a blank-separated list
  set -- $_id $_like
  set +f
  for _w in "$@"; do
    _w=${_w#[\"\']}
    _w=${_w%[\"\']}
    case $_w in
      debian | ubuntu) distro=apt ;;
      fedora | rhel | centos) distro=dnf ;;
      opensuse* | suse | sles) distro=zypper ;;
      arch) distro=pacman ;;
      alpine) distro=apk ;;
      *) continue ;;
    esac
    return 0
  done
}

# The options of every apt-get call: no binary cache. apt-get as root would otherwise
# write pkgcache.bin and srcpkgcache.bin (about 45 MB each) into /var/cache/apt, even for
# --print-uris; as another user it cannot and builds the cache in memory anyway.
apt_nocache='-o Dir::Cache::pkgcache= -o Dir::Cache::srcpkgcache='

# _hint: "; install with: <command>" that installs the packages $1 on this distribution
# (sudo first unless root, for each part), or empty; the command is complete and works in
# a fresh container: apt-get update first (no package lists there), pacman -Syu (never a
# partial upgrade), dnf, zypper and apk fetch their metadata themselves. A system of the
# dnf family without dnf but with yum (RHEL and CentOS 7, Amazon Linux 2) gets yum. The
# starter itself never installs into the system.
pkg_hint() {
  _hint=''
  distro_family
  _su=''
  if [ "$(id -u 2>/dev/null)" != 0 ]; then _su='sudo '; fi
  case $distro in
    apt) _c="${_su}apt-get update && ${_su}apt-get install -y $1" ;;
    dnf)
      _c=dnf
      if ! command -v dnf >/dev/null 2>&1 && command -v yum >/dev/null 2>&1; then _c=yum; fi
      _c="${_su}$_c install -y $1"
      ;;
    zypper) _c="${_su}zypper install -y $1" ;;
    pacman) _c="${_su}pacman -Syu --noconfirm $1" ;;
    apk) _c="${_su}apk add $1" ;;
    *) return 0 ;;
  esac
  _hint="; install with: $_c"
}

# Whether this distribution can give unzip as a package file, checked without network
# or writes; unzip_from is then apt or dnf. apt needs apt-get and dpkg-deb (whether its
# lists know unzip, distro_unzip asks in staging), dnf needs dnf (with its download
# command), rpmkeys, rpm2archive and tar, and a user other than root: as root dnf still
# writes outside staging (docs/adr/0016), and root can run the command in the line.
distro_unzip_ready() {
  distro_family
  case $distro in
    apt)
      for _t in apt-get dpkg-deb; do
        command -v "$_t" >/dev/null 2>&1 || return 1
      done
      ;;
    dnf)
      [ "$(id -u 2>/dev/null)" != 0 ] || return 1
      for _t in dnf rpmkeys rpm2archive tar; do
        command -v "$_t" >/dev/null 2>&1 || return 1
      done
      ;;
    *) return 1 ;;
  esac
  unzip_from=$distro
}

# Whether timeout(1) takes --foreground (coreutils 8.13 and later; every apt and dnf
# system has it): with it timeout stays in the starter's process group, so a SIGKILL of
# that whole group also ends the tool, and it still hands a TERM on to the tool. Without
# --foreground it would make a group of its own that outlives such a kill. Asked once.
timeout_fg() {
  if [ -z "$_tofg" ]; then
    _tofg=no
    if command -v timeout >/dev/null 2>&1 &&
      timeout --foreground 5 true </dev/null >/dev/null 2>&1 9>&-; then _tofg=yes; fi
  fi
  [ "$_tofg" = yes ]
}
_tofg=

# Seconds since the epoch in _t (date +%s: GNU, BusyBox and macOS date), empty when date
# gives none.
now_s() {
  _t=$(date +%s 2>/dev/null) || _t=
  case $_t in '' | *[!0-9]*) _t= ;; esac
}

# The install's time limit: its start plus the lock wait plus 270 s (a SessionStart hook
# timeout of 600 s minus the default lock wait of 300 s minus 30 s for checking, unpacking
# and starting). flock waits at most the lock wait, so the holder has at least about 270 s
# for the distribution's unzip and Bun's download. Empty when date gives no time; then
# neither has a bound from it.
set_install_end() {
  install_end=
  now_s
  [ -n "$_t" ] || return 0
  _w=$lock_wait
  while :; do
    case $_w in
      0?*) _w=${_w#0} ;;
      *) break ;;
    esac
  done
  if [ "${#_w}" -gt 6 ]; then _w=999999; fi
  install_end=$((_t + _w + 270))
}

# _left: the seconds left until install_end (less than 0 once it is past), empty without one.
time_left() {
  _left=
  [ -n "$install_end" ] || return 0
  now_s
  [ -n "$_t" ] || return 0
  _left=$((install_end - _t))
}

# Runs the package tool "$@" under watch_job, as fetch runs the download: in the
# directory $w_dir with TMPDIR $w_tmp (both in staging), stdin $w_in (default /dev/null),
# stdout $w_out (default /dev/null), stderr $_err, without the lock (fd 9), and for at
# most $w_secs seconds under timeout --foreground (timeout_fg; exit 124 is the timeout).
# _rc is its exit code; w_secs, w_in and w_out are reset.
watched() {
  if [ -n "$w_secs" ] && timeout_fg; then set -- timeout --foreground "$w_secs" "$@"; fi
  (cd -- "$w_dir" && TMPDIR=$w_tmp && export TMPDIR && exec "$@") \
    <"${w_in:-/dev/null}" >"${w_out:-/dev/null}" 2>"$_err" 9>&- &
  dl_pid=$!
  w_secs='' w_in='' w_out=''
  watch_job
}

# apt's package lists, with the apt-get options "$@", know a candidate for unzip (_rc 0).
# No network and no write: no binary cache (apt_nocache), and TMPDIR in staging, where
# apt-get puts the clearsigned.message.* it makes while it reads an InRelease (else in /tmp).
# Its message goes to $_dd/check.err, not to $_err: that keeps the update's.
apt_knows_unzip() {
  _e=$_err _err=$_dd/check.err
  watched apt-get -qq "$@" download --print-uris unzip
  _err=$_e
}

# apt-get download unzip into $_dd/pkg with the apt-get options "$@", at most 60 s.
apt_download() {
  _how='apt-get download unzip' _secs=60 w_secs=60 w_dir=$_dd/pkg
  watched apt-get -qq "$@" download unzip
  w_dir=$_dd
}

# dnf 4 as a user keeps its locks in /var/tmp/dnf-<user>-<random>/locks/<sha1 of the
# directory locked>/ whatever cachedir says (dnf/lock.py _fit_lock_dir,
# dnf.yum.misc.getCacheDir): it takes the first such directory of its user that exists,
# else creates one, and leaves it behind; another dnf 4 of the same user may be using it.
# _l: those directories and their locks/ now, one per line.
dnf_tmp_list() {
  _l=''
  for _n in "$(id -un 2>/dev/null)" "$(id -u 2>/dev/null)"; do
    [ -n "$_n" ] || continue
    for _p in /var/tmp/dnf-"$_n"-*; do
      if [ -d "$_p" ] && ! [ -L "$_p" ]; then
        _l=$_l$_p$nl
        if [ -d "$_p/locks" ] && ! [ -L "$_p/locks" ]; then _l=$_l$_p/locks$nl; fi
      fi
    done
  done
}

# dnf_lock_hashes: the sha1 of each directory this run's dnf locks ($_dd/cache, persist,
# log), the names dnf 4 gives their lock directories; empty without sha1sum.
dnf_lock_names() {
  dnf_lock_hashes=
  command -v sha1sum >/dev/null 2>&1 || return 0
  for _d in cache persist log; do
    _h=$(printf '%s' "$_dd/$_d" | sha1sum 2>/dev/null) || continue
    _h=${_h%% *}
    case $_h in *[!0-9a-f]*) continue ;; esac
    [ "${#_h}" -eq 40 ] && dnf_lock_hashes="$dnf_lock_hashes $_h"
  done
}

# Undoes in /var/tmp only what this run's dnf made: its own locks/<sha1> entries, in any
# of the user's directories, then, with rmdir only, a locks/ and a directory that were not
# there before dnf ran ($dnf_tmp_before). rmdir fails, and the directory stays, while
# another dnf keeps its locks in it. A directory that existed stays.
dnf_tmp_clean() {
  dnf_tmp_list
  _rest=$_l
  while [ -n "$_rest" ]; do
    _p=${_rest%%"$nl"*}
    _rest=${_rest#*"$nl"}
    case $_p in */locks) continue ;; esac
    for _h in $dnf_lock_hashes; do
      rm -rf -- "$_p/locks/$_h" 2>/dev/null
    done
    case $dnf_tmp_before in *"$nl$_p/locks$nl"*) ;; *) rmdir -- "$_p/locks" 2>/dev/null ;; esac
    case $dnf_tmp_before in *"$nl$_p$nl"*) ;; *) rmdir -- "$_p" 2>/dev/null ;; esac
  done
  dnf_tmp_before=
}

# Fetches the distribution's unzip package into $stage/unzip with the distribution's own
# verification (apt-get download: the hash from the signed package lists; dnf download,
# then rpmkeys --checksig with _pkgverify_level signature: the package signature), unpacks
# it there and takes its usr/bin/unzip if that is Info-ZIP (info_zip, as for a system
# unzip). Runs under the lock before the download; the staging directory and everything
# in it go on every exit. Each tool runs under watched, the network ones with a time bound
# (apt: 120 s update, 60 s download; dnf: 240 s, less when the install's time limit leaves
# less than that plus 60 s for Bun's download, and no dnf below 60 s), and keeps its state,
# cache, log and temporary files in the staging directory.
distro_unzip() {
  _rc=0 _secs=''
  _dd=$stage/unzip
  mkdir -p -- "$_dd/pkg" "$_dd/root" "$_dd/tmp" 2>/dev/null || fail "cannot create $_dd"
  _err=$_dd/err
  w_dir=$_dd w_tmp=$_dd/tmp
  _ok=
  case $unzip_from in
    apt)
      # shellcheck disable=SC2086 # apt_nocache is a fixed list of options
      set -- $apt_nocache
      # With the system's lists the download first. Without lists that know unzip (a fresh
      # container, an image whose lists were deleted), or when that download fails (lists
      # that name a version the mirror no longer has: 404), once more through private lists:
      # apt-get update into the staging directory first.
      apt_knows_unzip "$@"
      if [ "$_rc" -eq 0 ]; then apt_download "$@"; fi
      if [ "$_rc" -ne 0 ]; then
        rm -f -- "$_dd"/pkg/* 2>/dev/null
        # Lists, cache and apt's state go into the staging directory and leave with it; apt
        # checks the repository signatures as for a system update. dpkg's status stays read-only.
        mkdir -p -- "$_dd/apt/state/lists/partial" "$_dd/apt/cache/archives/partial" 2>/dev/null ||
          fail "cannot create $_dd/apt"
        # -c is read after the system's configuration (its proxy settings stay); it clears the
        # update hooks, which write outside staging (Debian images: docker-clean's rm in
        # /var/cache/apt; Ubuntu: command-not-found, update-notifier). -o cannot clear a list.
        printf '%s\n' '#clear APT::Update::Pre-Invoke;' '#clear APT::Update::Post-Invoke;' \
          '#clear APT::Update::Post-Invoke-Success;' '#clear APT::Update::Post-Invoke-Stats;' \
          '#clear APT::Update::Auth-Failure;' >"$_dd/apt/apt.conf" 2>/dev/null ||
          fail "cannot write $_dd/apt/apt.conf"
        set -- -c "$_dd/apt/apt.conf" -o "Dir::State=$_dd/apt/state" -o "Dir::Cache=$_dd/apt/cache" "$@"
        _how='apt-get update into private package lists' _secs=120 w_secs=120
        watched apt-get -qq "$@" update
        # The lists decide, not the exit code: an update whose third-party source fails ends
        # with 100 although the distribution's lists arrived; one that reaches no mirror
        # only warns (exit 0) and leaves none, and its warning is then the reason.
        _urc=$_rc
        apt_knows_unzip "$@"
        if [ "$_rc" -ne 0 ]; then
          _rc=$_urc
          if [ "$_rc" -eq 0 ]; then _rc=1; fi
        fi
        if [ "$_rc" -eq 0 ]; then apt_download "$@"; fi
      fi
      if [ "$_rc" -eq 0 ]; then
        _how='dpkg-deb -x'
        set -- "$_dd"/pkg/*.deb
        if [ "$#" -eq 1 ] && [ -f "$1" ]; then
          watched dpkg-deb -x "$1" "$_dd/root"
          if [ "$_rc" -eq 0 ]; then _ok=1; fi
        fi
      fi
      ;;
    dnf)
      # At most 240 s, and 60 s left for Bun's download within the install's time limit.
      _secs=240
      time_left
      if [ -n "$_left" ] && [ $((_left - 60)) -lt "$_secs" ]; then _secs=$((_left - 60)); fi
      if [ "$_secs" -lt 60 ]; then
        pkg_hint unzip
        fail "no $no_extractor found on PATH (BusyBox unzip is not used), and the distribution's unzip package was not fetched: only $_left s left of the install's time limit (lock wait + 270 s), too few for dnf and the download; one is needed to install Bun into $slot$_hint"
      fi
      # persistdir and countme=0: no repository state (countme) outside staging.
      dnf_tmp_list
      dnf_tmp_before=x$nl$_l
      dnf_lock_names
      _how='dnf download unzip' w_secs=$_secs
      watched dnf -q download --destdir="$_dd/pkg" --setopt=cachedir="$_dd/cache" \
        --setopt=system_cachedir="$_dd/cache" --setopt=persistdir="$_dd/persist" \
        --setopt=logdir="$_dd/log" --setopt=countme=0 unzip
      dnf_tmp_clean
      if [ "$_rc" -eq 0 ]; then
        set -- "$_dd"/pkg/*.rpm
        _how='rpmkeys --checksig'
        if [ "$#" -eq 1 ] && [ -f "$1" ]; then
          # rpm 4 (RHEL 8) passes a package without a signature on its digests alone unless
          # _pkgverify_level is signature (rpm 6 refuses it either way).
          w_out=$_dd/checksig
          watched rpmkeys --checksig --define '_pkgverify_level signature' "$1"
          if [ "$_rc" -ne 0 ]; then
            cat -- "$_dd/checksig" >>"$_err" 2>/dev/null
          else
            _how=rpm2archive w_in=$1 w_out=$_dd/unzip.tgz
            watched rpm2archive -
            if [ "$_rc" -eq 0 ]; then
              _how='tar -xz'
              watched tar -xzf "$_dd/unzip.tgz" -C "$_dd/root"
              if [ "$_rc" -eq 0 ]; then _ok=1; fi
            fi
          fi
        fi
      fi
      ;;
  esac
  _b=$_dd/root/usr/bin/unzip
  if [ -n "$_ok" ]; then
    _how='unzip -v'
    : >"$_err"
    if [ -f "$_b" ] && [ -x "$_b" ] && info_zip "$_b"; then
      unzip_bin=$_b
      return 0
    fi
  fi
  _e=
  if [ -s "$_err" ]; then
    # apt's error first, else its first other line; never the warning apt gives as root
    # before any download ("W: Download is performed unsandboxed as root ...")
    _e=$(sed -n '/^E: /{p;q;}' "$_err" 2>/dev/null)
    [ -n "$_e" ] || _e=$(sed -n '/^W: Download is performed unsandboxed/d;/./{p;q;}' "$_err" 2>/dev/null)
  fi
  if [ "$_rc" -eq 124 ]; then _e="timed out after $_secs s"; fi
  pkg_hint unzip
  fail "no $no_extractor found on PATH (BusyBox unzip is not used), and the distribution's unzip package did not work ($_how failed${_e:+: $(one_line "$_e")}); one is needed to install Bun into $slot$_hint"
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
    unzip) "$unzip_bin" -Z1 "$archive_file" ;;
    bsdtar) bsdtar -tf "$archive_file" ;;
    *) python3 -I -c "$py_zip" l "$archive_file" ;;
  esac
)

# Writes the member $pin_member of $archive_file to stdout.
extract_member() (
  no_unzip_options
  case $unzipper in
    unzip) "$unzip_bin" -p "$archive_file" "$pin_member" ;;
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
  set_install_end
  need_tools
  install_target
  # A linux-x64 Bun whose probe died with SIGILL (an avx2 flag the CPU does not honour: a
  # hypervisor, a masked CPU) published nothing, and its lock is free again: the baseline
  # build now installs under its own lock, within the same time limit, as getty-bun.ps1
  # falls back on STATUS_ILLEGAL_INSTRUCTION. Silent, as there.
  if [ -n "$sigill" ]; then
    sigill=
    target=linux-x64-baseline
    target_paths
    slot_state
    case $state in
      ready) return 0 ;;
      mismatch) fail_mismatch ;;
    esac
    install_target
  fi
}

# Installs $target into $slot under its lock $lock.
install_target() {
  mkdir -p -- "$lock_dir" 2>/dev/null || fail "cannot create the lock directory $lock_dir"
  (: >>"$lock") 2>/dev/null || fail "cannot open the lock file $lock"
  # The lock is held only inside this group: fd 9 closes when the group ends, before
  # any exec of Bun, so an entry never inherits it.
  {
    install_locked
  } 9>>"$lock"
}
sigill=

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

  # Every entry of this target's staging directory belongs to an install that held this
  # lock and is gone (SIGKILL, a host's group kill, a power loss): the holder's own entry
  # does not exist yet, and no install stages without the lock. One rm of the directory
  # the starter built, no glob; a symlink there goes, never what it points to. Silent: a
  # leftover that resists stays for the next holder and never fails the install (k64).
  rm -rf -- "$staging_root" 2>/dev/null
  mkdir -p -- "$staging_root" 2>/dev/null || fail "cannot create the staging directory $staging_root"
  stage=$(mktemp -d "$staging_root/XXXXXXXX" 2>/dev/null) || {
    stage=
    fail "cannot create a staging directory in $staging_root"
  }
  write_installing
  # No extractor on PATH: the distribution's unzip, before the download.
  if [ -n "$unzip_from" ]; then distro_unzip; fi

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
    # curl --max-time ends with 28, timeout(1) with 124; at the limit, not for another reason
    if [ -n "$dl_secs" ] && { [ "$_rc" -eq 28 ] || [ "$_rc" -eq 124 ]; }; then
      time_left
      if [ -n "$_left" ] && [ "$_left" -le 1 ]; then
        fail "download of $url stopped after $dl_secs s at the install's time limit (lock wait + 270 s); the partial file stays and the next start resumes it"
      fi
    fi
    # curl -sS writes one line; wget -nv several (the URL, then the reason): its last
    # non-blank line
    _err=
    if [ -s "$stage/download.err" ]; then
      if [ "$fetcher" = curl ]; then
        _err=$(cat -- "$stage/download.err" 2>/dev/null)
      else
        # shellcheck disable=SC2016 # sed code, not shell
        _err=$(sed -n '/[^[:space:]]/h; ${x;p;}' "$stage/download.err" 2>/dev/null)
      fi
    fi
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
  # The redirections go on a subshell, which takes them in the child: on a function call
  # they stay on this shell while it waits, and dash and BusyBox sh (bash for INT) run a
  # signal's trap there, so its one line went to /dev/null (k88).
  (extract_member) </dev/null 2>/dev/null >"$stage/slot/bin/bun" 9>&- ||
    fail "cannot extract $pin_member from $url ($unzipper failed)"
  chmod 755 "$stage/slot/bin/bun" 2>/dev/null || fail "cannot chmod $stage/slot/bin/bun"

  # The same isolation as the entry's start below (main unsets BUN_OPTIONS and others).
  # Exit 132 (128 + SIGILL) of linux-x64: nothing is published, staging and .installing
  # go, and install retries with linux-x64-baseline once this group has closed the lock.
  # The outer 2>/dev/null: dash and BusyBox sh report a Bun killed by a signal
  # ("Illegal instruction") on the shell's own stderr, not on the probe's.
  _v=$("$stage/slot/bin/bun" --config=/dev/null --no-env-file --version </dev/null 2>/dev/null 9>&-) 2>/dev/null || {
    if [ "$?" -eq 132 ] && [ "$target" = linux-x64 ]; then
      sigill=1
      on_exit
      return 0
    fi
    fail "the Bun from $url does not run ($stage/slot/bin/bun --version failed); nothing was published"
  }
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
# download. wget runs with -nv, not -q, so a failure leaves its reason in download.err
# (success adds one line there, which nobody reads). It gets what is left of the
# install's time limit (dl_secs; curl --max-time, wget under timeout --foreground) and
# does not start with less than 30 s left. The
# fetcher runs under watch_job. Neither holds the lock (fd 9) nor the caller's stdin,
# stdout or stderr.
# From an https:// URL a redirect goes to https:// only (k93): the pinned SHA256 guards
# the bytes either way, this keeps the download off plain http. curl refuses any other
# scheme itself (--proto-redir, curl 7.21.0 per curl's docs/options-in-versions); a curl
# that does not report the refused URL in %{url_effective} gets the generic line, exit 1.
# wget has no such switch outside recursive mode (--https-only is read only there), so it
# runs each hop with --max-redirect=0 -S, and the starter follows a Location to https://
# itself, at most 50 (curl's default), and refuses any other before it is requested.
fetch() {
  time_left
  dl_secs=$_left
  if [ -n "$dl_secs" ] && [ "$dl_secs" -lt 30 ]; then
    fail "download of $url not started: only $dl_secs s left of the install's time limit (lock wait + 270 s); the next start tries again"
  fi
  _tls=
  case $url in [Hh][Tt][Tt][Pp][Ss]://*) _tls=1 ;; esac
  if [ "$fetcher" = curl ]; then
    if [ -n "$_tls" ]; then set -- --proto =https --proto-redir =https -w '%{url_effective}' "$@"; fi
    set -- curl -q -fsS -L --connect-timeout 30 --speed-limit 1024 --speed-time 60 "$@" -o "$part" "$url"
    if [ -n "$dl_secs" ]; then set -- "$@" --max-time "$dl_secs"; fi
    fetch_job "$@"
    # curl's exit 1 (unsupported protocol) with a non-https effective URL: the refused hop
    if [ "$_rc" -eq 1 ] && [ -n "$_tls" ]; then
      _loc=$(cat -- "$stage/download.out" 2>/dev/null)
      case $_loc in
        '' | [Hh][Tt][Tt][Pp][Ss]://*) ;;
        *) fail "download of $url failed: refused the redirect to $(one_line "$_loc"), which is not https" ;;
      esac
    fi
    return 0
  fi
  if [ -z "$_tls" ]; then
    wget_hop "$url" "$@"
    return 0
  fi
  _from=$url
  _hops=0
  while :; do
    wget_hop "$_from" -S --max-redirect=0 "$@"
    # 8: an error response; a redirect only when the last status is 3xx with a Location.
    # -S prints each response's header lines indented by two spaces.
    [ "$_rc" -eq 8 ] || return 0
    # shellcheck disable=SC2016 # sed code, not shell
    _loc=$(sed -n '
/^  HTTP\/[^ ]* [0-9]/{
s/^  HTTP\/[^ ]* \([0-9]*\).*/\1/
h
}
/^  [Ll][Oo][Cc][Aa][Tt][Ii][Oo][Nn]:/{
s/^  [^:]*: *//
H
}
${
x
p
}' "$stage/download.err" 2>/dev/null)
    case $_loc in 3??"$nl"?*) ;; *) return 0 ;; esac
    _loc=${_loc##*"$nl"}
    _hops=$((_hops + 1))
    [ "$_hops" -le 50 ] || fail "download of $url failed: more than 50 redirects"
    # An absolute https URL, a network-path or path reference (https by definition), else
    # a scheme other than https: refused.
    case $_loc in
      [Hh][Tt][Tt][Pp][Ss]://*) _to=$_loc ;;
      //*) _to=https:$_loc ;;
      /*)
        _r=${_from#*://}
        _to=https://${_r%%[/?#]*}$_loc
        ;;
      *)
        case ${_loc%%[/?#]*} in
          *:*) fail "download of $url failed: refused the redirect from $(one_line "$_from") to $(one_line "$_loc"), which is not https" ;;
        esac
        _b=${_from%%[?#]*}
        case $_loc in
          [?#]*) _to=$_b$_loc ;;
          *)
            case ${_b#*://} in
              */*) _to=${_b%/*}/$_loc ;;
              *) _to=$_b/$_loc ;;
            esac
            ;;
        esac
        ;;
    esac
    _from=$_to
  done
}

# One wget run for URL $1 with the extra arguments after it, bounded by what is left of
# the install's time limit; none left (a later hop): _rc 124, as timeout(1) gives.
wget_hop() {
  _wu=$1
  shift
  set -- wget --no-config -nv -T 60 "$@" -O "$part" "$_wu"
  time_left
  if [ -n "$_left" ]; then
    if [ "$_left" -lt 1 ]; then
      _rc=124
      return 0
    fi
    if timeout_fg; then set -- timeout --foreground "$_left" "$@"; fi
  fi
  fetch_job "$@"
}

# Runs the fetcher "$@" in the background under watch_job: stdout to download.out (curl's
# -w), stderr to download.err.
fetch_job() {
  "$@" </dev/null >"$stage/download.out" 2>"$stage/download.err" 9>&- &
  dl_pid=$!
  watch_job
}

# Waits for the background job $dl_pid beside a watchdog that stops it once this shell is
# gone, so a SIGKILL of the starter leaves no download or package tool running for more
# than about a second; a signal this shell traps ends the wait at once (wait returns), and
# on_exit stops both before the one line. After a SIGKILL no on_exit runs, so the watchdog
# also cleans up once the job has ended (at most 5 s later): dnf 4's locks in /var/tmp
# (dnf_tmp_clean) and this install's own staging directory, never .installing (the next
# holder may have written it already) and never the .part in .downloads. The lock is free
# by then: neither the job nor the watchdog holds fd 9. _rc is the job's exit code.
watch_job() {
  _me=$$
  (
    while kill -0 "$_me" 2>/dev/null; do sleep 1; done
    kill "$dl_pid" 2>/dev/null
    _n=0
    while [ "$_n" -lt 5 ] && job_running; do
      sleep 1
      _n=$((_n + 1))
    done
    if [ -n "$dnf_tmp_before" ]; then dnf_tmp_clean; fi
    if [ -n "$stage" ]; then rm -rf -- "$stage"; fi
  ) </dev/null >/dev/null 2>&1 9>&- &
  wd_pid=$!
  wait "$dl_pid"
  _rc=$?
  dl_pid=
  kill "$wd_pid" 2>/dev/null
  wd_pid=
}

# The job $dl_pid still runs (Linux, /proc): not gone and no zombie. Once the starter is
# gone, its exited job stays a zombie until something reaps it, which a container's
# pid 1 may never do. Without /proc (macOS) the job counts as ended.
job_running() {
  { read -r _s <"/proc/$dl_pid/stat"; } 2>/dev/null || return 1
  _s=${_s##*) }
  case $_s in Z* | X* | '') return 1 ;; esac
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

# Git for Windows' usr\bin\bash.exe started without a login shell (no -l, not through the
# bin\bash.exe wrapper) has no /usr/bin on PATH, so there is no uname (k98).
_u=$(uname -sm 2>/dev/null) || {
  command -v uname >/dev/null 2>&1 ||
    fail "uname not found on PATH; under Git Bash start bin\\bash.exe or bash -l (usr\\bin\\bash.exe without a login shell has no /usr/bin on PATH)"
  fail "uname failed"
}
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
target_paths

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
