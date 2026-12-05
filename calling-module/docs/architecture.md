# CipherChat Calling Module – Architecture Overview

## 1. Design Philosophy
The **Audio & Video Calling Module** is a self-contained, workspace-isolated TypeScript system structured as three packages (`shared/`, `server/`, `client/`) with zero compile-time or runtime dependency on CipherChat's database schemas, routes, or Socket.IO events.

```
+-------------------------------------------------------------------+
|                         Frontend (client/)                        |
|  AuthAdapter / CallProvider  --->  useCall() / CallManager         |
|       |                               |               |           |
|       | (REST + Bearer/Cookie)        | (WebRTC)      | (Socket)  |
|       v                               v               v           |
|  callApiService            useLocalMedia +      callSignaling     |
|                            usePeerConnection    Service           |
+-------------------------------------------------------------------+
        |                               |               |
        | HTTP (/api/calls/*)           | P2P Media     | Socket.IO
        |                               | (STUN/TURN)   | (Namespace)
        v                               v               v
+-------------------------------------------------------------------+
|                         Backend (server/)                         |
|  AuthAdapter Interface  --->  SignalingHandler (Socket.IO)         |
|  (Standalone or Host)            |                                |
|                                  v                                |
|  CallController  ---------->  CallService (Authoritative FSM)      |
|  IceConfigService                |                                |
|                                  v                                |
|                          MongoDB (CallModel)                      |
+-------------------------------------------------------------------+
```

## 2. Core Architectural Separation
1. **Shared Contracts (`shared/`)**: Single source of truth for the 14-state Call FSM (`CALL_STATES`, `ALLOWED_CALL_TRANSITIONS`), Socket.IO event names/payloads (`SOCKET_EVENTS`), and adapter interfaces (`CallAuthAdapter`, `CallParticipantProfile`, `CallRecord`).
2. **Authoritative Backend (`server/`)**:
   - **Identity Decoupling**: `CallingAuthAdapter` abstracts token verification and profile lookup away from standalone `UserModel`, letting any host backend (including CipherChat) plug in its existing JWT + User lookup without altering calling logic.
   - **Server-Side Finite State Machine**: `CallService` enforces valid state transitions, prevents simultaneous calls (`BUSY`), handles call ringing timeouts, tracks disconnect grace periods (`RECONNECTING`), persists MongoDB `Call` documents, and authorizes every signalling packet.
   - **Credential Isolation**: `iceConfigService` injects STUN servers and optional static or time-limited HMAC TURN credentials via backend environment variables (`GET /api/calls/ice-config`). Credentials are never baked into frontend bundles.
3. **Client Layers (`client/`)**:
   - **Signalling (`callSignalingService.ts`) & Orchestration (`callManager.ts`)**: Plain TypeScript classes/services separated from React JSX.
   - **Media & PeerConnection Hooks (`useLocalMedia.ts`, `usePeerConnection.ts`, `useCall.ts`)**: Manage `getUserMedia`, device switching, mute/camera track toggling, queued ICE candidates prior to `setRemoteDescription`, polite/impolite glare avoidance, and `iceRestart` recovery.
   - **Integration Boundary (`CallContext.tsx`)**: Exposes `<CallingProvider authAdapter={...}>` and `startAudioCall(user)` / `startVideoCall(user)` alongside standalone demo pages.
