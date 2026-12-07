import type { CallStatus } from "../constants/callStates.js";
import type { CallEndReason, CallParticipantProfile, CallRecord, CallType } from "../types/call.js";

export interface RTCSessionDescriptionPayload {
  type: "offer" | "answer" | "pranswer" | "rollback";
  sdp?: string;
}

export interface RTCIceCandidatePayload {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface CallAckResponse {
  ok: boolean;
  call?: CallRecord;
  error?: string;
  code?: "BUSY" | "INVALID_STATE" | "UNAUTHORIZED" | "NOT_FOUND" | "RATE_LIMITED" | "VALIDATION_ERROR";
}

export const SOCKET_EVENTS = {
  CALL_INITIATE: "call:initiate",
  CALL_INCOMING: "call:incoming",
  CALL_ACCEPT: "call:accept",
  CALL_REJECT: "call:reject",
  CALL_CANCEL: "call:cancel",
  CALL_OFFER: "call:offer",
  CALL_ANSWER: "call:answer",
  CALL_ICE_CANDIDATE: "call:ice-candidate",
  CALL_CONNECTED: "call:connected",
  CALL_END: "call:end",
  CALL_HOLD: "call:hold",
  CALL_RESUME: "call:resume",
  CALL_BUSY: "call:busy",
  CALL_TIMEOUT: "call:timeout",
  CALL_STATE: "call:state",
  CALL_MEDIA_STATE: "call:media-state",
  PRESENCE_LIST: "presence:list",
  PRESENCE_UPDATE: "presence:update",
} as const;

export interface ClientToServerEvents {
  [SOCKET_EVENTS.CALL_INITIATE]: (
    payload: { receiverId: string; callType: CallType; clientRequestId?: string },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_ACCEPT]: (
    payload: { callId: string },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_REJECT]: (
    payload: { callId: string; reason?: string },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_CANCEL]: (
    payload: { callId: string },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_END]: (
    payload: { callId: string; reason?: CallEndReason },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_HOLD]: (payload: { callId: string }, ack?: (res: CallAckResponse) => void) => void;
  [SOCKET_EVENTS.CALL_RESUME]: (payload: { callId: string }, ack?: (res: CallAckResponse) => void) => void;
  [SOCKET_EVENTS.CALL_OFFER]: (
    payload: { callId: string; targetUserId: string; sdp: RTCSessionDescriptionPayload; iceRestart?: boolean },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_ANSWER]: (
    payload: { callId: string; targetUserId: string; sdp: RTCSessionDescriptionPayload },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_ICE_CANDIDATE]: (
    payload: { callId: string; targetUserId: string; candidate: RTCIceCandidatePayload },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_CONNECTED]: (
    payload: { callId: string },
    ack?: (res: CallAckResponse) => void
  ) => void;
  [SOCKET_EVENTS.CALL_MEDIA_STATE]: (payload: {
    callId: string;
    micMuted: boolean;
    cameraEnabled: boolean;
  }) => void;
}

export interface ServerToClientEvents {
  [SOCKET_EVENTS.CALL_INCOMING]: (payload: {
    call: CallRecord;
    caller: CallParticipantProfile;
  }) => void;
  [SOCKET_EVENTS.CALL_ACCEPT]: (payload: {
    callId: string;
    acceptedBy: string;
    call: CallRecord;
  }) => void;
  [SOCKET_EVENTS.CALL_REJECT]: (payload: {
    callId: string;
    rejectedBy: string;
    call: CallRecord;
  }) => void;
  [SOCKET_EVENTS.CALL_CANCEL]: (payload: {
    callId: string;
    cancelledBy: string;
    call: CallRecord;
  }) => void;
  [SOCKET_EVENTS.CALL_BUSY]: (payload: {
    callId?: string;
    receiverId: string;
    call?: CallRecord;
  }) => void;
  [SOCKET_EVENTS.CALL_TIMEOUT]: (payload: {
    callId: string;
    call: CallRecord;
  }) => void;
  [SOCKET_EVENTS.CALL_STATE]: (payload: {
    callId: string;
    status: CallStatus;
    previousStatus?: CallStatus;
    call: CallRecord;
    timestamp: string;
  }) => void;
  [SOCKET_EVENTS.CALL_OFFER]: (payload: {
    callId: string;
    fromUserId: string;
    sdp: RTCSessionDescriptionPayload;
    iceRestart?: boolean;
  }) => void;
  [SOCKET_EVENTS.CALL_ANSWER]: (payload: {
    callId: string;
    fromUserId: string;
    sdp: RTCSessionDescriptionPayload;
  }) => void;
  [SOCKET_EVENTS.CALL_ICE_CANDIDATE]: (payload: {
    callId: string;
    fromUserId: string;
    candidate: RTCIceCandidatePayload;
  }) => void;
  [SOCKET_EVENTS.CALL_END]: (payload: {
    callId: string;
    endedBy: string;
    reason: CallEndReason;
    call: CallRecord;
  }) => void;
  [SOCKET_EVENTS.CALL_HOLD]: (payload: { callId: string; call: CallRecord; heldBy: string }) => void;
  [SOCKET_EVENTS.CALL_RESUME]: (payload: { callId: string; call: CallRecord; resumedBy: string }) => void;
  [SOCKET_EVENTS.CALL_MEDIA_STATE]: (payload: {
    callId: string;
    userId: string;
    micMuted: boolean;
    cameraEnabled: boolean;
  }) => void;
  [SOCKET_EVENTS.PRESENCE_LIST]: (payload: { onlineUserIds: string[] }) => void;
  [SOCKET_EVENTS.PRESENCE_UPDATE]: (payload: { userId: string; online: boolean }) => void;
}
