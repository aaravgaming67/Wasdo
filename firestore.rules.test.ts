/**
 * Phase 0 Dirty Dozen Security Test Specification for Wasdo Firestore Rules.
 * Run against the Firebase Emulator Suite (`firebase emulators:exec`) when testing locally.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'PII Cross-Read on /users/{userId}',
    collectionPath: '/users/userA',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Cafe Create (isVerified ghost field)',
    collectionPath: '/cafes/cafe-shadow-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'cafe-shadow-1', isVerified: true },
  },
  {
    id: 3,
    name: 'Owner Spoofing on Cafe Create',
    collectionPath: '/cafes/cafe-spoof-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'cafe-spoof-1', ownerId: 'victimOwnerUid' },
  },
  {
    id: 4,
    name: 'Unverified Email Cafe Write',
    collectionPath: '/cafes/cafe-unverified-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Oversized / Malformed Document ID Poisoning',
    collectionPath: '/cafes/bad$id!with_illegal_chars',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Spoofed cafeOwnerId on Booking Create',
    collectionPath: '/bookings/bkg-spoof-owner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'bkg-spoof-owner', cafeId: 'cafe-1', cafeOwnerId: 'attackerUid' },
  },
  {
    id: 7,
    name: 'Orphaned Booking without Atomic SeatLock',
    collectionPath: '/bookings/bkg-orphan-1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Platform Fee Tampering (platformFee: 0 instead of 5)',
    collectionPath: '/bookings/bkg-fee-tamper',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { platformFee: 0 },
  },
  {
    id: 9,
    name: 'Cross-Gamer Booking PII Read',
    collectionPath: '/bookings/bkg-gamerA',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Terminal State Resurrection (cancelled -> confirmed)',
    collectionPath: '/bookings/bkg-cancelled-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { bookingStatus: 'confirmed' },
  },
  {
    id: 11,
    name: 'Value Poisoning on Booking Status Update',
    collectionPath: '/bookings/bkg-active-1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { bookingStatus: 'hacked_status' },
  },
  {
    id: 12,
    name: 'Client-Forged createdAt Timestamp',
    collectionPath: '/cafes/cafe-forged-ts',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
];
