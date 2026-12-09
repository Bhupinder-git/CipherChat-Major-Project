import {
  SOCKET_EVENTS,
  type CallAuthAdapter,
  type CallType,
  type GroupCallReaction,
  type GroupCallRecord,
  type IceConfigResponse,
  type RTCIceCandidatePayload,
  type RTCSessionDescriptionPayload,
} from "@cipherchat-calling/shared";
import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@cipherchat-calling/shared";
import { CallApiService } from "./callApiService";

type GroupSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type GroupCallInvite = {
  callId: string;
  conversationId: string;
  callType: CallType;
  caller: { id: string; displayName: string; avatarUrl?: string | null };
};
export interface GroupCallSnapshot {
  call: GroupCallRecord | null;
  invite: GroupCallInvite | null;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  micMuted: boolean;
  cameraEnabled: boolean;
  latestReaction: { userId: string; reaction: GroupCallReaction; id: number } | null;
  error: string | null;
}

const EMPTY: GroupCallSnapshot = {
  call: null,
  invite: null,
  localStream: null,
  remoteStreams: {},
  micMuted: false,
  cameraEnabled: false,
  latestReaction: null,
  error: null,
};

export class GroupCallManager {
  private socket: GroupSocket | null = null;
  private ownsSocket = false;
  private snapshot: GroupCallSnapshot = { ...EMPTY };
  private listeners = new Set<() => void>();
  private peerConnections = new Map<string, RTCPeerConnection>();
  private readonly joinedCallIds = new Set<string>();
  private readonly pendingIceCandidates = new Map<string, RTCIceCandidatePayload[]>();
  private readonly requestedConversations = new Set<string>();
  private readonly boundHandlers: Array<{ event: string; handler: (...args: any[]) => void }> = [];
  private readonly apiService: CallApiService;
  private iceConfig: IceConfigResponse | null = null;
  private iceConfigExpiresAt = 0;
  private reactionId = 0;

