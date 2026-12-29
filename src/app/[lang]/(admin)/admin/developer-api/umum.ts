import type { StatusAplikasi } from "@/lib/api-def";

/** Label status gaya panel; warnanya per nada. */
export const kelasLabel = "t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 whitespace-nowrap";
export const WARNA_LABEL = {
  hijau: "bg-accent-soft text-accent-hover",
  kuning: "bg-kunyit-soft text-kunyit-tua",
  merah: "bg-danger-soft text-danger",
  abu: "bg-subtle text-muted",
} as const;
export const labelNada = (nada: keyof typeof WARNA_LABEL): string => `${kelasLabel} ${WARNA_LABEL[nada]}`;

/** Warna pil status aplikasi di panel (dipakai daftar & detail). */
export const NADA_STATUS: Record<StatusAplikasi, "hijau" | "kuning" | "merah" | "abu"> = {
  menunggu: "kuning",
  disetujui: "hijau",
  ditolak: "merah",
  ditangguhkan: "kuning",
  dicabut: "merah",
};
