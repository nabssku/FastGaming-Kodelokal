import { asc, eq } from "drizzle-orm";
import { db, branches, promoBanners, menuItems } from "@/db";
import { getCurrentWibHour, getTodayWibDateString } from "@/lib/format";
import { CustomerPortal } from "@/components/customer/CustomerPortal";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [activeBranches, activeBanners, allMenus] = await Promise.all([
    db
      .select()
      .from(branches)
      .where(eq(branches.isActive, true))
      .orderBy(asc(branches.createdAt)),
    db
      .select()
      .from(promoBanners)
      .where(eq(promoBanners.isActive, true))
      .orderBy(asc(promoBanners.sortOrder), asc(promoBanners.createdAt)),
    db
      .select()
      .from(menuItems)
      .orderBy(asc(menuItems.sortOrder), asc(menuItems.createdAt)),
  ]);

  const now = new Date();
  const todayWib = getTodayWibDateString(now);
  const currentWibHour = getCurrentWibHour(now);
  const mainBranch = activeBranches[0];

  // If today's bookable slots have already closed, pre-select tomorrow WIB for smooth UX
  let defaultDate = todayWib;
  if (
    mainBranch &&
    currentWibHour + 1 > mainBranch.closeHour - Math.max(1, mainBranch.minBookingHours)
  ) {
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    defaultDate = getTodayWibDateString(tomorrow);
  }

  return (
    <CustomerPortal
      initialBranches={activeBranches}
      initialBanners={activeBanners}
      initialMenuItems={allMenus}
      todayWib={todayWib}
      defaultDate={defaultDate}
    />
  );
}
