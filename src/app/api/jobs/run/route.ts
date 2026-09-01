import { NextResponse } from "next/server";

import { prisma } from "@/lib/db/prisma";
import { processBook } from "@/lib/books/processor";
import { toApiErrorBody } from "@/lib/errors";

/**
 * POST /api/jobs/run
 *
 * Claims and executes a single background job. Designed to be called by:
 * - A cron trigger (Vercel Cron, Trigger.dev)
 * - A manual polling loop from the client
 *
 * Uses optimistic locking: UPDATE ... WHERE status = 'queued' RETURNING
 * so two concurrent runners never take the same job.
 */
export async function POST(request: Request) {
  try {
    // Verify the caller is authorized (job runner secret)
    const authHeader = request.headers.get("authorization");
    const secret = process.env.JOB_RUNNER_SECRET;
    if (!secret || authHeader !== `Bearer ${secret}`) {
      return NextResponse.json(
        { error: { code: "unauthorized", message: "Invalid job runner credentials" } },
        { status: 401 },
      );
    }

    // Claim the next queued job
    const job = await prisma.$queryRaw<
      { id: string; type: string; payload: string }[]
    >`
      UPDATE "Job"
      SET status = 'running', started_at = NOW()
      WHERE id = (
        SELECT id FROM "Job"
        WHERE status = 'queued' AND run_after <= NOW()
        ORDER BY created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, type, payload
    `;

    if (job.length === 0) {
      return NextResponse.json({ ok: true, message: "No jobs to run" });
    }

    const { id: jobId, type, payload } = job[0];
    const parsed = JSON.parse(payload);

    try {
      let result: unknown;

      switch (type) {
        case "process_book":
          result = await processBook(parsed.bookId);
          break;

        default:
          throw new Error(`Unknown job type: ${type}`);
      }

      // Mark as succeeded
      await prisma.job.update({
        where: { id: jobId },
        data: {
          status: "succeeded",
          completedAt: new Date(),
          progress: 100,
        },
      });

      return NextResponse.json({ ok: true, jobId, type, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";

      // Check if we should retry
      const jobRecord = await prisma.job.findUnique({ where: { id: jobId } });
      const shouldRetry = jobRecord && jobRecord.attempts < jobRecord.maxAttempts;

      await prisma.job.update({
        where: { id: jobId },
        data: {
          status: shouldRetry ? "queued" : "failed",
          attempts: { increment: 1 },
          lastError: message,
          runAfter: shouldRetry
            ? new Date(Date.now() + (jobRecord?.attempts ?? 0) * 60_000) // Exponential backoff
            : undefined,
        },
      });

      return NextResponse.json(
        { ok: false, jobId, error: message, retried: shouldRetry },
        { status: shouldRetry ? 200 : 500 },
      );
    }
  } catch (e) {
    const { status, body } = toApiErrorBody(e);
    return NextResponse.json(body, { status });
  }
}
