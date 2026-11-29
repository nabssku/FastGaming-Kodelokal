import { config } from "dotenv";
config({ path: ".env.local" });

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import {
  db,
  users,
  branches,
  roomCategories,
  roomModes,
  units,
  promotions,
  promoBanners,
  menuItems,
} from "./index";

const DEFAULT_BOOKING_RULES = [
  "Pemesanan pada hari H tidak dapat dibatalkan maupun dijadwalkan ulang.",
  "Pembatalan atau reschedule dapat dilakukan maksimal H-1 (24 jam sebelum waktu booking).",
  "Contoh: Booking tanggal 2 pukul 16.00, maka batas pembatalan adalah tanggal 1 pukul 16.00.",
  "Apabila pembatalan melewati batas waktu yang ditentukan, biaya booking tetap dikenakan sesuai pemesanan.",
  "Mohon datang 10 menit sebelum jadwal dimulai. Keterlambatan tidak menambah durasi main.",
  "Dilarang menggunakan seragam sekolah saat bermain di Fast Gaming Malang. Jika masih memakai seragam, wajib mengenakan jaket sebagai penutup.",
  "Harap menjaga kebersihan konsol, stik, Joy-Con, serta fasilitas VIP Room & area Smoking / Non-Smoking.",
].join("\n\n");

