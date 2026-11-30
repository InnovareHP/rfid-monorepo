import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Job } from "bullmq";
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
    await this.calls.process(job.data.callLogId, isLastAttempt);
  }
}
