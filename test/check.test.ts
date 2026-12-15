import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { checkAll, get, judge, parseOptions, pick, report, site } from "../scripts/check-links.ts";
import type { Fetched } from "../scripts/check-links.ts";
import type { Directory } from "../src/types.ts";

const page = (code: number | null, body = "<html><title>Fine</title><p>A real page with enough words on it.</p></html>", finalUrl = "https://example.com/"): Fetched => ({ url: "https://example.com/", code, finalUrl, body });

function row(id: string, url: string, status: Directory["status"] = "alive"): Directory {
  return { id, name: id, url, submit_url: null, category: "other", section: "", method: "unknown", cost: "unknown", cost_note: null, captcha: "unknown", reach: null, status, http_status: 200, checked_at: "2026-10-10", sources: ["own"], notes: "" };
}

test("judge: a page with content is alive", () => {
  assert.deepEqual(judge(page(200)), { status: "alive", reason: "" });
});

test("judge: no response is failing, with the cause", () => {
  assert.deepEqual(judge({ ...page(null), error: "ENOTFOUND" }), { status: "failing", reason: "no response (ENOTFOUND)" });
});

test("judge: refusals and bot walls are blocked, never failing", () => {
  for (const code of [401, 403, 429, 999]) assert.equal(judge(page(code)).status, "blocked", String(code));
  assert.equal(judge(page(503, "<title>Just a moment...</title>")).status, "blocked");
  assert.equal(judge(page(200, "<title>Vercel Security Checkpoint</title>")).status, "blocked");
});

test("judge: gone pages and server errors are failing", () => {
  assert.equal(judge(page(404)).reason, "page gone (HTTP 404)");
  assert.equal(judge(page(410)).status, "failing");
  assert.equal(judge(page(500)).reason, "server error (HTTP 500)");
  assert.equal(judge(page(400)).reason, "HTTP 400");
});

test("judge: parked and for-sale pages are failing even with a 200", () => {
  assert.equal(judge(page(200, "<h1>This domain is for sale</h1>")).reason, "parked or for-sale page");
  assert.equal(judge(page(200, undefined, "https://www.hugedomains.com/domain_profile.cfm?d=example.com")).reason, "redirects to the domain marketplace hugedomains.com");
});

test("judge: a long real page that happens to mention a parking phrase is not called parked", () => {
  const long = `<p>We wrote about what "domain for sale" pages look like.</p>${"<p>Plenty of ordinary content here.</p>".repeat(2000)}`;
  assert.equal(judge(page(200, long)).status, "alive");
});

test("judge: a redirect to another site stays alive but is remarked on", () => {
  assert.deepEqual(judge(page(200, undefined, "https://other.example/")), { status: "alive", reason: "", remark: "now redirects to other.example" });
  assert.deepEqual(judge(page(200, undefined, "https://www.example.com/home")), { status: "alive", reason: "" });
});

test("site: compares hosts by their registrable part", () => {
  assert.equal(site("www.example.com"), "example.com");
  assert.equal(site("app.tools.example.co.uk"), "example.co.uk");
  assert.equal(site("Sub.Example.IO"), "example.io");
});

let base = "";
const hits = new Map<string, number>();
const server = createServer((req, res) => {
  const path = (req.url ?? "/").split("?")[0] ?? "/";
  hits.set(path, (hits.get(path) ?? 0) + 1);
  assert.equal(req.method, "GET");
  if (path === "/ok") res.writeHead(200, { "content-type": "text/html" }).end("<html><title>ok</title><p>Hello there, this is a page.</p></html>");
  else if (path === "/moved") res.writeHead(302, { location: "/ok" }).end();
  else if (path === "/gone") res.writeHead(404).end("not found");
  else if (path === "/wall") res.writeHead(403).end("denied");
  else if (path === "/flaky") {
    if (hits.get(path) === 1) res.writeHead(500).end("oops");
    else res.writeHead(200).end("<p>Back again with a normal page of text.</p>");
  } else if (path === "/slow") setTimeout(() => res.writeHead(200).end("late"), 2000).unref();
  else if (path === "/big") res.writeHead(200).end("x".repeat(900000));
  else res.writeHead(500).end();
});

before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

test("get: follows redirects, reports the final address and stops reading a huge body", async () => {
  const moved = await get(`${base}/moved`);
  assert.equal(moved.code, 200);
  assert.equal(moved.finalUrl, `${base}/ok`);
  const big = await get(`${base}/big`, 5000, 1000);
  assert.equal(big.code, 200);
  assert.ok(big.body.length >= 1000 && big.body.length < 900000);
});

test("get: a timeout and a closed port are answers, not exceptions", async () => {
  const slow = await get(`${base}/slow`, 200);
  assert.deepEqual([slow.code, slow.error], [null, "timeout"]);
  const closed = await get("http://127.0.0.1:1/");
  assert.equal(closed.code, null);
  assert.equal(judge(closed).status, "failing");
});

