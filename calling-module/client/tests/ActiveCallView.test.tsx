import React from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CallRecord } from "@cipherchat-calling/shared";
import { ActiveCallView } from "../src/components/ActiveCallView";

const call = {
  callId: "call-1",
  callerId: "local-user",
  receiverId: "remote-user",
  callType: "VIDEO",
  status: "CONNECTED",
  startedAt: new Date(0).toISOString(),
  duration: 0,
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
} as CallRecord;

describe("active call video controls", () => {
  it("renders screen-share and pin controls with touch-sized responsive control styling", () => {
    const markup = renderToStaticMarkup(
      <ActiveCallView
        call={call}
        status="CONNECTED"
        remoteParticipant={{ id: "remote-user", displayName: "Remote user" }}
        localStream={null}
        remoteStream={null}
        screenShareStream={null}
        screenSharing={false}
        screenShareStarting={false}
        screenShareUnavailableReason={null}
        micMuted={false}
        cameraEnabled={true}
        remoteMicMuted={false}
        remoteCameraEnabled={true}
        durationSeconds={1}
        connectionQuality="good"
        mediaError={null}
        devices={{ audioInputs: [], videoInputs: [], audioOutputs: [] }}
        selectedAudioInputId=""
        selectedVideoInputId=""
        onToggleMute={() => undefined}
        onToggleCamera={() => undefined}
        onToggleScreenShare={() => undefined}
        onSwitchMicrophone={() => undefined}
        onSwitchCamera={() => undefined}
        onEndCall={() => undefined}
      />
    );
    const styles = readFileSync(new URL("../src/call-overlay.css", import.meta.url), "utf8");

    expect(markup).toContain('aria-label="Share screen"');
    expect(markup).toContain('aria-label="Pin your video"');
    expect(markup).toContain("call-control-bar");
    expect(markup).toContain("call-secondary-control");
    expect(styles).toMatch(/@media \(max-width: 480px\)[\s\S]*?\.call-control-bar/);
    expect(styles).toMatch(/@media \(max-width: 480px\)[\s\S]*?\.call-secondary-control\s*\{[^}]*width:\s*2\.75rem/);
    expect(styles).toContain("env(safe-area-inset-bottom)");
  });
});
