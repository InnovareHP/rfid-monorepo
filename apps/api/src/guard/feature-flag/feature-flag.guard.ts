import type { OrgFeatureFlag } from "@dashboard/shared";
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { prisma } from "../../lib/prisma/prisma";
import { runUnscoped } from "../../lib/prisma/tenant-context";

const FLAG_KEY = "required_feature_flag";

export const RequireFeatureFlag = (flag: OrgFeatureFlag) =>
  SetMetadata(FLAG_KEY, flag);

// Organization has no organizationId column, so the tenant extension cannot scope this read.
export const orgHasFeatureFlag = async (
  organizationId: string,
  flag: OrgFeatureFlag
) => {
  const organization = await runUnscoped(() =>
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { featureFlags: true },
    })
  );
  return Boolean(organization?.featureFlags.includes(flag));
};

@Injectable()
export class FeatureFlagGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext) {
    const flag = this.reflector.getAllAndOverride<OrgFeatureFlag>(FLAG_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!flag) return true;

    const organizationId: string | undefined = context
      .switchToHttp()
      .getRequest().session?.session?.activeOrganizationId;
    if (!organizationId || !(await orgHasFeatureFlag(organizationId, flag))) {
      throw new ForbiddenException(
        "This feature is not enabled for your organization"
      );
    }
    return true;
  }
}
