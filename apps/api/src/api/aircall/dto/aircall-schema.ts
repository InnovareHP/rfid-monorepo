import { createZodDto } from "nestjs-zod";
import {
  ConnectAircallSchema,
  DecideCallSchema,
  LinkAircallUserSchema,
  MatchCallSchema,
} from "./aircall.dto";

export class ConnectAircallDto extends createZodDto(ConnectAircallSchema) {}
export class LinkAircallUserDto extends createZodDto(LinkAircallUserSchema) {}
export class DecideCallDto extends createZodDto(DecideCallSchema) {}
export class MatchCallDto extends createZodDto(MatchCallSchema) {}
