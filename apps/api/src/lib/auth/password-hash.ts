import {
  runWithEndpointContext,
  type AuthEndpointContext,
} from "@better-auth/core/context";
import { auth } from "./auth";

// Runs the configured hasher as a sign-up endpoint would, so the haveIBeenPwned wrapper finds its context and still checks the password.
export async function hashCredentialPassword(password: string) {
  const { password: passwordCtx } = await auth.$context;
  const context = { path: "/sign-up/email" } as AuthEndpointContext;
  return runWithEndpointContext(context, () => passwordCtx.hash(password));
}
