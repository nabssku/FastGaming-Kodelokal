"use client";

import { useCallback, useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import {
  LayoutDashboard,
  CalendarCheck,
  UtensilsCrossed,
  Gamepad2,
  Sparkles,
  Coffee,
  Settings,
  LogOut,
  Menu,
  X,
  RefreshCw,
  ExternalLink,
  TrendingUp,
  Clock,
  ShieldAlert,
  Loader2,
} from "lucide-react";
import { formatHour, formatIDR, formatShortIndonesianDate } from "@/lib/format";
import { BookingsPanel } from "./BookingsPanel";
import { PromoManagerPanel } from "./PromoManagerPanel";
import {
  BannersAndSettingsPanel,
  CatalogPanel,
  FoodOrdersPanel,
  MenuPanel,
} from "./CatalogAndContentPanels";
import { OverviewSkeleton } from "./AdminSkeletons";
import type {
  BranchDTO,
  CustomerBookingDTO,
  CustomerFoodOrderDTO,
  MenuItemDTO,
  PromoBannerDTO,
  PromotionDTO,
  RoomModeDTO,
} from "@/types/app";
import adminStyles from "./admin.module.css";
import styles from "@/components/customer/customer.module.css";

interface AdminDashboardProps {
  adminName: string;
  adminEmail: string;
}

type AdminTab =
  | "OVERVIEW"
  | "BOOKINGS"
  | "FOOD_ORDERS"
  | "CATALOG"
  | "PROMOS"
  | "MENU"
  | "SETTINGS";

interface OverviewData {
  todayWib: string;
  kpi: {
    todayRevenue: number;
    monthRevenue: number;
    todayBookingsCount: number;
    pendingPaymentVerifications: number;
    pendingPromoReviews: number;
    activeFoodQueue: number;
    activePromotionsCount: number;
    totalUnits: number;
    activeUnits: number;
  };
  categorySummary: Array<{
    id: string;
    name: string;
    totalUnits: number;
    activeUnits: number;
    maintenanceUnits: number;
    todayBookings: number;
  }>;
  recentBookings: CustomerBookingDTO[];
}

interface CatalogCategoryItem {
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

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: "OVERVIEW", label: "Ringkasan", icon: LayoutDashboard },
  { id: "BOOKINGS", label: "Booking", icon: CalendarCheck },
  { id: "FOOD_ORDERS", label: "Pesanan F&B", icon: UtensilsCrossed },
  { id: "PROMOS", label: "Promo & Offer", icon: Sparkles },
  { id: "CATALOG", label: "Unit & Harga", icon: Gamepad2 },
  { id: "MENU", label: "Menu F&B", icon: Coffee },
  { id: "SETTINGS", label: "Pengaturan", icon: Settings },
];

