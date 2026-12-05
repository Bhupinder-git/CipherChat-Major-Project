import React from "react";
import { initialOf } from "../utils/formatters";

export function AvatarBadge({
  name,
  avatarUrl,
  size = "md",
  online,
  pulse = false,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  online?: boolean;
  pulse?: boolean;
}) {
  const sizes = {
    sm: "w-10 h-10 text-sm",
    md: "w-12 h-12 text-base",
    lg: "w-20 h-20 text-2xl",
    xl: "w-28 h-28 text-4xl",
  }[size];

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${pulse ? "ring-pulse" : ""}`}>
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className={`${sizes} rounded-full object-cover border border-white/20 shadow-lg`}
        />
      ) : (
        <div
          aria-hidden="true"
          className={`${sizes} rounded-full bg-gradient-to-br from-[#7C5CFF] to-[#4E8EFF] text-white font-semibold flex items-center justify-center border border-white/20 shadow-lg`}
        >
          {initialOf(name)}
        </div>
      )}
      {typeof online === "boolean" && (
        <span
          aria-label={online ? "Online" : "Offline"}
          className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-[#0d1126] ${
            online ? "bg-emerald-400" : "bg-slate-500"
          }`}
        />
      )}
    </div>
  );
}
