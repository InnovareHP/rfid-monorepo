import { createZodDto } from "nestjs-zod";
import {
  ConnectAircallSchema,
  DecideCallSchema,
  LinkAircallUserSchema,
  MatchCallSchema,
  PhoneCallDecisionSchema,
  StartPhoneCallSchema,
} from "./aircall.dto";

export class ConnectAircallDto extends createZodDto(ConnectAircallSchema) {}
export class LinkAircallUserDto extends createZodDto(LinkAircallUserSchema) {}
export class DecideCallDto extends createZodDto(DecideCallSchema) {}
export class MatchCallDto extends createZodDto(MatchCallSchema) {}
export class StartPhoneCallDto extends createZodDto(StartPhoneCallSchema) {}
export class PhoneCallDecisionDto extends createZodDto(
  PhoneCallDecisionSchema
) {}
