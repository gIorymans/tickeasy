export type ExportPollOutcome = "COMPLETED" | "FAILED" | "TIMEOUT";

export interface ExportPollOptions<TJob> {
  read: () => Promise<TJob>;
  statusOf: (job: TJob) => string;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  intervalMs: number;
  timeoutMs: number;
}

export interface ExportPollResult<TJob> {
  outcome: ExportPollOutcome;
  job: TJob | null;
}

export async function pollExport<TJob>(options: ExportPollOptions<TJob>): Promise<ExportPollResult<TJob>> {
  const deadline = options.now() + options.timeoutMs;
  for (;;) {
    const job = await options.read();
    const status = options.statusOf(job);
    if (status === "COMPLETED") return { outcome: "COMPLETED", job };
    if (status === "FAILED") return { outcome: "FAILED", job };
    if (options.now() >= deadline) return { outcome: "TIMEOUT", job };
    await options.sleep(options.intervalMs);
  }
}
