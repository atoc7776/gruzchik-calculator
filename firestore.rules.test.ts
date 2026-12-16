/**
 * Security Rules Specification Verification Matrix (Dirty Dozen TDD)
 * Targets: /users/{userId} and /users/{userId}/entries/{entryId}
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) if available.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Unauthenticated read on /users/u1/entries',
    auth: null,
    operation: 'list',
    path: 'users/u1/entries',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write on /users/u1',
    auth: { uid: 'u1', email_verified: false },
    operation: 'create',
    path: 'users/u1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user read/write on /users/u1/entries/e1',
    auth: { uid: 'u2', email_verified: true },
    operation: 'get',
    path: 'users/u1/entries/e1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Shadow field injection (isAdmin: true)',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/e1',
    payload: { id: 'e1', ownerId: 'u1', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Owner spoofing (ownerId: u2 inside /users/u1)',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/e1',
    payload: { id: 'e1', ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. ID poisoning (oversized or invalid character ID)',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/' + 'x'.repeat(200),
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Blanket listing on /users',
    auth: { uid: 'u1', email_verified: true },
    operation: 'list',
    path: 'users',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Client timestamp forgery on createdAt',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/e1',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Immutable field mutation (clientCreatedAt / ownerId / id)',
    auth: { uid: 'u1', email_verified: true },
    operation: 'update',
    path: 'users/u1/entries/e1',
    payload: { ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Oversized string DoS (summary > 300 chars)',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/e1',
    payload: { summary: 'A'.repeat(301) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Value poisoning (negative amount or bad date)',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/e1',
    payload: { amount: -100, date: 'invalid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Orphan entry creation without /users/{userId} parent',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/entries/e1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Cross-user preorder access on /users/u1/preorders/p1',
    auth: { uid: 'u2', email_verified: true },
    operation: 'get',
    path: 'users/u1/preorders/p1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Preorder shadow field / invalid time format',
    auth: { uid: 'u1', email_verified: true },
    operation: 'create',
    path: 'users/u1/preorders/p1',
    payload: { orderTime: '99:99:99', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
] as const;
