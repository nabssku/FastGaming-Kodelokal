import adminStyles from "./admin.module.css";

export function OverviewSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }} aria-busy="true" aria-label="Memuat ringkasan dashboard">
      <div className={adminStyles.kpiGrid}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={adminStyles.kpiCard}>
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "65%" }} />
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineLg}`} style={{ width: "55%" }} />
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "80%" }} />
          </div>
        ))}
      </div>

      <div className={adminStyles.panel}>
        <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: 220, height: 18 }} />
        <div className={adminStyles.cardGrid}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={adminStyles.itemCard}>
              <div className={adminStyles.itemCardHeader}>
                <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: "45%" }} />
                <div className={`${adminStyles.skeleton}`} style={{ width: 78, height: 22, borderRadius: 999 }} />
              </div>
              <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "60%" }} />
            </div>
          ))}
        </div>
      </div>

      <div className={adminStyles.panel}>
        <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: 160, height: 18 }} />
        <CardGridSkeleton count={2} />
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={adminStyles.cardGrid} aria-busy="true" aria-label="Memuat daftar data">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={adminStyles.itemCard}>
          <div className={adminStyles.itemCardHeader}>
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: "42%" }} />
            <div style={{ display: "flex", gap: 6 }}>
              <div className={adminStyles.skeleton} style={{ width: 68, height: 22, borderRadius: 999 }} />
              <div className={adminStyles.skeleton} style={{ width: 60, height: 22, borderRadius: 999 }} />
            </div>
          </div>
          <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: "78%" }} />
          <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "56%" }} />
          <div className={adminStyles.actionRow} style={{ paddingTop: 6 }}>
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonBtn}`} />
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonBtn}`} style={{ width: 92 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogSkeleton() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }} aria-busy="true" aria-label="Memuat katalog ruangan dan harga">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          style={{
            padding: 14,
            borderRadius: 14,
            background: "var(--bg-muted)",
            border: "1px solid var(--border-subtle)",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: "38%", height: 18 }} />
          <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "65%" }} />
          <div className={`${adminStyles.skeleton}`} style={{ width: "100%", height: 54, borderRadius: 10 }} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonBtn}`} style={{ width: 148 }} />
            <div className={`${adminStyles.skeleton} ${adminStyles.skeletonBtn}`} style={{ width: 148 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className={adminStyles.panel} aria-busy="true" aria-label="Memuat pengaturan cabang">
      <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLine}`} style={{ width: "55%", height: 22 }} />
      <div className={`${adminStyles.skeleton} ${adminStyles.skeletonLineSm}`} style={{ width: "75%" }} />
      <div className={adminStyles.twoCol}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={adminStyles.skeleton} style={{ height: 46, borderRadius: 10 }} />
        ))}
      </div>
      <div className={adminStyles.skeleton} style={{ height: 110, borderRadius: 12 }} />
      <div className={adminStyles.twoCol}>
        <div className={adminStyles.skeleton} style={{ height: 220, borderRadius: 14 }} />
        <div className={adminStyles.skeleton} style={{ height: 220, borderRadius: 14 }} />
      </div>
      <div className={adminStyles.skeleton} style={{ height: 260, borderRadius: 14 }} />
    </div>
  );
}
