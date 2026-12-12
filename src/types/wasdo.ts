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
  imageUrl?: string;
  galleryImages?: string[];
  ownerId: string;
  ownerEmail?: string;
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

export interface Booking {
  id: string;
  passCode: string;
  cafeId: string;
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
  totalAmount: number;
  paymentId: string;
  paymentMethod: PaymentMethodType;
  paymentDetail: string;
  bookingStatus: BookingStatus;
  snackStatus: SnackOrderStatus;
  createdAt: string;
}

export type AppTab = 'explore' | 'passes' | 'profile' | 'partner';
