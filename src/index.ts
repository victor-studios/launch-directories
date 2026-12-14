import { dead as deadRows, directories as directoryRows, sources as sourceRows } from "./data.ts";
import type { Directory, DirectoryFilter } from "./types.ts";

export { CAPTCHAS, CATEGORIES, COSTS, METHODS, STATUSES } from "./types.ts";
export type { Captcha, Category, Cost, DeadDirectory, Directory, DirectoryFilter, Method, Source, Status } from "./types.ts";

/** Every place in the list. */
export const directories = directoryRows;
/** Places that were checked and found dead, parked or repurposed. Kept so nobody adds them again. */
export const dead = deadRows;
/** Where the rows came from, with the licence of each source. */
export const sources = sourceRows;

/** The credit to show when you reuse the data (CC BY 4.0). */
export const ATTRIBUTION = "Data: launch-directories by Victor Studios (CC BY 4.0). Includes data from Listaify, https://listaify.com (CC BY 4.0).";

function matches<T>(value: T, wanted: T | readonly T[] | undefined): boolean {
  if (wanted === undefined) return true;
  return Array.isArray(wanted) ? wanted.includes(value) : value === wanted;
}

/** Rows that match every given field. A field may be one value or a list of accepted values. */
export function filterDirectories(filter: DirectoryFilter, rows: readonly Directory[] = directories): Directory[] {
  return rows.filter(
    (row) =>
      matches(row.category, filter.category) &&
      matches(row.method, filter.method) &&
      matches(row.cost, filter.cost) &&
      matches(row.captcha, filter.captcha) &&
      matches(row.status, filter.status) &&
      (filter.source === undefined || row.sources.includes(filter.source)),
  );
}
