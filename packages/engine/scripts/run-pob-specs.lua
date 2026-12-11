-- Runs Path of Building's own busted test suite (spec/System) on our Lua 5.2 runtime.
-- A minimal busted/luassert stand-in, so no LuaRocks install is needed.
-- Usage (from PoB's src/ folder): voe-host run-pob-specs.lua [pattern]
local filter = arg[1]
dofile(VOE_BOOT or "../../../packages/engine/lua/boot.lua")

-- Helpers PoB's HeadlessWrapper.lua gives its tests --------------------------------
build = __mainObject__.main.modes["BUILD"]
function newBuild()
	if GlobalCache and GlobalCache.cachedData and wipeGlobalCache then wipeGlobalCache() end
	__mainObject__.main:SetMode("BUILD", false, "Help, I'm stuck in Path of Building!")
	runCallback("OnFrame")
end
function loadBuildFromXML(xmlText, name)
	__mainObject__.main:SetMode("BUILD", false, name or "", xmlText)
	runCallback("OnFrame")
end

-- Deep comparison, as luassert's `same` -------------------------------------------
local function deepEqual(a, b, seen)
	if a == b then return true end
	if type(a) ~= "table" or type(b) ~= "table" then return false end
	seen = seen or {}
	if seen[a] == b then return true end
	seen[a] = b
	for k, v in pairs(a) do if not deepEqual(v, b[k], seen) then return false end end
	for k in pairs(b) do if a[k] == nil then return false end end
	return true
end

local function dump(v, depth)
	depth = depth or 0
	if type(v) ~= "table" or depth > 2 then return type(v) == "string" and string.format("%q", v) or tostring(v) end
	local parts = {}
	for k, x in pairs(v) do parts[#parts + 1] = tostring(k) .. "=" .. dump(x, depth + 1) end
	return "{" .. table.concat(parts, ", ") .. "}"
end
local function fmt(v) return type(v) == "string" and string.format("%q", v) or tostring(v) end

local verbs = {
	equals = function(e, a) return e == a, "expected " .. fmt(e) .. ", got " .. fmt(a) end,
	same = function(e, a) return deepEqual(e, a), "expected same as " .. dump(e) .. ", got " .. dump(a) end,
	["true"] = function(a) return a == true, "expected true, got " .. fmt(a) end,
	["false"] = function(a) return a == false, "expected false, got " .. fmt(a) end,
	["nil"] = function(a) return a == nil, "expected nil, got " .. fmt(a) end,
	truthy = function(a) return not not a, "expected truthy, got " .. fmt(a) end,
	falsy = function(a) return not a, "expected falsy, got " .. fmt(a) end,
	near = function(e, a, tol) return type(a) == "number" and math.abs(e - a) <= tol, "expected " .. fmt(e) .. " +/- " .. fmt(tol) .. ", got " .. fmt(a) end,
	matches = function(p, s) return type(s) == "string" and s:match(p) ~= nil, "expected " .. fmt(s) .. " to match " .. fmt(p) end,
	error = function(f) return not pcall(f), "expected an error" end,
	table = function(a) return type(a) == "table", "expected a table" end,
	string = function(a) return type(a) == "string", "expected a string" end,
	["function"] = function(a) return type(a) == "function", "expected a function" end,
	fail = function(msg) return false, msg or "failed" end,
}
verbs.equal = verbs.equals; verbs.errors = verbs.error
local modifiers = { are = true, is = true, has = true, ["are"] = true }

local function makeAssert(negated)
	return setmetatable({}, {
		__index = function(_, key)
			local neg = negated
			local verb
			for token in key:gmatch("[^_]+") do
				local t = token:lower()
				if t == "not" or t == "no" then neg = not neg
				elseif modifiers[t] then -- skip
				else verb = (verb and (verb .. "_") or "") .. t end
			end
			if not verb then return makeAssert(neg) end
			local fn = verbs[verb]
			if not fn then error("shim: unsupported assertion '" .. key .. "'", 2) end
			return function(...)
				local ok, msg = fn(...)
				if neg then ok = not ok; msg = "negated: " .. tostring(msg) end
				if not ok then error({ assertion = msg }, 2) end
			end
		end,
		__call = function(_, v, msg, ...) if not v then error({ assertion = msg or "assertion failed" }, 2) end return v, msg, ... end,
	})
end
assert = makeAssert(false)

function stub(obj, name)
	local calls = {}
	local original = obj[name]
	local s = setmetatable({ calls = calls }, { __call = function(_, ...) calls[#calls + 1] = { ... } end })
	function s:revert() obj[name] = original end
	obj[name] = function(...) return s(...) end
	return s
end

-- spy.on(obj, name): wraps a method and counts calls; assert.spy(s).was_called(n) / was_not_called()
spy = {}
function spy.on(obj, name)
	local original = obj[name]
	local s = { calls = {} }
	function s:revert() obj[name] = original end
	obj[name] = function(...)
		s.calls[#s.calls + 1] = { ... }
		return original(...)
	end
	return s
end
verbs.spy = function() return true end
local rawAssert = assert
local assertIndex = getmetatable(rawAssert).__index
getmetatable(rawAssert).__index = function(t, key)
	if key == "spy" then
		return function(s)
			local function check(ok, msg) if not ok then error({ assertion = msg }, 3) end end
			local was = {
				called = function(n)
					if n then check(#s.calls == n, "expected " .. n .. " calls, got " .. #s.calls)
					else check(#s.calls > 0, "expected a call") end
				end,
			}
			local r = { was = was, was_called = was.called,
				was_not_called = function() check(#s.calls == 0, "expected no calls, got " .. #s.calls) end }
			was.not_called = r.was_not_called
			return r
		end
	end
	return assertIndex(t, key)
end

-- describe / it ----------------------------------------------------------------------
local finalizers
local stack = { { name = "", before = {}, after = {}, setup = {}, teardown = {} } }
local results = { pass = 0, fail = 0, failures = {} }
local function top() return stack[#stack] end
function before_each(f) table.insert(top().before, f) end
function after_each(f) table.insert(top().after, f) end
function setup(f) f() end
lazy_setup = setup
function teardown(f) table.insert(top().teardown, f) end
function pending() end
function finally(f) finalizers[#finalizers + 1] = f end
function describe(name, body)
	table.insert(stack, { name = name, before = {}, after = {}, teardown = {} })
	local ok, err = pcall(body)
	local ctx = table.remove(stack)
	for _, f in ipairs(ctx.teardown) do pcall(f) end
	if not ok then
		results.fail = results.fail + 1
		table.insert(results.failures, name .. " (describe): " .. tostring(err))
	end
end
function it(name, body)
	if not body then results.pending = (results.pending or 0) + 1 return end  -- busted: no body = pending
	local full = {}
	for i = 2, #stack do full[#full + 1] = stack[i].name end
	full[#full + 1] = name
	local label = table.concat(full, " > ")
	finalizers = {}
	local ok, err = pcall(function()
		for i = 1, #stack do for _, f in ipairs(stack[i].before) do f() end end
		body()
	end)
	for _, f in ipairs(finalizers) do pcall(f) end
	for i = #stack, 1, -1 do for _, f in ipairs(stack[i].after) do pcall(f) end end
	if ok then results.pass = results.pass + 1
	else
		if VOE_SPEC_DEBUG then print(label, type(err) == "table" and err.assertion or err) end
		results.fail = results.fail + 1
		local msg = type(err) == "table" and err.assertion or tostring(err)
		table.insert(results.failures, label .. ": " .. tostring(msg))
	end
end

-- Run every spec file ----------------------------------------------------------------
local specDir = "../spec/System/"
local list = io.popen('ls "' .. specDir .. '"')
for file in list:lines() do
	if file:match("_spec%.lua$") and (not filter or file:match(filter)) then
		local before = results.pass + results.fail
		local chunk, err = loadfile(specDir .. file)
		if not chunk then
			results.fail = results.fail + 1
			table.insert(results.failures, file .. " (load): " .. err)
		else
			local ok, e = pcall(chunk)
			if not ok then results.fail = results.fail + 1; table.insert(results.failures, file .. ": " .. tostring(e)) end
		end
		io.write(string.format("%-45s %d tests\n", file, results.pass + results.fail - before))
	end
end
list:close()
print(string.format("\n%d passed, %d failed, %d pending", results.pass, results.fail, results.pending or 0))
for _, f in ipairs(results.failures) do print("FAIL " .. f:sub(1, 400)) end
os.exit(results.fail == 0 and 0 or 1)
