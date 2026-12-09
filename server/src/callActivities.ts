import type { CallActivityDto } from "@cipherchat/shared";

type PersistedGroupCall = {
  callId: string;
  callerId: string;
  callType: "AUDIO" | "VIDEO";
  participantIds?: string[];
  participants?: Array<{ id: string }>;
  createdAt: Date | string;
  endedAt?: Date | string;
};

export function toGroupCallActivity(call: PersistedGroupCall, userId: string): CallActivityDto {
  const startedAt = new Date(call.createdAt);
  const endedAt = call.endedAt ? new Date(call.endedAt) : startedAt;
  const participantIds = call.participantIds?.length
    ? call.participantIds
    : [call.callerId, ...(call.participants ?? []).map((participant) => participant.id)];

  return {
    id: call.callId,
    callId: call.callId,
    callType: call.callType,
    outcome: "completed",
    direction: call.callerId === userId ? "outgoing" : "incoming",
    duration: Math.max(0, Math.floor((endedAt.getTime() - startedAt.getTime()) / 1000)),
    createdAt: startedAt.toISOString(),
    isGroup: true,
    participantCount: new Set(participantIds.map(String)).size,
  };
}
