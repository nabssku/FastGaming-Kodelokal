"use client";

import { useEffect, useState } from "react";
import {
  Sparkles,
  Tag,
  CheckCircle2,
  Upload,
  X,
  AlertCircle,
  Loader2,
  CalendarClock,
  FileText,
} from "lucide-react";
import { formatIDR } from "@/lib/format";
import { detectMediaKind } from "@/lib/media-utils";
import type { PromotionDTO, SelectedPromoState } from "@/types/app";
import styles from "./customer.module.css";

interface PromoSelectorProps {
  context: "BOOKING" | "FOOD";
  subtotalAmount: number;
  durationHours?: number;
  categoryId?: string;
  isAuthenticated: boolean;
  onRequireLogin: () => void;
  selectedPromo: SelectedPromoState | null;
  onChangePromo: (value: SelectedPromoState | null) => void;
}

export function PromoSelector({
  context,
  subtotalAmount,
  durationHours = 0,
  categoryId,
  isAuthenticated,
  onRequireLogin,
  selectedPromo,
  onChangePromo,
}: PromoSelectorProps) {
  const [offers, setOffers] = useState<PromotionDTO[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(true);

  const [codeInput, setCodeInput] = useState("");
  const [validatingCode, setValidatingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadOffers = async () => {
      setLoadingOffers(true);
      try {
        const params = new URLSearchParams({
          context,
          subtotal: String(subtotalAmount),
          durationHours: String(durationHours),
        });
        if (categoryId) params.set("categoryId", categoryId);
        const res = await fetch(`/api/promos/active?${params.toString()}`);
        const data = await res.json();
        if (active && res.ok) {
          setOffers(data.offers || []);
        }
      } catch {
        // silent fallback
      } finally {
        if (active) setLoadingOffers(false);
      }
    };
    loadOffers();
    return () => {
      active = false;
    };
  }, [context, subtotalAmount, durationHours, categoryId]);

  const handleSelectOffer = (offer: PromotionDTO) => {
    if (!offer.evaluation?.eligible) return;
    setCodeError(null);
    setProofError(null);

    if (selectedPromo?.promo.id === offer.id) {
      onChangePromo(null);
      return;
    }

    onChangePromo({
      promo: offer,
      discountAmount: offer.evaluation.discountAmount,
      finalAmount: offer.evaluation.finalAmount,
      proofUrls: [],
    });
  };

  const handleApplyCode = async () => {
    const trimmed = codeInput.trim().toUpperCase();
    if (!trimmed) {
      setCodeError("Masukkan kode promo terlebih dahulu.");
      return;
    }
    setValidatingCode(true);
    setCodeError(null);
    setProofError(null);
    try {
      const res = await fetch("/api/promos/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: trimmed,
          context,
          subtotalAmount,
          durationHours,
          categoryId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCodeError(data.error || "Kode promo tidak dapat digunakan.");
        return;
      }
      onChangePromo({
        promo: data.promo,
        discountAmount: data.evaluation.discountAmount,
        finalAmount: data.evaluation.finalAmount,
        proofUrls: [],
      });
      setCodeInput("");
    } catch {
      setCodeError("Gagal memeriksa kode promo.");
    } finally {
      setValidatingCode(false);
    }
  };

  const handleProofUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !selectedPromo) return;
    if (!isAuthenticated) {
      onRequireLogin();
      return;
    }

    const existingCount = selectedPromo.proofUrls.length;
    const allowedSlots = Math.max(0, 3 - existingCount);
    if (allowedSlots === 0) {
      setProofError("Maksimal 3 gambar bukti screenshot.");
      return;
    }

    setUploadingProof(true);
    setProofError(null);

    try {
      const uploaded: string[] = [];
      const slice = Array.from(files).slice(0, allowedSlots);

      for (const file of slice) {
        const form = new FormData();
        form.append("file", file);
        form.append("purpose", "PROMO_PROOF");
        const res = await fetch("/api/assets", { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) {
          setProofError(data.error || "Gagal mengunggah screenshot bukti.");
          break;
        }
        uploaded.push(data.url);
      }

      if (uploaded.length > 0) {
        onChangePromo({
          ...selectedPromo,
          proofUrls: [...selectedPromo.proofUrls, ...uploaded],
        });
      }
    } catch {
      setProofError("Terjadi kesalahan saat upload bukti.");
    } finally {
      setUploadingProof(false);
    }
  };

  const removeProof = (url: string) => {
    if (!selectedPromo) return;
    onChangePromo({
      ...selectedPromo,
      proofUrls: selectedPromo.proofUrls.filter((u) => u !== url),
    });
  };

  const formatDiscountBadge = (promo: PromotionDTO) =>
    promo.discountType === "FIXED"
      ? `Hemat ${formatIDR(promo.discountValue)}`
      : `Diskon ${promo.discountValue}%${
          promo.maxDiscountAmount
            ? ` (Maks ${formatIDR(promo.maxDiscountAmount)})`
            : ""
        }`;

  return (
    <div className={styles.promoPanel}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span className={styles.fieldLabel}>
          <Sparkles size={15} color="#fbbf24" />
          Special Offer &amp; Kode Promo
        </span>
        {selectedPromo && (
          <button
            type="button"
            onClick={() => onChangePromo(null)}
            style={{
              background: "transparent",
              border: "none",
              color: "#fb7185",
              fontSize: 12,
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              gap: 3,
              padding: "2px 4px",
            }}
          >
            <X size={13} /> Lepas Promo
          </button>
        )}
      </div>

      {/* Special Offers List */}
      {loadingOffers ? (
        <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>
          Memuat Special Offer aktif...
        </div>
      ) : offers.length > 0 ? (
        <div className={styles.choiceList}>
          {offers.map((offer) => {
            const isSelected = selectedPromo?.promo.id === offer.id;
            const eligible = Boolean(offer.evaluation?.eligible);
            const endsLabel = new Intl.DateTimeFormat("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            }).format(new Date(offer.endsAt));

            return (
              <div
                key={offer.id}
                className={`${styles.offerCard} ${
                  isSelected ? styles.offerCardSelected : ""
                }`}
              >
                <div className={styles.offerCardHeader}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 6,
                      }}
                    >
                      <strong style={{ fontSize: 14, color: "#f8fafc" }}>
                        {offer.title}
                      </strong>
                      <span className={styles.badgeAmber}>
                        {formatDiscountBadge(offer)}
                      </span>
                    </div>
                    {offer.description && (
                      <p
                        style={{
                          margin: "4px 0 0",
                          fontSize: 12.5,
                          color: "var(--text-secondary)",
                        }}
                      >
                        {offer.description}
                      </p>
                    )}
                  </div>
                </div>

                {offer.requirements.length > 0 && (
                  <ul className={styles.offerReqList}>
                    {offer.requirements.map((req, idx) => (
                      <li key={idx}>{req}</li>
                    ))}
                  </ul>
                )}

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    paddingTop: 4,
                  }}
                >
                  <span
                    style={{
                      fontSize: 11.5,
                      color: "var(--text-muted)",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <CalendarClock size={12} />
                    s/d {endsLabel}
                  </span>

                  {eligible ? (
                    <button
                      type="button"
                      id={`btn-select-offer-${offer.id}`}
                      onClick={() => handleSelectOffer(offer)}
                      className={
                        isSelected ? styles.btnSecondary : styles.btnPrimary
                      }
                      style={{
                        width: "auto",
                        minHeight: 36,
                        padding: "6px 14px",
                        fontSize: 12.5,
                      }}
                    >
                      {isSelected ? (
                        <>
                          <CheckCircle2 size={14} color="#34d399" /> Dipilih
                        </>
                      ) : (
                        <>Gunakan Offer (-{formatIDR(offer.evaluation!.discountAmount)})</>
                      )}
                    </button>
                  ) : (
                    <span
                      style={{
                        fontSize: 12,
                        color: "#fbbf24",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <AlertCircle size={13} />
                      {offer.evaluation?.reason}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Promo Code Input */}
      <div className={styles.fieldGroup}>
        <label className={styles.fieldLabel} htmlFor="promo-code-input">
          <Tag size={14} color="#38bdf8" />
          Punya Kode Promo?
        </label>
        <div className={styles.promoCodeRow}>
          <input
            id="promo-code-input"
            type="text"
            className={`${styles.input} mono`}
            placeholder="Contoh: FASTVIP10"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value.toUpperCase());
              setCodeError(null);
            }}
          />
          <button
            type="button"
            id="btn-apply-promo-code"
            className={styles.promoCodeApplyBtn}
            disabled={validatingCode}
            onClick={handleApplyCode}
          >
            {validatingCode ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              "Terapkan"
            )}
          </button>
        </div>
        {codeError && (
          <div style={{ fontSize: 12.5, color: "#fb7185" }}>{codeError}</div>
        )}
      </div>

      {/* Active Selected Promo Summary & Proof Uploader */}
      {selectedPromo && (
        <div className={styles.proofUploadBox}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <CheckCircle2 size={15} color="#34d399" />
              <strong style={{ fontSize: 13.5, color: "#f8fafc" }}>
                {selectedPromo.promo.title}
                {selectedPromo.promo.code ? ` (${selectedPromo.promo.code})` : ""}
              </strong>
            </div>
            <span className={`${styles.badgeGreen} mono`}>
              - {formatIDR(selectedPromo.discountAmount)}
            </span>
          </div>

          {selectedPromo.promo.requiresProofUpload && (
            <>
              <p
                style={{
                  margin: 0,
                  fontSize: 12.5,
                  color: "#cbd5e1",
                  lineHeight: 1.5,
                }}
              >
                Wajib unggah 1–3 bukti syarat (gambar/screenshot, video rekaman layar,
                atau PDF) untuk follow IG, TikTok &amp; post story agar admin dapat
                memverifikasi potongan harga Anda:
              </p>

              {selectedPromo.proofUrls.length > 0 && (
                <div className={styles.proofThumbGrid}>
                  {selectedPromo.proofUrls.map((url) => {
                    const kind = detectMediaKind(url);
                    return (
                      <div key={url} className={styles.proofThumb}>
                        {kind === "video" ? (
                          <video
                            src={url}
                            muted
                            playsInline
                            style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          />
                        ) : kind === "file" ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              width: "100%",
                              height: "100%",
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 4,
                              color: "#38bdf8",
                              fontSize: 11,
                              fontWeight: 700,
                            }}
                          >
                            <FileText size={22} />
                            <span>FILE</span>
                          </a>
                        ) : (
                          <img src={url} alt="Bukti syarat promo" />
                        )}
                        <button
                          type="button"
                          className={styles.proofThumbRemove}
                          onClick={() => removeProof(url)}
                          aria-label="Hapus bukti"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedPromo.proofUrls.length < 3 && (
                <label
                  className={styles.btnSecondary}
                  style={{
                    minHeight: 40,
                    fontSize: 13,
                    cursor: uploadingProof ? "wait" : "pointer",
                  }}
                >
                  {uploadingProof ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Mengunggah ke Cloudinary...
                    </>
                  ) : (
                    <>
                      <Upload size={15} />
                      Upload Bukti Gambar / Video / PDF ({selectedPromo.proofUrls.length}/3)
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,application/pdf"
                    multiple
                    hidden
                    disabled={uploadingProof}
                    onChange={(e) => {
                      handleProofUpload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}

              {proofError && (
                <div style={{ fontSize: 12.5, color: "#fb7185" }}>
                  {proofError}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
