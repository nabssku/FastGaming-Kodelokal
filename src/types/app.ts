export interface BranchDTO {
  id: string;
  slug: string;
  name: string;
  address: string;
  phone: string;
  mapsUrl: string | null;
  instagramHandle: string;
  tiktokHandle: string;
  openHour: number;
  closeHour: number;
  minBookingHours: number;
  bookingRules: string;
  logoUrl: string;
  ogImageUrl: string;
  qrisImageUrl: string;
  qrisMerchantName: string;
  isActive: boolean;
}

export interface PromoBannerDTO {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuItemDTO {
  id: string;
  branchId: string;
  name: string;
  category: "MAKANAN" | "MINUMAN" | "SNACK" | "PAKET";
  description: string;
  price: number;
  imageUrl: string;
  isAvailable: boolean;
  sortOrder: number;
}

export interface RoomModeDTO {
  id: string;
  categoryId?: string;
  slug: string;
  name: string;
  description: string;
  pricePerHour: number;
  sortOrder?: number;
  isActive?: boolean;
}

export interface CategoryAvailabilityDTO {
  id: string;
  slug: string;
  name: string;
  description: string;
  consoleType: string;
  totalUnits: number;
  availableCount: number;
  isFullBook: boolean;
  modes: RoomModeDTO[];
}

export interface StartSlotDTO {
  hour: number;
  label: string;
  availableCount: number;
  isFullBook: boolean;
}

export interface EndSlotDTO {
  hour: number;
  label: string;
  durationHours: number;
  availableCount: number;
  isFullBook: boolean;
}

export interface PromotionEvaluationDTO {
  eligible: boolean;
  reason: string | null;
  discountAmount: number;
  finalAmount: number;
}

export interface PromotionDTO {
  id: string;
  type: "SPECIAL_OFFER" | "PROMO_CODE";
  code: string | null;
  title: string;
  description: string;
  discountType: "FIXED" | "PERCENTAGE";
  discountValue: number;
  maxDiscountAmount: number | null;
  applicableTo: "BOOKING" | "FOOD" | "BOTH";
  minPurchaseAmount: number;
  minDurationHours: number;
  applicableCategoryIds: string[];
  requirements: string[];
  requiresProofUpload: boolean;
  startsAt: string;
  endsAt: string;
  usageLimit: number | null;
  usageCount: number;
  perUserLimit: number | null;
  isActive: boolean;
  scheduleStatus?: "ACTIVE" | "SCHEDULED" | "EXPIRED" | "QUOTA_FULL" | "INACTIVE";
  evaluation?: PromotionEvaluationDTO;
}

export interface SelectedPromoState {
  promo: PromotionDTO;
  discountAmount: number;
  finalAmount: number;
  proofUrls: string[];
}

export interface CustomerBookingDTO {
  id: string;
  bookingCode: string;
  branchId: string;
  branchName: string;
  branchPhone: string;
  branchAddress?: string;
  qrisImageUrl: string;
  qrisMerchantName: string;
  categoryName: string;
  modeName: string;
  unitCode: string;
  unitName: string;
  bookingDate: string;
  startHour: number;
  endHour: number;
  durationHours: number;
  customerName: string;
  customerPhone: string;
  pricePerHour: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  promoCodeSnapshot: string | null;
  promoTitleSnapshot: string | null;
  promoProofUrls: string[];
  promoVerificationStatus:
    | "NONE"
    | "AUTO_APPLIED"
    | "PENDING_REVIEW"
    | "APPROVED"
    | "REJECTED";
  paymentMethod: "QRIS_STATIC" | "PAY_AT_COUNTER";
  paymentStatus:
    | "UNPAID"
    | "WAITING_VERIFICATION"
    | "PAID"
    | "REJECTED"
    | "REFUNDED";
  paymentProofUrl: string | null;
  bookingStatus:
    | "PENDING"
    | "CONFIRMED"
    | "CHECKED_IN"
    | "COMPLETED"
    | "CANCELLED";
  isWalkIn: boolean;
  notes: string | null;
  adminNote: string | null;
  createdAt: string;
  canCancel?: boolean;
}

export interface CustomerFoodOrderDTO {
  id: string;
  orderCode: string;
  branchName: string;
  qrisImageUrl: string;
  qrisMerchantName: string;
  roomLabel: string;
  customerName: string;
  customerPhone: string;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  promoCodeSnapshot: string | null;
  promoTitleSnapshot: string | null;
  promoProofUrls: string[];
  promoVerificationStatus:
    | "NONE"
    | "AUTO_APPLIED"
    | "PENDING_REVIEW"
    | "APPROVED"
    | "REJECTED";
  paymentMethod: "QRIS_STATIC" | "PAY_AT_COUNTER";
  paymentStatus:
    | "UNPAID"
    | "WAITING_VERIFICATION"
    | "PAID"
    | "REJECTED"
    | "REFUNDED";
  paymentProofUrl: string | null;
  orderStatus: "PENDING" | "PREPARING" | "DELIVERED" | "CANCELLED";
  notes: string | null;
  adminNote: string | null;
  createdAt: string;
  items: Array<{
    id?: string;
    itemName: string;
    unitPrice: number;
    quantity: number;
    subtotal: number;
  }>;
}
