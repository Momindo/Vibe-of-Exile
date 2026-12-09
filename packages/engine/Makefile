# Vibe of Exile engine: Lua 5.2 (atty303/lua + our syntax patches) + lua-utf8 + zlib host for PoB PoE2.
#   make native   -> build/native/voe-host  (CLI for tests and data export)
#   make wasm     -> dist/voe-engine.mjs + .wasm, dist/pob.data (gzipped PoB files for the engine's in-memory FS)
ROOT := $(abspath ../..)
POB := $(ROOT)/vendor/PathOfBuilding-PoE2
UTF8 := $(ROOT)/vendor/luautf8
ZLIB := $(ROOT)/vendor/zlib
ZLIB_SRCS := $(addprefix $(ZLIB)/,adler32.c compress.c crc32.c deflate.c inffast.c inflate.c inftrees.c trees.c uncompr.c zutil.c)
LUA := build/lua
PATCHES := $(wildcard patches/lua-*.patch)
LUA_SRCS = $(filter-out $(LUA)/lua.c $(LUA)/luac.c $(LUA)/ltests.c,$(wildcard $(LUA)/*.c))
DEFS := -DLUA_COMPAT_ALL -I$(LUA) -I$(UTF8)

.PHONY: native wasm data clean
native: build/native/voe-host
wasm: dist/voe-engine.mjs data
data: dist/pob.data

# Copy vendor/lua and apply our parser patches (LuaJIT 2.1 syntax PoB uses).
$(LUA)/.patched: $(PATCHES)
	rm -rf $(LUA) && mkdir -p build && cp -r $(ROOT)/vendor/lua $(LUA) && rm -rf $(LUA)/.git
	for p in $(PATCHES); do patch -s -d $(LUA) -p1 < $$p; done
	touch $@

build/native/voe-host: src/host.c $(LUA)/.patched
	mkdir -p build/native
	$(CC) -O2 -Isrc/stub -DLUA_USE_POSIX $(DEFS) -o $@ src/host.c $(LUA_SRCS) $(UTF8)/lutf8lib.c -lz -lm

dist/voe-engine.mjs: src/host.c $(LUA)/.patched
	mkdir -p dist
	emcc -O3 $(DEFS) -I$(ZLIB) -o $@ src/host.c $(LUA_SRCS) $(UTF8)/lutf8lib.c $(ZLIB_SRCS) \
		-sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node \
		-sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=256MB -sSTACK_SIZE=4MB \
		-sFORCE_FILESYSTEM=1 -lnodefs.js \
		-sEXPORTED_FUNCTIONS=_voe_run,_voe_dispatch \
		-sEXPORTED_RUNTIME_METHODS=ccall,cwrap,FS,NODEFS,UTF8ToString

# PoB's Lua sources and data (no art, no exporter), unpacked by the JS loader at /pob.
dist/pob.data: scripts/pack-pob.mjs $(wildcard lua/*.lua)
	node scripts/pack-pob.mjs $(POB) $@

clean:
	rm -rf build dist
