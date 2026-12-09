# API Documentation

All REST routes are prefixed with `/api`. Protected routes require the `cipherchat_token` httpOnly cookie; missing or invalid sessions return `401 { error: "Authentication required" }`. Validation errors return `400 { error }`.

## REST Endpoints

### Health & Authentication

| Method | Route | Auth | Request Body / Query | Response & Authorization |
|---|---|---|---|---|
| `GET` | `/api/health` | Public | — | `200 { ok: true, service: "cipherchat-server" }` |
| `POST` | `/api/auth/register` | Public | `{ username, email, password }` | `201 { user }` + sets auth cookie; `409` on duplicate email/username |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200 { user }` + sets auth cookie; `401` on invalid credentials |
| `POST` | `/api/auth/logout` | Optional | — | `200 { ok: true }`, clears cookie, disconnects matching socket |
| `GET` | `/api/auth/me` | Required | — | `200 { user }` (includes `email` for self only) |
| `PATCH` | `/api/auth/me` | Required | `{ username?, avatar?, bio? }` (avatar URL is `http`/`https` or `null`; bio max 300 characters) | `200 { user }`; `409` if username taken |
| `PATCH` | `/api/auth/privacy` | Required | `{ searchVisibility?, statusVisibility?, allowGroupAdds?, ... }` | `200 { user }`; visibility settings support `everyone`, `contacts` (people you saved), or `nobody` where applicable |
| `POST` | `/api/auth/password` | Required | `{ currentPassword, newPassword }` | `200 { user }`, increments `tokenVersion`, rotates cookie |
| `DELETE` | `/api/auth/me` | Required | `{ password }` | `204`, deletes account, direct chats, updates/deletes groups |

### Users & Conversations

| Method | Route | Auth | Request Body / Query | Response & Authorization |
|---|---|---|---|---|
| `GET` | `/api/users` | Required | `?query=` | `200 { users }` (max 20, excludes current user and blocked users, respects each user's search visibility) |
| `GET` | `/api/contacts` | Required | — | `200 { contacts }`, returns saved contact profiles |
| `POST` | `/api/contacts/:userId` | Required | — | `200 { contact }`, saves a discoverable user; respects block and search visibility |
| `DELETE` | `/api/contacts/:userId` | Required | — | `200 { ok: true, contactId }`, removes a saved contact |
| `GET` | `/api/statuses` | Required | — | `200 { statuses: StatusUpdateDto[] }`, returns unexpired personal updates visible to the viewer; each status may include an authenticated media URL |
| `POST` | `/api/statuses` | Required | `multipart/form-data`: optional `text` (max 280 characters) and at most one `files` image/video | `200 { status }`; requires text or media; statuses expire after 24 hours and replacing one deletes its old media |
| `GET` | `/api/statuses/:statusId/media` | Status owner or permitted viewer | — | Streams the image/video only while the status is active and visible to the viewer |
| `DELETE` | `/api/statuses` | Required | — | `200 { ok: true }`, removes the caller's status and its media |
| `GET` | `/api/conversations` | Required | — | `200 { conversations }` sorted pinned-first then `updatedAt` desc, includes `unreadCount`, `pinned`, `archived` |
| `POST` | `/api/conversations/direct` | Required | `{ userId }` | `200 { conversation }` (upsert by sorted `participantKey`); `400` if self/missing user |
| `GET` | `/api/conversations/:id/call-activities` | Direct-conversation member | — | `200 { activities: CallActivityDto[] }`, derived from persisted call records scoped to the exact two participants; used for in-chat activity cards and media-matched callbacks, not user-authored messages; `400` for groups |
| `POST` | `/api/conversations/group` | Required | `{ name, description?, avatar?, memberIds }` | `201 { conversation }` (creator added as `creatorId`/admin); `400` on duplicates/invalid members |
| `PATCH` | `/api/conversations/:id/pin` | Member | `{ pinned: boolean }` | `200 { ok: true, pinned }` (per-user `pinnedBy`) |
| `PATCH` | `/api/conversations/:id/archive` | Member | `{ archived: boolean }` | `200 { ok: true, archived }` (per-user `archivedBy`) |
| `POST` | `/api/conversations/:id/clear` | Member | — | `200 { ok: true }`, adds user to `deletedFor` on existing messages without affecting other users |
| `POST` | `/api/conversations/:id/read` | Member | — | `200 { ok: true, conversationId, readerId, messageIds }`, marks unread messages read & emits `messages:read` |

### Group Administration (Admins = `creatorId` plus `adminIds`)

| Method | Route | Auth | Request Body | Response & Authorization |
|---|---|---|---|---|
| `PATCH` | `/api/conversations/:id/group` | Admin | `{ name?, description?, avatar?, inviteJoinApproval? }` | `200 { conversation }`, updates the persistent group About/description and emits `conversation:updated`; `403` for non-admin |
| `PUT` | `/api/conversations/:id/admins/:userId` | Admin | `{ isAdmin: boolean }` | `200 { conversation }`; target must already be a member, creator cannot be demoted, emits `conversation:updated` |
| `POST` | `/api/conversations/:id/participants` | Admin | `{ userIds: string[] }` | `200 { conversation }`, emits `conversation:updated`; `403` for non-admin |
| `DELETE` | `/api/conversations/:id/participants/:userId` | Admin or Self | — | `200 { ok, conversation }` (or `{ deleted: true }`), evicts target socket from room, emits `conversation:removed` |
| `DELETE` | `/api/conversations/:id` | Creator | — | `200 { ok: true, conversationId }`, deletes group & messages, evicts all sockets; `403` for non-creator |

`allowGroupAdds: "contacts_or_dm"` allows group adds only from a saved contact or an existing direct conversation. Removing a user's account also removes that user from other users' saved contacts.

### Messages & Ghost Mode

| Method | Route | Auth | Request Body / Query | Response & Authorization |
|---|---|---|---|---|
| `GET` | `/api/conversations/:id/messages` | Member | `?limit=50&before=` | `200 { messages, nextCursor }`; excludes `deletedFor`, redacts `deletedAt` & Ghost plaintext |
| `POST` | `/api/conversations/:id/messages` | Member | `{ text, requestId? }` | `201 { message }` (idempotent on `requestId`), emits `message:new` |
| `PATCH` | `/api/messages/:id` | Sender | `{ text }` | `200 { message }` (sets `editedAt`), emits `message:updated`; `403` for non-sender |
| `DELETE` | `/api/messages/:id` | Member / Sender | `?scope=self\|everyone` | `200`; `self` hides for requester only, `everyone` (sender-only) unsets `body` & sets `deletedAt` |
| `POST` | `/api/conversations/:id/ghost` | Member (1-on-1) | `{ text, expiresInSeconds, viewDurationSeconds }` | `201 { message }` (metadata only), emits `message:new`; `400` in groups |
| `POST` | `/api/ghost/:id/claim` | Recipient | — | `200 { text, viewDurationSeconds }` atomically once; `410` if unauthorized, claimed, or expired |
| `POST` | `/api/ghost/:id/consume` | Recipient | — | `200 { ok: true }`, marks `consumed` and `$unset`s ciphertext; `410` if invalid/expired |

## Socket.IO Events

Handshake verifies the `cipherchat_token` cookie and `tokenVersion`.

- **Client → Server**:
  - `conversation:join` (`conversationId: string`) — membership verified server-side.
  - `message:send` (`{ conversationId, text, requestId? }`, `ack`) — persists before acking.
  - `typing:start` / `typing:stop` (`{ conversationId }`) — membership verified.
  - `conversation:read` (`{ conversationId }`) — marks unread messages read and broadcasts `messages:read`.
- **Server → Client**:
  - `connection:status`, `presence:list`, `presence:update`
  - `message:new`, `message:updated`, `messages:delivered`, `messages:read`
  - `typing:update`
  - `conversation:created`, `conversation:updated`, `conversation:removed`

Calling socket contracts—including one-to-one hold/resume and membership-authorized group-call signalling—are documented in the [calling module Socket.IO event reference](../calling-module/docs/socket-events.md).
