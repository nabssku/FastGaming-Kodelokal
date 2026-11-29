"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { TopBar } from "./TopBar";
import { PromoCarousel } from "./PromoCarousel";
import { BookingWizard } from "./BookingWizard";
import { FoodOrderTab } from "./FoodOrderTab";
import { OrdersDrawer } from "./OrdersDrawer";
import type {
  BranchDTO,
  CustomerBookingDTO,
  CustomerFoodOrderDTO,
  MenuItemDTO,
  PromoBannerDTO,
} from "@/types/app";
import styles from "./customer.module.css";

interface CustomerPortalProps {
  initialBranches: BranchDTO[];
  initialBanners: PromoBannerDTO[];
  initialMenuItems: MenuItemDTO[];
  todayWib: string;
  defaultDate: string;
}

export function CustomerPortal({
  initialBranches,
  initialBanners,
  initialMenuItems,
  todayWib,
  defaultDate,
}: CustomerPortalProps) {
  const { data: session } = useSession();
  const isAuthenticated = Boolean(session?.user?.id);

  const [activeTab, setActiveTab] = useState<"BOOKING" | "FOOD">("BOOKING");
  const [ordersOpen, setOrdersOpen] = useState(false);

  const [bookings, setBookings] = useState<CustomerBookingDTO[]>([]);
  const [foodOrders, setFoodOrders] = useState<CustomerFoodOrderDTO[]>([]);
  const [activeTodayBookings, setActiveTodayBookings] = useState<
    Array<{
      id: string;
      bookingCode: string;
      startHour: number;
      endHour: number;
      unitName: string;
      unitCode: string;
    }>
  >([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [foodCart, setFoodCart] = useState<Record<string, number>>({});

  const fetchCustomerOrders = useCallback(async () => {
    if (!isAuthenticated) {
      setBookings([]);
      setFoodOrders([]);
      setActiveTodayBookings([]);
      return;
    }
    setLoadingOrders(true);
    try {
      const [bRes, fRes] = await Promise.all([
        fetch("/api/booking"),
        fetch("/api/food"),
      ]);
      if (bRes.ok) {
        const bData = await bRes.json();
        setBookings(bData.bookings || []);
      }
      if (fRes.ok) {
        const fData = await fRes.json();
        setFoodOrders(fData.orders || []);
        setActiveTodayBookings(fData.activeTodayBookings || []);
      }
    } catch {
      // silent
    } finally {
      setLoadingOrders(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const load = async () => {
      try {
        const [bRes, fRes] = await Promise.all([
          fetch("/api/booking"),
          fetch("/api/food"),
        ]);
        if (!active) return;
        if (bRes.ok) {
          const bData = await bRes.json();
          setBookings(bData.bookings || []);
        }
        if (fRes.ok) {
          const fData = await fRes.json();
          setFoodOrders(fData.orders || []);
          setActiveTodayBookings(fData.activeTodayBookings || []);
        }
      } catch {
        // silent
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const visibleBookings = isAuthenticated ? bookings : [];
  const visibleFoodOrders = isAuthenticated ? foodOrders : [];
  const visibleActiveToday = isAuthenticated ? activeTodayBookings : [];

  const activeOrdersCount =
    visibleBookings.filter(
      (b) => b.bookingStatus !== "CANCELLED" && b.bookingStatus !== "COMPLETED"
    ).length +
    visibleFoodOrders.filter(
      (f) => f.orderStatus !== "CANCELLED" && f.orderStatus !== "DELIVERED"
    ).length;

  const hasFoodCart = Object.values(foodCart).some((qty) => qty > 0);
  const mainBranch = initialBranches[0];

  return (
    <div className={styles.shell}>
      <TopBar
        logoUrl={mainBranch?.logoUrl}
        activeOrdersCount={activeOrdersCount}
        onOpenOrders={() => {
          setOrdersOpen(true);
          fetchCustomerOrders();
        }}
      />

      <main
        className={`${styles.mainContainer} ${
          activeTab === "FOOD" && hasFoodCart ? styles.mainContainerWithCart : ""
        }`}
      >
        <PromoCarousel
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          banners={initialBanners}
        />

        {activeTab === "BOOKING" ? (
          <BookingWizard
            branches={initialBranches}
            todayWib={todayWib}
            defaultDate={defaultDate}
            onBookingCreated={fetchCustomerOrders}
            onOpenOrders={() => setOrdersOpen(true)}
          />
        ) : (
          <FoodOrderTab
            branch={mainBranch}
            menuItems={initialMenuItems}
            activeTodayBookings={visibleActiveToday}
            cart={foodCart}
            onUpdateCart={setFoodCart}
            onOrderCreated={fetchCustomerOrders}
            onOpenOrders={() => setOrdersOpen(true)}
          />
        )}
      </main>

      <footer className={styles.footer}>
        <div>
          &copy; {new Date().getFullYear()} Fast Gaming Malang. All rights reserved.
        </div>
        {mainBranch && (
          <div className={styles.footerLinks}>
            {mainBranch.mapsUrl && (
              <a
                href={mainBranch.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {mainBranch.address}
              </a>
            )}
            <span>WA: {mainBranch.phone}</span>
            <span>IG: {mainBranch.instagramHandle}</span>
            <Link href="/admin">Portal Admin</Link>
          </div>
        )}
      </footer>

      <OrdersDrawer
        open={ordersOpen}
        onClose={() => setOrdersOpen(false)}
        isAuthenticated={isAuthenticated}
        bookings={visibleBookings}
        foodOrders={visibleFoodOrders}
        loading={loadingOrders}
        onRefresh={fetchCustomerOrders}
      />
    </div>
  );
}
