import { z } from "zod";

export const ConnectAircallSchema = z.object({
  apiId: z.string().trim().min(1, "API ID is required"),
  apiToken: z.string().trim().min(1, "API token is required"),
});

export const LinkAircallUserSchema = z.object({
  userId: z.string().min(1),
  aircallUserId: z.number().int().positive().nullable(),
});

export const DecideCallSchema = z.object({
  recordId: z.string().min(1),
  consent: z.enum(["GRANTED", "DECLINED"]).nullable(),
});

export const StartPhoneCallSchema = z.object({
  recordId: z.string().min(1),
  phone: z.string().min(1),
});

export const PhoneCallDecisionSchema = z.object({
  consent: z.enum(["GRANTED", "DECLINED"]).nullable(),
});

export const MatchCallSchema = z.object({
  phone: z.string().min(1),
});
