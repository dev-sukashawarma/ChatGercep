import type { T } from "@/lib/bahasa";
import type { StatusSesiWa } from "@/lib/types";

/** Kata dan warna status sambungan WhatsApp sebuah nomor (sidebar, daftar nomor di Beranda). */
export function teksStatus(s: StatusSesiWa | undefined, t: T): string {
  if (!s) return t("Memeriksa WhatsApp", "Checking WhatsApp");
  if (s === "WORKING") return t("WhatsApp terhubung", "WhatsApp connected");
  if (s === "SCAN_QR_CODE") return t("Menunggu scan QR", "Waiting for QR scan");
  if (s === "STARTING") return t("Menyiapkan", "Starting up");
  if (s === "FAILED") return t("Perlu dimulai ulang", "Needs a restart");
  return t("Belum terhubung", "Not connected");
}
export const warnaTitik = (s: StatusSesiWa | undefined): string => (!s ? "bg-line-strong" : s === "WORKING" ? "bg-merek" : s === "SCAN_QR_CODE" || s === "STARTING" ? "bg-kunyit" : "bg-sambal");
export const warnaStatus = (s: StatusSesiWa | undefined): string => (!s ? "text-muted" : s === "WORKING" ? "text-accent-hover" : s === "SCAN_QR_CODE" || s === "STARTING" ? "text-warning" : "text-danger");
