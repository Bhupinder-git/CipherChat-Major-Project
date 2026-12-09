import React, { useEffect, useRef, useState } from "react";
import {
  Hand,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import type { GroupCallReaction } from "@cipherchat-calling/shared";
import type { GroupCallManager, GroupCallSnapshot } from "../services/groupCallManager";
import { AvatarBadge } from "./AvatarBadge";

const REACTIONS: GroupCallReaction[] = ["👍", "❤️", "😂", "🎉", "👏"];

function MediaTile({
  name,
  stream,
  videoEnabled,
  local = false,
  handRaised = false,
  micMuted = false,
}: {
  name: string;
  stream: MediaStream | null;
  videoEnabled: boolean;
  local?: boolean;
  handRaised?: boolean;
  micMuted?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
    if (audioRef.current) {
      audioRef.current.srcObject =
        !videoEnabled && stream ? new MediaStream(stream.getAudioTracks()) : null;
    }
  }, [stream, videoEnabled]);

  return (
    <article className="call-group-tile relative aspect-video min-h-28 overflow-hidden rounded-2xl">
      <audio ref={audioRef} autoPlay playsInline muted={local} className="sr-only" />
      {videoEnabled && stream?.getVideoTracks().length ? (
        <video ref={videoRef} autoPlay playsInline muted={local} className={`h-full w-full object-cover ${local ? "scale-x-[-1]" : ""}`} />
      ) : (
        <div className="call-text-primary flex h-full w-full flex-col items-center justify-center gap-2 text-center">
          <AvatarBadge name={name} size="lg" />
          <span className="max-w-[85%] truncate text-sm font-medium">{name}</span>
          {!videoEnabled && <span className="call-text-muted text-xs">Camera off</span>}
        </div>
      )}
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        <span className="call-group-chip max-w-[75%] truncate rounded-full px-2.5 py-1 text-xs">
          {name}{local ? " (you)" : ""}
        </span>
        <span className="flex items-center gap-1">
          {micMuted && <span aria-label={`${name} microphone muted`} className="call-group-chip rounded-full p-1.5"><MicOff size={13} /></span>}
          {handRaised && (
            <span aria-label={`${name} raised hand`} className="rounded-full bg-amber-400 p-1.5 text-slate-950">
              <Hand size={14} />
            </span>
          )}
        </span>
      </div>
    </article>
  );
}

