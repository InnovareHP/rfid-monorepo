import { Module } from "@nestjs/common";
import { AircallCallService } from "./aircall-call.service";
import { AircallPhoneCallService } from "./aircall-phone-call.service";
import { AircallRecordingProcessor } from "./aircall-recording.processor";
import { AircallController } from "./aircall.controller";
import { AircallService } from "./aircall.service";

@Module({
  controllers: [AircallController],
  providers: [
    AircallService,
    AircallCallService,
    AircallPhoneCallService,
    AircallRecordingProcessor,
  ],
  exports: [AircallService],
})
export class AircallModule {}
