import assert from "node:assert/strict";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

async function jsonReq(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, headers: res.headers, data };
}

async function run() {
  console.log(`🧪 Running Fast Gaming Malang API & Promo Engine verification against ${BASE}...`);

  // 1. Bootstrap check & official pricelist verification (image.png)
  const boot = await jsonReq("/api/public/bootstrap");
  assert.equal(boot.status, 200, "Bootstrap should return 200");
  assert.ok(boot.data.branches.length >= 1, "Should have seeded branch");
  assert.ok(boot.data.banners.length >= 3, "Should have 3 seeded banners");
  assert.ok(boot.data.menuItems.length >= 8, "Should have 8 seeded menu items");

  const branch = boot.data.branches[0];
  const allModes = boot.data.categories.flatMap((c) => c.modes);
  const modeBySlug = new Map(allModes.map((m) => [m.slug, m]));

  assert.equal(modeBySlug.get("ps3-reguler")?.pricePerHour, 7000, "PS 3 must be Rp 7.000/jam");
  assert.equal(modeBySlug.get("ps4-reguler")?.pricePerHour, 12000, "PS 4 must be Rp 12.000/jam");
  assert.equal(modeBySlug.get("vip-a")?.pricePerHour, 35000, "VIP A must be Rp 35.000/jam");
  assert.equal(modeBySlug.get("vip-b")?.pricePerHour, 50000, "VIP B must be Rp 50.000/jam");
  assert.equal(modeBySlug.get("vip-c")?.pricePerHour, 45000, "VIP C must be Rp 45.000/jam");
  assert.equal(modeBySlug.get("vip-d")?.pricePerHour, 60000, "VIP D must be Rp 60.000/jam");
  console.log("✅ Verified all 6 official Fast Gaming Malang prices (PS 3, PS 4, VIP A–D)");

  // 2. Verify /api/admin/* rejects unauthenticated callers
  const unauthAdmin = await jsonReq("/api/admin/overview");
  assert.equal(unauthAdmin.status, 401, "Unauthenticated /api/admin/overview must return 401");
  const unauthPromos = await jsonReq("/api/admin/promos");
  assert.equal(unauthPromos.status, 401, "Unauthenticated /api/admin/promos must return 401");
  console.log("✅ Verified unauthenticated access to /api/admin/* is blocked (401)");

  // 3. Availability & Slot Hold Lock concurrency test
  const futureDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const availBefore = await jsonReq(
    `/api/booking/availability?branchId=${branch.id}&date=${futureDate}&startHour=14&endHour=16&holdToken=token-observer`
  );
  assert.equal(availBefore.status, 200, "Availability should return 200");
  const vip5Before = availBefore.data.categories.find((c) => c.slug === "vip-ps5");
  assert.ok(vip5Before && vip5Before.availableCount >= 2, "VIP PS 5 should have >=2 units available");

  // Hold #1 and Hold #2 on VIP PS 5 (2 units total)
  const hold1 = await jsonReq("/api/booking/hold", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      branchId: branch.id,
      categoryId: vip5Before.id,
      bookingDate: futureDate,
      startHour: 14,
      endHour: 16,
      holdToken: "verify-hold-user-1",
    }),
  });
  assert.equal(hold1.status, 200, "Hold #1 should succeed");

  const availAfter1 = await jsonReq(
    `/api/booking/availability?branchId=${branch.id}&date=${futureDate}&startHour=14&endHour=16&holdToken=token-observer`
  );
  const vip5After1 = availAfter1.data.categories.find((c) => c.slug === "vip-ps5");
  assert.equal(
    vip5After1.availableCount,
    vip5Before.availableCount - 1,
    "Hold #1 should decrement available VIP PS 5 count for other users"
  );

  const hold2 = await jsonReq("/api/booking/hold", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      branchId: branch.id,
      categoryId: vip5Before.id,
      bookingDate: futureDate,
      startHour: 14,
      endHour: 16,
      holdToken: "verify-hold-user-2",
    }),
  });
  assert.equal(hold2.status, 200, "Hold #2 should succeed on second unit");
  assert.notEqual(hold1.data.unitId, hold2.data.unitId, "Two concurrent holds must get distinct units");

  // Hold #3 should conflict (409) when both units are held
  if (vip5Before.availableCount === 2) {
    const hold3 = await jsonReq("/api/booking/hold", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: branch.id,
        categoryId: vip5Before.id,
        bookingDate: futureDate,
        startHour: 14,
        endHour: 16,
        holdToken: "verify-hold-user-3",
      }),
    });
    assert.equal(hold3.status, 409, "Hold #3 must be rejected with 409 when full");
  }

  // Release both test holds cleanly
  await jsonReq("/api/booking/hold?holdToken=verify-hold-user-1", { method: "DELETE" });
  await jsonReq("/api/booking/hold?holdToken=verify-hold-user-2", { method: "DELETE" });
  console.log("✅ Verified atomic Slot Hold Lock anti double-booking & clean release");

  // 4. Promo Engine validation (Special Offer Sosmed + Promo Code FASTVIP10)
  const activeOffers = await jsonReq(
    `/api/promos/active?context=BOOKING&subtotal=70000&durationHours=2&categoryId=${vip5Before.id}`
  );
  assert.equal(activeOffers.status, 200);
  const sosmedOffer = activeOffers.data.offers.find((o) =>
    o.title.toLowerCase().includes("sosmed")
  );
  assert.ok(sosmedOffer, "Seeded Special Offer Sosmed should be active");
  assert.equal(sosmedOffer.requiresProofUpload, true, "Sosmed offer must require proof upload");
  assert.equal(sosmedOffer.evaluation.eligible, true);
  assert.equal(sosmedOffer.evaluation.discountAmount, 5000);

  // FASTVIP10 (10%, cap Rp 15.000, min 2h, VIP only)
  const promoVipOk = await jsonReq("/api/promos/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: "FASTVIP10",
      context: "BOOKING",
      subtotalAmount: 120000, // VIP D 2 jam
      durationHours: 2,
      categoryId: vip5Before.id,
    }),
  });
  assert.equal(promoVipOk.status, 200, "FASTVIP10 on VIP D 2 jam should succeed");
  assert.equal(promoVipOk.data.evaluation.discountAmount, 12000, "10% of 120.000 = 12.000");

  // Cap test: 10% of 240.000 = 24.000 -> capped at 15.000
  const promoVipCap = await jsonReq("/api/promos/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: "FASTVIP10",
      context: "BOOKING",
      subtotalAmount: 240000,
      durationHours: 4,
      categoryId: vip5Before.id,
    }),
  });
  assert.equal(promoVipCap.data.evaluation.discountAmount, 15000, "Max discount cap 15.000 enforced");

  // Min duration rejection test (1 hour < 2 hours)
  const promoVipShort = await jsonReq("/api/promos/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: "FASTVIP10",
      context: "BOOKING",
      subtotalAmount: 60000,
      durationHours: 1,
      categoryId: vip5Before.id,
    }),
  });
  assert.equal(promoVipShort.status, 400, "FASTVIP10 with 1 hour must be rejected");

  // Non-VIP category rejection test
  const ps3Cat = boot.data.categories.find((c) => c.slug === "reguler-ps3");
  const promoWrongCat = await jsonReq("/api/promos/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: "FASTVIP10",
      context: "BOOKING",
      subtotalAmount: 56000,
      durationHours: 8,
      categoryId: ps3Cat.id,
    }),
  });
  assert.equal(promoWrongCat.status, 400, "FASTVIP10 on Reguler PS3 must be rejected");
  console.log("✅ Verified Promo Engine (Special Offer Sosmed + FASTVIP10 cap/duration/category rules)");

  // 5. Admin Credentials Sign-In & Authenticated Promo CRUD Test (scheduled future promo check)
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  const csrfCookies = csrfRes.headers.getSetCookie?.() || [];
  const csrfData = await csrfRes.json();
  const cookieHeader1 = csrfCookies.map((c) => c.split(";")[0]).join("; ");

  const loginRes = await fetch(`${BASE}/api/auth/callback/admin-login`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookieHeader1,
    },
    body: new URLSearchParams({
      csrfToken: csrfData.csrfToken,
      email: process.env.ADMIN_SEED_EMAIL || "admin@fastgaming.id",
      password: process.env.ADMIN_SEED_PASSWORD || "FastGamingAdmin2026!",
      json: "true",
    }),
  });

  const loginCookies = loginRes.headers.getSetCookie?.() || [];
  const allCookies = [...csrfCookies, ...loginCookies]
    .map((c) => c.split(";")[0])
    .join("; ");

  const adminOverview = await jsonReq("/api/admin/overview", {
    headers: { Cookie: allCookies },
  });
  assert.equal(adminOverview.status, 200, "Authenticated Admin must access /api/admin/overview");
  assert.ok(adminOverview.data.kpi.totalUnits >= 12, "Admin KPI should see >=12 seeded units");
  console.log("✅ Verified Admin seeded account login & authenticated dashboard API");

  // Create a future-scheduled Promo Code via Admin API and confirm it is rejected before startsAt
  const futureStart = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const futureEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const testCode = `TESTFUTURE${Math.floor(Math.random() * 900 + 100)}`;

  const createdPromo = await jsonReq("/api/admin/promos", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: allCookies,
    },
    body: JSON.stringify({
      type: "PROMO_CODE",
      code: testCode,
      title: "Test Future Scheduled Promo",
      description: "Automated verification test",
      discountType: "FIXED",
      discountValue: 10000,
      applicableTo: "BOTH",
      minPurchaseAmount: 20000,
      minDurationHours: 0,
      applicableCategoryIds: [],
      requirements: ["Min belanja Rp 20.000"],
      requiresProofUpload: false,
      startsAt: futureStart,
      endsAt: futureEnd,
      isActive: true,
    }),
  });
  assert.equal(createdPromo.status, 201, "Admin should create scheduled promo");
  assert.equal(createdPromo.data.promo.scheduleStatus, "SCHEDULED");

  const futureCheck = await jsonReq("/api/promos/validate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code: testCode,
      context: "BOOKING",
      subtotalAmount: 50000,
    }),
  });
  assert.equal(futureCheck.status, 400, "Future scheduled promo must be rejected before startsAt");

  // Clean up test promo
  const delPromo = await jsonReq(`/api/admin/promos/${createdPromo.data.promo.id}`, {
    method: "DELETE",
    headers: { Cookie: allCookies },
  });
  assert.equal(delPromo.status, 200, "Admin should delete test promo cleanly");
  console.log("✅ Verified Admin scheduled Promo CRUD & future date rejection");

  // 6. Live Cloudinary Storage Verification (Image PNG + Raw PDF + CDN fetch + Cleanup)
  const tinyPngBase64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const pngBlob = new Blob([Buffer.from(tinyPngBase64, "base64")], {
    type: "image/png",
  });
  const imgForm = new FormData();
  imgForm.append("file", pngBlob, "verify-test.png");
  imgForm.append("purpose", "PAYMENT_PROOF");

  const imgUploadRes = await fetch(`${BASE}/api/assets`, {
    method: "POST",
    headers: { Cookie: allCookies },
    body: imgForm,
  });
  const imgUploadData = await imgUploadRes.json();
  assert.equal(imgUploadRes.status, 200, `Cloudinary image upload failed: ${JSON.stringify(imgUploadData)}`);
  assert.ok(
    imgUploadData.url?.startsWith("https://res.cloudinary.com/p46mejjn/"),
    `Expected Cloudinary secure URL, got ${imgUploadData.url}`
  );
  assert.equal(imgUploadData.resourceType, "image");

  const imgCdnRes = await fetch(imgUploadData.url);
  assert.equal(imgCdnRes.status, 200, "Uploaded Cloudinary image must be reachable (HTTP 200)");

  // Raw PDF file upload test
  const pdfBlob = new Blob([Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")], {
    type: "application/pdf",
  });
  const pdfForm = new FormData();
  pdfForm.append("file", pdfBlob, "bukti-transfer-test.pdf");
  pdfForm.append("purpose", "PAYMENT_PROOF");

  const pdfUploadRes = await fetch(`${BASE}/api/assets`, {
    method: "POST",
    headers: { Cookie: allCookies },
    body: pdfForm,
  });
  const pdfUploadData = await pdfUploadRes.json();
  assert.equal(pdfUploadRes.status, 200, `Cloudinary PDF upload failed: ${JSON.stringify(pdfUploadData)}`);
  assert.ok(
    pdfUploadData.url?.startsWith("https://res.cloudinary.com/p46mejjn/"),
    `Expected Cloudinary PDF secure URL, got ${pdfUploadData.url}`
  );
  assert.equal(pdfUploadData.resourceType, "raw");

  // Clean up both test assets from Cloudinary & Neon DB
  const delImg = await jsonReq(`/api/assets/${imgUploadData.id}`, {
    method: "DELETE",
    headers: { Cookie: allCookies },
  });
  const delPdf = await jsonReq(`/api/assets/${pdfUploadData.id}`, {
    method: "DELETE",
    headers: { Cookie: allCookies },
  });
  assert.equal(delImg.status, 200, "Should clean up test PNG from Cloudinary");
  assert.equal(delPdf.status, 200, "Should clean up test PDF from Cloudinary");
  console.log("✅ Verified live Cloudinary upload (Image + PDF), CDN HTTP 200 delivery & clean deletion");

  console.log("\n🎉 ALL API, AUTH, CONCURRENCY, PROMO ENGINE & CLOUDINARY CHECKS PASSED!");
}

run().catch((err) => {
  console.error("❌ Verification failed:", err);
  process.exit(1);
});
