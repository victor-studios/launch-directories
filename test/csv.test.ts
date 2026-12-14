import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseCsv, parseTable, toCsv } from "../scripts/csv.ts";
import { DEAD_CSV, DIRECTORIES_CSV, deadFromCsv, deadToCsv, directoriesFromCsv, directoriesToCsv } from "../scripts/data.ts";

test("csv: quotes, commas and line breaks inside a field survive a round trip", () => {
  const rows = [
    ["a", "b", "c"],
    ["plain", 'has "quotes"', "has, a comma"],
    ["line\nbreak", "", "last"],
  ];
  const text = toCsv(rows);
  assert.equal(text, 'a,b,c\nplain,"has ""quotes""","has, a comma"\n"line\nbreak",,last\n');
  assert.deepEqual(parseCsv(text), rows);
});

test("csv: reads CRLF files and a byte-order mark", () => {
  assert.deepEqual(parseCsv("﻿a,b\r\n1,2\r\n"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("csv: a file that ends inside quotes is an error, not a silent row", () => {
  assert.throws(() => parseCsv('a,b\n1,"open'), /quoted field/);
});

test("csv: a wrong header or a short line is refused", () => {
  assert.throws(() => parseTable("x,y\n1,2\n", ["a", "b"]), /Expected the header/);
  assert.throws(() => parseTable("a,b\n1\n", ["a", "b"]), /Line 2 has 1 fields/);
});

test("csv: the data files are stored exactly as the writer would write them", () => {
  const live = readFileSync(DIRECTORIES_CSV, "utf8");
  assert.equal(directoriesToCsv(directoriesFromCsv(live)), live);
  const dead = readFileSync(DEAD_CSV, "utf8");
  assert.equal(deadToCsv(deadFromCsv(dead)), dead);
});
