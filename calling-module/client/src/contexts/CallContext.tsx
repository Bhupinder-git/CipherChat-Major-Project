import React, { createContext, useContext, useEffect, useMemo } from "react";
import type { CallAuthAdapter } from "@cipherchat-calling/shared";
import { CallManager } from "../services/callManager";
import { useCall } from "../hooks/useCall";
import { IncomingCallModal } from "../components/IncomingCallModal";
import { OutgoingCallView } from "../components/OutgoingCallView";
import { ActiveCallView } from "../components/ActiveCallView";
import { CallEndedView } from "../components/CallEndedView";

type CallingContextValue = ReturnType<typeof useCall> & {
  currentUser: CallAuthAdapter["user"];
};

const CallingContext = createContext<CallingContextValue | null>(null);

/**
 * Host-ready CallingProvider.
 * CipherChat wraps its authenticated shell with <CallingProvider authAdapter={...}>
 * and reads { startAudioCall, startVideoCall, callState, apiService } via useCalling().
 */
export function CallingProvider({
  authAdapter,
  children,
}: {
  authAdapter: CallAuthAdapter;
  children: React.ReactNode;
}) {
  const manager = useMemo(
    () => new CallManager(authAdapter),
    [
      authAdapter.user.id,
      authAdapter.token,
      authAdapter.apiBaseUrl,
      authAdapter.socketUrl,
      authAdapter.socketNamespace,
    ]
  );

  useEffect(() => {
    manager.connect();
    return () => {
      manager.destroy();
    };
  }, [manager]);

  const callApi = useCall(manager);
  const value: CallingContextValue = {
    ...callApi,
    currentUser: authAdapter.user,
  };

  const {
    callState,
    activeCall,
    endedCall,
    remoteParticipant,
  } = callApi;

  const isOutgoing = callState === "INITIATING" || callState === "RINGING";
  const isIncoming = callState === "INCOMING" || callState === "ACCEPTING";
  const isActive = callState === "CONNECTING" || callState === "CONNECTED" || callState === "RECONNECTING";
  const isEndedSummary = Boolean(endedCall) && callState === endedCall?.status;

  return (
    <CallingContext.Provider value={value}>
      {children}

      {isIncoming && activeCall && remoteParticipant && (
        <IncomingCallModal
          call={activeCall}
          caller={remoteParticipant}
          accepting={callState === "ACCEPTING"}
          onAccept={() => void callApi.acceptCall()}
          onReject={() => void callApi.rejectCall()}
        />
      )}

      {isOutgoing && remoteParticipant && (
        <OutgoingCallView
          callType={activeCall?.callType ?? (callApi.cameraEnabled ? "VIDEO" : "AUDIO")}
          status={callState}
          recipient={remoteParticipant}
          localStream={callApi.localStream}
          cameraEnabled={callApi.cameraEnabled}
          mediaError={callApi.mediaError}
          onCancel={() => void callApi.cancelCall()}
        />
      )}

      {isActive && activeCall && remoteParticipant && (
        <ActiveCallView
          call={activeCall}
          currentUserId={authAdapter.user.id}
          status={callState}
          remoteParticipant={remoteParticipant}
          localStream={callApi.localStream}
          remoteStream={callApi.remoteStream}
          micMuted={callApi.micMuted}
          cameraEnabled={callApi.cameraEnabled}
          screenShareStream={callApi.screenShareStream}
          screenSharing={callApi.screenSharing}
          screenShareStarting={callApi.screenShareStarting}
          screenShareUnavailableReason={callApi.screenShareUnavailableReason}
          remoteMicMuted={callApi.remoteMicMuted}
          remoteCameraEnabled={callApi.remoteCameraEnabled}
          durationSeconds={callApi.durationSeconds}
          connectionQuality={callApi.connectionQuality}
          mediaError={callApi.mediaError}
          callError={callApi.signalingError}
          devices={callApi.devices}
          selectedAudioInputId={callApi.selectedAudioInputId}
          selectedVideoInputId={callApi.selectedVideoInputId}
          onToggleMute={callApi.toggleMute}
          onToggleHold={callApi.toggleHold}
          onToggleCamera={callApi.toggleCamera}
          onToggleScreenShare={callApi.toggleScreenShare}
          onSwitchMicrophone={callApi.switchMicrophone}
          onSwitchCamera={callApi.switchCamera}
          onEndCall={() => void callApi.endCall("completed")}
        />
      )}

      {isEndedSummary && endedCall && remoteParticipant && (
        <CallEndedView
          call={endedCall}
          remoteParticipant={remoteParticipant}
          onRecall={() => {
            callApi.dismissEndedScreen();
            if (endedCall.callType === "VIDEO") {
              void callApi.startVideoCall(remoteParticipant);
            } else {
              void callApi.startAudioCall(remoteParticipant);
            }
          }}
          onClose={callApi.dismissEndedScreen}
        />
      )}
    </CallingContext.Provider>
  );
}

export function useCalling(): CallingContextValue {
  const ctx = useContext(CallingContext);
  if (!ctx) throw new Error("useCalling must be used inside <CallingProvider>");
  return ctx;
}
