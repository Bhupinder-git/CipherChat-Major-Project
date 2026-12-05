import type { CallStatus, CallType } from "@cipherchat-calling/shared";

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatCallTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function initialOf(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || "?";
}

export function mapMediaError(error: unknown, callType: CallType): string {
  const err = error as { name?: string; message?: string };
  const name = err?.name ?? "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return callType === "VIDEO"
      ? "Camera or microphone permission was denied. Please allow access in browser settings."
      : "Microphone permission was denied. Please allow microphone access in browser settings.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return callType === "VIDEO"
      ? "No camera or microphone was detected on this device."
      : "No microphone device was detected on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Your microphone or camera is already in use by another application.";
  }
  if (name === "OverconstrainedError") {
    return "The selected media device does not match required constraints.";
  }
  return err?.message || "Unable to access audio/video hardware.";
}

export function describeTerminalStatus(status: CallStatus, duration: number): string {
  switch (status) {
    case "ENDED":
      return duration > 0 ? `Call ended · ${formatCallDuration(duration)}` : "Call ended";
    case "REJECTED":
      return "Call declined";
    case "BUSY":
      return "Recipient is busy on another call";
    case "MISSED":
      return "No answer · Missed call";
    case "CANCELLED":
      return "Call cancelled";
    case "FAILED":
      return "Call connection lost";
    default:
      return status;
  }
}

export function extractApiError(err: unknown): string {
  const e = err as { response?: { data?: { error?: string } }; message?: string };
  return e?.response?.data?.error ?? e?.message ?? "Request failed";
}
