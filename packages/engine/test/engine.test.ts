import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { Engine } from "../ts/engine";

const dist = (f: string) => fileURLToPath(new URL(`../dist/${f}`, import.meta.url));

let engine: Engine;

beforeAll(async () => {
  const moduleFactory = (await import(dist("voe-engine.mjs"))).default;
  engine = await Engine.create({ moduleFactory, data: readFileSync(dist("pob.data")) });
}, 120_000);

describe("engine (PoB PoE2 in WebAssembly)", () => {
  it("starts a new build with PoB's default character", () => {
    const snap = engine.newBuild();
    expect(snap.className).toBe("Ranger");
    expect(snap.treeVersion).toMatch(/^0_\d+$/);
    expect(snap.stats.Life).toBeGreaterThan(0);
  });

  it("levels up, equips an item, adds a skill and calculates damage", () => {
    engine.newBuild();
    expect(engine.setLevel(70).stats.Life).toBeGreaterThan(500);
    const withItem = engine.addItem("New Item\nRazor Quarterstaff\n+50% to Critical Damage Bonus");
    expect(withItem.items.map((i) => i.base)).toContain("Razor Quarterstaff");
    const snap = engine.addSkillGroup("Fireball 20/0  1", true);
    expect(snap.skills.find((s) => s.main)?.label).toBe("Fireball");
    expect(snap.stats.TotalDPS).toBeGreaterThan(0);
  });

  it("round-trips a build code without changing the numbers", () => {
    engine.newBuild();
    engine.setLevel(50);
    const before = engine.addSkillGroup("Fireball 20/0  1", true);
    const code = engine.exportCode();
    expect(code).toMatch(/^[A-Za-z0-9_-]+=*$/);
    const after = engine.importCode(code);
    expect(after.level).toBe(50);
    expect(after.stats.TotalDPS).toBeCloseTo(before.stats.TotalDPS!, 6);
    expect(after.stats.Life).toBe(before.stats.Life);
  });

  it("reports bad input as an error instead of crashing", () => {
    expect(() => engine.importCode("not a build code")).toThrow();
    expect(() => engine.call("noSuchCommand")).toThrow(/Unknown command/);
    expect(engine.snapshot().className).toBeTruthy();
  });
});
