#!/usr/bin/env bash
# Downloads the ns_bench test material listed in sources.txt into native/bench/data/ and checks
# every file against its sha256. Files already there with the right hash are kept.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
data="${1:-$here/data}"
mkdir -p "$data"
failed=0
while read -r file sum url; do
  url="${url%$'\r'}" # a Windows checkout may give the list CRLF line ends
  case "$file" in ''|'#'*) continue ;; esac
  target="$data/$file"
  if [ -f "$target" ] && [ "$(sha256sum "$target" | cut -d' ' -f1)" = "$sum" ]; then continue; fi
  echo "fetching $file"
  if ! curl -fsSL --retry 4 --retry-delay 5 --connect-timeout 30 -o "$target.part" "$url"; then
    echo "  download failed: $url" >&2; failed=1; rm -f "$target.part"; continue
  fi
  got="$(sha256sum "$target.part" | cut -d' ' -f1)"
  if [ "$got" != "$sum" ]; then
    echo "  sha256 mismatch for $file: expected $sum, got $got" >&2; failed=1; rm -f "$target.part"; continue
  fi
  mv "$target.part" "$target"
done < "$here/sources.txt"
exit $failed
