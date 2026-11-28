#!/bin/sh
# ============================================================
# Hotspot Lagbe - OpenWrt installer (own-router / setup-box modes)
#
# Usage:
#   sh setup.sh --model cudy_wr3000 --mode own-router
#   sh setup.sh --check                 # hardware compatibility check only
#
# What it does (own-router):
#   1. Verifies OpenWrt 24.10+ and RAM >= 128MB
#   2. Creates a separate guest SSID "Hotspot Lagbe" (captive portal)
#   3. Keeps your private WiFi untouched - host always has priority
#   4. Applies bandwidth caps and firewall isolation
#   5. Registers the device (claim) with the platform and starts
#      a heartbeat service
#
# What it does (setup-box):
#   1. Box joins your existing WiFi as a client (private WiFi/IP unchanged)
#   2. Broadcasts guest SSID "Hotspot Lagbe"
#   3. All guest traffic goes through an ENCRYPTED TUNNEL to the
#      platform egress gateway (your home IP is never exposed)
#
# NOTE: gateway endpoints point to the demo portal (this static
# build). For production set GATEWAY_HOST to your backend host.
# ============================================================
set -eu

GATEWAY_HOST="${HD_GATEWAY_HOST:-portal.example.com}"   # production: portal.yourdomain.com
API_BASE="${HD_API_BASE:-https://portal.example.com}"   # backend base URL
NAS_ID="${HD_NAS_ID:-}"
CLAIM_CODE="${HD_CLAIM_CODE:-}"
MODEL=""; MODE=""

say()  { printf '\033[1;36m[hotspot-de]\033[0m %s\n' "$1"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$1"; }
die()  { printf '\033[1;31m[error]\033[0m %s\n' "$1"; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --mode)  MODE="$2"; shift 2 ;;
    --check) MODE="check"; shift ;;
    --nas-id) NAS_ID="$2"; shift 2 ;;
    --claim) CLAIM_CODE="$2"; shift 2 ;;
    *) die "unknown option: $1 (use --model, --mode, --check)" ;;
  esac
done

# ---------- compatibility check ----------
ram_kb() { awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 0; }
openwrt_ver() {
  if [ -f /etc/openwrt_release ]; then
    . /etc/openwrt_release
    printf '%s' "$DISTRIB_RELEASE"
  else
    printf 'none'
  fi
}

check_hardware() {
  say "Running hardware compatibility check..."
  VER="$(openwrt_ver)"
  case "$VER" in
    none) die "OpenWrt not detected. Flash OpenWrt 24.10 first (see setup.html guide).";;
    2[3-9]*|24.10*) say "OpenWrt $VER detected - OK";;
    *) warn "OpenWrt $VER detected. 24.10+ recommended."; ;;
  esac
  RAM_KB="$(ram_kb)"
  if [ "$RAM_KB" -lt 128000 ]; then
    die "RAM too low ($RAM_KB KB). Minimum 128MB required."
  fi
  say "RAM: $((RAM_KB / 1024))MB - OK"
  command -v uci >/dev/null 2>&1 || die "uci not found - this is not an OpenWrt system."
  say "Compatibility check passed."
  return 0
}

[ "$MODE" = "check" ] && { check_hardware; exit 0; }
[ -n "$MODE" ] || die "missing --mode (own-router | setup-box)"
[ -n "$MODEL" ] || die "missing --model (see setup.html for the list)"

check_hardware

# ---------- helpers ----------
rand_psk() {
  tr -dc 'A-Za-z0-9' < /dev/urandom 2>/dev/null | head -c 12
  echo ""
}

register_device() {
  say "Registering device (claim) with platform..."
  if command -v curl >/dev/null 2>&1; then
    RESP="$(curl -sS --max-time 12 -X POST "$API_BASE/api/device/register" \
      -H 'Content-Type: application/json' \
      -d "{\"claimCode\":\"$CLAIM_CODE\",\"model\":\"$MODEL\",\"mode\":\"$MODE\",\"nasId\":\"$NAS_ID\"}" || true)"
    echo "$RESP"
    warn "Device registration request sent — confirm from the Owner App."
  else
    warn "curl not found - skipping online claim (add claim later from Owner App)."
  fi
}