export function GroupCallView({
  snapshot,
  currentUserId,
  manager,
}: {
  snapshot: GroupCallSnapshot;
  currentUserId: string;
  manager: GroupCallManager;
}) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<"participants" | "chat" | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const invite = snapshot.invite;
  const call = snapshot.call;

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [call?.messages.length]);

  if (!call && !invite) {
    return snapshot.error ? (
      <div role="status" className="call-overlay call-overlay-notice fixed bottom-4 left-1/2 z-[70] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-xl px-4 py-3 text-sm shadow-lg">
        {snapshot.error}
      </div>
    ) : null;
  }

  if (!call && invite) {
    return (
      <div className="call-overlay call-backdrop fixed inset-0 z-[60] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Group call invitation">
        <section className="call-panel glass-panel w-full max-w-sm rounded-3xl p-6">
          <p className="call-text-accent text-xs font-semibold uppercase tracking-widest">Group call</p>
          <h2 className="call-text-primary mt-2 text-xl font-semibold">{invite.caller.displayName} invited you</h2>
          <p className="call-text-secondary mt-1 text-sm">Join the call in your group conversation. Up to 4 people can join.</p>
          {snapshot.error && <p role="alert" className="call-pill-danger mt-3 rounded-xl px-3 py-2 text-sm">{snapshot.error}</p>}
          <div className="mt-5 flex gap-3">
            <button type="button" className="call-accept-button min-h-12 flex-1 rounded-xl px-4 py-3 font-semibold" onClick={() => void manager.join(invite.callId, invite.callType)}>Join call</button>
            <button type="button" className="call-control rounded-xl px-4 py-3" onClick={() => manager.dismissInvite()}>Not now</button>
          </div>
        </section>
      </div>
    );
  }

  const activeCall = call!;
  const localParticipant = activeCall.participants.find((p) => p.id === currentUserId);
  const onSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!message.trim() || sending) return;
    setSending(true);
    if (await manager.sendMessage(message)) setMessage("");
    setSending(false);
  };
  const participantList = (
    <div className="call-group-participant-list min-h-0 space-y-2 overflow-y-auto p-3">
      {activeCall.participants.map((participant) => (
        <div key={participant.id} className="flex min-w-0 items-center gap-2.5">
          <AvatarBadge name={participant.displayName} avatarUrl={participant.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="call-text-primary truncate text-sm font-medium">
              {participant.displayName}{participant.id === currentUserId ? " (you)" : ""}
            </p>
            <p className="call-text-muted text-xs">
              {participant.micMuted ? "Microphone off" : "In the call"}
            </p>
          </div>
          {participant.handRaised && <Hand aria-label={`${participant.displayName} raised hand`} size={16} className="call-text-accent shrink-0" />}
        </div>
      ))}
    </div>
  );
  const quickReactions = (
    <div className="call-group-reactions flex gap-1.5" role="group" aria-label="Quick reactions">
      {REACTIONS.map((reaction) => (
        <button key={reaction} type="button" aria-label={`Send ${reaction} reaction`} onClick={() => manager.sendReaction(reaction)} className="call-control h-10 w-10 shrink-0 rounded-full text-lg">
          {reaction}
        </button>
      ))}
    </div>
  );
  const chatContent = (
    <>
      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {activeCall.messages.map((item) => (
          <div key={item.id} className="text-sm">
            <p className="call-text-accent text-xs">{item.senderName}</p>
            <p className="call-text-primary break-words">{item.text}</p>
          </div>
        ))}
        {activeCall.messages.length === 0 && <p className="call-text-muted text-xs">Messages here are only visible during this call.</p>}
      </div>
      <form onSubmit={(event) => void onSend(event)} className="flex shrink-0 gap-2 border-t border-[var(--glass-border)] p-2">
        <input
          aria-label="In-call message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={1000}
          className="call-group-input min-w-0 flex-1 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2"
          placeholder="Message call participants…"
        />
        <button type="submit" aria-label="Send in-call message" disabled={sending || !message.trim()} className="call-group-primary rounded-xl p-2.5 disabled:opacity-40">
          <Send size={17} />
        </button>
      </form>
      <div className="call-group-mobile-reactions px-3 pb-3">{quickReactions}</div>
    </>
  );

  return (
    <div className="call-overlay call-overlay--group fixed inset-0 z-[60] flex flex-col overflow-hidden p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Group call">
      <header className="call-panel glass-panel flex shrink-0 items-center justify-between gap-3 rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="call-group-avatar hidden h-10 w-10 shrink-0 items-center justify-center rounded-full sm:flex"><Users size={19} /></span>
          <div className="min-w-0">
            <h2 className="call-text-primary truncate font-semibold">Group call</h2>
            <p className="call-text-secondary text-xs">{activeCall.participants.length} of 4 participants</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-pressed={mobilePanel === "participants"}
            aria-label={mobilePanel === "participants" ? "Hide participants" : "Show participants"}
            onClick={() => setMobilePanel((panel) => panel === "participants" ? null : "participants")}
            className="call-control call-group-mobile-toggle rounded-full p-2.5"
          >
            <Users size={18} />
          </button>
          <button
            type="button"
            aria-pressed={mobilePanel === "chat"}
            aria-label={mobilePanel === "chat" ? "Hide in-call chat" : "Show in-call chat"}
            onClick={() => setMobilePanel((panel) => panel === "chat" ? null : "chat")}
            className="call-control call-group-mobile-toggle rounded-full p-2.5"
          >
            <MessageCircle size={18} />
          </button>
          <button type="button" aria-label="Leave group call" title="Leave call" className="call-danger-button rounded-full p-3" onClick={() => manager.leave()}>
            <PhoneOff size={20} />
          </button>
        </div>
      </header>
      {snapshot.error && <p role="alert" className="call-pill-danger mt-2 rounded-xl px-3 py-2 text-sm">{snapshot.error}</p>}
      <div className="mt-2 flex min-h-0 flex-1 flex-col gap-2 lg:mt-3 lg:flex-row lg:gap-3">
        <main className="call-group-stage min-h-0 flex-1 overflow-y-auto rounded-2xl p-2 sm:p-3">
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:gap-3">
            {activeCall.participants.map((participant) => (
              <MediaTile
                key={participant.id}
                name={participant.displayName}
                stream={participant.id === currentUserId ? snapshot.localStream : snapshot.remoteStreams[participant.id] ?? null}
                videoEnabled={participant.id === currentUserId ? snapshot.cameraEnabled : participant.cameraEnabled ?? activeCall.callType === "VIDEO"}
                local={participant.id === currentUserId}
                handRaised={participant.handRaised}
                micMuted={participant.id === currentUserId ? snapshot.micMuted : participant.micMuted}
              />
            ))}
          </div>
          {snapshot.latestReaction && (
            <div key={snapshot.latestReaction.id} aria-live="polite" className="pointer-events-none absolute right-8 top-24 animate-bounce rounded-full bg-[var(--glass-input)] p-4 text-3xl">
              {snapshot.latestReaction.reaction}
            </div>
          )}
        </main>
        <aside className={`call-group-sidebar call-panel glass-panel flex min-h-0 flex-col overflow-hidden rounded-2xl ${mobilePanel ? "fixed inset-x-2 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-30 max-h-[36dvh]" : "hidden"} lg:relative lg:inset-auto lg:z-auto lg:flex lg:max-h-none lg:w-80 lg:shrink-0`}>
          <section className={`${mobilePanel === "participants" ? "flex" : "hidden"} call-group-sidebar-section min-h-0 flex-1 flex-col lg:flex`}>
            <div className="shrink-0 border-b border-[var(--glass-border)] px-4 py-3">
              <h3 className="call-text-primary text-sm font-semibold">Participants · {activeCall.participants.length}</h3>
            </div>
            {participantList}
          </section>
          <section className={`${mobilePanel === "chat" ? "flex" : "hidden"} call-group-sidebar-section min-h-0 flex-1 flex-col lg:flex`}>
            <div className="shrink-0 border-y border-[var(--glass-border)] px-4 py-3">
              <h3 className="call-text-primary text-sm font-semibold">In-call chat</h3>
              <p className="call-text-muted mt-1 text-[11px]">Visible only to current call participants.</p>
            </div>
            {chatContent}
          </section>
        </aside>
      </div>
      <footer className="call-panel glass-panel mt-2 flex shrink-0 items-center justify-center gap-2 overflow-x-auto rounded-2xl p-2 sm:mt-3 sm:gap-3 sm:p-3">
        <button type="button" aria-pressed={snapshot.micMuted} aria-label={snapshot.micMuted ? "Unmute microphone" : "Mute microphone"} onClick={() => manager.toggleMute()} className={`call-control h-12 w-12 shrink-0 rounded-full ${snapshot.micMuted ? "call-control--muted" : ""}`}>
          {snapshot.micMuted ? <MicOff /> : <Mic />}
        </button>
        {activeCall.callType === "VIDEO" && (
          <button type="button" aria-pressed={!snapshot.cameraEnabled} aria-label={snapshot.cameraEnabled ? "Turn camera off" : "Turn camera on"} onClick={() => manager.toggleCamera()} className={`call-control h-12 w-12 shrink-0 rounded-full ${!snapshot.cameraEnabled ? "call-control--muted" : ""}`}>
            {snapshot.cameraEnabled ? <Video /> : <VideoOff />}
          </button>
        )}
        <button type="button" aria-pressed={Boolean(localParticipant?.handRaised)} aria-label={localParticipant?.handRaised ? "Lower hand" : "Raise hand"} onClick={() => manager.toggleHandRaise()} className={`call-control inline-flex h-12 shrink-0 items-center gap-2 rounded-full px-3 text-sm ${localParticipant?.handRaised ? "call-group-raised-hand" : ""}`}>
          <Hand size={18} /><span className="hidden sm:inline">{localParticipant?.handRaised ? "Lower hand" : "Raise hand"}</span>
        </button>
        <div className="hidden gap-1.5 sm:flex">{quickReactions}</div>
        <button type="button" aria-label="Leave group call" onClick={() => manager.leave()} className="call-danger-button h-12 w-14 shrink-0 rounded-full">
          <PhoneOff size={20} />
        </button>
      </footer>
    </div>
  );
}
