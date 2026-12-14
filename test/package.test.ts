import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readDead, readDirectories, readSources } from "../scripts/data.ts";
import { ATTRIBUTION, CATEGORIES, dead, directories, filterDirectories, sources } from "../src/index.ts";

test("package: exports the same rows as the CSV files", () => {
  assert.deepEqual(directories, readDirectories());
  assert.deepEqual(dead, readDead());
  assert.deepEqual(sources, readSources());
  assert.ok(directories.length > 2000);
});

test("package: filterDirectories matches every given field, one value or several", () => {
  const free = filterDirectories({ cost: "free", category: "ai_tools" });
  assert.ok(free.length > 0);
  assert.ok(free.every((r) => r.cost === "free" && r.category === "ai_tools"));
  const two = filterDirectories({ category: ["ai_tools", "saas"] });
  assert.equal(two.length, directories.filter((r) => r.category === "ai_tools" || r.category === "saas").length);
  assert.equal(filterDirectories({}).length, directories.length);
  const fromListaify = filterDirectories({ source: "listaify" });
  assert.ok(fromListaify.length > 0 && fromListaify.every((r) => r.sources.includes("listaify")));
  assert.deepEqual(filterDirectories({ cost: "paid" }, []), []);
});

test("package: every category constant is used by the data, and the credit names Listaify", () => {
  for (const c of CATEGORIES) assert.ok(directories.some((r) => r.category === c), c);
  assert.match(ATTRIBUTION, /CC BY 4\.0/);
  assert.match(ATTRIBUTION, /Listaify, https:\/\/listaify\.com/);
});

test("package: says nothing at install time and ships no scripts that run on install", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { scripts: Record<string, string>; dependencies?: object };
  for (const hook of ["preinstall", "install", "postinstall", "prepare"]) assert.equal(pkg.scripts[hook], undefined, hook);
  assert.equal(pkg.dependencies, undefined);
});
