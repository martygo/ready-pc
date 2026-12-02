-- Question: can the Lua backend run collect-specs.ps1 and receive its JSON?
local logger     = require("logger")
local millennium = require("millennium")
local utils      = require("utils")
local json       = require("json")

local ASSET = "resources/collect-specs.ps1"
local KEYS  = { "cpu", "gpus", "ramGB", "os", "directX", "disks", "warnings" }

local function fail(reason)
    logger:error("READYPC RESULT: FAIL - " .. reason)
    return false
end

local function powershell_path()
    local root = utils.getenv("SystemRoot") or "C:\\Windows"
    return root .. "\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"
end

-- utils.exec runs: cmd.exe /c <command>. It returns only standard output.
-- "< NUL" gives PowerShell an empty input, so it cannot wait for typing.
local function run_powershell(arguments)
    local command = powershell_path() .. " -NoProfile -NonInteractive " .. arguments .. " < NUL"
    local start = utils.time_ms()
    local output, status = utils.exec(command)
    return output, status, (utils.time_ms() - start) / 1000
end

-- Step A: can the backend start PowerShell at all?
local function check_powershell()
    local output, status, seconds = run_powershell('-Command "Write-Output READYPC-OK"')
    if not output then
        return fail("step A: could not start a command: " .. tostring(status))
    end
    if status ~= 0 or not output:find("READYPC-OK", 1, true) then
        return fail(string.format("step A: PowerShell exit code %s, output: [%s]", tostring(status), output))
    end
    logger:info(string.format("Step A passed: PowerShell answered in %.1f s", seconds))
    return true
end

local function report(text, seconds)
    -- cjson turns JSON null into json.null, which is not a Lua table, number or string
    local decoded, data = pcall(json.decode, text)
    if not decoded or type(data) ~= "table" then
        return fail("step B: output is not valid JSON: " .. tostring(data))
    end
    for _, key in ipairs(KEYS) do
        if data[key] == nil then return fail("step B: the JSON has no '" .. key .. "' field") end
    end

    local missing = {}
    local function expect(name, good)
        if not good then table.insert(missing, name) end
    end
    expect("cpu", type(data.cpu) == "table")
    expect("gpus", type(data.gpus) == "table" and #data.gpus > 0)
    expect("ramGB", type(data.ramGB) == "number")
    expect("os", type(data.os) == "table")
    expect("directX", type(data.directX) == "string") -- comes from dxdiag
    expect("disks", type(data.disks) == "table" and #data.disks > 0)

    -- Windows PowerShell may not send accented letters as UTF-8. Only report it here.
    if text:find("[\128-\255]") then
        logger:warn("The output has non-ASCII characters. Check that they are readable.")
    end

    -- The specs themselves are not logged, because people share logs.
    if type(data.warnings) == "table" then
        for _, warning in ipairs(data.warnings) do logger:warn("Script warning: " .. tostring(warning)) end
    end
    logger:info(string.format("The script took %.1f s", seconds))
    if #missing > 0 then
        logger:warn("READYPC RESULT: PASS, BUT INCOMPLETE - JSON received; not read: "
            .. table.concat(missing, ", "))
    else
        logger:info("READYPC RESULT: PASS - JSON received with all main readings")
    end
    return text
end

-- Step B: run the real script. It is stored inside the plugin package,
-- so it is first copied to a temporary file that PowerShell can open.
local function check_script()
    local source = millennium.assets.read(ASSET)
    if not source then return fail("step B: " .. ASSET .. " is not inside the plugin") end

    local temp = utils.getenv("TEMP")
    if not temp then return fail("step B: the TEMP folder is unknown") end
    local base = temp .. "\\readypc-" .. utils.uuid()
    local script_path, error_path = base .. ".ps1", base .. ".err.txt"

    local written, write_error = utils.write_file(script_path, source)
    if not written then
        return fail("step B: could not write the temporary script: " .. tostring(write_error))
    end

    logger:info("Step B: running collect-specs.ps1. This can take more than a minute...")
    -- RemoteSigned applies to this one PowerShell process only. It changes no PC setting.
    local ran, output, status, seconds = pcall(run_powershell,
        '-ExecutionPolicy RemoteSigned -File "' .. script_path .. '" 2> "' .. error_path .. '"')
    local errors = utils.read_file(error_path)

    -- remove only the two files made above
    os.remove(script_path)
    os.remove(error_path)

    if not ran then return fail("step B: " .. tostring(output)) end
    if errors and errors ~= "" then logger:warn("PowerShell error output:\n" .. errors) end
    if not output then return fail("step B: could not run the script: " .. tostring(status)) end
    if status ~= 0 then
        return fail(string.format("step B: exit code %s after %.1f s", tostring(status), seconds))
    end

    -- remove a UTF-8 byte order mark, if there is one
    return report((output:gsub("^\239\187\191", "")), seconds)
end

-- Returns the script's JSON text when it arrived (even if incomplete), or false.
local function run()
    if jit.os ~= "Windows" then return fail("this test needs Windows") end
    return check_powershell() and check_script()
end

return { run = run }
