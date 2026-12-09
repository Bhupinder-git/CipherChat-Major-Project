import { describe, expect, it } from "vitest";
import type { GroupCallDoc } from "../src/models/GroupCall.js";
import { toGroupCallHistoryRecord } from "../src/services/callHistory.js";

describe("group call history mapping", () => {
  it("preserves group details, duration, and unique participant counts", () => {
    const record = toGroupCallHistoryRecord({
      callId: "group-call-1",
      conversationId: "conversation-1",
      callerId: "user-1",
      callType: "VIDEO",
      status: "ENDED",
      participants: [{ id: "user-2", displayName: "User 2", handRaised: false }],
      participantIds: ["user-1", "user-2", "user-2"],
      messages: [],
      createdAt: new Date(0),
      endedAt: new Date(65_999),
    } satisfies GroupCallDoc);

    expect(record).toMatchObject({
      callId: "group-call-1",
      conversationId: "conversation-1",
      callerId: "user-1",
      callType: "VIDEO",
      status: "ENDED",
      isGroup: true,
      startedAt: new Date(0).toISOString(),
      endedAt: new Date(65_999).toISOString(),
      duration: 65,
      participantCount: 2,
    });
  });

  it("backfills participant counts from legacy records", () => {
    const record = toGroupCallHistoryRecord({
      callId: "legacy-group-call",
      conversationId: "conversation-1",
      callerId: "user-1",
      callType: "AUDIO",
      status: "ENDED",
      participants: [{ id: "user-2", displayName: "User 2", handRaised: false }],
      messages: [],
      createdAt: new Date(0),
    } satisfies GroupCallDoc);

    expect(record.participantCount).toBe(2);
  });
});
