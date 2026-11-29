#!/usr/bin/env bash
set -euo pipefail

# One-click installer for Ubuntu/Debian VPS (runs as systemd service on PORT=3000)
APP_DIR="${APP_DIR:-$HOME/speedtest}"
PORT="${PORT:-3000}"
RUN_USER="${RUN_USER:-$(whoami)}"

mkdir -p "$APP_DIR"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ "$SCRIPT_DIR" != "$APP_DIR" ]; then
  cp -r "$SCRIPT_DIR/server.js" "$SCRIPT_DIR/package.json" "$SCRIPT_DIR/public" "$SCRIPT_DIR/scripts" "$APP_DIR/"
fi

node "$APP_DIR/scripts/build.js"

sudo tee /etc/systemd/system/hyperspeed.service > /dev/null <<EOF
[Unit]
Description=HyperSpeed Telemetry Web Service
After=network.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${APP_DIR}
ExecStart=$(which node) ${APP_DIR}/server.js
Restart=always
RestartSec=3
Environment=PORT=${PORT}

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now hyperspeed.service
sudo systemctl restart hyperspeed.service
sleep 1
sudo systemctl status hyperspeed.service --no-pager | head -n 12
echo ""
echo "Verify: $(curl -s -o /dev/null -w 'HTTP %{http_code}' http://127.0.0.1:${PORT}/)"
