# Known Limitations & Honest Boundaries

1. **1-to-1 Calling Only**: Current FSM and peer negotiation manage 1-to-1 calls. Multi-party group mesh or SFU (`mediasoup`/`LiveKit`) calling is out of scope for this release.
2. **Symmetric NAT / Firewall Environments Require TURN**: Without configuring `TURN_URLS` + `TURN_SHARED_SECRET` (or static TURN credentials), peers strictly behind symmetric NATs may fail ICE negotiation using public STUN alone.
3. **Browser Reload Mid-Call**: Reloading the active browser tab clears client-side `RTCPeerConnection` objects and local `MediaStream` tracks. The backend holds the session briefly in `RECONNECTING` (`CALL_RECONNECT_GRACE_MS`) before closing cleanly as `FAILED`; WebRTC media itself cannot resume without re-acquiring hardware and completing a fresh SDP offer/answer handshake.
4. **In-Memory Presence & Rate Limiters**: Multi-instance horizontal scaling requires backing `userSockets` and `SocketRateLimiter` with Redis (`@socket.io/redis-adapter`).
5. **WebRTC Transport Encryption vs. Application-Level E2EE**: Browser WebRTC enforces DTLS-SRTP media encryption in transit, while signalling traverses the TLS Socket.IO server. Application-level out-of-band SAS key verification or Encoded Transform frame encryption is `NOT_IMPLEMENTED`.
6. **Hardware Verification**: Automated Playwright suites run with Chromium synthetic camera/microphone streams (`--use-fake-device-for-media-stream`); real hardware camera switching and cellular->Wi-Fi handoff should be tested on target physical devices before production rollout.
