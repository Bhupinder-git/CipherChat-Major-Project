import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Move,
  PhoneOff,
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
  status,
  remoteParticipant,
  localStream,
  remoteStream,
  micMuted,
  cameraEnabled,
  remoteMicMuted,
  remoteCameraEnabled,
  durationSeconds,
  connectionQuality,
  mediaError,
  devices,
  selectedAudioInputId,
  selectedVideoInputId,
  onToggleMute,
  onToggleCamera,
  onSwitchMicrophone,
  onSwitchCamera,
  onEndCall,
}: {
  call: CallRecord;
  status: CallStatus;
  remoteParticipant: CallParticipantProfile;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  cameraEnabled: boolean;
  remoteMicMuted: boolean;
  remoteCameraEnabled: boolean;
  durationSeconds: number;
  connectionQuality: ConnectionQuality;
  mediaError: string | null;
  devices: MediaDeviceLists;
  selectedAudioInputId: string;
  selectedVideoInputId: string;
  onToggleMute: () => void;
  onToggleCamera: () => void;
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
  const [pipCorner, setPipCorner] = useState<"bottom-right" | "bottom-left" | "top-right">("bottom-right");

  const isVideoCall = call.callType === "VIDEO";
  const hasRemoteVideoTrack = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0 && remoteCameraEnabled);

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
  }, [remoteStream]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, cameraEnabled]);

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

  const statusLabel =
    status === "CONNECTING"
      ? "Connecting…"
      : status === "RECONNECTING"
      ? "Reconnecting…"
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
      <audio ref={remoteAudioRef} autoPlay playsInline />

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

            {/* Movable Picture-in-Picture Local Preview */}
            <div
              className={`call-video-tile absolute z-20 w-32 sm:w-44 aspect-video rounded-2xl overflow-hidden ${
                pipCorner === "bottom-right"
                  ? "bottom-3 right-3"
                  : pipCorner === "bottom-left"
                  ? "bottom-3 left-3"
                  : "top-3 right-3"
              }`}
            >
              {cameraEnabled && localStream ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center call-text-muted text-xs gap-1">
                  <VideoOff className="w-4 h-4" aria-hidden="true" />
                  <span>Camera off</span>
                </div>
              )}
              <button
                type="button"
                aria-label="Move local video corner"
                onClick={cyclePipCorner}
                className="call-control absolute top-1.5 right-1.5 w-6 h-6 rounded-full inline-flex items-center justify-center"
                title="Move self-view"
              >
                <Move className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center text-center gap-4 p-6">
            <AvatarBadge
              name={remoteParticipant.displayName}
              avatarUrl={remoteParticipant.avatarUrl}
              size="xl"
              pulse={status === "CONNECTED"}
            />
            <div>
              <h3 className="text-2xl font-semibold call-text-primary">{remoteParticipant.displayName}</h3>
              <p className="text-sm call-text-accent mt-1 font-mono tabular-nums">{statusLabel}</p>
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

        {mediaError && (
          <div className="call-alert-warning absolute bottom-3 left-3 max-w-xs z-20 rounded-xl px-3 py-2 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{mediaError}</span>
          </div>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <footer className="call-panel glass-panel rounded-2xl px-6 py-4 flex items-center justify-center gap-4 sm:gap-6 z-20 shrink-0">
        <button
          type="button"
          aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
          aria-pressed={micMuted}
          onClick={onToggleMute}
          className={`w-14 h-14 rounded-full inline-flex items-center justify-center transition active:scale-95 ${
            micMuted ? "call-control--muted" : "call-control"
          }`}
          title={micMuted ? "Unmute" : "Mute"}
        >
          {micMuted ? <MicOff className="w-6 h-6" aria-hidden="true" /> : <Mic className="w-6 h-6" aria-hidden="true" />}
        </button>

        {isVideoCall && (
          <button
            type="button"
            aria-label={cameraEnabled ? "Turn off camera" : "Turn on camera"}
            aria-pressed={!cameraEnabled}
            onClick={onToggleCamera}
            className={`w-14 h-14 rounded-full inline-flex items-center justify-center transition active:scale-95 ${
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
          className="call-danger-button w-16 h-14 rounded-full inline-flex items-center justify-center shadow-lg transition active:scale-95"
          title="End call"
        >
          <PhoneOff className="w-6 h-6" aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
