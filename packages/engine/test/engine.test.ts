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

  it("picks a class and ascendancy", () => {
    engine.newBuild();
    const warrior = engine.listClasses().find((c) => c.name === "Warrior")!;
    expect(warrior.ascendancies.length).toBeGreaterThan(0);
    expect(engine.selectClass(warrior.id).className).toBe("Warrior");
    const asc = warrior.ascendancies[0];
    expect(engine.selectAscendancy(asc.id).ascendancyName).toBe(asc.name);
  });

  it("exports an item database and equips from it, with requirement warnings", () => {
    const db = engine.itemDatabase();
    expect(db.uniques.length).toBeGreaterThan(400);
    expect(db.bases.length).toBeGreaterThan(1000);
    engine.newBuild();
    const marohi = db.uniques.find((u) => u.name === "Marohi Erqi")!;
    expect(marohi.weapon?.PhysicalMax).toBeGreaterThan(500);
    const snap = engine.equipItem(marohi.raw);
    expect(snap.items[0].name).toBe("Marohi Erqi");
    const kinds = snap.warnings.map((w) => w.attribute ?? w.kind);
    expect(kinds).toContain("Str");
    expect(kinds).toContain("level");
    const helm = db.bases.find((b) => b.type === "Helmet")!;
    expect(engine.equipItem(helm.raw, "Helmet").items.map((i) => i.slot)).toContain("Helmet");
    expect(engine.unequip("Helmet").items.map((i) => i.slot)).not.toContain("Helmet");
  });

  it("exports the tree layout and allocates and removes passives with pathing", () => {
    engine.newBuild();
    const sorc = engine.listClasses().find((c) => c.name === "Sorceress")!;
    let snap = engine.selectClass(sorc.id);
    const layout = engine.treeLayout();
    expect(layout.nodes.length).toBeGreaterThan(4000);
    const start = layout.classes.find((c) => c.id === sorc.id)!.startNodeId;
    // a node two steps from the start: allocating it takes both
    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const neighbours = (id: number) =>
      layout.nodes.filter((n) => n.links.some(([o]) => o === id) || byId.get(id)!.links.some(([o]) => o === n.id)).map((n) => n.id);
    const first = neighbours(start).find((id) => !byId.get(id)!.asc)!;
    const second = neighbours(first).find((id) => id !== start && !byId.get(id)!.asc && !neighbours(start).includes(id))!;
    expect(engine.nodePath(second).length).toBe(2);
    snap = engine.allocNode(second, 3);
    expect(snap.allocatedNodes).toEqual(expect.arrayContaining([first, second]));
    expect(snap.points.used).toBe(2);
    snap = engine.deallocNode(first);
    expect(snap.allocatedNodes).not.toContain(second);
  });

  it("describes gems with PoB's tooltip and edits supports in a skill", () => {
    engine.newBuild();
    const gems = engine.listGems();
    const spark = gems.find((g) => g.name === "Spark")!;
    expect(spark.tier).toBeGreaterThan(0);
    const tip = engine.gemTooltip(spark.id, 10);
    expect(tip.lines.some((l) => /Lightning Damage/.test(l.text ?? ""))).toBe(true);
    let snap = engine.addSkill([{ name: "Spark", level: 10 }], true);
    const group = snap.skills.at(-1)!.index;
    const support = gems.find((g) => g.support && g.name === "Admixture")!;
    snap = engine.addGemToGroup(group, support.id, 1);
    expect(snap.skills.at(-1)!.gems.map((g) => g.name)).toEqual(["Spark", "Admixture"]);
    snap = engine.removeGem(group, 2);
    expect(snap.skills.at(-1)!.gems).toHaveLength(1);
    snap = engine.removeSkillGroup(group);
    expect(snap.skills.some((g) => g.label === "Spark")).toBe(false);
  });

  it("keeps skill gems at or above their tier and warns about the level they need", () => {
    engine.newBuild();
    const comet = engine.listGems().find((g) => g.name === "Comet")!;
    expect(comet.minLevel).toBe(comet.tier);
    let snap = engine.addSkill([{ name: "Comet", level: 1 }], true);
    const gem = snap.skills.at(-1)!.gems[0];
    expect(gem.level).toBe(comet.tier);
    snap = engine.setGemLevel(snap.skills.at(-1)!.index, 1, 1);
    expect(snap.skills.at(-1)!.gems[0].level).toBe(comet.tier);
    expect(snap.warnings.some((w) => w.kind === "level" && /Comet/.test(w.source ?? ""))).toBe(true);
  });

  it("crafts a rare with affixes, typed stats and runes, then equips it", () => {
    engine.newBuild();
    const ed = engine.itemEditor("Rarity: NORMAL\nPathfinder Coat");
    expect(ed.canCraft).toBe(true);
    expect(ed.socketLimit).toBeGreaterThan(0);
    const life = ed.pools.prefix.find((p) => p.label === "+# to maximum Life") ?? ed.pools.prefix[0];
    const rune = ed.runeOptions.find((r) => r.type === "Rune")!;
    const item = engine.craftItem({
      base: ed.base, rarity: "RARE", name: "Doom Shell", implicits: ed.implicits,
      prefixes: [{ modId: life.tiers[0].id, range: 1 }], custom: ["+50 to maximum Life"],
      sockets: 2, runes: [rune.name, rune.name],
    });
    expect(item.name).toBe("Doom Shell");
    expect(item.explicits).toContain("+50 to maximum Life");
    expect(item.runes).toEqual([rune.name, rune.name]);
    expect(item.runeLines!.length).toBeGreaterThan(0);
    const back = engine.itemEditor(item.raw);
    expect(back.prefixes[0]).toMatchObject({ modId: life.tiers[0].id });
    expect(back.custom).toEqual(["+50 to maximum Life"]);
    const snap = engine.equipItem(item.raw, "Body Armour");
    expect(snap.items.find((i) => i.slot === "Body Armour")?.name).toBe("Doom Shell");
  });

  it("reads item text pasted from the game into editable lines", () => {
    engine.newBuild();
    const ed = engine.itemEditor(["Item Class: Belts", "Rarity: Rare", "Golem Cord", "Heavy Belt", "--------", "Item Level: 68", "--------",
      "+120 to Stun Threshold (implicit)", "--------", "+73 to maximum Life", "+31% to Fire Resistance"].join("\n"));
    expect(ed.name).toBe("Golem Cord");
    expect(ed.custom).toEqual(["+73 to maximum Life", "+31% to Fire Resistance"]);
  });
});
