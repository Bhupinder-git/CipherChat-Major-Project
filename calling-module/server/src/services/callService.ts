import crypto from "node:crypto";
import {
  canTransitionCallState,
  isTerminalCallState,
  type CallEndReason,
  type CallHistoryRecord,
  type CallParticipantProfile,
  type CallRecord,
  type CallStatus,
  type CallType,
} from "@cipherchat-calling/shared";
import { CallModel, type CallDoc } from "../models/Call.js";
import { GroupCallModel } from "../models/GroupCall.js";
import { toGroupCallHistoryRecord } from "./callHistory.js";
import type { CallingAuthAdapter } from "../types/auth.js";

const ACTIVE_STATUSES: CallStatus[] = [
  "INITIATING",
  "RINGING",
  "INCOMING",
  "ACCEPTING",
  "CONNECTING",
  "CONNECTED",
  "RECONNECTING",
];

export interface CallServiceCallbacks {
  onCallTimeout?: (call: CallRecord) => void;
  onCallDisconnectTimeout?: (call: CallRecord, disconnectedUserId: string) => void;
  onCallStateChanged?: (call: CallRecord, previousStatus: CallStatus) => void;
}

export class CallServiceError extends Error {
  constructor(
    message: string,
    public readonly code: "BUSY" | "INVALID_STATE" | "UNAUTHORIZED" | "NOT_FOUND" | "VALIDATION_ERROR",
    public readonly statusCode: number,
    public readonly call?: CallRecord
  ) {
    super(message);
  }
}

export class CallService {
  private readonly ringTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly pendingInitiationLocks = new Set<string>();
  private readonly recentClientRequests = new Map<string, string>();

  constructor(
    private readonly authAdapter: CallingAuthAdapter,
    private readonly options: {
      ringTimeoutMs: number;
      reconnectGraceMs: number;
      callbacks?: CallServiceCallbacks;
    }
  ) {}

  setCallbacks(callbacks: CallServiceCallbacks) {
    this.options.callbacks = callbacks;
  }

