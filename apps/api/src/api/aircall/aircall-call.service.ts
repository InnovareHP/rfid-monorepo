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
import { Queue, UnrecoverableError } from "bullmq";
import { appConfig } from "../../config/app-config";
import {
  deleteAircallRecording,
  downloadAircallRecording,
  getAircallCall,
  searchAircallCalls,
  type AircallCredentials,
} from "../../lib/aircall/aircall";
import { orgHasFeatureFlag } from "../../guard/feature-flag/feature-flag.guard";
import { AuditService } from "../../lib/audit/audit.service";
import { prisma } from "../../lib/prisma/prisma";
import { QUEUE_NAMES } from "../../lib/queue/queue.constants";
import { s3 } from "../../lib/s3/s3";
import {
  CONSENT_AUDIT_ACTIONS,
  DECISION_WAIT_MS,
  MAX_WAIT_MS,
  PROCESS_JOB_OPTIONS,
  RECORDING_NOTES,
  type CallProcessJob,
} from "./aircall-call.constants";
import { AircallService } from "./aircall.service";

const RECORDING_URL_TTL_SECONDS = 300;

const formatDuration = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const MATCH_LIMIT = 10;

interface Actor {
  userId: string;
  orgId: string;
  role: string;
}

// Returned while Aircall is not ready, so the worker re-delays the job instead of failing it.
export interface CallNotReady {
  waitingFor: string;
}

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
    consent: CallConsent | null,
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

    // The activity exists from the moment the call is logged; the job fills in the rest.
    const callLog = await prisma
      .$transaction(async (tx) => {
        const activity = await tx.activity.create({
          data: {
            title: "Phone call",
            description: RECORDING_NOTES[consent ?? "SKIPPED"],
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
            aircallCallId,
            consent,
            decidedAt: new Date(),
            decidedBy: actor.userId,
            recordId,
            activityId: activity.id,
            organizationId: actor.orgId,
          },
          select: { id: true },
        });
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
      action: CONSENT_AUDIT_ACTIONS[consent ?? "SKIPPED"],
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

  // The earliest outbound call this agent placed to the number since the call was started.
  private async findStartedCall(
    credentials: AircallCredentials,
    aircallUserId: number,
    callLog: { createdAt: Date; phone: string | null }
  ) {
    const calls = await searchAircallCalls(credentials, {
      userId: aircallUserId,
      from: Math.floor(callLog.createdAt.getTime() / 1000) - 60,
    });
    return calls.find((call) => toE164(call.raw_digits) === callLog.phone);
  }

  async markFailed(callLogId: string) {
    const callLog = await prisma.callLog.update({
      where: { id: callLogId },
      data: { status: "FAILED" },
      select: { activityId: true },
    });
    if (!callLog.activityId) return;
    await prisma.activity.update({
      where: { id: callLog.activityId },
      data: { description: RECORDING_NOTES.FAILED },
    });
  }

  // Runs in the worker. A permanent failure throws UnrecoverableError so Bull Board shows it as failed without retrying.
  async process(callLogId: string): Promise<CallNotReady | undefined> {
    const callLog = await prisma.callLog.findUnique({
      where: { id: callLogId },
    });
    if (!callLog || callLog.status !== "PENDING") return;
    const expired = Date.now() - callLog.createdAt.getTime() > MAX_WAIT_MS;

    const fail = async (reason: string): Promise<never> => {
      await this.markFailed(callLogId);
      throw new UnrecoverableError(reason);
    };

    const enabled = await orgHasFeatureFlag(callLog.organizationId, "aircall");
    if (!enabled)
      return fail("Aircall feature flag is off for this organization");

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
    if (!credentials) return fail("Aircall is not connected");
    if (!link)
      return fail("The member who logged the call is not linked to Aircall");

    // A call started from a phone has no id until Aircall's call search lists it.
    let callId = callLog.aircallCallId;
    if (callId === null) {
      const started = await this.findStartedCall(
        credentials,
        link.aircallUserId,
        callLog
      );
      if (!started) {
        if (expired)
          return fail("No Aircall call matched the call started from the app");
        return {
          waitingFor: "the call started from the app to appear in Aircall",
        };
      }
      callId = BigInt(started.id);
      const resolvedId = callId;
      await prisma.callLog
        .update({
          where: { id: callLogId },
          data: { aircallCallId: resolvedId },
        })
        .catch((error: unknown) => {
          if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
          ) {
            return fail(`Aircall call ${resolvedId} is already logged`);
          }
          throw error;
        });
    }

    const call = await getAircallCall(credentials, callId).catch(
      (error: unknown) => {
        if (error instanceof NotFoundException) return null;
        throw error;
      }
    );

    // The browser named the call, so only a call this member handled in this account counts.
    if (!call) return fail(`Aircall call ${callId} not found`);
    if (call.user?.id !== link.aircallUserId) {
      return fail(
        `Aircall call ${call.id} was handled by another Aircall user`
      );
    }

    const answered = call.answered_at !== null;
    if (call.status !== "done") {
      if (expired) {
        return fail(
          `Aircall call ${call.id} was still "${call.status}" after 2 hours`
        );
      }
      return {
        waitingFor: `Aircall to finish call ${call.id} (status "${call.status}")`,
      };
    }

    // A phone-started call gives the agent time to answer the prompt after hanging up.
    if (!callLog.decidedAt && !expired) {
      const endedAt = (call.started_at + call.duration) * 1000;
      if (Date.now() - endedAt < DECISION_WAIT_MS) {
        return { waitingFor: "the agent to log the call in Refidly" };
      }
    }

    // Only a consented, answered call on a recording line is worth waiting for.
    const awaitingRecording =
      callLog.consent === CallConsent.GRANTED &&
      answered &&
      call.number?.live_recording_activated !== false &&
      call.recording === null;
    if (awaitingRecording && !expired) {
      return { waitingFor: `the recording link of Aircall call ${call.id}` };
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
      await deleteAircallRecording(credentials, callId);
    }

    const direction = call.direction === "inbound" ? "Inbound" : "Outbound";
    // Aircall's duration includes ringing, so talk time runs from the answer.
    const talkSeconds = call.answered_at
      ? call.started_at + call.duration - call.answered_at
      : 0;
    const note =
      callLog.consent === CallConsent.GRANTED && !recordingKey
        ? RECORDING_NOTES.UNAVAILABLE
        : RECORDING_NOTES[
            recordingKey ? "SAVED" : (callLog.consent ?? "SKIPPED")
          ];
    await prisma.callLog.update({
      where: { id: callLogId },
      data: {
        status: "SAVED",
        direction: call.direction,
        durationSec: call.duration,
        answered,
        recordingKey,
        // The agent may have deleted the activity before the job finished.
        ...(callLog.activityId && {
          activity: {
            update: {
              title: answered
                ? `${direction} call (${formatDuration(talkSeconds)})`
                : `${direction} call, no answer`,
              description: note,
            },
          },
        }),
      },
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
