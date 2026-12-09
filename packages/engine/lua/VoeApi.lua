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
	"LifeRegenRecovery", "ManaRegenRecovery", "Str", "Dex", "Int", "ReqStr", "ReqDex", "ReqInt",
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

local describeItem -- defined with the item database below

local function itemsSnapshot(b)
	local out = {}
	for _, slot in ipairs(b.itemsTab.orderedSlots) do
		local item = b.itemsTab.items[slot.selItemId]
		if item and not slot.nodeId then
			local d = describeItem(item)
			d.slot = slot.slotName
			d.id = item.id
			d.fullName = item.name
			d.raw = nil
			out[#out + 1] = d
		end
	end
	return out
end

local function requirementWarnings(output)
	local out = {}
	for _, attr in ipairs({ { "Str", "Strength" }, { "Dex", "Dexterity" }, { "Int", "Intelligence" } }) do
		local key, label = attr[1], attr[2]
		local need, have = output["Req" .. key] or 0, output[key] or 0
		if need > have then
			local src = output["Req" .. key .. "Item"] or {}
			local from = src.source == "Item" and src.sourceItem and src.sourceItem.name
				or src.source == "Gem" and src.sourceGem and src.sourceGem.nameSpec
				or src.source == "Support Gems" and "your support gems" or nil
			out[#out + 1] = { kind = "attribute", attribute = key, label = label, required = need, have = have, missing = need - have, source = from,
				sourceType = src.source == "Item" and "item" or src.source and "gem" or nil }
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
	local items = itemsSnapshot(b)
	local nodes = {}
	for id in pairs(spec.allocNodes) do nodes[#nodes + 1] = id end
	table.sort(nodes)
	return {
		level = b.characterLevel,
		classId = spec.curClassId,
		ascendClassId = spec.curAscendClassId,
		className = spec.curClassName,
		ascendancyName = spec.curAscendClassName,
		treeVersion = spec.treeVersion,
		allocatedNodes = nodes,
		items = items,
		skills = skillsSnapshot(b),
		stats = stats,
		warnings = (function()
			local w = requirementWarnings(output)
			for _, it in ipairs(items) do
				if it.req and it.req.level > b.characterLevel then
					w[#w + 1] = { kind = "level", label = "Level", required = it.req.level, have = b.characterLevel,
						missing = it.req.level - b.characterLevel, source = it.fullName, slot = it.slot }
				end
			end
			return w
		end)(),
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

-- Class and ascendancy ------------------------------------------------------------
function api.listClasses()
	local out = {}
	for classId, class in pairs(build().spec.tree.classes) do
		local asc = {}
		for i = 1, #class.classes do
			asc[#asc + 1] = { id = i, name = class.classes[i].name }
		end
		out[#out + 1] = { id = classId, name = class.name, ascendancies = asc,
			str = class.base_str, dex = class.base_dex, int = class.base_int }
	end
	table.sort(out, function(a, b) return a.name < b.name end)
	return out
end

-- Changing class resets the passive tree unless the new class's start is connected (same as PoB).
function api.selectClass(classId)
	local spec = build().spec
	if classId ~= spec.curClassId then
		spec:SelectClass(classId)
		spec:AddUndoState()
	end
	recalc()
	return api.snapshot()
end

function api.selectAscendancy(ascendClassId)
	local spec = build().spec
	spec:SelectAscendClass(ascendClassId)
	spec:AddUndoState()
	recalc()
	return api.snapshot()
end

-- Equipment --------------------------------------------------------------------------
-- Equip item text (from the item database's `raw`, or copied from the game) into a slot.
-- Without a slot, PoB picks the item's natural slot.
function api.equipItem(rawText, slotName)
	local tab = build().itemsTab
	tab:CreateDisplayItemFromRaw(rawText)
	local item = tab.displayItem
	if not item then error("Could not read that item") end
	if slotName then
		local slot = tab.slots[slotName]
		if not slot then error("Unknown slot " .. tostring(slotName)) end
		tab:AddItem(item, true)
		tab:SetDisplayItem()
		slot:SetSelItemId(item.id)
	else
		tab:AddItem(item, false)
		tab:SetDisplayItem()
	end
	tab:PopulateSlots()
	tab:AddUndoState()
	recalc()
	return api.snapshot()
end

function api.unequip(slotName)
	local tab = build().itemsTab
	local slot = tab.slots[slotName]
	if not slot then error("Unknown slot " .. tostring(slotName)) end
	slot:SetSelItemId(0)
	tab:PopulateSlots()
	tab:AddUndoState()
	recalc()
	return api.snapshot()
end

-- Item database -------------------------------------------------------------------
-- PoB builds its unique list in a coroutine over several frames; pump until done.
local function ensureItemDB()
	local guard = 0
	while main.uniqueDB.loading and guard < 10000 do
		runCallback("OnFrame")
		guard = guard + 1
	end
end

local function currentLines(item, modLines)
	local out = {}
	for _, ml in ipairs(modLines or {}) do
		if not ml.variantList or ml.variantList[item.variant] then
			out[#out + 1] = ml.line
		end
	end
	return out
end

local ARMOUR_KEYS = { "Armour", "Evasion", "EnergyShield", "Ward", "BlockChance" }
local WEAPON_KEYS = { "PhysicalMin", "PhysicalMax", "FireMin", "FireMax", "ColdMin", "ColdMax",
	"LightningMin", "LightningMax", "ChaosMin", "ChaosMax", "AttackRate", "CritChance", "range", "ReloadTime" }

local function pick(src, keys)
	if not src then return nil end
	local out, any = {}, false
	for _, k in ipairs(keys) do
		local v = src[k]
		if type(v) == "number" and v ~= 0 then out[k] = v; any = true end
	end
	return any and out or nil
end

local function requirementsOf(item)
	local r = item.requirements or {}
	local function attr(k) return math.max(r[k .. "Mod"] or 0, r[k] or 0) end
	return { level = r.level or 0, str = attr("str"), dex = attr("dex"), int = attr("int") }
end

describeItem = function(item)
	local base = item.base or {}
	local variants
	if item.variantList and #item.variantList > 1 then variants = item.variantList end
	return {
		name = item.title or item.name,
		base = item.baseName,
		type = base.type,
		subType = base.subType,
		rarity = item.rarity,
		req = requirementsOf(item),
		implicits = currentLines(item, item.implicitModLines),
		explicits = currentLines(item, item.explicitModLines),
		armour = pick(item.armourData, ARMOUR_KEYS),
		weapon = item.weaponData and pick(item.weaponData[1], WEAPON_KEYS) or nil,
		variants = variants,
		variant = variants and item.variant or nil,
		sockets = item.itemSocketCount,
		-- text PoB parses back into this exact item (pass to addItem to equip it)
		raw = item:BuildRaw(),
	}
end

-- Every unique and every base item PoB knows, with current stats.
function api.itemDatabase()
	ensureItemDB()
	local uniques, bases = {}, {}
	for _, item in pairs(main.uniqueDB.list) do
		uniques[#uniques + 1] = describeItem(item)
	end
	table.sort(uniques, function(a, b) return a.name < b.name end)
	for name, base in pairs(data.itemBases) do
		if not base.hidden then
			local ok, item = pcall(function() return new("Item"):Item("Rarity: NORMAL\n" .. name) end)
			if ok and item and item.base then
				local d = describeItem(item)
				d.name = name
				d.implicitText = base.implicit
				d.dropLevel = base.req and base.req.level or 0
				bases[#bases + 1] = d
			end
		end
	end
	table.sort(bases, function(a, b) return a.name < b.name end)
	return { pobVersion = launch.versionNumber, uniques = uniques, bases = bases }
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
