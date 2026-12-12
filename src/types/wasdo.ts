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

export type CafePayoutMethod = 'upi' | 'bank';

export interface CafePayoutDetails {
  payoutMethod: CafePayoutMethod;
  accountHolderName: string;
  upiId?: string;
  bankAccountNumber?: string;
  ifscCode?: string;
  bankName?: string;
  /** Optional Razorpay Route Linked Account ID (acc_...) for automated split transfers */
  razorpayAccountId?: string;
}

export interface Cafe {
  id: string;
  name: string;
  city: string;
  area: string;
  address: string;
  openHours: string;
  description?: string;
  hourlyPcPrice: number;
  pcSpecs: PCSpecs;
  hasConsoles: boolean;
  consoles: ConsoleOption[];
  snacks: SnackItem[];
  payoutDetails: CafePayoutDetails;
  imageUrl?: string;
  galleryImages?: string[];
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
export type PaymentMethodType = 'upi' | 'card' | 'wallet' | 'razorpay';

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
  stationType: 'pc' | 'console' | 'mixed';
  stationLabel: string;
  seatAssigned: string;
  selectedSeats?: string[];
  quantity: number;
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
  /** ₹5 Wasdo platform booking fee settled weekly by the cafe owner to 8248014569@ptyes */
  platformFee: number;
  /** Subtotal for stations + snacks */
  cafePayoutAmount: number;
  /** Total booking value (cafePayoutAmount + platformFee) paid to cafe */
  totalAmount: number;
  /** Amount collected online right now (totalAmount for online UPI to cafe) */
  amountPaidNow: number;
  /** Remaining amount to be collected at the cafe counter (0 for online UPI, totalAmount for Pay at Cafe) */
  balanceDueAtCafe: number;
  /** True once cafe admin marks counter balance as collected */
  cafeBalanceSettled?: boolean;
  paymentId: string;
  platformFeeUtr?: string;
  cafePaymentUtr?: string;
  paymentMode: 'razorpay_split' | 'direct_upi' | 'pay_at_cafe';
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

export type AppTab = 'explore' | 'passes' | 'profile' | 'partner' | 'platform';
