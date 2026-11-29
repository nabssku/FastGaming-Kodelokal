"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import {
  ClipboardList,
  X,
  Upload,
  Loader2,
  Calendar,
  Clock,
  Gamepad2,
  UtensilsCrossed,
  QrCode,
  Ban,
} from "lucide-react";
import { formatHour, formatIDR, formatShortIndonesianDate } from "@/lib/format";
import type { CustomerBookingDTO, CustomerFoodOrderDTO } from "@/types/app";
import styles from "./customer.module.css";

interface OrdersDrawerProps {
  open: boolean;
  onClose: () => void;
  isAuthenticated: boolean;
  bookings: CustomerBookingDTO[];
  foodOrders: CustomerFoodOrderDTO[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}

function getBookingStatusBadge(status: CustomerBookingDTO["bookingStatus"]) {
  switch (status) {
    case "CONFIRMED":
      return <span className={styles.badgeGreen}>Dikonfirmasi</span>;
    case "CHECKED_IN":
      return <span className={styles.badgeBlue}>Sedang Main</span>;
    case "COMPLETED":
      return <span className={styles.badgeBlue}>Selesai</span>;
    case "CANCELLED":
      return <span className={styles.badgeRed}>Dibatalkan</span>;
    default:
      return <span className={styles.badgeAmber}>Menunggu Konfirmasi</span>;
  }
}

function getPaymentBadge(status: CustomerBookingDTO["paymentStatus"]) {
  switch (status) {
    case "PAID":
      return <span className={styles.badgeGreen}>Lunas</span>;
    case "WAITING_VERIFICATION":
      return <span className={styles.badgeAmber}>Verifikasi Bukti</span>;
    case "REJECTED":
      return <span className={styles.badgeRed}>Bukti Ditolak</span>;
    case "REFUNDED":
      return <span className={styles.badgeBlue}>Refund</span>;
    default:
      return <span className={styles.badgeRed}>Belum Bayar</span>;
  }
}

export function OrdersDrawer({
  open,
  onClose,
  isAuthenticated,
  bookings,
  foodOrders,
  loading,
  onRefresh,
}: OrdersDrawerProps) {
  const [tab, setTab] = useState<"BOOKING" | "FOOD">("BOOKING");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [qrisPreview, setQrisPreview] = useState<{
    title: string;
    amount: number;
    qrisUrl: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleUploadProof = async (
    kind: "BOOKING" | "FOOD",
    id: string,
    file: File | undefined
  ) => {
    if (!file) return;
    setBusyId(id);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", "PAYMENT_PROOF");
      const upRes = await fetch("/api/assets", { method: "POST", body: form });
      const upData = await upRes.json();
      if (!upRes.ok) {
        setErrorMsg(upData.error || "Gagal unggah bukti bayar.");
        return;
      }

      const endpoint = kind === "BOOKING" ? `/api/booking/${id}` : `/api/food/${id}`;
      const patchRes = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upload_payment_proof",
          paymentProofUrl: upData.url,
        }),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        setErrorMsg(patchData.error || "Gagal menyimpan bukti bayar.");
        return;
      }
      await onRefresh();
    } catch {
      setErrorMsg("Kesalahan jaringan saat mengunggah bukti.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    if (!window.confirm("Batalkan booking ini? Pembatalan hanya berlaku jika memenuhi H-1.")) {
      return;
    }
    setBusyId(bookingId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/booking/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal membatalkan booking.");
      } else {
        await onRefresh();
      }
    } catch {
      setErrorMsg("Gagal terhubung ke server.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className={styles.drawerOverlay}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pesanan Saya"
    >
      <aside
        className={styles.drawerPanel}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.drawerHeader}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ClipboardList size={19} color="#38bdf8" />
            <strong style={{ fontSize: 16 }}>Pesanan Saya</strong>
          </div>
          <button
            type="button"
            className={styles.iconBtn}
            style={{ width: 34, height: 34 }}
            onClick={onClose}
            aria-label="Tutup Pesanan Saya"
          >
            <X size={17} />
          </button>
        </div>

        {!isAuthenticated ? (
          <div className={styles.drawerBody} style={{ justifyContent: "center", alignItems: "center", textAlign: "center" }}>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: 0 }}>
              Masuk dengan akun Google untuk melihat riwayat booking &amp; pesanan makan Anda.
            </p>
            <button
              type="button"
              className={styles.btnPrimary}
              style={{ maxWidth: 260 }}
              onClick={() => signIn("google")}
            >
              Masuk dengan Google
            </button>
          </div>
        ) : (
          <>
            <div style={{ padding: "12px 16px 0", display: "flex", gap: 8 }}>
              <button
                type="button"
                className={`${styles.catChip} ${tab === "BOOKING" ? styles.catChipActive : ""}`}
                style={{ flex: 1, textAlign: "center" }}
                onClick={() => setTab("BOOKING")}
              >
                Booking ({bookings.length})
              </button>
              <button
                type="button"
                className={`${styles.catChip} ${tab === "FOOD" ? styles.catChipActive : ""}`}
                style={{ flex: 1, textAlign: "center" }}
                onClick={() => setTab("FOOD")}
              >
                Pesan Makan ({foodOrders.length})
              </button>
            </div>

            <div className={styles.drawerBody}>
              {errorMsg && <div className={styles.warningBanner}>{errorMsg}</div>}

              {loading ? (
                <div className={styles.emptySlotBox}>Memuat riwayat pesanan...</div>
              ) : tab === "BOOKING" ? (
                bookings.length === 0 ? (
                  <div className={styles.emptySlotBox}>Belum ada pesanan booking</div>
                ) : (
                  bookings.map((b) => (
                    <div
                      key={b.id}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-subtle)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: "#38bdf8" }}>
                          {b.bookingCode}
                        </span>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {getBookingStatusBadge(b.bookingStatus)}
                          {getPaymentBadge(b.paymentStatus)}
                        </div>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
                        <strong style={{ fontSize: 14.5 }}>
                          {b.categoryName} • {b.modeName}
                        </strong>
                        <span style={{ color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Gamepad2 size={13} /> {b.unitName} ({b.branchName})
                        </span>
                        <span style={{ color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <Calendar size={13} /> {formatShortIndonesianDate(b.bookingDate)}
                          <Clock size={13} style={{ marginLeft: 4 }} />
                          {formatHour(b.startHour)} – {formatHour(b.endHour)} ({b.durationHours} jam)
                        </span>
                      </div>

                      {b.promoTitleSnapshot && (
                        <div style={{ fontSize: 12, color: "#34d399" }}>
                          Promo: {b.promoTitleSnapshot} (-{formatIDR(b.discountAmount)})
                          {b.promoVerificationStatus === "PENDING_REVIEW" && " • Menunggu verifikasi bukti"}
                          {b.promoVerificationStatus === "REJECTED" && " • Bukti promo ditolak"}
                        </div>
                      )}

                      {b.adminNote && (
                        <div style={{ fontSize: 12, color: "#fde68a" }}>
                          Catatan Admin: {b.adminNote}
                        </div>
                      )}

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          paddingTop: 8,
                          borderTop: "1px solid var(--border-subtle)",
                        }}
                      >
                        <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                          {b.paymentMethod === "QRIS_STATIC" ? "QRIS Statis" : "Bayar di Kasir"}
                        </span>
                        <strong className="mono" style={{ fontSize: 15.5, color: "#38bdf8" }}>
                          {formatIDR(b.totalAmount)}
                        </strong>
                      </div>

                      {b.bookingStatus !== "CANCELLED" &&
                        b.bookingStatus !== "COMPLETED" &&
                        (b.paymentStatus === "UNPAID" || b.paymentStatus === "REJECTED") && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <div className={styles.btnRow}>
                              <button
                                type="button"
                                className={styles.btnSecondary}
                                style={{ minHeight: 38, fontSize: 12.5 }}
                                onClick={() =>
                                  setQrisPreview({
                                    title: b.bookingCode,
                                    amount: b.totalAmount,
                                    qrisUrl: b.qrisImageUrl,
                                  })
                                }
                              >
                                <QrCode size={14} /> Lihat QRIS
                              </button>
                              <label
                                className={styles.btnPrimary}
                                style={{
                                  minHeight: 38,
                                  fontSize: 12.5,
                                  cursor: busyId === b.id ? "wait" : "pointer",
                                }}
                              >
                                {busyId === b.id ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <>
                                    <Upload size={14} /> Upload Bukti
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,application/pdf"
                                  hidden
                                  disabled={busyId === b.id}
                                  onChange={(e) => {
                                    handleUploadProof("BOOKING", b.id, e.target.files?.[0]);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        )}

                      {b.canCancel && (
                        <button
                          type="button"
                          className={styles.btnDangerOutline}
                          style={{ minHeight: 36, fontSize: 12.5 }}
                          disabled={busyId === b.id}
                          onClick={() => handleCancelBooking(b.id)}
                        >
                          <Ban size={13} /> Batalkan Booking (H-1)
                        </button>
                      )}
                    </div>
                  ))
                )
              ) : foodOrders.length === 0 ? (
                <div className={styles.emptySlotBox}>Belum ada pesanan makan</div>
              ) : (
                foodOrders.map((f) => (
                  <div
                    key={f.id}
                    style={{
                      padding: 14,
                      borderRadius: 14,
                      background: "var(--bg-card)",
                      border: "1px solid var(--border-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        flexWrap: "wrap",
                      }}
                    >
                      <span className="mono" style={{ fontSize: 12.5, fontWeight: 700, color: "#38bdf8" }}>
                        {f.orderCode}
                      </span>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <span className={styles.badgeBlue}>{f.orderStatus}</span>
                        {getPaymentBadge(f.paymentStatus)}
                      </div>
                    </div>

                    <div style={{ fontSize: 13, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 6 }}>
                      <UtensilsCrossed size={13} /> Antar ke: <strong style={{ color: "#f8fafc" }}>{f.roomLabel}</strong>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 12.5, color: "#cbd5e1" }}>
                      {f.items.map((it, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <span>{it.quantity}× {it.itemName}</span>
                          <span className="mono">{formatIDR(it.subtotal)}</span>
                        </div>
                      ))}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingTop: 8,
                        borderTop: "1px solid var(--border-subtle)",
                      }}
                    >
                      <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                        {f.paymentMethod === "QRIS_STATIC" ? "QRIS Statis" : "Bayar di Kasir"}
                      </span>
                      <strong className="mono" style={{ fontSize: 15, color: "#38bdf8" }}>
                        {formatIDR(f.totalAmount)}
                      </strong>
                    </div>

                    {f.orderStatus !== "CANCELLED" &&
                      (f.paymentStatus === "UNPAID" || f.paymentStatus === "REJECTED") && (
                        <div className={styles.btnRow}>
                          <button
                            type="button"
                            className={styles.btnSecondary}
                            style={{ minHeight: 38, fontSize: 12.5 }}
                            onClick={() =>
                              setQrisPreview({
                                title: f.orderCode,
                                amount: f.totalAmount,
                                qrisUrl: f.qrisImageUrl,
                              })
                            }
                          >
                            <QrCode size={14} /> Lihat QRIS
                          </button>
                          <label
                            className={styles.btnPrimary}
                            style={{ minHeight: 38, fontSize: 12.5, cursor: "pointer" }}
                          >
                            <Upload size={14} /> Upload Bukti
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,application/pdf"
                              hidden
                              onChange={(e) => {
                                handleUploadProof("FOOD", f.id, e.target.files?.[0]);
                                e.target.value = "";
                              }}
                            />
                          </label>
                        </div>
                      )}
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </aside>

      {qrisPreview && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setQrisPreview(null)}
        >
          <div
            className={styles.dialogModal}
            style={{ maxWidth: 360 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.dialogHeader}>
              <strong>QRIS • {qrisPreview.title}</strong>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 32, height: 32 }}
                onClick={() => setQrisPreview(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.dialogBody} style={{ alignItems: "center", textAlign: "center" }}>
              <img
                src={qrisPreview.qrisUrl}
                alt="QRIS Fast Gaming Malang"
                className={styles.qrisImage}
              />
              <div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  Total Transfer Pas:
                </div>
                <strong className="mono" style={{ fontSize: 20, color: "#38bdf8" }}>
                  {formatIDR(qrisPreview.amount)}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
