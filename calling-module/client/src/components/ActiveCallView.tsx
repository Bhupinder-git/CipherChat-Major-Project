import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pin,
  ScreenShare,
  ScreenShareOff,
  Move,
  Pause,
  PhoneOff,
  Play,
  SlidersHorizontal,
  Video,
  VideoOff,
  Wifi,
} from "lucide-react";
import type {
  CallParticipantProfile,
  CallRecord,
  CallStatus,
  ConnectionQuality,
} from "@cipherchat-calling/shared";
import type { MediaDeviceLists } from "../types/calling";
import { formatCallDuration } from "../utils/formatters";
import { AvatarBadge } from "./AvatarBadge";

export function ActiveCallView({
  call,
  currentUserId,
  status,
  remoteParticipant,
  localStream,
  remoteStream,
  screenShareStream,
  screenSharing,
  screenShareStarting,
  screenShareUnavailableReason,
  micMuted,
  cameraEnabled,
  remoteMicMuted,
  remoteCameraEnabled,
  durationSeconds,
  connectionQuality,
  mediaError,
  callError,
  devices,
  selectedAudioInputId,
  selectedVideoInputId,
  onToggleMute,
  onToggleHold,
  onToggleCamera,
  onToggleScreenShare,
  onSwitchMicrophone,
  onSwitchCamera,
  onEndCall,
}: {
  call: CallRecord;
  currentUserId: string;
  status: CallStatus;
  remoteParticipant: CallParticipantProfile;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  screenShareStream: MediaStream | null;
  screenSharing: boolean;
  screenShareStarting: boolean;
  screenShareUnavailableReason: string | null;
  micMuted: boolean;
  cameraEnabled: boolean;
  remoteMicMuted: boolean;
  remoteCameraEnabled: boolean;
  durationSeconds: number;
  connectionQuality: ConnectionQuality;
  mediaError: string | null;
  callError: string | null;
  devices: MediaDeviceLists;
  selectedAudioInputId: string;
  selectedVideoInputId: string;
  onToggleMute: () => void;
  onToggleHold: () => Promise<boolean>;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onSwitchMicrophone: (id: string) => void;
  onSwitchCamera: (id: string) => void;
  onEndCall: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showDevices, setShowDevices] = useState(false);
  const [holdPending, setHoldPending] = useState(false);
  const [pipCorner, setPipCorner] = useState<"bottom-right" | "bottom-left" | "top-right">("bottom-right");
  const [pinnedParticipant, setPinnedParticipant] = useState<"remote" | "local">("remote");

  const isVideoCall = call.callType === "VIDEO";
  const isHeldByCurrentUser = call.heldBy === currentUserId;
  const isHeldByOther = Boolean(call.heldBy && !isHeldByCurrentUser);
  const hasRemoteVideoTrack = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0 && remoteCameraEnabled);
  const localPreviewStream = screenSharing ? screenShareStream : localStream;
  const hasLocalPreview = Boolean(localPreviewStream && (screenSharing || cameraEnabled));
  const visibleMediaError = mediaError ?? (!screenSharing ? screenShareUnavailableReason : null);

  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream
        ? new MediaStream(remoteStream.getAudioTracks())
        : null;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream
        ? new MediaStream(remoteStream.getVideoTracks())
        : null;
    }
  }, [remoteStream, pinnedParticipant]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localPreviewStream;
    }
  }, [localPreviewStream, cameraEnabled, screenSharing, pinnedParticipant]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const cyclePipCorner = () => {
    setPipCorner((c) =>
      c === "bottom-right" ? "bottom-left" : c === "bottom-left" ? "top-right" : "bottom-right"
    );
  };

  const toggleHold = async () => {
    if (holdPending) return;
    setHoldPending(true);
    try {
      await onToggleHold();
    } finally {
      setHoldPending(false);
    }
  };

  const statusLabel =
    status === "CONNECTING"
      ? "Connecting…"
      : status === "RECONNECTING"
      ? "Reconnecting…"
      : call.heldBy
      ? "On hold"
      : formatCallDuration(durationSeconds);

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Active ${isVideoCall ? "video" : "audio"} call with ${remoteParticipant.displayName}`}
      className="call-overlay fixed inset-0 z-50 flex flex-col justify-between p-3 sm:p-6 overflow-hidden"
    >
      {/* Hidden audio output element guarantees remote audio playback even in audio-only or remote-cam-off modes */}
      <audio ref={remoteAudioRef} autoPlay playsInline muted={Boolean(call.heldBy)} />

      {/* Top Status Bar */}
      <header className="call-panel glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3 z-20 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <AvatarBadge name={remoteParticipant.displayName} avatarUrl={remoteParticipant.avatarUrl} size="sm" />
          <div className="min-w-0">
            <h2 className="text-base font-semibold call-text-primary truncate">{remoteParticipant.displayName}</h2>
            <div className="flex items-center gap-2 text-xs call-text-secondary">
              <span className="tabular-nums font-mono">{statusLabel}</span>
              {remoteMicMuted && (
                <span className="call-pill-danger inline-flex items-center gap-1 px-2 py-0.5 rounded-full">
                  <MicOff className="w-3 h-3" aria-hidden="true" /> Muted
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            aria-label={`Connection quality: ${connectionQuality}`}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full glass-pill text-xs font-medium capitalize call-quality--${connectionQuality}`}
          >
            <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{status === "RECONNECTING" ? "Reconnecting" : connectionQuality}</span>
          </span>

          <button
            type="button"
            aria-label="Audio and video settings"
            onClick={() => setShowDevices((v) => !v)}
            className="call-control w-9 h-9 rounded-full inline-flex items-center justify-center"
            title="Switch microphone or camera"
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>

          {isVideoCall && (
            <button
              type="button"
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              onClick={() => void toggleFullscreen()}
              className="call-control w-9 h-9 rounded-full inline-flex items-center justify-center"
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" aria-hidden="true" /> : <Maximize2 className="w-4 h-4" aria-hidden="true" />}
            </button>
          )}
        </div>
      </header>

      {/* Main Media Stage */}
      <div className="call-stage relative flex-1 min-h-0 my-3 rounded-3xl overflow-hidden glass-panel flex items-center justify-center">
        {isVideoCall ? (
          <>
            {pinnedParticipant === "remote" ? (
              <>
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`call-video--remote w-full h-full ${hasRemoteVideoTrack ? "block" : "hidden"}`}
                />
                {!hasRemoteVideoTrack && (
                  <div className="flex flex-col items-center justify-center gap-4 text-center p-6">
                    <AvatarBadge
                      name={remoteParticipant.displayName}
                      avatarUrl={remoteParticipant.avatarUrl}
                      size="xl"
                      pulse={status === "CONNECTING" || status === "RECONNECTING"}
                    />
                    <p className="text-sm call-text-secondary">
                      {remoteCameraEnabled ? "Waiting for remote video…" : `${remoteParticipant.displayName} turned off their camera`}
                    </p>
                  </div>
                )}
                <div
                  className={`call-video-tile absolute z-20 w-32 sm:w-44 aspect-video rounded-2xl overflow-hidden ${
                    pipCorner === "bottom-right"
                      ? "bottom-3 right-3"
                      : pipCorner === "bottom-left"
                      ? "bottom-3 left-3"
                      : "top-3 right-3"
                  }`}
                >
                  {hasLocalPreview ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`w-full h-full ${screenSharing ? "call-video--screen-main" : "object-cover scale-x-[-1]"}`}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center call-text-muted text-xs gap-1">
                      <VideoOff className="w-4 h-4" aria-hidden="true" />
                      <span>Camera off</span>
                    </div>
                  )}
                  {screenSharing && <span className="call-video-label">Sharing screen</span>}
                  <button
                    type="button"
                    aria-label="Move local video corner"
                    onClick={cyclePipCorner}
                    className="call-control call-tile-control rounded-full inline-flex items-center justify-center"
                    title="Move self-view"
                  >
                    <Move className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <>
                {hasLocalPreview ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`call-video--local-main w-full h-full ${screenSharing ? "call-video--screen-main" : "scale-x-[-1]"}`}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-3 text-center p-6">
                    <AvatarBadge name="You" avatarUrl={null} size="xl" />
                    <p className="text-sm call-text-secondary">Your camera is off</p>
                  </div>
                )}
                {screenSharing && <span className="call-video-label call-video-label--main">Sharing screen</span>}
                <div
                  className={`call-video-tile absolute z-20 w-32 sm:w-44 aspect-video rounded-2xl overflow-hidden ${
                    pipCorner === "bottom-right"
                      ? "bottom-3 right-3"
                      : pipCorner === "bottom-left"
                      ? "bottom-3 left-3"
                      : "top-3 right-3"
                  }`}
                >
                  {hasRemoteVideoTrack ? (
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="call-video--remote w-full h-full"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center call-text-muted text-xs gap-1">
                      <AvatarBadge name={remoteParticipant.displayName} avatarUrl={remoteParticipant.avatarUrl} size="sm" />
                      <span>{remoteParticipant.displayName}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label="Move remote video corner"
                    onClick={cyclePipCorner}
                    className="call-control call-tile-control rounded-full inline-flex items-center justify-center"
                    title="Move remote video"
                  >
                    <Move className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center justify-center text-center gap-4 p-6">
            <AvatarBadge
              name={remoteParticipant.displayName}
              avatarUrl={remoteParticipant.avatarUrl}
              size="xl"
              pulse={status === "CONNECTED" && !call.heldBy}
            />
            <div>
              <h3 className="text-2xl font-semibold call-text-primary">{remoteParticipant.displayName}</h3>
              <p className="text-sm call-text-accent mt-1 font-mono tabular-nums" aria-live="polite">
                {call.heldBy
                  ? isHeldByCurrentUser
                    ? "You put the call on hold"
                    : `${remoteParticipant.displayName} put the call on hold`
                  : statusLabel}
              </p>
            </div>
          </div>
        )}

        {/* Device Switcher Popover */}
        {showDevices && (
          <div className="call-panel absolute top-3 left-3 right-3 sm:left-auto sm:right-3 sm:w-72 z-30 glass-panel rounded-2xl p-4 flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide call-text-secondary">Devices</p>
            <label className="flex flex-col gap-1 text-xs call-text-secondary">
              <span>Microphone</span>
              <select
                aria-label="Select microphone"
                value={selectedAudioInputId}
                onChange={(e) => onSwitchMicrophone(e.target.value)}
                className="call-select px-2.5 py-1.5 rounded-xl"
              >
                {devices.audioInputs.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
            {isVideoCall && devices.videoInputs.length > 0 && (
              <label className="flex flex-col gap-1 text-xs call-text-secondary">
                <span>Camera</span>
                <select
                  aria-label="Select camera"
                  value={selectedVideoInputId}
                  onChange={(e) => onSwitchCamera(e.target.value)}
                  className="call-select px-2.5 py-1.5 rounded-xl"
                >
                  {devices.videoInputs.map((d, idx) => (
                    <option key={d.deviceId || idx} value={d.deviceId}>
                      {d.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {(callError || visibleMediaError) && (
          <div
            role="alert"
            className="call-alert-warning absolute bottom-3 left-3 right-3 sm:right-auto max-w-xs z-20 rounded-xl px-3 py-2 text-xs flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{callError ?? visibleMediaError}</span>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <footer className="call-control-bar call-panel glass-panel rounded-2xl px-3 sm:px-6 pt-3 sm:pt-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 flex items-center justify-center gap-3 sm:gap-6 z-20 shrink-0 w-full max-w-xl mx-auto">
        {isVideoCall && (
          <>
            <button
              type="button"
              aria-label={screenSharing ? "Stop sharing screen" : screenShareStarting ? "Starting screen share" : screenShareUnavailableReason ? "Screen sharing unavailable" : "Share screen"}
              aria-pressed={screenSharing}
              disabled={screenShareStarting || Boolean(screenShareUnavailableReason)}
              onClick={onToggleScreenShare}
              className="call-control call-secondary-control rounded-full inline-flex items-center justify-center"
              title={screenSharing ? "Stop sharing screen" : screenShareUnavailableReason ?? "Share screen"}
            >
              {screenSharing ? <ScreenShareOff className="w-5 h-5" aria-hidden="true" /> : <ScreenShare className="w-5 h-5" aria-hidden="true" />}
            </button>
            <button
              type="button"
              aria-label={pinnedParticipant === "remote" ? "Pin your video" : `Pin ${remoteParticipant.displayName}'s video`}
              aria-pressed={pinnedParticipant === "local"}
              onClick={() => setPinnedParticipant((current) => current === "remote" ? "local" : "remote")}
              className="call-control call-secondary-control rounded-full inline-flex items-center justify-center"
              title={pinnedParticipant === "remote" ? "Pin your video" : `Pin ${remoteParticipant.displayName}'s video`}
            >
              <Pin className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}
        <button
          type="button"
          aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={micMuted}
          onClick={onToggleMute}
          className={`call-main-control w-12 h-12 sm:w-14 sm:h-14 min-w-12 min-h-12 rounded-full inline-flex items-center justify-center transition active:scale-95 ${
            micMuted ? "call-control--muted" : "call-control"
          }`}
          title={micMuted ? "Unmute" : "Mute"}
        >
          {micMuted ? <MicOff className="w-6 h-6" aria-hidden="true" /> : <Mic className="w-6 h-6" aria-hidden="true" />}
        </button>

        {!isVideoCall && (
          <button
            type="button"
            aria-label={
              isHeldByCurrentUser
                ? "Resume call"
                : isHeldByOther
                ? `Call on hold by ${remoteParticipant.displayName}`
                : "Put call on hold"
            }
            aria-pressed={Boolean(call.heldBy)}
            onClick={() => void toggleHold()}
            className={`w-12 h-12 sm:w-14 sm:h-14 min-w-12 min-h-12 rounded-full inline-flex items-center justify-center transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
              call.heldBy ? "call-control--muted" : "call-control"
            }`}
            disabled={holdPending || status !== "CONNECTED" || isHeldByOther}
            title={isHeldByCurrentUser ? "Resume call" : "Put call on hold"}
          >
            {isHeldByCurrentUser ? (
              <Play className="w-6 h-6" aria-hidden="true" />
            ) : (
              <Pause className="w-6 h-6" aria-hidden="true" />
            )}
          </button>
        )}

        {isVideoCall && (
          <button
            type="button"
            aria-label={cameraEnabled ? "Turn off camera" : "Turn on camera"}
            aria-pressed={!cameraEnabled}
            onClick={onToggleCamera}
            className={`call-main-control rounded-full inline-flex items-center justify-center transition active:scale-95 ${
              !cameraEnabled
                ? "call-control--muted"
                : "call-control"
            }`}
            title={cameraEnabled ? "Camera off" : "Camera on"}
          >
            {cameraEnabled ? (
              <Video className="w-6 h-6" aria-hidden="true" />
            ) : (
              <VideoOff className="w-6 h-6" aria-hidden="true" />
            )}
          </button>
        )}

        <button
          type="button"
          aria-label="End call"
          onClick={onEndCall}
          className="call-danger-button call-end-control w-14 h-12 sm:w-16 sm:h-14 min-w-14 min-h-12 rounded-full inline-flex items-center justify-center shadow-lg transition active:scale-95"
          title="End call"
        >
          <PhoneOff className="w-6 h-6" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