export function AdminDashboard({ adminName, adminEmail }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("OVERVIEW");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [bookings, setBookings] = useState<CustomerBookingDTO[]>([]);
  const [foodOrders, setFoodOrders] = useState<CustomerFoodOrderDTO[]>([]);
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [categories, setCategories] = useState<CatalogCategoryItem[]>([]);
  const [promos, setPromos] = useState<PromotionDTO[]>([]);
  const [menus, setMenus] = useState<MenuItemDTO[]>([]);
  const [banners, setBanners] = useState<PromoBannerDTO[]>([]);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    setLoadError(null);
    try {
      const noStore: RequestInit = { cache: "no-store" };
      const [ovRes, bkRes, foRes, catRes, prRes, mnRes, bnRes] =
        await Promise.all([
          fetch("/api/admin/overview", noStore),
          fetch("/api/admin/bookings", noStore),
          fetch("/api/admin/food-orders", noStore),
          fetch("/api/admin/catalog", noStore),
          fetch("/api/admin/promos", noStore),
          fetch("/api/admin/menu", noStore),
          fetch("/api/admin/banners", noStore),
        ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (bkRes.ok) {
        const d = await bkRes.json();
        setBookings(d.bookings || []);
      }
      if (foRes.ok) {
        const d = await foRes.json();
        setFoodOrders(d.orders || []);
      }
      if (catRes.ok) {
        const d = await catRes.json();
        setBranches(d.branches || []);
        setCategories(d.categories || []);
      }
      if (prRes.ok) {
        const d = await prRes.json();
        setPromos(d.promos || []);
      }
      if (mnRes.ok) {
        const d = await mnRes.json();
        setMenus(d.menuItems || []);
      }
      if (bnRes.ok) {
        const d = await bnRes.json();
        setBanners(d.banners || []);
      }
    } catch {
      setLoadError("Gagal memuat sebagian data dashboard. Silakan coba muat ulang.");
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const noStore: RequestInit = { cache: "no-store" };
        const [ovRes, bkRes, foRes, catRes, prRes, mnRes, bnRes] =
          await Promise.all([
            fetch("/api/admin/overview", noStore),
            fetch("/api/admin/bookings", noStore),
            fetch("/api/admin/food-orders", noStore),
            fetch("/api/admin/catalog", noStore),
            fetch("/api/admin/promos", noStore),
            fetch("/api/admin/menu", noStore),
            fetch("/api/admin/banners", noStore),
          ]);
        if (!active) return;
        if (ovRes.ok) setOverview(await ovRes.json());
        if (bkRes.ok) {
          const d = await bkRes.json();
          setBookings(d.bookings || []);
        }
        if (foRes.ok) {
          const d = await foRes.json();
          setFoodOrders(d.orders || []);
        }
        if (catRes.ok) {
          const d = await catRes.json();
          setBranches(d.branches || []);
          setCategories(d.categories || []);
        }
        if (prRes.ok) {
          const d = await prRes.json();
          setPromos(d.promos || []);
        }
        if (mnRes.ok) {
          const d = await mnRes.json();
          setMenus(d.menuItems || []);
        }
        if (bnRes.ok) {
          const d = await bnRes.json();
          setBanners(d.banners || []);
        }
      } catch {
        if (active) {
          setLoadError("Gagal terhubung ke server dashboard. Tekan Refresh Data untuk mencoba lagi.");
        }
      } finally {
        if (active) setInitialLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut({ callbackUrl: "/admin/login" });
    } finally {
      setSigningOut(false);
    }
  };

  const isBusySync = initialLoading || refreshing;
  const activeBranch = branches[0];
  const brandLogoUrl = activeBranch?.logoUrl || "/images/fast-gaming-logo.jpg";

  const pendingAttentionCount =
    (overview?.kpi.pendingPaymentVerifications ?? 0) +
    (overview?.kpi.pendingPromoReviews ?? 0);

  const renderSidebarContent = () => (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 6px" }}>
        <span
          className={styles.brandMark}
          style={{ width: 38, height: 38, padding: 0, overflow: "hidden" }}
        >
          <img
            src={brandLogoUrl}
            alt="Logo Fast Gaming"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>FAST GAMING</div>
          <div style={{ fontSize: 11.5, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis" }}>
            {adminEmail}
          </div>
        </div>
      </div>

      <nav className={adminStyles.navList} aria-label="Menu Admin">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const badge =
            item.id === "BOOKINGS" && pendingAttentionCount > 0
              ? pendingAttentionCount
              : item.id === "FOOD_ORDERS" && (overview?.kpi.activeFoodQueue ?? 0) > 0
              ? overview!.kpi.activeFoodQueue
              : 0;
          return (
            <button
              key={item.id}
              type="button"
              id={`admin-nav-${item.id.toLowerCase()}`}
              className={`${adminStyles.navBtn} ${
                activeTab === item.id ? adminStyles.navBtnActive : ""
              }`}
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
            >
              <span className={adminStyles.navBtnLeft}>
                <Icon size={17} />
                <span>{item.label}</span>
              </span>
              {badge > 0 && <span className={styles.badgeAmber}>{badge}</span>}
            </button>
          );
        })}
      </nav>

      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
        <Link
          href="/"
          className={styles.btnSecondary}
          style={{ minHeight: 40, fontSize: 13 }}
        >
          <ExternalLink size={14} /> Lihat Halaman Pelanggan
        </Link>
        <button
          type="button"
          className={styles.btnDangerOutline}
          style={{ minHeight: 40, fontSize: 13 }}
          disabled={signingOut}
          onClick={handleSignOut}
        >
          {signingOut ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Keluar...
            </>
          ) : (
            <>
              <LogOut size={14} /> Keluar Admin
            </>
          )}
        </button>
      </div>
    </>
  );

  return (
    <div className={adminStyles.dashShell}>
      {/* Desktop Sidebar */}
      <aside className={adminStyles.sidebar}>{renderSidebarContent()}</aside>

      {/* Mobile Sticky Header + Horizontal Quick Tabs */}
      <header className={adminStyles.mobileHeader}>
        <div className={adminStyles.mobileHeaderTop}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <button
              type="button"
              className={styles.iconBtn}
              style={{ width: 36, height: 36, flexShrink: 0 }}
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi admin"
            >
              <Menu size={18} />
            </button>
            <img
              src={brandLogoUrl}
              alt="Logo Fast Gaming"
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                objectFit: "cover",
                flexShrink: 0,
                border: "1px solid rgba(56, 189, 248, 0.35)",
              }}
            />
            <strong
              style={{
                fontSize: 14.5,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              Admin Fast Gaming
            </strong>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className={styles.iconBtn}
              style={{ width: 36, height: 36 }}
              disabled={isBusySync}
              onClick={loadAll}
              aria-label="Muat ulang data"
            >
              <RefreshCw size={15} className={isBusySync ? "animate-spin" : ""} />
            </button>
            <Link
              href="/"
              className={styles.iconBtn}
              style={{ width: 36, height: 36 }}
              aria-label="Halaman pelanggan"
            >
              <ExternalLink size={15} />
            </Link>
          </div>
        </div>

        <div className={adminStyles.mobileTabStrip}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`${adminStyles.mobileTabPill} ${
                  activeTab === item.id ? adminStyles.mobileTabPillActive : ""
                }`}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Mobile Slide-In Nav Drawer */}
      {mobileMenuOpen && (
        <div
          className={adminStyles.mobileNavOverlay}
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className={adminStyles.mobileNavDrawer}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className={styles.iconBtn}
                style={{ width: 34, height: 34 }}
                onClick={() => setMobileMenuOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main
        className={adminStyles.mainArea}
        data-admin-loaded={(!initialLoading).toString()}
      >
        {loadError && (
          <div
            className={styles.warningBanner}
            role="alert"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <span>{loadError}</span>
            <button
              type="button"
              className={adminStyles.btnSm}
              disabled={isBusySync}
              onClick={loadAll}
            >
              <RefreshCw size={13} className={isBusySync ? "animate-spin" : ""} />
              Coba Lagi
            </button>
          </div>
        )}

        {refreshing && !initialLoading && (
          <div className={adminStyles.refreshBanner} role="status" aria-live="polite">
            <Loader2 size={14} className="animate-spin" />
            <span>Menyinkronkan data terbaru...</span>
          </div>
        )}

        {activeTab === "OVERVIEW" && (
          <>
            <div className={adminStyles.pageHeadingRow}>
              <div>
                <h1 className={adminStyles.pageHeading}>
                  Halo, {adminName}
                </h1>
                <p className={adminStyles.pageSub}>
                  Ringkasan operasional Fast Gaming Malang hari ini ({overview?.todayWib || "memuat..."})
                </p>
              </div>
              <button
                type="button"
                id="btn-admin-refresh"
                className={adminStyles.btnSm}
                disabled={isBusySync}
                onClick={loadAll}
              >
                <RefreshCw size={14} className={isBusySync ? "animate-spin" : ""} />
                {isBusySync ? "Memuat..." : "Refresh Data"}
              </button>
            </div>

            {initialLoading ? (
              <OverviewSkeleton />
            ) : (
              <>
                <div className={adminStyles.kpiGrid}>
                  <div className={adminStyles.kpiCard}>
                    <span className={adminStyles.kpiLabel}>
                      Pendapatan Lunas Hari Ini <TrendingUp size={15} color="#34d399" />
                    </span>
                    <span className={`${adminStyles.kpiValue} mono`} style={{ color: "#34d399" }}>
                      {formatIDR(overview?.kpi.todayRevenue ?? 0)}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Bulan ini: {formatIDR(overview?.kpi.monthRevenue ?? 0)}
                    </span>
                  </div>

                  <div className={adminStyles.kpiCard}>
                    <span className={adminStyles.kpiLabel}>
                      Booking Hari Ini <CalendarCheck size={15} color="#38bdf8" />
                    </span>
                    <span className={`${adminStyles.kpiValue} mono`}>
                      {overview?.kpi.todayBookingsCount ?? 0}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Unit aktif: {overview?.kpi.activeUnits ?? 0} / {overview?.kpi.totalUnits ?? 0}
                    </span>
                  </div>

                  <div className={adminStyles.kpiCard}>
                    <span className={adminStyles.kpiLabel}>
                      Perlu Verifikasi <ShieldAlert size={15} color="#fbbf24" />
                    </span>
                    <span className={`${adminStyles.kpiValue} mono`} style={{ color: "#fbbf24" }}>
                      {pendingAttentionCount}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {overview?.kpi.pendingPaymentVerifications ?? 0} QRIS •{" "}
                      {overview?.kpi.pendingPromoReviews ?? 0} Bukti Promo
                    </span>
                  </div>

                  <div className={adminStyles.kpiCard}>
                    <span className={adminStyles.kpiLabel}>
                      Promo &amp; Antrian F&amp;B <Clock size={15} color="#93c5fd" />
                    </span>
                    <span className={`${adminStyles.kpiValue} mono`}>
                      {overview?.kpi.activePromotionsCount ?? 0} Promo
                    </span>
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Antrian makan aktif: {overview?.kpi.activeFoodQueue ?? 0}
                    </span>
                  </div>
                </div>

                <div className={adminStyles.panel}>
                  <strong style={{ fontSize: 15.5 }}>Status Okupansi Kategori Hari Ini</strong>
                  <div className={adminStyles.cardGrid}>
                    {(overview?.categorySummary || []).map((c) => (
                      <div key={c.id} className={adminStyles.itemCard}>
                        <div className={adminStyles.itemCardHeader}>
                          <strong>{c.name}</strong>
                          <span className={styles.badgeGreen}>
                            {c.activeUnits}/{c.totalUnits} Aktif
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                          Booking hari ini: <strong style={{ color: "#f8fafc" }}>{c.todayBookings}</strong>
                          {c.maintenanceUnits > 0 ? ` • ${c.maintenanceUnits} Maintenance` : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={adminStyles.panel}>
                  <div className={adminStyles.pageHeadingRow}>
                    <strong style={{ fontSize: 15.5 }}>Booking Terbaru</strong>
                    <button
                      type="button"
                      className={adminStyles.btnSm}
                      onClick={() => setActiveTab("BOOKINGS")}
                    >
                      Lihat Semua
                    </button>
                  </div>
                  {(overview?.recentBookings || []).length === 0 ? (
                    <div className={styles.emptySlotBox}>Belum ada booking tercatat.</div>
                  ) : (
                    <div className={adminStyles.cardGrid}>
                      {overview!.recentBookings.map((b) => (
                        <div key={b.id} className={adminStyles.itemCard}>
                          <div className={adminStyles.itemCardHeader}>
                            <span className="mono" style={{ fontSize: 12.5, color: "#38bdf8", fontWeight: 800 }}>
                              {b.bookingCode}
                            </span>
                            <span className={styles.badgeBlue}>{b.bookingStatus}</span>
                          </div>
                          <div style={{ fontSize: 13 }}>
                            <strong>{b.customerName}</strong> • {b.unitName} ({b.modeName})
                          </div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--text-secondary)" }}>
                            <span>
                              {formatShortIndonesianDate(b.bookingDate)} {formatHour(b.startHour)}–{formatHour(b.endHour)}
                            </span>
                            <strong className="mono" style={{ color: "#38bdf8" }}>
                              {formatIDR(b.totalAmount)}
                            </strong>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {activeTab === "BOOKINGS" && (
          <BookingsPanel
            bookings={bookings}
            branches={branches}
            categories={categories}
            isLoading={initialLoading}
            onRefresh={loadAll}
          />
        )}

        {activeTab === "FOOD_ORDERS" && (
          <FoodOrdersPanel
            orders={foodOrders}
            isLoading={initialLoading}
            onRefresh={loadAll}
          />
        )}

        {activeTab === "PROMOS" && (
          <PromoManagerPanel
            promos={promos}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            isLoading={initialLoading}
            onRefresh={loadAll}
          />
        )}

        {activeTab === "CATALOG" && (
          <CatalogPanel
            branchId={branches[0]?.id || ""}
            categories={categories}
            isLoading={initialLoading}
            onRefresh={loadAll}
          />
        )}

        {activeTab === "MENU" && (
          <MenuPanel
            branchId={branches[0]?.id || ""}
            menus={menus}
            isLoading={initialLoading}
            onRefresh={loadAll}
          />
        )}

        {activeTab === "SETTINGS" && (
          <BannersAndSettingsPanel
            key={
              activeBranch
                ? `${activeBranch.id}-${activeBranch.qrisImageUrl}-${activeBranch.logoUrl}-${activeBranch.ogImageUrl}`
                : "branch-loading"
            }
            branch={activeBranch}
            banners={banners}
            isLoading={initialLoading}
            onRefresh={loadAll}
          />
        )}
      </main>
    </div>
  );
}
