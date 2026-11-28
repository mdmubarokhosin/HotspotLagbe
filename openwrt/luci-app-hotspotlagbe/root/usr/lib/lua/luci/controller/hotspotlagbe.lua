-- Hotspot Lagbe — LuCI controller (LuCI 0.10.x / OpenWrt 21-23)
-- Menu: Services -> Hotspot Lagbe
module("luci.controller.hotspotlagbe", package.seeall)

function index()
	if not nixio.fs.access("/etc/config/hotspotlagbe") then
		return
	end
	entry({"admin", "services", "hotspotlagbe"}, cbi("hotspotlagbe"), _("Hotspot Lagbe"), 60)
	entry({"admin", "services", "hotspotlagbe_status"}, call("action_status")).leaf = true
end

-- JSON status endpoint consumed by the page template
function action_status()
	local json = require("luci.jsonc")
	local state = { state = "unknown", agentVersion = "1.0.0" }
	local f = io.open("/var/run/hotspot-lagbe/state.json", "r")
	if f then
		local raw = f:read("*a") or ""
		f:close()
		local ok, parsed = pcall(json.parse, raw)
		if ok and type(parsed) == "table" then
			state = parsed
			state.state = "connected"
		end
	end
	local uci = require("luci.model.uci").cursor()
	state.nasId = uci:get("hotspotlagbe", "main", "nas_id") or ""
	state.claimCode = uci:get("hotspotlagbe", "main", "claim_code") or ""
	state.apiBase = uci:get("hotspotlagbe", "main", "api_base") or ""
	luci.http.prepare_content("application/json")
	luci.http.write(json.stringify(state))
end
