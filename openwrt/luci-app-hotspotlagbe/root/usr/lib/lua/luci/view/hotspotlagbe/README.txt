-- Hotspot Lagbe — LuCI settings page (Services -> Hotspot Lagbe)
local m, s

m = Map("hotspotlagbe", translate("Hotspot Lagbe"), translate("Community Wi-Fi sharing agent — the router connects to the Hotspot Lagbe platform using the claim code from the Owner panel."))

s = m:section(NamedSection, "main", "hotspotlagbe", translate("Agent settings"))

o = s:option(Flag, "enabled", translate("Enable agent"))
o.default = o.enabled
o.rmempty = false

o = s:option(Value, "api_base", translate("Platform URL"))
o.placeholder = "https://hotspotlagbe.com"
o.rmempty = false

o = s:option(Value, "claim_code", translate("Claim code"), translate("Owner panel → router → Router devices → claim code"))
o.rmempty = true

o = s:option(Value, "heartbeat_sec", translate("Heartbeat interval (sec)"))
o.datatype = "uinteger"
o.default = "60"

o = s:option(Value, "guest_ssid", translate("Guest SSID (fallback)"))
o.rmempty = true

local state = luci.sys.exec("hl-agent status 2>/dev/null || echo '{}'")
s2 = m:section(SimpleSection, translate("Live status"), state)

return m
