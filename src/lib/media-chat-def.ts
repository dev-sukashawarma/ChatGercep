/** Media di histori chat: tipe & pembantu murni (dipakai server, API v1, dan tampilan chat). */

export type JenisMedia = "foto" | "video" | "suara" | "audio" | "dokumen" | "stiker";
export const JENIS_MEDIA: readonly JenisMedia[] = ["foto", "video", "suara", "audio", "dokumen", "stiker"];

/** Media sebuah pesan seperti yang dikirim ke tampilan chat & API. Isinya diambil terpisah lewat id. */
export interface ItemMedia {
  id: number;
  jenis: JenisMedia;
  mime: string;
  nama: string | null;
  ukuran: number | null;
  /** Lama video / suara (detik). */
  detik: number | null;
  lebar: number | null;
  tinggi: number | null;
  /** Ada gambar pratinjau kecil dari WhatsApp. */
  mini: boolean;
  /** Bisa dibuka: berkasnya tersimpan, atau masih bisa diambil dari WhatsApp. */
  ada: boolean;
}

/** Berkas yang lebih besar dari ini tidak diambil (batas kirim dokumen kita juga 100 MB). */
export const MAKS_MEDIA_BYTE = 100 * 1024 * 1024;

/**
 * Jenis berkas yang aman ditampilkan di halaman kita. Selain ini (mis. HTML atau SVG kiriman orang tak dikenal) selalu
 * diunduh sebagai berkas, tidak pernah dijalankan di domain dashboard.
 */
const MIME_TAMPIL = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/3gpp", "video/webm", "video/quicktime", "application/pdf"]);
export const mimeTampil = (mime: string): boolean => MIME_TAMPIL.has(mime) || /^audio\/[a-z0-9.+-]+$/.test(mime);

/** "image/jpeg; codecs=…" -> "image/jpeg"; yang tidak sah menjadi application/octet-stream. */
export function rapikanMime(v: string | null | undefined, bawaan = "application/octet-stream"): string {
  const m = (v ?? "").split(";")[0].trim().toLowerCase();
  return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(m) && m.length <= 120 ? m : bawaan;
}

export function teksUkuran(b: number | null): string {
  if (!b) return "";
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / 1024 / 1024).toFixed(1).replace(".0", "")} MB`;
}

export const teksDurasi = (detik: number | null): string => (detik ? `${Math.floor(detik / 60)}:${String(Math.round(detik % 60)).padStart(2, "0")}` : "");

/** Baris keterangan media di teks histori ("[Foto]", "[Dokumen "menu.pdf"]"); tidak perlu diulang bila medianya tampil. */
const LABEL = /(^|\n)\[(Foto|Video|Stiker|Pesan suara|Rekaman audio|Audio|Lampiran media|Dokumen(?: "[^\n]*")?)\]\s*$/;
export const tanpaLabelMedia = (teks: string): string => teks.replace(LABEL, "").trim();
