"use client";

import { useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";
import Link from "next/link";
import {
  ClipboardList,
  Mail,
  Phone,
  Calendar,
  Pencil,
  Check,
  LogOut,
  Trash2,
  ShieldCheck,
  X,
} from "lucide-react";
import styles from "./customer.module.css";

interface TopBarProps {
  logoUrl?: string;
  activeOrdersCount: number;
  onOpenOrders: () => void;
}

function getInitials(name?: string | null): string {
  if (!name) return "FG";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function TopBar({ logoUrl, activeOrdersCount, onOpenOrders }: TopBarProps) {
  const { data: session, update } = useSession();
  const user = session?.user;
  const resolvedLogoUrl = logoUrl || "/images/fast-gaming-logo.jpg";

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [editingField, setEditingField] = useState<"name" | "phone" | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const startEditName = () => {
    setNameInput(user?.name || "");
    setEditingField("name");
    setFeedback(null);
  };

  const startEditPhone = () => {
    setPhoneInput(user?.phone || "");
    setEditingField("phone");
    setFeedback(null);
  };

  const saveField = async () => {
    if (!editingField) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload =
        editingField === "name" ? { name: nameInput } : { phone: phoneInput };
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Gagal menyimpan perubahan.");
      } else {
        await update({
          name: data.user.name,
          phone: data.user.phone,
        });
        setEditingField(null);
      }
    } catch {
      setFeedback("Terjadi kesalahan jaringan.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/profile", { method: "DELETE" });
      if (res.ok) {
        await signOut({ callbackUrl: "/" });
      } else {
        const data = await res.json();
        setFeedback(data.error || "Gagal menghapus akun.");
      }
    } finally {
      setSaving(false);
    }
  };

  const joinedLabel = user?.createdAt
    ? new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(user.createdAt))
    : null;

  return (
    <nav className={styles.topBar} aria-label="Navigasi utama">
      <Link href="/" className={styles.brandChip} aria-label="Fast Gaming Malang">
        <span className={styles.brandMark} style={{ padding: 0, overflow: "hidden" }}>
          <img
            src={resolvedLogoUrl}
            alt="Logo Fast Gaming Malang"
            width={30}
            height={30}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        </span>
        <span className={styles.brandName}>FAST GAMING</span>
      </Link>

      <div className={styles.topActions}>
        <button
          type="button"
          id="btn-open-orders"
          className={styles.iconBtn}
          onClick={onOpenOrders}
          aria-label="Pesanan Saya"
          title="Pesanan Saya"
        >
          <ClipboardList size={18} />
          {activeOrdersCount > 0 && (
            <span className={styles.iconBadge}>{activeOrdersCount}</span>
          )}
        </button>

        {user ? (
          <button
            type="button"
            id="btn-user-profile"
            className={styles.avatarBtn}
            onClick={() => {
              setPopoverOpen((v) => !v);
              setEditingField(null);
              setConfirmDelete(false);
            }}
            aria-label="Menu Profil"
            title={user.name || "Profil"}
          >
            {user.image ? (
              <img
                src={user.image}
                alt={user.name || "Avatar"}
                className={styles.avatarImg}
              />
            ) : (
              getInitials(user.name)
            )}
          </button>
        ) : (
          <button
            type="button"
            id="btn-google-login-top"
            className={styles.googleMiniBtn}
            onClick={() => signIn("google")}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.28A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.28a12 12 0 0 0 0 10.76l4-3.1Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
              />
            </svg>
            <span>Masuk</span>
          </button>
        )}
      </div>

      {popoverOpen && user && (
        <>
          <div
            className={styles.popoverBackdrop}
            onClick={() => setPopoverOpen(false)}
          />
          <div
            className={`${styles.profilePopover} animate-fade-in`}
            role="dialog"
            aria-label="Profil Pengguna"
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div className={styles.avatarBtn} style={{ pointerEvents: "none", flexShrink: 0 }}>
                {user.image ? (
                  <img src={user.image} alt="" className={styles.avatarImg} />
                ) : (
                  getInitials(user.name)
                )}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                {editingField === "name" ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className={styles.input}
                      style={{ minHeight: 36, padding: "6px 10px", fontSize: 14 }}
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.iconBtn}
                      style={{ width: 36, height: 36, background: "#2563eb" }}
                      disabled={saving}
                      onClick={saveField}
                      aria-label="Simpan nama"
                    >
                      <Check size={16} />
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <strong
                      style={{
                        fontSize: 14.5,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {user.name}
                    </strong>
                    <button
                      type="button"
                      onClick={startEditName}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#94a3b8",
                        padding: 4,
                      }}
                      aria-label="Edit nama"
                    >
                      <Pencil size={13} />
                    </button>
                  </div>
                )}
                <div
                  style={{
                    fontSize: 12,
                    color: "#94a3b8",
                    overflowWrap: "anywhere",
                  }}
                >
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#94a3b8",
                  padding: 4,
                }}
                aria-label="Tutup profil"
              >
                <X size={16} />
              </button>
            </div>

            <div
              style={{
                borderTop: "1px solid var(--border-subtle)",
                paddingTop: 12,
                display: "flex",
                flexDirection: "column",
                gap: 9,
                fontSize: 13,
                color: "#cbd5e1",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Mail size={14} color="#64748b" />
                <span style={{ overflowWrap: "anywhere" }}>{user.email}</span>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                {editingField === "phone" ? (
                  <div style={{ display: "flex", gap: 6, width: "100%" }}>
                    <input
                      className={styles.input}
                      style={{ minHeight: 36, padding: "6px 10px", fontSize: 14 }}
                      placeholder="08xxxxxxxxxx"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                    />
                    <button
                      type="button"
                      className={styles.iconBtn}
                      style={{ width: 36, height: 36, background: "#2563eb" }}
                      disabled={saving}
                      onClick={saveField}
                      aria-label="Simpan WhatsApp"
                    >
                      <Check size={16} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <Phone size={14} color="#64748b" />
                      <span>{user.phone || "Belum diatur"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={startEditPhone}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#94a3b8",
                        padding: 4,
                      }}
                      aria-label="Edit nomor WhatsApp"
                    >
                      <Pencil size={13} />
                    </button>
                  </>
                )}
              </div>

              {joinedLabel && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#94a3b8" }}>
                  <Calendar size={14} color="#64748b" />
                  <span>Bergabung {joinedLabel}</span>
                </div>
              )}
            </div>

            {feedback && (
              <div className={styles.warningBanner} style={{ fontSize: 12 }}>
                {feedback}
              </div>
            )}

            {user.role === "ADMIN" && (
              <Link
                href="/admin"
                className={styles.btnPrimary}
                style={{ minHeight: 40, fontSize: 13.5 }}
                onClick={() => setPopoverOpen(false)}
              >
                <ShieldCheck size={16} />
                Buka Dashboard Admin
              </Link>
            )}

            <button
              type="button"
              className={styles.btnSecondary}
              style={{ minHeight: 40, fontSize: 13.5 }}
              onClick={() => signOut({ callbackUrl: "/" })}
            >
              <LogOut size={15} />
              Logout
            </button>

            {user.role !== "ADMIN" && (
              <>
                {!confirmDelete ? (
                  <button
                    type="button"
                    className={styles.btnDangerOutline}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={14} />
                    Hapus Akun Permanen
                  </button>
                ) : (
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      background: "var(--danger-bg)",
                      border: "1px solid var(--danger-border)",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontSize: 12, color: "#fecdd3" }}>
                      Yakin hapus akun secara permanen? Tindakan ini tidak bisa dibatalkan.
                    </span>
                    <div className={styles.btnRow}>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        style={{ minHeight: 36, fontSize: 12.5 }}
                        onClick={() => setConfirmDelete(false)}
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        className={styles.btnDangerOutline}
                        style={{ minHeight: 36, fontSize: 12.5 }}
                        disabled={saving}
                        onClick={handleDeleteAccount}
                      >
                        Ya, Hapus
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </nav>
  );
}
