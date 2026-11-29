"use client";

import { useState } from "react";
import {
  Plus,
  Save,
  Upload,
  Trash2,
  CheckCircle2,
  Wrench,
  Loader2,
  UtensilsCrossed,
  FileText,
} from "lucide-react";
import { formatIDR } from "@/lib/format";
import { detectMediaKind } from "@/lib/media-utils";
import type {
  BranchDTO,
  CustomerFoodOrderDTO,
  MenuItemDTO,
  PromoBannerDTO,
  RoomModeDTO,
} from "@/types/app";
import adminStyles from "./admin.module.css";
import styles from "@/components/customer/customer.module.css";

interface AdminCategoryFull {
  id: string;
  branchId: string;
  name: string;
  description: string;
  consoleType: string;
  modes: RoomModeDTO[];
  units: Array<{
    id: string;
    code: string;
    name: string;
    isSmoking: boolean;
    status: "ACTIVE" | "MAINTENANCE";
  }>;
}

/* 1. F&B Orders Queue */
export function FoodOrdersPanel({
  orders,
  onRefresh,
}: {
  orders: CustomerFoodOrderDTO[];
  onRefresh: () => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const updateOrder = async (id: string, payload: Record<string, unknown>) => {
    setBusyId(id);
    try {
      await fetch(`/api/admin/food-orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={adminStyles.panel}>
      <div>
        <h2 className={adminStyles.pageHeading}>Antrian Pesan Makan (F&amp;B)</h2>
        <p className={adminStyles.pageSub}>
          Kelola pesanan makanan &amp; minuman yang diantar ke unit konsol/VIP Room
        </p>
      </div>

      {orders.length === 0 ? (
        <div className={styles.emptySlotBox}>Belum ada pesanan makan masuk.</div>
      ) : (
        <div className={adminStyles.cardGrid}>
          {orders.map((o) => (
            <div key={o.id} className={adminStyles.itemCard}>
              <div className={adminStyles.itemCardHeader}>
                <span className="mono" style={{ fontSize: 13, fontWeight: 800, color: "#38bdf8" }}>
                  {o.orderCode}
                </span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span className={styles.badgeBlue}>{o.orderStatus}</span>
                  <span
                    className={
                      o.paymentStatus === "PAID"
                        ? styles.badgeGreen
                        : styles.badgeAmber
                    }
                  >
                    {o.paymentStatus}
                  </span>
                </div>
              </div>

              <div style={{ fontSize: 13.5 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <UtensilsCrossed size={14} color="#38bdf8" />
                  <strong>{o.roomLabel}</strong> — {o.customerName}
                </div>
                {o.notes && (
                  <div style={{ fontSize: 12, color: "#fde68a", marginTop: 3 }}>
                    Catatan: {o.notes}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 12.5, color: "#cbd5e1" }}>
                {o.items.map((it, idx) => (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>{it.quantity}× {it.itemName}</span>
                    <span className="mono">{formatIDR(it.subtotal)}</span>
                  </div>
                ))}
              </div>

              {o.paymentProofUrl &&
                (detectMediaKind(o.paymentProofUrl) === "file" ? (
                  <a
                    href={o.paymentProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.btnSecondary}
                    style={{ minHeight: 40, fontSize: 12.5 }}
                  >
                    <FileText size={15} /> Buka Dokumen Bukti Bayar
                  </a>
                ) : (
                  <a href={o.paymentProofUrl} target="_blank" rel="noopener noreferrer">
                    <img
                      src={o.paymentProofUrl}
                      alt="Bukti bayar F&B"
                      className={adminStyles.proofImgFull}
                      style={{ maxHeight: 150 }}
                    />
                  </a>
                ))}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingTop: 8,
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {o.paymentMethod === "QRIS_STATIC" ? "QRIS" : "Kasir"}
                </span>
                <strong className="mono" style={{ color: "#38bdf8" }}>
                  {formatIDR(o.totalAmount)}
                </strong>
              </div>

              <div className={adminStyles.actionRow}>
                {o.paymentStatus !== "PAID" && (
                  <button
                    type="button"
                    className={`${adminStyles.btnSm} ${adminStyles.btnSmSuccess}`}
                    disabled={busyId === o.id}
                    onClick={() => updateOrder(o.id, { paymentStatus: "PAID" })}
                  >
                    Tandai Lunas
                  </button>
                )}
                {o.orderStatus === "PENDING" && (
                  <button
                    type="button"
                    className={`${adminStyles.btnSm} ${adminStyles.btnSmPrimary}`}
                    disabled={busyId === o.id}
                    onClick={() => updateOrder(o.id, { orderStatus: "PREPARING" })}
                  >
                    Siapkan
                  </button>
                )}
                {o.orderStatus !== "DELIVERED" && o.orderStatus !== "CANCELLED" && (
                  <button
                    type="button"
                    className={adminStyles.btnSm}
                    disabled={busyId === o.id}
                    onClick={() => updateOrder(o.id, { orderStatus: "DELIVERED" })}
                  >
                    Sudah Diantar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* 2. Rooms, Consoles & Official Pricelist Manager */
export function CatalogPanel({
  branchId,
  categories,
  onRefresh,
}: {
  branchId: string;
  categories: AdminCategoryFull[];
  onRefresh: () => Promise<void>;
}) {
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const [newUnitCatId, setNewUnitCatId] = useState(categories[0]?.id || "");
  const [newUnitCode, setNewUnitCode] = useState("");
  const [newUnitName, setNewUnitName] = useState("");
  const [newUnitSmoking, setNewUnitSmoking] = useState(false);

  const saveModePrice = async (mode: RoomModeDTO) => {
    const raw = priceDrafts[mode.id];
    const nextPrice = Number.parseInt(raw || String(mode.pricePerHour), 10);
    if (!nextPrice || nextPrice < 1000) return;
    setSavingId(mode.id);
    try {
      await fetch("/api/admin/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "mode",
          action: "update",
          id: mode.id,
          pricePerHour: nextPrice,
        }),
      });
      await onRefresh();
    } finally {
      setSavingId(null);
    }
  };

  const toggleUnitStatus = async (unit: { id: string; status: "ACTIVE" | "MAINTENANCE" }) => {
    setSavingId(unit.id);
    try {
      await fetch("/api/admin/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "unit",
          action: "update",
          id: unit.id,
          status: unit.status === "ACTIVE" ? "MAINTENANCE" : "ACTIVE",
        }),
      });
      await onRefresh();
    } finally {
      setSavingId(null);
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitCatId || !newUnitCode.trim() || !newUnitName.trim()) return;
    setSavingId("new-unit");
    try {
      const res = await fetch("/api/admin/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "unit",
          action: "create",
          branchId,
          categoryId: newUnitCatId,
          code: newUnitCode.trim().toUpperCase(),
          name: newUnitName.trim(),
          isSmoking: newUnitSmoking,
        }),
      });
      if (res.ok) {
        setNewUnitCode("");
        setNewUnitName("");
        await onRefresh();
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className={adminStyles.panel}>
        <div>
          <h2 className={adminStyles.pageHeading}>Ruangan, Konsol &amp; Daftar Harga</h2>
          <p className={adminStyles.pageSub}>
            Sesuaikan tarif per jam (PS 3, PS 4, VIP A–D) serta status aktif/maintenance tiap unit fisik
          </p>
        </div>

        {categories.map((cat) => (
          <div
            key={cat.id}
            style={{
              padding: 14,
              borderRadius: 14,
              background: "var(--bg-muted)",
              border: "1px solid var(--border-subtle)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div>
              <strong style={{ fontSize: 16 }}>{cat.name}</strong>
              <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                {cat.description}
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", textTransform: "uppercase" }}>
                Tarif Mode / Varian
              </span>
              {cat.modes.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: 10,
                    borderRadius: 10,
                    background: "var(--bg-input)",
                  }}
                >
                  <div style={{ minWidth: 160, flex: 1 }}>
                    <strong style={{ fontSize: 14 }}>{m.name}</strong>
                    <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {m.description}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      type="number"
                      className={`${styles.input} mono`}
                      style={{ width: 120, minHeight: 38, padding: "6px 10px" }}
                      value={priceDrafts[m.id] ?? String(m.pricePerHour)}
                      onChange={(e) =>
                        setPriceDrafts((p) => ({ ...p, [m.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className={`${adminStyles.btnSm} ${adminStyles.btnSmPrimary}`}
                      disabled={savingId === m.id}
                      onClick={() => saveModePrice(m)}
                    >
                      <Save size={13} /> Simpan
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 800, color: "#38bdf8", textTransform: "uppercase" }}>
                Daftar Unit Fisik ({cat.units.length})
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {cat.units.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    disabled={savingId === u.id}
                    onClick={() => toggleUnitStatus(u)}
                    className={`${adminStyles.btnSm} ${
                      u.status === "ACTIVE"
                        ? adminStyles.btnSmSuccess
                        : adminStyles.btnSmDanger
                    }`}
                  >
                    {u.status === "ACTIVE" ? (
                      <CheckCircle2 size={13} />
                    ) : (
                      <Wrench size={13} />
                    )}
                    <span>
                      {u.code} • {u.name} ({u.status === "ACTIVE" ? "Aktif" : "Maintenance"})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Unit Form */}
      <form onSubmit={handleAddUnit} className={adminStyles.panel}>
        <strong style={{ fontSize: 15 }}>Tambah Unit Konsol / Ruangan Baru</strong>
        <div className={adminStyles.twoCol}>
          <select
            className={styles.input}
            value={newUnitCatId || categories[0]?.id || ""}
            onChange={(e) => setNewUnitCatId(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            className={styles.input}
            placeholder="Kode Unit (mis. VIP5-03)"
            value={newUnitCode}
            onChange={(e) => setNewUnitCode(e.target.value)}
          />
          <input
            className={styles.input}
            placeholder="Nama Unit (mis. VIP Room PS 5 #3)"
            value={newUnitName}
            onChange={(e) => setNewUnitName(e.target.value)}
          />
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "0 10px",
              fontSize: 13.5,
            }}
          >
            <input
              type="checkbox"
              checked={newUnitSmoking}
              onChange={(e) => setNewUnitSmoking(e.target.checked)}
            />
            Area Smoking
          </label>
        </div>
        <button
          type="submit"
          className={styles.btnPrimary}
          style={{ maxWidth: 240 }}
          disabled={savingId === "new-unit"}
        >
          <Plus size={15} /> Tambah Unit
        </button>
      </form>
    </div>
  );
}

/* 3. F&B Menu Manager */
export function MenuPanel({
  branchId,
  menus,
  onRefresh,
}: {
  branchId: string;
  menus: MenuItemDTO[];
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<MenuItemDTO["category"]>("MAKANAN");
  const [price, setPrice] = useState("15000");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("/images/food-indomie.jpg");
  const [busy, setBusy] = useState(false);

  const uploadImg = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", "MENU");
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const data = await res.json();
      if (res.ok) setImageUrl(data.url);
    } finally {
      setBusy(false);
    }
  };

  const addMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          name: name.trim(),
          category,
          price: Number.parseInt(price, 10) || 10000,
          description: description.trim(),
          imageUrl,
        }),
      });
      if (res.ok) {
        setName("");
        setDescription("");
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleMenu = async (m: MenuItemDTO) => {
    await fetch(`/api/admin/menu/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: !m.isAvailable }),
    });
    await onRefresh();
  };

  const deleteMenu = async (m: MenuItemDTO) => {
    if (!window.confirm(`Hapus menu "${m.name}"?`)) return;
    await fetch(`/api/admin/menu/${m.id}`, { method: "DELETE" });
    await onRefresh();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <form onSubmit={addMenu} className={adminStyles.panel}>
        <h2 className={adminStyles.pageHeading}>Menu Pesan Makan (F&amp;B)</h2>
        <div className={adminStyles.twoCol}>
          <input
            className={styles.input}
            placeholder="Nama menu baru"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <select
            className={styles.input}
            value={category}
            onChange={(e) => setCategory(e.target.value as MenuItemDTO["category"])}
          >
            <option value="MAKANAN">Makanan</option>
            <option value="MINUMAN">Minuman</option>
            <option value="SNACK">Snack</option>
            <option value="PAKET">Paket Mabar</option>
          </select>
          <input
            type="number"
            className={styles.input}
            placeholder="Harga (Rp)"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
          <label className={styles.btnSecondary} style={{ cursor: "pointer" }}>
            <Upload size={15} /> Upload Foto Menu
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => uploadImg(e.target.files?.[0])}
            />
          </label>
        </div>
        <input
          className={styles.input}
          placeholder="Deskripsi singkat menu"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <button
          type="submit"
          className={styles.btnPrimary}
          style={{ maxWidth: 220 }}
          disabled={busy}
        >
          <Plus size={15} /> Tambah Menu
        </button>
      </form>

      <div className={adminStyles.cardGrid}>
        {menus.map((m) => (
          <div key={m.id} className={adminStyles.itemCard}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <img
                src={m.imageUrl}
                alt={m.name}
                style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover", flexShrink: 0 }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong style={{ fontSize: 14.5 }}>{m.name}</strong>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {m.category} • <strong className="mono" style={{ color: "#38bdf8" }}>{formatIDR(m.price)}</strong>
                </div>
              </div>
            </div>
            <div className={adminStyles.actionRow}>
              <button
                type="button"
                className={`${adminStyles.btnSm} ${
                  m.isAvailable ? adminStyles.btnSmSuccess : adminStyles.btnSmAmber
                }`}
                onClick={() => toggleMenu(m)}
              >
                {m.isAvailable ? "Stok Tersedia" : "Sedang Habis"}
              </button>
              <button
                type="button"
                className={`${adminStyles.btnSm} ${adminStyles.btnSmDanger}`}
                onClick={() => deleteMenu(m)}
              >
                <Trash2 size={13} /> Hapus
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* 4. Banners & Branch Settings (including Logo, SMO Card, Static QRIS & Booking Rules) */
export function BannersAndSettingsPanel({
  branch,
  banners,
  onRefresh,
}: {
  branch: BranchDTO | undefined;
  banners: PromoBannerDTO[];
  onRefresh: () => Promise<void>;
}) {
  if (!branch) {
    return (
      <div className={adminStyles.panel}>
        <div className={styles.emptySlotBox}>
          Memuat pengaturan cabang, logo, dan QRIS terbaru dari server...
        </div>
      </div>
    );
  }

  return (
    <BannersAndSettingsForm
      branch={branch}
      banners={banners}
      onRefresh={onRefresh}
    />
  );
}

function BannersAndSettingsForm({
  branch,
  banners,
  onRefresh,
}: {
  branch: BranchDTO;
  banners: PromoBannerDTO[];
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address);
  const [phone, setPhone] = useState(branch.phone);
  const [instagramHandle, setInstagramHandle] = useState(
    branch.instagramHandle || "@fast_gaming.mlg"
  );
  const [tiktokHandle, setTiktokHandle] = useState(
    branch.tiktokHandle || "@fast_gaming.mlg"
  );
  const [openHour, setOpenHour] = useState(String(branch.openHour));
  const [closeHour, setCloseHour] = useState(String(branch.closeHour));
  const [minBookingHours, setMinBookingHours] = useState(
    String(branch.minBookingHours)
  );
  const [bookingRules, setBookingRules] = useState(branch.bookingRules);
  const [logoUrl, setLogoUrl] = useState(
    branch.logoUrl || "/images/fast-gaming-logo.jpg"
  );
  const [ogImageUrl, setOgImageUrl] = useState(
    branch.ogImageUrl || "/images/og-fast-gaming.jpg"
  );
  const [qrisImageUrl, setQrisImageUrl] = useState(
    branch.qrisImageUrl || "/images/qris-fast-gaming.svg"
  );
  const [qrisMerchantName, setQrisMerchantName] = useState(
    branch.qrisMerchantName || "FAST GAMING MALANG"
  );

  const [bTitle, setBTitle] = useState("");
  const [bSub, setBSub] = useState("");
  const [bBadge, setBBadge] = useState("PROMO");
  const [bImg, setBImg] = useState("/images/banner-vip-room.jpg");

  const [saving, setSaving] = useState(false);
  const [uploadingPurpose, setUploadingPurpose] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const uploadAndPersistBrandAsset = async (
    file: File | undefined,
    purpose: "QRIS_STATIC" | "LOGO" | "OG_IMAGE"
  ) => {
    if (!file) return;
    setUploadingPurpose(purpose);
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", purpose);
      const uploadRes = await fetch("/api/assets", {
        method: "POST",
        body: form,
      });
      const uploadData = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok || !uploadData.url) {
        setErrorMsg(
          uploadData.error ||
            "Gagal mengunggah gambar ke Cloudinary. Periksa format & ukuran file (maks 5MB)."
        );
        return;
      }

      const uploadedUrl = String(uploadData.url);
      const fieldPayload =
        purpose === "QRIS_STATIC"
          ? { qrisImageUrl: uploadedUrl }
          : purpose === "LOGO"
          ? { logoUrl: uploadedUrl }
          : { ogImageUrl: uploadedUrl };

      const saveRes = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: branch.id,
          ...fieldPayload,
        }),
      });
      const saveData = await saveRes.json().catch(() => ({}));
      if (!saveRes.ok) {
        setErrorMsg(
          saveData.error ||
            "Gambar berhasil diunggah, tetapi gagal menyimpannya ke database cabang."
        );
        return;
      }

      if (purpose === "QRIS_STATIC") {
        setQrisImageUrl(uploadedUrl);
        setFeedbackMsg(
          "Gambar QRIS berhasil diunggah ke Cloudinary dan langsung diterapkan ke halaman pelanggan!"
        );
      } else if (purpose === "LOGO") {
        setLogoUrl(uploadedUrl);
        setFeedbackMsg(
          "Logo brand berhasil diunggah ke Cloudinary dan langsung diterapkan di seluruh aplikasi!"
        );
      } else {
        setOgImageUrl(uploadedUrl);
        setFeedbackMsg(
          "Gambar SMO / Share Preview (OpenGraph) berhasil diunggah ke Cloudinary dan langsung aktif!"
        );
      }
      await onRefresh();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat mengunggah gambar.");
    } finally {
      setUploadingPurpose(null);
    }
  };

  const uploadBannerAsset = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPurpose("BANNER");
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("purpose", "BANNER");
      const res = await fetch("/api/assets", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setErrorMsg(data.error || "Gagal mengunggah gambar banner.");
        return;
      }
      setBImg(data.url);
      setFeedbackMsg("Foto banner siap! Klik 'Tambah Banner' untuk menerbitkan.");
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat mengunggah banner.");
    } finally {
      setUploadingPurpose(null);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedbackMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: branch.id,
          name,
          address,
          phone,
          instagramHandle,
          tiktokHandle,
          openHour: Number.parseInt(openHour, 10),
          closeHour: Number.parseInt(closeHour, 10),
          minBookingHours: Number.parseInt(minBookingHours, 10),
          bookingRules,
          logoUrl,
          ogImageUrl,
          qrisImageUrl,
          qrisMerchantName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Gagal menyimpan pengaturan cabang.");
        return;
      }
      setFeedbackMsg("Semua pengaturan cabang berhasil disimpan!");
      await onRefresh();
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  };

  const addBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bTitle.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/banners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: bTitle.trim(),
          subtitle: bSub.trim(),
          badgeText: bBadge.trim() || "PROMO",
          imageUrl: bImg,
        }),
      });
      if (res.ok) {
        setBTitle("");
        setBSub("");
        setFeedbackMsg("Banner promo baru berhasil ditambahkan.");
        await onRefresh();
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || "Gagal menambahkan banner.");
      }
    } finally {
      setSaving(false);
    }
  };

  const deleteBanner = async (id: string) => {
    await fetch(`/api/admin/banners/${id}`, { method: "DELETE" });
    await onRefresh();
  };

  const isCloudinaryQris = qrisImageUrl.startsWith("https://res.cloudinary.com/");
  const isCloudinaryLogo = logoUrl.startsWith("https://res.cloudinary.com/");
  const isCloudinaryOg = ogImageUrl.startsWith("https://res.cloudinary.com/");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <form onSubmit={saveSettings} className={adminStyles.panel}>
        <div>
          <h2 className={adminStyles.pageHeading}>
            Pengaturan Cabang, Logo, SEO/SMO &amp; QRIS Statis
          </h2>
          <p className={adminStyles.pageSub}>
            Upload Logo, gambar Share Preview (SMO), dan QRIS Statis langsung tersimpan otomatis ke Cloudinary &amp; database
          </p>
        </div>

        {errorMsg && (
          <div className={styles.warningBanner} role="alert">
            {errorMsg}
          </div>
        )}

        {feedbackMsg && (
          <div
            className={styles.badgeGreen}
            style={{ alignSelf: "flex-start", padding: "8px 12px", fontSize: 12.5 }}
          >
            <CheckCircle2 size={15} /> {feedbackMsg}
          </div>
        )}

        <div className={adminStyles.twoCol}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Nama Cabang</label>
            <input
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Nomor WhatsApp Kasir</label>
            <input
              className={styles.input}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Instagram Bisnis</label>
            <input
              className={styles.input}
              value={instagramHandle}
              onChange={(e) => setInstagramHandle(e.target.value)}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>TikTok Bisnis</label>
            <input
              className={styles.input}
              value={tiktokHandle}
              onChange={(e) => setTiktokHandle(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>Alamat Lengkap</label>
          <input
            className={styles.input}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className={adminStyles.twoCol}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Jam Buka (0–22)</label>
            <input
              type="number"
              className={styles.input}
              value={openHour}
              onChange={(e) => setOpenHour(e.target.value)}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Jam Tutup (1–24)</label>
            <input
              type="number"
              className={styles.input}
              value={closeHour}
              onChange={(e) => setCloseHour(e.target.value)}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Minimal Durasi Booking (Jam)</label>
            <input
              type="number"
              className={styles.input}
              value={minBookingHours}
              onChange={(e) => setMinBookingHours(e.target.value)}
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel}>Nama Merchant QRIS</label>
            <input
              className={styles.input}
              value={qrisMerchantName}
              onChange={(e) => setQrisMerchantName(e.target.value)}
            />
          </div>
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel}>Aturan Booking (Tampil di Step 2)</label>
          <textarea
            className={styles.textarea}
            rows={6}
            value={bookingRules}
            onChange={(e) => setBookingRules(e.target.value)}
          />
        </div>

        {/* Brand Identity & SMO Media Cards */}
        <div className={adminStyles.twoCol}>
          <div className={styles.qrisBox}>
            <span className={styles.fieldLabel}>Logo Brand Resmi</span>
            <img
              src={logoUrl}
              alt="Logo Fast Gaming"
              style={{
                width: 112,
                height: 112,
                objectFit: "cover",
                borderRadius: 20,
                border: "2px solid rgba(56, 189, 248, 0.4)",
                boxShadow: "0 10px 26px rgba(14, 165, 233, 0.22)",
              }}
            />
            <span
              className={isCloudinaryLogo ? styles.badgeGreen : styles.badgeAmber}
              style={{ fontSize: 11 }}
            >
              {isCloudinaryLogo ? "Aktif di Cloudinary" : "Logo Bawaan Lokal"}
            </span>
            <p
              style={{
                margin: 0,
                fontSize: 12,
                color: "var(--text-secondary)",
                textAlign: "center",
              }}
            >
              Tampil di header pelanggan, dashboard admin, login, &amp; metadata JSON-LD Google.
            </p>
            <label
              className={styles.btnSecondary}
              style={{ maxWidth: 260, cursor: "pointer" }}
            >
              {uploadingPurpose === "LOGO" ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Upload size={15} />
              )}
              {uploadingPurpose === "LOGO" ? "Mengunggah Logo..." : "Upload / Ganti Logo"}
              <input
                id="input-upload-logo"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={uploadingPurpose !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void uploadAndPersistBrandAsset(file, "LOGO");
                }}
              />
            </label>
          </div>

          <div className={styles.qrisBox}>
            <span className={styles.fieldLabel}>
              Gambar SMO / Share Link (1200×630)
            </span>
            <img
              src={ogImageUrl}
              alt="Preview Share Media Sosial (SMO)"
              style={{
                width: "100%",
                maxWidth: 280,
                aspectRatio: "1200 / 630",
                objectFit: "cover",
                borderRadius: 12,
                border: "1px solid var(--border-medium)",
              }}
            />
            <span
              className={isCloudinaryOg ? styles.badgeGreen : styles.badgeAmber}
              style={{ fontSize: 11 }}
            >
              {isCloudinaryOg ? "Aktif di Cloudinary" : "SMO Card Lokal"}
            </span>
            <p
              style={{
                margin: 0,
                fontSize: 12,
                color: "var(--text-secondary)",
                textAlign: "center",
              }}
            >
              Tampil saat link dibagikan di WhatsApp, Instagram, X/Twitter, &amp; Facebook.
            </p>
            <label
              className={styles.btnSecondary}
              style={{ maxWidth: 260, cursor: "pointer" }}
            >
              {uploadingPurpose === "OG_IMAGE" ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Upload size={15} />
              )}
              {uploadingPurpose === "OG_IMAGE"
                ? "Mengunggah SMO..."
                : "Upload Gambar SMO"}
              <input
                id="input-upload-og"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={uploadingPurpose !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void uploadAndPersistBrandAsset(file, "OG_IMAGE");
                }}
              />
            </label>
          </div>
        </div>

        {/* Active Static QRIS Card */}
        <div className={styles.qrisBox}>
          <span className={styles.fieldLabel}>Gambar QRIS Statis Aktif</span>
          <img
            src={qrisImageUrl}
            alt={`QRIS Statis ${qrisMerchantName}`}
            className={styles.qrisImage}
          />
          <span
            className={isCloudinaryQris ? styles.badgeGreen : styles.badgeAmber}
            style={{ fontSize: 11.5 }}
          >
            {isCloudinaryQris
              ? "QRIS Asli Tersimpan di Cloudinary"
              : "Masih Menggunakan Placeholder Default"}
          </span>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: 8,
            }}
          >
            <label
              className={styles.btnSecondary}
              style={{ maxWidth: 260, cursor: "pointer" }}
            >
              {uploadingPurpose === "QRIS_STATIC" ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Upload size={15} />
              )}
              {uploadingPurpose === "QRIS_STATIC"
                ? "Mengunggah QRIS..."
                : "Ganti Gambar QRIS Asli"}
              <input
                id="input-upload-qris"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={uploadingPurpose !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void uploadAndPersistBrandAsset(file, "QRIS_STATIC");
                }}
              />
            </label>
            <a
              href={qrisImageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnSecondary}
              style={{ width: "auto", padding: "0 16px" }}
            >
              Lihat Full Size
            </a>
          </div>
        </div>

        <button
          type="submit"
          className={styles.btnPrimary}
          style={{ maxWidth: 260 }}
          disabled={saving || uploadingPurpose !== null}
        >
          {saving ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Save size={15} />
          )}
          Simpan Pengaturan
        </button>
      </form>

      {/* Carousel Banners CRUD */}
      <div className={adminStyles.panel}>
        <strong style={{ fontSize: 16 }}>
          Banner Promo Carousel (Halaman Utama)
        </strong>
        <form
          onSubmit={addBanner}
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div className={adminStyles.twoCol}>
            <input
              className={styles.input}
              placeholder="Judul Banner"
              value={bTitle}
              onChange={(e) => setBTitle(e.target.value)}
            />
            <input
              className={styles.input}
              placeholder="Badge (mis. SPECIAL OFFER)"
              value={bBadge}
              onChange={(e) => setBBadge(e.target.value)}
            />
          </div>
          <input
            className={styles.input}
            placeholder="Subjudul promo singkat"
            value={bSub}
            onChange={(e) => setBSub(e.target.value)}
          />
          <div className={adminStyles.actionRow}>
            <label className={adminStyles.btnSm} style={{ cursor: "pointer" }}>
              {uploadingPurpose === "BANNER" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Upload size={14} />
              )}
              Upload Gambar Banner
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={uploadingPurpose !== null}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  void uploadBannerAsset(file);
                }}
              />
            </label>
            <button
              type="submit"
              className={`${adminStyles.btnSm} ${adminStyles.btnSmPrimary}`}
              disabled={saving || uploadingPurpose !== null}
            >
              <Plus size={14} /> Tambah Banner
            </button>
          </div>
        </form>

        <div className={adminStyles.cardGrid}>
          {banners.map((b) => (
            <div key={b.id} className={adminStyles.itemCard}>
              <img
                src={b.imageUrl}
                alt={b.title}
                style={{
                  width: "100%",
                  height: 110,
                  objectFit: "cover",
                  borderRadius: 10,
                }}
              />
              <div>
                <span className={styles.badgeBlue}>{b.badgeText}</span>
                <div style={{ fontWeight: 700, marginTop: 4 }}>{b.title}</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  {b.subtitle}
                </div>
              </div>
              <button
                type="button"
                className={`${adminStyles.btnSm} ${adminStyles.btnSmDanger}`}
                style={{ alignSelf: "flex-start" }}
                onClick={() => deleteBanner(b.id)}
              >
                <Trash2 size={13} /> Hapus Banner
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
