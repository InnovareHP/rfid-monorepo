import { Processor, WorkerHost } from "@nestjs/bullmq";
import { DelayedError, Job, UnrecoverableError } from "bullmq";
import { prisma } from "../../lib/prisma/prisma";
import { runUnscoped, runWithTenant } from "../../lib/prisma/tenant-context";
import { QUEUE_NAMES } from "../../lib/queue/queue.constants";
import { type CallProcessJob } from "./aircall-call.constants";
import { AircallCallService } from "./aircall-call.service";

const FIRST_CHECK_DELAY_MS = 30_000;
const MAX_CHECK_DELAY_MS = 15 * 60 * 1000;

@Processor(QUEUE_NAMES.AIRCALL_RECORDING)
export class AircallRecordingProcessor extends WorkerHost {
  constructor(private readonly calls: AircallCallService) {
    super();
  }

  async process(job: Job<CallProcessJob>, token?: string) {
    // A worker has no request, so the tenant comes from the call log the job names.
    const callLog = await runUnscoped(() =>
      prisma.callLog.findUnique({
        where: { id: job.data.callLogId },
        select: { organizationId: true },
      })
    );
    if (!callLog) return;

    return runWithTenant(callLog.organizationId, () => this.handle(job, token));
  }

  private async handle(job: Job<CallProcessJob>, token?: string) {
    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    try {
      const notReady = await this.calls.process(job.data.callLogId);
      if (!notReady) return;

      // Waiting is not a failure: the job goes back to delayed without using an attempt.
      const checks = (job.data.checks ?? 0) + 1;
      const delay = Math.min(
        FIRST_CHECK_DELAY_MS * 2 ** (checks - 1),
        MAX_CHECK_DELAY_MS
      );
      await job.log(`Check ${checks}: waiting for ${notReady.waitingFor}`);
      await job.updateData({ ...job.data, checks });
      await job.moveToDelayed(Date.now() + delay, token);
      throw new DelayedError();
    } catch (error) {
      // Out of retries on an Aircall or S3 error, so the activity must stop saying it is saving.
      if (
        isLastAttempt &&
        !(error instanceof UnrecoverableError) &&
        !(error instanceof DelayedError)
      ) {
        await this.calls.markFailed(job.data.callLogId);
      }
      throw error;
    }
  }
}
