#!/bin/sh
set -eu
: "${F2R_CHROMIUM_BINARY:?Chromium binary path was not supplied}"
command -v unshare >/dev/null 2>&1 || {
  echo "unshare is required for network-isolated Chromium" >&2
  exit 126
}
exec unshare --net -- "${F2R_CHROMIUM_BINARY}" "$@"