  constructor(private readonly adapter: CallAuthAdapter) {
    this.apiService = new CallApiService(adapter);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  private setSnapshot(patch: Partial<GroupCallSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }

  private listen(event: string, handler: (...args: any[]) => void) {
    this.socket?.on(event as any, handler as any);
    this.boundHandlers.push({ event, handler });
  }

  connect() {
    const namespace = this.adapter.socketNamespace && this.adapter.socketNamespace !== "/"
      ? this.adapter.socketNamespace
      : "";
    const url = `${this.adapter.socketUrl.replace(/\/$/, "")}${namespace}`;
    this.socket = this.adapter.externalSocket as GroupSocket | undefined ?? io(url, {
      withCredentials: this.adapter.withCredentials ?? true,
      auth: this.adapter.token ? { token: this.adapter.token } : undefined,
      reconnection: true,
    });
    const ownsSocket = !this.adapter.externalSocket;
    this.listen("disconnect", () => {
      const call = this.snapshot.call;
      if (call) {
        this.joinedCallIds.delete(call.callId);
        for (const pc of this.peerConnections.values()) pc.close();
        this.peerConnections.clear();
        this.pendingIceCandidates.clear();
        this.setSnapshot({
          remoteStreams: {},
          error: "Signalling disconnected. Reconnecting…",
        });
      }
    });
    this.listen(SOCKET_EVENTS.GROUP_CALL_INVITE, (invite) => {
      if (!this.snapshot.call) this.setSnapshot({ invite });
    });
    this.listen(SOCKET_EVENTS.GROUP_CALL_UPDATED, ({ call }) => {
      if (this.snapshot.call?.callId !== call.callId && !this.joinedCallIds.has(call.callId)) return;
      this.applyCallUpdate(call);
    });
    this.listen(SOCKET_EVENTS.GROUP_CALL_ENDED, ({ callId }) => {
      if (this.snapshot.call?.callId === callId) this.reset();
    });
    this.listen(SOCKET_EVENTS.GROUP_CALL_MESSAGE, ({ callId, message }) => {
      const currentCall = this.snapshot.call;
      if (!currentCall || currentCall.callId !== callId) return;
      if (!currentCall.messages.some((m) => m.id === message.id)) {
        this.setSnapshot({ call: { ...currentCall, messages: [...currentCall.messages, message] } });
      }
    });
    this.listen(SOCKET_EVENTS.GROUP_CALL_REACTION, ({ callId, userId, reaction }) => {
      if (this.snapshot.call?.callId === callId) {
        this.setSnapshot({ latestReaction: { userId, reaction, id: ++this.reactionId } });
      }
    });
    this.listen(SOCKET_EVENTS.GROUP_CALL_OFFER, (payload) => void this.handleOffer(payload));
    this.listen(SOCKET_EVENTS.GROUP_CALL_ANSWER, (payload) => void this.handleAnswer(payload));
    this.listen(SOCKET_EVENTS.GROUP_CALL_ICE_CANDIDATE, (payload) => void this.handleIce(payload));
    this.listen("connect_error", (error) => this.setSnapshot({ error: error.message }));
    this.listen("connect", () => {
      if (this.snapshot.call) {
        void this.rejoinAfterReconnect();
      } else {
        this.setSnapshot({ error: null });
        for (const conversationId of this.requestedConversations) void this.findActive(conversationId);
      }
    });
    this.ownsSocket = ownsSocket;
  }

  async start(conversationId: string, callType: CallType): Promise<boolean> {
    const stream = await this.acquireMedia(callType);
    if (!stream) return false;
    await this.loadIceConfig();
    const response = await this.emitAck(SOCKET_EVENTS.GROUP_CALL_START, { conversationId, callType });
    if (!response.ok || !response.call) {
      this.stopStream(stream);
      this.setSnapshot({ error: response.error ?? "Could not start group call" });
      return false;
    }
    this.joinedCallIds.add(response.call.callId);
    this.requestedConversations.delete(response.call.conversationId);
    this.setSnapshot({ call: response.call, invite: null, localStream: stream, error: null });
    return true;
  }

  async findActive(conversationId: string) {
    this.requestedConversations.add(conversationId);
    if (!this.socket?.connected) return;
    const response = await this.emitAck(SOCKET_EVENTS.GROUP_CALL_FIND_ACTIVE, { conversationId });
    const call = response.call;
    if (!response.ok || !call || this.snapshot.call) return;
    const caller = call.participants.find((participant) => participant.id === call.callerId) ?? call.participants[0];
    if (!caller) return;
    this.setSnapshot({
      invite: {
        callId: call.callId,
        conversationId: call.conversationId,
        callType: call.callType,
        caller,
      },
    });
  }

  async join(callId: string, callType?: CallType): Promise<boolean> {
    const type = callType ?? this.snapshot.invite?.callType ?? this.snapshot.call?.callType ?? "VIDEO";
    const stream = await this.acquireMedia(type);
    if (!stream) return false;
    await this.loadIceConfig();
    const response = await this.emitAck(SOCKET_EVENTS.GROUP_CALL_JOIN, { callId });
    if (!response.ok || !response.call) {
      this.stopStream(stream);
      this.setSnapshot({ error: response.error ?? "Could not join group call" });
      return false;
    }
    this.joinedCallIds.add(callId);
    this.requestedConversations.delete(response.call.conversationId);
    this.setSnapshot({ call: response.call, invite: null, localStream: stream, error: null });
    for (const participant of response.call.participants) {
      if (participant.id !== this.adapter.user.id) void this.createOffer(callId, participant.id);
    }
    return true;
  }

  leave() {
    const callId = this.snapshot.call?.callId;
    if (this.snapshot.call) this.requestedConversations.delete(this.snapshot.call.conversationId);
    if (callId && this.socket?.connected) {
      this.socket.emit(SOCKET_EVENTS.GROUP_CALL_LEAVE, { callId }, (response) => {
        if (response.ok) this.reset();
        else this.setSnapshot({ error: response.error ?? "Could not leave the group call" });
      });
      return;
    }
    this.reset();
  }

  dismissInvite() {
    if (this.snapshot.invite) this.requestedConversations.delete(this.snapshot.invite.conversationId);
    this.setSnapshot({ invite: null });
  }

  toggleHandRaise() {
    const participant = this.localParticipant();
    if (!participant || !this.snapshot.call) return;
    this.socket?.emit(SOCKET_EVENTS.GROUP_CALL_HAND_RAISE, {
      callId: this.snapshot.call.callId,
      handRaised: !participant.handRaised,
    });
  }

  sendReaction(reaction: GroupCallReaction) {
    if (this.snapshot.call) {
      this.socket?.emit(SOCKET_EVENTS.GROUP_CALL_REACTION, { callId: this.snapshot.call.callId, reaction });
    }
  }

  async sendMessage(text: string) {
    if (!this.snapshot.call || !text.trim()) return false;
    const response = await this.emitAck(SOCKET_EVENTS.GROUP_CALL_MESSAGE, {
      callId: this.snapshot.call.callId,
      text: text.trim(),
    });
    if (!response.ok) this.setSnapshot({ error: response.error ?? "Message was not sent" });
    return response.ok;
  }

  toggleMute() {
    const muted = !this.snapshot.micMuted;
    this.snapshot.localStream?.getAudioTracks().forEach((track) => (track.enabled = !muted));
    this.setSnapshot({ micMuted: muted });
    this.emitMediaState(muted, this.snapshot.cameraEnabled);
  }

  toggleCamera() {
    const enabled = !this.snapshot.cameraEnabled;
    this.snapshot.localStream?.getVideoTracks().forEach((track) => (track.enabled = enabled));
    this.setSnapshot({ cameraEnabled: enabled });
    this.emitMediaState(this.snapshot.micMuted, enabled);
  }

  private emitMediaState(micMuted: boolean, cameraEnabled: boolean) {
    const callId = this.snapshot.call?.callId;
    if (callId) {
      void this.emitAck(SOCKET_EVENTS.GROUP_CALL_MEDIA_STATE, {
        callId,
        micMuted,
        cameraEnabled,
      }).then((response) => {
        if (!response.ok) this.setSnapshot({ error: response.error ?? "Could not update call controls" });
      });
    }
  }

  private localParticipant() {
    return this.snapshot.call?.participants.find((p) => p.id === this.adapter.user.id);
  }

  private async acquireMedia(callType: CallType) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === "VIDEO",
      });
      this.setSnapshot({ cameraEnabled: stream.getVideoTracks().length > 0, micMuted: false, error: null });
      return stream;
    } catch (error) {
      this.setSnapshot({
        error: error instanceof Error ? error.message : "Camera or microphone permission was denied",
      });
      return null;
    }
  }

  private async loadIceConfig() {
    if (this.iceConfig && Date.now() < this.iceConfigExpiresAt) return;
    try {
      this.iceConfig = await this.apiService.getIceConfig();
      this.iceConfigExpiresAt = Date.now() + this.iceConfig.ttlSeconds * 1000;
    } catch {
      this.iceConfig = { iceServers: [], iceTransportPolicy: "all", ttlSeconds: 0 };
      this.iceConfigExpiresAt = Date.now() + 30_000;
    }
  }

  private emitAck(
    event:
      | typeof SOCKET_EVENTS.GROUP_CALL_START
      | typeof SOCKET_EVENTS.GROUP_CALL_FIND_ACTIVE
      | typeof SOCKET_EVENTS.GROUP_CALL_JOIN
      | typeof SOCKET_EVENTS.GROUP_CALL_MESSAGE
      | typeof SOCKET_EVENTS.GROUP_CALL_MEDIA_STATE,
    payload: unknown
  ): Promise<{ ok: boolean; call?: GroupCallRecord; error?: string }> {
    if (!this.socket?.connected) return Promise.resolve({ ok: false, error: "Signalling is disconnected" });
    return new Promise((resolve) => this.socket?.emit(event as any, payload as any, resolve as any));
  }

  private applyCallUpdate(call: GroupCallRecord) {
    if (call.status === "ENDED") {
      this.reset();
      return;
    }
    if (!call.participants.some((p) => p.id === this.adapter.user.id)) return;
    const activeIds = new Set(call.participants.map((p) => p.id));
    for (const [userId, pc] of this.peerConnections) {
      if (!activeIds.has(userId)) {
        pc.close();
        this.peerConnections.delete(userId);
        this.pendingIceCandidates.delete(userId);
      }
    }
    const remoteStreams = Object.fromEntries(
      Object.entries(this.snapshot.remoteStreams).filter(([userId]) => activeIds.has(userId))
    );
    this.setSnapshot({ call, remoteStreams });
  }

  private async rejoinAfterReconnect() {
    const call = this.snapshot.call;
    if (!call || !this.socket?.connected) return;

    const response = await this.emitAck(SOCKET_EVENTS.GROUP_CALL_JOIN, { callId: call.callId });
    if (!response.ok || !response.call) {
      this.reset();
      this.setSnapshot({ error: response.error ?? "Could not rejoin the group call" });
      return;
    }

    this.joinedCallIds.add(call.callId);
    this.setSnapshot({ call: response.call, invite: null, remoteStreams: {}, error: null });
    for (const participant of response.call.participants) {
      if (participant.id !== this.adapter.user.id) void this.createOffer(call.callId, participant.id);
    }
  }

  private createPeer(callId: string, userId: string) {
    const existing = this.peerConnections.get(userId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({
      iceServers: this.iceConfig?.iceServers ?? [],
      iceTransportPolicy: this.iceConfig?.iceTransportPolicy ?? "all",
    });
    this.peerConnections.set(userId, pc);
    this.snapshot.localStream?.getTracks().forEach((track) => pc.addTrack(track, this.snapshot.localStream!));
    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      this.setSnapshot({ remoteStreams: { ...this.snapshot.remoteStreams, [userId]: stream } });
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.socket?.emit(SOCKET_EVENTS.GROUP_CALL_ICE_CANDIDATE, {
          callId,
          targetUserId: userId,
          candidate: event.candidate.toJSON() as RTCIceCandidatePayload,
        });
      }
    };
    return pc;
  }

  private async createOffer(callId: string, userId: string) {
    if (!this.snapshot.localStream || this.peerConnections.has(userId)) return;
    const pc = this.createPeer(callId, userId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.socket?.emit(SOCKET_EVENTS.GROUP_CALL_OFFER, {
      callId,
      targetUserId: userId,
      sdp: { type: offer.type, sdp: offer.sdp },
    });
  }

  private async handleOffer(payload: {
    callId: string;
    fromUserId: string;
    sdp: RTCSessionDescriptionPayload;
  }) {
    if (this.snapshot.call?.callId !== payload.callId || !this.snapshot.localStream) return;
    const pc = this.createPeer(payload.callId, payload.fromUserId);
    await pc.setRemoteDescription(payload.sdp as RTCSessionDescriptionInit);
    await this.flushPendingIce(payload.fromUserId, pc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    this.socket?.emit(SOCKET_EVENTS.GROUP_CALL_ANSWER, {
      callId: payload.callId,
      targetUserId: payload.fromUserId,
      sdp: { type: answer.type, sdp: answer.sdp },
    });
  }

  private async handleAnswer(payload: {
    callId: string;
    fromUserId: string;
    sdp: RTCSessionDescriptionPayload;
  }) {
    if (this.snapshot.call?.callId !== payload.callId) return;
    const pc = this.peerConnections.get(payload.fromUserId);
    if (pc) {
      await pc.setRemoteDescription(payload.sdp as RTCSessionDescriptionInit);
      await this.flushPendingIce(payload.fromUserId, pc);
    }
  }

  private async handleIce(payload: {
    callId: string;
    fromUserId: string;
    candidate: RTCIceCandidatePayload;
  }) {
    if (this.snapshot.call?.callId !== payload.callId) return;
    if (!payload.candidate) return;
    const pc = this.peerConnections.get(payload.fromUserId) ??
      (this.snapshot.localStream ? this.createPeer(payload.callId, payload.fromUserId) : undefined);
    if (!pc?.remoteDescription) {
      const pending = this.pendingIceCandidates.get(payload.fromUserId) ?? [];
      pending.push(payload.candidate);
      this.pendingIceCandidates.set(payload.fromUserId, pending);
    } else {
      await pc.addIceCandidate(payload.candidate as RTCIceCandidateInit);
    }
  }

  private async flushPendingIce(userId: string, pc: RTCPeerConnection) {
    const candidates = this.pendingIceCandidates.get(userId) ?? [];
    this.pendingIceCandidates.delete(userId);
    for (const candidate of candidates) {
      await pc.addIceCandidate(candidate as RTCIceCandidateInit);
    }
  }

  private stopStream(stream: MediaStream) {
    stream.getTracks().forEach((track) => track.stop());
  }

  private reset() {
    const callId = this.snapshot.call?.callId;
    if (callId) this.joinedCallIds.delete(callId);
    for (const pc of this.peerConnections.values()) pc.close();
    this.peerConnections.clear();
    this.pendingIceCandidates.clear();
    this.requestedConversations.clear();
    if (this.snapshot.localStream) this.stopStream(this.snapshot.localStream);
    this.setSnapshot({ ...EMPTY });
  }

  destroy() {
    this.reset();
    if (this.socket && this.ownsSocket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
    } else if (this.socket) {
      for (const { event, handler } of this.boundHandlers) {
        this.socket.off(event as any, handler as any);
      }
    }
    this.boundHandlers.length = 0;
    this.socket = null;
    this.ownsSocket = false;
  }
}
