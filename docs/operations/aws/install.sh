#!/bin/sh
# Run only on the approved, prepared Linux instance from an unpacked, verified bundle.
set -eu
[ "$(id -u)" = 0 ]
test -x /usr/bin/node
test -f src/server.mjs
test -f src/operator/app.mjs
test -f package-lock.json
test -f /etc/pourshift/gateway.env
test "$(stat -c '%u:%a' /etc/pourshift/gateway.env)" = '0:600'
grep -qx 'STOP_CALLS=1' /etc/pourshift/gateway.env
grep -qx 'PORT=8080' /etc/pourshift/gateway.env
grep -qx 'LEDGER_PATH=/var/lib/pourshift/pourshift.sqlite' /etc/pourshift/gateway.env
id pourshift >/dev/null
test -f /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
base=/opt/pourshift
install -d -m 755 "$base/releases"
release=$(mktemp -d "$base/releases/app-XXXXXXXX")
cp -R src package.json package-lock.json LICENSE "$release/"
(cd "$release" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
chmod -R a+rX "$release"
install -m 644 docs/operations/aws/pourshift.service /etc/systemd/system/pourshift.service
systemd-analyze verify /etc/systemd/system/pourshift.service
ln -s "$release" "$release.next"
mv -Tf "$release.next" "$base/current"
systemctl daemon-reload
systemctl enable pourshift
systemctl restart pourshift
curl --retry 4 --retry-connrefused --max-time 5 -fsS http://127.0.0.1:8080/health
printf '\nRelease installed with intake disabled. Verify the proxy before opening calls.\n'
