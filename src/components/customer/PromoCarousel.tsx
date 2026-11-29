"use client";

import { useEffect, useState } from "react";
import { Home, UtensilsCrossed, Sparkles } from "lucide-react";
import type { PromoBannerDTO } from "@/types/app";
import styles from "./customer.module.css";

interface PromoCarouselProps {
  activeTab: "BOOKING" | "FOOD";
  onChangeTab: (tab: "BOOKING" | "FOOD") => void;
  banners: PromoBannerDTO[];
}

export function PromoCarousel({
  activeTab,
  onChangeTab,
  banners,
}: PromoCarouselProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % banners.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [banners.length]);

  const activeBanner = banners[index % Math.max(1, banners.length)];

  return (
    <>
      <header className={styles.heroHeader}>
        <h1 className={styles.heroTitle}>Booking Fast Gaming</h1>
        <p className={styles.heroSubtitle}>
          Pesan PS 3, PS 4, VIP Room 4K + Netflix &amp; F&amp;B dengan mudah dan cepat
        </p>

        <div className={styles.modeTabs} role="tablist" aria-label="Mode layanan">
          <button
            type="button"
            id="tab-booking"
            role="tab"
            aria-selected={activeTab === "BOOKING"}
            className={`${styles.modeTabBtn} ${
              activeTab === "BOOKING" ? styles.modeTabActive : ""
            }`}
            onClick={() => onChangeTab("BOOKING")}
          >
            <Home size={16} />
            <span>Booking</span>
          </button>
          <button
            type="button"
            id="tab-pesan-makan"
            role="tab"
            aria-selected={activeTab === "FOOD"}
            className={`${styles.modeTabBtn} ${
              activeTab === "FOOD" ? styles.modeTabActive : ""
            }`}
            onClick={() => onChangeTab("FOOD")}
          >
            <UtensilsCrossed size={16} />
            <span>Pesan Makan</span>
          </button>
        </div>
      </header>

      {activeBanner && (
        <section className={styles.carouselWrap} aria-label="Promo unggulan">
          <div className={styles.carouselCard}>
            <img
              src={activeBanner.imageUrl}
              alt={activeBanner.title}
              className={styles.carouselImg}
            />
            <div className={styles.carouselScrim} />
            <div className={styles.carouselContent}>
              <span className={styles.carouselBadge}>
                <Sparkles size={11} />
                {activeBanner.badgeText}
              </span>
              <h2 className={styles.carouselTitle}>{activeBanner.title}</h2>
              <p className={styles.carouselSub}>{activeBanner.subtitle}</p>
            </div>
          </div>

          {banners.length > 1 && (
            <div className={styles.carouselDots}>
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-label={`Banner ${i + 1}: ${b.title}`}
                  className={`${styles.carouselDot} ${
                    i === index ? styles.carouselDotActive : ""
                  }`}
                  onClick={() => setIndex(i)}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
