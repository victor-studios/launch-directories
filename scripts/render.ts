#!/usr/bin/env node
/**
 * Puts data/directories.csv in its fixed order and writes everything that is derived from the data:
 * lists/*.md, and the generated blocks in README.md and SOURCES.md.
 *
 *   node scripts/render.ts           write the files
 *   node scripts/render.ts --check   change nothing; exit 1 when a file is out of date
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { CATEGORIES } from "../src/types.ts";
import type { Category, DeadDirectory, Directory, Source } from "../src/types.ts";
import { ROOT, directoriesToCsv, readDead, readDirectories, readSources, sortDirectories } from "./data.ts";

export const TITLES: Record<Category, [title: string, blurb: string]> = {
  ai_tools: ["AI tool directories", "Directories and catalogues that list AI products, agents and models."],
  general_startup: ["Launch platforms and startup directories", "Product Hunt-style launch sites and general startup listings."],
  saas: ["SaaS and software directories", "Software catalogues, review sites and SaaS marketplaces."],
  dev_tools: ["Developer tool directories", "Places that list tools made for developers."],
  mobile_apps: ["Mobile app sites", "App review sites, app directories and app marketing blogs."],
  community: ["Communities", "Subreddits, forums, Fediverse instances and chat servers. Read the rules before you post."],
  news_press: ["News and press", "Publications and newsletters that take tips or pitches. These are editorial, not listings."],
  web_directory: ["Web directories", "General website directories."],
  careers_hr: ["Careers and HR", "Sites for job, hiring and HR products."],
  lifestyle: ["Lifestyle", "Sites for wellness, journaling, productivity and similar consumer products."],
  other: ["Other", "Marketplaces and app stores that fit nowhere else."],
};

const METHOD: Record<Directory["method"], string> = {
  web_form_no_account: "form, no account",
  account_required: "account",
  community_post: "post",
  email: "email",
  github_pr: "pull request",
  paid_only: "paid only",
  unknown: "?",
};

export const esc = (text: string) => text.replaceAll("\\", "\\\\").replaceAll("|", "\\|").replaceAll("[", "\\[").replaceAll("]", "\\]").replaceAll("<", "&lt;").replaceAll("\n", " ");
export const link = (url: string) => url.replaceAll(" ", "%20").replaceAll("(", "%28").replaceAll(")", "%29").replaceAll("|", "%7C");

function cost(r: Directory): string {
  if (r.cost === "unknown") return "?";
  return r.cost_note ? `${r.cost} (${esc(r.cost_note)})` : r.cost;
}

function table(rows: readonly Directory[]): string[] {
  return [
    "| Place | Submit | How | Cost | CAPTCHA | Link | Checked |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => `| [${esc(r.name)}](${link(r.url)}) | ${r.submit_url ? `[page](${link(r.submit_url)})` : ""} | ${METHOD[r.method]} | ${cost(r)} | ${r.captcha === "unknown" ? "?" : r.captcha} | ${r.status} | ${r.checked_at} |`),
  ];
}

const KEY = "`?` means it could not be read from the page, not that it is free or absent. **Link** is the result of the last automated check: `alive`, `blocked` (a bot wall or refusal answered) or `failing` (nothing useful answered; a person has not confirmed it yet).";

function listFile(title: string, blurb: string, rows: readonly Directory[]): string {
  return [`# ${title}`, "", `${blurb} ${rows.length} places.`, "", KEY, "", "Generated from [`data/directories.csv`](../data/directories.csv) by `npm run format`. Edit the CSV, not this file.", "", ...table(rows), ""].join("\n");
}

export function isFreeOpenForm(r: Directory): boolean {
  return r.method === "web_form_no_account" && r.cost === "free" && r.captcha === "no" && r.status !== "failing";
}

function countsBlock(rows: readonly Directory[], dead: readonly DeadDirectory[]): string {
  const dates = rows.map((r) => r.checked_at).sort();
  const n = (test: (r: Directory) => boolean) => rows.filter(test).length;
  return [
    `**${rows.length} places**, link-checked ${dates[0] === dates.at(-1) ? `on ${dates[0]}` : `between ${dates[0]} and ${dates.at(-1)}`}. ${dead.length} more are in the [dead list](data/dead.csv).`,
    "",
    "| List | Places | Free | Free and paid tiers | Paid | Cost not read |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    ...CATEGORIES.map((c) => {
      const of = rows.filter((r) => r.category === c);
      const k = (cost: Directory["cost"]) => of.filter((r) => r.cost === cost).length;
      return `| [${TITLES[c][0]}](lists/${c.replaceAll("_", "-")}.md) | ${of.length} | ${k("free")} | ${k("freemium")} | ${k("paid")} | ${k("unknown")} |`;
    }),
    "",
    `Shortcut: [${n(isFreeOpenForm)} places with a free listing, an open form, no account and no CAPTCHA seen](lists/free-open-forms.md).`,
    "",
    "What the checks could and could not read:",
    "",
    `- Link: ${n((r) => r.status === "alive")} alive, ${n((r) => r.status === "blocked")} blocked by a bot wall or refusal, ${n((r) => r.status === "failing")} failing.`,
    `- How to submit is known for ${n((r) => r.method !== "unknown")} places and unknown for ${n((r) => r.method === "unknown")}.`,
    `- Cost is known for ${n((r) => r.cost !== "unknown")} and unknown for ${n((r) => r.cost === "unknown")}.`,
    `- Whether there is a CAPTCHA is known for ${n((r) => r.captcha !== "unknown")} and unknown for ${n((r) => r.captcha === "unknown")}.`,
  ].join("\n");
}

function sourcesBlock(rows: readonly Directory[], dead: readonly DeadDirectory[], sources: readonly Source[]): string {
  const uses = (key: string) => rows.filter((r) => r.sources.includes(key)).length + dead.filter((d) => d.sources.includes(key)).length;
  return [
    "| Source | Licence | Rows that list it | Notice to keep |",
    "| --- | --- | ---: | --- |",
    ...sources.map((s) => `| [${esc(s.name)}](${s.url}) (\`${s.key}\`) | ${s.licence === "own" ? "ours, CC BY 4.0" : s.licence} | ${uses(s.key)} | ${esc(s.attribution ?? s.copyright ?? "")} |`),
  ].join("\n");
}

/** Replaces what stands between `<!-- generated:name:start -->` and `<!-- generated:name:end -->`. */
export function fill(text: string, name: string, block: string): string {
  const start = `<!-- generated:${name}:start -->`;
  const end = `<!-- generated:${name}:end -->`;
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a === -1 || b === -1 || b < a) throw new Error(`Markers for "${name}" not found`);
  return `${text.slice(0, a + start.length)}\n${block}\n${text.slice(b)}`;
}

