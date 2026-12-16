# Security Specification — Тяжёлый подсчёт / Calcul Greu

## 1. Data Invariants
1. Every document under `/users/{userId}`, `/users/{userId}/entries/{entryId}`, and `/users/{userId}/preorders/{preorderId}` is strictly private to the authenticated, email-verified Google user whose `request.auth.uid == userId`.
2. Unauthenticated users and users with `email_verified == false` are denied all reads and writes.
3. No user can list `/users` or read/write another user's `/users/{otherUid}`, `/entries`, or `/preorders`.
4. Document IDs (`userId`, `entryId`, `preorderId`) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
5. `ownerId`, `id`, `clientCreatedAt`, and `createdAt` are immutable once created.
6. `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time`.
7. All strings, maps, lists (`hourlyMemberDurations`, `heavyItems`), and numbers are bounded in type, range, and `.size()` to prevent shadow fields and payload bloat.
8. `allow list` on `/users/{userId}/entries/{entryId}` and `/users/{userId}/preorders/{preorderId}` enforces `resource.data.ownerId == request.auth.uid`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/users/u1/entries` or `/users/u1/preorders`.
2. **Unverified email**: `request.auth.token.email_verified == false` writing `/users/u1`.
3. **Cross-user access**: `uid == 'u2'` reading/writing `/users/u1/entries/e1` or `/users/u1/preorders/p1`.
4. **Shadow field injection ("Ghost Field")**: Creating entry/preorder with `{ ..., isAdmin: true }`.
5. **Owner spoofing**: Creating `/users/u1/preorders/p1` with `ownerId: 'u2'`.
6. **ID poisoning**: Document path `/users/u1/entries/bad..id/../../x` or 200-char ID.
7. **Blanket user listing**: `list` on `/users`.
8. **Client timestamp forgery**: Creating entry or preorder with `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()`.
9. **Immutable field mutation**: Updating `ownerId`, `id`, `clientCreatedAt`, or `createdAt` on an existing entry or preorder.
10. **Oversized string DoS**: `summary`/`address` > `300` chars or `orderComment`/`comment` > `500` chars.
11. **Invalid amount / time / type poisoning**: `amount: -500`, invalid `date: "not-a-date"`, or invalid `orderTime: "99:99:99"`.
12. **Orphan child doc without parent user doc**: Creating `/users/u1/entries/e1` or `/users/u1/preorders/p1` when `/users/u1` does not exist.
