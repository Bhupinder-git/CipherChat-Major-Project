import type { GroupCallHistoryRecord } from "@cipherchat-calling/shared";
import type { GroupCallDoc } from "../models/GroupCall.js";

export function toGroupCallHistoryRecord(doc: GroupCallDoc): GroupCallHistoryRecord {
  const createdAt = new Date(doc.createdAt).toISOString();
  const endedAt = new Date(doc.endedAt ?? doc.createdAt).toISOString();
  const participantIds = doc.participantIds?.length
    ? doc.participantIds
    : [doc.callerId, ...doc.participants.map((participant) => participant.id)];

  return {
    callId: doc.callId,
    callerId: doc.callerId,
    callType: doc.callType,
    status: "ENDED",
    startedAt: createdAt,
    endedAt,
    duration: Math.max(0, Math.floor((Date.parse(endedAt) - Date.parse(createdAt)) / 1000)),
    createdAt,
    updatedAt: endedAt,
    isGroup: true,
    conversationId: doc.conversationId,
    participantCount: new Set(participantIds).size,
  };
}
