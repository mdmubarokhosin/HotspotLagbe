# Hotspot Lagbe — Custom OpenWrt Firmware ("Hotspot Lagbe edition")

The official firmware of the Hotspot Lagbe community Wi-Fi sharing platform.
It turns a supported OpenWrt router into a fully managed hotspot that is
**always connected to this system**: settings changed in the Owner panel or
Admin panel are pushed to the router live on every heartbeat.

## What is inside

| Path | Purpose |
|---|---|
| `hl-agent` | The agent — claim → heartbeat → apply settings loop (POSIX sh, busybox-safe) |
| `etc/config/hotspotlagbe` | UCI config (claim code, API base, fallback limits) |
| `etc/init.d/hl-agent` | procd init script (auto-start, respawn) |
| `etc/uci-defaults/99-hotspot-lagbe` | First-boot setup (guest Wi-Fi, guest bridge, enable agent) |
| `etc/hotspot-lagbe/uam.sh` | CoovaChilli UAM configurator (points the portal at this system) |
| `etc/hotspot-lagbe/hotspotlagbe.defaults` | Config seed used by uci-defaults |
| `luci-app-hotspotlagbe/` | LuCI app — claim code + live status in the router web UI |
| `image/build-firmware.sh` | OpenWrt ImageBuilder script — builds flashable images |
| `manifest` | Package list for the image |

## How it connects to the system

```
Owner panel (claim code) ──► POST /api/device/claim   ──► nasId + secret
hl-agent (every 60s)     ──► POST /api/device/heartbeat ──► live settings:
        share on/off, max down/up kbps, max guests, host priority,
        share schedule, guest SSID — applied to the router (SQM + wireless)
Guests connect           ──► CoovaChilli UAM ──► #/portal (OTP → pack → online)
```

The platform endpoints are `/api/device/claim` and `/api/device/heartbeat`
(see the main project `src/lib/hd/api.ts`).

## Quick start (already-built image)

1. Flash the *factory* image from the vendor UI (or *sysupgrade* on OpenWrt).
2. Open `http://192.168.1.1` → Services → **Hotspot Lagbe**.
3. Paste the **claim code** from the Owner panel (Owner → router → Router devices) and save.
4. The agent claims the router and starts heartbeating. The router now shows as
   **online** in the Owner panel — guests see the Hotspot Lagbe portal instantly.

## Build your own image

```sh
# on a Linux PC
wget https://downloads.openwrt.org/releases/23.05.5/targets/ramips/mt7621/openwrt-imagebuilder-23.05.5-ramips-mt7621.Linux-x86_64.tar.xz
tar xf openwrt-imagebuilder-*.tar.xz && cd openwrt-imagebuilder-*/
cp -r /path/to/openwrt/* .
mkdir -p files-overlay/etc/config files-overlay/etc/init.d files-overlay/etc/hotspot-lagbe files-overlay/etc/uci-defaults
cp etc/config/hotspotlagbe            files-overlay/etc/config/
cp etc/init.d/hl-agent                files-overlay/etc/init.d/
cp etc/hotspot-lagbe/*                files-overlay/etc/hotspot-lagbe/
cp etc/uci-defaults/99-hotspot-lagbe  files-overlay/etc/uci-defaults/
chmod +x image/build-firmware.sh && ./image/build-firmware.sh list
./image/build-firmware.sh cudy_wr3000
```

## Demo / testing without a router

The agent runs on any Linux (incl. Termux):

```sh
chmod +x hl-agent
uci() { case "$1" in hotspotlagbe.main.enabled) echo 1;; *) echo "";; esac; }  # demo shim
HL_DEMO=1 HL_API_BASE=http://localhost:3000 sh hl-agent once
```

Point `api_base` to your deployed platform (Cloudflare Pages URL in
production, or the local dev server).

## Supported routers (build profiles)

- Cudy WR3000 v1 (recommended)
- TP-Link Archer C6/A6 v2
- Xiaomi AX3000T
- Xiaomi Mi Router 4A Gigabit / 4C
- GL.iNet MT3000

See the main landing page → Router guide for the full compatibility table.

## License

MIT — part of the Hotspot Lagbe production source package.
