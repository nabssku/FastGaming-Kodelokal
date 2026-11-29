import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const ARTIFACT_DIR =
  process.env.ARTIFACT_DIR ||
  "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/6b80ee65-23be-4568-9ebf-6162b6742f1c";

const CHROME_PATH = "/usr/bin/google-chrome";

function rectOverlaps(a, b, tolerance = 2) {
  return (
    a.left < b.right - tolerance &&
    a.right > b.left + tolerance &&
    a.top < b.bottom - tolerance &&
    a.bottom > b.top + tolerance
  );
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `[${label}] Horizontal overflow detected! scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  );
}

async function assertNoPairOverlap(page, selectorA, selectorB, label) {
  const boxA = await page.locator(selectorA).first().boundingBox();
  const boxB = await page.locator(selectorB).first().boundingBox();
  if (!boxA || !boxB) return;
  const rA = { left: boxA.x, top: boxA.y, right: boxA.x + boxA.width, bottom: boxA.y + boxA.height };
  const rB = { left: boxB.x, top: boxB.y, right: boxB.x + boxB.width, bottom: boxB.y + boxB.height };
  assert.equal(
    rectOverlaps(rA, rB),
    false,
    `[${label}] Overlap detected between ${selectorA} (${JSON.stringify(rA)}) and ${selectorB} (${JSON.stringify(rB)})`
  );
}

async function runViewportAudit(browser, viewport, tag) {
  console.log(`\n📱 Auditing viewport ${tag} (${viewport.width}x${viewport.height})...`);
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on("pageerror", (err) => consoleErrors.push(err.message));

  // Step 1: Home / Branch & Date + TopBar Brand Logo check
  await page.goto(BASE, { waitUntil: "networkidle" });
  await assertNoHorizontalOverflow(page, `${tag}:step1`);
  await assertNoPairOverlap(page, "#btn-open-orders", "h1", `${tag}:topbar-vs-title`);
  const topLogoCheck = await page.evaluate(() => {
    const img = document.querySelector('img[alt="Logo Fast Gaming Malang"]');
    return img ? { src: img.getAttribute("src") || "", ok: img.complete && img.naturalWidth > 0 } : null;
  });
  assert.ok(topLogoCheck && topLogoCheck.ok, `[${tag}] TopBar Logo must load cleanly`);
  assert.ok(topLogoCheck.src.includes("FastGaming_Logo"), `[${tag}] TopBar Logo should use uploaded Cloudinary Logo`);

  if (tag === "mobile_360" || tag === "desktop") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_step1.png`),
      fullPage: false,
    });
  }

  // Test Date Picker modal opens inside viewport without overflow
  await page.click("#booking-date-trigger");
  await page.waitForSelector('[aria-label="Kalender Booking"]');
  await assertNoHorizontalOverflow(page, `${tag}:calendar-modal`);
  await page.click('button:has-text("Tutup Kalender")');

  // Step 2: Rules
  await page.click("#btn-step1-next");
  await page.waitForSelector("#btn-step2-agree");
  await assertNoHorizontalOverflow(page, `${tag}:step2`);

  // Step 3: Time slots, Category Hold & Official Modes
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/booking/availability") && res.status() === 200),
    page.click("#btn-step2-agree"),
  ]);
  await page.waitForSelector("#dropdown-start-hour");
  await assertNoHorizontalOverflow(page, `${tag}:step3-initial`);

  // Open Start Hour dropdown & pick first available slot
  await page.click("#dropdown-start-hour");
  const startOptions = page.locator('[role="listbox"] button:not([disabled])');
  await startOptions.first().waitFor({ state: "visible", timeout: 10000 });
  const startCount = await startOptions.count();
  assert.ok(startCount > 0, `[${tag}] Expected available start hours`);
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/booking/availability") && res.status() === 200),
    startOptions.first().click(),
  ]);

  // Open End Hour dropdown & pick 2-hour slot (index 1 if available, else 0)
  await page.click("#dropdown-end-hour");
  const endOptions = page.locator('[role="listbox"] button:not([disabled])');
  await endOptions.first().waitFor({ state: "visible", timeout: 10000 });
  const endCount = await endOptions.count();
  assert.ok(endCount > 0, `[${tag}] Expected available end hours`);
  await Promise.all([
    page.waitForResponse((res) => res.url().includes("/api/booking/availability") && res.status() === 200),
    endOptions.nth(Math.min(1, endCount - 1)).click(),
  ]);

  // Wait for categories & select VIP Room — PS 5
  await page.waitForSelector("#btn-category-vip-ps5");
  await page.click("#btn-category-vip-ps5");
  await page.waitForSelector("#sticky-hold-banner");
  await page.waitForSelector("#btn-mode-vip-d");

  // CRITICAL ZERO-OVERLAP CHECK: Sticky Hold Banner must NOT overlap Step 3 heading or VIP category card!
  await assertNoHorizontalOverflow(page, `${tag}:step3-hold`);
  await assertNoPairOverlap(page, "#sticky-hold-banner", "h2", `${tag}:hold-vs-heading`);
  await assertNoPairOverlap(page, "#sticky-hold-banner", "#btn-category-vip-ps5", `${tag}:hold-vs-category`);
  await assertNoPairOverlap(page, "#btn-mode-vip-c", "#btn-mode-vip-d", `${tag}:vipc-vs-vipd`);

  // Select VIP D (Rp 60.000 / jam)
  await page.click("#btn-mode-vip-d");

  if (tag === "mobile_360" || tag === "desktop") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_step3_hold.png`),
      fullPage: true,
    });
  }

  // Step 4: Data, Special Offer & Promo Code (FASTVIP10) + Payment (check live Cloudinary QRIS!)
  await page.click("#btn-step3-next");
  await page.waitForSelector("#promo-code-input");
  await page.waitForTimeout(400);
  await assertNoHorizontalOverflow(page, `${tag}:step4-initial`);

  // Verify Step 4 renders the user's real Cloudinary QRIS, not fallback SVG
  const step4QrisSrc = await page.evaluate(() => {
    const img = document.querySelector('img[alt^="QRIS "]');
    return img ? img.getAttribute("src") || "" : "";
  });
  assert.ok(
    step4QrisSrc.includes("res.cloudinary.com/p46mejjn/"),
    `[${tag}] Step 4 QRIS must render uploaded Cloudinary QRIS, got: ${step4QrisSrc}`
  );

  // Apply FASTVIP10 promo code
  await page.fill("#promo-code-input", "FASTVIP10");
  await page.click("#btn-apply-promo-code");
  await page.waitForTimeout(500);
  await assertNoHorizontalOverflow(page, `${tag}:step4-promo`);

  if (tag === "mobile_360" || tag === "desktop") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_step4_promo.png`),
      fullPage: true,
    });
  }

  // Tab Pesan Makan + Sticky Cart Bar check
  await page.click("#tab-pesan-makan");
  await page.waitForSelector('button[id^="btn-add-menu-"]');
  await page.locator('button[id^="btn-add-menu-"]').first().click();
  await page.waitForSelector("#food-sticky-cart");
  await assertNoHorizontalOverflow(page, `${tag}:food-tab`);

  if (tag === "mobile_360") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_food.png`),
      fullPage: false,
    });
  }

  // Orders Drawer check
  await page.click("#btn-open-orders");
  await page.waitForSelector('[aria-label="Pesanan Saya"]');
  await assertNoHorizontalOverflow(page, `${tag}:orders-drawer`);
  await page.click('[aria-label="Tutup Pesanan Saya"]');

  // Admin Login & Dashboard check
  await page.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
  await assertNoHorizontalOverflow(page, `${tag}:admin-login`);
  await page.fill("#admin-email", process.env.ADMIN_SEED_EMAIL || "admin@fastgaming.id");
  await page.fill("#admin-password", process.env.ADMIN_SEED_PASSWORD || "FastGamingAdmin2026!");
  await page.click("#btn-admin-login");
  await page.waitForURL("**/admin", { timeout: 15000 });
  await page.waitForFunction(
    () => !document.body.innerText.includes("Unit aktif: 0 / 0"),
    { timeout: 10000 }
  );
  await assertNoHorizontalOverflow(page, `${tag}:admin-overview`);

  if (tag === "mobile_360" || tag === "desktop") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_admin_overview.png`),
      fullPage: false,
    });
  }

  // Switch to Promo & Special Offer tab in Admin
  if (viewport.width >= 1024) {
    await page.click("#admin-nav-promos");
  } else {
    await page.locator('header button:has-text("Promo & Offer")').click();
  }
  await page.waitForSelector("#btn-admin-new-promo");
  await assertNoHorizontalOverflow(page, `${tag}:admin-promos`);

  if (tag === "mobile_360" || tag === "desktop") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_admin_promos.png`),
      fullPage: false,
    });
  }

  // Switch to Pengaturan (SETTINGS) tab & verify real Cloudinary Logo, SMO Card & QRIS!
  if (viewport.width >= 1024) {
    await page.click("#admin-nav-settings");
  } else {
    await page.locator('header button:has-text("Pengaturan")').click();
  }
  await page.waitForSelector("#input-upload-qris", { state: "attached", timeout: 10000 });
  await page.waitForTimeout(400);
  await assertNoHorizontalOverflow(page, `${tag}:admin-settings`);

  const settingsMedia = await page.evaluate(() => {
    const logoImg = document.querySelector('img[alt="Logo Fast Gaming"]');
    const ogImg = document.querySelector('img[alt="Preview Share Media Sosial (SMO)"]');
    const qrisImg = document.querySelector('img[alt^="QRIS Statis"]');
    return {
      logoSrc: logoImg?.getAttribute("src") || "",
      ogSrc: ogImg?.getAttribute("src") || "",
      qrisSrc: qrisImg?.getAttribute("src") || "",
    };
  });
  assert.ok(
    settingsMedia.logoSrc.includes("res.cloudinary.com/p46mejjn/"),
    `[${tag}] Admin Settings Logo must display Cloudinary Logo, got ${settingsMedia.logoSrc}`
  );
  assert.ok(
    settingsMedia.ogSrc.includes("res.cloudinary.com/p46mejjn/"),
    `[${tag}] Admin Settings SMO card must display Cloudinary SMO card, got ${settingsMedia.ogSrc}`
  );
  assert.ok(
    settingsMedia.qrisSrc.includes("res.cloudinary.com/p46mejjn/"),
    `[${tag}] Admin Settings QRIS must display real uploaded Cloudinary QRIS (NOT fallback SVG!), got ${settingsMedia.qrisSrc}`
  );

  if (tag === "mobile_360" || tag === "desktop") {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, `verify_${tag}_admin_settings.png`),
      fullPage: true,
    });
  }

  assert.equal(
    consoleErrors.length,
    0,
    `[${tag}] Uncaught page errors: ${consoleErrors.join("; ")}`
  );

  // Release test hold token so subsequent viewports have fresh availability
  const holdToken = await page.evaluate(() =>
    window.sessionStorage.getItem("fg_hold_token_v1")
  );
  if (holdToken) {
    await fetch(
      `${BASE}/api/booking/hold?holdToken=${encodeURIComponent(holdToken)}`,
      { method: "DELETE" }
    );
  }

  await context.close();
  console.log(`✅ Viewport ${tag} (${viewport.width}x${viewport.height}) PASSED with 0px overflow & 0 overlap!`);
}

async function main() {
  assert.ok(fs.existsSync(CHROME_PATH), "Google Chrome binary must exist");
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    await runViewportAudit(browser, { width: 360, height: 800 }, "mobile_360");
    await runViewportAudit(browser, { width: 390, height: 844 }, "mobile_390");
    await runViewportAudit(browser, { width: 1280, height: 800 }, "desktop");
    console.log("\n🎉 ALL MOBILE (360px, 390px) & DESKTOP (1280px) VISUAL & OVERLAP AUDITS PASSED!");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("❌ Mobile UI verification failed:", err);
  process.exit(1);
});
