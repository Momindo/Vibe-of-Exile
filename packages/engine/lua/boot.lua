-- Vibe of Exile engine boot
-- Runs Path of Building PoE2 headless on Lua 5.2 (atty303/lua fork).
-- Must be started with the working directory set to PoB's `src/` folder.
-- LuaJIT compatibility shims adapted from pob-web (MIT, github.com/atty303/pob-web).

local VOE_LUA_DIR = VOE_LUA_DIR or "../../../packages/engine/lua"  -- set to "/pob/voe" in WASM
package.path = "../runtime/lua/?.lua;../runtime/lua/?/init.lua;" .. VOE_LUA_DIR .. "/?.lua;" .. package.path

-- LuaJIT compatibility -------------------------------------------------------
unpack = unpack or table.unpack
loadstring = loadstring or load
bit = {
	lshift = bit32.lshift, rshift = bit32.rshift, arshift = bit32.arshift,
	band = bit32.band, bor = bit32.bor, bxor = bit32.bxor, bnot = bit32.bnot,
	tobit = function(value)
		local n = value % 0x100000000
		return n >= 0x80000000 and n - 0x100000000 or n
	end,
}
if not setfenv then
	local function findenv(f)
		local level = 1
		repeat
			local name, value = debug.getupvalue(f, level)
			if name == "_ENV" then return level, value end
			level = level + 1
		until name == nil
	end
	getfenv = function(f) return select(2, findenv(f)) or _G end
	setfenv = function(f, t)
		local level = findenv(f)
		if level then debug.setupvalue(f, level, t) end
		return f
	end
end
jit = { opt = { start = function() end, stop = function() end }, off = function() end, on = function() end }
arg = arg or {}

-- SimpleGraphic host API (headless) -------------------------------------------
__callbackTable__ = {}
dofile("_SimpleGraphic.def.lua")

Inflate = VoeInflate
Deflate = VoeDeflate
local clock = os.clock
function GetTime() return math.floor(clock() * 1000) end
function GetScriptPath() return "." end
function GetRuntimePath() return "../runtime" end
function GetUserPath() return VOE_USER_PATH or "/tmp/voe-user" end
function GetWorkDir() return "." end
function MakeDir() return true end
function NewFileSearch() return nil end
function GetVirtualScreenSize() return 1920, 1080 end
function ConPrintf(fmt, ...) if VOE_VERBOSE then print(string.format(fmt, ...)) end end

local realRequire = require
function require(name)
	if name == "lcurl.safe" or name == "socket" then return nil end
	return realRequire(name)
end

function runCallback(name, ...)
	if __callbackTable__[name] then
		return __callbackTable__[name](...)
	elseif __mainObject__ and __mainObject__[name] then
		return __mainObject__[name](__mainObject__, ...)
	end
end

-- Start PoB ------------------------------------------------------------------
dofile("Launch.lua")
__mainObject__.continuousIntegrationMode = false
runCallback("OnInit")
runCallback("OnFrame")
if __mainObject__.promptMsg then
	error("PoB failed to start: " .. tostring(__mainObject__.promptMsg))
end

return require("VoeApi")
