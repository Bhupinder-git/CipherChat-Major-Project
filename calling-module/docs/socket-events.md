# Socket.IO Signalling Event Contract

Defined strictly in `shared/src/events/socketEvents.ts` (`SOCKET_EVENTS`). Every client socket connection must authenticate in the Socket.IO handshake (`auth.token`, `Authorization: Bearer`, or cookie).

## Client -> Server Events

| Event | Payload | Ack Response | Server Authorization & Behavior |
|---|---|---|---|
| `call:initiate` | `{ receiverId, callType: "AUDIO" \| "VIDEO", clientRequestId? }` | `{ ok, call?, code?, error? }` | Checks rate limit, validates receiver exists, enforces 1-active-call rule (returns `BUSY`), creates `RINGING` record, emits `call:incoming` |
| `call:accept` | `{ callId }` | `{ ok, call?, error? }` | Receiver-only. Requires `RINGING \| INCOMING \| ACCEPTING`; clears ring timeout; transitions to `CONNECTING` |
| `call:reject` | `{ callId, reason? }` | `{ ok, call?, error? }` | Receiver-only. Transitions to `REJECTED` (`duration: 0`), emits `call:reject` + `call:state` |
| `call:cancel` | `{ callId }` | `{ ok, call?, error? }` | Caller-only while `INITIATING \| RINGING \| INCOMING`. Transitions to `CANCELLED` |
| `call:end` | `{ callId, reason? }` | `{ ok, call?, error? }` | Participant-only (`callerId` or `receiverId`). Computes `duration` if `acceptedAt` exists; transitions to `ENDED` / `FAILED` |
| `call:hold` | `{ callId }` | `{ ok, call?, error? }` | Participant-only; connected audio calls only. Atomically records `heldBy` and broadcasts the authoritative held call |
| `call:resume` | `{ callId }` | `{ ok, call?, error? }` | Only the participant in `heldBy` may resume; clears persisted hold state and broadcasts the authoritative call |
| `call:offer` | `{ callId, targetUserId, sdp, iceRestart? }` | `{ ok, error? }` | Validates caller<->receiver pair & non-terminal call; relays to `user:<targetUserId>` |
| `call:answer` | `{ callId, targetUserId, sdp }` | `{ ok, error? }` | Validates caller<->receiver pair & non-terminal call; relays to `user:<targetUserId>` |
| `call:ice-candidate` | `{ callId, targetUserId, candidate }` | `{ ok, error? }` | Validates caller<->receiver pair & non-terminal call; relays to `user:<targetUserId>` |
| `call:connected` | `{ callId }` | `{ ok, call?, error? }` | Participant-only. Transitions `CONNECTING \| RECONNECTING -> CONNECTED` |
| `call:media-state` | `{ callId, micMuted, cameraEnabled }` | — | Relays mute/camera toggle badges to remote participant |

## Server -> Client Events

| Event | Payload | Description |
|---|---|---|
| `call:incoming` | `{ call, caller }` | Delivered to all active sockets of `receiverId` |
| `call:accept` | `{ callId, acceptedBy, call }` | Delivered to caller & receiver when call accepted |
| `call:reject` | `{ callId, rejectedBy, call }` | Delivered to both participants on rejection |
| `call:cancel` | `{ callId, cancelledBy, call }` | Delivered to both participants when caller cancels |
| `call:busy` | `{ callId?, receiverId, call? }` | Sent to caller if recipient (or caller) already has an active call |
| `call:timeout` | `{ callId, call }` | Fired when `CALL_RING_TIMEOUT_MS` expires (`status: "MISSED"`) |
| `call:end` | `{ callId, endedBy, reason, call }` | Delivered on hangup or disconnect grace expiry |
| `call:hold` | `{ callId, call, heldBy }` | Delivered to both call participants when an audio call is held |
| `call:resume` | `{ callId, call, resumedBy }` | Delivered to both call participants when the holder resumes |
| `call:state` | `{ callId, status, previousStatus?, call, timestamp }` | Authoritative FSM transition broadcast (also sent on socket reconnect if an active call exists) |
| `call:offer` | `{ callId, fromUserId, sdp, iceRestart? }` | Relayed WebRTC SDP offer |
| `call:answer` | `{ callId, fromUserId, sdp }` | Relayed WebRTC SDP answer |
| `call:ice-candidate` | `{ callId, fromUserId, candidate }` | Relayed ICE candidate |
| `call:media-state` | `{ callId, userId, micMuted, cameraEnabled }` | Remote peer mic/camera UI badge sync |
| `presence:list` / `presence:update` | `{ onlineUserIds }` / `{ userId, online }` | Standalone/namespace user reachability status |
