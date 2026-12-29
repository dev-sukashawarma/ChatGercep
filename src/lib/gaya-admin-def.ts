/**
 * Gaya bahasa admin (bagian murni teks, tanpa I/O): menyaring balasan admin yang pantas ditiru, mengukur kebiasaan
 * mengetiknya, dan menyusunnya menjadi blok <gaya_admin> untuk pesan sistem. Pengambilan data & AI ada di gaya-admin.ts.
 */
import { periksaJawaban } from "./pemeriksa";

export interface ContohGaya {
  /** Id pesan_chat balasan admin ini. */
  id: number;
  /** Pesan pelanggan yang dijawab; boleh kosong. */
  tanya: string;
  jawab: string;
}
export interface AngkaGaya {
  /** Panjang balasan yang khas (median karakter). */
  panjang: number;
  /** Bagian balasan (0-1): diawali huruf kecil, diakhiri titik, memakai emoji, memanjangkan huruf ("yaa", "kakk"). */
  hurufKecil: number;
  titik: number;
  emoji: number;
  panjangkan: number;
  /** Emoji yang paling sering dipakai, terbanyak dulu. */
  emojiKhas: string[];
}
export interface GayaAdmin {
  versi: 1;
  /** Detik epoch terakhir dipelajari. */
  pada: number;
  /** Jumlah balasan admin di nomor ini saat dipelajari (penentu kapan belajar lagi). */
  total: number;
  /** Balasan ke pelanggan yang dipakai sebagai bahan. */
  bahan: number;
  arahan: string[];
  kata: string[];
  angka: AngkaGaya | null;
  contoh: ContohGaya[];
}

export const MIN_BAHAN = 5;

/** Kata yang tidak pernah boleh ditiru ke pelanggan, walau admin memakainya di chat pribadi. */
const KASAR = /(?<!\p{L})(?:l[uo]+|g[uw]+[ea]*|gue+|anj+[a-z]*|anjing|bjir+|anjir+|bgst|bangsat|bego|goblo[kg]|tolol|t[ae]i+k?|kontol|memek|ngentot|asu|jancu?ok|kampret|sialan|rese+k?|babi|kunyuk|setan|brengsek)(?!\p{L})/iu;
/** Isi milik satu orang atau cepat usang: tidak masuk contoh gaya. */
const PRIBADI = /https?:\/\/|www\.|[\w.+-]+@[\w-]+\.|\d[\d .-]{4,}|\brp\.? ?\d|\b\d+ ?(?:rb|ribu|jt|juta|k)\b|voucher|kupon|password|sandi|rekening|\bresi\b.*\d/iu;
const MEDIA = /\[(?:Lampiran media|Foto|Unsupported|Pesan suara)[^\]]*\]/gi;
export const bersihMedia = (t: string): string => t.replace(MEDIA, " ").replace(/\s+/g, " ").trim();

/** Balasan admin yang aman dijadikan contoh: tanpa kata kasar, data pribadi, maupun janji yang tidak bisa ditepati AI. */
export function layakDitiru(teks: string): boolean {
  const t = bersihMedia(teks);
  if (t.length < 6 || t.length > 260 || !/\p{L}{2}/u.test(t)) return false;
  return !KASAR.test(t) && !PRIBADI.test(t) && !periksaJawaban(t, t).length;
}
export const adaKasar = (t: string): boolean => KASAR.test(t);

const rapat = (t: string): string => t.toLowerCase().normalize("NFKD").replace(/[^\p{L}]/gu, "").replace(/(.)\1+/gu, "$1");
/** Kata sapaan & kata biasa yang boleh sama dengan nama orang tanpa ikut terbuang. */
const BUKAN_NAMA = new Set(["kak", "kaka", "kakak", "mas", "mbak", "bang", "pak", "ibu", "bapak", "admin", "clorismen", "toko", "official"].map(rapat));
/** Buang nama pelanggan dari contoh ("kak yusuppp" -> "kak"), supaya AI tidak memanggil orang lain dengan nama itu. */
export function buangNama(teks: string, nama: string | null | undefined): string {
  const bagian = (nama ?? "").split(/[^\p{L}]+/u).map(rapat).filter((n) => n.length >= 3 && !BUKAN_NAMA.has(n));
  const setelahSapaan = /((?<!\p{L})(?:ka+k*a*k*|mas|mba+k*|ba+ng|pa+k|bu+|om)\s+)(\p{L}{3,})/giu;
  const cocok = (kata: string): boolean => {
    const k = rapat(kata);
    return k.length >= 3 && bagian.some((n) => n === k || (n.startsWith(k) && k.length >= 3) || (k.startsWith(n) && k.length - n.length <= 2));
  };
  // Kata persis sesudah sapaan yang berhuruf besar juga nama ("Kak Rudi").
  const t = teks.replace(setelahSapaan, (s, sapa: string, kata: string) => (cocok(kata) || /^\p{Lu}\p{Ll}/u.test(kata) ? sapa.trimEnd() : s));
  return t.replace(/\p{L}+/gu, (k) => (cocok(k) ? "" : k)).replace(/ +([,.!?])/g, "$1").replace(/ {2,}/g, " ").trim();
}

