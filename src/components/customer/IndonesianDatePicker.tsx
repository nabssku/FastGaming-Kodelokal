"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Calendar, X } from "lucide-react";
import { formatIndonesianDate } from "@/lib/format";
import styles from "./customer.module.css";

interface IndonesianDatePickerProps {
  value: string; // YYYY-MM-DD
  minDate: string; // YYYY-MM-DD (today WIB)
  onChange: (dateStr: string) => void;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MONTHS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function toYmd(y: number, mZero: number, d: number): string {
  return `${y}-${String(mZero + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function IndonesianDatePicker({
  value,
  minDate,
  onChange,
}: IndonesianDatePickerProps) {
  const [open, setOpen] = useState(false);

  const initialParts = (value || minDate).split("-").map(Number);
  const [viewYear, setViewYear] = useState(initialParts[0] || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState((initialParts[1] || 1) - 1);

  const openModal = () => {
    const parts = (value || minDate).split("-").map(Number);
    if (parts[0] && parts[1]) {
      setViewYear(parts[0]);
      setViewMonth(parts[1] - 1);
    }
    setOpen(true);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const firstDayJs = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay(); // 0=Sun
  const mondayOffset = (firstDayJs + 6) % 7;
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

  const cells: Array<{ day: number | null; ymd: string | null }> = [];
  for (let i = 0; i < mondayOffset; i++) {
    cells.push({ day: null, ymd: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d, ymd: toYmd(viewYear, viewMonth, d) });
  }

  return (
    <>
      <button
        type="button"
        id="booking-date-trigger"
        className={styles.selectTrigger}
        onClick={openModal}
        aria-label="Pilih Tanggal Booking"
      >
        <span className={styles.selectTriggerText}>
          <Calendar size={17} color="#38bdf8" />
          <span>{value ? formatIndonesianDate(value, false) : "Pilih tanggal"}</span>
        </span>
      </button>

      {open && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Kalender Booking"
        >
          <div
            className={`${styles.calendarModal} animate-fade-in`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.calendarHeader}>
              <button
                type="button"
                className={styles.calendarNavBtn}
                onClick={prevMonth}
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft size={18} />
              </button>
              <span className={styles.calendarMonthTitle}>
                {MONTHS_ID[viewMonth]} {viewYear}
              </span>
              <button
                type="button"
                className={styles.calendarNavBtn}
                onClick={nextMonth}
                aria-label="Bulan berikutnya"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className={styles.calendarGrid}>
              {WEEKDAYS.map((w) => (
                <div key={w} className={styles.calendarWeekday}>
                  {w}
                </div>
              ))}
              {cells.map((cell, idx) => {
                if (!cell.day || !cell.ymd) {
                  return <div key={`empty-${idx}`} />;
                }
                const disabled = cell.ymd < minDate;
                const selected = cell.ymd === value;
                return (
                  <button
                    key={cell.ymd}
                    type="button"
                    disabled={disabled}
                    className={`${styles.calendarDayBtn} ${
                      selected ? styles.calendarDaySelected : ""
                    } ${disabled ? styles.calendarDayDisabled : ""}`}
                    onClick={() => {
                      onChange(cell.ymd!);
                      setOpen(false);
                    }}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={styles.btnSecondary}
              style={{ minHeight: 40, fontSize: 13.5 }}
              onClick={() => setOpen(false)}
            >
              <X size={15} />
              Tutup Kalender
            </button>
          </div>
        </div>
      )}
    </>
  );
}
