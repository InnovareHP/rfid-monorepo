import { toE164 } from "@dashboard/shared";
import { InjectQueue } from "@nestjs/bullmq";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { CallConsent } from "@prisma/client";
import { Queue } from "bullmq";
import {
  getAircallUserNumbers,
  startAircallCall,
} from "../../lib/aircall/aircall";
import { AuditService } from "../../lib/audit/audit.service";
import { prisma } from "../../lib/prisma/prisma";
import { QUEUE_NAMES } from "../../lib/queue/queue.constants";
import {
  CONSENT_AUDIT_ACTIONS,
  MAX_WAIT_MS,
  PROCESS_JOB_OPTIONS,
  RECORDING_NOTES,
  type CallProcessJob,
} from "./aircall-call.constants";
import { AircallService } from "./aircall.service";

interface Actor {
  userId: string;
  orgId: string;
  role: string;
}

// Phones cannot run Aircall's web app, so calls ring out from the Aircall mobile app instead.
@Injectable()
export class AircallPhoneCallService {
  constructor(
    private readonly aircall: AircallService,
    private readonly audit: AuditService,
    @InjectQueue(QUEUE_NAMES.AIRCALL_RECORDING)
    private readonly queue: Queue<CallProcessJob>
  ) {}

  async start(recordId: string, phone: string, actor: Actor) {
    const to = toE164(phone);
    if (!to)
      throw new BadRequestException("This is not a dialable phone number");

    const [record, link, credentials] = await Promise.all([
      prisma.board.findFirst({
        where: { id: recordId, organizationId: actor.orgId, isDeleted: false },
        select: { id: true },
      }),
      prisma.aircallUserLink.findUnique({
        where: {
          organizationId_userId: {
            organizationId: actor.orgId,
            userId: actor.userId,
          },
        },
        select: { aircallUserId: true },
      }),
      this.aircall.credentials(actor.orgId),
    ]);
    if (!record) throw new NotFoundException("Record not found");
    if (!link) throw new ForbiddenException("You are not linked to Aircall");
    if (!credentials) throw new NotFoundException("Aircall is not connected");

    // A line that records is preferred, since the recording is the point of logging.
    const lines = await getAircallUserNumbers(credentials, link.aircallUserId);
    const line =
      lines.find((number) => number.live_recording_activated) ?? lines[0];
    if (!line) {
      throw new BadRequestException(
        "No Aircall line is assigned to you. Ask an Aircall admin to add you to one."
      );
    }

    await startAircallCall(credentials, link.aircallUserId, line.id, to);

    const callLog = await prisma.$transaction(async (tx) => {
      const activity = await tx.activity.create({
        data: {
          title: "Outbound call",
          description: RECORDING_NOTES.CALLING,
          activityType: "CALL",
          status: "COMPLETED",
          completedAt: new Date(),
          recordId,
          createdBy: actor.userId,
          organizationId: actor.orgId,
        },
        select: { id: true },
      });
      return tx.callLog.create({
        data: {
          phone: to,
          decidedBy: actor.userId,
          recordId,
          activityId: activity.id,
          organizationId: actor.orgId,
        },
        select: { id: true },
      });
    });

    await this.queue.add(
      "process",
      { callLogId: callLog.id },
      { ...PROCESS_JOB_OPTIONS, jobId: callLog.id }
    );

    await this.audit.record({
      actorUserId: actor.userId,
      actorOrgId: actor.orgId,
      actorRole: actor.role,
      action: "call.started",
      resourceType: "Board",
      resourceId: recordId,
    });

    return { id: callLog.id };
  }

  // Server-held so a prompt survives a reload or a switch to the Aircall app.
  async pending(actor: Actor) {
    const callLogs = await prisma.callLog.findMany({
      where: {
        organizationId: actor.orgId,
        decidedBy: actor.userId,
        decidedAt: null,
        status: "PENDING",
        createdAt: { gte: new Date(Date.now() - MAX_WAIT_MS) },
      },
      select: {
        id: true,
        phone: true,
        record: { select: { id: true, recordName: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    return callLogs.map((callLog) => ({
      id: callLog.id,
      phone: callLog.phone ?? "",
      recordId: callLog.record.id,
      recordName: callLog.record.recordName,
    }));
  }

  async decide(callLogId: string, consent: CallConsent | null, actor: Actor) {
    const callLog = await prisma.callLog.findFirst({
      where: {
        id: callLogId,
        organizationId: actor.orgId,
        decidedBy: actor.userId,
        decidedAt: null,
      },
      select: { status: true, recordId: true, activityId: true },
    });
    if (!callLog) throw new NotFoundException("Call not found");
    if (callLog.status !== "PENDING") {
      throw new ConflictException(
        "This call was already finished without a recording decision."
      );
    }

    await prisma.callLog.update({
      where: { id: callLogId },
      data: {
        consent,
        decidedAt: new Date(),
        ...(callLog.activityId && {
          activity: {
            update: { description: RECORDING_NOTES[consent ?? "SKIPPED"] },
          },
        }),
      },
    });

    // The job may be sleeping for minutes, so it runs now that it has its answer.
    const job = await this.queue.getJob(callLogId);
    if (job && (await job.isDelayed())) await job.promote();

    await this.audit.record({
      actorUserId: actor.userId,
      actorOrgId: actor.orgId,
      actorRole: actor.role,
      action: CONSENT_AUDIT_ACTIONS[consent ?? "SKIPPED"],
      resourceType: "Board",
      resourceId: callLog.recordId,
    });

    return { id: callLogId, status: "PENDING" };
  }
}
