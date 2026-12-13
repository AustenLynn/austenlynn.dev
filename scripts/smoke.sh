#!/usr/bin/env bash
# Smoke test for a running copy of the site: the container in CI, or the live
# address after a deploy. usage: smoke.sh <base-url> [live]
set -euo pipefail
BASE="${1:?usage: smoke.sh <base-url> [live]}"
BASE="${BASE%/}"
MODE="${2:-local}"
fail=0

check() { # description, command...
  local what="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    echo "ok    $what"
  else
    echo "FAIL  $what"
    fail=1
  fi
}

# Responses are captured before matching. Piping curl straight into
# `grep -q` can fail under pipefail when grep exits on an early match.
status() { curl -s -o /dev/null -m 20 -w '%{http_code}' "$1"; }
headers() { curl -s -o /dev/null -m 20 -D - "$@" | tr -d '\r'; }
is() { [ "$(status "$1")" = "$2" ]; }
has_header() {
  local found
  found="$(headers "$1")"
  grep -qiE "$2" <<<"$found"
}
lacks_header() {
  local found
  found="$(headers "$1")"
  ! grep -qiE "$2" <<<"$found"
}
body_has() {
  local body
  body="$(curl -s -m 20 "$1")"
  grep -q "$2" <<<"$body"
}
asset_cached() {
  local page asset found
  page="$(curl -s -m 20 "$BASE/")"
  asset="$(grep -oE '/_astro/[^"]+\.css' <<<"$page" | head -1)"
  [ -n "$asset" ] || return 1
  found="$(headers "$BASE$asset")"
  grep -qiE '^cache-control: public, max-age=31536000, immutable' <<<"$found"
}
# A deliberately invalid sample: the function (live) answers 400, a local
# image without an endpoint answers 204. Either proves the route works and
# nothing is recorded.
post_ok() {
  local code
  code="$(curl -s -o /dev/null -m 20 -w '%{http_code}' -X POST -H 'content-type: text/plain' \
    --data '[{"name":"smoke-test"}]' "$1")"
  [ "$code" = 204 ] || [ "$code" = 400 ]
}
compressed() {
  local found
  found="$(headers -H 'accept-encoding: gzip' "$BASE/")"
  grep -qiE '^content-encoding: gzip' <<<"$found"
}

for path in / /work/ /work/evamed/ /about/ /contact/ /privacy/ /terms/ /robots.txt /llms.txt /llms-full.txt /sitemap-index.xml /.well-known/security.txt /og/default.png /fonts/geist.woff2; do
  check "200 $path" is "$BASE$path" 200
done
check "404 for an unknown page" is "$BASE/no-such-page/" 404
check "404 page is the designed one" body_has "$BASE/no-such-page/" "goes"
check "adds a trailing slash" is "$BASE/about" 301

check "home page has the headline" body_has "$BASE/" "real world"
check "content security policy" has_header "$BASE/" "^content-security-policy: default-src 'none'"
check "no inline script allowed" has_header "$BASE/" "^content-security-policy: .*script-src 'self';"
check "nosniff" has_header "$BASE/" "^x-content-type-options: nosniff"
check "frame protection" has_header "$BASE/" "^x-frame-options: DENY"
check "referrer policy" has_header "$BASE/" "^referrer-policy: strict-origin-when-cross-origin"
check "strict transport security" has_header "$BASE/" "^strict-transport-security: max-age="
check "no server version" lacks_header "$BASE/" "^server: nginx/"
check "no cookies set" lacks_header "$BASE/" "^set-cookie"
check "pages revalidate" has_header "$BASE/" "^cache-control: no-cache"
check "hashed files cache long" asset_cached
check "text is compressed" compressed
check "vitals beacon is accepted" post_ok "$BASE/api/vitals"
check "vitals beacon refuses GET" is "$BASE/api/vitals" 405
check "llms.txt is UTF-8 text" has_header "$BASE/llms.txt" "^content-type: text/plain; charset=utf-8"

if [ "$MODE" = "live" ]; then
  check "served over HTTPS" bash -c "[[ '$BASE' == https://* ]]"
  check "canonical points at this address" body_has "$BASE/" "rel=\"canonical\" href=\"$BASE/\""
fi

if [ "$fail" -ne 0 ]; then
  echo
  echo "Response headers for $BASE/ :"
  headers "$BASE/" || true
fi
exit "$fail"
