import React from "react";
import { Phone, PhoneOff, Video } from "lucide-react";
import type { CallParticipantProfile, CallRecord } from "@cipherchat-calling/shared";
import { AvatarBadge } from "./AvatarBadge";
import { useCallRingtone } from "../hooks/useCallRingtone";

export function IncomingCallModal({
  call,
  caller,
  accepting,
  onAccept,
  onReject,
}: {
  call: CallRecord;
  caller: CallParticipantProfile;
  accepting: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  const isVideo = call.callType === "VIDEO";
  const ringtoneError = useCallRingtone(!accepting, "incoming");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${isVideo ? "video" : "audio"} call`}
      className="call-overlay call-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="call-panel glass-panel w-full max-w-sm p-8 flex flex-col items-center text-center gap-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-xs font-semibold uppercase tracking-wider call-text-accent">
          {isVideo ? <Video className="w-3.5 h-3.5" aria-hidden="true" /> : <Phone className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>Incoming {isVideo ? "Video" : "Audio"} Call</span>
        </div>

        <AvatarBadge name={caller.displayName} avatarUrl={caller.avatarUrl} size="xl" pulse />

        <div>
          <h2 className="text-2xl font-semibold call-text-primary">{caller.displayName}</h2>
          <p className="text-sm call-text-secondary mt-1">
            {accepting ? "Connecting media…" : isVideo ? "Wants to start a video call" : "Wants to start an audio call"}
          </p>
        </div>
        {ringtoneError && <p role="status" className="call-tone-error">{ringtoneError}</p>}

        <div className="w-full grid grid-cols-2 gap-4 pt-2">
          <button
            type="button"
            aria-label="Decline call"
            disabled={accepting}
            onClick={onReject}
            className="call-danger-button h-14 rounded-2xl font-semibold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50"
          >
            <PhoneOff className="w-5 h-5" aria-hidden="true" />
            <span>Decline</span>
          </button>

          <button
            type="button"
            aria-label="Accept call"
            disabled={accepting}
            onClick={onAccept}
            className="call-accept-button h-14 rounded-2xl font-semibold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
          >
            {isVideo ? <Video className="w-5 h-5" aria-hidden="true" /> : <Phone className="w-5 h-5" aria-hidden="true" />}
            <span>{accepting ? "Joining…" : "Accept"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
