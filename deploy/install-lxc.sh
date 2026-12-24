#!/bin/sh
# Installs Drawing Aquarium in a Debian or Ubuntu container (for example a Proxmox LXC) as a service.
# Run as root from the project folder:   sh deploy/install-lxc.sh
# Run it again after pulling updates: it copies the new code and restarts, and keeps the drawings.
set -eu

APP=/opt/drawing-aquarium
DATA=/var/lib/drawing-aquarium
cd "$(dirname "$0")/.."

# Node.js 18 or later (Debian 12 and Ubuntu 24.04 ship one)
if ! command -v node >/dev/null 2>&1; then
  apt-get update
  apt-get install -y --no-install-recommends nodejs
fi
major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$major" -lt 18 ]; then
  echo "Node.js $major is too old: version 18 or later is needed (see https://nodejs.org)." >&2
  exit 1
fi

id aquarium >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin aquarium
mkdir -p "$APP" "$DATA"
rm -rf "$APP/public"
cp -r server.js package.json public "$APP/"
chown -R aquarium:aquarium "$DATA"

# Optional settings live here; nothing is switched on by default.
if [ ! -f /etc/default/drawing-aquarium ]; then
  cat > /etc/default/drawing-aquarium <<'CONF'
# Drawing Aquarium settings. Remove the # to switch one on, then:  systemctl restart drawing-aquarium
# Require this secret to delete drawings (/admin) and to use Start over on the upload page:
#ADMIN_TOKEN=pick-a-secret
# The address shown on the big screen, if it should differ from the one the screen was opened with:
#PUBLIC_URL=aquarium.example.com
CONF
  chmod 600 /etc/default/drawing-aquarium
fi

cp deploy/drawing-aquarium.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable drawing-aquarium >/dev/null
systemctl restart drawing-aquarium

ip=$(hostname -I 2>/dev/null | awk '{print $1}')
echo
echo "Drawing Aquarium is running:"
echo "  http://${ip:-<container-ip>}:8080/aquarium   <- projector"
echo "  http://${ip:-<container-ip>}:8080/upload     <- phones"
echo "Optional settings (admin token, address on screen): /etc/default/drawing-aquarium"
