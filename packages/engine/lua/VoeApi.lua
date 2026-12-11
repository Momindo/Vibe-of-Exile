-- Vibe of Exile command API over Path of Building PoE2.
-- PoB owns the build; every command mutates PoB's own objects and returns a JSON snapshot.
local dkjson = require("dkjson")

local api = {}
local main = __mainObject__.main

local function build() return main.modes["BUILD"] end

local function recalc()
	local b = build()
	-- PoB's detailed (CALCS) pass follows the Calcs tab's own skill picker; keep it on the main skill
	-- so breakdowns describe the skill the user picked.
	if b.calcsTab then b.calcsTab.input.skill_number = b.mainSocketGroup end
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

-- What happened when the last imported build was moved onto the current passive tree (nil when nothing changed).
local treeConversion

function api.newBuild()
	treeConversion = nil
	main:SetMode("BUILD", false, "New build")
	runCallback("OnFrame")
	return api.snapshot()
end

-- Builds saved on an older tree are moved to the current one, the way PoB's "Convert to latest" does it:
-- node ids carry over, and allocated nodes that were removed or now hold a different passive are dropped.
local function convertToLatestTree(b)
	local spec = b.spec
	local from = spec.treeVersion
	if from == latestTreeVersion or from:match("ruthless") or not b.treeTab then return nil end
	local before = {}
	for id, node in pairs(spec.allocNodes) do
		if node.type ~= "ClassStart" and node.type ~= "AscendClassStart" then before[id] = node.dn or node.name end
	end
	b.treeTab:ConvertToVersion(latestTreeVersion, true, false)
	runCallback("OnFrame")
	local removed, kept = {}, 0
	local nodes = b.spec.nodes
	for id, oldName in pairs(before) do
		if b.spec.allocNodes[id] then
			kept = kept + 1
		else
			local now = nodes[id]
			removed[#removed + 1] = { id = id, name = oldName,
				reason = not now and "removed" or (now.dn ~= oldName and "changed") or "disconnected",
				newName = now and now.dn ~= oldName and now.dn or nil }
		end
	end
	table.sort(removed, function(x, y) return x.id < y.id end)
	return { from = treeVersions[from] and treeVersions[from].display or from, to = treeVersions[latestTreeVersion].display,
		kept = kept, removed = removed }
end