test("checkAll: updates status, code and date; retries a failure once; reports only what changed", async () => {
  const rows = [row("ok", `${base}/ok`), row("gone", `${base}/gone`), row("wall", `${base}/wall`), row("flaky", `${base}/flaky`), row("back", `${base}/ok?again`, "failing")];
  hits.clear();
  const { rows: fresh, changes } = await checkAll(rows, { today: "2026-12-15", hostDelayMs: 0, retryDelayMs: 0, timeoutMs: 2000 });
  assert.deepEqual(
    fresh.map((r) => [r.id, r.status, r.http_status, r.checked_at]),
    [
      ["ok", "alive", 200, "2026-12-15"],
      ["gone", "failing", 404, "2026-12-15"],
      ["wall", "blocked", 403, "2026-12-15"],
      ["flaky", "alive", 200, "2026-12-15"],
      ["back", "alive", 200, "2026-12-15"],
    ],
  );
  assert.equal(hits.get("/gone"), 2, "a failing address is tried twice");
  assert.equal(hits.get("/flaky"), 2);
  assert.equal(hits.get("/ok"), 2, "a good address is asked once (two rows point at it)");
  assert.deepEqual(changes.map((c) => c.row.id).sort(), ["back", "gone", "wall"]);
  assert.equal(rows[1]?.status, "alive", "the input rows are not changed");

  const text = report(fresh, changes, "2026-12-15");
  assert.match(text, /Checked 5 places .*: 3 alive, 1 blocked, 1 failing\./);
  assert.match(text, /### Newly failing \(1\)/);
  assert.match(text, /\| `gone` \| alive \| failing \| page gone \(HTTP 404\) \|/);
  assert.match(text, /### Back from failing \(1\)/);
  assert.match(text, /### Bot wall came or went \(1\)/);
});

test("checkAll: rows on one host are asked one after another", async () => {
  let active = 0;
  let most = 0;
  const fetcher = async (url: string): Promise<Fetched> => {
    active++;
    most = Math.max(most, active);
    await new Promise((r) => setTimeout(r, 20));
    active--;
    return { url, code: 200, finalUrl: url, body: "<p>fine, an ordinary page</p>" };
  };
  const rows = [1, 2, 3, 4].map((n) => row(`r${n}`, `https://same.example/r/${n}`));
  await checkAll(rows, { fetcher, hostDelayMs: 0, concurrency: 4 });
  assert.equal(most, 1);
  const spread = [1, 2, 3, 4].map((n) => row(`h${n}`, `https://host${n}.example/`));
  most = 0;
  await checkAll(spread, { fetcher, hostDelayMs: 0, concurrency: 4 });
  assert.equal(most, 4);
});

test("parseOptions: reads the documented flags", () => {
  assert.deepEqual(parseOptions([]), { id: undefined, limit: 0, status: undefined, concurrency: 10, timeoutMs: 15000, report: undefined, dryRun: false });
  assert.deepEqual(parseOptions(["--limit", "50", "--concurrency", "4", "--timeout", "9000", "--report", "r.md", "--dry-run"]), { id: undefined, limit: 50, status: undefined, concurrency: 4, timeoutMs: 9000, report: "r.md", dryRun: true });
  assert.deepEqual(parseOptions(["--status", "failing", "--limit", "5"]).status, "failing");
  assert.equal(parseOptions(["--id", "example-com"]).id, "example-com");
});

test("parseOptions: a mistyped flag or number stops the run instead of changing every row", () => {
  // A NaN timeout used to make every request fail, and the run then wrote "failing" over the whole CSV.
  for (const bad of [["--timeout", "abc"], ["--limit", "-5"], ["--limit", "1.5"], ["--concurrency", "0"], ["--concurrency", "x"], ["--limit"], ["--id"], ["--report"], ["--limt", "50"], ["--dry-run", "yes"], ["--id", "--dry-run"]]) {
    assert.throws(() => parseOptions(bad), /--|Unknown|needs/, bad.join(" "));
  }
});

test("report: names and addresses that contain table or link characters cannot break the table", () => {
  const odd = { ...row("odd", "https://example.com/a_(b)"), name: "Odd [name] | with <tags>" };
  const text = report([{ ...odd, status: "failing" }], [{ row: odd, before: "alive", verdict: { status: "failing", reason: "page gone (HTTP 404)" }, code: 404 }], "2026-12-15");
  const line = text.split("\n").find((l) => l.includes("`odd`")) ?? "";
  assert.ok(line.startsWith("| [Odd \\[name\\] \\| with &lt;tags>](https://example.com/a_%28b%29) |"), line);
});

const dated = (id: string, status: Directory["status"], checked_at: string): Directory => ({ ...row(id, `https://${id}.example/`, status), checked_at });
const rows = [dated("a", "alive", "2026-12-01"), dated("b", "failing", "2026-12-03"), dated("c", "blocked", "2026-11-01"), dated("d", "failing", "2026-11-20"), dated("e", "failing", "2026-12-02")];
const ids = (list: readonly Directory[]) => list.map((r) => r.id);

test("pick: no options means every row, in file order", () => {
  assert.deepEqual(ids(pick(rows)), ["a", "b", "c", "d", "e"]);
});

test("pick: status keeps only the rows with that status", () => {
  assert.deepEqual(ids(pick(rows, { status: "failing" })), ["b", "d", "e"]);
  assert.deepEqual(ids(pick(rows, { status: "blocked" })), ["c"]);
});

test("pick: status with limit filters first, then takes the rows checked longest ago", () => {
  assert.deepEqual(ids(pick(rows, { status: "failing", limit: 2 })), ["d", "e"]);
  assert.deepEqual(ids(pick(rows, { limit: 2 })), ["c", "d"]);
});

test("pick: id picks one row", () => {
  assert.deepEqual(ids(pick(rows, { id: "c" })), ["c"]);
  assert.deepEqual(pick(rows, { id: "nope" }), []);
});

test("pick: an unknown status stops with the allowed values", () => {
  assert.throws(() => pick(rows, { status: "dead" as Directory["status"] }), /--status must be one of alive, blocked, failing, got "dead"/);
  assert.throws(() => parseOptions(["--status", "dead"]), /--status must be one of alive, blocked, failing/);
  assert.throws(() => parseOptions(["--status"]), /--status needs a value/);
});

test("pick: id together with status is refused", () => {
  assert.throws(() => pick(rows, { id: "b", status: "failing" }), /--id and --status cannot be used together/);
  assert.throws(() => parseOptions(["--id", "b", "--status", "failing"]), /--id and --status cannot be used together/);
});
