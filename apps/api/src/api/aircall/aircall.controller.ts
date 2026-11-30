import { isOrgAdmin } from "@dashboard/shared";
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Put,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, Session } from "@thallesp/nestjs-better-auth";
import { EntitlementGuard } from "../../guard/entitlement/entitlement.guard";
import { HipaaGuard } from "../../guard/hipaa/hipaa.guard";
import {
  PermissionGuard,
  RequirePermission,
} from "../../guard/permission/permission.guard";
import { SubscriptionGuard } from "../../guard/subscription/subscription.guard";
import { AircallService } from "./aircall.service";
import { ConnectAircallDto, LinkAircallUserDto } from "./dto/aircall-schema";

@Controller("aircall")
@UseGuards(
  AuthGuard,
  SubscriptionGuard,
  PermissionGuard,
  EntitlementGuard,
  HipaaGuard
)
export class AircallController {
  constructor(private readonly aircallService: AircallService) {}

  private actor(session: MemberSession) {
    return {
      userId: session.session.userId,
      orgId: session.session.activeOrganizationId,
      role: session.session.memberRole,
    };
  }

  private assertAdmin(session: MemberSession) {
    if (!isOrgAdmin(session.session.memberRole)) {
      throw new ForbiddenException(
        "Only an organization owner or admin can manage Aircall"
      );
    }
  }

  @RequirePermission({ outreach: ["read"] })
  @Get("integration")
  status(@Session() session: MemberSession) {
    return this.aircallService.status(session.session.activeOrganizationId);
  }

  @RequirePermission({ field: ["configure"] })
  @Put("integration")
  connect(@Body() dto: ConnectAircallDto, @Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.connect(dto, this.actor(session));
  }

  @RequirePermission({ field: ["configure"] })
  @Delete("integration")
  disconnect(@Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.disconnect(this.actor(session));
  }

  @RequirePermission({ field: ["configure"] })
  @Get("users")
  users(@Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.listUsers(session.session.activeOrganizationId);
  }

  @RequirePermission({ field: ["configure"] })
  @Put("links")
  link(@Body() dto: LinkAircallUserDto, @Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.setLink(
      dto.userId,
      dto.aircallUserId,
      this.actor(session)
    );
  }

  @RequirePermission({ outreach: ["read"] })
  @Get("me")
  me(@Session() session: MemberSession) {
    return this.aircallService.me(
      session.session.activeOrganizationId,
      session.session.userId
    );
  }
}
