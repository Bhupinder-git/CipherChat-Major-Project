import { describe, expect, it } from "vitest";
import { toGroupCallActivity } from "./callActivities.js";

describe("toGroupCallActivity", () => {
  it("formats a completed group call with duration and historical participants", () => {
    const activity = toGroupCallActivity(
      {
        callId: "group-call-1",
        callerId: "user-1",
        callType: "VIDEO",
        participantIds: ["user-1", "user-2", "user-3"],
        createdAt: "2026-01-01T10:00:00.000Z",
        endedAt: "2026-01-01T10:01:15.000Z",
      },
      "user-2"
    );

    expect(activity).toEqual({
      id: "group-call-1",
      callId: "group-call-1",
      callType: "VIDEO",
      outcome: "completed",
      direction: "incoming",
      duration: 75,
      createdAt: "2026-01-01T10:00:00.000Z",
      isGroup: true,
      participantCount: 3,
    });
  });

  it("uses the caller and stored participants for records created before participant history existed", () => {
    const activity = toGroupCallActivity(
      {
        callId: "legacy-call",
        callerId: "user-1",
        callType: "AUDIO",
        participants: [{ id: "user-2" }],
        createdAt: new Date("2026-01-01T10:00:00.000Z"),
      },
      "user-1"
    );

    expect(activity.participantCount).toBe(2);
    expect(activity.duration).toBe(0);
    expect(activity.direction).toBe("outgoing");
  });
});
