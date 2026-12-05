import type {
  CallAuthAdapter,
  CallEndReason,
  CallParticipantProfile,
  CallRecord,
  CallStatus,
  CallType,
  ConnectionQuality,
  IceConfigResponse,
  PaginatedCallHistoryResponse,
} from "@cipherchat-calling/shared";

export type {
  CallAuthAdapter,
  CallEndReason,
  CallParticipantProfile,
  CallRecord,
  CallStatus,
  CallType,
  ConnectionQuality,
  IceConfigResponse,
  PaginatedCallHistoryResponse,
};

export interface MediaDeviceLists {
  audioInputs: MediaDeviceInfo[];
  videoInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
}

export interface PeerDiagnostics {
  iceConnectionState: RTCIceConnectionState;
  connectionState: RTCPeerConnectionState;
  connectionQuality: ConnectionQuality;
}
