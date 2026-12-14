export type UserRole = 'gamer' | 'owner';

export interface UserSession {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  isFirebaseAuth: boolean;
}

/** Backwards-compatible alias for owner components */
export type OwnerSession = UserSession;

export interface PCSpecs {
  gpu: string;
  cpu: string;
  ram: string;
  monitorHz: number;
  monitorDetails?: string;
  pcCount: number;
}

export interface ConsoleOption {
  id: string;
  name: string;
  pricePerHour: number;
  extraPlayerPricePerHour?: number;
  maxPlayersPerConsole?: number;
  count: number;
}

export interface RacingSimOption {
  id: string;
  name: string;
  wheelbaseSpec: string;
  motionAndDisplay: string;
  pricePerHour: number;
  count: number;
}

export interface VrRigOption {
  id: string;
  name: string;
  headsetSpec: string;
  playSpace: string;
  pricePerHour: number;
  count: number;
}

export type SnackCategory = 'Drink' | 'Snack' | 'Meal';

export interface SnackItem {
  id: string;
  name: string;
  category: SnackCategory;
  price: number;
  description?: string;
  imageUrl?: string;
  inStock?: boolean;
}

export type CafePayoutMethod = 'upi';

export interface CafePayoutDetails {
  payoutMethod: CafePayoutMethod;
  accountHolderName: string;
  upiId: string;
}

export interface Cafe {
  id: string;
  name: string;
  city: string;
  area: string;
  address: string;
  openHours: string;
  description?: string;
  hasPcs?: boolean;
  hourlyPcPrice: number;
  pcSpecs: PCSpecs;
  hasConsoles: boolean;
  consoles: ConsoleOption[];
  hasRacingSims?: boolean;
  racingSims?: RacingSimOption[];
  hasVrRigs?: boolean;
  vrRigs?: VrRigOption[];
  snacks: SnackItem[];
  payoutDetails: CafePayoutDetails;
  imageUrl?: string;
  galleryImages?: string[];
  specsProofImageUrl?: string;
  specsVerified?: boolean;
  ownerId: string;
  ownerEmail?: string;
  isListed?: boolean;
  createdAt: string;
}

export interface CartSnackItem {
  snackId: string;
  name: string;
  price: number;
  quantity: number;
}

export type BookingStatus = 'confirmed' | 'checked-in' | 'completed' | 'cancelled';
export type SnackOrderStatus = 'none' | 'pending' | 'preparing' | 'delivered';
export type PaymentMethodType = 'upi' | 'card' | 'wallet';
export type BookingPaymentStatus = 'pending_verification' | 'paid' | 'pay_at_cafe';

export interface SeatLock {
  bookingId: string;
  cafeId: string;
  cafeOwnerId: string;
  gamerId: string;
  date: string;
  timeSlot: string;
  durationHours: number;
  selectedSeats: string[];
  bookingStatus: BookingStatus;
  createdAt: string;
}

export interface Booking {
  id: string;
  passCode: string;
  cafeId: string;
  cafeOwnerId?: string;
  cafeName: string;
  cafeLocation: string;
  gamerId?: string;
  gamerName: string;
  gamerPhone: string;
  stationType: 'pc' | 'console' | 'racing_sim' | 'vr' | 'mixed';
  stationLabel: string;
  seatAssigned: string;
  selectedSeats?: string[];
  quantity: number;
  /** Total customers covered by this booking (PC/Sim/VR = 1 each, Console = selected squad players) */
  customerCount?: number;
  hourlyRate: number;
  date: string; // YYYY-MM-DD
  timeSlot: string; // e.g. "06:00 PM"
  durationHours: number;
  stationSubtotal: number;
  snacks: CartSnackItem[];
  snacksSubtotal: number;
  /** Wasdo Loyalty Card: free snack redeemed after every 5 visits at this cafe */
  loyaltyRewardSnackId?: string;
  loyaltyRewardSnackName?: string;
  loyaltyDiscountAmount?: number;
  /** ₹5 Wasdo gamer convenience fee collected at checkout and settled weekly by the cafe owner */
  platformFee: number;
  /** ₹5 per rig/station per hour per booking charged to the cafe (settled weekly to 8248014569@ptyes) */
  cafePlatformFee?: number;
  /** Subtotal for stations + snacks */
  cafePayoutAmount: number;
  /** Total booking value (cafePayoutAmount + platformFee convenience fee) paid by gamer */
  totalAmount: number;
  /** Amount collected online right now (totalAmount for direct UPI to cafe) */
  amountPaidNow: number;
  /** Remaining amount to be collected at the cafe counter (0 for direct UPI, totalAmount for Pay at Cafe) */
  balanceDueAtCafe: number;
  /** True once cafe admin marks counter balance as collected */
  cafeBalanceSettled?: boolean;
  paymentId: string;
  platformFeeUtr?: string;
  cafePaymentUtr?: string;
  paymentStatus?: BookingPaymentStatus;
  paymentMode: 'direct_upi' | 'pay_at_cafe';
  paymentMethod: PaymentMethodType;
  paymentDetail: string;
  bookingStatus: BookingStatus;
  snackStatus: SnackOrderStatus;
  createdAt: string;
}

export interface CafeReview {
  id: string;
  cafeId: string;
  userId: string;
  userName: string;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklySettlement {
  id: string;
  cafeId: string;
  cafeOwnerId: string;
  cafeName: string;
  weekKey: string;
  ordersCount: number;
  feeAmount: number;
  utr: string;
  status: 'submitted' | 'verified';
  createdAt: string;
  updatedAt: string;
}

export type SquadSplitTargetMode = 'cafe' | 'host';
export type SquadSplitStatus = 'open' | 'settled' | 'cancelled';
export type SquadShareStatus = 'pending' | 'paid';

export interface SquadSplit {
  id: string;
  creatorId: string;
  creatorName: string;
  bookingId?: string;
  passCode?: string;
  cafeId: string;
  cafeName: string;
  cafeLocation: string;
  stationLabel: string;
  seatAssigned: string;
  date: string;
  timeSlot: string;
  durationHours: number;
  totalAmount: number;
  squadSize: number;
  perPersonAmount: number;
  splitTargetMode: SquadSplitTargetMode;
  targetUpiId: string;
  targetPayeeName: string;
  memberIds: string[];
  status: SquadSplitStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SquadShare {
  id: string;
  squadId: string;
  userId: string;
  userName: string;
  shareAmount: number;
  paymentStatus: SquadShareStatus;
  utr?: string;
  createdAt: string;
  updatedAt: string;
}

export type AppTab = 'explore' | 'passes' | 'profile' | 'partner' | 'platform';
