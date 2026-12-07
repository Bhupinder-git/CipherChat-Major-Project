import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GroupCallRecord } from "@cipherchat-calling/shared";
import { GroupCallView } from "./GroupCallView";
import type { GroupCallManager, GroupCallSnapshot } from "../services/groupCallManager";

describe("GroupCallView", () => {
  it("renders a responsive participant grid and call-scoped chat", () => {
    const call: GroupCallRecord = {
      callId: "room-1",
      conversationId: "group-1",
      callerId: "user-1",
      callType: "VIDEO",
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      participants: ["user-1", "user-2", "user-3", "user-4"].map((id) => ({
        id,
        displayName: id,
        handRaised: id === "user-3",
      })),
      messages: [{ id: "m-1", senderId: "user-2", senderName: "user-2", text: "hello", createdAt: new Date().toISOString() }],
    };
    const snapshot: GroupCallSnapshot = {
      call,
      invite: null,
      localStream: null,
      remoteStreams: {},
      micMuted: false,
      cameraEnabled: true,
      latestReaction: null,
      error: null,
    };
    const manager = {
      sendMessage: vi.fn(),
      leave: vi.fn(),
      toggleMute: vi.fn(),
      toggleCamera: vi.fn(),
      toggleHandRaise: vi.fn(),
      sendReaction: vi.fn(),
    } as unknown as GroupCallManager;
    const markup = renderToStaticMarkup(
      <GroupCallView snapshot={snapshot} currentUserId="user-1" manager={manager} />
    );

    expect(markup).toContain("grid-cols-1");
    expect(markup).toContain("sm:grid-cols-2");
    expect(markup).toContain("lg:flex-row");
    expect(markup).toContain("In-call chat");
    expect(markup).toContain("Visible only to current call participants.");
    expect(markup).toContain("hello");
    expect(markup).toContain("user-4");
    expect(markup).toContain("user-3 raised hand");
  });
});
