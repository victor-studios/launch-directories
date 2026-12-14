import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ROOT, readDead, readDirectories, readSources } from "../scripts/data.ts";
import { fill, isFreeOpenForm, render } from "../scripts/render.ts";
import { CATEGORIES } from "../src/types.ts";
import type { Directory } from "../src/types.ts";

const read = (path: string) => readFileSync(new URL(path, ROOT), "utf8");

test("render: every derived file in the repository is up to date", () => {
  const files = render(readDirectories(), readDead(), readSources(), read("README.md"), read("SOURCES.md"));
  assert.equal(files.size, CATEGORIES.length + 4);
  for (const [path, text] of files) assert.equal(read(path), text, `${path} is out of date; run "npm run format"`);
});

test("render: a list holds one table row per place in its category", () => {
  const rows = readDirectories();
  const files = render(rows, readDead(), readSources(), read("README.md"), read("SOURCES.md"));
  for (const c of CATEGORIES) {
    const text = files.get(`lists/${c.replaceAll("_", "-")}.md`) ?? "";
    const lines = text.split("\n").filter((l) => l.startsWith("| ["));
    assert.equal(lines.length, rows.filter((r) => r.category === c).length, c);
  }
});

test("render: names with table and link characters cannot break the table", () => {
  const odd: Directory = { id: "odd-example", name: "A | B [beta] <i>", url: "https://odd.example/a (1)", submit_url: null, category: "other", section: "", method: "unknown", cost: "paid", cost_note: "from $5 | per month", captcha: "unknown", reach: null, status: "alive", http_status: 200, checked_at: "2026-12-15", sources: ["own"], notes: "" };
  const files = render([odd], [], readSources(), "<!-- generated:counts:start -->\n<!-- generated:counts:end -->", "<!-- generated:sources:start -->\n<!-- generated:sources:end -->");
  const line = (files.get("lists/other.md") ?? "").split("\n").find((l) => l.startsWith("| [")) ?? "";
  assert.equal(line, "| [A \\| B \\[beta\\] &lt;i>](https://odd.example/a%20%281%29) |  | ? | paid (from $5 \\| per month) | ? | alive | 2026-12-15 |");
});

test("render: the shortcut list holds only free, open, CAPTCHA-free places that are not failing", () => {
  const base = readDirectories().find(isFreeOpenForm);
  assert.ok(base);
  assert.equal(isFreeOpenForm({ ...base, status: "failing" }), false);
  assert.equal(isFreeOpenForm({ ...base, captcha: "unknown" }), false);
  assert.equal(isFreeOpenForm({ ...base, cost: "freemium" }), false);
  assert.equal(isFreeOpenForm({ ...base, method: "account_required" }), false);
});

test("fill: replaces only what is between the markers, and insists that they exist", () => {
  const text = "top\n<!-- generated:x:start -->\nold\n<!-- generated:x:end -->\nbottom";
  assert.equal(fill(text, "x", "new"), "top\n<!-- generated:x:start -->\nnew\n<!-- generated:x:end -->\nbottom");
  assert.equal(fill(fill(text, "x", "new"), "x", "new"), fill(text, "x", "new"));
  assert.throws(() => fill("no markers", "x", "new"), /Markers for "x" not found/);
});