const EMOJI = /\p{Extended_Pictographic}/gu;
export function ukurGaya(balasan: string[]): AngkaGaya | null {
  const d = balasan.map(bersihMedia).filter(Boolean);
  if (!d.length) return null;
  const bagi = (uji: (t: string) => boolean): number => Math.round((d.filter(uji).length / d.length) * 100) / 100;
  const hitung = new Map<string, number>();
  for (const t of d) for (const e of new Set(t.match(EMOJI) ?? [])) hitung.set(e, (hitung.get(e) ?? 0) + 1);
  const panjang = d.map((t) => t.length).sort((a, b) => a - b);
  return {
    panjang: panjang[Math.floor(panjang.length / 2)],
    hurufKecil: bagi((t) => /^\P{L}*\p{Ll}/u.test(t)),
    titik: bagi((t) => /[^.]\.$/.test(t)),
    emoji: bagi((t) => /\p{Extended_Pictographic}/u.test(t)),
    panjangkan: bagi((t) => /(\p{L})\1(?!\p{L})|(\p{L})\2\2/u.test(t)),
    emojiKhas: [...hitung].sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]),
  };
}

function kebiasaan(a: AngkaGaya): string[] {
  const k = [`Panjang balasan biasanya sekitar ${a.panjang} karakter. Jawab sependek itu bila cukup; lebih panjang hanya bila memang perlu menjelaskan.`];
  if (a.hurufKecil >= 0.6) k.push("Kalimat hampir selalu diawali huruf kecil (nama produk dan nama orang tetap berhuruf besar).");
  if (a.titik <= 0.2) k.push("Hampir tidak pernah menutup pesan dengan tanda titik.");
  if (a.panjangkan >= 0.4) k.push('Sering memanjangkan huruf di akhir kata ("yaa", "kakk"). Lakukan di satu atau dua kata per balasan, bukan di semua kata.');
  if (a.emoji <= 0.15) k.push("Jarang memakai emoji: kebanyakan balasanmu tanpa emoji.");
  else k.push(`Emoji dipakai di sekitar ${Math.round(a.emoji * 100)}% balasan${a.emojiKhas.length ? `, biasanya ${a.emojiKhas.join(" ")}` : ""}. Balasan lain tanpa emoji.`);
  return k;
}

/** Blok pesan sistem. `contoh` = yang paling mirip dengan pesan pelanggan sekarang (gaya-admin.pilihContoh). */
export function blokGayaAdmin(g: GayaAdmin, contoh: ContohGaya[]): string {
  const baris = [...(g.angka ? kebiasaan(g.angka) : []), ...g.arahan, ...(g.kata.length ? [`Kata yang khas: ${g.kata.join(", ")}.`] : [])];
  return `<gaya_admin>
Begini admin asli nomor ini mengetik ke pelanggannya, dipelajari dari ${g.bahan} balasannya sendiri. Tulis balasanmu seolah diketik orang yang sama: sapaan, ejaan, panjang kalimat, dan semangatnya. Bila berbeda dengan <gaya_ngobrol>, ikuti blok ini.
${baris.map((b) => `- ${b}`).join("\n")}
Contoh balasan aslinya:
${contoh.map((c) => `${c.tanya ? `Pelanggan: ${c.tanya}\n` : ""}Admin: ${c.jawab}`).join("\n---\n")}
Batasnya:
- Yang ditiru cara bicaranya, BUKAN isinya. Fakta, status pesanan, nama, dan janji di contoh milik pelanggan lain.
- Nama produk, harga, dan link ditulis persis seperti di sumbernya.
- Pelanggan sedang marah atau kecewa: tetap akrab tapi tenang, tanpa candaan dan tanpa "hihi".
- Jangan menempelkan ciri khas ini di setiap kalimat sampai terasa dibuat-buat. Jangan memakai kata kasar.
</gaya_admin>`;
}

/** Jawaban AI perangkum gaya; null bila bukan JSON yang dikenal. */
export function uraiPelajaranGaya(teks: string): { internal: Set<string>; pelanggan: Set<string>; contoh: number[]; arahan: string[]; kata: string[] } | null {
  const a = teks.indexOf("{");
  const z = teks.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try {
    const j = JSON.parse(teks.slice(a, z + 1)) as Record<string, unknown>;
    const chat = Object.entries((j.chat ?? {}) as Record<string, unknown>);
    if (!chat.length) return null;
    const daftar = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean) : []);
    const aman = (t: string): boolean => !KASAR.test(t) && !PRIBADI.test(t) && !/[<>]/.test(t);
    return {
      internal: new Set(chat.filter((c) => c[1] === "internal").map((c) => c[0])),
      pelanggan: new Set(chat.filter((c) => c[1] === "pelanggan").map((c) => c[0])),
      contoh: (Array.isArray(j.contoh) ? j.contoh : []).map((x) => Number(String(x).replace(/\D/g, ""))).filter((x) => x > 0),
      arahan: daftar(j.arahan).filter((t) => t.length <= 180 && aman(t)).slice(0, 7),
      kata: daftar(j.kata).filter((t) => t.length <= 24 && aman(t)),
    };
  } catch {
    return null;
  }
}
