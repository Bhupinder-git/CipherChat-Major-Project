import type { CallParticipantProfile, CallType } from "./call.js";

export interface GroupCallParticipant extends CallParticipantProfile {
  handRaised: boolean;
}

export interface GroupCallMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

export interface GroupCallRecord {
  callId: string;
  conversationId: string;
  callerId: string;
  callType: CallType;
  status: "ACTIVE" | "ENDED";
  participants: GroupCallParticipant[];
  messages: GroupCallMessage[];
  createdAt: string;
  endedAt?: string;
}

export type GroupCallReaction = "👍" | "❤️" | "😂" | "🎉" | "👏";