  toCallRecord(doc: CallDoc | (Record<string, any> & { callId: string })): CallRecord {
    return {
      callId: doc.callId,
      callerId: doc.callerId,
      receiverId: doc.receiverId,
      callType: doc.callType,
      status: doc.status,
      startedAt: doc.startedAt instanceof Date ? doc.startedAt.toISOString() : String(doc.startedAt),
      ...(doc.acceptedAt
        ? { acceptedAt: doc.acceptedAt instanceof Date ? doc.acceptedAt.toISOString() : String(doc.acceptedAt) }
        : {}),
      ...(doc.endedAt
        ? { endedAt: doc.endedAt instanceof Date ? doc.endedAt.toISOString() : String(doc.endedAt) }
        : {}),
      duration: Number(doc.duration ?? 0),
      ...(doc.endedBy ? { endedBy: doc.endedBy } : {}),
      ...(doc.endReason ? { endReason: doc.endReason } : {}),
      ...(doc.heldBy ? { heldBy: doc.heldBy } : {}),
      ...(doc.callerSnapshot ? { caller: doc.callerSnapshot } : {}),
      ...(doc.receiverSnapshot ? { receiver: doc.receiverSnapshot } : {}),
      createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
      updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt),
    };
  }

  async getCallById(callId: string): Promise<CallRecord | null> {
    const doc = await CallModel.findOne({ callId }).lean();
    return doc ? this.toCallRecord(doc) : null;
  }

  async getActiveCallForUser(userId: string): Promise<CallRecord | null> {
    const doc = await CallModel.findOne({
      status: { $in: ACTIVE_STATUSES },
      $or: [{ callerId: userId }, { receiverId: userId }],
    })
      .sort({ createdAt: -1 })
      .lean();
    return doc ? this.toCallRecord(doc) : null;
  }

  async initiateCall(params: {
    caller: CallParticipantProfile;
    receiverId: string;
    callType: CallType;
    clientRequestId?: string;
  }): Promise<{ call: CallRecord; caller: CallParticipantProfile; receiver: CallParticipantProfile }> {
    const { caller, receiverId, callType, clientRequestId } = params;
    if (caller.id === receiverId) {
      throw new CallServiceError("You cannot call yourself", "VALIDATION_ERROR", 400);
    }

    if (clientRequestId) {
      const existingId = this.recentClientRequests.get(`${caller.id}:${clientRequestId}`);
      if (existingId) {
        const existingDoc = await CallModel.findOne({ callId: existingId }).lean();
        if (existingDoc) {
          const receiver = (await this.authAdapter.getParticipantProfile(receiverId)) ?? {
            id: receiverId,
            displayName: "Participant",
          };
          return { call: this.toCallRecord(existingDoc), caller, receiver };
        }
      }
    }

    if (this.pendingInitiationLocks.has(caller.id) || this.pendingInitiationLocks.has(receiverId)) {
      throw new CallServiceError("Call setup already in progress", "BUSY", 409);
    }

    this.pendingInitiationLocks.add(caller.id);
    this.pendingInitiationLocks.add(receiverId);

    try {
      const receiver = await this.authAdapter.getParticipantProfile(receiverId);
      if (!receiver) {
        throw new CallServiceError("Recipient user not found", "NOT_FOUND", 404);
      }

      const [callerActive, receiverActive] = await Promise.all([
        this.getActiveCallForUser(caller.id),
        this.getActiveCallForUser(receiverId),
      ]);

      if (callerActive) {
        throw new CallServiceError("You already have an active call", "BUSY", 409, callerActive);
      }

      if (receiverActive) {
        const now = new Date();
        const busyDoc = await CallModel.create({
          callId: crypto.randomUUID(),
          callerId: caller.id,
          receiverId: receiver.id,
          callType,
          status: "BUSY",
          startedAt: now,
          endedAt: now,
          duration: 0,
          endedBy: receiver.id,
          endReason: "busy",
          callerSnapshot: {
            id: caller.id,
            displayName: caller.displayName,
            ...(caller.avatarUrl ? { avatarUrl: caller.avatarUrl } : {}),
          },
          receiverSnapshot: {
            id: receiver.id,
            displayName: receiver.displayName,
            ...(receiver.avatarUrl ? { avatarUrl: receiver.avatarUrl } : {}),
          },
        });
        throw new CallServiceError(
          `${receiver.displayName} is currently on another call`,
          "BUSY",
          409,
          this.toCallRecord(busyDoc.toObject())
        );
      }

      const callId = crypto.randomUUID();
      const created = await CallModel.create({
        callId,
        callerId: caller.id,
        receiverId: receiver.id,
        callType,
        status: "RINGING",
        startedAt: new Date(),
        duration: 0,
        callerSnapshot: {
          id: caller.id,
          displayName: caller.displayName,
          ...(caller.avatarUrl ? { avatarUrl: caller.avatarUrl } : {}),
        },
        receiverSnapshot: {
          id: receiver.id,
          displayName: receiver.displayName,
          ...(receiver.avatarUrl ? { avatarUrl: receiver.avatarUrl } : {}),
        },
      });

      if (clientRequestId) {
        const key = `${caller.id}:${clientRequestId}`;
        this.recentClientRequests.set(key, callId);
        setTimeout(() => this.recentClientRequests.delete(key), 60_000);
      }

      const record = this.toCallRecord(created.toObject());
      this.scheduleRingTimeout(callId);
      return { call: record, caller, receiver };
    } finally {
      this.pendingInitiationLocks.delete(caller.id);
      this.pendingInitiationLocks.delete(receiverId);
    }
  }

  private scheduleRingTimeout(callId: string) {
    this.clearRingTimeout(callId);
    const timer = setTimeout(() => {
      this.ringTimers.delete(callId);
      void this.timeoutCall(callId).catch(() => {});
    }, this.options.ringTimeoutMs);
    this.ringTimers.set(callId, timer);
  }

  private clearRingTimeout(callId: string) {
    const existing = this.ringTimers.get(callId);
    if (existing) {
      clearTimeout(existing);
      this.ringTimers.delete(callId);
    }
  }

  private clearReconnectTimer(callId: string) {
    const existing = this.reconnectTimers.get(callId);
    if (existing) {
      clearTimeout(existing);
      this.reconnectTimers.delete(callId);
    }
  }

  async acceptCall(callId: string, userId: string): Promise<{ call: CallRecord; previousStatus: CallStatus }> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    if (existing.receiverId !== userId) {
      throw new CallServiceError("Only the recipient can accept this call", "UNAUTHORIZED", 403);
    }
    if (isTerminalCallState(existing.status) || !canTransitionCallState(existing.status, "CONNECTING")) {
      throw new CallServiceError(`Call is ${existing.status.toLowerCase()} and cannot be accepted`, "INVALID_STATE", 409);
    }

    this.clearRingTimeout(callId);
    const now = new Date();
    const updated = await CallModel.findOneAndUpdate(
      { callId, receiverId: userId, status: { $in: ["RINGING", "INCOMING", "ACCEPTING"] } },
      { $set: { status: "CONNECTING", acceptedAt: existing.acceptedAt ?? now } },
      { new: true }
    ).lean();

    if (!updated) {
      throw new CallServiceError("Call is no longer available to accept", "INVALID_STATE", 409);
    }
    return { call: this.toCallRecord(updated), previousStatus: existing.status };
  }

  async rejectCall(callId: string, userId: string): Promise<{ call: CallRecord; previousStatus: CallStatus }> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    if (existing.receiverId !== userId) {
      throw new CallServiceError("Only the recipient can reject this call", "UNAUTHORIZED", 403);
    }
    if (!canTransitionCallState(existing.status, "REJECTED")) {
      throw new CallServiceError("Call cannot be rejected in its current state", "INVALID_STATE", 409);
    }

    this.clearRingTimeout(callId);
    const updated = await CallModel.findOneAndUpdate(
      { callId, receiverId: userId, status: { $in: ["RINGING", "INCOMING", "ACCEPTING"] } },
      {
        $set: {
          status: "REJECTED",
          endedAt: new Date(),
          endedBy: userId,
          endReason: "rejected",
          duration: 0,
        },
      },
      { new: true }
    ).lean();

    if (!updated) throw new CallServiceError("Call already handled", "INVALID_STATE", 409);
    return { call: this.toCallRecord(updated), previousStatus: existing.status };
  }

  async cancelCall(callId: string, userId: string): Promise<{ call: CallRecord; previousStatus: CallStatus }> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    if (existing.callerId !== userId) {
      throw new CallServiceError("Only the caller can cancel a ringing call", "UNAUTHORIZED", 403);
    }
    if (!canTransitionCallState(existing.status, "CANCELLED")) {
      throw new CallServiceError("Call cannot be cancelled in its current state", "INVALID_STATE", 409);
    }

    this.clearRingTimeout(callId);
    const updated = await CallModel.findOneAndUpdate(
      { callId, callerId: userId, status: { $in: ["INITIATING", "RINGING", "INCOMING"] } },
      {
        $set: {
          status: "CANCELLED",
          endedAt: new Date(),
          endedBy: userId,
          endReason: "cancelled",
          duration: 0,
        },
      },
      { new: true }
    ).lean();

    if (!updated) throw new CallServiceError("Call already answered or ended", "INVALID_STATE", 409);
    return { call: this.toCallRecord(updated), previousStatus: existing.status };
  }

  async timeoutCall(callId: string): Promise<CallRecord | null> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing || !canTransitionCallState(existing.status, "MISSED")) return null;
    if (existing.status !== "RINGING" && existing.status !== "INCOMING") return null;

    const updated = await CallModel.findOneAndUpdate(
      { callId, status: { $in: ["RINGING", "INCOMING"] } },
      {
        $set: {
          status: "MISSED",
          endedAt: new Date(),
          endReason: "timeout",
          duration: 0,
        },
      },
      { new: true }
    ).lean();

    if (!updated) return null;
    const record = this.toCallRecord(updated);
    this.options.callbacks?.onCallTimeout?.(record);
    return record;
  }

  async markConnected(callId: string, userId: string): Promise<{ call: CallRecord; previousStatus: CallStatus } | null> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) return null;
    if (existing.callerId !== userId && existing.receiverId !== userId) {
      throw new CallServiceError("Not a participant of this call", "UNAUTHORIZED", 403);
    }
    if (existing.status === "CONNECTED") return { call: this.toCallRecord(existing), previousStatus: "CONNECTED" };
    if (!canTransitionCallState(existing.status, "CONNECTED")) return null;

    this.clearReconnectTimer(callId);
    const updated = await CallModel.findOneAndUpdate(
      { callId, status: { $in: ["CONNECTING", "RECONNECTING"] } },
      { $set: { status: "CONNECTED", acceptedAt: existing.acceptedAt ?? new Date() } },
      { new: true }
    ).lean();
    return updated ? { call: this.toCallRecord(updated), previousStatus: existing.status } : null;
  }

  async endCall(
    callId: string,
    userId: string,
    reason: CallEndReason = "completed"
  ): Promise<{ call: CallRecord; previousStatus: CallStatus }> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    if (existing.callerId !== userId && existing.receiverId !== userId) {
      throw new CallServiceError("Unauthorized to terminate this call", "UNAUTHORIZED", 403);
    }

    if (isTerminalCallState(existing.status)) {
      return { call: this.toCallRecord(existing), previousStatus: existing.status };
    }

    this.clearRingTimeout(callId);
    this.clearReconnectTimer(callId);

    const now = new Date();
    const isUnanswered = existing.status === "RINGING" || existing.status === "INCOMING" || existing.status === "INITIATING";
    const nextStatus: CallStatus =
      isUnanswered && existing.callerId === userId
        ? "CANCELLED"
        : isUnanswered && existing.receiverId === userId
        ? "REJECTED"
        : reason === "error" || reason === "disconnect"
        ? "FAILED"
        : "ENDED";

    const duration =
      existing.acceptedAt && !isUnanswered
        ? Math.max(0, Math.round((now.getTime() - new Date(existing.acceptedAt).getTime()) / 1000))
        : 0;

    const updated = await CallModel.findOneAndUpdate(
      { callId, status: { $in: ACTIVE_STATUSES } },
      {
        $set: {
          status: nextStatus,
          endedAt: now,
          endedBy: userId,
          endReason: isUnanswered
            ? existing.callerId === userId
              ? "cancelled"
              : "rejected"
            : reason,
          duration,
        },
        $unset: { heldBy: 1 },
      },
      { new: true }
    ).lean();

    if (!updated) {
      const latest = await CallModel.findOne({ callId }).lean();
      if (!latest) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
      return { call: this.toCallRecord(latest), previousStatus: existing.status };
    }

    return { call: this.toCallRecord(updated), previousStatus: existing.status };
  }

  async holdCall(callId: string, userId: string): Promise<CallRecord> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    if (existing.callerId !== userId && existing.receiverId !== userId) {
      throw new CallServiceError("Not a participant of this call", "UNAUTHORIZED", 403);
    }
    if (existing.callType !== "AUDIO" || existing.status !== "CONNECTED") {
      throw new CallServiceError("Only connected audio calls can be put on hold", "INVALID_STATE", 409);
    }
    if (existing.heldBy) {
      throw new CallServiceError("Call is already on hold", "INVALID_STATE", 409);
    }

    const updated = await CallModel.findOneAndUpdate(
      { callId, status: "CONNECTED", callType: "AUDIO", heldBy: { $exists: false } },
      { $set: { heldBy: userId } },
      { new: true }
    ).lean();
    if (!updated) throw new CallServiceError("Call state changed; try again", "INVALID_STATE", 409);
    return this.toCallRecord(updated);
  }

  async resumeCall(callId: string, userId: string): Promise<CallRecord> {
    const existing = await CallModel.findOne({ callId }).lean();
    if (!existing) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    if (existing.callerId !== userId && existing.receiverId !== userId) {
      throw new CallServiceError("Not a participant of this call", "UNAUTHORIZED", 403);
    }
    if (existing.heldBy !== userId) {
      throw new CallServiceError("Only the participant who placed the call on hold can resume it", "UNAUTHORIZED", 403);
    }

    const updated = await CallModel.findOneAndUpdate(
      { callId, status: "CONNECTED", heldBy: userId },
      { $unset: { heldBy: 1 } },
      { new: true }
    ).lean();
    if (!updated) throw new CallServiceError("Call state changed; try again", "INVALID_STATE", 409);
    return this.toCallRecord(updated);
  }

  async validateSignalingParticipant(params: {
    callId: string;
    senderId: string;
    targetUserId: string;
  }): Promise<CallRecord> {
    const doc = await CallModel.findOne({ callId: params.callId }).lean();
    if (!doc) throw new CallServiceError("Call not found", "NOT_FOUND", 404);
    const isCaller = doc.callerId === params.senderId && doc.receiverId === params.targetUserId;
    const isReceiver = doc.receiverId === params.senderId && doc.callerId === params.targetUserId;
    if (!isCaller && !isReceiver) {
      throw new CallServiceError("Unauthorized signalling participant", "UNAUTHORIZED", 403);
    }
    if (isTerminalCallState(doc.status)) {
      throw new CallServiceError("Call has already ended", "INVALID_STATE", 409);
    }
    return this.toCallRecord(doc);
  }

  async handleParticipantDisconnected(userId: string): Promise<void> {
    const active = await this.getActiveCallForUser(userId);
    if (!active) return;

    const callId = active.callId;
    if (active.status === "RINGING" || active.status === "INCOMING" || active.status === "INITIATING") {
      // Wait grace period if caller refreshed, otherwise let ring timeout finish naturally
      if (active.callerId === userId) {
        this.clearReconnectTimer(callId);
        const timer = setTimeout(async () => {
          this.reconnectTimers.delete(callId);
          const current = await this.getCallById(callId);
          if (current && !isTerminalCallState(current.status)) {
            const ended = await this.endCall(callId, userId, "disconnect").catch(() => null);
            if (ended) this.options.callbacks?.onCallDisconnectTimeout?.(ended.call, userId);
          }
        }, Math.min(this.options.reconnectGraceMs, 8000));
        this.reconnectTimers.set(callId, timer);
      }
      return;
    }

    if (canTransitionCallState(active.status, "RECONNECTING")) {
      const updated = await CallModel.findOneAndUpdate(
        { callId, status: { $in: ["ACCEPTING", "CONNECTING", "CONNECTED"] } },
        { $set: { status: "RECONNECTING" } },
        { new: true }
      ).lean();
      if (updated) {
        this.options.callbacks?.onCallStateChanged?.(this.toCallRecord(updated), active.status);
      }
    }

    this.clearReconnectTimer(callId);
    const timer = setTimeout(async () => {
      this.reconnectTimers.delete(callId);
      const current = await this.getCallById(callId);
      if (current && !isTerminalCallState(current.status)) {
        const ended = await this.endCall(callId, userId, "disconnect").catch(() => null);
        if (ended) this.options.callbacks?.onCallDisconnectTimeout?.(ended.call, userId);
      }
    }, this.options.reconnectGraceMs);
    this.reconnectTimers.set(callId, timer);
  }

  async handleParticipantReconnected(userId: string): Promise<CallRecord | null> {
    const active = await this.getActiveCallForUser(userId);
    if (!active) return null;
    this.clearReconnectTimer(active.callId);
    if (active.status === "RECONNECTING") {
      const updated = await CallModel.findOneAndUpdate(
        { callId: active.callId, status: "RECONNECTING" },
        { $set: { status: "CONNECTED" } },
        { new: true }
      ).lean();
      if (updated) {
        const record = this.toCallRecord(updated);
        this.options.callbacks?.onCallStateChanged?.(record, "RECONNECTING");
        return record;
      }
    }
    return active;
  }

  async getCallHistory(params: {
    userId: string;
    page: number;
    limit: number;
    callType?: CallType;
    status?: CallStatus;
  }): Promise<{ calls: CallHistoryRecord[]; page: number; limit: number; total: number; hasMore: boolean }> {
    const { userId, page, limit, callType, status } = params;
    const filter: Record<string, unknown> = {
      $or: [{ callerId: userId }, { receiverId: userId }],
    };
    if (callType) filter.callType = callType;
    if (status) filter.status = status;

    const skip = (page - 1) * limit;
    const includeGroupCalls = !status || status === "ENDED";
    const groupFilter: Record<string, unknown> = {
      status: "ENDED",
      $or: [{ callerId: userId }, { participantIds: userId }],
    };
    if (callType) groupFilter.callType = callType;

    const [docs, directTotal, groupDocs, groupTotal] = await Promise.all([
      CallModel.find(filter).sort({ createdAt: -1 }).limit(skip + limit).lean(),
      CallModel.countDocuments(filter),
      includeGroupCalls
        ? GroupCallModel.find(groupFilter).sort({ createdAt: -1 }).limit(skip + limit).lean()
        : Promise.resolve([]),
      includeGroupCalls ? GroupCallModel.countDocuments(groupFilter) : Promise.resolve(0),
    ]);
    const combined = [
      ...docs.map((doc) => this.toCallRecord(doc)),
      ...groupDocs.map(toGroupCallHistoryRecord),
    ].sort((a, b) => b.startedAt.localeCompare(a.startedAt) || a.callId.localeCompare(b.callId));
    const calls = combined.slice(skip, skip + limit);
    const total = directTotal + groupTotal;

    return {
      calls,
      page,
      limit,
      total,
      hasMore: skip + calls.length < total,
    };
  }

  clearAllTimers() {
    for (const t of this.ringTimers.values()) clearTimeout(t);
    for (const t of this.reconnectTimers.values()) clearTimeout(t);
    this.ringTimers.clear();
    this.reconnectTimers.clear();
  }
}
