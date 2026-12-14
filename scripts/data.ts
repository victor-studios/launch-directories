import { readFileSync, writeFileSync } from "node:fs";
import { CAPTCHAS, CATEGORIES, COSTS, METHODS, STATUSES } from "../src/types.ts";
import type { DeadDirectory, Directory, Source } from "../src/types.ts";
import { parseTable, toCsv } from "./csv.ts";

export const ROOT = new URL("../", import.meta.url);
export const DIRECTORIES_CSV = new URL("data/directories.csv", ROOT);
export const DEAD_CSV = new URL("data/dead.csv", ROOT);
export const SOURCES_JSON = new URL("data/sources.json", ROOT);

export const COLUMNS = [
  "id",
  "name",
  "url",
  "submit_url",
  "category",
  "section",
  "method",
  "cost",
  "cost_note",
  "captcha",
  "reach",
  "status",
  "http_status",
  "checked_at",
  "sources",
  "notes",
] as const;
export const DEAD_COLUMNS = ["name", "url", "http_status", "reason", "checked_at", "sources"] as const;

const status = (text: string): number | null => (text === "" || text === "000" ? null : Number(text));

export function directoriesFromCsv(text: string): Directory[] {
  return parseTable(text, COLUMNS).map((r) => ({
    id: r.id ?? "",
    name: r.name ?? "",
    url: r.url ?? "",
    submit_url: r.submit_url || null,
    category: r.category as Directory["category"],
    section: r.section ?? "",
    method: r.method as Directory["method"],
    cost: r.cost as Directory["cost"],
    cost_note: r.cost_note || null,
    captcha: r.captcha as Directory["captcha"],
    reach: r.reach ? (Number(r.reach) as Directory["reach"]) : null,
    status: r.status as Directory["status"],
    http_status: status(r.http_status ?? ""),
    checked_at: r.checked_at ?? "",
    sources: (r.sources ?? "").split(";").filter(Boolean),
    notes: r.notes ?? "",
  }));
}

export function directoriesToCsv(rows: readonly Directory[]): string {
  return toCsv([
    COLUMNS,
    ...rows.map((r) => [
      r.id,
      r.name,
      r.url,
      r.submit_url ?? "",
      r.category,
      r.section,
      r.method,
      r.cost,
      r.cost_note ?? "",
      r.captcha,
      r.reach === null ? "" : String(r.reach),
      r.status,
      r.http_status === null ? "" : String(r.http_status),
      r.checked_at,
      r.sources.join(";"),
      r.notes,
    ]),
  ]);
}

export function deadFromCsv(text: string): DeadDirectory[] {
  return parseTable(text, DEAD_COLUMNS).map((r) => ({
    name: r.name ?? "",
    url: r.url ?? "",
    http_status: status(r.http_status ?? ""),
    reason: r.reason ?? "",
    checked_at: r.checked_at ?? "",
    sources: (r.sources ?? "").split(";").filter(Boolean),
  }));
}

export function deadToCsv(rows: readonly DeadDirectory[]): string {
  return toCsv([DEAD_COLUMNS, ...rows.map((r) => [r.name, r.url, r.http_status === null ? "" : String(r.http_status), r.reason, r.checked_at, r.sources.join(";")])]);
}

export const readDirectories = (): Directory[] => directoriesFromCsv(readFileSync(DIRECTORIES_CSV, "utf8"));
export const readDead = (): DeadDirectory[] => deadFromCsv(readFileSync(DEAD_CSV, "utf8"));
export const readSources = (): Source[] => JSON.parse(readFileSync(SOURCES_JSON, "utf8")) as Source[];
export const writeDirectories = (rows: readonly Directory[]): void => writeFileSync(DIRECTORIES_CSV, directoriesToCsv(rows));

