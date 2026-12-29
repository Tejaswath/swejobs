import { SERVER_PAGE_ROWS } from "@/lib/fetchAllRows";

export type JobTagRow = { job_id: number; tag: string };
type Batch = PromiseLike<{ data: JobTagRow[] | null; error: unknown }>;

export const TAG_JOBS_PER_REQUEST = 100;

/**
 * Tags of many jobs. One request for the whole list silently stopped at 1,000 rows, which left two thirds of
 * the jobs without skills and ranked them as if the CV didn't match. An answer as long as that limit may be
 * cut off, so its jobs are asked for again in halves.
 */
export async function fetchTagsForJobs(jobIds: readonly number[], fetchBatch: (ids: number[]) => Batch): Promise<JobTagRow[]> {
  const read = async (ids: number[]): Promise<JobTagRow[]> => {
    const { data, error } = await fetchBatch(ids);
    if (error) throw error;
    const rows = data ?? [];
    if (rows.length < SERVER_PAGE_ROWS || ids.length <= 1) return rows;
    const middle = Math.ceil(ids.length / 2);
    return (await Promise.all([read(ids.slice(0, middle)), read(ids.slice(middle))])).flat();
  };
  const batches: number[][] = [];
  for (let start = 0; start < jobIds.length; start += TAG_JOBS_PER_REQUEST) {
    batches.push(jobIds.slice(start, start + TAG_JOBS_PER_REQUEST));
  }
  return (await Promise.all(batches.map(read))).flat();
}
