#!/usr/bin/env bash
# Refresh the vendored Integration 360 package from a checkout of the Integration360 repository.
set -euo pipefail
SRC="${1:?usage: scripts/sync-integration360.sh /path/to/Integration360}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HERE/api/integration360"
KEEP="$(mktemp)"; cp "$DST/VENDORED.md" "$KEEP"
rm -rf "$DST"
python3 - "$SRC" "$DST" <<'PY'
import shutil, sys, pathlib
src, dst = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
shutil.copytree(src / "src" / "integration360", dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
(dst / "config").mkdir(exist_ok=True)
for y in (src / "config").glob("*.yml"):
    shutil.copy(y, dst / "config" / y.name)
PY
cp "$KEEP" "$DST/VENDORED.md"; rm -f "$KEEP"
REV="$(git -C "$SRC" rev-parse --short HEAD 2>/dev/null || echo unknown)"
sed -i "s/taken at commit \`[0-9a-f]*\`/taken at commit \`$REV\`/" "$DST/VENDORED.md"
echo "integration360 synced from $SRC at $REV"
