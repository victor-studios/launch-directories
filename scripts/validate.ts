#!/usr/bin/env node
/** Checks data/directories.csv, data/dead.csv and data/sources.json against the rules in scripts/data.ts. */
import { readDead, readDirectories, readSources, validate } from "./data.ts";

const rows = readDirectories();
const dead = readDead();
const problems = validate(rows, dead, readSources());
for (const p of problems) console.error(p);
if (problems.length > 0) {
  console.error(`\n${problems.length} problem${problems.length === 1 ? "" : "s"} found.`);
  process.exit(1);
}
console.log(`${rows.length} places and ${dead.length} dead entries are valid.`);
