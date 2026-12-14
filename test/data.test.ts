import assert from "node:assert/strict";
import { test } from "node:test";
import { readDead, readDirectories, readSources, sortDirectories, urlKey, validate } from "../scripts/data.ts";
import type { DeadDirectory, Directory, Source } from "../src/types.ts";

const SOURCES: Source[] = [{ key: "own", name: "Own research", url: "https://example.com/", licence: "own", copyright: null, attribution: null }];
const TODAY = "2026-12-15";

function row(change: Partial<Directory> = {}): Directory {
  return {
    id: "example-com",
    name: "Example Directory",
    url: "https://example.com/",
    submit_url: "https://example.com/submit",
    category: "ai_tools",
    section: "AI directories",
    method: "web_form_no_account",
    cost: "free",
    cost_note: null,
    captcha: "no",
    reach: null,
    status: "alive",
    http_status: 200,
    checked_at: "2026-12-01",
    sources: ["own"],
    notes: "",
    ...change,
  };
}

const problems = (rows: Directory[], dead: DeadDirectory[] = [], sources = SOURCES) => validate(rows, dead, sources, TODAY);

test("data: the published data meets every rule", () => {
  const found = validate(readDirectories(), readDead(), readSources());
  assert.deepEqual(found, []);
});

test("data: a sound row passes", () => {
  assert.deepEqual(problems([row()]), []);
});

test("data: ids must be unique and well formed", () => {
  assert.match(problems([row(), row({ url: "https://example.org/" })]).join("\n"), /id is used twice/);
  assert.match(problems([row({ id: "Example.com" })]).join("\n"), /id must be lower-case/);
});

test("data: the same address twice is refused, whatever the www, case or trailing slash", () => {
  assert.equal(urlKey("https://www.Example.com/Submit/"), urlKey("http://example.com/submit"));
  const found = problems([row(), row({ id: "example-com-2", name: "Example Directory 2", url: "http://www.example.com" })]);
  assert.match(found.join("\n"), /same address as example-com/);
});

test("data: values outside the fixed lists are refused", () => {
  const found = problems([row({ cost: "cheap" as Directory["cost"], method: "fax" as Directory["method"], status: "dead" as Directory["status"] })]).join("\n");
  assert.match(found, /cost "cheap"/);
  assert.match(found, /method "fax"/);
  assert.match(found, /status "dead"/);
});

test("data: tracking and referral parameters are refused", () => {
  assert.match(problems([row({ submit_url: "https://example.com/submit?utm_source=list" })]).join("\n"), /submit_url carries a tracking or referral parameter/);
  assert.match(problems([row({ url: "https://example.com/?ref=someone" })]).join("\n"), /url carries a tracking or referral parameter/);
  assert.deepEqual(problems([row({ url: "https://example.com/?page=2" })]), []);
});

test("data: addresses must be http(s) and carry no credentials", () => {
  assert.match(problems([row({ url: "ftp://example.com/" })]).join("\n"), /not an http\(s\) address/);
  assert.match(problems([row({ url: "https://user:secret@example.com/" })]).join("\n"), /user name or password/);
  assert.match(problems([row({ submit_url: "example.com/submit" })]).join("\n"), /not a valid address/);
});

test("data: email addresses are kept out of the text fields", () => {
  assert.match(problems([row({ notes: "write to editor@example.com" })]).join("\n"), /notes holds an email address/);
  assert.match(problems([], [{ name: "Gone", url: "https://gone.example/", http_status: null, reason: "bounced: a@example.com", checked_at: "2026-10-10", sources: ["own"] }]).join("\n"), /reason holds an email address/);
});

test("data: a check date must be a real day and not in the future", () => {
  assert.match(problems([row({ checked_at: "2026-12-16" })]).join("\n"), /checked_at is in the future/);
  assert.match(problems([row({ checked_at: "December 2026" })]).join("\n"), /checked_at is not a YYYY-MM-DD date/);
  assert.match(problems([row({ checked_at: "2026-13-40" })]).join("\n"), /checked_at is not a YYYY-MM-DD date/);
});

test("data: every source must be listed, and every listed source used", () => {
  assert.match(problems([row({ sources: ["github:nobody/nothing"] })]).join("\n"), /source "github:nobody\/nothing" is not in data\/sources.json/);
  assert.match(problems([row({ sources: [] })]).join("\n"), /no source given/);
  const extra: Source = { key: "spare", name: "Spare", url: "https://example.net/", licence: "CC0-1.0", copyright: null, attribution: null };
  assert.match(problems([row()], [], [...SOURCES, extra]).join("\n"), /"spare" is not used by any row/);
});

test("data: reach is only allowed on rows that credit Listaify", () => {
  assert.match(problems([row({ reach: 3 })]).join("\n"), /reach is Listaify's figure/);
});

test("data: alive needs a successful status code", () => {
  assert.match(problems([row({ http_status: 404 })]).join("\n"), /status is alive but http_status is 404/);
  assert.match(problems([row({ http_status: null })]).join("\n"), /status is alive but http_status is empty/);
  assert.deepEqual(problems([row({ status: "blocked", http_status: 403 })]), []);
});

test("data: a place cannot be both live and dead", () => {
  const dead: DeadDirectory = { name: "Example Directory", url: "https://www.example.com", http_status: 404, reason: "page gone", checked_at: "2026-10-10", sources: ["own"] };
  assert.match(problems([row()], [dead]).join("\n"), /also in the live list as example-com/);
});

test("data: rows are kept in category, name, id order", () => {
  const a = row({ id: "b-example", name: "Zeta", url: "https://b.example/" });
  const b = row({ id: "a-example", name: "alpha", url: "https://a.example/" });
  const c = row({ id: "c-example", name: "Aardvark", url: "https://c.example/", category: "community" });
  assert.deepEqual(
    sortDirectories([c, a, b]).map((r) => r.id),
    ["a-example", "b-example", "c-example"],
  );
  assert.match(problems([a, b]).join("\n"), /rows are out of order/);
  assert.deepEqual(problems([b, a]), []);
});
