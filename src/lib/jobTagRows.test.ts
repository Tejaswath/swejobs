import { describe, expect, it, vi } from "vitest";

import { fetchTagsForJobs, TAG_JOBS_PER_REQUEST } from "@/lib/jobTagRows";

describe("fetchTagsForJobs", () => {
  it("asks for a few jobs at a time and joins the answers", async () => {
    const ids = Array.from({ length: TAG_JOBS_PER_REQUEST * 2 + 5 }, (_, index) => index + 1);
    const fetchBatch = vi.fn(async (batch: number[]) => ({ data: batch.map((job_id) => ({ job_id, tag: "python" })), error: null }));
    const rows = await fetchTagsForJobs(ids, fetchBatch);
    expect(rows).toHaveLength(ids.length);
    expect(fetchBatch).toHaveBeenCalledTimes(3);
  });

  it("asks again in halves when an answer may be cut off at the server's limit", async () => {
    const ids = Array.from({ length: 40 }, (_, index) => index + 1);
    const answer = (batch: number[]) => batch.flatMap((job_id) => Array.from({ length: 30 }, (_, n) => ({ job_id, tag: `t${n}` }))).slice(0, 1000);
    const rows = await fetchTagsForJobs(ids, async (batch) => ({ data: answer(batch), error: null }));
    expect(rows).toHaveLength(40 * 30);
  });

  it("fails when a batch fails, so a half list is never shown as the whole", async () => {
    await expect(fetchTagsForJobs([1], async () => ({ data: null, error: new Error("down") }))).rejects.toThrow("down");
  });
});