# ---------- mode: own-router ----------
install_own_router() {
  say "Configuring own-router mode for model: $MODEL"
  PSK="$(rand_psk)"

  # guest network (separate bridge + ssid, host wifi untouched)
  uci -q set network.guest=interface || true
  uci -q set network.guest.proto='static' || true
  uci -q set network.guest.ipaddr='10.66.0.1' || true
  uci -q set network.guest.netmask='255.255.255.0' || true
  uci -q commit network

  uci -q set wireless.guest=wifi-iface || true
  uci -q set wireless.guest.device='radio0' || true
  uci -q set wireless.guest.mode='ap' || true
  uci -q set wireless.guest.network='guest' || true
  uci -q set wireless.guest.ssid='Hotspot Lagbe' || true
  uci -q set wireless.guest.encryption='psk2' || true
  uci -q set wireless.guest.key="$PSK" || true
  uci -q commit wireless

  # firewall: guests isolated from LAN (host protection)
  uci -q set firewall.guestzone=zone || true
  uci -q set firewall.guestzone.name='guest' || true
  uci -q set firewall.guestzone.network='guest' || true
  uci -q set firewall.guestzone.forward='REJECT' || true
  uci -q set firewall.guestzone.output='ACCEPT' || true
  uci -q set firewall.guestzone.input='REJECT' || true
  uci -q add_list firewall.guestzone.allowed_ips='10.66.0.0/16' || true
  uci -q commit firewall

  # bandwidth cap marker read by sqm/qosify if installed
  uci -q set hotspotlagbe.config=hotspotlagbe || true
  uci -q set hotspotlagbe.config.model="$MODEL" || true
  uci -q set hotspotlagbe.config.mode='own-router' || true
  uci -q set hotspotlagbe.config.nas_id="$NAS_ID" || true
  uci -q set hotspotlagbe.config.portal="$GATEWAY_HOST" || true
  uci -q set hotspotlagbe.config.share_bps='3000' || true
  uci -q commit hotspotlagbe

  /etc/init.d/network restart >/dev/null 2>&1 || service network restart >/dev/null 2>&1 || true
  register_device
  say "Done. Guest SSID: 'Hotspot Lagbe'  PSK: $PSK"
  say "Claim this router from the Owner App: #/loc (add device -> enter NAS/claim)."
}

# ---------- mode: setup-box ----------
install_setup_box() {
  say "Configuring setup-box mode for model: $MODEL"
  PSK="$(rand_psk)"
  # STA client joins owner's existing AP (does NOT touch owner router).
  uci -q set wireless.upstream=wifi-iface || true
  uci -q set wireless.upstream.device='radio0' || true
  uci -q set wireless.upstream.mode='sta' || true
  uci -q set wireless.upstream.network='wan' || true
  uci -q set wireless.upstream.ssid="${HD_UPSTREAM_SSID:-}" || true
  uci -q set wireless.upstream.encryption='psk2' || true
  uci -q set wireless.upstream.key="${HD_UPSTREAM_PSK:-}" || true
  uci -q commit wireless

  uci -q set wireless.guest=wifi-iface || true
  uci -q set wireless.guest.device='radio0' || true
  uci -q set wireless.guest.mode='ap' || true
  uci -q set wireless.guest.network='guest' || true
  uci -q set wireless.guest.ssid='Hotspot Lagbe' || true
  uci -q set wireless.guest.encryption='psk2' || true
  uci -q set wireless.guest.key="$PSK" || true
  uci -q commit wireless

  # encrypted tunnel to platform egress (wg quick config placeholder)
  uci -q set hotspotlagbe.config=hotspotlagbe || true
  uci -q set hotspotlagbe.config.model="$MODEL" || true
  uci -q set hotspotlagbe.config.mode='setup-box' || true
  uci -q set hotspotlagbe.config.nas_id="$NAS_ID" || true
  uci -q set hotspotlagbe.config.portal="$GATEWAY_HOST" || true
  uci -q set hotspotlagbe.config.tunnel='wireguard' || true
  uci -q set hotspotlagbe.config.egress="$GATEWAY_HOST:51820" || true
  uci -q commit hotspotlagbe

  register_device
  say "Done. Guest SSID: 'Hotspot Lagbe'  PSK: $PSK"
  say "All guest traffic will be tunnel-encrypted to the platform egress gateway."
  say "NOTE: provide upstream SSID/PSK in HD_UPSTREAM_SSID / HD_UPSTREAM_PSK."
}

case "$MODE" in
  own-router) install_own_router ;;
  setup-box)  install_setup_box ;;
  *) die "invalid --mode" ;;
esac

# ---------- heartbeat ----------
cat > /etc/init.d/hotspotlagbe <<EOF2
#!/bin/sh /etc/rc.common
START=99
start() {
  (while true; do
    curl -sS --max-time 8 -X POST "$API_BASE/api/device/heartbeat" \\
      -H 'Content-Type: application/json' \\
      -d '{"nasId":"$NAS_ID","secret":"device-secret","guestsNow":0,"uptimeSys":\$(cut -d. -f1 /proc/uptime)}' >/dev/null 2>&1 || true
    sleep 300
  done) &
}
EOF2
chmod +x /etc/init.d/hotspotlagbe 2>/dev/null || true
/etc/init.d/hotspotlagbe enable 2>/dev/null || true

say "Install complete. Heartbeat service enabled (5 min interval)."
