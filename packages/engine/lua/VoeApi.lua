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

-- A gem can't be below its tier: a tier V skill is cut from an uncut gem of level 5 or more.
local function minGemLevel(gem)
	if not gem or not gem.grantedEffect or gem.grantedEffect.support then return 1 end
	return math.max(1, gem.Tier or 1)
end
local function clampGemLevel(gem, level)
	level = math.floor(tonumber(level) or 20)
	if not gem then return level end
	return math.max(minGemLevel(gem), math.min(level, gem.naturalMaxLevel or 20))
end
local function gemLevelReq(gem, level)
	local lv = gem and gem.grantedEffect and gem.grantedEffect.levels
	return lv and lv[level] and lv[level].levelRequirement or 0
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
			local gemData
			for _, g in pairs(data.gems) do if g.name == name then gemData = g break end end
			lines[#lines + 1] = string.format("%s %d/%d  1", name, clampGemLevel(gemData, gem.level), tonumber(gem.quality) or 0)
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

-- Edit an existing skill group (index from 1, as in the snapshot).
local function editGroup(index, fn)
	local b = build()
	local group = b.skillsTab.socketGroupList[index]
	if not group then error("No skill group " .. tostring(index)) end
	fn(b, group)
	b.skillsTab:ProcessSocketGroup(group)
	b.skillsTab:AddUndoState()
	b.buildFlag = true
	recalc()
	return api.snapshot()
end

function api.addGemToGroup(index, name, level, quality)
	return editGroup(index, function(_, group)
		local gemId = data.gems[name] and name or nil
		table.insert(group.gemList, { nameSpec = gemId and data.gems[name].name or name, gemId = gemId, level = clampGemLevel(gemId and data.gems[name], level), quality = tonumber(quality) or 0,
			enabled = true, count = 1, enableGlobal1 = true, enableGlobal2 = true, corruptLevel = 0 })
	end)
end

function api.removeGem(index, gemIndex)
	return editGroup(index, function(_, group)
		table.remove(group.gemList, gemIndex)
	end)
end

function api.setGemLevel(index, gemIndex, level)
	return editGroup(index, function(_, group)
		local gem = group.gemList[gemIndex]
		if gem then gem.level = clampGemLevel(gem.gemData, level or gem.level) end
	end)
end

function api.toggleGem(index, gemIndex)
	return editGroup(index, function(_, group)
		local gem = group.gemList[gemIndex]
		if gem then gem.enabled = not gem.enabled end
	end)
end

function api.removeSkillGroup(index)
	local b = build()
	if not b.skillsTab.socketGroupList[index] then error("No skill group " .. tostring(index)) end
	table.remove(b.skillsTab.socketGroupList, index)
	if b.mainSocketGroup >= index then b.mainSocketGroup = math.max(1, b.mainSocketGroup - 1) end
	b.skillsTab:SetDisplayGroup(nil)
	b.skillsTab:AddUndoState()
	b.buildFlag = true
	recalc()
	return api.snapshot()
end

-- Every gem players can pick, for search and autocomplete.
function api.listGems()
	local out, seen = {}, {}
	for gameId, gem in pairs(data.gems) do
		local name = gem.name
		local ge = gem.grantedEffect
		if name and not seen[name] and ge and not ge.hidden then
			seen[name] = true
			out[#out + 1] = {
				id = gameId, name = name, support = ge.support or false, tier = gem.Tier or 0,
				type = gem.gemType, tags = gem.tagString, weapons = gem.weaponRequirements,
				str = gem.reqStr or 0, dex = gem.reqDex or 0, int = gem.reqInt or 0,
				maxLevel = gem.naturalMaxLevel or 20, minLevel = minGemLevel(gem), lineage = ge.isLineage or nil,
				levelReqs = (function()
					local r = {}
					for l = 1, gem.naturalMaxLevel or 20 do r[l] = gemLevelReq(gem, l) end
					return r
				end)(),
				icon = ge.icon, art = ge.id, description = ge.description, color = ge.color,
				spirit = (ge.levels and ge.levels[1] and ge.levels[1].spiritReservationFlat) or nil,
			}
		end
	end
	table.sort(out, function(a, b) return a.name < b.name end)
	return out
end

-- PoB's own gem tooltip, as lines with PoB colour codes (^7, ^xRRGGBB). Separators are {sep=true}.
local GemTooltip
function api.gemTooltip(nameOrId, level)
	GemTooltip = GemTooltip or LoadModule("Classes/GemTooltip")
	local gem = data.gems[nameOrId]
	if not gem then
		for _, g in pairs(data.gems) do
			if g.name == nameOrId then gem = g break end
		end
	end
	if not gem then error("Unknown gem " .. tostring(nameOrId)) end
	local lines = {}
	local tooltip = {
		AddLine = function(_, size, text) lines[#lines + 1] = { size = size, text = text } end,
		AddSeparator = function() lines[#lines + 1] = { sep = true } end,
		AddBuildPlannerNote = function() end,
	}
	local instance = { gemData = gem, level = level or 1, quality = 0, enabled = true, nameSpec = gem.name }
	GemTooltip.AddGemTooltip(tooltip, build(), instance, {})
	local ge = gem.grantedEffect
	return { lines = lines, description = ge and ge.description or nil }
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
				support = gem.gemData and gem.gemData.grantedEffect and gem.gemData.grantedEffect.support or false,
				gemId = gem.gemId, color = gem.gemData and gem.gemData.grantedEffect and gem.gemData.grantedEffect.color,
				icon = gem.gemData and gem.gemData.grantedEffect and gem.gemData.grantedEffect.icon,
				str = gem.gemData and gem.gemData.reqStr or 0, dex = gem.gemData and gem.gemData.reqDex or 0,
				int = gem.gemData and gem.gemData.reqInt or 0,
				tier = gem.gemData and gem.gemData.Tier or 0, minLevel = minGemLevel(gem.gemData),
				levelReq = gemLevelReq(gem.gemData, gem.level) }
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
		attributeChoices = (function()
			local out = {}
			for id, n in pairs(spec.hashOverrides or {}) do
				if spec.allocNodes[id] then out[#out + 1] = { id = id, name = n.dn, icon = n.icon } end
			end
			return out
		end)(),
		points = (function()
			local used, asc = spec:CountAllocNodes()
			return { used = used, ascendancy = asc, ascendancyMax = 8 }
		end)(),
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
			for _, group in ipairs(b.skillsTab.socketGroupList) do
				for _, gem in ipairs(group.gemList) do
					local need = gemLevelReq(gem.gemData, gem.level)
					if gem.enabled ~= false and need > b.characterLevel then
						w[#w + 1] = { kind = "level", label = "Level", required = need, have = b.characterLevel,
							missing = need - b.characterLevel, source = gem.nameSpec .. " (gem level " .. gem.level .. ")", sourceType = "gem" }
					end
				end
			end
			return w
		end)(),
	}
end

-- attributeIndex (1 Str, 2 Dex, 3 Int) picks what attribute nodes on the path give, like the game's prompt.
function api.allocNode(nodeId, attributeIndex)
	local spec = build().spec
	local node = spec.nodes[nodeId]
	if not node then error("Unknown passive node " .. tostring(nodeId)) end
	if attributeIndex then spec.attributeIndex = attributeIndex end
	if not node.alloc then
		if not node.path then error("That passive isn't connected to your tree") end
		spec:AllocNode(node, node.path)
		spec:AddUndoState()
	end
	recalc()
	return api.snapshot()
end

-- Removes the node and everything that was only connected through it.
function api.deallocNode(nodeId)
	local spec = build().spec
	local node = spec.nodes[nodeId]
	if not node then error("Unknown passive node " .. tostring(nodeId)) end
	if node.alloc and node.type ~= "ClassStart" and node.type ~= "AscendClassStart" then
		spec:DeallocNode(node)
		spec:AddUndoState()
	end
	recalc()
	return api.snapshot()
end

-- Change which attribute an allocated attribute node gives.
function api.setAttributeNode(nodeId, attributeIndex)
	local spec = build().spec
	spec:SwitchAttributeNode(nodeId, attributeIndex)
	spec:BuildAllDependsAndPaths()
	spec:AddUndoState()
	recalc()
	return api.snapshot()
end

-- Hover preview: the nodes that would be allocated (or removed) by clicking this one.
function api.nodePath(nodeId)
	local spec = build().spec
	local node = spec.nodes[nodeId]
	local out = {}
	if not node then return out end
	local list = node.alloc and node.depends or node.path or {}
	for _, n in ipairs(list) do out[#out + 1] = n.id end
	return out
end

-- Static tree geometry for the renderer. Positions are PoB's (game units, origin at the tree centre).
local layoutCache = {}
function api.treeLayout()
	local tree = build().spec.tree
	if layoutCache[tree.treeVersion] then return layoutCache[tree.treeVersion] end
	local nodes = {}
	for id, node in pairs(tree.nodes) do
		if node.group and node.type ~= "OnlyImage" and node.x then
			local links = {}
			for _, c in ipairs(node.connections or {}) do
				links[#links + 1] = { c.id, c.orbit or 0 }
			end
			local opts
			if node.isAttribute and node.options then
				opts = {}
				for _, o in ipairs(node.options) do opts[#opts + 1] = { name = o.name, icon = o.icon } end
			end
			nodes[#nodes + 1] = {
				id = id, x = node.x, y = node.y, type = node.type, name = node.dn, stats = node.sd,
				icon = node.icon, asc = node.ascendancyName, overlay = node.overlay and {
					alloc = node.overlay.alloc, path = node.overlay.path, unalloc = node.overlay.unalloc } or nil,
				group = node.g, orbit = node.o, angle = node.angle, links = links, options = opts,
				socket = node.containJewelSocket or nil, flavour = node.flavourText,
				classes = node.classesStart,
			}
		end
	end
	table.sort(nodes, function(a, b) return a.id < b.id end)
	local groups = {}
	for gid, g in pairs(tree.groups) do
		groups[#groups + 1] = { id = gid, x = g.x, y = g.y }
	end
	local classes = {}
	for classId, class in pairs(tree.classes) do
		local ascs = {}
		for i, a in ipairs(class.classes) do
			ascs[#ascs + 1] = { id = i, name = a.name, startNodeId = a.startNodeId, background = a.background }
		end
		classes[#classes + 1] = { id = classId, name = class.name, startNodeId = class.startNodeId,
			background = class.background, ascendancies = ascs }
	end
	local out = {
		version = tree.treeVersion, orbitRadii = tree.orbitRadii,
		bounds = { tree.min_x, tree.min_y, tree.max_x, tree.max_y },
		nodes = nodes, groups = groups, classes = classes,
	}
	layoutCache[tree.treeVersion] = out
	return out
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
		socketLimit = base.socketLimit,
		runes = (item.itemSocketCount or 0) > 0 and item.runes or nil,
		runeLines = currentLines(item, item.runeModLines),
		quality = item.quality,
		-- text PoB parses back into this exact item (pass to addItem to equip it)
		raw = item:BuildRaw(),
	}
end

-- Item editor -----------------------------------------------------------------------
-- Read item text (database raw, PoB format or copied from the game) into an item, crafting its affixes.
local function readItem(raw)
	local ok, item = pcall(function() return new("Item"):Item(raw) end)
	if not ok or not item or not item.base then error("Could not read that item. Copy it in game with Ctrl+C and paste it here.") end
	if item.crafted then
		item:Craft()
		item:BuildAndParseRaw()
	end
	return item
end

local function modLabel(mod)
	local parts = {}
	for i, line in ipairs(mod) do
		parts[i] = line:gsub("%(%-?[%d%.]+%-%-?[%d%.]+%)", "#"):gsub("%d+%.?%d*", "#")
	end
	return table.concat(parts, " / ")
end

-- Affixes that can roll on a base, grouped like the game's tiers: one series per stat, best tier first.
local poolCache = {}
local function affixPools(item)
	if not item.affixes then return { prefix = {}, suffix = {} } end
	local key = item.baseName
	if poolCache[key] then return poolCache[key] end
	local bySeries, out = {}, { prefix = {}, suffix = {} }
	for modId, mod in pairs(item.affixes) do
		if (mod.type == "Prefix" or mod.type == "Suffix") and item:GetModSpawnWeight(mod) > 0 then
			local sk = mod.type .. ":" .. table.concat(mod.statOrder or {}, ",") .. ":" .. tostring(mod.group)
			local series = bySeries[sk]
			if not series then
				series = { type = mod.type, group = mod.group, label = modLabel(mod), tiers = {}, order = (mod.statOrder or {})[1] or 0 }
				bySeries[sk] = series
				table.insert(out[mod.type:lower()], series)
			end
			table.insert(series.tiers, { id = modId, level = mod.level or 0, affix = mod.affix, text = table.concat(mod, " / ") })
		end
	end
	for _, list in pairs(out) do
		for _, series in ipairs(list) do
			table.sort(series.tiers, function(a, b) return a.level > b.level end)
			for i, t in ipairs(series.tiers) do t.tier = i end
		end
		table.sort(list, function(a, b) if a.order ~= b.order then return a.order < b.order end return a.label < b.label end)
	end
	poolCache[key] = out
	return out
end

-- Runes, soul cores and other augments that fit this item's sockets, with what they add here.
local runeCache = {}
local function runeOptions(item)
	local baseType, specificType = item:GetSocketedAugmentTypes()
	local key = tostring(baseType) .. "|" .. tostring(specificType)
	if runeCache[key] then return runeCache[key] end
	local out = {}
	for name, rune in pairs(data.itemMods.Runes) do
		local mod = (specificType and rune[specificType]) or (baseType and rune[baseType])
		if mod then
			local lines = {}
			for i, line in ipairs(mod) do lines[i] = line end
			out[#out + 1] = { name = name, type = mod.type, lines = lines, level = mod.levelReq or 0 }
		end
	end
	table.sort(out, function(a, b) if a.type ~= b.type then return a.type < b.type end if a.level ~= b.level then return a.level < b.level end return a.name < b.name end)
	runeCache[key] = out
	return out
end

local function affixList(list, limit)
	local out = {}
	for i = 1, limit do
		local a = list[i]
		out[i] = (a and a.modId ~= "None") and { modId = a.modId, range = a.range or 0.5 } or false
	end
	return out
end

-- Everything the item editor needs: the item's current state, the affixes and augments it can take.
function api.itemEditor(raw)
	local item = readItem(raw)
	local implicits = currentLines(item, item.implicitModLines)
	if #implicits == 0 and item.base.implicit and #item.implicitModLines == 0 then
		for line in tostring(item.base.implicit):gmatch("[^\n]+") do implicits[#implicits + 1] = line end
	end
	local custom = {}
	for _, ml in ipairs(item.explicitModLines) do
		if (not item.crafted or ml.custom) and (not ml.variantList or ml.variantList[item.variant]) then custom[#custom + 1] = ml.line end
	end
	return {
		item = describeItem(item),
		base = item.baseName,
		rarity = item.rarity,
		name = item.title,
		quality = item.quality or 0,
		crafted = item.crafted or false,
		canCraft = item.affixes ~= nil and item.rarity ~= "UNIQUE",
		prefixes = item.crafted and affixList(item.prefixes, 3) or {},
		suffixes = item.crafted and affixList(item.suffixes, 3) or {},
		implicits = implicits,
		custom = custom,
		sockets = item.itemSocketCount or 0,
		socketLimit = item.base.socketLimit or 0,
		runes = item.runes or {},
		pools = affixPools(item),
		runeOptions = (item.base.socketLimit or 0) > 0 and runeOptions(item) or {},
	}
end

-- Names of every rune, soul core, idol and other augment (for the art lookup).
function api.listRuneNames()
	local out = {}
	for name in pairs(data.itemMods.Runes) do out[#out + 1] = name end
	table.sort(out)
	return out
end

-- Build an item from the editor's fields; returns it described, with `raw` to equip it.
-- spec: { base, rarity, name, quality, prefixes = {{modId, range}}, suffixes, implicits = {lines}, custom = {lines}, sockets, runes = {names} }
function api.craftItem(spec)
	local rarity = (spec.rarity or "NORMAL"):upper()
	local lines = { "Rarity: " .. rarity }
	local function clean(text) return (tostring(text or ""):gsub("[\r\n]", " ")) end
	if (rarity == "RARE" or rarity == "UNIQUE") and spec.name and spec.name ~= "" then lines[#lines + 1] = clean(spec.name) end
	lines[#lines + 1] = clean(spec.base)
	local affixes = {}
	if rarity == "MAGIC" or rarity == "RARE" then
		local limit = rarity == "MAGIC" and 1 or 3
		for _, kind in ipairs({ "Prefix", "Suffix" }) do
			local list = spec[kind:lower() .. "es"] or {}
			for i = 1, limit do
				local a = list[i]
				if type(a) == "table" and a.modId and a.modId ~= "" then
					affixes[#affixes + 1] = string.format("%s: {range:%s}%s", kind, tostring(math.max(0, math.min(1, tonumber(a.range) or 0.5))), clean(a.modId))
				end
			end
		end
	end
	if #affixes > 0 then
		lines[#lines + 1] = "Crafted: true"
		for _, l in ipairs(affixes) do lines[#lines + 1] = l end
	end
	if tonumber(spec.quality) and tonumber(spec.quality) > 0 then lines[#lines + 1] = "Quality: " .. math.floor(tonumber(spec.quality)) end
	local sockets = math.floor(tonumber(spec.sockets) or 0)
	if sockets > 0 then
		local s = {}
		for i = 1, sockets do s[i] = "S" end
		lines[#lines + 1] = "Sockets: " .. table.concat(s, " ")
		for i = 1, sockets do
			local r = spec.runes and spec.runes[i]
			lines[#lines + 1] = "Rune: " .. ((type(r) == "string" and r ~= "" and data.itemMods.Runes[r]) and r or "None")
		end
	end
	local implicits = spec.implicits or {}
	lines[#lines + 1] = "Implicits: " .. #implicits
	for _, l in ipairs(implicits) do lines[#lines + 1] = clean(l) end
	for _, l in ipairs(spec.custom or {}) do
		l = clean(l):gsub("^%s+", ""):gsub("%s+$", "")
		if l ~= "" then lines[#lines + 1] = "{custom}" .. l end
	end
	local item = readItem(table.concat(lines, "\n"))
	if item.runes and #item.runes > 0 then item:UpdateRunes() item:BuildAndParseRaw() end
	return describeItem(item)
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
