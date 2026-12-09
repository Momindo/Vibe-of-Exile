/*
 * Vibe of Exile engine host.
 * Embeds Lua 5.2 (atty303/lua fork with LuaJIT compound-assignment support),
 * lua-utf8 and zlib so Path of Building PoE2 can run headless.
 * Built natively (for tests and data export) and with Emscripten (for the browser).
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <zlib.h>
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"

int luaopen_utf8(lua_State *L);

static int l_inflate(lua_State *L) {
  size_t inLen;
  const char *in = luaL_checklstring(L, 1, &inLen);
  z_stream s; memset(&s, 0, sizeof s);
  if (inflateInit2(&s, 15 + 32) != Z_OK) { lua_pushnil(L); lua_pushstring(L, "inflateInit failed"); return 2; }
  luaL_Buffer b; luaL_buffinit(L, &b);
  s.next_in = (Bytef *)in; s.avail_in = (uInt)inLen;
  int rc;
  do {
    char *out = luaL_prepbuffsize(&b, 65536);
    s.next_out = (Bytef *)out; s.avail_out = 65536;
    rc = inflate(&s, Z_NO_FLUSH);
    if (rc != Z_OK && rc != Z_STREAM_END) { inflateEnd(&s); lua_pushnil(L); lua_pushstring(L, s.msg ? s.msg : "inflate failed"); return 2; }
    luaL_addsize(&b, 65536 - s.avail_out);
  } while (rc != Z_STREAM_END && s.avail_in > 0);
  inflateEnd(&s);
  luaL_pushresult(&b);
  return 1;
}

static int l_deflate(lua_State *L) {
  size_t inLen;
  const char *in = luaL_checklstring(L, 1, &inLen);
  int gzip = lua_toboolean(L, 2);
  z_stream s; memset(&s, 0, sizeof s);
  if (deflateInit2(&s, Z_BEST_COMPRESSION, Z_DEFLATED, gzip ? 31 : 15, 8, Z_DEFAULT_STRATEGY) != Z_OK) { lua_pushnil(L); lua_pushstring(L, "deflateInit failed"); return 2; }
  uLong bound = deflateBound(&s, (uLong)inLen);
  char *out = malloc(bound);
  s.next_in = (Bytef *)in; s.avail_in = (uInt)inLen;
  s.next_out = (Bytef *)out; s.avail_out = (uInt)bound;
  deflate(&s, Z_FINISH);
  lua_pushlstring(L, out, s.total_out);
  deflateEnd(&s); free(out);
  return 1;
}

static int traceback(lua_State *L) {
  luaL_traceback(L, L, lua_tostring(L, 1), 1);
  return 1;
}

lua_State *voe_new_state(void) {
  lua_State *L = luaL_newstate();
  luaL_openlibs(L);
  lua_getglobal(L, "package");
  lua_getfield(L, -1, "preload");
  lua_pushcfunction(L, luaopen_utf8);
  lua_setfield(L, -2, "lua-utf8");
  lua_pop(L, 2);
  lua_register(L, "VoeInflate", l_inflate);
  lua_register(L, "VoeDeflate", l_deflate);
  return L;
}

/* Run a chunk of Lua source; returns NULL on success or an error string (owned by the state until next call). */
static lua_State *G = NULL;
const char *voe_run(const char *chunk) {
  if (!G) G = voe_new_state();
  lua_settop(G, 0);
  lua_pushcfunction(G, traceback);
  if (luaL_loadstring(G, chunk) || lua_pcall(G, 0, 1, 1)) return lua_tostring(G, -1);
  return lua_isstring(G, -1) ? lua_tostring(G, -1) : "";
}

/* Call VOE.dispatch(json) (see lua/VoeApi.lua) and return its JSON reply. */
const char *voe_dispatch(const char *json) {
  if (!G) return "{\"ok\":false,\"error\":\"engine not booted\"}";
  lua_settop(G, 0);
  lua_pushcfunction(G, traceback);
  lua_getglobal(G, "VOE");
  if (!lua_istable(G, -1)) return "{\"ok\":false,\"error\":\"engine not booted\"}";
  lua_getfield(G, -1, "dispatch");
  lua_remove(G, -2);
  lua_pushstring(G, json);
  if (lua_pcall(G, 1, 1, 1)) {
    /* dispatch catches command errors itself, so this is a bug in the bridge */
    fprintf(stderr, "voe_dispatch: %s\n", lua_tostring(G, -1));
    return "{\"ok\":false,\"error\":\"internal engine error, see console\"}";
  }
  return lua_tostring(G, -1);
}

#ifndef __EMSCRIPTEN__
int main(int argc, char **argv) {
  if (argc < 2) { fprintf(stderr, "usage: voe-host script.lua [args]\n"); return 1; }
  lua_State *L = voe_new_state();
  G = L;
  lua_newtable(L);
  for (int i = 0; i < argc; i++) { lua_pushstring(L, argv[i]); lua_rawseti(L, -2, i - 1); }
  lua_setglobal(L, "arg");
  lua_pushcfunction(L, traceback);
  if (luaL_loadfile(L, argv[1]) || lua_pcall(L, 0, 0, -2)) {
    fprintf(stderr, "%s\n", lua_tostring(L, -1));
    return 1;
  }
  return 0;
}
#endif
