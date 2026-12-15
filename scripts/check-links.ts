#!/usr/bin/env node
/**
 * Link check. Sends one read-only GET per row (two when the first fails), then writes `status`, `http_status`
 * and `checked_at` back to data/directories.csv. It never submits a form, signs in or posts anything.
 *
 *   node scripts/check-links.ts [--id ROW_ID | [--status alive|blocked|failing] [--limit N]] [--concurrency N] [--timeout MS] [--report FILE] [--dry-run]
 *
 * --status keeps only the rows whose current status matches, for example `--status failing` after a monthly run
 * to see which places came back. With --limit as well, it filters first and then takes the N checked longest ago.
 *
 * A row is never deleted or moved to the dead list here: `failing` is a flag for a person to look at.
 */
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { STATUSES } from "../src/types.ts";
import type { Directory, Status } from "../src/types.ts";
import { readDirectories, writeDirectories } from "./data.ts";
import { esc, link } from "./render.ts";

/** Says what it is. Sites that refuse it are recorded as `blocked`, which is the truth. */
export const USER_AGENT = process.env.LINK_CHECK_USER_AGENT ?? "Mozilla/5.0 (compatible; launch-directories-link-check/0.1)";

const PARKED_TEXT = [
  "domain is for sale",
  "buy this domain",
  "domain for sale",
  "sedoparking",
  "sedo.com/search/details",
  "hugedomains.com",
  "parkingcrew",
  "bodis.com",
  "afternic.com/forsale",
  "dan.com/buy-domain",
  "domain has expired",
  "is parked free",
  "parked domain",
  "domainmarket.com",
  "buydomains.com",
  "above.com/marketplace",
  "the domain name is for sale",
  "may be for sale",
  "godaddy.com/forsale",
  "atom.com/name",
  "account suspended",
  "website is no longer available",
];
const PARKING_HOSTS = new Set([
  "hugedomains.com",
  "dan.com",
  "sedo.com",
  "afternic.com",
  "godaddy.com",
  "atom.com",
  "buydomains.com",
  "domainmarket.com",
  "squadhelp.com",
  "bodis.com",
  "above.com",
  "spaceship.com",
  "namecheap.com",
  "porkbun.com",
  "namesilo.com",
  "undeveloped.com",
]);
const WALL_TEXT = ["just a moment", "challenge-platform", "captcha-delivery", "vercel security checkpoint", "px-captcha", "attention required"];
const BLOCKED_CODES = new Set([202, 401, 402, 403, 405, 406, 412, 429, 451, 999]);

/** The registrable part of a host name, near enough for comparing where a redirect ended up. */
export function site(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  const last = parts.at(-1) ?? "";
  const second = parts.at(-2) ?? "";
  const twoLevel = parts.length >= 3 && last.length === 2 && ["co", "com", "org", "net", "ac", "gov"].includes(second);
  return parts.slice(twoLevel ? -3 : -2).join(".");
}

export interface Fetched {
  url: string;
  /** HTTP status, or null when nothing answered. */
  code: number | null;
  /** Where redirects ended. */
  finalUrl: string;
  /** Up to the first 400,000 characters of the body. */
  body: string;
  /** Why nothing answered, when `code` is null. */
  error?: string;
}

export interface Verdict {
  status: Status;
  reason: string;
  /** Something a person may want to look at even though the row is not failing. */
  remark?: string;
}

/** Turns one response into a status. Pure, so it can be tested without a network. */
export function judge(got: Fetched): Verdict {
  if (got.code === null) return { status: "failing", reason: `no response (${got.error ?? "connection failed"})` };
  const from = site(new URL(got.url).hostname);
  const to = site(new URL(got.finalUrl).hostname);
  const text = got.body.toLowerCase();
  if (from !== to && PARKING_HOSTS.has(to)) return { status: "failing", reason: `redirects to the domain marketplace ${to}` };
  const walled = WALL_TEXT.some((w) => text.slice(0, 20000).includes(w));
  if (BLOCKED_CODES.has(got.code) || (walled && (got.code >= 500 || text.length < 20000))) return { status: "blocked", reason: `refused or bot wall (HTTP ${got.code})` };
  if (text.length < 60000 && PARKED_TEXT.some((p) => text.includes(p))) return { status: "failing", reason: "parked or for-sale page" };
  if (got.code === 404 || got.code === 410) return { status: "failing", reason: `page gone (HTTP ${got.code})` };
  if (got.code >= 500) return { status: "failing", reason: `server error (HTTP ${got.code})` };
  if (got.code >= 400) return { status: "failing", reason: `HTTP ${got.code}` };
  if (got.code >= 300) return { status: "failing", reason: `redirect that leads nowhere (HTTP ${got.code})` };
  return from === to ? { status: "alive", reason: "" } : { status: "alive", reason: "", remark: `now redirects to ${to}` };
}

