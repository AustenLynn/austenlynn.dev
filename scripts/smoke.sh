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

status() { curl -s -o /dev/null -m 20 -w '%{http_code}' "$1"; }
is() { [ "$(status "$1")" = "$2" ]; }
has_header() { curl -s -o /dev/null -m 20 -D - "$1" | tr -d '\r' | grep -qiE "$2"; }
body_has() { curl -s -m 20 "$1" | grep -q "$2"; }

for path in / /work/ /work/evamed/ /about/ /contact/ /privacy/ /terms/ /robots.txt /sitemap-index.xml /.well-known/security.txt /og/default.png /fonts/geist.woff2; do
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
check "no server version" bash -c "! curl -s -o /dev/null -D - '$BASE/' | grep -qiE '^server: nginx/'"
check "no cookies set" bash -c "! curl -s -o /dev/null -D - '$BASE/' | grep -qi '^set-cookie'"
check "pages revalidate" has_header "$BASE/" "^cache-control: no-cache"
check "hashed files cache long" bash -c "
  asset=\$(curl -s '$BASE/' | grep -oE '/_astro/[^\"]+\.css' | head -1)
  [ -n \"\$asset\" ] && curl -s -o /dev/null -D - '$BASE'\"\$asset\" | grep -qiE '^cache-control: public, max-age=31536000, immutable'"
check "text is compressed" bash -c "curl -s -o /dev/null -D - -H 'accept-encoding: gzip' '$BASE/' | grep -qiE '^content-encoding: gzip'"

if [ "$MODE" = "live" ]; then
  check "served over HTTPS" bash -c "[[ '$BASE' == https://* ]]"
  check "canonical points at this address" body_has "$BASE/" "rel=\"canonical\" href=\"$BASE/\""
fi

exit "$fail"
