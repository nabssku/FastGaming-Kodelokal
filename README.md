# Fast Gaming Malang — Booking & F&B Platform

Platform web booking konsol (**PS 3, PS 4, VIP A–D dengan PS 4/PS 5, Nintendo Switch & Netflix 4K TV**) serta pemesanan makanan & minuman (**Pesan Makan**) untuk **Fast Gaming Malang** (`@fast_gaming.mlg` — Jl. Candi Kalasan IV No. 20, Blimbing, Malang).

## Fitur Utama
- **Alur Booking 4 Langkah (Gaya Treebox, Tema Dark Gaming Mobile-First Zero-Overlap)**:
  1. Pilih Cabang & Tanggal (kalender Indonesia responsif).
  2. Aturan Booking dinamis (dikelola Admin).
  3. Pilih Jam, Kategori Ruangan & Mode/Varian dengan status real-time (`Tersedia (X)` / `Full Book`) dan **Slot Hold Lock 5 menit** anti double-booking.
  4. Data Diri, **Special Offer** (syarat dinamis seperti follow IG/TikTok & post story + upload bukti gambar/video/PDF), **Kode Promo** terjadwal, serta pembayaran **QRIS Statis (upload bukti)** atau **Bayar di Tempat (Kasir)**.
- **Tab Pesan Makan (F&B)** dengan pengantaran ke ruangan/unit aktif & dukungan promo.
- **Autentikasi Terpisah (Auth.js v5 + Next.js 16 `proxy.ts`)**:
  - Pelanggan: **Login Google OAuth** + edit profil Nama/WhatsApp & Hapus Akun Permanen.
  - Pengelola: **1 akun Admin seeded** (email & password) pada `/admin/login`.
- **Panel Admin (`/admin`)**: Ringkasan KPI, Manajemen Booking (verifikasi bukti QRIS & bukti Special Offer, Walk-In Kasir), Antrian F&B, Manajemen **Promo & Special Offer** terjadwal, Manajemen Unit & Harga, Menu F&B, Banner Carousel, dan Pengaturan Cabang/QRIS.
- **Penyimpanan Media & File**: Terintegrasi penuh dengan **Cloudinary** (gambar, video, dan PDF/dokumen).

## Setup Lokal & Deploy Vercel

### 1. Environment Variables
Salin `.env.example` menjadi `.env.local` (untuk lokal) atau masukkan seluruh variabel berikut di **Vercel → Project Settings → Environment Variables**:

```env
DATABASE_URL="postgresql://..."
AUTH_SECRET="random-64-char-hex-string"
AUTH_TRUST_HOST="true"
AUTH_GOOGLE_ID="your-google-client-id.apps.googleusercontent.com"
AUTH_GOOGLE_SECRET="your-google-client-secret"
ADMIN_SEED_EMAIL="admin@fastgaming.id"
ADMIN_SEED_PASSWORD="FastGamingAdmin2026!"
CLOUDINARY_URL="cloudinary://api_key:api_secret@cloud_name"
```

### 2. Google Cloud Console (Authorized Redirect URIs)
Tambahkan URL callback berikut pada OAuth 2.0 Client ID Anda:
- Lokal: `http://localhost:3000/api/auth/callback/google`
- Produksi Vercel: `https://<domain-vercel-anda>.vercel.app/api/auth/callback/google`

### 3. Perintah Database & Menjalankan Aplikasi
```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```