/** Every derived file and what it should hold, keyed by path from the repository root. */
export function render(input: readonly Directory[], dead: readonly DeadDirectory[], sources: readonly Source[], readme: string, sourcesMd: string): Map<string, string> {
  const rows = sortDirectories(input);
  const files = new Map<string, string>();
  files.set("data/directories.csv", directoriesToCsv(rows));
  for (const c of CATEGORIES) {
    files.set(
      `lists/${c.replaceAll("_", "-")}.md`,
      listFile(
        TITLES[c][0],
        TITLES[c][1],
        rows.filter((r) => r.category === c),
      ),
    );
  }
  files.set(
    "lists/free-open-forms.md",
    listFile("Free, open form, no account, no CAPTCHA seen", "Places where the submit page showed a free listing and an open form with no sign-in and no CAPTCHA widget. An invisible challenge can still appear when you submit.", rows.filter(isFreeOpenForm)),
  );
  files.set("README.md", fill(readme, "counts", countsBlock(rows, dead)));
  files.set("SOURCES.md", fill(sourcesMd, "sources", sourcesBlock(rows, dead, sources)));
  return files;
}

function main(): void {
  const read = (path: string) => readFileSync(new URL(path, ROOT), "utf8");
  const files = render(readDirectories(), readDead(), readSources(), read("README.md"), read("SOURCES.md"));
  const check = process.argv.includes("--check");
  const stale: string[] = [];
  mkdirSync(new URL("lists/", ROOT), { recursive: true });
  for (const [path, text] of files) {
    const url = new URL(path, ROOT);
    if (existsSync(url) && readFileSync(url, "utf8") === text) continue;
    stale.push(path);
    if (!check) writeFileSync(url, text);
  }
  for (const name of readdirSync(new URL("lists/", ROOT))) {
    if (files.has(`lists/${name}`)) continue;
    stale.push(`lists/${name} (not generated any more)`);
    if (!check) rmSync(new URL(`lists/${name}`, ROOT));
  }
  if (check && stale.length > 0) {
    console.error(`Out of date: ${stale.join(", ")}\nRun "npm run format" and commit the result.`);
    process.exit(1);
  }
  console.log(check ? "Derived files are up to date." : stale.length > 0 ? `Wrote ${stale.join(", ")}` : "Nothing to change.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
