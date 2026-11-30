import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { QUEUE_NAMES } from "../../lib/queue/queue.constants";
import { AircallCallService } from "./aircall-call.service";
import { AircallRecordingProcessor } from "./aircall-recording.processor";
import { AircallController } from "./aircall.controller";
import { AircallService } from "./aircall.service";

@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_NAMES.AIRCALL_RECORDING })],
  controllers: [AircallController],
  providers: [AircallService, AircallCallService, AircallRecordingProcessor],
  exports: [AircallService],
})
export class AircallModule {}
