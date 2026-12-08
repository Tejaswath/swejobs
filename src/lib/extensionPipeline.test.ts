import { describe, expect, it } from "vitest";

import { findSweJobsJobByUrl, pipelineBannerText, saveForLater } from "@/lib/extensionPipeline";

function fakeClient(result: { data: unknown; error: unknown }) {
  const calls: Array<[string, unknown[]]> = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["select", "in", "eq", "limit", "upsert"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return builder;
    };
  }
  builder.maybeSingle = () => Promise.resolve(result);
  builder.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve);
  return {
    calls,
    client: {
      from: (table: string) => {
        calls.push(["from", [table]]);
        return builder;
      },
    },
  };
}

describe("pipelineBannerText", () => {
  it("says where the role already is", () => {
    expect(pipelineBannerText({ status: "interviewing", applied_at: "2026-12-03T10:00:00Z" })).toBe(
      "Already in your pipeline · Interviewing · 3 Dec",
    );
    expect(pipelineBannerText({ status: "applied" })).toBe("Already in your pipeline · Applied");
  });
});

describe("findSweJobsJobByUrl", () => {
  it("looks up active SweJobs roles by URL variants", async () => {
    const { client, calls } = fakeClient({ data: { id: 42, headline: "Backend Engineer" }, error: null });
    const job = await findSweJobsJobByUrl(client, "https://jobs.lever.co/spotify/abc?lever-source=x");
    expect(job).toEqual({ id: 42, headline: "Backend Engineer" });
    expect(calls).toContainEqual(["from", ["jobs"]]);
    expect(calls).toContainEqual(["eq", ["is_active", true]]);
    const inCall = calls.find(([name]) => name === "in");
    expect(inCall?.[1][0]).toBe("source_url");
  });

  it("returns null for an empty URL without querying", async () => {
    const { client, calls } = fakeClient({ data: null, error: null });
    expect(await findSweJobsJobByUrl(client, "  ")).toBeNull();
    expect(calls).toHaveLength(0);
  });
});

describe("saveForLater", () => {
  it("saves the role to tracked jobs without touching notes", async () => {
    const { client, calls } = fakeClient({ data: null, error: null });
    await saveForLater(client, "user-1", 42);
    expect(calls).toContainEqual(["from", ["tracked_jobs"]]);
    expect(calls).toContainEqual(["upsert", [{ user_id: "user-1", job_id: 42, status: "saved" }, { onConflict: "user_id,job_id" }]]);
  });

  it("surfaces errors", async () => {
    const { client } = fakeClient({ data: null, error: { message: "nope" } });
    await expect(saveForLater(client, "user-1", 42)).rejects.toEqual({ message: "nope" });
  });
});
