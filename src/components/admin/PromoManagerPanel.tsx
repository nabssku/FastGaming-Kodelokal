"use client";

import { useState } from "react";
import {
  Plus,
  Sparkles,
  Tag,
  Pencil,
  Trash2,
  X,
  CalendarClock,
  CheckCircle2,
  Camera,
  Loader2,
} from "lucide-react";
import { formatIDR } from "@/lib/format";
import type { PromotionDTO } from "@/types/app";
import { CardGridSkeleton } from "./AdminSkeletons";
import adminStyles from "./admin.module.css";
import styles from "@/components/customer/customer.module.css";

interface PromoManagerPanelProps {
  promos: PromotionDTO[];
  categories: Array<{ id: string; name: string }>;
  isLoading?: boolean;
  onRefresh: () => Promise<void>;
}

function toDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function PromoManagerPanel({
  promos,
  categories,
  isLoading = false,
  onRefresh,
}: PromoManagerPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  const [type, setType] = useState<"SPECIAL_OFFER" | "PROMO_CODE">("SPECIAL_OFFER");
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"FIXED" | "PERCENTAGE">("FIXED");
  const [discountValue, setDiscountValue] = useState("5000");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("");
  const [applicableTo, setApplicableTo] = useState<"BOOKING" | "FOOD" | "BOTH">("BOOKING");
  const [minPurchaseAmount, setMinPurchaseAmount] = useState("0");
  const [minDurationHours, setMinDurationHours] = useState("0");
  const [applicableCategoryIds, setApplicableCategoryIds] = useState<string[]>([]);
  const [requirements, setRequirements] = useState<string[]>([
    "Follow Instagram @fast_gaming.mlg",
    "Follow TikTok @fast_gaming.mlg",
    "Post Instagram Story & tag @fast_gaming.mlg",
  ]);
  const [newReqInput, setNewReqInput] = useState("");
  const [requiresProofUpload, setRequiresProofUpload] = useState(true);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [isActive, setIsActive] = useState(true);

  const openCreateModal = () => {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    setEditingId(null);
    setType("SPECIAL_OFFER");
    setCode("");
    setTitle("");
    setDescription("");
    setDiscountType("FIXED");
    setDiscountValue("5000");
    setMaxDiscountAmount("");
    setApplicableTo("BOOKING");
    setMinPurchaseAmount("12000");
    setMinDurationHours("1");
    setApplicableCategoryIds([]);
    setRequirements([
      "Follow Instagram @fast_gaming.mlg",
      "Follow TikTok @fast_gaming.mlg",
      "Post Instagram Story & tag @fast_gaming.mlg",
    ]);
    setNewReqInput("");
    setRequiresProofUpload(true);
    setStartsAt(toDatetimeLocal(now.toISOString()));
    setEndsAt(toDatetimeLocal(in30Days.toISOString()));
    setUsageLimit("100");
    setPerUserLimit("1");
    setIsActive(true);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (p: PromotionDTO) => {
    setEditingId(p.id);
    setType(p.type);
    setCode(p.code || "");
    setTitle(p.title);
    setDescription(p.description || "");
    setDiscountType(p.discountType);
    setDiscountValue(String(p.discountValue));
    setMaxDiscountAmount(p.maxDiscountAmount ? String(p.maxDiscountAmount) : "");
    setApplicableTo(p.applicableTo);
    setMinPurchaseAmount(String(p.minPurchaseAmount));
    setMinDurationHours(String(p.minDurationHours));
    setApplicableCategoryIds(p.applicableCategoryIds || []);
    setRequirements(p.requirements || []);
    setNewReqInput("");
    setRequiresProofUpload(p.requiresProofUpload);
    setStartsAt(toDatetimeLocal(p.startsAt));
    setEndsAt(toDatetimeLocal(p.endsAt));
    setUsageLimit(p.usageLimit ? String(p.usageLimit) : "");
    setPerUserLimit(p.perUserLimit ? String(p.perUserLimit) : "");
    setIsActive(p.isActive);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const addRequirement = () => {
    const t = newReqInput.trim();
    if (!t) return;
    setRequirements((prev) => [...prev, t]);
    setNewReqInput("");
  };

  const toggleCategoryFilter = (catId: string) => {
    setApplicableCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        type,
        code: type === "PROMO_CODE" ? code.trim().toUpperCase() : null,
        title: title.trim(),
        description: description.trim(),
        discountType,
        discountValue: Number.parseInt(discountValue, 10) || 0,
        maxDiscountAmount:
          discountType === "PERCENTAGE" && maxDiscountAmount
            ? Number.parseInt(maxDiscountAmount, 10)
            : null,
        applicableTo,
        minPurchaseAmount: Number.parseInt(minPurchaseAmount, 10) || 0,
        minDurationHours: Number.parseInt(minDurationHours, 10) || 0,
        applicableCategoryIds,
        requirements,
        requiresProofUpload,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
        usageLimit: usageLimit ? Number.parseInt(usageLimit, 10) : null,
        perUserLimit: perUserLimit ? Number.parseInt(perUserLimit, 10) : null,
        isActive,
      };

      const url = editingId ? `/api/admin/promos/${editingId}` : "/api/admin/promos";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menyimpan promo.");
        return;
      }
      setModalOpen(false);
      await onRefresh();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: PromotionDTO) => {
    setBusyAction(`toggle:${p.id}`);
    setPanelError(null);
    try {
      const res = await fetch(`/api/admin/promos/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPanelError(data.error || "Gagal mengubah status promo.");
        return;
      }
      await onRefresh();
    } catch {
      setPanelError("Terjadi kesalahan jaringan.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async (p: PromotionDTO) => {
    if (!window.confirm(`Hapus promo "${p.title}"?`)) return;
    setBusyAction(`delete:${p.id}`);
    setPanelError(null);
    try {
      const res = await fetch(`/api/admin/promos/${p.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPanelError(data.error || "Gagal menghapus promo.");
        return;
      }
      await onRefresh();
    } catch {
      setPanelError("Terjadi kesalahan jaringan.");
    } finally {
      setBusyAction(null);
    }
  };

  const renderStatusBadge = (status?: PromotionDTO["scheduleStatus"]) => {
    switch (status) {
      case "ACTIVE":
        return <span className={styles.badgeGreen}>Aktif</span>;
      case "SCHEDULED":
        return <span className={styles.badgeBlue}>Terjadwal</span>;
      case "EXPIRED":
        return <span className={styles.badgeRed}>Kedaluwarsa</span>;
      case "QUOTA_FULL":
        return <span className={styles.badgeAmber}>Kuota Habis</span>;
      default:
        return <span className={styles.badgeRed}>Nonaktif</span>;
    }
  };

  return (
    <div className={adminStyles.panel}>
      <div className={adminStyles.pageHeadingRow}>
        <div>
          <h2 className={adminStyles.pageHeading}>Promo &amp; Special Offer</h2>
          <p className={adminStyles.pageSub}>
            Atur Special Offer (follow IG/TikTok, post story, min. belanja/jam) dan Kode Promo terjadwal
          </p>
        </div>
        <button
          type="button"
          id="btn-admin-new-promo"
          className={`${adminStyles.btnSm} ${adminStyles.btnSmPrimary}`}
          disabled={isLoading}
          onClick={openCreateModal}
        >
          <Plus size={15} /> Buat Promo / Offer Baru
        </button>
      </div>

      {panelError && <div className={styles.warningBanner}>{panelError}</div>}

      {isLoading ? (
        <CardGridSkeleton count={4} />
      ) : promos.length === 0 ? (
        <div className={styles.emptySlotBox}>Belum ada promo atau special offer.</div>
      ) : (
        <div className={adminStyles.cardGrid}>
          {promos.map((p) => {
            const startTxt = new Date(p.startsAt).toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });
            const endTxt = new Date(p.endsAt).toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });

            return (
              <div key={p.id} className={adminStyles.itemCard}>
                <div className={adminStyles.itemCardHeader}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    {p.type === "SPECIAL_OFFER" ? (
                      <span className={styles.badgeAmber}>
                        <Sparkles size={11} /> Special Offer
                      </span>
                    ) : (
                      <span className={`${styles.badgeBlue} mono`}>
                        <Tag size={11} /> {p.code}
                      </span>
                    )}
                    {renderStatusBadge(p.scheduleStatus)}
                  </div>
                  <strong className="mono" style={{ fontSize: 14, color: "#34d399" }}>
                    {p.discountType === "FIXED"
                      ? `-${formatIDR(p.discountValue)}`
                      : `-${p.discountValue}%${
                          p.maxDiscountAmount
                            ? ` (maks ${formatIDR(p.maxDiscountAmount)})`
                            : ""
                        }`}
                  </strong>
                </div>

                <div>
                  <strong style={{ fontSize: 15 }}>{p.title}</strong>
                  {p.description && (
                    <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "var(--text-secondary)" }}>
                      {p.description}
                    </p>
                  )}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, color: "#cbd5e1" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <CalendarClock size={13} color="#38bdf8" />
                    {startTxt} – {endTxt}
                  </span>
                  <span>• Target: {p.applicableTo}</span>
                  {p.minPurchaseAmount > 0 && (
                    <span>• Min. {formatIDR(p.minPurchaseAmount)}</span>
                  )}
                  {p.minDurationHours > 0 && (
                    <span>• Min. {p.minDurationHours} jam</span>
                  )}
                  <span>
                    • Dipakai: {p.usageCount}
                    {p.usageLimit ? `/${p.usageLimit}` : ""}
                  </span>
                </div>

                {p.requiresProofUpload && (
                  <span className={styles.badgeBlue} style={{ alignSelf: "flex-start" }}>
                    <Camera size={12} /> Wajib Upload Screenshot Bukti
                  </span>
                )}

                {p.requirements.length > 0 && (
                  <ul className={styles.offerReqList}>
                    {p.requirements.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}

                <div className={adminStyles.actionRow} style={{ marginTop: "auto", paddingTop: 6 }}>
                  <button
                    type="button"
                    className={adminStyles.btnSm}
                    disabled={busyAction !== null}
                    onClick={() => openEditModal(p)}
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    type="button"
                    className={`${adminStyles.btnSm} ${
                      p.isActive ? adminStyles.btnSmAmber : adminStyles.btnSmSuccess
                    }`}
                    disabled={busyAction !== null}
                    onClick={() => toggleActive(p)}
                  >
                    {busyAction === `toggle:${p.id}` ? (
                      <>
                        <Loader2 size={13} className="animate-spin" /> Memproses...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={13} />
                        {p.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`${adminStyles.btnSm} ${adminStyles.btnSmDanger}`}
                    disabled={busyAction !== null}
                    onClick={() => handleDelete(p)}
                  >
                    {busyAction === `delete:${p.id}` ? (
                      <>
                        <Loader2 size={13} className="animate-spin" /> Menghapus...
                      </>
                    ) : (
                      <>
                        <Trash2 size={13} /> Hapus
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className={styles.dialogModal}
            style={{ width: "min(620px, calc(100vw - 24px))" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.dialogHeader}>
              <strong>
                {editingId ? "Edit Promo / Special Offer" : "Buat Promo / Special Offer"}
              </strong>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 32, height: 32 }}
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className={styles.dialogBody}>
              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Jenis Promo</label>
                  <select
                    className={styles.input}
                    value={type}
                    onChange={(e) =>
                      setType(e.target.value as "SPECIAL_OFFER" | "PROMO_CODE")
                    }
                  >
                    <option value="SPECIAL_OFFER">
                      Special Offer (Tampil di Checkout)
                    </option>
                    <option value="PROMO_CODE">Kode Promo (Input Kode)</option>
                  </select>
                </div>

                {type === "PROMO_CODE" ? (
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Kode Promo *</label>
                    <input
                      className={`${styles.input} mono`}
                      placeholder="Contoh: MABAR20"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                    />
                  </div>
                ) : (
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Berlaku Untuk</label>
                    <select
                      className={styles.input}
                      value={applicableTo}
                      onChange={(e) =>
                        setApplicableTo(
                          e.target.value as "BOOKING" | "FOOD" | "BOTH"
                        )
                      }
                    >
                      <option value="BOOKING">Booking Ruangan/Konsol</option>
                      <option value="FOOD">Pesan Makan (F&amp;B)</option>
                      <option value="BOTH">Booking &amp; Pesan Makan</option>
                    </select>
                  </div>
                )}
              </div>

              {type === "PROMO_CODE" && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Berlaku Untuk</label>
                  <select
                    className={styles.input}
                    value={applicableTo}
                    onChange={(e) =>
                      setApplicableTo(
                        e.target.value as "BOOKING" | "FOOD" | "BOTH"
                      )
                    }
                  >
                    <option value="BOOKING">Booking Ruangan/Konsol</option>
                    <option value="FOOD">Pesan Makan (F&amp;B)</option>
                    <option value="BOTH">Booking &amp; Pesan Makan</option>
                  </select>
                </div>
              )}

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Judul Promo *</label>
                <input
                  className={styles.input}
                  placeholder="Contoh: Special Offer Follow IG, TikTok & Post Story"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>Deskripsi Singkat</label>
                <textarea
                  className={styles.textarea}
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Tipe Potongan</label>
                  <select
                    className={styles.input}
                    value={discountType}
                    onChange={(e) =>
                      setDiscountType(e.target.value as "FIXED" | "PERCENTAGE")
                    }
                  >
                    <option value="FIXED">Potongan Nominal (Rp)</option>
                    <option value="PERCENTAGE">Potongan Persentase (%)</option>
                  </select>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>
                    {discountType === "FIXED" ? "Nominal Potongan (Rp)" : "Persentase (%)"}
                  </label>
                  <input
                    type="number"
                    className={styles.input}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                  />
                </div>
              </div>

              {discountType === "PERCENTAGE" && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>
                    Maksimal Potongan (Rp, opsional)
                  </label>
                  <input
                    type="number"
                    className={styles.input}
                    placeholder="Kosongkan jika tanpa batas"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                  />
                </div>
              )}

              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Tanggal &amp; Jam Mulai *</label>
                  <input
                    type="datetime-local"
                    className={styles.input}
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Tanggal &amp; Jam Berakhir *</label>
                  <input
                    type="datetime-local"
                    className={styles.input}
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                  />
                </div>
              </div>

              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Min. Pembelian (Rp)</label>
                  <input
                    type="number"
                    className={styles.input}
                    value={minPurchaseAmount}
                    onChange={(e) => setMinPurchaseAmount(e.target.value)}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Min. Durasi Booking (Jam)</label>
                  <input
                    type="number"
                    className={styles.input}
                    value={minDurationHours}
                    onChange={(e) => setMinDurationHours(e.target.value)}
                  />
                </div>
              </div>

              <div className={adminStyles.twoCol}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Kuota Total (Opsional)</label>
                  <input
                    type="number"
                    className={styles.input}
                    placeholder="Kosong = tanpa batas"
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                  />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Batas Per Akun (Opsional)</label>
                  <input
                    type="number"
                    className={styles.input}
                    placeholder="Mis. 1"
                    value={perUserLimit}
                    onChange={(e) => setPerUserLimit(e.target.value)}
                  />
                </div>
              </div>

              {/* Filter Kategori Ruangan */}
              {applicableTo !== "FOOD" && categories.length > 0 && (
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>
                    Khusus Kategori Ruangan (Kosongkan = Semua Kategori)
                  </label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {categories.map((cat) => {
                      const checked = applicableCategoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategoryFilter(cat.id)}
                          className={`${adminStyles.btnSm} ${
                            checked ? adminStyles.btnSmPrimary : ""
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Syarat Custom (Follow IG, TikTok, Post Story, dll) */}
              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>
                  Daftar Syarat Promo (Bisa Disesuaikan Bebas)
                </label>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {requirements.map((req, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        padding: "8px 10px",
                        borderRadius: 9,
                        background: "var(--bg-input)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: 13,
                      }}
                    >
                      <span>{req}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRequirements((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "#fb7185",
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className={styles.promoCodeRow}>
                  <input
                    className={styles.input}
                    style={{ textTransform: "none", letterSpacing: "normal" }}
                    placeholder="Tambah syarat baru (mis. Follow TikTok @fast_gaming.mlg)"
                    value={newReqInput}
                    onChange={(e) => setNewReqInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addRequirement();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.promoCodeApplyBtn}
                    onClick={addRequirement}
                  >
                    + Tambah
                  </button>
                </div>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "var(--bg-input)",
                  cursor: "pointer",
                  fontSize: 13.5,
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={requiresProofUpload}
                  onChange={(e) => setRequiresProofUpload(e.target.checked)}
                />
                Wajibkan pelanggan upload screenshot bukti syarat (follow IG/TikTok/post story)
              </label>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "var(--bg-input)",
                  cursor: "pointer",
                  fontSize: 13.5,
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                Promo langsung aktif
              </label>

              {errorMsg && <div className={styles.warningBanner}>{errorMsg}</div>}
            </div>

            <div className={styles.dialogFooter}>
              <div className={styles.btnRow}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="button"
                  id="btn-save-promo"
                  className={styles.btnPrimary}
                  disabled={saving}
                  onClick={handleSave}
                >
                  {saving ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    "Simpan Promo"
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
