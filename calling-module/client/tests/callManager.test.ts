import { describe, expect, it, vi } from "vitest";
import type { CallAuthAdapter } from "@cipherchat-calling/shared";
import { CallManager } from "../src/services/callManager";
import { playCallToneBurst } from "../src/hooks/useCallRingtone";

const adapter: CallAuthAdapter = {
  user: { id: "local-user", displayName: "Local user" },
  apiBaseUrl: "http://localhost:4000/api",
  socketUrl: "http://localhost:4000",
};

describe("call controls", () => {
  it("sends keypad tones through the active audio sender", () => {
    const insertDTMF = vi.fn();
    const sender = {
      track: { kind: "audio" },
      dtmf: { canInsertDTMF: true, insertDTMF },
    };
    const manager = new CallManager(adapter);
    (manager as unknown as { pc: RTCPeerConnection }).pc = {
      getSenders: () => [sender],
    } as unknown as RTCPeerConnection;

    expect(manager.sendDtmfTone("5")).toBe(true);
    expect(insertDTMF).toHaveBeenCalledWith("5");
    expect(manager.sendDtmfTone("x")).toBe(false);
    expect(manager.getSnapshot().signalingError).toMatch(/valid keypad tone/i);
  });

  it("generates a repeating incoming-call tone burst", () => {
    const oscillators: Array<{
      frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      addEventListener: ReturnType<typeof vi.fn>;
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }> = [];
    const context = {
      currentTime: 2,
      destination: {},
      createOscillator: () => {
        const oscillator = {
          frequency: { setValueAtTime: vi.fn() },
          start: vi.fn(),
          stop: vi.fn(),
          addEventListener: vi.fn(),
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        oscillators.push(oscillator);
        return oscillator;
      },
      createGain: () => ({
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      }),
    } as unknown as AudioContext;

    playCallToneBurst(context, "incoming");

    expect(oscillators).toHaveLength(3);
    expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(440, 2);
    expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(480, 2.22);
    expect(oscillators[2].start).toHaveBeenCalledWith(2.44);
    expect(oscillators[2].stop).toHaveBeenCalledWith(2.65);
  });
});
