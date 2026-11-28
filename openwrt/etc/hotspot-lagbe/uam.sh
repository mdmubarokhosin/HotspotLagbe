#!/bin/sh
# Hotspot Lagbe — CoovaChilli UAM configurator
# usage: uam.sh <api_base> <nasId>
# Points CoovaChilli's uamserver at the platform captive portal so guests
# land on the Hotspot Lagbe portal automatically.

API_BASE="${1:-https://hotspotlagbe.com}"
NAS_ID="${2:-}"

CHILLI_CONF=/etc/config/chilli

[ -f "$CHILLI_CONF" ] || exit 0

UAM_URL="$API_BASE/portal?nasid=${NAS_ID}"

uci -q set chilli.@chilli[0].uamserver="$UAM_URL" || true
uci -q set chilli.@chilli[0].nasid="$NAS_ID" || true
uci -q set chilli.@chilli[0].uamsecret='hl-uam-secret' || true
uci -q set chilli.@chilli[0].locationname="$NAS_ID" || true
uci commit chilli

/etc/init.d/chilli restart 2>/dev/null || true

logger -t hl-agent -s "UAM -> $UAM_URL"
exit 0
