-- Native smoke test: run from PoB's src/ folder via voe-host.
local t0 = os.clock()
local api = dofile(VOE_BOOT or "../../../packages/engine/lua/boot.lua")
local json = require("dkjson")
print(string.format("boot: %.2fs", os.clock() - t0))
local function timed(label, f, ...)
	local t = os.clock(); local r = f(...); print(string.format("%s: %.3fs", label, os.clock() - t)); return r
end
timed("newBuild", api.newBuild)
timed("setLevel", api.setLevel, 70)
timed("addItem", api.addItem, "New Item\nRazor Quarterstaff\n+50% to Critical Damage Bonus")
local snap = timed("addSkillGroup", api.addSkillGroup, "Fireball 20/0  1", true)
print(json.encode({ items = snap.items, skills = snap.skills, life = snap.stats.Life, dps = snap.stats.TotalDPS, crit = snap.stats.CritMultiplier }))
local code = timed("exportCode", api.exportCode)
local snap2 = timed("importCode", api.importCode, code)
assert(snap2.level == 70 and #snap2.items == 1 and #snap2.skills == #snap.skills, "round trip lost data")
assert(math.abs(snap2.stats.TotalDPS - snap.stats.TotalDPS) < 1e-6, "round trip changed DPS")
print("round trip OK, DPS", snap2.stats.TotalDPS)
print(api.dispatch('{"cmd":"setLevel","args":[90]}'):sub(1, 80))
