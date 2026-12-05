import React, { useEffect, useRef } from "react";
import { AlertTriangle, Phone, PhoneOff, Video } from "lucide-react";
import type { CallParticipantProfile, CallStatus, CallType } from "@cipherchat-calling/shared";
import { AvatarBadge } from "./AvatarBadge";

export function OutgoingCallView({
  callType,
  status,
  recipient,
  localStream,
  cameraEnabled,
  mediaError,
  onCancel,
}: {
  callType: CallType;
  status: CallStatus;
  recipient: CallParticipantProfile;
  localStream: MediaStream | null;
  cameraEnabled: boolean;
  mediaError: string | null;
  onCancel: () => void;
}) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const isVideo = callType === "VIDEO";

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Outgoing ${isVideo ? "video" : "audio"} call`}
      className="fixed inset-0 z-50 bg-[#050712]/90 backdrop-blur-lg flex flex-col items-center justify-center p-4"
    >
      <div className="glass-panel rounded-3xl w-full max-w-md p-6 sm:p-8 flex flex-col items-center text-center gap-5 relative overflow-hidden">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-pill text-xs font-semibold uppercase tracking-wider text-blue-300">
          {isVideo ? <Video className="w-3.5 h-3.5" aria-hidden="true" /> : <Phone className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>Outgoing {isVideo ? "Video" : "Audio"} Call</span>
        </div>

        {isVideo && cameraEnabled && localStream ? (
          <div className="w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 border border-white/15 relative">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover scale-x-[-1]"
            />
            <span className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-full bg-black/60 text-[11px] text-slate-200">
              Camera preview
            </span>
          </div>
        ) : (
          <div className="py-4">
            <AvatarBadge name={recipient.displayName} avatarUrl={recipient.avatarUrl} size="xl" pulse />
          </div>
        )}

        <div>
          <h2 className="text-2xl font-semibold text-white">{recipient.displayName}</h2>
          <p className="text-sm text-slate-300 mt-1">
            {status === "INITIATING" ? "Preparing media & calling…" : "Ringing… waiting for answer"}
          </p>
        </div>

        {mediaError && (
          <div className="w-full rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-2 text-xs text-amber-200 flex items-center gap-2 text-left">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{mediaError}</span>
          </div>
        )}

        <button
          type="button"
          aria-label="Cancel call"
          onClick={onCancel}
          className="mt-2 w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white inline-flex items-center justify-center shadow-lg transition active:scale-95"
          title="Cancel call"
        >
          <PhoneOff className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
