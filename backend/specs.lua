-- Keeps the PC specs JSON in the plugin's Millennium config, so store pages
-- can show a score right away instead of waiting for dxdiag on every start.
local logger     = require("logger")
local millennium = require("millennium")
local json       = require("json")
local spec_test  = require("spec_test")

local MAX_AGE_SECONDS = 7 * 24 * 3600

-- "waiting" until on_frontend_loaded, then "running", then "ready" or "failed"
local state = "waiting"

local function cached()
    local text = millennium.config.get("specs")
    if type(text) ~= "string" or text == "" then return nil, 0 end
    return text, tonumber(millennium.config.get("specs_time")) or 0
end

-- utils.exec blocks the backend until the script ends (about 1-2 minutes),
-- so the script runs only when there is no cache or the cache is old.
local function refresh_if_old()
    local text, saved_at = cached()
    if text and os.time() - saved_at < MAX_AGE_SECONDS then
        state = "ready"
        logger:info("Using saved specs from " .. os.date("%Y-%m-%d %H:%M", saved_at))
        return
    end

    state = "running"
    local ok, result = pcall(spec_test.run)
    if not ok then
        logger:error("GAMEFIT RESULT: FAIL - Lua error: " .. tostring(result))
    end
    if ok and type(result) == "string" then
        millennium.config.set("specs", result)
        millennium.config.set("specs_time", os.time())
        state = "ready"
    else
        state = "failed"
    end
end

-- JSON for the store page: {"state": ..., "specs": {...}}.
-- A saved copy is returned even if the latest refresh failed.
local function get_json()
    local text = cached()
    if text then return '{"state":"ready","specs":' .. text .. '}' end
    return json.encode({ state = state })
end

return { refresh_if_old = refresh_if_old, get_json = get_json }
