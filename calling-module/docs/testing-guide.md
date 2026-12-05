# Testing Guide

## 1. Automated Verification Suites

### Shared & Client Unit Tests (`Vitest`)
```bash
cd calling-module
npm run test:shared   # State machine transition rules & terminal guards
npm run test:client   # Duration formatting, error mapping & status descriptions
```

### Backend & Signalling Integration Tests (`Vitest` + `Supertest` + `Socket.IO` + `MongoDB`)
Requires MongoDB running locally on `127.0.0.1:27017` (or `TEST_MONGODB_URI` set).
```bash
npm run test:server
```
Covers JWT/Bearer auth, `/api/calls/ice-config`, unauthorized socket/REST rejections, SDP/ICE relay validation, busy state, reject/cancel/ring-timeout (`MISSED`), duplicate `clientRequestId` idempotency, paginated call history, disconnect recovery (`RECONNECTING -> CONNECTED -> FAILED`), and Host Auth Adapter mounting without standalone user routes.

### Two-User Real WebRTC Browser Tests (`Playwright`)
Launches headless Chromium with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream` for synthetic camera video and audio streams:
```bash
npm run test:e2e
```
Verifies real peer-to-peer Audio & Video connection establishment (`videoWidth > 0`, live `00:01+` timer), mic mute, camera toggle, busy state across 3 users, reject/cancel flows, call history persistence, host adapter view, and responsive viewports (`1440x900`, `1366x768`, `768x1024`, `390x844`).

## 2. Manual Real-Hardware & Network Checklist
Because automated CI tests use Chromium synthetic media devices on loopback (`127.0.0.1`), also manually test before production release:
- Real webcam & microphone permissions (Accept vs. Deny -> verify graceful error message & audio-only fallback).
- Device switching with 2+ microphones/webcams plugged in.
- Restrictive symmetric NAT / mobile cellular -> Wi-Fi handoff with a live **coturn TURN server** configured in `.env`.
- Browser reload mid-call to observe `RECONNECTING` -> grace termination (`FAILED`).
