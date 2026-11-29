import { OverviewSkeleton } from "@/components/admin/AdminSkeletons";
import adminStyles from "@/components/admin/admin.module.css";

export default function AdminLoading() {
  return (
    <div className={adminStyles.dashShell}>
      <aside className={adminStyles.sidebar}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 6px" }}>
          <div className={adminStyles.skeleton} style={{ width: 38, height: 38, borderRadius: 10, flexShrink: 0 }} />
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: "75%" }} />
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "90%" }} />
          </div>
        </div>
        <div className={adminStyles.navList}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className={adminStyles.skeleton} style={{ height: 42, borderRadius: 11 }} />
          ))}
        </div>
      </aside>

      <header className={adminStyles.mobileHeader}>
        <div className={adminStyles.mobileHeaderTop}>
          <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: 170, height: 26 }} />
          <div className={`${adminStyles.skeleton}`} style={{ width: 78, height: 36, borderRadius: 10 }} />
        </div>
        <div className={adminStyles.mobileTabStrip}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={adminStyles.skeleton} style={{ width: 92, height: 36, borderRadius: 999, flexShrink: 0 }} />
          ))}
        </div>
      </header>

      <main className={adminStyles.mainArea}>
        <div className={adminStyles.pageHeadingRow}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineLg}`} style={{ width: 220 }} />
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: 280 }} />
          </div>
          <div className={`${adminStyles.skeleton} ${adminStyles.skeletonBtn}`} style={{ width: 120 }} />
        </div>
        <OverviewSkeleton />
      </main>
    </div>
  );
}
