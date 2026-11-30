import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AuditService } from "../../lib/audit/audit.service";
import {
  listAircallNumbers,
  listAircallUsers,
  parseCredentials,
  pingAircall,
  serializeCredentials,
  type AircallCredentials,
} from "../../lib/aircall/aircall";
import { orgHasFeatureFlag } from "../../guard/feature-flag/feature-flag.guard";
import { prisma } from "../../lib/prisma/prisma";

export const AIRCALL_PROVIDER = "aircall";

interface Actor {
  userId: string;
  orgId: string;
  role: string;
}

@Injectable()
export class AircallService {
  constructor(private readonly audit: AuditService) {}

  // apiKey is encrypted at rest; the Prisma extension decrypts on read.
  async credentials(orgId: string) {
    const integration = await prisma.orgIntegration.findUnique({
      where: {
        organizationId_provider: {
          organizationId: orgId,
          provider: AIRCALL_PROVIDER,
        },
      },
      select: { apiKey: true },
    });
    return integration ? parseCredentials(integration.apiKey) : null;
  }

  private async requireCredentials(orgId: string) {
    const credentials = await this.credentials(orgId);
    if (!credentials) throw new NotFoundException("Aircall is not connected");
    return credentials;
  }

  private auditAction(actor: Actor, action: string, resourceId: string) {
    return this.audit.record({
      actorUserId: actor.userId,
      actorOrgId: actor.orgId,
      actorRole: actor.role,
      action,
      resourceType: "OrgIntegration",
      resourceId,
    });
  }

  // Disabling the flag hides the integration without deleting its credentials.
  async status(orgId: string) {
    const [enabled, credentials] = await Promise.all([
      orgHasFeatureFlag(orgId, "aircall"),
      this.credentials(orgId),
    ]);
    return {
      enabled,
      connected: enabled && Boolean(credentials),
      apiIdLast4: credentials ? credentials.apiId.slice(-4) : null,
    };
  }

  async connect(credentials: AircallCredentials, actor: Actor) {
    await pingAircall(credentials);
    const apiKey = serializeCredentials(credentials);

    await prisma.orgIntegration.upsert({
      where: {
        organizationId_provider: {
          organizationId: actor.orgId,
          provider: AIRCALL_PROVIDER,
        },
      },
      create: {
        organizationId: actor.orgId,
        provider: AIRCALL_PROVIDER,
        apiKey,
      },
      update: { apiKey },
    });

    await this.auditAction(actor, "integration.connect", AIRCALL_PROVIDER);
    return this.status(actor.orgId);
  }

  // Links belong to one Aircall account, so they go with the connection.
  async disconnect(actor: Actor) {
    await prisma.$transaction([
      prisma.aircallUserLink.deleteMany({
        where: { organizationId: actor.orgId },
      }),
      prisma.orgIntegration.deleteMany({
        where: { organizationId: actor.orgId, provider: AIRCALL_PROVIDER },
      }),
    ]);

    await this.auditAction(actor, "integration.disconnect", AIRCALL_PROVIDER);
    return { connected: false };
  }

  async listUsers(orgId: string) {
    const credentials = await this.requireCredentials(orgId);
    const [aircallUsers, numbers, members, links] = await Promise.all([
      listAircallUsers(credentials),
      listAircallNumbers(credentials),
      prisma.member.findMany({
        where: { organizationId: orgId },
        select: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: "asc" },
      }),
      prisma.aircallUserLink.findMany({
        where: { organizationId: orgId },
        select: { userId: true, aircallUserId: true },
      }),
    ]);

    return {
      aircallUsers: aircallUsers.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        numbers: numbers
          .filter((number) => number.users?.some((u) => u.id === user.id))
          .map((number) => ({
            id: number.id,
            name: number.name,
            digits: number.digits,
            recording: number.live_recording_activated,
          })),
      })),
      members: members.map(({ user }) => ({
        ...user,
        aircallUserId:
          links.find((link) => link.userId === user.id)?.aircallUserId ?? null,
      })),
    };
  }

  async setLink(userId: string, aircallUserId: number | null, actor: Actor) {
    const member = await prisma.member.findFirst({
      where: { organizationId: actor.orgId, userId },
      select: { id: true },
    });
    if (!member) throw new NotFoundException("Member not found");

    if (aircallUserId === null) {
      await prisma.aircallUserLink.deleteMany({
        where: { organizationId: actor.orgId, userId },
      });
    } else {
      const aircallUsers = await listAircallUsers(
        await this.requireCredentials(actor.orgId)
      );
      if (!aircallUsers.some((user) => user.id === aircallUserId)) {
        throw new BadRequestException("Aircall user not found in this account");
      }

      // One Aircall user per member, so a reassignment frees the previous holder.
      await prisma.$transaction([
        prisma.aircallUserLink.deleteMany({
          where: { organizationId: actor.orgId, aircallUserId },
        }),
        prisma.aircallUserLink.upsert({
          where: {
            organizationId_userId: { organizationId: actor.orgId, userId },
          },
          create: { organizationId: actor.orgId, userId, aircallUserId },
          update: { aircallUserId },
        }),
      ]);
    }

    await this.auditAction(actor, "integration.aircall_link", userId);
    return { userId, aircallUserId };
  }

  // Drives whether the dialer renders for the signed-in member.
  async me(orgId: string, userId: string) {
    const [status, link] = await Promise.all([
      this.status(orgId),
      prisma.aircallUserLink.findUnique({
        where: { organizationId_userId: { organizationId: orgId, userId } },
        select: { aircallUserId: true },
      }),
    ]);
    return {
      enabled: status.enabled,
      connected: status.connected,
      aircallUserId: status.connected ? (link?.aircallUserId ?? null) : null,
    };
  }
}
