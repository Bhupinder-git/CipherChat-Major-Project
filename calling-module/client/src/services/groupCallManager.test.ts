import { describe, expect, it, vi } from "vitest";
import { SOCKET_EVENTS, type GroupCallRecord } from "@cipherchat-calling/shared";
import type { CallAuthAdapter } from "@cipherchat-calling/shared";
import { GroupCallManager, type GroupCallSnapshot } from "./groupCallManager";

class FakeSocket {
  connected = true;
  private handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  joinCall: GroupCallRecord | null = null;
  emittedEvents: string[] = [];

  on(event: string, handler: (...args: unknown[]) => void) {
    const listeners = this.handlers.get(event) ?? new Set();
    listeners.add(handler);
    this.handlers.set(event, listeners);
    return this;
  }

  off(event: string, handler: (...args: unknown[]) => void) {
    this.handlers.get(event)?.delete(handler);
    return this;
  }

  emit(event: string, ...args: unknown[]) {
    this.emittedEvents.push(event);
    if (event === SOCKET_EVENTS.GROUP_CALL_JOIN && this.joinCall) {
      const ack = args[1] as ((response: { ok: boolean; call: GroupCallRecord }) => void) | undefined;
      ack?.({ ok: true, call: this.joinCall });
    }
    return this;
  }

  trigger(event: string, ...args: unknown[]) {
    for (const handler of this.handlers.get(event) ?? []) handler(...args);
  }
}

const activeCall = (participants: GroupCallRecord["participants"]): GroupCallRecord => ({
  callId: "call-1",
  conversationId: "group-1",
  callerId: "user-1",
  callType: "VIDEO",
  status: "ACTIVE",
  participants,
  participantIds: participants.map((participant) => participant.id),
  messages: [],
  createdAt: new Date().toISOString(),
});

function createManager() {
  const socket = new FakeSocket();
  const adapter: CallAuthAdapter = {
    user: { id: "user-1", displayName: "User 1" },
    apiBaseUrl: "http://localhost",
    socketUrl: "http://localhost",
    externalSocket: socket,
  };
  const manager = new GroupCallManager(adapter);
  return { manager, socket };
}

describe("GroupCallManager", () => {
  it("preserves the active call and local media when signaling disconnects", () => {
    const { manager, socket } = createManager();
    const stopTrack = vi.fn();
    const localStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    const call = activeCall([{ id: "user-1", displayName: "User 1", handRaised: false }]);
    const snapshot: GroupCallSnapshot = {
      call,
      invite: null,
      localStream,
      remoteStreams: {},
      micMuted: false,
      cameraEnabled: true,
      screenShareStream: null,
      screenSharing: false,
      screenShareStarting: false,
      screenShareUnavailableReason: null,
      audioInputs: [],
      videoInputs: [],
      audioOutputs: [],
      selectedAudioInputId: "",
      selectedVideoInputId: "",
      signalingConnected: true,
      latestReaction: null,
      error: null,
    };
    Object.defineProperty(manager, "snapshot", { value: snapshot, writable: true });

    manager.connect();
    socket.trigger("disconnect");

    expect(manager.getSnapshot().call).toEqual(call);
    expect(manager.getSnapshot().localStream).toBe(localStream);
    expect(manager.getSnapshot().error).toContain("Reconnecting");
    expect(stopTrack).not.toHaveBeenCalled();
    manager.destroy();
  });

  it("ignores an out-of-order update that omits the local participant", () => {
    const { manager, socket } = createManager();
    const call = activeCall([{ id: "user-1", displayName: "User 1", handRaised: false }]);
    const snapshot: GroupCallSnapshot = {
      call,
      invite: null,
      localStream: null,
      remoteStreams: {},
      micMuted: false,
      cameraEnabled: true,
      screenShareStream: null,
      screenSharing: false,
      screenShareStarting: false,
      screenShareUnavailableReason: null,
      audioInputs: [],
      videoInputs: [],
      audioOutputs: [],
      selectedAudioInputId: "",
      selectedVideoInputId: "",
      signalingConnected: true,
      latestReaction: null,
      error: null,
    };
    Object.defineProperty(manager, "snapshot", { value: snapshot, writable: true });

    manager.connect();
    socket.trigger(SOCKET_EVENTS.GROUP_CALL_UPDATED, {
      call: { ...call, participants: [], participantIds: ["user-1"] },
    });

    expect(manager.getSnapshot().call).toEqual(call);
    manager.destroy();
  });

  it("rejoins the persisted group call after signaling reconnects", async () => {
    const { manager, socket } = createManager();
    const call = activeCall([{ id: "user-1", displayName: "User 1", handRaised: false }]);
    socket.joinCall = call;
    Object.defineProperty(manager, "snapshot", {
      value: {
        call,
        invite: null,
        localStream: null,
        remoteStreams: {},
        micMuted: false,
        cameraEnabled: true,
        screenShareStream: null,
        screenSharing: false,
        screenShareStarting: false,
        screenShareUnavailableReason: null,
        audioInputs: [],
        videoInputs: [],
        audioOutputs: [],
        selectedAudioInputId: "",
        selectedVideoInputId: "",
        signalingConnected: false,
        latestReaction: null,
        error: null,
      } satisfies GroupCallSnapshot,
      writable: true,
    });

    manager.connect();
    socket.trigger("disconnect");
    socket.trigger("connect");
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    expect(socket.emittedEvents).toContain(SOCKET_EVENTS.GROUP_CALL_JOIN);
    expect(manager.getSnapshot().call).toEqual(call);
    expect(manager.getSnapshot().error).toBeNull();
    manager.destroy();
  });
});
