-- Vibe of Exile command API over Path of Building PoE2.
-- PoB owns the build; every command mutates PoB's own objects and returns a JSON snapshot.
local dkjson = require("dkjson")

local api = {}
local main = __mainObject__.main

local function build() return main.modes["BUILD"] end

local function recalc()
	local b = build()
	b.buildFlag = true
	runCallback("OnFrame")
	return b
end

function api.newBuild()
	main:SetMode("BUILD", false, "New build")
	runCallback("OnFrame")
	return api.snapshot()
end

function api.importXml(xmlText, name)
	main:SetMode("BUILD", false, name or "Imported build", xmlText)
	runCallback("OnFrame")
	return api.snapshot()
end

function api.decodeCode(code)
	code = code:gsub("%s", "")
	local xmlText = Inflate(common.base64.decode(code:gsub("-", "+"):gsub("_", "/")))
	if not xmlText or xmlText == "" then error("Not a valid Path of Building code") end
	return xmlText
end

function api.importCode(code, name)
	return api.importXml(api.decodeCode(code), name)
end

function api.exportCode()
	local xmlText = build():SaveDB("code")
	return (common.base64.encode(Deflate(xmlText)):gsub("+", "-"):gsub("/", "_"))
end

local STAT_KEYS = {
	"Life", "Mana", "EnergyShield", "Spirit", "Armour", "Evasion", "Ward",
	"FireResist", "ColdResist", "LightningResist", "ChaosResist",
	"BlockChance", "SpellBlockChance", "SpellSuppressionChance",
	"TotalEHP", "PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken",
	"LightningMaximumHitTaken", "ChaosMaximumHitTaken",
	"TotalDPS", "CombinedDPS", "FullDPS", "AverageHit", "Speed", "CritChance", "CritMultiplier",
	"HitChance", "TotalDot", "BleedDPS", "IgniteDPS", "PoisonDPS",
	"LifeRegenRecovery", "ManaRegenRecovery", "Str", "Dex", "Int",
}

function api.setLevel(level)
	-- Goes through PoB's own level box so config and auto-level mode update too.
	build().controls.characterLevel:SetText(tostring(math.floor(level)), true)
	recalc()
	return api.snapshot()
end

-- Item text as copied from the game (Ctrl+C) or PoB's own item format.
function api.addItem(rawText)
	local tab = build().itemsTab
	tab:CreateDisplayItemFromRaw(rawText)
	if not tab.displayItem then error("Could not parse item") end
	tab:AddDisplayItem()
	recalc()
	return api.snapshot()
end

-- Skill group in PoB's paste format, e.g. "Fireball 20/0  1".
function api.addSkillGroup(text, makeMain)
	local b = build()
	b.skillsTab:PasteSocketGroup(text)
	if makeMain then b.mainSocketGroup = #b.skillsTab.socketGroupList end
	recalc()
	return api.snapshot()
end

-- Add a skill group from structured gems: { {name=, level=, quality=}, ... }
function api.addSkill(gems, makeMain)
	local lines = {}
	for _, gem in ipairs(gems or {}) do
		local name = tostring(gem.name or ""):gsub("[\r\n]", "")
		if name ~= "" then
			lines[#lines + 1] = string.format("%s %d/%d  1", name, tonumber(gem.level) or 20, tonumber(gem.quality) or 0)
		end
	end
	if #lines == 0 then error("No gems given") end
	local b = build()
	local before = #b.skillsTab.socketGroupList
	b.skillsTab:PasteSocketGroup(table.concat(lines, "\n"))
	if #b.skillsTab.socketGroupList == before then error("Could not add that skill") end
	return api.addSkillGroupDone(makeMain)
end

function api.addSkillGroupDone(makeMain)
	local b = build()
	if makeMain then b.mainSocketGroup = #b.skillsTab.socketGroupList end
	recalc()
	return api.snapshot()
end

-- Every gem players can pick, for search and autocomplete.
function api.listGems()
	local out, seen = {}, {}
	for _, gem in pairs(data.gems) do
		local name = gem.name
		if name and not seen[name] and gem.grantedEffect and not gem.grantedEffect.hidden then
			seen[name] = true
			out[#out + 1] = { name = name, support = gem.grantedEffect.support or false }
		end
	end
	table.sort(out, function(a, b) return a.name < b.name end)
	return out
end

function api.setMainSocketGroup(index)
	build().mainSocketGroup = index
	recalc()
	return api.snapshot()
end

local function itemsSnapshot(b)
	local out = {}
	for _, slot in ipairs(b.itemsTab.orderedSlots) do
		local item = b.itemsTab.items[slot.selItemId]
		if item and not slot.nodeId then
			out[#out + 1] = { slot = slot.slotName, id = item.id, name = item.name, rarity = item.rarity, base = item.baseName }
		end
	end
	return out
end

local function skillsSnapshot(b)
	local out = {}
	for i, group in ipairs(b.skillsTab.socketGroupList) do
		local gems = {}
		for _, gem in ipairs(group.gemList) do
			gems[#gems + 1] = { name = gem.nameSpec, level = gem.level, quality = gem.quality, enabled = gem.enabled ~= false,
				valid = gem.gemData ~= nil,
				support = gem.gemData and gem.gemData.grantedEffect and gem.gemData.grantedEffect.support or false }
		end
		out[#out + 1] = { index = i, label = group.displayLabel or group.label, enabled = group.enabled ~= false,
			main = (b.mainSocketGroup == i), gems = gems }
	end
	return out
end

function api.snapshot()
	local b = build()
	local output = b.calcsTab and b.calcsTab.mainOutput or {}
	local stats = {}
	for _, key in ipairs(STAT_KEYS) do
		local v = output[key]
		if type(v) == "number" then stats[key] = v end
	end
	local spec = b.spec
	local nodes = {}
	for id in pairs(spec.allocNodes) do nodes[#nodes + 1] = id end
	table.sort(nodes)
	return {
		level = b.characterLevel,
		className = spec.curClassName,
		ascendancyName = spec.curAscendClassName,
		treeVersion = spec.treeVersion,
		allocatedNodes = nodes,
		items = itemsSnapshot(b),
		skills = skillsSnapshot(b),
		stats = stats,
	}
end

function api.allocNode(nodeId)
	local spec = build().spec
	local node = spec.nodes[nodeId]
	if not node then error("Unknown passive node " .. tostring(nodeId)) end
	if not node.alloc then
		spec:AllocNode(node, node.path)
		spec:AddUndoState()
	end
	recalc()
	return api.snapshot()
end

-- JSON entry point used by the WASM bridge: {"cmd": "...", "args": [...]}
function api.dispatch(requestJson)
	local req = dkjson.decode(requestJson)
	local fn = api[req.cmd]
	if not fn or req.cmd == "dispatch" then
		return dkjson.encode({ ok = false, error = "Unknown command " .. tostring(req.cmd) })
	end
	local ok, result = pcall(fn, unpack(req.args or {}))
	if ok then
		return dkjson.encode({ ok = true, result = result })
	end
	return dkjson.encode({ ok = false, error = tostring(result) })
end

return api