async function seed() {
  console.log("🚀 Seeding Fast Gaming Malang database...");

  // 1. Seed single Admin account (idempotent)
  const adminEmail = (
    process.env.ADMIN_SEED_EMAIL || "admin@fastgaming.id"
  )
    .trim()
    .toLowerCase();
  const adminPassword =
    process.env.ADMIN_SEED_PASSWORD || "FastGamingAdmin2026!";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const existingAdmin = await db
    .select()
    .from(users)
    .where(eq(users.email, adminEmail))
    .limit(1);

  if (existingAdmin.length === 0) {
    await db.insert(users).values({
      email: adminEmail,
      name: "Admin Fast Gaming Malang",
      phone: "082225259678",
      role: "ADMIN",
      passwordHash,
    });
    console.log(`✅ Created seeded admin: ${adminEmail}`);
  } else {
    await db
      .update(users)
      .set({
        role: "ADMIN",
        passwordHash,
        deletedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existingAdmin[0].id));
    console.log(`ℹ️ Updated existing seeded admin: ${adminEmail}`);
  }

  // 2. Seed primary branch: Fast Gaming Blimbing, Malang
  const branchSlug = "fast-gaming-blimbing-malang";
  let [branch] = await db
    .select()
    .from(branches)
    .where(eq(branches.slug, branchSlug))
    .limit(1);

  if (!branch) {
    [branch] = await db
      .insert(branches)
      .values({
        slug: branchSlug,
        name: "Fast Gaming Blimbing, Malang",
        address: "Jl. Candi Kalasan IV No. 20, Blimbing, Malang",
        phone: "0822-2525-9678",
        mapsUrl: "https://maps.app.goo.gl/QDa79otRdL3ESopm9",
        instagramHandle: "@fast_gaming.mlg",
        tiktokHandle: "@fast_gaming.mlg",
        openHour: 10,
        closeHour: 23,
        minBookingHours: 1,
        bookingRules: DEFAULT_BOOKING_RULES,
        logoUrl: "/images/fast-gaming-logo.jpg",
        ogImageUrl: "/images/og-fast-gaming.jpg",
        qrisImageUrl: "/images/qris-fast-gaming.svg",
        qrisMerchantName: "FAST GAMING MALANG",
        isActive: true,
      })
      .returning();
    console.log(`✅ Created branch: ${branch.name}`);
  } else {
    console.log(`ℹ️ Branch already exists: ${branch.name}`);
  }

  // 3. Seed Room Categories, Official Modes (image.png), and Physical Units
  const categorySpecs = [
    {
      slug: "reguler-ps3",
      name: "Reguler PS 3",
      description: "Area reguler nyaman dengan TV HD, Free Wi-Fi, dan 2 stik siap main.",
      consoleType: "PS3",
      sortOrder: 1,
      modes: [
        {
          slug: "ps3-reguler",
          name: "PS 3",
          description: "Include 2 stik • Koleksi game populer PS 3",
          pricePerHour: 7000,
          sortOrder: 1,
        },
      ],
      units: [
        { code: "PS3-01", name: "Reguler PS 3 #1", isSmoking: false },
        { code: "PS3-02", name: "Reguler PS 3 #2", isSmoking: false },
        { code: "PS3-03", name: "Reguler PS 3 #3", isSmoking: true },
        { code: "PS3-04", name: "Reguler PS 3 #4", isSmoking: true },
      ],
    },
    {
      slug: "reguler-ps4",
      name: "Reguler PS 4",
      description: "PlayStation 4 layar tajam, Free Wi-Fi, include 2 stik DualShock 4.",
      consoleType: "PS4",
      sortOrder: 2,
      modes: [
        {
          slug: "ps4-reguler",
          name: "PS 4",
          description: "Include 2 stik • FIFA, PES, GTA V, Naruto & lainnya",
          pricePerHour: 12000,
          sortOrder: 1,
        },
      ],
      units: [
        { code: "PS4-01", name: "Reguler PS 4 #1", isSmoking: false },
        { code: "PS4-02", name: "Reguler PS 4 #2", isSmoking: false },
        { code: "PS4-03", name: "Reguler PS 4 #3", isSmoking: true },
        { code: "PS4-04", name: "Reguler PS 4 #4", isSmoking: true },
      ],
    },
    {
      slug: "vip-ps4",
      name: "VIP Room — PS 4",
      description: "Ruangan privat ber-AC dengan TV 4K, sofa empuk, PS 4 + Nintendo Switch (opsional Netflix).",
      consoleType: "VIP_PS4",
      sortOrder: 3,
      modes: [
        {
          slug: "vip-a",
          name: "VIP A — PS 4 & Nintendo",
          description: "Include 2 stik & sepasang joycon • Ruang privat TV 4K",
          pricePerHour: 35000,
          sortOrder: 1,
        },
        {
          slug: "vip-b",
          name: "VIP B — PS 4, Nintendo & Netflix",
          description: "Include 2 stik & sepasang joycon • Akses Netflix TV 4K",
          pricePerHour: 50000,
          sortOrder: 2,
        },
      ],
      units: [
        { code: "VIP4-01", name: "VIP Room PS 4 #1 (Non-Smoking)", isSmoking: false },
        { code: "VIP4-02", name: "VIP Room PS 4 #2 (Smoking)", isSmoking: true },
      ],
    },
    {
      slug: "vip-ps5",
      name: "VIP Room — PS 5",
      description: "Ruangan VIP flagship dengan TV 4K HDR, PlayStation 5, Nintendo Switch, dan opsi Netflix.",
      consoleType: "VIP_PS5",
      sortOrder: 4,
      modes: [
        {
          slug: "vip-c",
          name: "VIP C — PS 5 & Nintendo",
          description: "Include 2 stik & sepasang joycon • Next-gen PS 5 TV 4K",
          pricePerHour: 45000,
          sortOrder: 1,
        },
        {
          slug: "vip-d",
          name: "VIP D — PS 5, Nintendo & Netflix",
          description: "Include 2 stik & sepasang joycon • PS 5 + Switch + Netflix 4K",
          pricePerHour: 60000,
          sortOrder: 2,
        },
      ],
      units: [
        { code: "VIP5-01", name: "VIP Room PS 5 #1 (Non-Smoking)", isSmoking: false },
        { code: "VIP5-02", name: "VIP Room PS 5 #2 (Smoking)", isSmoking: true },
      ],
    },
  ];

  const categoryIdMap = new Map<string, string>();

  for (const spec of categorySpecs) {
    let [category] = await db
      .select()
      .from(roomCategories)
      .where(
        and(
          eq(roomCategories.branchId, branch.id),
          eq(roomCategories.slug, spec.slug)
        )
      )
      .limit(1);

    if (!category) {
      [category] = await db
        .insert(roomCategories)
        .values({
          branchId: branch.id,
          slug: spec.slug,
          name: spec.name,
          description: spec.description,
          consoleType: spec.consoleType,
          sortOrder: spec.sortOrder,
          isActive: true,
        })
        .returning();
    }

    categoryIdMap.set(spec.slug, category.id);

    for (const modeSpec of spec.modes) {
      const existingMode = await db
        .select()
        .from(roomModes)
        .where(
          and(
            eq(roomModes.categoryId, category.id),
            eq(roomModes.slug, modeSpec.slug)
          )
        )
        .limit(1);

      if (existingMode.length === 0) {
        await db.insert(roomModes).values({
          categoryId: category.id,
          slug: modeSpec.slug,
          name: modeSpec.name,
          description: modeSpec.description,
          pricePerHour: modeSpec.pricePerHour,
          sortOrder: modeSpec.sortOrder,
          isActive: true,
        });
      }
    }

    for (const unitSpec of spec.units) {
      const existingUnit = await db
        .select()
        .from(units)
        .where(
          and(eq(units.branchId, branch.id), eq(units.code, unitSpec.code))
        )
        .limit(1);

      if (existingUnit.length === 0) {
        await db.insert(units).values({
          branchId: branch.id,
          categoryId: category.id,
          code: unitSpec.code,
          name: unitSpec.name,
          isSmoking: unitSpec.isSmoking,
          status: "ACTIVE",
        });
      }
    }
  }
  console.log("✅ Seeded 4 categories, 6 official price modes (PS3, PS4, VIP A-D), and 12 units");

  // 4. Seed Promo Banners (idempotent by title)
  const bannerSpecs = [
    {
      title: "VIP Room 4K TV + Netflix",
      subtitle: "VIP A–D tersedia PS 4 / PS 5, Nintendo Switch & Netflix — mulai Rp 35.000/jam!",
      badgeText: "VIP A–D • 4K TV",
      imageUrl: "/images/banner-vip-room.jpg",
      sortOrder: 1,
    },
    {
      title: "Special Offer Follow & Story",
      subtitle: "Follow IG & TikTok @fast_gaming.mlg + post story, langsung hemat Rp 5.000!",
      badgeText: "SPECIAL OFFER",
      imageUrl: "/images/banner-special-offer.jpg",
      sortOrder: 2,
    },
    {
      title: "Reguler PS 3 & PS 4 Hemat",
      subtitle: "PS 3 cuma Rp 7.000/jam & PS 4 Rp 12.000/jam — include 2 stik & Free Wi-Fi!",
      badgeText: "MULAI 7K / JAM",
      imageUrl: "/images/banner-reguler-ps.jpg",
      sortOrder: 3,
    },
  ];

  const existingBanners = await db.select().from(promoBanners);
  if (existingBanners.length === 0) {
    await db.insert(promoBanners).values(bannerSpecs);
    console.log("✅ Seeded 3 promo banners");
  }

  // 5. Seed Initial Promotions (1 Special Offer Sosmed + 1 Promo Code FASTVIP10)
  const now = new Date();
  const startsAt = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const endsAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

  const existingPromos = await db.select().from(promotions);
  if (existingPromos.length === 0) {
    const vipCategoryIds = [
      categoryIdMap.get("vip-ps4"),
      categoryIdMap.get("vip-ps5"),
    ].filter((id): id is string => Boolean(id));

    await db.insert(promotions).values([
      {
        type: "SPECIAL_OFFER",
        code: null,
        title: "Special Offer Sosmed Fast Gaming",
        description:
          "Dapatkan potongan langsung Rp 5.000 untuk booking konsol atau VIP Room dengan mengikuti akun sosmed & post story kami!",
        discountType: "FIXED",
        discountValue: 5000,
        maxDiscountAmount: null,
        applicableTo: "BOOKING",
        minPurchaseAmount: 12000,
        minDurationHours: 1,
        applicableCategoryIds: [],
        requirements: [
          "Follow Instagram @fast_gaming.mlg",
          "Follow TikTok @fast_gaming.mlg",
          "Post Instagram Story & tag @fast_gaming.mlg",
        ],
        requiresProofUpload: true,
        startsAt,
        endsAt,
        usageLimit: 200,
        perUserLimit: 3,
        isActive: true,
      },
      {
        type: "PROMO_CODE",
        code: "FASTVIP10",
        title: "Diskon 10% VIP Room (Min. 2 Jam)",
        description:
          "Gunakan kode FASTVIP10 untuk hemat 10% (maks. Rp 15.000) khusus booking VIP Room A–D minimal 2 jam.",
        discountType: "PERCENTAGE",
        discountValue: 10,
        maxDiscountAmount: 15000,
        applicableTo: "BOOKING",
        minPurchaseAmount: 50000,
        minDurationHours: 2,
        applicableCategoryIds: vipCategoryIds,
        requirements: [
          "Berlaku khusus VIP Room PS 4 (VIP A/B) & VIP Room PS 5 (VIP C/D)",
          "Minimal durasi booking 2 jam",
        ],
        requiresProofUpload: false,
        startsAt,
        endsAt,
        usageLimit: 100,
        perUserLimit: 5,
        isActive: true,
      },
    ]);
    console.log("✅ Seeded 2 promotions (Special Offer Sosmed & Promo Code FASTVIP10)");
  }

  // 6. Seed F&B Menu Items (Tab Pesan Makan)
  const existingMenus = await db
    .select()
    .from(menuItems)
    .where(eq(menuItems.branchId, branch.id));

  if (existingMenus.length === 0) {
    await db.insert(menuItems).values([
      {
        branchId: branch.id,
        name: "Indomie Goreng Telur Spesial",
        category: "MAKANAN",
        description: "Indomie goreng hangat dengan telur mata sapi, daun bawang, bawang goreng & kerupuk.",
        price: 12000,
        imageUrl: "/images/food-indomie.jpg",
        sortOrder: 1,
      },
      {
        branchId: branch.id,
        name: "Rice Bowl Chicken Katsu Teriyaki",
        category: "MAKANAN",
        description: "Nasi pulen, ayam katsu renyah saus teriyaki wijen, dan salad kol segar.",
        price: 22000,
        imageUrl: "/images/food-ricebowl.jpg",
        sortOrder: 2,
      },
      {
        branchId: branch.id,
        name: "Indomie Kuah Soto Telur",
        category: "MAKANAN",
        description: "Indomie kuah hangat cocok buat begadang mabar, lengkap dengan telur rebus/ceplok.",
        price: 12000,
        imageUrl: "/images/food-indomie.jpg",
        sortOrder: 3,
      },
      {
        branchId: branch.id,
        name: "Mix Platter (Kentang & Nugget)",
        category: "SNACK",
        description: "Kentang goreng shoestring krispi + chicken nugget disajikan dengan saus sambal & mayo.",
        price: 18000,
        imageUrl: "/images/food-snacks-drinks.jpg",
        sortOrder: 4,
      },
      {
        branchId: branch.id,
        name: "Es Kopi Susu Gula Aren",
        category: "MINUMAN",
        description: "Espresso blend creamy dengan susu segar dan gula aren asli dingin menyegarkan.",
        price: 14000,
        imageUrl: "/images/drink-kopisusu.jpg",
        sortOrder: 5,
      },
      {
        branchId: branch.id,
        name: "Es Teh Manis Jumbo",
        category: "MINUMAN",
        description: "Teh melati seduh segar dengan es batu melimpah, pelepas dahaga saat mabar.",
        price: 6000,
        imageUrl: "/images/drink-esteh.jpg",
        sortOrder: 6,
      },
      {
        branchId: branch.id,
        name: "Paket Mabar Berdua",
        category: "PAKET",
        description: "2 Indomie Goreng Telur + 2 Es Teh Manis Jumbo — lebih hemat buat main bareng!",
        price: 32000,
        imageUrl: "/images/food-indomie.jpg",
        sortOrder: 7,
      },
      {
        branchId: branch.id,
        name: "Paket VIP Squad (4 Orang)",
        category: "PAKET",
        description: "2 Rice Bowl Katsu + 1 Mix Platter + 2 Es Kopi Susu + 2 Es Teh Manis.",
        price: 85000,
        imageUrl: "/images/food-snacks-drinks.jpg",
        sortOrder: 8,
      },
    ]);
    console.log("✅ Seeded 8 F&B menu items");
  }

  console.log("✨ Seeding finished successfully!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
