"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, Mail, Loader2, ArrowLeft } from "lucide-react";
import adminStyles from "@/components/admin/admin.module.css";
import styles from "@/components/customer/customer.module.css";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState("/images/fast-gaming-logo.jpg");

  useEffect(() => {
    let active = true;
    const loadLogo = async () => {
      try {
        const res = await fetch("/api/public/bootstrap", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const liveLogo = data?.branches?.[0]?.logoUrl;
        if (liveLogo && active) setLogoUrl(liveLogo);
      } catch {
        // fallback to local logo
      }
    };
    void loadLogo();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await signIn("admin-login", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (!res || res.error) {
        setErrorMsg("Email atau password pengelola salah.");
        return;
      }

      router.push("/admin");
      router.refresh();
    } catch {
      setErrorMsg("Gagal terhubung ke server autentikasi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={adminStyles.loginShell}>
      <div className={`${adminStyles.loginCard} animate-fade-in`}>
        <div style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <img
            src={logoUrl}
            alt="Logo Fast Gaming Malang"
            width={68}
            height={68}
            style={{
              width: 68,
              height: 68,
              borderRadius: 18,
              objectFit: "cover",
              border: "2px solid rgba(56, 189, 248, 0.45)",
              boxShadow: "0 10px 28px rgba(14, 165, 233, 0.35)",
            }}
          />
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
            Portal Pengelola Fast Gaming
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
            Masuk menggunakan akun pengelola resmi Fast Gaming Malang
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="admin-email">
              <Mail size={14} color="#38bdf8" />
              Email Pengelola
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              disabled={loading}
              className={styles.input}
              placeholder="admin@fastgaming.id"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="admin-password">
              <Lock size={14} color="#38bdf8" />
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              disabled={loading}
              className={styles.input}
              placeholder="Masukkan password admin"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {errorMsg && <div className={styles.warningBanner}>{errorMsg}</div>}

          <button
            type="submit"
            id="btn-admin-login"
            className={styles.btnPrimary}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Memverifikasi...
              </>
            ) : (
              "Masuk Dashboard"
            )}
          </button>
        </form>

        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            fontSize: 13,
            color: "var(--text-secondary)",
          }}
        >
          <ArrowLeft size={14} /> Kembali ke Halaman Booking
        </Link>
      </div>
    </main>
  );
}
