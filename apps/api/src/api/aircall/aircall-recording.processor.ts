import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job, UnrecoverableError } from "bullmq";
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
