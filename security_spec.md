# Security Specification — Тяжёлый подсчёт / Calcul Greu

## 1. Data Invariants
1. Every document under `/users/{userId}` and `/users/{userId}/entries/{entryId}` is strictly private to the authenticated, email-verified Google user whose `request.auth.uid == userId`.
2. Unauthenticated users and users with `email_verified == false` are denied all reads and writes.
3. No user can list `/users` or read/write another user's `/users/{otherUid}` or `/users/{otherUid}/entries/{entryId}`.
4. Document IDs (`userId`, `entryId`) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
5. `ownerId`, `id`, `clientCreatedAt`, and `createdAt` are immutable once created.
6. `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time`.
7. All strings, maps, and numbers are bounded in type, range, and `.size()` to prevent shadow fields and payload bloat.
8. `allow list` on `/users/{userId}/entries/{entryId}` enforces `resource.data.ownerId == request.auth.uid`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/users/u1/entries`.
2. **Unverified email**: `request.auth.token.email_verified == false` writing `/users/u1`.
3. **Cross-user access**: `uid == 'u2'` reading/writing `/users/u1/entries/e1`.
4. **Shadow field injection ("Ghost Field")**: Creating entry with `{ ..., isAdmin: true }`.
5. **Owner spoofing**: Creating `/users/u1/entries/e1` with `ownerId: 'u2'`.
6. **ID poisoning**: Document path `/users/u1/entries/bad..id/../../x` or 200-char ID.
7. **Blanket user listing**: `list` on `/users`.
8. **Client timestamp forgery**: Creating entry with `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
9. **Immutable field mutation**: Updating `ownerId`, `id`, `clientCreatedAt`, or `createdAt` on an existing entry.
10. **Oversized string DoS**: `summary` or `orderComment` exceeding `300` / `500` chars.
11. **Invalid amount / type poisoning**: `amount: -500` or `amount: "1000"` or invalid `date: "not-a-date"`.
12. **Orphan entry without parent user doc**: Creating `/users/u1/entries/e1` when `/users/u1` does not exist.
