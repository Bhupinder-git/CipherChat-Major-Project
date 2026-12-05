import React from "react";
import { Phone, RotateCcw, Video, X } from "lucide-react";
import type { CallParticipantProfile, CallRecord } from "@cipherchat-calling/shared";
import { describeTerminalStatus } from "../utils/formatters";
import { AvatarBadge } from "./AvatarBadge";

export function CallEndedView({
  call,
  remoteParticipant,
  onRecall,
  onClose,
}: {
  call: CallRecord;
  remoteParticipant: CallParticipantProfile;
  onRecall: () => void;
  onClose: () => void;
}) {
  const isVideo = call.callType === "VIDEO";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Call ended"
      className="fixed inset-0 z-50 bg-[#050712]/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="glass-panel rounded-3xl w-full max-w-sm p-8 flex flex-col items-center text-center gap-5">
        <AvatarBadge name={remoteParticipant.displayName} avatarUrl={remoteParticipant.avatarUrl} size="lg" />

        <div>
          <h2 className="text-xl font-semibold text-white">{remoteParticipant.displayName}</h2>
          <p className="text-sm text-slate-300 mt-1">{describeTerminalStatus(call.status, call.duration)}</p>
        </div>

        <div className="w-full grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-12 rounded-2xl glass-pill hover:bg-white/15 text-slate-200 font-medium inline-flex items-center justify-center gap-2"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Close</span>
          </button>

          <button
            type="button"
            onClick={onRecall}
            className="h-12 rounded-2xl bg-gradient-to-r from-[#7C5CFF] to-[#4E8EFF] hover:opacity-95 text-white font-semibold inline-flex items-center justify-center gap-2"
          >
            {isVideo ? <Video className="w-4 h-4" aria-hidden="true" /> : <Phone className="w-4 h-4" aria-hidden="true" />}
            <span>Call Again</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onRecall}
          className="sr-only"
          aria-label="Retry call"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
