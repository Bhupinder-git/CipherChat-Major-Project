import React, { useEffect, useRef, useState } from "react";
import { Hand, Mic, MicOff, PhoneOff, Send, Video, VideoOff } from "lucide-react";
import type { GroupCallReaction } from "@cipherchat-calling/shared";
import type { GroupCallManager, GroupCallSnapshot } from "../services/groupCallManager";
import { AvatarBadge } from "./AvatarBadge";
import { useCallRingtone } from "../hooks/useCallRingtone";

const REACTIONS: GroupCallReaction[] = ["👍", "❤️", "😂", "🎉", "👏"];

function MediaTile({
  name,
  stream,
  videoEnabled,
  local = false,
  handRaised = false,
}: {
  name: string;
  stream: MediaStream | null;
  videoEnabled: boolean;
  local?: boolean;
  handRaised?: boolean;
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
    <article className="call-group-tile relative min-h-32 aspect-video overflow-hidden rounded-2xl">
      <audio ref={audioRef} autoPlay playsInline muted={local} className="sr-only" />
      {videoEnabled && stream?.getVideoTracks().length ? (
        <video ref={videoRef} autoPlay playsInline muted={local} className={`h-full w-full object-cover ${local ? "scale-x-[-1]" : ""}`} />
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-center">
          <AvatarBadge name={name} size="lg" />
          <span className="text-sm font-medium call-text-primary">{name}</span>
        </div>
      )}
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
        <span className="call-group-label max-w-[75%] truncate rounded-full px-2.5 py-1 text-xs">
          {name}{local ? " (you)" : ""}
        </span>
        {handRaised && <span aria-label={`${name} raised hand`} className="call-group-hand-active rounded-full p-1.5"><Hand size={14} /></span>}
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
  const listRef = useRef<HTMLDivElement>(null);
  const invite = snapshot.invite;
  const call = snapshot.call;
  const ringtoneError = useCallRingtone(Boolean(invite), "incoming");

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [call?.messages.length]);

  if (!call && !invite) return null;

  if (!call && invite) {
    return (
      <div className="call-overlay call-backdrop fixed inset-0 z-[60] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Group call invitation">
        <section className="call-panel glass-panel w-full max-w-sm p-6">
          <p className="text-xs uppercase tracking-widest call-text-accent">Group call</p>
          <h2 className="mt-2 text-xl font-semibold call-text-primary">{invite.caller.displayName} invited you</h2>
          <p className="mt-1 text-sm call-text-secondary">Join the call in your group conversation. Mesh calls support up to 4 people.</p>
          {snapshot.error && <p role="alert" className="call-alert-warning mt-3 rounded-xl px-3 py-2 text-sm">{snapshot.error}</p>}
          {ringtoneError && <p role="status" className="call-tone-error mt-3">{ringtoneError}</p>}
          <div className="mt-5 flex gap-3">
            <button type="button" className="call-accept-button flex-1 rounded-xl px-4 py-3 font-semibold" onClick={() => void manager.join(invite.callId, invite.callType)}>Join call</button>
            <button type="button" className="call-control rounded-xl px-4 py-3" onClick={() => manager.dismissInvite()}>Not now</button>
          </div>
        </section>
      </div>
    );
  }

  const localParticipant = call!.participants.find((p) => p.id === currentUserId);
  const onSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!message.trim() || sending) return;
    setSending(true);
    if (await manager.sendMessage(message)) setMessage("");
    setSending(false);
  };

  return (
    <div className="call-overlay fixed inset-0 z-[60] flex flex-col overflow-hidden p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Group call">
      <header className="call-panel glass-panel flex shrink-0 items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="min-w-0">
          <h2 className="call-text-primary truncate font-semibold">Group call</h2>
          <p className="text-xs call-text-secondary">{call!.participants.length} of 4 participants · Mesh call</p>
        </div>
        <button type="button" aria-label="Leave group call" title="Leave call" className="call-danger-button rounded-full p-3" onClick={() => manager.leave()}><PhoneOff size={20} /></button>
      </header>
      {snapshot.error && <p role="alert" className="call-alert-warning mt-2 rounded-xl px-3 py-2 text-sm">{snapshot.error}</p>}
      <div className="mt-3 flex min-h-0 flex-1 flex-col gap-3 lg:flex-row">
        <main className="call-panel glass-panel min-h-0 flex-1 overflow-y-auto rounded-2xl p-2 sm:p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-2">
            {call!.participants.map((participant) => (
              <MediaTile
                key={participant.id}
                name={participant.displayName}
                stream={participant.id === currentUserId ? snapshot.localStream : snapshot.remoteStreams[participant.id] ?? null}
                videoEnabled={participant.id === currentUserId ? snapshot.cameraEnabled : call!.callType === "VIDEO"}
                local={participant.id === currentUserId}
                handRaised={participant.handRaised}
              />
            ))}
          </div>
          {snapshot.latestReaction && (
            <div key={snapshot.latestReaction.id} aria-live="polite" className="call-panel glass-panel call-text-primary pointer-events-none absolute right-8 top-24 animate-bounce rounded-full p-4 text-3xl">
              {snapshot.latestReaction.reaction}
            </div>
          )}
        </main>
        <aside className="call-panel glass-panel flex max-h-[34vh] min-h-28 flex-col rounded-2xl lg:max-h-none lg:w-80">
          <div className="call-group-divider shrink-0 border-b px-4 py-3">
            <h3 className="text-sm font-semibold call-text-primary">In-call chat</h3>
            <p className="mt-1 text-[11px] call-text-muted">Visible only to current call participants.</p>
          </div>
          <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
            {call!.messages.map((item) => (
              <div key={item.id} className="text-sm">
                <p className="text-xs call-text-accent">{item.senderName}</p>
                <p className="break-words call-text-primary">{item.text}</p>
              </div>
            ))}
            {call!.messages.length === 0 && <p className="text-xs call-text-muted">Messages here are only visible during this call.</p>}
          </div>
          <form onSubmit={(event) => void onSend(event)} className="call-group-divider flex shrink-0 gap-2 border-t p-2">
            <input aria-label="In-call message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} className="call-select call-group-chat-input min-w-0 flex-1 rounded-xl px-3 py-2 text-sm" placeholder="Message call participants…" />
            <button type="submit" aria-label="Send in-call message" disabled={sending || !message.trim()} className="call-accept-button rounded-xl p-2.5 disabled:opacity-40"><Send size={17} /></button>
          </form>
        </aside>
      </div>
      <footer className="call-panel glass-panel mt-3 flex shrink-0 flex-wrap items-center justify-center gap-2 rounded-2xl p-3">
        <button type="button" aria-pressed={snapshot.micMuted} aria-label={snapshot.micMuted ? "Unmute microphone" : "Mute microphone"} onClick={() => manager.toggleMute()} className={`call-control rounded-full p-3 ${snapshot.micMuted ? "call-control--muted" : ""}`}>{snapshot.micMuted ? <MicOff /> : <Mic />}</button>
        {call!.callType === "VIDEO" && <button type="button" aria-pressed={!snapshot.cameraEnabled} aria-label={snapshot.cameraEnabled ? "Turn camera off" : "Turn camera on"} onClick={() => manager.toggleCamera()} className={`call-control rounded-full p-3 ${!snapshot.cameraEnabled ? "call-control--muted" : ""}`}>{snapshot.cameraEnabled ? <Video /> : <VideoOff />}</button>}
        <button type="button" aria-pressed={Boolean(localParticipant?.handRaised)} onClick={() => manager.toggleHandRaise()} className={`call-control inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm ${localParticipant?.handRaised ? "call-group-hand-active" : ""}`}><Hand size={18} /> Raise hand</button>
        <div className="flex gap-1" role="group" aria-label="Quick reactions">
          {REACTIONS.map((reaction) => <button key={reaction} type="button" aria-label={`Send ${reaction} reaction`} onClick={() => manager.sendReaction(reaction)} className="call-control rounded-full px-2.5 py-2 text-lg">{reaction}</button>)}
        </div>
      </footer>
    </div>
  );
}
