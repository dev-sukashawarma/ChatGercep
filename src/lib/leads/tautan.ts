/**
 * Tautan pribadi tiap lead: tombol di pesan pembuka = chatgercep.com/l/{pembuka}-{kode}. proxy.ts menyimpan kodenya di
 * cookie lalu mengalihkan ke landing page, sehingga kunjungan, pendaftaran, dan pembayaran bisa ditelusuri ke lead-nya.
 * Murni tanpa I/O: dipakai proxy, server, dan uji. Kode acak (bukan id), jadi tidak bisa ditebak atau diurutkan.
 */
export const COOKIE_LEAD = "cg_lead";
/** Sama dengan cookie asal iklan: jarak wajar antara membuka tautan dan mendaftar. */
export const UMUR_COOKIE_LEAD = 30 * 24 * 60 * 60;
const PANJANG_KODE = 10;

export const kodeLeadSah = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9]{10}$/.test(v);

/** Isi {{1}} pada tombol template: "contoh-Ab3kd9XqZ1". */
export const isiTombolLead = (pembuka: string, kode: string): string => `${pembuka}-${kode}`;

/** "/l/contoh-Ab3kd9XqZ1" -> kode & halaman tujuan; tautan rusak tetap diarahkan ke landing page (kode null). */
export function uraiTautanLead(pathname: string): { kode: string | null; tujuan: string } | null {
  if (!pathname.startsWith("/l/")) return null;
  const c = /^\/l\/(contoh|ramai|biaya|pengingat)-([A-Za-z0-9]{10})\/?$/.exec(pathname);
  if (!c) return { kode: null, tujuan: "/" };
  return { kode: c[2], tujuan: `/?utm_source=whatsapp&utm_medium=leads&utm_campaign=${c[1]}` };
}

const HURUF = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
export function kodeLeadBaru(): string {
  let s = "";
  // Byte di atas kelipatan terakhir dibuang supaya sebaran hurufnya rata.
  const batas = 256 - (256 % HURUF.length);
  while (s.length < PANJANG_KODE) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < batas && s.length < PANJANG_KODE) s += HURUF[b % HURUF.length];
  return s;
}
