# Wasdo Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity Isolation (`users/{userId}`)**: A user profile contains PII (`email`, `phone`, `bio`). Only `request.auth.uid == userId` or a verified platform admin can read it. Listing `/users` is forbidden for non-admins.
2. **Cafe Ownership Integrity (`cafes/{cafeId}`)**: Any verified signed-in user can create a cafe listing where `ownerId == request.auth.uid` and `id == cafeId`. Only that cafe's `ownerId` (or a verified platform admin) can update or delete it. `ownerId`, `id`, and `createdAt` are immutable. No personal `ownerEmail` is stored on public cafe documents.
3. **Booking Relational & Atomic Integrity (`bookings/{bookingId}` & `cafes/{cafeId}/seatLocks/{bookingId}`)**:
   - A booking cannot be created for a non-existent cafe, nor with a spoofed `cafeOwnerId` (verified via `get(/databases/$(database)/documents/cafes/$(incoming().cafeId)).data.ownerId == incoming().cafeOwnerId`).
   - Creating a booking MUST atomically create the corresponding zero-PII `/cafes/{cafeId}/seatLocks/{bookingId}` document (`existsAfter`) and vice-versa.
   - `platformFee` MUST equal `5` (server-enforced ₹5 convenience fee).
   - Full booking records (containing `gamerPhone` PII) are readable/listable ONLY by `gamerId == request.auth.uid`, `cafeOwnerId == request.auth.uid`, or a verified platform admin.
   - Terminal states (`completed`, `cancelled`) lock further state mutations for non-admins.
4. **Zero-PII Live Seat Occupancy (`cafes/{cafeId}/seatLocks/{bookingId}`)**: Contains strictly seat IDs, date, timeSlot, duration, and status (no phone, name, email, or payment IDs) so other gamers can view live seat availability securely.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must match `request.time`.
6. **Zero-PII Squad Splits (`/squadSplits/{squadId}` & `/shares/{userId}`)**:
   - Creators must match `request.auth.uid`, initialize `memberIds` to `[request.auth.uid]`, reference an existing cafe, and keep `squadSize` in `2..12` with `perPersonAmount >= 1`.
   - Invited signed-in friends may atomically/strictly append only their own `uid` to `memberIds` while `status == 'open'` and `memberIds.size() < squadSize`, and manage strictly their own `/shares/{uid}` payment record (`pending`/`paid` + optional UTR).
   - No phone/email PII is stored on squad split or share documents.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return `PERMISSION_DENIED`)

1. **PII Cross-Read on Users**: User B reads `/users/userA` (`get`).
2. **Shadow Field Injection on Cafe Create**: Owner creates `/cafes/cafe-1` with ghost field `"isVerified": true`.
3. **Owner Spoofing on Cafe Create**: User B creates `/cafes/cafe-2` with `"ownerId": "userA"`.
4. **Unverified Email Write**: User with `email_verified: false` attempts to create `/cafes/cafe-3`.
5. **Oversized ID Poisoning**: Attacker creates `/cafes/<200-char-id>` or `/cafes/bad$id!`.
6. **Booking Spoofed `cafeOwnerId`**: Gamer creates `/bookings/bkg-1` with `cafeOwnerId: "attackerUid"` instead of the actual owner of `cafeId`.
7. **Orphaned Booking (No Atomic SeatLock)**: Gamer writes `/bookings/bkg-2` without creating `/cafes/{cafeId}/seatLocks/bkg-2` in the same batch.
8. **Platform Fee Tampering**: Gamer creates `/bookings/bkg-3` with `platformFee: 0`.
9. **Booking PII Leak**: Gamer B queries or gets `/bookings/bkg-of-gamerA`.
10. **Terminal State Resurrection**: Cafe owner tries to change a `cancelled` booking back to `confirmed`.
11. **Value Poisoning on Update**: Cafe owner updates `bookingStatus` to `"hacked_status"` or a 500-char string.
12. **Client-Forged Timestamp**: Owner creates `/cafes/cafe-4` with client-supplied timestamp instead of `serverTimestamp()` (`request.time`).
