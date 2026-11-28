#!/bin/sh
# ============================================================================
# Hotspot Lagbe — OpenWrt ImageBuilder firmware build script
# ----------------------------------------------------------------------------
# Builds flashable factory/sysupgrade images with the Hotspot Lagbe agent
# preinstalled, for every router in the supported list.
#
# Usage (on a PC with Linux/macOS — NOT inside the router):
#   1. Download the ImageBuilder for your target from downloads.openwrt.org
#      (match your OpenWrt version, e.g. 23.05.5) and unpack it.
#   2. Copy this folder into the ImageBuilder directory.
#   3. ./build-firmware.sh <profile>            # single router
#      ./build-firmware.sh all                  # every profile below
#      ./build-firmware.sh list                 # show profiles
#
# Output goes to ./bin/targets/<target>/<subtarget>/ — flash the
# *factory* image from the vendor UI, or *sysupgrade* from OpenWrt.
# ============================================================================
set -e

PROFILES="cudy_wr3000 tplink_archer-c6-v2 xiaomi_ax3000t xiaomi_mi-router-4a-gigabit glinet_gl-mt3000"

case "${1:-list}" in
  list)
    echo "Available profiles:"
    echo "$PROFILES" | tr ' ' '\n' | sed 's/^/  - /'
    exit 0
    ;;
esac

HL_PKGS="hotspot-lagbe-agent luci-app-hotspotlagbe coova-chilli sqm-scripts -ppp -ppp-mod-pppoe -luci-light"

build_one() {
  local profile="$1"
  echo "=== Building Hotspot Lagbe firmware for: $profile ==="
  make image PROFILE="$profile" PACKAGES="$HL_PKGS" FILES=./files-overlay
}

# files-overlay is copied into every built image verbatim:
#   /etc/config/hotspotlagbe      (agent defaults)
#   /etc/init.d/hl-agent          (procd service)
#   /etc/hotspot-lagbe/*          (uam.sh + defaults)
#   /etc/uci-defaults/99-hotspot-lagbe (first boot)
if [ "$1" = "all" ]; then
  for p in $PROFILES; do build_one "$p"; done
else
  build_one "$1"
fi

echo "Done. Images: ./bin/targets/"
