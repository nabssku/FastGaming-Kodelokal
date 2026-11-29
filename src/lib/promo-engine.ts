import type { PromotionRecord } from "@/db";

export interface PromoEvaluationInput {
  promo: PromotionRecord;
  context: "BOOKING" | "FOOD";
  subtotalAmount: number;
  durationHours?: number;
  categoryId?: string;
  userUsageCount: number;
  now?: Date;
}

export interface PromoEvaluationResult {
  eligible: boolean;
  reason: string | null;
  discountAmount: number;
  finalAmount: number;
}

export function formatRupiah(amount: number): string {
  return `Rp ${Math.max(0, Math.round(amount)).toLocaleString("id-ID")}`;
}

export function evaluatePromotion(
  input: PromoEvaluationInput
): PromoEvaluationResult {
  const {
    promo,
    context,
    subtotalAmount,
    durationHours = 0,
    categoryId,
    userUsageCount,
    now = new Date(),
  } = input;

  if (!promo.isActive) {
    return {
      eligible: false,
      reason: "Promo sedang tidak aktif.",
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  const startsAt = new Date(promo.startsAt);
  const endsAt = new Date(promo.endsAt);

  if (now < startsAt) {
    return {
      eligible: false,
      reason: `Promo baru berlaku mulai ${startsAt.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })}.`,
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  if (now > endsAt) {
    return {
      eligible: false,
      reason: "Masa berlaku promo sudah berakhir.",
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  if (promo.applicableTo !== "BOTH" && promo.applicableTo !== context) {
    return {
      eligible: false,
      reason:
        promo.applicableTo === "BOOKING"
          ? "Promo ini hanya berlaku untuk Booking Ruangan/Konsol."
          : "Promo ini hanya berlaku untuk Pesan Makan.",
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  if (promo.usageLimit !== null && promo.usageCount >= promo.usageLimit) {
    return {
      eligible: false,
      reason: "Kuota pemakaian promo sudah habis.",
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  if (promo.perUserLimit !== null && userUsageCount >= promo.perUserLimit) {
    return {
      eligible: false,
      reason: `Anda sudah mencapai batas maksimal (${promo.perUserLimit}x) penggunaan promo ini.`,
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  if (promo.minPurchaseAmount > 0 && subtotalAmount < promo.minPurchaseAmount) {
    const diff = promo.minPurchaseAmount - subtotalAmount;
    return {
      eligible: false,
      reason: `Minimal transaksi ${formatRupiah(promo.minPurchaseAmount)} (kurang ${formatRupiah(diff)}).`,
      discountAmount: 0,
      finalAmount: subtotalAmount,
    };
  }

  if (context === "BOOKING") {
    if (promo.minDurationHours > 0 && durationHours < promo.minDurationHours) {
      return {
        eligible: false,
        reason: `Minimal durasi booking ${promo.minDurationHours} jam untuk promo ini.`,
        discountAmount: 0,
        finalAmount: subtotalAmount,
      };
    }

    const allowedCats = Array.isArray(promo.applicableCategoryIds)
      ? promo.applicableCategoryIds
      : [];
    if (allowedCats.length > 0 && (!categoryId || !allowedCats.includes(categoryId))) {
      return {
        eligible: false,
        reason: "Promo ini tidak berlaku untuk kategori ruangan yang dipilih.",
        discountAmount: 0,
        finalAmount: subtotalAmount,
      };
    }
  }

  let discountAmount = 0;
  if (promo.discountType === "FIXED") {
    discountAmount = Math.min(subtotalAmount, Math.max(0, promo.discountValue));
  } else {
    const rawPercent = Math.floor((subtotalAmount * promo.discountValue) / 100);
    const capped =
      promo.maxDiscountAmount !== null
        ? Math.min(rawPercent, promo.maxDiscountAmount)
        : rawPercent;
    discountAmount = Math.min(subtotalAmount, Math.max(0, capped));
  }

  return {
    eligible: true,
    reason: null,
    discountAmount,
    finalAmount: Math.max(0, subtotalAmount - discountAmount),
  };
}

export function getPromoScheduleStatus(
  promo: Pick<PromotionRecord, "isActive" | "startsAt" | "endsAt" | "usageLimit" | "usageCount">,
  now = new Date()
): "ACTIVE" | "SCHEDULED" | "EXPIRED" | "QUOTA_FULL" | "INACTIVE" {
  if (!promo.isActive) return "INACTIVE";
  const startsAt = new Date(promo.startsAt);
  const endsAt = new Date(promo.endsAt);
  if (now < startsAt) return "SCHEDULED";
  if (now > endsAt) return "EXPIRED";
  if (promo.usageLimit !== null && promo.usageCount >= promo.usageLimit) {
    return "QUOTA_FULL";
  }
  return "ACTIVE";
}
