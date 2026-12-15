import { LuaFactory } from "wasmoon";
import { Simulation } from "./simulate";
import { emptyRun } from "./types";

/*
 * The Web Worker that runs custom experiments, off the page: real Lua
 * (wasmoon, Lua 5.4 in WebAssembly) and the physics. A fresh Lua for each
 * run, so nothing carries over. The page stops the worker if a run takes
 * too long (an endless loop in the code), see ./client.ts.
 */

const factory = new LuaFactory("/lua/glue.wasm");

self.onmessage = async (e: MessageEvent<{ id: number; source: string }>) => {
  const { id, source } = e.data;
  let lua: Awaited<ReturnType<LuaFactory["createEngine"]>> | null = null;
  try {
    lua = await factory.createEngine({
      injectObjects: false,
      enableProxy: false,
    });
    const run = await Simulation.run(lua, source);
    self.postMessage({ id, run });
  } catch (err) {
    self.postMessage({
      id,
      run: emptyRun({
        message: err instanceof Error ? err.message : String(err),
        line: null,
        t: null,
      }),
    });
  } finally {
    try {
      lua?.global.close();
    } catch {
      /* already gone */
    }
  }
};
