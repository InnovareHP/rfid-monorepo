import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job, UnrecoverableError } from "bullmq";
import { prisma } from "../../lib/prisma/prisma";
import { runUnscoped, runWithTenant } from "../../lib/prisma/tenant-context";
import { QUEUE_NAMES } from "../../lib/queue/queue.constants";
import {
  AircallCallService,
  type CallProcessJob,
} from "./aircall-call.service";

@Processor(QUEUE_NAMES.AIRCALL_RECORDING)
export class AircallRecordingProcessor extends WorkerHost {
  constructor(private readonly calls: AircallCallService) {
    super();
  }

  async process(job: Job<CallProcessJob>) {
    // A worker has no request, so the tenant comes from the call log the job names.
    const callLog = await runUnscoped(() =>
      prisma.callLog.findUnique({
        where: { id: job.data.callLogId },
        select: { organizationId: true },
      })
    );
    if (!callLog) return;

    return runWithTenant(callLog.organizationId, () => this.handle(job));
  }

  private async handle(job: Job<CallProcessJob>) {
    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    try {
      await this.calls.process(job.data.callLogId, isLastAttempt);
    } catch (error) {
      // Out of retries on an Aircall or S3 error, so the activity must stop saying it is saving.
      if (isLastAttempt && !(error instanceof UnrecoverableError)) {
        await this.calls.markFailed(job.data.callLogId);
      }
      throw error;
    }
  }
}
