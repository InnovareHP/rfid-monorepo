import { isOrgAdmin } from "@dashboard/shared";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Query,
  Redirect,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard, Session } from "@thallesp/nestjs-better-auth";
import { EntitlementGuard } from "../../guard/entitlement/entitlement.guard";
import {
  FeatureFlagGuard,
  RequireFeatureFlag,
} from "../../guard/feature-flag/feature-flag.guard";
import { HipaaGuard } from "../../guard/hipaa/hipaa.guard";
import {
  PermissionGuard,
  RequirePermission,
} from "../../guard/permission/permission.guard";
import { SubscriptionGuard } from "../../guard/subscription/subscription.guard";
import { AircallCallService } from "./aircall-call.service";
import { AircallPhoneCallService } from "./aircall-phone-call.service";
import { AircallService } from "./aircall.service";
import {
  ConnectAircallDto,
  DecideCallDto,
  LinkAircallUserDto,
  MatchCallDto,
  PhoneCallDecisionDto,
  StartPhoneCallDto,
} from "./dto/aircall-schema";

@Controller("aircall")
@UseGuards(
  AuthGuard,
  SubscriptionGuard,
  PermissionGuard,
  EntitlementGuard,
  HipaaGuard,
  FeatureFlagGuard
)
export class AircallController {
  constructor(
    private readonly aircallService: AircallService,
    private readonly callService: AircallCallService,
    private readonly phoneCallService: AircallPhoneCallService
  ) {}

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
  @RequireFeatureFlag("aircall")
  @Put("integration")
  connect(@Body() dto: ConnectAircallDto, @Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.connect(dto, this.actor(session));
  }

  @RequirePermission({ field: ["configure"] })
  @RequireFeatureFlag("aircall")
  @Delete("integration")
  disconnect(@Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.disconnect(this.actor(session));
  }

  @RequirePermission({ field: ["configure"] })
  @RequireFeatureFlag("aircall")
  @Get("users")
  users(@Session() session: MemberSession) {
    this.assertAdmin(session);
    return this.aircallService.listUsers(session.session.activeOrganizationId);
  }

  @RequirePermission({ field: ["configure"] })
  @RequireFeatureFlag("aircall")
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

  @RequirePermission({ outreach: ["read"] })
  @RequireFeatureFlag("aircall")
  @Get("match")
  match(@Query() query: MatchCallDto, @Session() session: MemberSession) {
    return this.callService.matchRecords(
      session.session.activeOrganizationId,
      query.phone
    );
  }

  @RequirePermission({ outreach: ["create"] })
  @RequireFeatureFlag("aircall")
  @Post("calls/:callId")
  decide(
    @Param("callId") callId: string,
    @Body() dto: DecideCallDto,
    @Session() session: MemberSession
  ) {
    if (!/^\d{1,18}$/.test(callId)) {
      throw new BadRequestException(`Invalid Aircall call id: ${callId}`);
    }
    return this.callService.decide(
      BigInt(callId),
      dto.recordId,
      dto.consent,
      this.actor(session)
    );
  }

  @RequirePermission({ outreach: ["read"] })
  @RequireFeatureFlag("aircall")
  @Get("activities/:activityId/recording")
  @Redirect()
  async recording(
    @Param("activityId") activityId: string,
    @Session() session: MemberSession
  ) {
    const url = await this.callService.recordingUrl(
      activityId,
      this.actor(session)
    );
    return { url, statusCode: 302 };
  }

  @RequirePermission({ outreach: ["create"] })
  @RequireFeatureFlag("aircall")
  @Post("phone-calls")
  startPhoneCall(
    @Body() dto: StartPhoneCallDto,
    @Session() session: MemberSession
  ) {
    return this.phoneCallService.start(
      dto.recordId,
      dto.phone,
      this.actor(session)
    );
  }

  @RequirePermission({ outreach: ["read"] })
  @RequireFeatureFlag("aircall")
  @Get("phone-calls/pending")
  pendingPhoneCalls(@Session() session: MemberSession) {
    return this.phoneCallService.pending(this.actor(session));
  }

  @RequirePermission({ outreach: ["create"] })
  @RequireFeatureFlag("aircall")
  @Post("phone-calls/:callLogId/decision")
  decidePhoneCall(
    @Param("callLogId") callLogId: string,
    @Body() dto: PhoneCallDecisionDto,
    @Session() session: MemberSession
  ) {
    return this.phoneCallService.decide(
      callLogId,
      dto.consent,
      this.actor(session)
    );
  }
}
