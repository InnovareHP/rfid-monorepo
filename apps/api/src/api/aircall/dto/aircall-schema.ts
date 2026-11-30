import { createZodDto } from "nestjs-zod";
import { ConnectAircallSchema, LinkAircallUserSchema } from "./aircall.dto";

export class ConnectAircallDto extends createZodDto(ConnectAircallSchema) {}
export class LinkAircallUserDto extends createZodDto(LinkAircallUserSchema) {}
