import { z } from "zod";

export const ConnectAircallSchema = z.object({
  apiId: z.string().trim().min(1, "API ID is required"),
  apiToken: z.string().trim().min(1, "API token is required"),
});

export const LinkAircallUserSchema = z.object({
  userId: z.string().min(1),
  aircallUserId: z.number().int().positive().nullable(),
});
