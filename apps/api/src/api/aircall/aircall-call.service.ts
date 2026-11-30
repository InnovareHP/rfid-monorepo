import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { toE164 } from "@dashboard/shared";
import { InjectQueue } from "@nestjs/bullmq";
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BoardFieldType, CallConsent, Prisma } from "@prisma/client";
import { Queue } from "bullmq";
import { appConfig } from "../../config/app-config";
import {
  deleteAircallRecording,
  downloadAircallRecording,
  getAircallCall,
} from "../../lib/aircall/aircall";
import { orgHasFeatureFlag } from "../../guard/feature-flag/feature-flag.guard";
import { AuditService } from "../../lib/audit/audit.service";
import { prisma } from "../../lib/prisma/prisma";
import { QUEUE_NAMES } from "../../lib/queue/queue.constants";
import { s3 } from "../../lib/s3/s3";
import { AircallService } from "./aircall.service";

const RECORDING_URL_TTL_SECONDS = 300;
const MATCH_LIMIT = 10;

// Aircall finalizes a call about 30s after hang-up; 8 exponential retries from 30s cover about 2h.
const PROCESS_JOB_OPTIONS = {
  attempts: 8,
  backoff: { type: "exponential", delay: 30_000 },
};

interface Actor {
  userId: string;
  orgId: string;
  role: string;
}

export interface CallProcessJob {
  callLogId: string;
}

// Thrown while Aircall is still finalizing the call, so BullMQ retries the job.
class CallNotReadyError extends Error {}

@Injectable()
export class AircallCallService {
  constructor(
    private readonly aircall: AircallService,
    private readonly audit: AuditService,
    @InjectQueue(QUEUE_NAMES.AIRCALL_RECORDING)
    private readonly queue: Queue<CallProcessJob>
  ) {}

  // PHONE values are encrypted at rest, so matching decrypts the org's phone values here.
  async matchRecords(orgId: string, phone: string) {
    const target = toE164(phone);
    if (!target) return [];

    const values = await prisma.fieldValue.findMany({
      where: {
        field: { fieldType: BoardFieldType.PHONE, isDeleted: false },
        record: { organizationId: orgId, isDeleted: false },
      },
      select: {
        value: true,
        record: {
          select: {
            id: true,
            recordName: true,
            module: { select: { labelSingular: true } },
          },
        },
      },
    });

    const matches = new Map<
      string,
      { id: string; recordName: string; moduleLabel: string | null }
    >();
    for (const { value, record } of values) {
      if (!value || toE164(value) !== target) continue;
      matches.set(record.id, {
        id: record.id,
        recordName: record.recordName,
        moduleLabel: record.module?.labelSingular ?? null,
      });
    }
    return [...matches.values()].slice(0, MATCH_LIMIT);
  }

  async decide(
    aircallCallId: bigint,
    recordId: string,
    consent: CallConsent,
    actor: Actor
  ) {
    const [record, link] = await Promise.all([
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
        select: { id: true },
      }),
    ]);
    if (!record) throw new NotFoundException("Record not found");
    if (!link) throw new ForbiddenException("You are not linked to Aircall");

    const callLog = await prisma.callLog
      .create({
        data: {
          aircallCallId,
          consent,
          decidedBy: actor.userId,
          recordId,
          organizationId: actor.orgId,
        },
        select: { id: true },
      })
      .catch((error: unknown) => {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          throw new ConflictException("This call was already logged");
        }
        throw error;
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
      action:
        consent === CallConsent.GRANTED
          ? "call.consent_granted"
          : "call.consent_declined",
      resourceType: "Board",
      resourceId: recordId,
    });

    return { id: callLog.id, status: "PENDING" };
  }

  async recordingUrl(activityId: string, actor: Actor) {
    const callLog = await prisma.callLog.findFirst({
      where: {
        activityId,
        organizationId: actor.orgId,
        recordingKey: { not: null },
      },
      select: { recordId: true, recordingKey: true },
    });
    if (!callLog?.recordingKey) {
      throw new NotFoundException("Recording not found");
    }

    // Listening to a recording is a PHI read, so it is audited like a fax send.
    await this.audit.record({
      actorUserId: actor.userId,
      actorOrgId: actor.orgId,
      actorRole: actor.role,
      action: "call.recording_view",
      resourceType: "Board",
      resourceId: callLog.recordId,
    });

    return getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: appConfig.S3_UPLOADS_BUCKET,
        Key: callLog.recordingKey,
      }),
      { expiresIn: RECORDING_URL_TTL_SECONDS }
    );
  }

  // Runs in the worker. Returns normally on permanent failure so BullMQ stops retrying.
  async process(callLogId: string, isLastAttempt: boolean) {
    const callLog = await prisma.callLog.findUnique({
      where: { id: callLogId },
    });
    if (!callLog || callLog.status !== "PENDING") return;

    const fail = () =>
      prisma.callLog.update({
        where: { id: callLogId },
        data: { status: "FAILED" },
      });

    const enabled = await orgHasFeatureFlag(callLog.organizationId, "aircall");
    if (!enabled) return fail();

    const credentials = await this.aircall.credentials(callLog.organizationId);
    const link = await prisma.aircallUserLink.findUnique({
      where: {
        organizationId_userId: {
          organizationId: callLog.organizationId,
          userId: callLog.decidedBy,
        },
      },
      select: { aircallUserId: true },
    });
    if (!credentials || !link) return fail();

    const call = await getAircallCall(credentials, callLog.aircallCallId).catch(
      (error: unknown) => {
        if (error instanceof NotFoundException) return null;
        throw error;
      }
    );

    // The browser named the call, so only a call this member handled in this account counts.
    if (!call || call.user?.id !== link.aircallUserId) return fail();

    const answered = call.answered_at !== null;
    const recordingPending = answered && call.recording === null;
    if (call.status !== "done" || (recordingPending && !isLastAttempt)) {
      if (isLastAttempt) return fail();
      throw new CallNotReadyError(`Aircall call ${call.id} is not final yet`);
    }

    let recordingKey: string | null = null;
    if (call.recording && callLog.consent === CallConsent.GRANTED) {
      recordingKey = `recordings/${callLog.organizationId}/${call.id}.mp3`;
      await s3.send(
        new PutObjectCommand({
          Bucket: appConfig.S3_UPLOADS_BUCKET,
          Key: recordingKey,
          Body: await downloadAircallRecording(call.recording),
          ContentType: "audio/mpeg",
          ServerSideEncryption: "AES256",
        })
      );
    }
    if (call.recording && callLog.consent === CallConsent.DECLINED) {
      await deleteAircallRecording(credentials, callLog.aircallCallId);
    }

    const direction = call.direction === "inbound" ? "Inbound" : "Outbound";
    await prisma.$transaction(async (tx) => {
      const activity = await tx.activity.create({
        data: {
          title: answered
            ? `${direction} call`
            : `${direction} call, no answer`,
          activityType: "CALL",
          status: "COMPLETED",
          completedAt: new Date(),
          recordId: callLog.recordId,
          createdBy: callLog.decidedBy,
          organizationId: callLog.organizationId,
        },
        select: { id: true },
      });
      await tx.callLog.update({
        where: { id: callLogId },
        data: {
          status: "SAVED",
          activityId: activity.id,
          direction: call.direction,
          durationSec: call.duration,
          answered,
          recordingKey,
        },
      });
    });

    await this.audit.record({
      actorUserId: callLog.decidedBy,
      actorOrgId: callLog.organizationId,
      action: recordingKey ? "call.recording_saved" : "call.logged",
      resourceType: "Board",
      resourceId: callLog.recordId,
    });
  }
}
