"use client";

import { useMemo, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import {
  Plus,
  Minus,
  ShoppingBag,
  X,
  QrCode,
  Wallet,
  Upload,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { formatHour, formatIDR } from "@/lib/format";
import { PromoSelector } from "./PromoSelector";
import type {
  BranchDTO,
  MenuItemDTO,
  SelectedPromoState,
} from "@/types/app";
import styles from "./customer.module.css";

interface FoodOrderTabProps {
  branch: BranchDTO | undefined;
  menuItems: MenuItemDTO[];
  activeTodayBookings: Array<{
    id: string;
    bookingCode: string;
    startHour: number;
    endHour: number;
    unitName: string;
    unitCode: string;
  }>;
  cart: Record<string, number>;
  onUpdateCart: (next: Record<string, number>) => void;
  onOrderCreated: () => Promise<void>;
  onOpenOrders: () => void;
}

const CATEGORIES: Array<{ id: "ALL" | MenuItemDTO["category"]; label: string }> = [
  { id: "ALL", label: "Semua" },
  { id: "MAKANAN", label: "Makanan" },
  { id: "SNACK", label: "Snack" },
  { id: "MINUMAN", label: "Minuman" },
  { id: "PAKET", label: "Paket Mabar" },
];

export function FoodOrderTab({
  branch,
  menuItems,
  activeTodayBookings,
  cart,
  onUpdateCart,
  onOrderCreated,
  onOpenOrders,
}: FoodOrderTabProps) {
  const { data: session } = useSession();
  const user = session?.user;

  const [activeCat, setActiveCat] = useState<"ALL" | MenuItemDTO["category"]>("ALL");
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [selectedBookingId, setSelectedBookingId] = useState<string>("");
  const [roomLabel, setRoomLabel] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"QRIS_STATIC" | "PAY_AT_COUNTER">("QRIS_STATIC");
  const [paymentProofUrl, setPaymentProofUrl] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [selectedPromo, setSelectedPromo] = useState<SelectedPromoState | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successOrderCode, setSuccessOrderCode] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const available = menuItems.filter((m) => m.isAvailable);
    if (activeCat === "ALL") return available;
    return available.filter((m) => m.category === activeCat);
  }, [menuItems, activeCat]);

  const cartList = useMemo(() => {
    const map = new Map(menuItems.map((m) => [m.id, m]));
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = map.get(id);
        return item ? { item, qty, subtotal: item.price * qty } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, menuItems]);

  const totalItems = cartList.reduce((acc, row) => acc + row.qty, 0);
  const subtotalAmount = cartList.reduce((acc, row) => acc + row.subtotal, 0);
  const discountAmount = selectedPromo?.discountAmount ?? 0;
  const finalAmount = Math.max(0, subtotalAmount - discountAmount);

  const adjustQty = (menuId: string, delta: number) => {
    const nextQty = Math.max(0, (cart[menuId] || 0) + delta);
    const next = { ...cart };
    if (nextQty === 0) {
      delete next[menuId];
    } else {
      next[menuId] = nextQty;
    }
    onUpdateCart(next);
  };

  const openCheckout = () => {
    setCustomerName((prev) => prev || user?.name || "");
    setCustomerPhone((prev) => prev || user?.phone || "");
    if (!roomLabel && activeTodayBookings.length > 0) {
      setSelectedBookingId(activeTodayBookings[0].id);
      setRoomLabel(activeTodayBookings[0].unitName);
    }
    setErrorMsg(null);
    setSuccessOrderCode(null);
    setCheckoutOpen(true);
  };

  const uploadPaymentProof = async (file: File | undefined) => {
    if (!file) return;
    if (!user) {
      signIn("google");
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
      setErrorMsg("Kesalahan jaringan saat mengunggah bukti.");
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitOrder = async () => {
    if (!branch) return;
    if (!user) {
      signIn("google");
      return;
    }
    if (!roomLabel.trim()) {
      setErrorMsg("Isi lokasi unit / ruangan pengantaran.");
      return;
    }
    if (
      selectedPromo?.promo.requiresProofUpload &&
      selectedPromo.proofUrls.length === 0
    ) {
      setErrorMsg("Upload minimal 1 screenshot bukti syarat promo terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/food", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: branch.id,
          bookingId: selectedBookingId || null,
          roomLabel: roomLabel.trim(),
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          items: cartList.map((c) => ({
            menuItemId: c.item.id,
            quantity: c.qty,
          })),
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
        setErrorMsg(data.error || "Gagal membuat pesanan makan.");
        return;
      }

      setSuccessOrderCode(data.order.orderCode);
      onUpdateCart({});
      setSelectedPromo(null);
      setPaymentProofUrl(null);
      await onOrderCreated();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <section className={styles.wizardCard} aria-label="Menu Pesan Makan">
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderText}>
            <h2 className={styles.cardTitle}>Pesan Makan &amp; Minum</h2>
            <p className={styles.cardSubtitle}>
              Diantar langsung ke meja konsol atau VIP Room kamu!
            </p>
          </div>
        </div>

        <div className={styles.catChipRow}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`${styles.catChip} ${
                activeCat === cat.id ? styles.catChipActive : ""
              }`}
              onClick={() => setActiveCat(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {filteredItems.length === 0 ? (
          <div className={styles.emptySlotBox}>
            Menu pada kategori ini sedang habis.
          </div>
        ) : (
          <div className={styles.menuGrid}>
            {filteredItems.map((item) => {
              const qty = cart[item.id] || 0;
              return (
                <article key={item.id} className={styles.menuCard}>
                  <div className={styles.menuImgWrap}>
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className={styles.menuImg}
                    />
                  </div>
                  <div className={styles.menuBody}>
                    <strong style={{ fontSize: 14.5, lineHeight: 1.3 }}>
                      {item.name}
                    </strong>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 12.5,
                        color: "var(--text-secondary)",
                        lineHeight: 1.4,
                      }}
                    >
                      {item.description}
                    </p>
                    <div className={styles.menuFooter}>
                      <span
                        className="mono"
                        style={{ fontSize: 14.5, fontWeight: 800, color: "#38bdf8" }}
                      >
                        {formatIDR(item.price)}
                      </span>
                      {qty === 0 ? (
                        <button
                          type="button"
                          id={`btn-add-menu-${item.id}`}
                          className={styles.btnPrimary}
                          style={{
                            width: "auto",
                            minHeight: 34,
                            padding: "6px 12px",
                            fontSize: 12.5,
                          }}
                          onClick={() => adjustQty(item.id, 1)}
                        >
                          <Plus size={14} /> Tambah
                        </button>
                      ) : (
                        <div className={styles.qtyControls}>
                          <button
                            type="button"
                            className={styles.qtyBtn}
                            onClick={() => adjustQty(item.id, -1)}
                            aria-label={`Kurangi ${item.name}`}
                          >
                            <Minus size={14} />
                          </button>
                          <span className="mono" style={{ fontWeight: 800, minWidth: 18, textAlign: "center" }}>
                            {qty}
                          </span>
                          <button
                            type="button"
                            className={styles.qtyBtn}
                            style={{ background: "#2563eb", borderColor: "#38bdf8" }}
                            onClick={() => adjustQty(item.id, 1)}
                            aria-label={`Tambah ${item.name}`}
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {totalItems > 0 && (
        <div className={styles.stickyCartBar} id="food-sticky-cart">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <ShoppingBag size={20} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, opacity: 0.9 }}>
                {totalItems} item di keranjang
              </div>
              <strong className="mono" style={{ fontSize: 16 }}>
                {formatIDR(subtotalAmount)}
              </strong>
            </div>
          </div>
          <button
            type="button"
            id="btn-food-checkout"
            onClick={openCheckout}
            style={{
              minHeight: 40,
              padding: "8px 16px",
              borderRadius: 10,
              border: "none",
              background: "#ffffff",
              color: "#1e3a8a",
              fontSize: 13.5,
              fontWeight: 800,
              whiteSpace: "nowrap",
            }}
          >
            Pesan Sekarang
          </button>
        </div>
      )}

      {checkoutOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setCheckoutOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={styles.dialogModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.dialogHeader}>
              <strong style={{ fontSize: 16 }}>Checkout Pesan Makan</strong>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 34, height: 34 }}
                onClick={() => setCheckoutOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.dialogBody}>
              {successOrderCode ? (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                    gap: 12,
                    padding: "16px 4px",
                  }}
                >
                  <CheckCircle2 size={46} color="#34d399" />
                  <h3 style={{ margin: 0, fontSize: 18 }}>Pesanan Diterima!</h3>
                  <span className="mono" style={{ fontSize: 15, color: "#38bdf8", fontWeight: 800 }}>
                    {successOrderCode}
                  </span>
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--text-secondary)" }}>
                    Pesanan kamu sudah masuk ke dapur/kasir Fast Gaming dan segera diantar ke ruangan.
                  </p>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() => {
                      setCheckoutOpen(false);
                      onOpenOrders();
                    }}
                  >
                    Lihat di Pesanan Saya
                  </button>
                </div>
              ) : !user ? (
                <div style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 12, padding: "12px 0" }}>
                  <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)" }}>
                    Masuk dengan Google dulu supaya pesanan makan tercatat di riwayat akun kamu.
                  </p>
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    onClick={() => signIn("google")}
                  >
                    Masuk dengan Google
                  </button>
                </div>
              ) : (
                <>
                  {activeTodayBookings.length > 0 && (
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>
                        Tautkan ke Booking Aktif Hari Ini
                      </label>
                      <select
                        className={styles.input}
                        value={selectedBookingId}
                        onChange={(e) => {
                          setSelectedBookingId(e.target.value);
                          const found = activeTodayBookings.find(
                            (b) => b.id === e.target.value
                          );
                          if (found) setRoomLabel(found.unitName);
                        }}
                      >
                        <option value="">-- Pilih Manual --</option>
                        {activeTodayBookings.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.unitName} ({formatHour(b.startHour)}–{formatHour(b.endHour)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>
                      Lokasi Ruang / Nomor Unit *
                    </label>
                    <input
                      className={styles.input}
                      placeholder="Contoh: VIP Room PS 5 #1 atau Reguler PS 4 #2"
                      value={roomLabel}
                      onChange={(e) => setRoomLabel(e.target.value)}
                    />
                  </div>

                  <div className={styles.timeGrid}>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>Nama Lengkap *</label>
                      <input
                        className={styles.input}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </div>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel}>Nomor WhatsApp *</label>
                      <input
                        className={styles.input}
                        placeholder="08xxxxxxxxxx"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Catatan (Opsional)</label>
                    <input
                      className={styles.input}
                      placeholder="Contoh: Pedas, es dipisah, tanpa daun bawang"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>

                  <PromoSelector
                    context="FOOD"
                    subtotalAmount={subtotalAmount}
                    isAuthenticated={Boolean(user)}
                    onRequireLogin={() => signIn("google")}
                    selectedPromo={selectedPromo}
                    onChangePromo={setSelectedPromo}
                  />

                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>Metode Pembayaran</span>
                    <button
                      type="button"
                      className={`${styles.paymentCard} ${
                        paymentMethod === "QRIS_STATIC"
                          ? styles.paymentCardSelected
                          : ""
                      }`}
                      onClick={() => setPaymentMethod("QRIS_STATIC")}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <QrCode size={18} color="#38bdf8" />
                        <div>
                          <strong style={{ fontSize: 14 }}>QRIS Statis</strong>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                            Scan QRIS &amp; unggah bukti transfer
                          </div>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`${styles.paymentCard} ${
                        paymentMethod === "PAY_AT_COUNTER"
                          ? styles.paymentCardSelected
                          : ""
                      }`}
                      onClick={() => setPaymentMethod("PAY_AT_COUNTER")}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <Wallet size={18} color="#34d399" />
                        <div>
                          <strong style={{ fontSize: 14 }}>Bayar di Tempat (Kasir)</strong>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                            Bayar tunai / QRIS saat pesanan diantar atau di kasir
                          </div>
                        </div>
                      </div>
                    </button>
                  </div>

                  {paymentMethod === "QRIS_STATIC" && branch && (
                    <div className={styles.qrisBox}>
                      <img
                        src={branch.qrisImageUrl}
                        alt="QRIS Fast Gaming Malang"
                        className={styles.qrisImage}
                      />
                      <label className={styles.btnSecondary} style={{ cursor: "pointer" }}>
                        {uploadingProof ? (
                          <>
                            <Loader2 size={15} className="animate-spin" />
                            Mengunggah...
                          </>
                        ) : (
                          <>
                            <Upload size={15} />
                            {paymentProofUrl ? "Ganti Bukti Transfer" : "Upload Bukti Transfer QRIS"}
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          hidden
                          onChange={(e) => {
                            uploadPaymentProof(e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      {paymentProofUrl && (
                        <span className={styles.badgeGreen}>
                          <CheckCircle2 size={13} /> Bukti bayar terlampir
                        </span>
                      )}
                    </div>
                  )}

                  <div className={styles.receiptCard}>
                    {cartList.map((c) => (
                      <div key={c.item.id} className={styles.receiptRow}>
                        <span>{c.qty}× {c.item.name}</span>
                        <span className="mono">{formatIDR(c.subtotal)}</span>
                      </div>
                    ))}
                    {discountAmount > 0 && (
                      <div className={styles.receiptRow}>
                        <span style={{ color: "#34d399" }}>Diskon Promo</span>
                        <span className="mono" style={{ color: "#34d399" }}>
                          - {formatIDR(discountAmount)}
                        </span>
                      </div>
                    )}
                    <div className={styles.receiptTotalRow}>
                      <span>Total</span>
                      <span className={`${styles.receiptTotalValue} mono`}>
                        {formatIDR(finalAmount)}
                      </span>
                    </div>
                  </div>

                  {errorMsg && <div className={styles.warningBanner}>{errorMsg}</div>}
                </>
              )}
            </div>

            {!successOrderCode && user && (
              <div className={styles.dialogFooter}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={submitting}
                  onClick={handleSubmitOrder}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Memproses...
                    </>
                  ) : (
                    `Konfirmasi Pesanan • ${formatIDR(finalAmount)}`
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
