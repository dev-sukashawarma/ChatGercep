"use client";

import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { type DataMaskot } from "@/components/maskot/pesan";
import { Maskot } from "@/components/maskot/maskot";
import type { IsiTur } from "@/components/tur";
import { kelasButir, kelasSegmen } from "@/components/pola";
import { PILIHAN_PERIODE, bacaPeriode, type Periode } from "@/lib/periode";

/**
 * Pindah periode Ringkasan tanpa permintaan ke server: angka keenam periode sudah dikirim dalam satu tampilan, jadi
 * tombol periode hanya mengganti URL (?periode=, lewat history API yang terhubung ke router Next) dan bagian yang
 * tampil. Tidak ada render ulang server, tidak ada kerangka loading, tidak ada query database.
 */
export function usePeriode(): Periode {
  return bacaPeriode(useSearchParams().get("periode"));
}

/** Pemilih periode. Tetap tautan biasa (bisa dibuka di tab baru / dibagikan); klik biasa diganti di tempat. */
export function PilihPeriode() {
  const aktif = usePeriode();
  return (
    <nav aria-label="Periode angka">
      <ul className={kelasSegmen}>
        {PILIHAN_PERIODE.map((p) => {
          const ya = p.id === aktif;
          const href = p.id === "semua" ? "/admin/rincian" : `/admin/rincian?periode=${p.id}`;
          return (
            <li key={p.id}>
              <a
                href={href}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  const u = new URL(window.location.href);
                  if (p.id === "semua") u.searchParams.delete("periode");
                  else u.searchParams.set("periode", p.id);
                  window.history.replaceState(null, "", u.pathname + u.search + u.hash);
                }}
                aria-current={ya ? "true" : undefined}
                data-analitik={`Periode ${p.label}`}
                className={kelasButir(ya)}
              >
                {p.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Isi khusus satu periode. Yang tidak aktif disembunyikan (display: none), yang aktif `display: contents` supaya
 * anak langsungnya tetap ikut grid/flex induk seperti sebelum dibungkus. `sebaris` = di dalam teks (<span>).
 */
export function PanelPeriode({ id, sebaris, children }: { id: Periode; sebaris?: boolean; children: ReactNode }) {
  const kelas = usePeriode() === id ? "contents" : "hidden";
  return sebaris ? <span className={kelas}>{children}</span> : <div className={kelas}>{children}</div>;
}

/** Maskot dengan data periode yang sedang dipilih. */
export function MaskotPeriode({ data, tur }: { data: Record<Periode, DataMaskot>; tur?: { nama: string; langkah: IsiTur } }) {
  return <Maskot data={data[usePeriode()]} tur={tur} />;
}

/** Tiga periode di Ringkasan (bawaan 30 hari); pilihan lain ada di halaman Angka lengkap. */
export const PERIODE_RINGKAS = [
  { id: "7", label: "7 hari" },
  { id: "30", label: "30 hari" },
  { id: "tahun", label: "Tahun ini" },
] as const;
export type PeriodeRingkas = (typeof PERIODE_RINGKAS)[number]["id"];

export function RingkasanPeriode({ judul, isi }: { judul: ReactNode; /** Isi tiap periode, sudah dirender server; berpindah tanpa permintaan baru. */ isi: Record<PeriodeRingkas, ReactNode> }) {
  const dari = useSearchParams().get("periode");
  const aktif: PeriodeRingkas = dari === "7" || dari === "tahun" ? dari : "30";
  return (
    <>
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {judul}
        <div role="group" aria-label="Periode angka" className={kelasSegmen}>
          {PERIODE_RINGKAS.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === aktif}
              data-analitik={`Periode ${x.label}`}
              onClick={() => {
                const u = new URL(window.location.href);
                if (x.id === "30") u.searchParams.delete("periode");
                else u.searchParams.set("periode", x.id);
                window.history.replaceState(null, "", u.pathname + u.search + u.hash);
              }}
              className={kelasButir(x.id === aktif)}
            >
              {x.label}
            </button>
          ))}
        </div>
      </header>
      {PERIODE_RINGKAS.map((x) => (
        <div key={x.id} hidden={x.id !== aktif}>
          {isi[x.id]}
        </div>
      ))}
    </>
  );
}
