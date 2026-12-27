import { describe, expect, it } from "vitest";

import { fetchAllRows, SERVER_PAGE_ROWS } from "./fetchAllRows";

const rows = (count: number) => Array.from({ length: count }, (_, index) => ({ id: index + 1 }));

/** Like the real server: gives back the asked range, never more than 1,000 rows. */
function server(all: Array<{ id: number }>) {
  const asked: Array<[number, number]> = [];
  const page = async (from: number, to: number) => {
    asked.push([from, to]);
    return { data: all.slice(from, Math.min(to + 1, from + 1000)), error: null };
  };
  return { asked, page };
}

describe("fetchAllRows", () => {
  it("asks once when everything fits in one page", async () => {
    const { asked, page } = server(rows(881));
    expect(await fetchAllRows(page)).toHaveLength(881);
    expect(asked).toEqual([[0, 999]]);
  });

  it("keeps going until every row is in, in order", async () => {
    const { asked, page } = server(rows(2300));
    const result = await fetchAllRows(page);
    expect(result.map((row) => row.id)).toEqual(rows(2300).map((row) => row.id));
    expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("shows a row once when an import moves it between two pages", async () => {
    const all = rows(SERVER_PAGE_ROWS);
    const result = await fetchAllRows(async (from) => ({
      data: from === 0 ? all : [{ id: SERVER_PAGE_ROWS }, { id: SERVER_PAGE_ROWS + 1 }],
      error: null,
    }));
    expect(result).toHaveLength(SERVER_PAGE_ROWS + 1);
  });

  it("fails when any page fails, instead of showing a short list as if it were complete", async () => {
    const page = async (from: number) =>
      from === 0 ? { data: rows(SERVER_PAGE_ROWS), error: null } : { data: null, error: { message: "network down" } };
    await expect(fetchAllRows(page)).rejects.toEqual({ message: "network down" });
  });
});
