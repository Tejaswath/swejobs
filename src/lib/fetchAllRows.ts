/** The server never returns more than this many rows for one request. */
export const SERVER_PAGE_ROWS = 1000;
// A stop in case something goes wrong; far above the worker's own limit on open ads.
const MAX_PAGES = 10;

type Page<Row> = PromiseLike<{ data: Row[] | null; error: unknown }>;

/**
 * Reads every row of a list, 1,000 at a time. `fetchPage` must build a fresh query for each range and
 * sort by something unique last (such as id), so a row can't fall between two pages.
 */
export async function fetchAllRows<Row extends { id: number | string }>(
  fetchPage: (from: number, to: number) => Page<Row>,
): Promise<Row[]> {
  const byId = new Map<Row["id"], Row>();
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * SERVER_PAGE_ROWS;
    const { data, error } = await fetchPage(from, from + SERVER_PAGE_ROWS - 1);
    if (error) throw error;
    const rows = data ?? [];
    for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
    if (rows.length < SERVER_PAGE_ROWS) break;
  }
  return [...byId.values()];
}
