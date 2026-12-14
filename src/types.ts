/** What kind of place it is. */
export const CATEGORIES = [
  "ai_tools",
  "general_startup",
  "saas",
  "dev_tools",
  "mobile_apps",
  "community",
  "news_press",
  "web_directory",
  "careers_hr",
  "lifestyle",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** How you get listed. `unknown` means the submit page could not be read, not that there is no way in. */
export const METHODS = ["web_form_no_account", "account_required", "community_post", "email", "github_pr", "paid_only", "unknown"] as const;
export type Method = (typeof METHODS)[number];

/** What a listing costs, as far as the page showed. `unknown` is the honest default. */
export const COSTS = ["free", "freemium", "paid", "unknown"] as const;
export type Cost = (typeof COSTS)[number];

/** Whether a CAPTCHA widget was seen on the submit page. */
export const CAPTCHAS = ["yes", "no", "unknown"] as const;
export type Captcha = (typeof CAPTCHAS)[number];

/**
 * Result of the last link check.
 * - `alive`: the page answered with content.
 * - `blocked`: something answered, but a bot wall or a refusal stood in front of the content.
 * - `failing`: no answer, a parked domain, or an error page. A person should look before the row is moved to the dead list.
 */
export const STATUSES = ["alive", "blocked", "failing"] as const;
export type Status = (typeof STATUSES)[number];

export interface Directory {
  /** Stable id made from the host name (and the path, where one host has several rows). */
  id: string;
  name: string;
  url: string;
  /** The page where a submission starts, when one was found. */
  submit_url: string | null;
  category: Category;
  /** Free-text grouping inside the category, as the source list had it. */
  section: string;
  method: Method;
  cost: Cost;
  /** Detail behind `cost`, for example "from $29" or "reciprocal link/badge required". */
  cost_note: string | null;
  captcha: Captcha;
  /** Reach level 1 (small) to 5 (large) as published by Listaify. Null for every row that did not come from Listaify. */
  reach: 1 | 2 | 3 | 4 | 5 | null;
  status: Status;
  /** HTTP status of the last link check; null when there was no response. */
  http_status: number | null;
  /** Date of the last link check, YYYY-MM-DD. */
  checked_at: string;
  /** Keys from `sources`: where the row came from. */
  sources: string[];
  notes: string;
}

export interface DeadDirectory {
  name: string;
  url: string;
  http_status: number | null;
  reason: string;
  checked_at: string;
  sources: string[];
}

export interface Source {
  /** The key used in a row's `sources`. */
  key: string;
  name: string;
  url: string;
  /** SPDX id of the licence the source is published under, or "own" for our own research. */
  licence: string;
  /** Copyright line to keep with the data, where the licence asks for one. */
  copyright: string | null;
  /** Credit line to show, where the licence asks for attribution. */
  attribution: string | null;
}

export interface DirectoryFilter {
  category?: Category | readonly Category[];
  method?: Method | readonly Method[];
  cost?: Cost | readonly Cost[];
  captcha?: Captcha | readonly Captcha[];
  status?: Status | readonly Status[];
  /** Keep rows that list this source key. */
  source?: string;
}
