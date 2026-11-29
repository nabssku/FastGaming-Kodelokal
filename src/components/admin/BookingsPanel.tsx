"use client";

import { useState } from "react";
import {
  Plus,
  Search,
  Eye,
  CheckCircle2,
  XCircle,
  Play,
  Flag,
  X,
  Camera,
  Loader2,
  FileText,
} from "lucide-react";
import {
  formatHour,
  formatIDR,
  formatShortIndonesianDate,
  getTodayWibDateString,
} from "@/lib/format";
import { detectMediaKind } from "@/lib/media-utils";
import type { BranchDTO, CustomerBookingDTO, RoomModeDTO } from "@/types/app";
import { CardGridSkeleton } from "./AdminSkeletons";
import adminStyles from "./admin.module.css";
import styles from "@/components/customer/customer.module.css";

interface AdminCategoryCatalog {
  id: string;
  branchId: string;
  name: string;
  modes: RoomModeDTO[];
  units: Array<{ id: string; code: string; name: string; status: string }>;
}

interface BookingsPanelProps {
  bookings: CustomerBookingDTO[];
  branches: BranchDTO[];
  categories: AdminCategoryCatalog[];
  isLoading?: boolean;
  onRefresh: () => Promise<void>;
}

export function BookingsPanel({
  bookings,
  branches,
  categories,
  isLoading = false,
  onRefresh,
}: BookingsPanelProps) {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [search, setSearch] = useState("");

  const [inspectBooking, setInspectBooking] =
    useState<CustomerBookingDTO | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Walk-in booking modal
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [wiCategoryId, setWiCategoryId] = useState("");
  const [wiModeId, setWiModeId] = useState("");
  const [wiDate, setWiDate] = useState(getTodayWibDateString());
  const [wiStart, setWiStart] = useState("14");
  const [wiEnd, setWiEnd] = useState("16");
  const [wiName, setWiName] = useState("");
  const [wiPhone, setWiPhone] = useState("");
  const [wiPayStatus, setWiPayStatus] = useState<"PAID" | "UNPAID">("PAID");
  const [wiError, setWiError] = useState<string | null>(null);

  const filtered = bookings.filter((b) => {
    if (statusFilter !== "ALL" && b.bookingStatus !== statusFilter) return false;
    if (dateFilter && b.bookingDate !== dateFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        b.bookingCode.toLowerCase().includes(q) ||
        b.customerName.toLowerCase().includes(q) ||
        b.customerPhone.toLowerCase().includes(q) ||
        b.unitName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const patchBooking = async (
    id: string,
    payload: Record<string, unknown>,
    actionKey: string
  ) => {
    setBusyAction(actionKey);
    setActionError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setActionError(errData.error || "Gagal memperbarui status booking.");
        return;
      }
      await onRefresh();
      setInspectBooking(null);
    } catch {
      setActionError("Terjadi kesalahan jaringan saat memproses booking.");
    } finally {
      setBusyAction(null);
    }
  };

  const openWalkIn = () => {
    const firstCat = categories[0];
    setWiCategoryId(firstCat?.id || "");
    setWiModeId(firstCat?.modes[0]?.id || "");
    setWiDate(getTodayWibDateString());
    setWiStart("14");
    setWiEnd("16");
    setWiName("");
    setWiPhone("08");
    setWiPayStatus("PAID");
    setWiError(null);
    setWalkInOpen(true);
  };

  const handleCreateWalkIn = async () => {
    if (!branches[0] || !wiCategoryId || !wiModeId) return;
    setBusyAction("walkin");
    setWiError(null);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: branches[0].id,
          categoryId: wiCategoryId,
          modeId: wiModeId,
          bookingDate: wiDate,
          startHour: Number.parseInt(wiStart, 10),
          endHour: Number.parseInt(wiEnd, 10),
          customerName: wiName.trim() || "Walk-In Customer",
          customerPhone: wiPhone.trim() || "0800000000",
          paymentMethod: "PAY_AT_COUNTER",
          paymentStatus: wiPayStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWiError(data.error || "Gagal menyimpan booking walk-in.");
        return;
      }
      setWalkInOpen(false);
      await onRefresh();
    } catch {
      setWiError("Kesalahan jaringan.");
    } finally {
      setBusyAction(null);
    }
  };

  const selectedWiCat = categories.find((c) => c.id === wiCategoryId);
  const isAnyBusy = busyAction !== null;

  return (
    <div className={adminStyles.panel}>
      <div className={adminStyles.pageHeadingRow}>
        <div>
          <h2 className={adminStyles.pageHeading}>Manajemen Booking</h2>
          <p className={adminStyles.pageSub}>
            Verifikasi bukti bayar QRIS &amp; bukti Special Offer, atur status main, dan catat Walk-In
          </p>
        </div>
        <button
          type="button"
          id="btn-admin-walkin"
          className={`${adminStyles.btnSm} ${adminStyles.btnSmPrimary}`}
          disabled={isLoading || categories.length === 0}
          onClick={openWalkIn}
        >
          <Plus size={15} /> Tambah Walk-In (Kasir)
        </button>
      </div>

      {actionError && !inspectBooking && (
        <div className={styles.warningBanner}>{actionError}</div>
      )}

      <div className={adminStyles.filterRow}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search
            size={15}
            color="#64748b"
            style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
          />
          <input
            className={styles.input}
            style={{ paddingLeft: 36, minHeight: 42 }}
            placeholder="Cari kode booking, nama, WA, unit..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <input
          type="date"
          className={styles.input}
          style={{ width: "auto", minHeight: 42 }}
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
        />
        <select
          className={styles.input}
          style={{ width: "auto", minHeight: 42 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="ALL">Semua Status</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Dikonfirmasi</option>
          <option value="CHECKED_IN">Sedang Main</option>
          <option value="COMPLETED">Selesai</option>
          <option value="CANCELLED">Dibatalkan</option>
        </select>
      </div>

      {isLoading ? (
        <CardGridSkeleton count={4} />
      ) : filtered.length === 0 ? (
        <div className={styles.emptySlotBox}>Tidak ada data booking yang cocok.</div>
      ) : (
        <div className={adminStyles.cardGrid}>
          {filtered.map((b) => (
            <div key={b.id} className={adminStyles.itemCard}>
              <div className={adminStyles.itemCardHeader}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                  <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: "#38bdf8" }}>
                    {b.bookingCode}
                  </span>
                  {b.isWalkIn && <span className={styles.badgeBlue}>Walk-In</span>}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <span
                    className={
                      b.bookingStatus === "CANCELLED"
                        ? styles.badgeRed
                        : b.bookingStatus === "PENDING"
                        ? styles.badgeAmber
                        : styles.badgeGreen
                    }
                  >
                    {b.bookingStatus}
                  </span>
                  <span
                    className={
                      b.paymentStatus === "PAID"
                        ? styles.badgeGreen
                        : b.paymentStatus === "WAITING_VERIFICATION"
                        ? styles.badgeAmber
                        : styles.badgeRed
                    }
                  >
                    {b.paymentStatus === "WAITING_VERIFICATION"
                      ? "Cek Bukti QRIS"
                      : b.paymentStatus}
                  </span>
                </div>
              </div>

              <div style={{ fontSize: 13.5 }}>
                <strong>{b.customerName}</strong>{" "}
                <span style={{ color: "var(--text-secondary)" }}>
                  ({b.customerPhone})
                </span>
                <div style={{ color: "#cbd5e1", marginTop: 3 }}>
                  {b.unitName} • <strong>{b.modeName}</strong>
                </div>
                <div style={{ color: "var(--text-secondary)", fontSize: 12.5, marginTop: 2 }}>
                  {formatShortIndonesianDate(b.bookingDate)} •{" "}
                  {formatHour(b.startHour)}–{formatHour(b.endHour)} ({b.durationHours} jam)
                </div>
              </div>

              {b.promoTitleSnapshot && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 12 }}>
                  <span className={styles.badgeGreen}>
                    Promo: {b.promoCodeSnapshot || b.promoTitleSnapshot} (-{formatIDR(b.discountAmount)})
                  </span>
                  {b.promoVerificationStatus === "PENDING_REVIEW" && (
                    <span className={styles.badgeAmber}>
                      <Camera size={11} /> Cek Bukti Syarat ({b.promoProofUrls.length})
                    </span>
                  )}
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
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {b.paymentMethod === "QRIS_STATIC" ? "QRIS Statis" : "Kasir"}
                </span>
                <strong className="mono" style={{ fontSize: 15, color: "#38bdf8" }}>
                  {formatIDR(b.totalAmount)}
                </strong>
              </div>

              <div className={adminStyles.actionRow}>
                <button
                  type="button"
                  className={`${adminStyles.btnSm} ${adminStyles.btnSmPrimary}`}
                  disabled={isAnyBusy}
                  onClick={() => {
                    setInspectBooking(b);
                    setAdminNote(b.adminNote || "");
                    setActionError(null);
                  }}
                >
                  <Eye size={13} /> Detail &amp; Verifikasi
                </button>
                {b.bookingStatus === "CONFIRMED" && (
                  <button
                    type="button"
                    className={`${adminStyles.btnSm} ${adminStyles.btnSmSuccess}`}
                    disabled={isAnyBusy}
                    onClick={() =>
                      patchBooking(
                        b.id,
                        { bookingStatus: "CHECKED_IN" },
                        `checkin:${b.id}`
                      )
                    }
                  >
                    {busyAction === `checkin:${b.id}` ? (
                      <>
                        <Loader2 size={13} className="animate-spin" /> Memproses...
                      </>
                    ) : (
                      <>
                        <Play size={13} /> Check-In
                      </>
                    )}
                  </button>
                )}
                {b.bookingStatus === "CHECKED_IN" && (
                  <button
                    type="button"
                    className={adminStyles.btnSm}
                    disabled={isAnyBusy}
                    onClick={() =>
                      patchBooking(
                        b.id,
                        { bookingStatus: "COMPLETED" },
                        `complete:${b.id}`
                      )
                    }
                  >
                    {busyAction === `complete:${b.id}` ? (
                      <>
                        <Loader2 size={13} className="animate-spin" /> Memproses...
                      </>
                    ) : (
                      <>
                        <Flag size={13} /> Selesai
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inspect & Verify Modal */}
      {inspectBooking && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            if (!isAnyBusy) setInspectBooking(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={styles.dialogModal}
            style={{ width: "min(580px, calc(100vw - 24px))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.dialogHeader}>
              <strong>Verifikasi • {inspectBooking.bookingCode}</strong>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 32, height: 32 }}
                disabled={isAnyBusy}
                onClick={() => setInspectBooking(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.dialogBody}>
              <div className={styles.receiptCard}>
                <div className={styles.receiptRow}>
                  <span>Pelanggan</span>
                  <span>
                    {inspectBooking.customerName} ({inspectBooking.customerPhone})
                  </span>
                </div>
                <div className={styles.receiptRow}>
                  <span>Unit / Paket</span>
                  <span>
                    {inspectBooking.unitName} • {inspectBooking.modeName}
                  </span>
                </div>
                <div className={styles.receiptRow}>
                  <span>Jadwal</span>
                  <span>
                    {formatShortIndonesianDate(inspectBooking.bookingDate)} •{" "}
                    {formatHour(inspectBooking.startHour)}–
                    {formatHour(inspectBooking.endHour)}
                  </span>
                </div>
                <div className={styles.receiptRow}>
                  <span>Subtotal</span>
                  <span className="mono">{formatIDR(inspectBooking.subtotalAmount)}</span>
                </div>
                {inspectBooking.discountAmount > 0 && (
                  <div className={styles.receiptRow}>
                    <span style={{ color: "#34d399" }}>
                      Promo ({inspectBooking.promoCodeSnapshot || inspectBooking.promoTitleSnapshot})
                    </span>
                    <span className="mono" style={{ color: "#34d399" }}>
                      - {formatIDR(inspectBooking.discountAmount)}
                    </span>
                  </div>
                )}
                <div className={styles.receiptTotalRow}>
                  <span>Total Tagihan</span>
                  <span className={`${styles.receiptTotalValue} mono`}>
                    {formatIDR(inspectBooking.totalAmount)}
                  </span>
                </div>
              </div>

              {inspectBooking.paymentProofUrl && (
                <div className={styles.fieldGroup}>
                  <span className={styles.fieldLabel}>Bukti Transfer QRIS</span>
                  {detectMediaKind(inspectBooking.paymentProofUrl) === "file" ? (
                    <a
                      href={inspectBooking.paymentProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.btnSecondary}
                    >
                      <FileText size={16} /> Buka Dokumen / PDF Bukti Bayar
                    </a>
                  ) : (
                    <a
                      href={inspectBooking.paymentProofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <img
                        src={inspectBooking.paymentProofUrl}
                        alt="Bukti QRIS"
                        className={adminStyles.proofImgFull}
                      />
                    </a>
                  )}
                </div>
              )}

              {inspectBooking.promoProofUrls &&
                inspectBooking.promoProofUrls.length > 0 && (
                  <div className={styles.fieldGroup}>
                    <span className={styles.fieldLabel}>
                      Bukti Syarat Special Offer (Follow IG/TikTok/Story)
                    </span>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                        gap: 8,
                      }}
                    >
                      {inspectBooking.promoProofUrls.map((url, idx) => {
                        const kind = detectMediaKind(url);
                        if (kind === "video") {
                          return (
                            <video
                              key={idx}
                              src={url}
                              controls
                              playsInline
                              className={adminStyles.proofImgFull}
                              style={{ maxHeight: 200 }}
                            />
                          );
                        }
                        if (kind === "file") {
                          return (
                            <a
                              key={idx}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.btnSecondary}
                              style={{ minHeight: 54 }}
                            >
                              <FileText size={16} /> File Bukti #{idx + 1}
                            </a>
                          );
                        }
                        return (
                          <a
                            key={idx}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <img
                              src={url}
                              alt={`Bukti promo ${idx + 1}`}
                              className={adminStyles.proofImgFull}
                              style={{ maxHeight: 180 }}
                            />
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Catatan Admin (Opsional)</label>
                <input
                  className={styles.input}
                  disabled={isAnyBusy}
                  placeholder="Misal: Pembayaran & bukti follow IG valid"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                />
              </div>

              {actionError && (
                <div className={styles.warningBanner}>{actionError}</div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={isAnyBusy}
                  onClick={() =>
                    patchBooking(
                      inspectBooking.id,
                      {
                        paymentStatus: "PAID",
                        bookingStatus: "CONFIRMED",
                        promoVerificationStatus:
                          inspectBooking.promoVerificationStatus === "PENDING_REVIEW"
                            ? "APPROVED"
                            : inspectBooking.promoVerificationStatus,
                        adminNote,
                      },
                      "approve"
                    )
                  }
                >
                  {busyAction === "approve" ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Memverifikasi &amp; Mengonfirmasi...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      Terima Pembayaran &amp; Konfirmasi Booking
                    </>
                  )}
                </button>

                {inspectBooking.promoVerificationStatus === "PENDING_REVIEW" && (
                  <button
                    type="button"
                    className={`${adminStyles.btnSm} ${adminStyles.btnSmAmber}`}
                    style={{ justifyContent: "center", minHeight: 42 }}
                    disabled={isAnyBusy}
                    onClick={() =>
                      patchBooking(
                        inspectBooking.id,
                        {
                          promoVerificationStatus: "REJECTED",
                          revertDiscount: true,
                          adminNote:
                            adminNote ||
                            "Bukti follow IG/TikTok/Story belum lengkap, diskon dibatalkan.",
                        },
                        "reject-promo"
                      )
                    }
                  >
                    {busyAction === "reject-promo" ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        Memproses Penolakan Promo...
                      </>
                    ) : (
                      "Tolak Bukti Promo & Kembalikan Harga Normal"
                    )}
                  </button>
                )}

                <div className={styles.btnRow}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    disabled={isAnyBusy}
                    onClick={() =>
                      patchBooking(
                        inspectBooking.id,
                        {
                          paymentStatus: "REJECTED",
                          adminNote:
                            adminNote || "Bukti pembayaran tidak terbaca / belum masuk.",
                        },
                        "reject-payment"
                      )
                    }
                  >
                    {busyAction === "reject-payment" ? (
                      <>
                        <Loader2 size={15} className="animate-spin" /> Memproses...
                      </>
                    ) : (
                      "Tolak Bukti Bayar"
                    )}
                  </button>
                  <button
                    type="button"
                    className={styles.btnDangerOutline}
                    disabled={isAnyBusy}
                    onClick={() =>
                      patchBooking(
                        inspectBooking.id,
                        {
                          bookingStatus: "CANCELLED",
                          adminNote: adminNote || "Dibatalkan oleh admin.",
                        },
                        "cancel"
                      )
                    }
                  >
                    {busyAction === "cancel" ? (
                      <>
                        <Loader2 size={15} className="animate-spin" /> Membatalkan...
                      </>
                    ) : (
                      <>
                        <XCircle size={15} /> Batalkan Booking
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Walk-In Modal */}
      {walkInOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            if (!isAnyBusy) setWalkInOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={styles.dialogModal}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.dialogHeader}>
              <strong>Tambah Booking Walk-In (Kasir)</strong>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 32, height: 32 }}
                disabled={isAnyBusy}
                onClick={() => setWalkInOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.dialogBody}>
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Kategori Ruangan</label>
                <select
                  className={styles.input}
                  disabled={isAnyBusy}
                  value={wiCategoryId}
                  onChange={(e) => {
                    const nextCatId = e.target.value;
                    setWiCategoryId(nextCatId);
                    const found = categories.find((c) => c.id === nextCatId);
                    setWiModeId(found?.modes[0]?.id || "");
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Mode / Paket Harga</label>
                <select
                  className={styles.input}
                  disabled={isAnyBusy}
                  value={wiModeId}
                  onChange={(e) => setWiModeId(e.target.value)}
                >
                  {(selectedWiCat?.modes || []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — {formatIDR(m.pricePerHour)}/jam
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Tanggal</label>
                <input
                  type="date"
                  className={styles.input}
                  disabled={isAnyBusy}
                  value={wiDate}
                  onChange={(e) => setWiDate(e.target.value)}
                />
              </div>

              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Jam Mulai</label>
                  <select
                    className={styles.input}
                    disabled={isAnyBusy}
                    value={wiStart}
                    onChange={(e) => setWiStart(e.target.value)}
                  >
                    {Array.from({ length: 13 }, (_, i) => i + 10).map((h) => (
                      <option key={h} value={String(h)}>
                        {formatHour(h)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Jam Selesai</label>
                  <select
                    className={styles.input}
                    disabled={isAnyBusy}
                    value={wiEnd}
                    onChange={(e) => setWiEnd(e.target.value)}
                  >
                    {Array.from({ length: 13 }, (_, i) => i + 11).map((h) => (
                      <option key={h} value={String(h)}>
                        {formatHour(h)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Nama Pelanggan</label>
                  <input
                    className={styles.input}
                    disabled={isAnyBusy}
                    placeholder="Nama pelanggan"
                    value={wiName}
                    onChange={(e) => setWiName(e.target.value)}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>No. WhatsApp</label>
                  <input
                    className={styles.input}
                    disabled={isAnyBusy}
                    value={wiPhone}
                    onChange={(e) => setWiPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Status Pembayaran</label>
                <select
                  className={styles.input}
                  disabled={isAnyBusy}
                  value={wiPayStatus}
                  onChange={(e) =>
                    setWiPayStatus(e.target.value as "PAID" | "UNPAID")
                  }
                >
                  <option value="PAID">Sudah Lunas (Konfirmasi Langsung)</option>
                  <option value="UNPAID">Bayar Nanti di Kasir</option>
                </select>
              </div>

              {wiError && <div className={styles.warningBanner}>{wiError}</div>}
            </div>
            <div className={styles.dialogFooter}>
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={isAnyBusy}
                onClick={handleCreateWalkIn}
              >
                {busyAction === "walkin" ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Menyimpan Walk-In...
                  </>
                ) : (
                  "Simpan Walk-In Booking"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
