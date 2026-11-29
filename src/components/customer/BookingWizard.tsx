"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import {
  MapPin,
  Calendar,
  Clock,
  RefreshCw,
  Info,
  Tag,
  Check,
  CheckCircle2,
  AlertTriangle,
  User,
  Phone,
  CreditCard,
  QrCode,
  Wallet,
  Upload,
  Loader2,
  ChevronDown,
  MessageCircle,
  Sparkles,
  Download,
} from "lucide-react";
import {
  formatHour,
  formatIDR,
  formatIndonesianDate,
  formatShortIndonesianDate,
  normalizeWhatsAppNumber,
} from "@/lib/format";
import { IndonesianDatePicker } from "./IndonesianDatePicker";
import { PromoSelector } from "./PromoSelector";
import type {
  BranchDTO,
  CategoryAvailabilityDTO,
  CustomerBookingDTO,
  EndSlotDTO,
  RoomModeDTO,
  SelectedPromoState,
  StartSlotDTO,
} from "@/types/app";
import styles from "./customer.module.css";

interface BookingWizardProps {
  branches: BranchDTO[];
  todayWib: string;
  defaultDate: string;
  onBookingCreated: () => Promise<void>;
  onOpenOrders: () => void;
}

const DRAFT_STORAGE_KEY = "fg_booking_draft_v1";
const HOLD_TOKEN_KEY = "fg_hold_token_v1";