/** One GET that follows redirects and reads at most `maxChars` of the answer. Never throws. */
export async function get(url: string, timeoutMs = 15000, maxChars = 400000): Promise<Fetched> {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,*/*;q=0.8", "accept-language": "en" },
    });
    let body = "";
    if (res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8", { fatal: false });
      try {
        while (body.length < maxChars) {
          const { done, value } = await reader.read();
          if (done) break;
          body += decoder.decode(value, { stream: true });
        }
      } catch {
        // A body cut short still leaves the status code, which is what matters here.
      }
      await reader.cancel().catch(() => {});
    }
    return { url, code: res.status, finalUrl: res.url || url, body };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    const error = err.name === "TimeoutError" ? "timeout" : (err.cause?.code ?? err.name ?? "connection failed");
    return { url, code: null, finalUrl: url, body: "", error };
  }
}

export interface Change {
  row: Directory;
  before: Status;
  verdict: Verdict;
  code: number | null;
}

export interface CheckOptions {
  concurrency?: number;
  timeoutMs?: number;
  /** Pause between two requests to the same host. */
  hostDelayMs?: number;
  /** Pause before a failed address is tried a second time. */
  retryDelayMs?: number;
  today?: string;
  fetcher?: (url: string, timeoutMs: number) => Promise<Fetched>;
  onProgress?: (done: number, total: number) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Checks `rows` and returns new rows with fresh `status`, `http_status` and `checked_at`, plus what changed.
 * Hosts are checked side by side; rows on the same host one after another.
 */
export async function checkAll(rows: readonly Directory[], options: CheckOptions = {}): Promise<{ rows: Directory[]; changes: Change[] }> {
  const { concurrency = 10, timeoutMs = 15000, hostDelayMs = 1000, retryDelayMs = 3000, today = new Date().toISOString().slice(0, 10), fetcher = get, onProgress } = options;
  const byHost = new Map<string, Directory[]>();
  for (const row of rows) {
    const host = new URL(row.url).hostname;
    byHost.set(host, [...(byHost.get(host) ?? []), row]);
  }
  const queue = [...byHost.values()];
  const result = new Map<string, Directory>();
  const changes: Change[] = [];
  let done = 0;

  const worker = async () => {
    for (let group = queue.shift(); group; group = queue.shift()) {
      for (const [n, row] of group.entries()) {
        if (n > 0) await sleep(hostDelayMs);
        let got = await fetcher(row.url, timeoutMs);
        let verdict = judge(got);
        if (verdict.status === "failing") {
          await sleep(retryDelayMs);
          got = await fetcher(row.url, timeoutMs);
          verdict = judge(got);
        }
        result.set(row.id, { ...row, status: verdict.status, http_status: got.code, checked_at: today });
        if (verdict.status !== row.status || verdict.remark) changes.push({ row, before: row.status, verdict, code: got.code });
        onProgress?.(++done, rows.length);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  return { rows: rows.map((r) => result.get(r.id) ?? r), changes };
}

/** Rows shown per table, so the text stays inside the size GitHub allows for a pull-request description. */
const MAX_LINES = 80;

/** The pull-request text: what changed, and what a reviewer should do about it. */
export function report(checked: readonly Directory[], changes: readonly Change[], today: string): string {
  const count = (s: Status) => checked.filter((r) => r.status === s).length;
  const line = (c: Change) => `| [${esc(c.row.name)}](${link(c.row.url)}) | \`${c.row.id}\` | ${c.before} | ${c.verdict.status} | ${c.verdict.reason || c.verdict.remark || ""} |`;
  const table = (title: string, list: readonly Change[], note: string) =>
    list.length === 0
      ? []
      : [
          `### ${title} (${list.length})`,
          "",
          note,
          "",
          "| Place | id | Was | Now | Why |",
          "| --- | --- | --- | --- | --- |",
          ...list.slice(0, MAX_LINES).map(line),
          ...(list.length > MAX_LINES ? ["", `...and ${list.length - MAX_LINES} more; see the diff of \`data/directories.csv\`.`] : []),
          "",
        ];
  const failing = changes.filter((c) => c.verdict.status === "failing" && c.before !== "failing");
  const back = changes.filter((c) => c.before === "failing" && c.verdict.status !== "failing");
  const walls = changes.filter((c) => (c.before === "alive" && c.verdict.status === "blocked") || (c.before === "blocked" && c.verdict.status === "alive"));
  const moved = changes.filter((c) => c.verdict.remark && c.verdict.status === c.before);
  return [
    `## Link check, ${today}`,
    "",
    `Checked ${checked.length} places with one read-only GET each (a second one where the first failed): ${count("alive")} alive, ${count("blocked")} blocked, ${count("failing")} failing.`,
    "",
    `The check ran from ${process.env.GITHUB_ACTIONS ? "a GitHub-hosted runner, and some sites refuse data-centre addresses" : "one network, and a site can be unreachable from one place only"}. Open a failing place in a browser before moving it to \`data/dead.csv\`. Nothing is moved there automatically.`,
    "",
    ...table("Newly failing", failing, "Open each one. If it is really gone, move the row to `data/dead.csv` with a reason."),
    ...table("Back from failing", back, "These answered again."),
    ...table("Bot wall came or went", walls, "No action needed; `blocked` only means the automated read was refused."),
    ...table("Redirects to another domain", moved, "Check whether the place was renamed or taken over, and update `url` or the dead list."),
  ].join("\n");
}

export interface Options {
  id: string | undefined;
  /** Check only this many rows, the ones checked longest ago. 0 means all. */
  limit: number;
  /** Check only rows whose current status is this one. */
  status: Status | undefined;
  concurrency: number;
  timeoutMs: number;
  report: string | undefined;
  dryRun: boolean;
}

/** Reads the command line. Throws on anything it does not understand, so a typo cannot change the data. */
export function parseOptions(argv: readonly string[]): Options {
  const options: Options = { id: undefined, limit: 0, status: undefined, concurrency: 10, timeoutMs: 15000, report: undefined, dryRun: false };
  const number = (flag: string, value: string | undefined): number => {
    const n = Number(value);
    if (value === undefined || value.trim() === "" || !Number.isInteger(n) || n < 1) throw new Error(`${flag} needs a whole number of 1 or more, got ${value === undefined ? "nothing" : `"${value}"`}`);
    return n;
  };
  const text = (flag: string, value: string | undefined): string => {
    if (value === undefined || value.startsWith("--")) throw new Error(`${flag} needs a value`);
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] ?? "";
    if (flag === "--dry-run") options.dryRun = true;
    else if (flag === "--id") options.id = text(flag, argv[++i]);
    else if (flag === "--report") options.report = text(flag, argv[++i]);
    else if (flag === "--limit") options.limit = number(flag, argv[++i]);
    else if (flag === "--status") options.status = status(text(flag, argv[++i]));
    else if (flag === "--concurrency") options.concurrency = number(flag, argv[++i]);
    else if (flag === "--timeout") options.timeoutMs = number(flag, argv[++i]);
    else throw new Error(`Unknown option "${flag}"`);
  }
  if (options.id !== undefined && options.status !== undefined) throw new Error("--id and --status cannot be used together");
  return options;
}

function status(value: string): Status {
  if (!(STATUSES as readonly string[]).includes(value)) throw new Error(`--status must be one of ${STATUSES.join(", ")}, got "${value}"`);
  return value as Status;
}

/**
 * Chooses the rows to check: one row by `id`, or the rows with `status` (all statuses when not set),
 * of which the `limit` checked longest ago (all when 0). `id` cannot be combined with `status`.
 */
export function pick(rows: readonly Directory[], options: Partial<Pick<Options, "id" | "limit" | "status">> = {}): Directory[] {
  const { id, limit = 0, status: wanted } = options;
  if (wanted !== undefined) status(wanted);
  if (id !== undefined) {
    if (wanted !== undefined) throw new Error("--id and --status cannot be used together");
    return rows.filter((r) => r.id === id);
  }
  const matching = wanted ? rows.filter((r) => r.status === wanted) : [...rows];
  if (limit <= 0) return matching;
  // With a limit, take the rows checked longest ago, so repeated small runs work through the list.
  const oldestFirst = [...matching].sort((a, b) => (a.checked_at < b.checked_at ? -1 : a.checked_at > b.checked_at ? 1 : 0));
  return oldestFirst.slice(0, limit);
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const all = readDirectories();
  const today = new Date().toISOString().slice(0, 10);
  const { id, limit, status: wanted } = options;
  const picked = pick(all, { id, limit, status: wanted });
  if (picked.length === 0) throw new Error(id ? `No row has the id "${id}"` : wanted ? `No row has the status "${wanted}"` : "Nothing to check");
  let last = 0;
  const { rows: fresh, changes } = await checkAll(picked, {
    concurrency: options.concurrency,
    timeoutMs: options.timeoutMs,
    today,
    onProgress: (done, total) => {
      if (done - last >= 100 || done === total) {
        last = done;
        console.error(`${done}/${total}`);
      }
    },
  });
  const byId = new Map(fresh.map((r) => [r.id, r]));
  const text = report(fresh, changes, today);
  if (options.report) writeFileSync(options.report, `${text}\n`);
  else console.log(text);
  if (!options.dryRun) writeDirectories(all.map((r) => byId.get(r.id) ?? r));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    await main();
  } catch (e) {
    console.error(`check-links: ${(e as Error).message}`);
    process.exit(1);
  }
}
