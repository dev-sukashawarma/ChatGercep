"use client";

import { useSyncExternalStore } from "react";

/**
 * Penghubung sidebar dengan halaman nomor (tab-nomor.tsx). Bagian-bagian nomor (chat, informasi usaha, ...) sudah dirender
 * sekaligus di satu halaman, jadi berpindah lewat sidebar cukup mengganti bagian yang tampil: instan, tanpa permintaan
 * baru, dan isian form tidak hilang.
 */

/** Bagian halaman nomor = nilai hash URL (/nomor/3#percakapan). */
export type IdBagian = "percakapan" | "pelanggan" | "knowledge" | "katalog" | "sapaan" | "pengaturan" | "belajar" | "uji-bot" | "followup" | "koneksi";

/** Submenu "Ajari AI". "uji-bot" dibuka dari tombol "Coba tanya AI" di Informasi Usaha. */
export const AJARI = ["knowledge", "katalog", "sapaan", "pengaturan", "belajar"] as const satisfies readonly IdBagian[];
export const diAjari = (x: IdBagian | undefined): boolean => x === "uji-bot" || (AJARI as readonly (string | undefined)[]).includes(x);

export const LABEL_BAGIAN: Record<IdBagian, { id: string; en: string }> = {
  percakapan: { id: "Chat", en: "Chat" },
  pelanggan: { id: "Pelanggan", en: "Customers" },
  knowledge: { id: "Informasi Usaha", en: "Business Info" },
  katalog: { id: "Katalog produk", en: "Product catalog" },
  sapaan: { id: "Sapaan pertama", en: "First greeting" },
  pengaturan: { id: "Cara menjawab", en: "How it replies" },
  belajar: { id: "Belajar dari Anda", en: "Learns from you" },
  "uji-bot": { id: "Coba tanya AI", en: "Try the AI" },
  followup: { id: "Follow-up", en: "Follow-up" },
  koneksi: { id: "Pengaturan", en: "Settings" },
};

/** Nilai data-tur di dalam tiap bagian: tur panduan menyorot menunya selama bagian itu belum terbuka. */
export const TUR_BAGIAN: Partial<Record<IdBagian, string[]>> = {
  percakapan: ["histori"],
  pelanggan: ["periode-nomor", "stat-periode", "funnel-tahap", "funnel-kontak", "funnel-ekspor"],
  knowledge: ["knowledge"],
  katalog: ["katalog-pintar-materi", "salin-katalog", "salin-katalog-satu"],
  sapaan: ["katalog-pintar-sapaan", "katalog-pintar-telegram"],
  pengaturan: ["pengaturan"],
  belajar: ["belajar-saklar", "belajar-paham", "belajar-gaya"],
  "uji-bot": ["uji"],
  koneksi: ["koneksi", "saklar-bot"],
};
export const turUntuk = (id: readonly IdBagian[]): string | undefined => id.flatMap((x) => TUR_BAGIAN[x] ?? []).join(" ") || undefined;

export interface HalamanNomor {
  id: number;
  nama: string;
  aktif: IdBagian;
  /** Bagian yang ada di halaman ini (Chat tidak ada bila staf membuka nomor pengguna lain). */
  ada: IdBagian[];
}

let kini: HalamanNomor | null = null;
const pendengar = new Set<() => void>();
const langganan = (f: () => void) => {
  pendengar.add(f);
  return () => void pendengar.delete(f);
};

/** Dipanggil halaman nomor setiap bagiannya berganti; null saat halamannya ditinggalkan. */
export function catatHalamanNomor(h: HalamanNomor | null): void {
  kini = h;
  for (const f of pendengar) f();
}

/** Halaman nomor yang sedang terbuka, atau null di halaman lain. */
export function useHalamanNomor(): HalamanNomor | null {
  return useSyncExternalStore(langganan, () => kini, () => null);
}

/** Buka satu bagian dari komponen lain di halaman nomor (sidebar, kartu "Langkah memulai", ...). */
export function bukaBagian(id: IdBagian): void {
  window.dispatchEvent(new CustomEvent("nomor:tab", { detail: id }));
}

let dipilih = 0;

/** Nomor yang dipilih di sidebar berlaku untuk Beranda dan semua menu; diingat per peramban (dibaca server: lib/nomor-pilihan.ts). */
export function ingatNomor(id: number): void {
  document.cookie = `cg_nomor=${id}; path=/; max-age=31536000; samesite=lax`;
  if (dipilih === id) return;
  dipilih = id;
  for (const f of pendengar) f();
}

/** Pilihan terakhir di tab ini (0 = belum memilih): kerangka tidak dirender ulang saat pindah halaman, jadi nilai dari server bisa tertinggal. */
export function useNomorDipilih(): number {
  return useSyncExternalStore(langganan, () => dipilih, () => 0);
}
