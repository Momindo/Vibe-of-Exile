/* Native-build stand-in: vendor/lua/luaconf.h includes <emscripten.h> unconditionally. */
#define EMSCRIPTEN_KEEPALIVE
#define EM_JS(ret, name, params, ...) ret name params;
