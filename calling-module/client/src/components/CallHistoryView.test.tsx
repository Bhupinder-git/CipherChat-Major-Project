import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GroupCallHistoryRecord } from "@cipherchat-calling/shared";
import { GroupCallHistoryRow } from "./CallHistoryView";

describe("GroupCallHistoryRow", () => {
  it("shows group call details and a responsive, accessible redial action", () => {
    const call: GroupCallHistoryRecord = {
      callId: "group-call-1",
      callerId: "caller-1",
      callType: "AUDIO",
      status: "ENDED",
      startedAt: new Date(0).toISOString(),
      endedAt: new Date(65_000).toISOString(),
      duration: 65,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(65_000).toISOString(),
      isGroup: true,
      conversationId: "conversation-1",
      participantCount: 3,
    };
    const markup = renderToStaticMarkup(
      <GroupCallHistoryRow
        call={call}
        currentUserId="participant-2"
        disabled={false}
        onStart={() => undefined}
      />
    );

    expect(markup).toContain("Group call · 3 participants");
    expect(markup).toContain("Completed");
    expect(markup).toContain("Incoming");
    expect(markup).toContain('aria-label="Start audio group call"');
    expect(markup).toContain("flex-col sm:flex-row");
  });
});