/** The order rows are kept in: category, then name, then id. */
export function sortDirectories(rows: readonly Directory[]): Directory[] {
  const lower = (s: string) => s.toLowerCase();
  return [...rows].sort(
    (a, b) =>
      CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
      (lower(a.name) < lower(b.name) ? -1 : lower(a.name) > lower(b.name) ? 1 : 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Host and path in a form that treats `https://www.Example.com/a/` and `http://example.com/a` as the same place. */
export function urlKey(url: string): string {
  const u = new URL(url);
  return u.hostname.toLowerCase().replace(/^www\./, "") + u.pathname.replace(/\/+$/, "").toLowerCase() + u.search;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
const TRACKING = /[?&](utm_[a-z]+|ref|via|aff|affiliate|fbclid|gclid)=/i;

function badUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "is not an http(s) address";
    if (u.username || u.password) return "carries a user name or password";
    if (TRACKING.test(u.search)) return "carries a tracking or referral parameter";
    return null;
  } catch {
    return "is not a valid address";
  }
}

function badDate(date: string, today: string): string | null {
  if (!DATE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return "is not a YYYY-MM-DD date";
  if (date > today) return "is in the future";
  return null;
}

/** Every rule a row must meet. Returns one line per problem; an empty list means the data is sound. */
export function validate(rows: readonly Directory[], dead: readonly DeadDirectory[], sources: readonly Source[], today = new Date().toISOString().slice(0, 10)): string[] {
  const problems: string[] = [];
  const known = new Set(sources.map((s) => s.key));
  const ids = new Set<string>();
  const places = new Map<string, string>();
  const oneOf = (where: string, field: string, value: string, allowed: readonly string[]) => {
    if (!allowed.includes(value)) problems.push(`${where}: ${field} "${value}" is not one of ${allowed.join(", ")}`);
  };
  const checkSources = (where: string, list: readonly string[]) => {
    if (list.length === 0) problems.push(`${where}: no source given`);
    for (const key of list) if (!known.has(key)) problems.push(`${where}: source "${key}" is not in data/sources.json`);
  };

  for (const r of rows) {
    const where = r.id || r.name || "(row with no id)";
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) problems.push(`${where}: id must be lower-case letters, digits and single hyphens`);
    if (ids.has(r.id)) problems.push(`${where}: id is used twice`);
    ids.add(r.id);
    if (r.name.trim() === "" || r.name !== r.name.trim()) problems.push(`${where}: name is empty or has spaces around it`);
    for (const [field, url] of [
      ["url", r.url],
      ["submit_url", r.submit_url],
    ] as const) {
      if (url === null) continue;
      const bad = badUrl(url);
      if (bad) problems.push(`${where}: ${field} ${bad}`);
    }
    if (badUrl(r.url) === null) {
      const key = urlKey(r.url);
      const other = places.get(key);
      if (other) problems.push(`${where}: same address as ${other}`);
      places.set(key, r.id);
    }
    oneOf(where, "category", r.category, CATEGORIES);
    oneOf(where, "method", r.method, METHODS);
    oneOf(where, "cost", r.cost, COSTS);
    oneOf(where, "captcha", r.captcha, CAPTCHAS);
    oneOf(where, "status", r.status, STATUSES);
    if (r.reach !== null && ![1, 2, 3, 4, 5].includes(r.reach)) problems.push(`${where}: reach must be 1 to 5 or empty`);
    if (r.reach !== null && !r.sources.includes("listaify")) problems.push(`${where}: reach is Listaify's figure, so the row must list the listaify source`);
    if (r.http_status !== null && !(Number.isInteger(r.http_status) && r.http_status >= 100 && r.http_status <= 999)) problems.push(`${where}: http_status is not a status code`);
    if (r.status === "alive" && (r.http_status === null || r.http_status >= 400)) problems.push(`${where}: status is alive but http_status is ${r.http_status ?? "empty"}`);
    const date = badDate(r.checked_at, today);
    if (date) problems.push(`${where}: checked_at ${date}`);
    checkSources(where, r.sources);
    for (const [field, text] of Object.entries({ name: r.name, section: r.section, cost_note: r.cost_note ?? "", notes: r.notes })) {
      if (EMAIL.test(text)) problems.push(`${where}: ${field} holds an email address; link the contact page instead`);
      if (/[\n\r\t]/.test(text)) problems.push(`${where}: ${field} holds a line break or tab`);
    }
  }

  const sorted = sortDirectories(rows);
  const firstOut = rows.findIndex((r, i) => r !== sorted[i]);
  if (firstOut !== -1) problems.push(`${rows[firstOut]?.id}: rows are out of order; run "npm run format"`);

  for (const d of dead) {
    const where = `dead list, ${d.name || d.url}`;
    const bad = badUrl(d.url);
    if (bad) problems.push(`${where}: url ${bad}`);
    else if (places.has(urlKey(d.url))) problems.push(`${where}: also in the live list as ${places.get(urlKey(d.url))}`);
    if (d.reason.trim() === "") problems.push(`${where}: no reason given`);
    if (EMAIL.test(d.reason)) problems.push(`${where}: reason holds an email address`);
    const date = badDate(d.checked_at, today);
    if (date) problems.push(`${where}: checked_at ${date}`);
    checkSources(where, d.sources);
  }

  const used = new Set([...rows.flatMap((r) => r.sources), ...dead.flatMap((d) => d.sources)]);
  for (const s of sources) if (!used.has(s.key)) problems.push(`data/sources.json: "${s.key}" is not used by any row`);
  return problems;
}
