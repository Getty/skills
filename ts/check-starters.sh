#!/bin/sh
# The committed starters and the pin against the provider (k24; skill
# getty-bun-install, "Check the copy in CI"):
#   - bootstrap/getty-bun.sh and .ps1 equal, byte for byte, the render of
#     getty-bun-install that skilletor made for the ref and the vars of
#     .claude/skilletor.json;
#   - gettyBun of package.json is valid under requirement.schema.json of
#     the rendered getty-bun-integration (ts/requirement.ts).
# That the pin block's "# version" and "# platforms" lines equal gettyBun
# is "the starters" in ts/test/wiring.test.ts, which every `make test` runs.
#
#   sh ts/check-starters.sh [SKILLS]
#
#   SKILLS  the directory skilletor rendered into (default: .claude/skills
#           of this checkout)
#
# The render is not committed. Make it first:
#   skilletor trust agent-bun-runtime && skilletor sync --scope project
# Without it this check fails; it never skips. Needs `bun` on PATH
# (`make check-starters BUN=/path/to/bun`). Exit 1 on any difference.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
case "${1:-}" in
    "") skills=$root/.claude/skills ;;
    /*) skills=$1 ;;
    *) skills=$PWD/$1 ;;
esac
cd "$root"
render=$skills/getty-bun-install/bootstrap
schema=$skills/getty-bun-integration/assets/requirement.schema.json
rc=0
for name in getty-bun.sh getty-bun.ps1; do
    if [ ! -f "$render/$name" ]; then
        echo "no render of $name in $render: skilletor trust agent-bun-runtime && skilletor sync --scope project" >&2
        rc=1
    else
        cmp "bootstrap/$name" "$render/$name" || rc=1
    fi
done
if [ ! -f "$schema" ]; then
    echo "no $schema: skilletor trust agent-bun-runtime && skilletor sync --scope project" >&2
    rc=1
else
    bun ts/requirement.ts "$schema" package.json || rc=1
fi
[ "$rc" = 0 ] && echo "the starters match the render, gettyBun matches the schema"
exit "$rc"
