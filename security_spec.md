# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}`, `/users/{userId}/habits/{habitId}`, and `/users/{userId}/habitLogs/{logId}` is strictly owned by `userId` (`request.auth.uid == userId`) with verified email (`request.auth.token.email_verified == true`).
2. **PII Isolation**: User `email` resides only in `/users/{userId}`, which rejects `list` queries and restricts `get` strictly to the owning user.
3. **Referential Integrity**: A `Habit` cannot be created unless `/users/{userId}` exists. A `HabitLog` cannot be created unless its referenced `habitId` exists under `/users/{userId}/habits/{habitId}`.
4. **Immutable Ownership & Timestamps**: `uid`, `id`, `ownerId`, `habitId`, `date`, and `createdAt` cannot be mutated after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Arrays & Strings**: `dashboardWidgets` is bounded to `1..8` allowlisted widget strings. All string fields enforce `size()` bounds and IDs match `^[a-zA-Z0-9_\-]+$`.
6. **Zero Shadow Fields**: All `create` operations enforce `hasAll` + `hasOnly`, and all `update` operations enforce action-scoped `affectedKeys().hasOnly(...)` after full `isValid[Entity]` verification.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: `auth: null` writing to `/users/u1/habits/h1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `auth: { uid: 'u1', token: { email_verified: false } }` creating `/users/u1` -> `PERMISSION_DENIED`.
3. **Cross-User Read (PII Leak)**: `auth: { uid: 'u2', token: { email_verified: true } }` reading `/users/u1` -> `PERMISSION_DENIED`.
4. **Blanket User List Scraping**: `list` query on `/users` -> `PERMISSION_DENIED`.
5. **OwnerId Spoofing on Create**: `u1` creating `/users/u1/habits/h1` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Creating habit with `habitId` containing spaces/slashes or >128 chars -> `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Creating a habit with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
8. **Orphaned HabitLog**: Creating `/users/u1/habitLogs/log1` referencing non-existent `habitId: 'missing'` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating habit with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Updating `habitLogs` to change `habitId` or `date` -> `PERMISSION_DENIED`.
11. **Unbounded Array / Invalid Widget**: Updating `users/u1` with `dashboardWidgets: ['evil_widget']` or 9 elements -> `PERMISSION_DENIED`.
12. **Value Poisoning on Update**: Updating `habits/h1` with `title` > 80 chars or invalid `category` -> `PERMISSION_DENIED`.