function api.importXml(xmlText, name)
	main:SetMode("BUILD", false, name or "Imported build", xmlText)
	runCallback("OnFrame")
	treeConversion = convertToLatestTree(build())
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
	-- Skills granted by unique items can share a gem's name ("Spark"); the real gem wins.
	local function rank(gameId, gem) return (gameId:find("Unique") and 0 or 2) + ((gem.Tier or 0) > 0 and 1 or 0) end
	for gameId, gem in pairs(data.gems) do
		local name = gem.name
		local ge = gem.grantedEffect
		if name and ge and not ge.hidden and (not seen[name] or rank(gameId, gem) > seen[name].rank) then
			if seen[name] then out[seen[name].index] = false end
			seen[name] = { rank = rank(gameId, gem), index = #out + 1 }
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
	local list = {}
	for _, g in ipairs(out) do if g then list[#list + 1] = g end end
	table.sort(list, function(a, b) return a.name < b.name end)
	return list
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
	local b = build()
	if not b.skillsTab.socketGroupList[index] then error("No skill group " .. tostring(index)) end
	b.mainSocketGroup = index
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
			main = (b.mainSocketGroup == i), gems = gems, includeInFullDPS = group.includeInFullDPS or false }
	end
	return out
end

function api.snapshot()
	local b = build()
	if b.calcsTab and b.calcsTab.input.skill_number ~= b.mainSocketGroup then recalc() end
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
		treeConversion = treeConversion,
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
		damage = api.damageDetail(),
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
			-- Nodes near a shared start that some classes get a different version of (the export's overridePairs)
			local variants
			if node.isSwitchable and node.options then
				variants = {}
				for who, o in pairs(node.options) do
					variants[who] = { name = o.dn or o.name, stats = o.sd or o.stats, icon = o.icon }
				end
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
				classes = node.classesStart, variants = variants,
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
		treeConversion = nil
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
	-- PoB keys bases by game id and groups same-named ones; the first of each name is its default
	for name, list in pairs(data.itemBasesByName) do
		local base = list[1]
		if base and not base.hidden then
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

-- Damage --------------------------------------------------------------------------
-- Everything here is read from PoB's own calculation (mainEnv for the numbers PoB's sidebar shows,
-- calcsEnv for the Calcs tab's detail and breakdowns). We only pick and reshape.
local DAMAGE_TYPES = { "Physical", "Fire", "Cold", "Lightning", "Chaos" }

local DAMAGE_KEYS = {
	"TotalDPS", "CombinedDPS", "FullDPS", "FullDotDPS", "WithDotDPS", "AverageHit", "AverageDamage", "AverageBurstDamage",
	"TotalMin", "TotalMax", "Speed", "Time", "HitChance", "AccuracyHitChance", "Accuracy",
	"CritChance", "PreEffectiveCritChance", "CritMultiplier", "CritEffect", "DoubleDamageChance", "ScaledDamageEffect",
	"TotalDot", "TotalDotDPS", "IgniteDPS", "IgniteChance", "IgniteDuration", "IgniteDamage", "TotalIgniteDPS",
	"BleedDPS", "BleedChance", "BleedDuration", "TotalBleedDPS", "PoisonDPS", "PoisonChance", "PoisonDuration", "TotalPoisonDPS",
	"ImpaleDPS", "ImpaleChance", "CullingDPS", "CullMultiplier", "DecayDPS", "BurningGroundDPS", "CausticGroundDPS", "MirageDPS",
	"ShockChanceOnHit", "ShockChanceOnCrit", "ChillChanceOnHit", "FreezeBuildupAvg", "ElectrocuteBuildupAvg",
	"HeavyStunBuildupAvg", "PinBuildupAvg", "EnemyStunDuration",
	"ManaCost", "ManaPerSecondCost", "LifeCost", "LifePerSecondCost", "ESCost", "RageCost", "SpiritCost",
	"ProjectileCount", "ChainMax", "PierceCount", "ForkCount", "SplitCount", "AreaOfEffectRadiusMetres", "AreaOfEffectRadiusSecondaryMetres",
	"Duration", "DurationSecondary", "Cooldown", "EffectiveCooldown", "Repeats", "DpsMultiplier", "SkillDPSMultiplier",
	"LifeLeechRate", "ManaLeechRate", "LifeLeechPerHit", "ManaLeechPerHit",
}
-- Per hand (attacks) or per skill (spells): the numbers PoB keeps per weapon.
local HAND_KEYS = { "TotalMin", "TotalMax", "AverageHit", "AverageDamage", "Speed", "HitChance", "CritChance", "CritMultiplier", "TotalDPS" }

local function pickNumbers(src, keys)
	local out = {}
	if not src then return out end
	for _, k in ipairs(keys) do
		local v = src[k]
		if type(v) == "number" and v == v and v ~= math.huge and v ~= -math.huge then out[k] = v end
	end
	return out
end

-- PoB breakdowns are either lists of text lines or tables PoB draws itself; we send the line lists.
local function breakdownLines(bd)
	if type(bd) ~= "table" or #bd == 0 then return nil end
	local lines = {}
	for _, l in ipairs(bd) do
		if type(l) ~= "string" then return nil end
		lines[#lines + 1] = l
	end
	return lines
end

local function collectBreakdowns(bd, keys)
	local out = {}
	if not bd then return out end
	for _, k in ipairs(keys) do
		local lines = breakdownLines(bd[k])
		if lines then out[k] = lines end
	end
	return out
end

local BREAKDOWN_KEYS = {}
for _, k in ipairs(DAMAGE_KEYS) do BREAKDOWN_KEYS[#BREAKDOWN_KEYS + 1] = k end
for _, t in ipairs(DAMAGE_TYPES) do BREAKDOWN_KEYS[#BREAKDOWN_KEYS + 1] = t end

local function damageTypes(output)
	local out, total = {}, 0
	for _, t in ipairs(DAMAGE_TYPES) do total = total + (output[t .. "HitAverage"] or 0) end
	for _, t in ipairs(DAMAGE_TYPES) do
		local avg = output[t .. "HitAverage"] or 0
		local min, max = output[t .. "Min"], output[t .. "Max"]
		if avg > 0 or (max or 0) > 0 then
			out[#out + 1] = { type = t, min = min or 0, max = max or 0, average = avg,
				crit = output[t .. "CritAverage"], share = total > 0 and avg / total or 0,
				effMult = output[t .. "EffMult"] }
		end
	end
	return out
end

local function flagsOf(skill)
	local f = skill and (skill.skillFlags or (skill.activeEffect and skill.activeEffect.statSet and skill.activeEffect.statSet.skillFlags)) or {}
	local out = {}
	for _, k in ipairs({ "attack", "spell", "hit", "dot", "melee", "projectile", "area", "minion", "totem", "trap", "mine",
		"channelling", "duration", "warcry", "buff", "brand", "triggered", "chaining", "forking", "piercing", "multiStage" }) do
		if f[k] then out[k] = true end
	end
	return out
end

-- The main skill's pickers, mirroring PoB's sidebar (skill in group, part, stat set, stages, minion).
local function mainSkillChoices(b, calcs)
	local group = b.skillsTab.socketGroupList[b.mainSocketGroup]
	if not group or not group.displaySkillList or #group.displaySkillList == 0 then return nil end
	local idx = group.mainActiveSkill or 1
	local skills = {}
	for i, s in ipairs(group.displaySkillList) do
		skills[i] = calcs.getActiveSkillDisplayName(s)
	end
	local active = group.displaySkillList[idx] or group.displaySkillList[1]
	local ae = active.activeEffect
	local ge = ae.grantedEffect
	local src = ae.srcInstance or {}
	local out = { group = b.mainSocketGroup, groupLabel = group.displayLabel, skills = skills, skill = idx,
		icon = ge.icon, gemId = src.gemId }
	if ge.parts and #ge.parts > 1 then
		out.parts = {}
		for i, p in ipairs(ge.parts) do out.parts[i] = p.name end
		out.part = src.skillPart or 1
		local part = ge.parts[out.part]
		if part and part.stages then
			out.stages = src.skillStageCount or part.stagesMin or 1
			out.stagesMax = part.stagesMax
		end
	end
	if ge.statSets and #ge.statSets > 1 then
		out.statSets = {}
		for i, ss in ipairs(ge.statSets) do out.statSets[i] = ss.label or ("Set " .. i) end
		out.statSet = src.statSet and src.statSet[ge.id] or 1
	end
	local flags = ae.statSet and ae.statSet.skillFlags or {}
	if flags.multiStage and not out.stages then
		out.stages = src.skillStageCount or (active.skillData and active.skillData.stagesMin) or 1
		out.stagesMax = active.skillData and active.skillData.stagesMax
	end
	if flags.mine then out.mines = src.skillMineCount end
	local minionList = active.minionList or ge.minionList
	if minionList and minionList[1] and not ge.minionHasItemSet then
		out.minions = {}
		for _, id in ipairs(minionList) do
			local m = data.minions[id]
			if m then out.minions[#out.minions + 1] = { id = id, name = m.name } end
		end
		out.minion = src.skillMinion or (out.minions[1] and out.minions[1].id)
	end
	return out
end

local function enemyInfo(b, env)
	local input = b.configTab.input or {}
	local res = {}
	if env and env.enemyDB then
		for _, t in ipairs(DAMAGE_TYPES) do
			res[t] = env.enemyDB:Sum("BASE", nil, t == "Physical" and "PhysicalDamageReduction" or (t .. "Resist"))
		end
	end
	return { level = env and env.enemyLevel, boss = input.enemyIsBoss or "None", resist = res }
end

-- Detail for the main skill. Uses PoB's CALCS pass for per-type ranges and breakdowns.
function api.damageDetail()
	local b = build()
	local tab = b.calcsTab
	if not tab or not tab.mainEnv then return nil end
	local calcs = tab.calcs
	local mainEnv, calcsEnv = tab.mainEnv, tab.calcsEnv or tab.mainEnv
	local skill = mainEnv.player.mainSkill
	if not skill then return nil end
	local flags = flagsOf(skill)
	-- Minion skills: the damage is the minion's.
	local actor, detailActor = mainEnv.player, calcsEnv.player
	if mainEnv.minion and (skill.minion or flags.minion) then
		actor, detailActor = mainEnv.minion, calcsEnv.minion or mainEnv.minion
		flags.minionDamage = true
	end
	local output, detail = actor.output or {}, detailActor.output or {}
	local hands = {}
	for _, h in ipairs({ { "MainHand", "Main hand" }, { "OffHand", "Off hand" } }) do
		local ho = detail[h[1]]
		if type(ho) == "table" and (ho.TotalDPS or 0) > 0 then
			local bd = detailActor.breakdown and detailActor.breakdown[h[1]]
			hands[#hands + 1] = { key = h[1], label = h[2], stats = pickNumbers(ho, HAND_KEYS), types = damageTypes(ho),
				breakdowns = collectBreakdowns(bd, BREAKDOWN_KEYS) }
		end
	end
	local name = calcs.getActiveSkillDisplayName(skill)
	if flags.minionDamage and mainEnv.minion.mainSkill then
		name = name .. ": " .. calcs.getActiveSkillDisplayName(mainEnv.minion.mainSkill)
	end
	return {
		name = name,
		minion = flags.minionDamage and mainEnv.minion.minionData and mainEnv.minion.minionData.name or nil,
		partName = skill.skillPartName,
		flags = flags,
		choices = mainSkillChoices(b, calcs),
		stats = pickNumbers(output, DAMAGE_KEYS),
		-- player-level totals even for minion skills (Full DPS lives on the player)
		full = pickNumbers(mainEnv.player.output, { "FullDPS", "FullDotDPS" }),
		types = damageTypes(detail),
		hands = hands,
		breakdowns = collectBreakdowns(detailActor.breakdown, BREAKDOWN_KEYS),
		enemy = enemyInfo(b, mainEnv),
	}
end

local function mainGroupSource(b)
	local group = b.skillsTab.socketGroupList[b.mainSocketGroup]
	if not group then error("Add a skill first") end
	return group
end

-- Mirrors PoB's sidebar pickers. key: skill | part | statSet | stages | mines | minion
function api.setMainSkillOption(key, value)
	local b = build()
	local group = mainGroupSource(b)
	local function inRange(n, list)
		n = tonumber(n)
		if not n or n < 1 or n > #(list or {}) or n % 1 ~= 0 then error("No option " .. tostring(value) .. " for " .. key) end
		return n
	end
	if key == "skill" then
		value = inRange(value, group.displaySkillList)
		group.mainActiveSkill = tonumber(value)
		group.mainActiveSkillCalcs = tonumber(value)
	else
		local active = group.displaySkillList and group.displaySkillList[group.mainActiveSkill or 1]
		if not active then error("That group has no active skill") end
		local ae = active.activeEffect
		local src = ae.srcInstance
		if key == "part" then
			value = inRange(value, ae.grantedEffect.parts)
			src.skillPart = tonumber(value); src.skillPartCalcs = tonumber(value)
		elseif key == "statSet" then
			value = inRange(value, ae.grantedEffect.statSets)
			local id = ae.grantedEffect.id
			src.statSet = src.statSet or {}; src.statSet[id] = tonumber(value)
			src.statSetCalcs = src.statSetCalcs or {}; src.statSetCalcs[id] = tonumber(value)
		elseif key == "stages" then
			value = math.max(1, math.floor(tonumber(value) or 1))
			src.skillStageCount = tonumber(value); src.skillStageCountCalcs = tonumber(value)
		elseif key == "mines" then
			src.skillMineCount = tonumber(value); src.skillMineCountCalcs = tonumber(value)
		elseif key == "minion" then
			src.skillMinion = value; src.skillMinionCalcs = value
		else
			error("Unknown skill option " .. tostring(key))
		end
	end
	b.modFlag = true
	recalc()
	return api.snapshot()
end

function api.setIncludeInFullDPS(index, include)
	local b = build()
	local group = b.skillsTab.socketGroupList[index]
	if not group then error("No skill group " .. tostring(index)) end
	group.includeInFullDPS = include and true or false
	b.modFlag = true
	recalc()
	return api.snapshot()
end

-- DPS of every skill group on its own, as PoB's Full DPS would count it. Slower than a snapshot
-- (one PoB pass per group), so the UI asks for it only on the damage screen.
function api.skillDps()
	local b = build()
	local calcs = b.calcsTab.calcs
	local groups = b.skillsTab.socketGroupList
	local saved = {}
	for i, g in ipairs(groups) do saved[i] = g.includeInFullDPS; g.includeInFullDPS = false end
	local out = {}
	local ok, err = pcall(function()
		for i, g in ipairs(groups) do
			if g.enabled ~= false and g.displaySkillList and #g.displaySkillList > 0 then
				g.includeInFullDPS = true
				local r = calcs.calcFullDPS(b, "CALCULATOR", {}, {})
				g.includeInFullDPS = false
				local parts = {}
				for _, s in ipairs(r.skills) do
					parts[#parts + 1] = { name = s.name, dps = s.dps, count = s.count, part = s.skillPart }
				end
				local first = g.displaySkillList[g.mainActiveSkill or 1] or g.displaySkillList[1]
				out[#out + 1] = { index = i, label = g.displayLabel, icon = first.activeEffect.grantedEffect.icon,
					total = r.combinedDPS, dot = r.TotalDotDPS, parts = parts }
			end
		end
	end)
	for i, g in ipairs(groups) do g.includeInFullDPS = saved[i] end
	if not ok then error(err) end
	return out
end

-- Configuration ------------------------------------------------------------------------
-- PoB's Configuration tab: we list the options PoB itself would show for this build
-- (its own relevance rules), plus any the user changed.
local function plainTooltip(tt)
	if type(tt) == "string" then return tt end
	return nil
end

function api.configOptions()
	local b = build()
	local tab = b.configTab
	local varList = require("Modules.ConfigOptions")
	local set = tab.configSets[tab.activeConfigSetId]
	local input, placeholder = set.input, set.placeholder
	local sections, cur = {}, nil
	for _, v in ipairs(varList) do
		if v.section then
			cur = { title = v.section, options = {} }
			sections[#sections + 1] = cur
		elseif v.var and cur and v.type ~= "text" then
			local control = tab.varControls[v.var]
			local shown = true
			if control and control.shown ~= nil then
				if type(control.shown) == "function" then
					local okShown, res = pcall(control.shown, control)
					shown = okShown and res and true or false
				else
					shown = control.shown and true or false
				end
			end
			local value = input[v.var]
			local default = tab.defaultState[v.var]
			if shown then
				local list
				if v.type == "list" and v.list then
					list = {}
					for _, item in ipairs(v.list) do list[#list + 1] = { value = item.val, label = item.label } end
				end
				cur.options[#cur.options + 1] = {
					var = v.var, type = v.type, label = v.label, tooltip = plainTooltip(v.tooltip),
					value = value, default = default,
					placeholder = placeholder[v.var] or (control and type(control.placeholder) ~= "table" and control.placeholder ~= "" and control.placeholder) or nil,
					list = list, changed = value ~= nil and value ~= default,
				}
			end
		end
	end
	local out = {}
	for _, s in ipairs(sections) do
		if #s.options > 0 then out[#out + 1] = s end
	end
	return out
end

-- value: boolean for checks, number for counts, list value for lists, nil to reset to default.
function api.setConfig(var, value)
	local b = build()
	local tab = b.configTab
	local control = tab.varControls[var]
	local varData
	for _, v in ipairs(require("Modules.ConfigOptions")) do
		if v.var == var then varData = v break end
	end
	if not control or not varData then error("Unknown setting " .. tostring(var)) end
	local set = tab.configSets[tab.activeConfigSetId]
	if value == dkjson.null then value = nil end
	if value == nil then
		-- back to PoB's own default for this option
		if varData.type == "list" then
			value = varData.list[varData.defaultIndex or 1].val
		else
			value = varData.defaultState
		end
	elseif varData.type == "check" then
		value = value and true or false
	elseif varData.type ~= "list" and varData.type ~= "text" then
		value = tonumber(value)
	end
	set.input[var] = value
	-- keep PoB's own control in step, so its UI state matches what we saved
	if varData.type == "check" then control.state = value and true or false
	elseif varData.type == "list" then control:SelByValue(value, "val")
	elseif control.SetText then control:SetText(value ~= nil and tostring(value) or "") end
	tab:AddUndoState()
	tab:BuildModList()
	b.modFlag = true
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
