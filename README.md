# launch-directories

[![CI](https://github.com/victor-studios/launch-directories/actions/workflows/ci.yml/badge.svg)](https://github.com/victor-studios/launch-directories/actions/workflows/ci.yml)
[![License: MIT and CC BY 4.0](https://img.shields.io/badge/license-MIT%20%2B%20CC%20BY%204.0-blue.svg)](#licence)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/victor-studios/launch-directories/badge)](https://scorecard.dev/viewer/?uri=github.com/victor-studios/launch-directories)

A list of places where you can submit a startup, an app or an AI tool, kept as data. Each row says how you submit, what it costs, whether a CAPTCHA was seen, and when the link was last checked. Where a fact could not be read from the page, the row says `unknown` instead of guessing.

<!-- generated:counts:start -->
**2214 places**, link-checked between 2026-12-14 and 2026-12-22. 113 more are in the [dead list](data/dead.csv).

| List | Places | Free | Free and paid tiers | Paid | Cost not read |
| --- | ---: | ---: | ---: | ---: | ---: |
| [AI tool directories](lists/ai-tools.md) | 640 | 164 | 157 | 94 | 225 |
| [Launch platforms and startup directories](lists/general-startup.md) | 375 | 38 | 53 | 24 | 260 |
| [SaaS and software directories](lists/saas.md) | 101 | 24 | 20 | 6 | 51 |
| [Developer tool directories](lists/dev-tools.md) | 9 | 4 | 0 | 0 | 5 |
| [Mobile app sites](lists/mobile-apps.md) | 212 | 12 | 3 | 6 | 191 |
| [Communities](lists/community.md) | 220 | 190 | 13 | 7 | 10 |
| [News and press](lists/news-press.md) | 154 | 26 | 20 | 40 | 68 |
| [Web directories](lists/web-directory.md) | 99 | 4 | 18 | 10 | 67 |
| [Careers and HR](lists/careers-hr.md) | 197 | 13 | 2 | 4 | 178 |
| [Lifestyle](lists/lifestyle.md) | 168 | 1 | 0 | 0 | 167 |
| [Other](lists/other.md) | 39 | 15 | 3 | 10 | 11 |

Shortcut: [77 places with a free listing, an open form, no account and no CAPTCHA seen](lists/free-open-forms.md).

What the checks could and could not read:

- Link: 1884 alive, 309 blocked by a bot wall or refusal, 21 failing.
- How to submit is known for 1117 places and unknown for 1097.
- Cost is known for 981 and unknown for 1233.
- Whether there is a CAPTCHA is known for 503 and unknown for 1711.
<!-- generated:counts:end -->

## Why another list

Most lists of launch sites are a page of links. You find out which ones are dead, which want $49 and which need an account only after you click through each one. This list records those answers, with the date, and records honestly where it has no answer.

- **One row per place, with fields you can filter.** `method`, `cost`, `captcha`, `status`, `checked_at`.
- **Unknown stays unknown.** Cost is filled in only where a price or the word "free" was on the page. Nothing was estimated.
- **A dead list.** [`data/dead.csv`](data/dead.csv) keeps the places that were found dead, parked or repurposed, with the reason, so they are not added again.
- **Checked every month.** A GitHub Action re-checks every link and opens a pull request with what changed.
- **Every row names its source**, and [SOURCES.md](SOURCES.md) gives the licence of each one.

## Use it

**Read it.** Open a list from the table above.

**Filter it.** [`data/directories.csv`](data/directories.csv) opens in any spreadsheet.

**Depend on it.** The npm package exports the same rows as typed JSON. It is not published to npm yet; the usage will be:

```ts
import { directories, filterDirectories, ATTRIBUTION } from "@victor-studios/launch-directories";

const easy = filterDirectories({
  category: ["ai_tools", "general_startup"],
  method: "web_form_no_account",
  cost: ["free", "freemium"],
  status: "alive",
});

for (const place of easy) console.log(place.name, place.submit_url ?? place.url);
console.log(ATTRIBUTION); // show this credit when you publish the data
```

Plain JSON, with no code: `@victor-studios/launch-directories/directories.json`, `/dead.json` and `/sources.json`.

## Fields

| Field | Values | Meaning |
| --- | --- | --- |
| `id` | text | Stable id made from the host name. |
| `name`, `url` | text | The place and its address. |
| `submit_url` | address or empty | The page where a submission starts, when one was found. |
| `category` | `ai_tools`, `general_startup`, `saas`, `dev_tools`, `mobile_apps`, `community`, `news_press`, `web_directory`, `careers_hr`, `lifestyle`, `other` | What kind of product the place is for. |
| `section` | text | A finer grouping, as the source had it. |
| `method` | `web_form_no_account`, `account_required`, `community_post`, `email`, `github_pr`, `paid_only`, `unknown` | How you get listed. |
| `cost` | `free`, `freemium`, `paid`, `unknown` | What the page showed. `freemium` means a free listing with paid extras. |
| `cost_note` | text | Detail, such as "from $29" or "reciprocal link/badge required". |
| `captcha` | `yes`, `no`, `unknown` | Whether a CAPTCHA widget was on the submit page. |
| `reach` | 1 to 5 or empty | Reach level published by Listaify. Empty for rows from other sources. |
| `status` | `alive`, `blocked`, `failing` | Result of the last link check. |
| `http_status` | number or empty | Status code of the last check. Empty when nothing answered. |
| `checked_at` | date | Day of the last link check. |
| `sources` | keys separated by `;` | Where the row came from. See [SOURCES.md](SOURCES.md). |
| `notes` | text | What the check saw: the link text it followed, rules stated on the page, a review queue, a badge requirement. |

## How far to trust it

Read this before you plan a launch around the numbers.

- **`status` is an automated GET, not a visit.** `alive` means the page answered with content. `blocked` means a bot wall or a refusal answered, so the site exists but its content was not read. `failing` means nothing useful answered; a person has not confirmed that the place is gone.
- **`method`, `cost` and `captcha` were read in October 2026** from the submit page as a script saw it, some of them in a headless browser. They are older than `checked_at`, which only dates the link check. A site can change its price the day after.
- **`captcha: no`** means no CAPTCHA widget was in the page. An invisible challenge can still fire when you submit.
- **`cost: paid`** means prices were shown and no free option was visible. A free tier can exist behind a sign-in.
- **`cost: free`** means the page said so. It says nothing about how long the queue is.
- **Subreddits** are listed as `community_post`. Reddit refuses automated reads, so their rules were not read. Most of them restrict self-promotion: read the sidebar first.
- **News sites** take pitches, not listings. Being in this list does not mean they will write about you.
- A listing can be accepted, ignored or rejected. This list says where the door is, not that it opens.

## How it is kept up to date

`.github/workflows/link-check.yml` runs on the first day of each month. It sends one read-only GET to every address (a second one where the first failed), writes `status`, `http_status` and `checked_at`, regenerates the lists and opens a pull request that says which places started failing. It never submits a form, signs in or posts. A failing place is moved to the dead list by a person, after opening it in a browser, because some sites refuse requests from data centres.

Run it yourself with Node 22.18 or newer, with nothing to install:

```sh
node scripts/check-links.ts --limit 50 --dry-run   # check the 50 rows that were checked longest ago, change nothing
node scripts/check-links.ts --id producthunt-com   # check one row and update it
node scripts/check-links.ts --status failing       # re-check only the rows that are failing now (also alive or blocked)
node scripts/check-links.ts                        # check everything and update the CSV
node scripts/render.ts                             # regenerate lists/ and the tables in the README
node scripts/validate.ts                           # check every rule the data must meet
```

## Other lists, and when to use them instead

Facts below are from each project's own README or data file, read on 2026-12-15.

| | What it is | What it does better | What this list adds |
| --- | --- | --- | --- |
| [alvinunreal/awesome-submitlist](https://github.com/alvinunreal/awesome-submitlist) | 3,538 destinations generated from the Submitlist catalogue. CC0. | Bigger. Has Ahrefs Domain Rating and traffic estimates, dofollow or nofollow, newsletter and subreddit sizes. Synced weekly, and its README says each site was opened by a person. | How to submit (form, account, email, pull request), whether a CAPTCHA was seen, a dated link status on every row, a dead list with reasons, and an npm package. |
| [volodstaimi/Startup-Launch-List](https://github.com/volodstaimi/Startup-Launch-List) | 1,751 directories as JSON and CSV. MIT. | Domain Rating on nearly every row, dofollow or nofollow, and a short description of each site. | Submit method, CAPTCHA, link status with a date, a dead list, explicit `unknown` values. |
| [mmccaff/PlacesToPostYourStartup](https://github.com/mmccaff/PlacesToPostYourStartup) | The original short list of subreddits and websites. CC0. | Short enough to read in one sitting, and long established. | Fields, checks and scale. Its entries are included here, credited. |
| [Listaify](https://listaify.com) | 1,994 places with terms for each, as a site and a CC BY 4.0 data file. | Written-up terms and prices for each place, a reach level, and a site with filters. | A link check you can run yourself, a dead list, and rows from many other sources. 525 rows here started from Listaify's data. |

If backlink strength is what you are choosing by, use awesome-submitlist or Startup-Launch-List: this list has no Domain Rating, no traffic figures and no dofollow field.

## Related

[next-indexing-kit](https://github.com/victor-studios/next-indexing-kit) (make a Next.js site indexable on launch day); [indexnow-action](https://github.com/victor-studios/indexnow-action) (tell search engines about new pages after each deploy).

## Contributing

Add a place, fix a field or report a dead link: see [CONTRIBUTING.md](CONTRIBUTING.md). The short version: edit `data/directories.csv`, run `npm run format` and `npm run validate`, open a pull request, and say how you know what you changed. Do not copy rows from a list that has no licence.

## Licence

- The data (`data/`, `lists/` and the JSON built from them) is under [CC BY 4.0](LICENSE-DATA). Credit: "Data: launch-directories by Victor Studios (CC BY 4.0). Includes data from Listaify, https://listaify.com (CC BY 4.0)."
- The code (`scripts/`, `src/`, `test/`) is under the [MIT licence](LICENSE).
- Sources and the notices they require are in [SOURCES.md](SOURCES.md).

Names and trade marks of the listed places belong to their owners. Being listed is not an endorsement in either direction.

---

Maintained by [Victor Studios](https://github.com/victor-studios). Documentation: [victor-studios.github.io/open-source](https://victor-studios.github.io/open-source/packages/launch-directories).
