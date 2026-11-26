# Groundwork Coffee — Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified collection and document path is rejected (`allow read, write: if false;`).
2. **Owner-Only Profile & Subcollections**: A user's `/users/{userId}` document, `/users/{userId}/brewRecipes/{recipeId}`, and `/users/{userId}/favorites/{productId}` are readable and writable exclusively by the authenticated, email-verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
3. **Master Gate Parent Integrity**: Subcollection documents (`brewRecipes`, `favorites`) cannot be created or mutated unless the parent `/users/{userId}` document exists (`exists(/databases/$(database)/documents/users/$(userId))`).
4. **Strict Schema & No Shadow Fields**: Every write enforces `hasAll` + `hasOnly` on creation and `affectedKeys().hasOnly(...)` on update, plus strict type, numeric bounds, enum allowlists, and string `.size()` caps.
5. **Temporal & Identity Immutability**: `uid`, `ownerId`, `recipeId`, `productId`, and `createdAt` cannot be altered after creation; `createdAt` and `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Anonymous `get(/users/userA)`.
2. **Cross-User Profile Read**: `userB` attempting `get(/users/userA)`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` creating `/users/userA`.
4. **Identity Spoofing on Create**: `userA` creating `/users/userA` with `uid: "userB"`.
5. **Shadow / Ghost Field Injection**: `userA` creating `/users/userA` with extra `isAdmin: true`.
6. **Client-Forged Timestamp**: `userA` creating `/users/userA` with past `createdAt` instead of `request.time`.
7. **Path ID Poisoning**: `userA` creating `/users/userA/brewRecipes/bad$id!with/slash` or 200-char ID.
8. **Orphaned Subcollection Write**: `userA` creating `/users/userA/brewRecipes/r1` before `/users/userA` exists.
9. **Immutable Field Tampering**: `userA` updating `/users/userA` to change `uid` or `createdAt`.
10. **Value Poisoning (Out-of-Range Dose)**: `userA` updating `brewRecipes/r1` with `doseGrams: 9999` or a 5,000-character `notes` string.
11. **Invalid Enum Injection**: `userA` creating `favorites/f1` with `kind: "admin_override"`.
12. **Blanket List Scraping**: `userB` running `list(/users)` or `list(/users/userA/brewRecipes)`.
