local logger     = require("logger")
local millennium = require("millennium")
local specs      = require("specs")

local has_run = false

local function on_load()
    -- Keep this fast: Millennium expects ready() within seconds.
    millennium.ready()
    logger:info("GameFit spec test loaded. Millennium " .. millennium.version())
end

-- The specs script runs here and not in on_load, because dxdiag can be slow.
local function on_frontend_loaded()
    if has_run then return end -- the Steam interface can reload
    has_run = true
    specs.refresh_if_old()
end

-- Called from the store page script (webkit/index.ts) as backend.get_specs().
-- Millennium exposes global functions marked ---@ffi.
---@ffi
---@return string
function get_specs()
    return specs.get_json()
end

return {
    on_load = on_load,
    on_frontend_loaded = on_frontend_loaded,
}
