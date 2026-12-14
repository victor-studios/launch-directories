// Loads the built package the way a user would, on the oldest Node it supports. Run after `npm run build`.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pkg = await import("../dist/index.js");
const json = JSON.parse(readFileSync(new URL("../dist/directories.json", import.meta.url), "utf8"));

assert.ok(Array.isArray(pkg.directories) && pkg.directories.length > 2000, "directories");
assert.equal(pkg.directories.length, json.length, "index.js and directories.json agree");
assert.ok(pkg.dead.length > 0 && pkg.sources.length > 0, "dead and sources");
assert.ok(pkg.filterDirectories({ cost: "free" }).every((r) => r.cost === "free"), "filterDirectories");
assert.match(pkg.ATTRIBUTION, /CC BY 4\.0/);
console.log(`built package ok on Node ${process.versions.node}: ${pkg.directories.length} places`);