function getOrCreateHoldToken(): string {
  if (typeof window === "undefined") return "";
  let token = window.sessionStorage.getItem(HOLD_TOKEN_KEY);
  if (!token) {
    token =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `hold_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(HOLD_TOKEN_KEY, token);
  }
  return token;
}

export function BookingWizard({
  branches,
  todayWib,
  defaultDate,
  onBookingCreated,
  onOpenOrders,
}: BookingWizardProps) {
  const { data: session } = useSession();
  const user = session?.user;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [branchId, setBranchId] = useState<string>(branches[0]?.id || "");
  const [bookingDate, setBookingDate] = useState<string>(defaultDate);

  // Availability states (Step 3)
  const [startHour, setStartHour] = useState<number | null>(null);
  const [endHour, setEndHour] = useState<number | null>(null);
  const [startSlots, setStartSlots] = useState<StartSlotDTO[]>([]);
  const [endSlots, setEndSlots] = useState<EndSlotDTO[]>([]);
  const [categories, setCategories] = useState<CategoryAvailabilityDTO[]>([]);
  const [loadingAvail, setLoadingAvail] = useState(false);

  const [openDropdown, setOpenDropdown] = useState<"start" | "end" | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [selectedModeId, setSelectedModeId] = useState<string>("");

  // Slot hold state (non-overlapping sticky banner)
  const [holdToken, setHoldToken] = useState<string>("");
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(null);
  const [holdUnitName, setHoldUnitName] = useState<string>("");
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(0);
  const [holdingCategory, setHoldingCategory] = useState(false);

  // Auto-refresh timer badge (30s / 60s like Treebox)
  const [refreshCountdown, setRefreshCountdown] = useState<number>(30);

  // Step 4 Customer & Payment state (null = fallback to Google profile)
  const [customerNameInput, setCustomerName] = useState<string | null>(null);
  const [customerPhoneInput, setCustomerPhone] = useState<string | null>(null);
  const customerName = customerNameInput ?? user?.name ?? "";
  const customerPhone = customerPhoneInput ?? user?.phone ?? "";

  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<
    "QRIS_STATIC" | "PAY_AT_COUNTER"
  >("QRIS_STATIC");
  const [paymentProofUrl, setPaymentProofUrl] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [selectedPromo, setSelectedPromo] = useState<SelectedPromoState | null>(
    null
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] =
    useState<CustomerBookingDTO | null>(null);

  const dropdownAreaRef = useRef<HTMLDivElement>(null);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === branchId) || branches[0],
    [branches, branchId]
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  const selectedMode: RoomModeDTO | null = useMemo(
    () =>
      selectedCategory?.modes.find((m) => m.id === selectedModeId) || null,
    [selectedCategory, selectedModeId]
  );

  const durationHours =
    startHour !== null && endHour !== null && endHour > startHour
      ? endHour - startHour
      : 0;

  const subtotalAmount =
    selectedMode && durationHours > 0
      ? selectedMode.pricePerHour * durationHours
      : 0;
  const discountAmount = selectedPromo?.discountAmount ?? 0;
  const finalTotalAmount = Math.max(0, subtotalAmount - discountAmount);

  // Init hold token & restore draft if returning from Google OAuth
  useEffect(() => {
    const token = getOrCreateHoldToken();
    const restoredRaw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    let parsedDraft: Record<string, unknown> | null = null;
    if (restoredRaw) {
      try {
        parsedDraft = JSON.parse(restoredRaw);
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        parsedDraft = null;
      }
    }

    const timer = window.setTimeout(() => {
      setHoldToken(token);
      if (parsedDraft) {
        if (typeof parsedDraft.branchId === "string") setBranchId(parsedDraft.branchId);
        if (typeof parsedDraft.bookingDate === "string") setBookingDate(parsedDraft.bookingDate);
        if (typeof parsedDraft.startHour === "number") setStartHour(parsedDraft.startHour);
        if (typeof parsedDraft.endHour === "number") setEndHour(parsedDraft.endHour);
        if (typeof parsedDraft.selectedCategoryId === "string") {
          setSelectedCategoryId(parsedDraft.selectedCategoryId);
        }
        if (typeof parsedDraft.selectedModeId === "string") {
          setSelectedModeId(parsedDraft.selectedModeId);
        }
        if (
          typeof parsedDraft.holdExpiresAt === "number" &&
          parsedDraft.holdExpiresAt > Date.now()
        ) {
          setHoldExpiresAt(parsedDraft.holdExpiresAt);
          setHoldSecondsLeft(
            Math.max(0, Math.floor((parsedDraft.holdExpiresAt - Date.now()) / 1000))
          );
          setHoldUnitName(
            typeof parsedDraft.holdUnitName === "string"
              ? parsedDraft.holdUnitName
              : ""
          );
        }
        if (parsedDraft.step === 4) setStep(4);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  // Close time dropdown on outside click
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (
        dropdownAreaRef.current &&
        !dropdownAreaRef.current.contains(e.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  const fetchAvailability = useCallback(
    async (opts?: {
      sHour?: number | null;
      eHour?: number | null;
      silent?: boolean;
    }) => {
      if (!branchId || !bookingDate) return;
      const targetStart = opts && "sHour" in opts ? opts.sHour : startHour;
      const targetEnd = opts && "eHour" in opts ? opts.eHour : endHour;

      if (!opts?.silent) setLoadingAvail(true);
      try {
        const params = new URLSearchParams({
          branchId,
          date: bookingDate,
        });
        if (targetStart !== null && targetStart !== undefined) {
          params.set("startHour", String(targetStart));
        }
        if (targetEnd !== null && targetEnd !== undefined) {
          params.set("endHour", String(targetEnd));
        }
        if (holdToken) {
          params.set("holdToken", holdToken);
        }

        const res = await fetch(`/api/booking/availability?${params.toString()}`);
        const data = await res.json();
        if (res.ok) {
          setStartSlots(data.startSlots || []);
          setEndSlots(data.endSlots || []);
          setCategories(data.categories || []);
        }
      } catch {
        // silent network retry on next tick
      } finally {
        if (!opts?.silent) setLoadingAvail(false);
      }
    },
    [branchId, bookingDate, startHour, endHour, holdToken]
  );

  // Load availability when entering Step 3 or Step 4
  useEffect(() => {
    if (step !== 3 && step !== 4) return;
    if (!branchId || !bookingDate) return;
    let active = true;

    const load = async () => {
      try {
        const params = new URLSearchParams({ branchId, date: bookingDate });
        if (startHour !== null) params.set("startHour", String(startHour));
        if (endHour !== null) params.set("endHour", String(endHour));
        if (holdToken) params.set("holdToken", holdToken);
        const res = await fetch(`/api/booking/availability?${params.toString()}`);
        const data = await res.json();
        if (active && res.ok) {
          setStartSlots(data.startSlots || []);
          setEndSlots(data.endSlots || []);
          setCategories(data.categories || []);
        }
      } catch {
        // silent
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [step, branchId, bookingDate, startHour, endHour, holdToken]);

  // Periodic refresh pill countdown (30s in step 1-2, 60s in step 3-4)
  useEffect(() => {
    const base = step >= 3 ? 60 : 30;
    const id = window.setInterval(() => {
      setRefreshCountdown((prev) => {
        if (prev <= 1 || prev > base) {
          if (step >= 3 && prev <= 1) {
            void fetchAvailability({ silent: true });
          }
          return base;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [step, fetchAvailability]);

  // Hold timer 1-second ticker
  useEffect(() => {
    if (!holdExpiresAt) return;
    const id = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((holdExpiresAt - Date.now()) / 1000)
      );
      setHoldSecondsLeft(remaining);
      if (remaining === 0) {
        setHoldExpiresAt(null);
        setHoldUnitName("");
        if (step === 4) {
          setErrorMsg(
            "Waktu penahanan ruangan habis. Silakan pilih kembali kategori ruangan."
          );
          setStep(3);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [holdExpiresAt, step]);

  const releaseHold = async () => {
    if (!holdToken) return;
    setHoldExpiresAt(null);
    setHoldSecondsLeft(0);
    setHoldUnitName("");
    try {
      await fetch(`/api/booking/hold?holdToken=${encodeURIComponent(holdToken)}`, {
        method: "DELETE",
      });
    } catch {
      // ignore
    }
  };

  const handleSelectStartHour = async (hour: number) => {
    setOpenDropdown(null);
    setStartHour(hour);
    setEndHour(null);
    setSelectedCategoryId("");
    setSelectedModeId("");
    setSelectedPromo(null);
    setErrorMsg(null);
    await releaseHold();
    await fetchAvailability({ sHour: hour, eHour: null });
  };

  const handleSelectEndHour = async (hour: number) => {
    setOpenDropdown(null);
    setEndHour(hour);
    setSelectedCategoryId("");
    setSelectedModeId("");
    setSelectedPromo(null);
    setErrorMsg(null);
    await releaseHold();
    await fetchAvailability({ sHour: startHour, eHour: hour });
  };

  const handleSelectCategory = async (cat: CategoryAvailabilityDTO) => {
    if (cat.isFullBook || startHour === null || endHour === null) return;
    setErrorMsg(null);
    setHoldingCategory(true);
    try {
      const token = holdToken || getOrCreateHoldToken();
      if (!holdToken) setHoldToken(token);

      const res = await fetch("/api/booking/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          categoryId: cat.id,
          bookingDate,
          startHour,
          endHour,
          holdToken: token,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menahan ruangan. Coba pilih jam lain.");
        await fetchAvailability();
        return;
      }

      setSelectedCategoryId(cat.id);
      const expiresTs = new Date(data.expiresAt).getTime();
      setHoldExpiresAt(expiresTs);
      setHoldSecondsLeft(typeof data.ttlSeconds === "number" ? data.ttlSeconds : 300);
      setHoldUnitName(data.unitName || "");
      setSelectedPromo(null);
      // Auto-select single mode for convenience (e.g. PS3 / PS4)
      if (cat.modes.length === 1) {
        setSelectedModeId(cat.modes[0].id);
      } else {
        setSelectedModeId("");
      }
    } catch {
      setErrorMsg("Kesalahan jaringan saat menahan ruangan.");
    } finally {
      setHoldingCategory(false);
    }
  };

  const handleGoogleSignInPreservingDraft = () => {
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          step: 4,
          branchId,
          bookingDate,
          startHour,
          endHour,
          selectedCategoryId,
          selectedModeId,
          holdExpiresAt,
          holdUnitName,
        })
      );
    } catch {
      // ignore storage errors
    }
    signIn("google");
  };

  const handleUploadPaymentProof = async (file: File | undefined) => {
    if (!file) return;
    if (!user) {
      handleGoogleSignInPreservingDraft();
      return;
    }
    setUploadingProof(true);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", "PAYMENT_PROOF");
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal mengunggah bukti bayar.");
      } else {
        setPaymentProofUrl(data.url);
      }
    } catch {
      setErrorMsg("Kesalahan jaringan saat upload bukti.");
    } finally {
      setUploadingProof(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!user) {
      handleGoogleSignInPreservingDraft();
      return;
    }
    if (!selectedBranch || !selectedCategory || !selectedMode || startHour === null || endHour === null) {
      setErrorMsg("Lengkapi pilihan jadwal dan ruangan terlebih dahulu.");
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg("Nama lengkap wajib diisi minimal 2 karakter.");
      return;
    }
    if (customerPhone.trim().length < 9) {
      setErrorMsg("Masukkan nomor WhatsApp yang aktif.");
      return;
    }
    if (
      selectedPromo?.promo.requiresProofUpload &&
      selectedPromo.proofUrls.length === 0
    ) {
      setErrorMsg(
        "Special Offer yang dipilih mewajibkan upload minimal 1 screenshot bukti (follow IG/TikTok/post story)."
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranch.id,
          categoryId: selectedCategory.id,
          modeId: selectedMode.id,
          bookingDate,
          startHour,
          endHour,
          holdToken,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          paymentMethod,
          paymentProofUrl:
            paymentMethod === "QRIS_STATIC" ? paymentProofUrl : null,
          promotionId: selectedPromo?.promo.id || null,
          promoProofUrls: selectedPromo?.proofUrls || [],
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal mengonfirmasi booking.");
        return;
      }

      setHoldExpiresAt(null);
      setHoldUnitName("");
      setConfirmedBooking(data.booking);
      await onBookingCreated();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  };

  const resetWizard = () => {
    setConfirmedBooking(null);
    setStep(1);
    setStartHour(null);
    setEndHour(null);
    setSelectedCategoryId("");
    setSelectedModeId("");
    setSelectedPromo(null);
    setPaymentProofUrl(null);
    setNotes("");
    setErrorMsg(null);
  };

  const formatMmSs = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Confirmation Success View
  if (confirmedBooking) {
    const waTarget = normalizeWhatsAppNumber(
      confirmedBooking.branchPhone || "082225259678"
    );
    const waText = encodeURIComponent(
      `Halo Admin Fast Gaming Malang, saya konfirmasi booking:\n` +
        `Kode: ${confirmedBooking.bookingCode}\n` +
        `Nama: ${confirmedBooking.customerName}\n` +
        `Ruangan: ${confirmedBooking.categoryName} (${confirmedBooking.modeName} - ${confirmedBooking.unitName})\n` +
        `Jadwal: ${formatShortIndonesianDate(confirmedBooking.bookingDate)} • ${formatHour(
          confirmedBooking.startHour
        )}–${formatHour(confirmedBooking.endHour)}\n` +
        `Total: ${formatIDR(confirmedBooking.totalAmount)} (${
          confirmedBooking.paymentMethod === "QRIS_STATIC"
            ? "QRIS Statis"
            : "Bayar di Kasir"
        })`
    );

    return (
      <section className={`${styles.wizardCard} animate-fade-in`}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 8,
            paddingTop: 6,
          }}
        >
          <CheckCircle2 size={50} color="#34d399" />
          <h2 className={styles.cardTitle}>Booking Berhasil Dibuat!</h2>
          <p className={styles.cardSubtitle}>
            Simpan kode booking di bawah ini &amp; tunjukkan saat tiba di kasir Fast Gaming Malang.
          </p>
          <div
            className="mono"
            style={{
              marginTop: 4,
              padding: "8px 16px",
              borderRadius: 10,
              background: "rgba(37, 99, 235, 0.2)",
              border: "1px solid rgba(56, 189, 248, 0.45)",
              color: "#38bdf8",
              fontSize: 18,
              fontWeight: 800,
              letterSpacing: "0.06em",
            }}
          >
            {confirmedBooking.bookingCode}
          </div>
        </div>

        <div className={styles.receiptCard}>
          <div className={styles.receiptRow}>
            <span>Cabang</span>
            <span>{confirmedBooking.branchName}</span>
          </div>
          <div className={styles.receiptRow}>
            <span>Unit / Ruangan</span>
            <span>
              {confirmedBooking.unitName} ({confirmedBooking.modeName})
            </span>
          </div>
          <div className={styles.receiptRow}>
            <span>Tanggal &amp; Jam</span>
            <span>
              {formatShortIndonesianDate(confirmedBooking.bookingDate)} •{" "}
              {formatHour(confirmedBooking.startHour)}–
              {formatHour(confirmedBooking.endHour)} ({confirmedBooking.durationHours} jam)
            </span>
          </div>
          <div className={styles.receiptRow}>
            <span>Pembayaran</span>
            <span>
              {confirmedBooking.paymentMethod === "QRIS_STATIC"
                ? confirmedBooking.paymentProofUrl
                  ? "QRIS Statis (Menunggu Verifikasi)"
                  : "QRIS Statis (Belum Upload Bukti)"
                : "Bayar di Tempat (Kasir)"}
            </span>
          </div>
          {confirmedBooking.discountAmount > 0 && (
            <div className={styles.receiptRow}>
              <span style={{ color: "#34d399" }}>
                Diskon ({confirmedBooking.promoTitleSnapshot})
              </span>
              <span className="mono" style={{ color: "#34d399" }}>
                - {formatIDR(confirmedBooking.discountAmount)}
              </span>
            </div>
          )}
          <div className={styles.receiptTotalRow}>
            <span>Total</span>
            <span className={`${styles.receiptTotalValue} mono`}>
              {formatIDR(confirmedBooking.totalAmount)}
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <a
            href={`https://wa.me/${waTarget}?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnPrimary}
            style={{ background: "linear-gradient(135deg, #059669, #10b981)" }}
          >
            <MessageCircle size={17} />
            Kirim Konfirmasi ke WhatsApp Kasir
          </a>
          <div className={styles.btnRow}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={onOpenOrders}
            >
              Lihat Pesanan Saya
            </button>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={resetWizard}
            >
              Booking Lagi
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      {/* 4-Step Progress Stepper */}
      <div className={styles.stepper} aria-label="Langkah booking">
        {[1, 2, 3, 4].map((num, idx) => (
          <div key={num} className={styles.stepItem}>
            <div
              className={`${styles.stepCircle} ${
                step === num
                  ? styles.stepCircleActive
                  : step > num
                  ? styles.stepCircleDone
                  : ""
              }`}
              aria-current={step === num ? "step" : undefined}
            >
              {step > num ? <Check size={15} /> : num}
            </div>
            {idx < 3 && (
              <div
                className={`${styles.stepLine} ${
                  step > num ? styles.stepLineDone : ""
                }`}
              />
            )}
          </div>
        ))}
      </div>

      {/* Non-Overlapping Sticky Hold Timer Banner (visible in Step 3 & Step 4 when active) */}
      {holdSecondsLeft > 0 && (step === 3 || step === 4) && (
        <div
          className={`${styles.holdBanner} animate-fade-in`}
          id="sticky-hold-banner"
          role="status"
        >
          <div className={styles.holdBannerLeft}>
            <Clock size={17} color="#38bdf8" style={{ flexShrink: 0 }} />
            <span>
              Ruangan ditahan untuk Anda
              {holdUnitName ? ` (${holdUnitName})` : ""}
            </span>
          </div>
          <span className={`${styles.holdTimerValue} mono`}>
            {formatMmSs(holdSecondsLeft)}
          </span>
        </div>
      )}

      <section className={`${styles.wizardCard} animate-fade-in`}>
        {/* STEP 1: Pilih Cabang & Tanggal */}
        {step === 1 && (
          <>
            <div className={styles.cardHeader}>
              <div className={styles.cardHeaderText}>
                <h2 className={styles.cardTitle}>Pilih Cabang &amp; Tanggal</h2>
                <p className={styles.cardSubtitle}>
                  Pilih lokasi cabang dan tanggal bermain
                </p>
              </div>
              <span className={`${styles.refreshPill} mono`}>
                <Clock size={13} />
                {refreshCountdown}s
              </span>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="branch-select">
                <MapPin size={15} color="#38bdf8" />
                Pilih Cabang
              </label>
              <select
                id="branch-select"
                className={styles.input}
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setStartHour(null);
                  setEndHour(null);
                  setSelectedCategoryId("");
                  setSelectedModeId("");
                }}
              >
                <option value="">Pilih cabang Fast Gaming</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {branchId && (
              <div className={styles.fieldGroup}>
                <span className={styles.fieldLabel}>
                  <Calendar size={15} color="#38bdf8" />
                  Tanggal Booking
                </span>
                <IndonesianDatePicker
                  value={bookingDate}
                  minDate={todayWib}
                  onChange={(nextDate) => {
                    setBookingDate(nextDate);
                    setStartHour(null);
                    setEndHour(null);
                    setSelectedCategoryId("");
                    setSelectedModeId("");
                  }}
                />
              </div>
            )}

            {selectedBranch && (
              <div className={styles.infoBanner}>
                <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  <strong>{selectedBranch.name}</strong> — {selectedBranch.address}
                  {" • "}Buka {formatHour(selectedBranch.openHour)}–
                  {formatHour(selectedBranch.closeHour)} WIB
                </span>
              </div>
            )}

            <button
              type="button"
              id="btn-step1-next"
              className={styles.btnPrimary}
              disabled={!branchId || !bookingDate}
              onClick={() => {
                setErrorMsg(null);
                setStep(2);
              }}
            >
              Lanjutkan
            </button>
          </>
        )}

        {/* STEP 2: Aturan Booking */}
        {step === 2 && selectedBranch && (
          <>
            <div className={styles.cardHeader}>
              <div className={styles.cardHeaderText}>
                <h2 className={styles.cardTitle}>Aturan</h2>
                <p className={styles.cardSubtitle}>
                  Baca dan setujui aturan booking
                </p>
              </div>
              <span className={`${styles.refreshPill} mono`}>
                <Clock size={13} />
                {refreshCountdown}s
              </span>
            </div>

            <div className={styles.rulesBox}>
              <h3 className={styles.rulesTitle}>Aturan Booking</h3>
              {selectedBranch.bookingRules
                .split(/\n+/)
                .filter((line) => line.trim().length > 0)
                .map((paragraph, idx) => (
                  <p key={idx} className={styles.rulesParagraph}>
                    {paragraph}
                  </p>
                ))}
            </div>

            <div className={styles.btnRow}>
              <button
                type="button"
                id="btn-step2-back"
                className={styles.btnSecondary}
                onClick={() => setStep(1)}
              >
                Kembali
              </button>
              <button
                type="button"
                id="btn-step2-agree"
                className={styles.btnPrimary}
                onClick={() => {
                  setErrorMsg(null);
                  setStep(3);
                }}
              >
                Saya Setuju
              </button>
            </div>
          </>
        )}

        {/* STEP 3: Pilih Jam, Kategori & Mode */}
        {step === 3 && selectedBranch && (
          <>
            <div className={styles.cardHeader}>
              <div className={styles.cardHeaderText}>
                <h2 className={styles.cardTitle}>Pilih Kategori &amp; Mode</h2>
                <p className={styles.cardSubtitle}>
                  Pilih jam main, kategori ruangan, dan paket konsol
                </p>
              </div>
              <span className={`${styles.refreshPill} mono`}>
                <Clock size={13} />
                {refreshCountdown}s
              </span>
            </div>

            <div className={styles.summaryBox}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className={styles.summaryOverline}>Ringkasan Pilihan</div>
                <div className={styles.summaryGrid}>
                  <div className={styles.summaryMetaRow}>
                    <MapPin size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Cabang: <strong>{selectedBranch.name}</strong>
                    </span>
                  </div>
                  <div className={styles.summaryMetaRow}>
                    <Calendar size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Tanggal: <strong>{formatIndonesianDate(bookingDate)}</strong>
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 38, height: 38, flexShrink: 0 }}
                onClick={() => fetchAvailability()}
                aria-label="Muat ulang ketersediaan"
                title="Refresh ketersediaan"
              >
                <RefreshCw
                  size={16}
                  className={loadingAvail ? "animate-spin" : ""}
                />
              </button>
            </div>

            <div className={styles.infoBanner}>
              <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Minimal booking{" "}
                <strong>{selectedBranch.minBookingHours} jam</strong> untuk{" "}
                {selectedBranch.name}
              </span>
            </div>

            {/* Jam Mulai & Jam Selesai Custom Dropdowns */}
            <div className={styles.timeGrid} ref={dropdownAreaRef}>
              <div className={styles.fieldGroup}>
                <span className={styles.fieldLabel}>
                  <Clock size={15} color="#38bdf8" />
                  Jam Mulai
                </span>
                <button
                  type="button"
                  id="dropdown-start-hour"
                  className={styles.selectTrigger}
                  onClick={() =>
                    setOpenDropdown((prev) => (prev === "start" ? null : "start"))
                  }
                >
                  <span className={styles.selectTriggerText}>
                    {startHour !== null ? formatHour(startHour) : "Pilih jam"}
                  </span>
                  <ChevronDown size={16} color="#94a3b8" />
                </button>

                {openDropdown === "start" && (
                  <div className={styles.dropdownMenu} role="listbox">
                    {loadingAvail ? (
                      <div style={{ padding: 12, fontSize: 13, color: "var(--text-secondary)", textAlign: "center" }}>
                        Memuat jam tersedia...
                      </div>
                    ) : startSlots.length === 0 ? (
                      <div style={{ padding: 12, fontSize: 13, color: "var(--text-muted)", textAlign: "center" }}>
                        Slot hari ini sudah tutup. Pilih tanggal besok di Langkah 1.
                      </div>
                    ) : (
                      startSlots.map((slot) => (
                        <button
                          key={slot.hour}
                          type="button"
                          disabled={slot.isFullBook}
                          className={`${styles.dropdownOption} ${
                            startHour === slot.hour
                              ? styles.dropdownOptionSelected
                              : ""
                          }`}
                          onClick={() => handleSelectStartHour(slot.hour)}
                        >
                          <span className="mono">{slot.label}</span>
                          {slot.isFullBook ? (
                            <span className={styles.badgeRed}>Full Book</span>
                          ) : (
                            <span className={styles.badgeGreen}>
                              Tersedia ({slot.availableCount})
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div className={styles.fieldGroup}>
                <span className={styles.fieldLabel}>
                  <Clock size={15} color="#38bdf8" />
                  Jam Selesai
                </span>
                <button
                  type="button"
                  id="dropdown-end-hour"
                  disabled={startHour === null}
                  className={`${styles.selectTrigger} ${
                    startHour === null ? styles.selectTriggerDisabled : ""
                  }`}
                  onClick={() =>
                    setOpenDropdown((prev) => (prev === "end" ? null : "end"))
                  }
                >
                  <span className={styles.selectTriggerText}>
                    {endHour !== null
                      ? `${formatHour(endHour)} (${durationHours} jam)`
                      : "Pilih jam mulai dulu"}
                  </span>
                  <ChevronDown size={16} color="#94a3b8" />
                </button>

                {openDropdown === "end" && startHour !== null && (
                  <div className={styles.dropdownMenu} role="listbox">
                    {endSlots.map((slot) => (
                      <button
                        key={slot.hour}
                        type="button"
                        disabled={slot.isFullBook}
                        className={`${styles.dropdownOption} ${
                          endHour === slot.hour
                            ? styles.dropdownOptionSelected
                            : ""
                        }`}
                        onClick={() => handleSelectEndHour(slot.hour)}
                      >
                        <span className="mono">
                          {slot.label}{" "}
                          <small style={{ color: "var(--text-secondary)" }}>
                            ({slot.durationHours} jam)
                          </small>
                        </span>
                        {slot.isFullBook ? (
                          <span className={styles.badgeRed}>Full Book</span>
                        ) : (
                          <span className={styles.badgeGreen}>
                            Tersedia ({slot.availableCount})
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Pilih Kategori Ruangan */}
            <div className={styles.fieldGroup}>
              <span className={styles.fieldLabel}>
                <Tag size={15} color="#38bdf8" />
                Pilih Kategori Ruangan
              </span>
              <p className={styles.fieldHint}>
                Ketersediaan ruangan ditentukan berdasarkan jam yang dipilih
              </p>

              {startHour === null || endHour === null ? (
                <div className={styles.emptySlotBox}>
                  Pilih jam mulai dan jam selesai terlebih dahulu
                </div>
              ) : loadingAvail ? (
                <div className={styles.emptySlotBox}>
                  Memeriksa ketersediaan unit...
                </div>
              ) : (
                <div className={styles.choiceList}>
                  {categories.map((cat) => {
                    const isSelected = selectedCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        id={`btn-category-${cat.slug}`}
                        disabled={cat.isFullBook || holdingCategory}
                        className={`${styles.categoryCard} ${
                          isSelected ? styles.categoryCardSelected : ""
                        }`}
                        onClick={() => handleSelectCategory(cat)}
                      >
                        <div className={styles.categoryCardMain}>
                          <div className={styles.categoryCardTop}>
                            <span className={styles.categoryName}>
                              {cat.name}
                            </span>
                            {cat.isFullBook ? (
                              <span className={styles.badgeRed}>Full Book</span>
                            ) : (
                              <span className={styles.badgeGreen}>
                                Tersedia ({cat.availableCount})
                              </span>
                            )}
                          </div>
                          <span className={styles.categoryDesc}>
                            {cat.description}
                          </span>
                        </div>
                        {isSelected && (
                          <span className={styles.selectedTag}>
                            <Check size={15} /> Terpilih
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pilih Mode / Varian (PS 3, PS 4, VIP A, VIP B, VIP C, VIP D) */}
            {selectedCategory && (
              <div className={`${styles.fieldGroup} animate-fade-in`}>
                <span className={styles.fieldLabel}>
                  <Sparkles size={15} color="#38bdf8" />
                  Pilih Mode / Varian
                </span>
                <p className={styles.fieldHint}>
                  Pilih paket konsol &amp; fasilitas yang Anda inginkan
                </p>

                <div className={styles.choiceList}>
                  {selectedCategory.modes.map((mode) => {
                    const isSelected = selectedModeId === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        id={`btn-mode-${mode.slug}`}
                        className={`${styles.modeCard} ${
                          isSelected ? styles.modeCardSelected : ""
                        }`}
                        onClick={() => {
                          setSelectedModeId(mode.id);
                          setSelectedPromo(null);
                        }}
                      >
                        <div className={styles.categoryCardMain}>
                          <div className={styles.categoryCardTop}>
                            <span className={styles.categoryName}>
                              {mode.name}
                            </span>
                            <span className={styles.badgeGreen}>
                              Tersedia ({selectedCategory.availableCount} unit)
                            </span>
                          </div>
                          <span className={styles.categoryDesc}>
                            {durationHours} jam sesi • {mode.description}
                          </span>
                        </div>

                        <div className={styles.modePriceBox}>
                          <span className={`${styles.modePrice} mono`}>
                            {formatIDR(mode.pricePerHour)}
                          </span>
                          <span className={styles.modeUnit}>per jam</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {errorMsg && <div className={styles.warningBanner}>{errorMsg}</div>}

            <div className={styles.btnRow}>
              <button
                type="button"
                id="btn-step3-back"
                className={styles.btnSecondary}
                onClick={async () => {
                  await releaseHold();
                  setStep(2);
                }}
              >
                Kembali
              </button>
              <button
                type="button"
                id="btn-step3-next"
                className={styles.btnPrimary}
                disabled={
                  !selectedCategory ||
                  !selectedMode ||
                  startHour === null ||
                  endHour === null
                }
                onClick={() => {
                  setErrorMsg(null);
                  setStep(4);
                }}
              >
                Lanjutkan
              </button>
            </div>
          </>
        )}

        {/* STEP 4: Data, Special Offer / Promo Code & Pembayaran */}
        {step === 4 && selectedBranch && selectedCategory && selectedMode && (
          <>
            <div className={styles.cardHeader}>
              <div className={styles.cardHeaderText}>
                <h2 className={styles.cardTitle}>Data &amp; Pembayaran</h2>
                <p className={styles.cardSubtitle}>
                  Lengkapi data diri, klaim promo, dan pilih metode bayar
                </p>
              </div>
              <span className={`${styles.refreshPill} mono`}>
                <Clock size={13} />
                {holdSecondsLeft > 0
                  ? formatMmSs(holdSecondsLeft)
                  : `${refreshCountdown}s`}
              </span>
            </div>

            {bookingDate === todayWib && (
              <div className={styles.warningBanner}>
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>Bookingan pada hari H tidak dapat dibatalkan/reschedule</span>
              </div>
            )}

            <div className={styles.summaryBox}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className={styles.summaryOverline}>Ringkasan Booking</div>
                <div className={styles.summaryGrid}>
                  <div className={styles.summaryMetaRow}>
                    <MapPin size={14} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Cabang: <strong>{selectedBranch.name}</strong>
                    </span>
                  </div>
                  <div className={styles.summaryMetaRow}>
                    <Calendar size={14} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Tanggal: <strong>{formatIndonesianDate(bookingDate)}</strong>
                    </span>
                  </div>
                  <div className={styles.summaryMetaRow}>
                    <Clock size={14} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Jam Mulai: <strong>{formatHour(startHour!)}</strong>
                    </span>
                  </div>
                  <div className={styles.summaryMetaRow}>
                    <Clock size={14} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>
                      Jam Selesai: <strong>{formatHour(endHour!)}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {!user && (
              <div
                style={{
                  padding: 16,
                  borderRadius: 14,
                  background: "rgba(37, 99, 235, 0.14)",
                  border: "1px solid rgba(56, 189, 248, 0.4)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <strong style={{ fontSize: 14.5 }}>
                  Masuk dengan Google untuk Menyelesaikan Booking
                </strong>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    color: "var(--text-secondary)",
                  }}
                >
                  Pilihan jadwal &amp; ruangan kamu sudah disimpan. Setelah login
                  Google, kamu langsung kembali ke halaman ini.
                </p>
                <button
                  type="button"
                  id="btn-google-login-step4"
                  className={styles.btnPrimary}
                  onClick={handleGoogleSignInPreservingDraft}
                >
                  Lanjutkan dengan Akun Google
                </button>
              </div>
            )}

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="customer-name">
                <User size={15} color="#38bdf8" />
                Nama Lengkap
              </label>
              <input
                id="customer-name"
                type="text"
                className={styles.input}
                placeholder="Nama lengkap pemesan"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="customer-phone">
                <Phone size={15} color="#38bdf8" />
                Nomor WhatsApp
              </label>
              <input
                id="customer-phone"
                type="tel"
                className={styles.input}
                placeholder="08xxxxxxxxxx"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="booking-notes">
                Catatan Tambahan (Opsional)
              </label>
              <input
                id="booking-notes"
                type="text"
                className={styles.input}
                placeholder="Contoh: Request ruang non-smoking, tambah game FIFA 25"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Special Offer + Promo Code Selector */}
            <PromoSelector
              context="BOOKING"
              subtotalAmount={subtotalAmount}
              durationHours={durationHours}
              categoryId={selectedCategory.id}
              isAuthenticated={Boolean(user)}
              onRequireLogin={handleGoogleSignInPreservingDraft}
              selectedPromo={selectedPromo}
              onChangePromo={setSelectedPromo}
            />

            {/* Metode Pembayaran */}
            <div className={styles.fieldGroup}>
              <span className={styles.fieldLabel}>
                <CreditCard size={15} color="#38bdf8" />
                Metode Pembayaran
              </span>

              <button
                type="button"
                id="btn-pay-qris"
                className={`${styles.paymentCard} ${
                  paymentMethod === "QRIS_STATIC"
                    ? styles.paymentCardSelected
                    : ""
                }`}
                onClick={() => setPaymentMethod("QRIS_STATIC")}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <span
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: "rgba(220, 38, 38, 0.16)",
                      border: "1px solid rgba(248, 113, 113, 0.35)",
                      display: "grid",
                      placeItems: "center",
                      color: "#f87171",
                      flexShrink: 0,
                    }}
                  >
                    <QrCode size={19} />
                  </span>
                  <div>
                    <strong style={{ fontSize: 14.5 }}>QRIS Statis (Semua Aplikasi)</strong>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      Scan QRIS Fast Gaming &amp; unggah bukti bayar untuk verifikasi admin
                    </div>
                  </div>
                </div>
                {paymentMethod === "QRIS_STATIC" && (
                  <CheckCircle2 size={18} color="#38bdf8" style={{ flexShrink: 0 }} />
                )}
              </button>

              {paymentMethod === "QRIS_STATIC" && (
                <div className={styles.qrisBox}>
                  <img
                    src={selectedBranch.qrisImageUrl}
                    alt={`QRIS ${selectedBranch.qrisMerchantName}`}
                    className={styles.qrisImage}
                  />
                  <div style={{ fontSize: 13, color: "#cbd5e1" }}>
                    Transfer sesuai total:{" "}
                    <strong className="mono" style={{ color: "#38bdf8", fontSize: 15 }}>
                      {formatIDR(finalTotalAmount)}
                    </strong>
                  </div>
                  <div className={styles.btnRow}>
                    <a
                      href={selectedBranch.qrisImageUrl}
                      download="QRIS-Fast-Gaming-Malang"
                      className={styles.btnSecondary}
                      style={{ minHeight: 40, fontSize: 13 }}
                    >
                      <Download size={14} /> Simpan QRIS
                    </a>
                    <label
                      className={styles.btnPrimary}
                      style={{
                        minHeight: 40,
                        fontSize: 13,
                        cursor: uploadingProof ? "wait" : "pointer",
                      }}
                    >
                      {uploadingProof ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Mengunggah...
                        </>
                      ) : (
                        <>
                          <Upload size={14} />
                          {paymentProofUrl ? "Ganti Bukti" : "Upload Bukti"}
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        hidden
                        disabled={uploadingProof}
                        onChange={(e) => {
                          handleUploadPaymentProof(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {paymentProofUrl ? (
                    <span className={styles.badgeGreen}>
                      <CheckCircle2 size={13} /> Bukti bayar siap diverifikasi admin
                    </span>
                  ) : (
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Bukti transfer juga bisa diunggah menyusul lewat menu Pesanan Saya.
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                id="btn-pay-counter"
                className={`${styles.paymentCard} ${
                  paymentMethod === "PAY_AT_COUNTER"
                    ? styles.paymentCardSelected
                    : ""
                }`}
                onClick={() => setPaymentMethod("PAY_AT_COUNTER")}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                  <span
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: "rgba(16, 185, 129, 0.16)",
                      border: "1px solid rgba(52, 211, 153, 0.35)",
                      display: "grid",
                      placeItems: "center",
                      color: "#34d399",
                      flexShrink: 0,
                    }}
                  >
                    <Wallet size={19} />
                  </span>
                  <div>
                    <strong style={{ fontSize: 14.5 }}>Bayar di Tempat (Kasir)</strong>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                      Bayar tunai atau QRIS langsung di kasir saat tiba • dikonfirmasi admin
                    </div>
                  </div>
                </div>
                {paymentMethod === "PAY_AT_COUNTER" && (
                  <CheckCircle2 size={18} color="#38bdf8" style={{ flexShrink: 0 }} />
                )}
              </button>
            </div>

            {/* Receipt Summary */}
            <div className={styles.receiptCard}>
              <strong style={{ fontSize: 14, marginBottom: 2 }}>
                Ringkasan Booking
              </strong>
              <div className={styles.receiptRow}>
                <span>Cabang</span>
                <span>{selectedBranch.name}</span>
              </div>
              <div className={styles.receiptRow}>
                <span>Ruangan / Paket</span>
                <span>
                  {selectedCategory.name} • {selectedMode.name}
                </span>
              </div>
              <div className={styles.receiptRow}>
                <span>Tanggal</span>
                <span>{formatShortIndonesianDate(bookingDate)}</span>
              </div>
              <div className={styles.receiptRow}>
                <span>Waktu</span>
                <span className="mono">
                  {formatHour(startHour!)} - {formatHour(endHour!)} ({durationHours} jam)
                </span>
              </div>
              <div className={styles.receiptRow}>
                <span>Subtotal ({durationHours} × {formatIDR(selectedMode.pricePerHour)})</span>
                <span className="mono">{formatIDR(subtotalAmount)}</span>
              </div>
              {discountAmount > 0 && selectedPromo && (
                <div className={styles.receiptRow}>
                  <span style={{ color: "#34d399" }}>
                    Potongan ({selectedPromo.promo.code || selectedPromo.promo.title})
                  </span>
                  <span className="mono" style={{ color: "#34d399" }}>
                    - {formatIDR(discountAmount)}
                  </span>
                </div>
              )}
              <div className={styles.receiptTotalRow}>
                <span>Total</span>
                <span className={`${styles.receiptTotalValue} mono`}>
                  {formatIDR(finalTotalAmount)}
                </span>
              </div>
            </div>

            {errorMsg && <div className={styles.warningBanner}>{errorMsg}</div>}

            <div className={styles.btnRow}>
              <button
                type="button"
                id="btn-step4-back"
                className={styles.btnSecondary}
                onClick={() => setStep(3)}
              >
                Kembali
              </button>
              <button
                type="button"
                id="btn-confirm-booking"
                className={styles.btnPrimary}
                disabled={submitting}
                onClick={handleConfirmBooking}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Memproses...
                  </>
                ) : user ? (
                  "Konfirmasi Booking"
                ) : (
                  "Masuk Google & Booking"
                )}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
