/**
 * Pesanan website yang belum dibayar (harness jualan). Aplikasi toko mengirim nomor pesanan, link pembayaran, dan batas waktunya
 * (PUT /api/v1/nomor/{id}/pelanggan, isian `tagihan`). Tanpa itu AI hanya punya link halaman produk, jadi pelanggan yang tinggal
 * membayar disuruh memesan ulang dari awal. Tiga bagian:
 *   1. blokTagihan: pesanan mana yang belum dibayar, dan link mana yang harus diberikan.
 *   2. tagihanDibahas: pelanggan sedang mau melanjutkan pesanan yang mana, dikenali di kode.
 *   3. periksaTagihan, tukarLink, pastikanLink: selama link pembayaran berlaku, itulah yang sampai ke pelanggan; sesudah
 *      kedaluwarsa, halaman produk yang tadi ia pilih.
 * Berlaku atau tidaknya dinilai tepat saat menjawab (`kini`), jadi tidak ada yang perlu mengabari bahwa link sudah kedaluwarsa.
 * AI menulis link sebagai kode {{BAYAR_1}} / {{PESAN_1}} yang diganti sistem. Murni fungsi teks (tanpa I/O).
 */
import type { Pelanggaran } from "./pemeriksa";
import { type ProdukLink, BUKAN_PRODUK, CARI_LAIN, MAU_BELI, MINTA_LINK, produkDibahas, tanpaAwalan, tautanProduk } from "./tautan-produk";

export interface Tagihan {
  nomor: string;
  /** Detik epoch pesanan dibuat. */
  waktu: number;
  total: number | null;
  produk: { nama: string; link: string | null }[];
  /** Link pembayaran; null = tidak ada atau tidak bisa dipakai lagi. */
  bayar: string | null;
  /** Detik epoch link pembayaran berakhir. */
  sampai: number;
}

export const MAKS_TAGIHAN = 3;
/** Sisa waktu paling sedikit supaya pelanggan masih sempat membuka dan membayar. */
const SISA_MIN = 300;

const teks = (v: unknown, maks: number): string => (typeof v === "string" ? v.replace(/[\u0000<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, maks) : "");
const angka = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : 0);
const alamat = (v: unknown): string | null => (typeof v === "string" && v.length <= 500 && /^https:\/\/[^\s<>"'()[\]{}]+$/.test(v) && URL.canParse(v) ? v : null);
const daftar = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

export const rapikanTagihan = (v: unknown): Tagihan[] =>
  daftar(v)
    .map((t) => ({
      nomor: teks(t.nomor, 40),
      waktu: angka(t.waktu),
      total: angka(t.total) || null,
      produk: daftar(t.produk).map((p) => ({ nama: teks(p.nama, 160).replace(/^(?:\[[^\]]*\]\s*)+/, "").slice(0, 120), link: alamat(p.link) })).filter((p) => p.nama).slice(0, 8),
      bayar: alamat(t.bayar),
      sampai: angka(t.sampai),
    }))
    .filter((t) => t.nomor && t.waktu)
    .sort((a, b) => b.waktu - a.waktu)
    .slice(0, MAKS_TAGIHAN);

export const bisaDibayar = (t: Tagihan, kini: number): boolean => !!t.bayar && t.sampai - SISA_MIN > kini;
const halaman = (t: Tagihan): string[] => [...new Set(t.produk.map((p) => p.link).filter((l): l is string => !!l))];
/** Link yang benar untuk pesanan ini sekarang: pembayaran selama berlaku, sesudahnya halaman produknya. */
const linkBenar = (t: Tagihan, kini: number): string[] => (bisaDibayar(t, kini) ? [t.bayar!] : halaman(t));
/** Semua alamat yang sah ditulis AI untuk pelanggan ini, untuk sumber pemeriksa tautan. */
export const alamatTagihan = (d: readonly Tagihan[], kini: number): string[] => d.flatMap((t) => [...(bisaDibayar(t, kini) ? [t.bayar!] : []), ...halaman(t)]);

// ---------- Pesan sistem ----------

const jam = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const rupiah = (n: number | null): string => (n === null ? "" : `, Rp${n.toLocaleString("id-ID")}`);
const kodeBenar = (d: readonly Tagihan[], t: Tagihan, kini: number): string => `{{${bisaDibayar(t, kini) ? "BAYAR" : "PESAN"}_${d.indexOf(t) + 1}}}`;

/** `dibahas`: pesanan yang sedang ingin ia lanjutkan (tagihanDibahas), atau null. */
export function blokTagihan(d: readonly Tagihan[], dibahas: Tagihan | null, kini: number): string {
  if (!d.length) return "";
  const baris = d.map((t) => {
    const isi = `- ${t.nomor}${rupiah(t.total)}${t.produk.length ? `: ${t.produk.map((p) => p.nama).join("; ")}` : ""}.`;
    if (bisaDibayar(t, kini)) return `${isi} Link pembayaran MASIH BERLAKU sampai ${jam.format(t.sampai * 1000)} WIB: ${kodeBenar(d, t, kini)}`;
    return `${isi} Link pembayarannya SUDAH KEDALUWARSA.${halaman(t).length ? ` Halaman produknya untuk pesan ulang: ${kodeBenar(d, t, kini)}` : ""}`;
  });
  return `<pesanan_belum_dibayar>
Orang ini sudah memesan di website tetapi belum membayar. Dari catatan toko, pasti benar:
${baris.join("\n")}
Kode seperti {{BAYAR_1}} dan {{PESAN_1}} adalah link. Salin persis; sistem menggantinya dengan alamat asli.
- Ia mau lanjut, setuju, minta link, atau tanya cara bayar: langsung beri link di atas di jawaban itu juga, sebut nomor pesanan dan nominalnya.
- Link pembayaran masih berlaku: beri HANYA link pembayaran itu. JANGAN beri link halaman produk, karena pesanannya sudah ada dan ia tinggal memilih cara bayar (QRIS, virtual account, atau e-wallet).
- Sudah kedaluwarsa: bilang singkat bahwa batas waktu pembayarannya sudah lewat, lalu beri link halaman produk yang tadi ia pilih untuk pesan ulang.
- Lebih dari satu pesanan: pakai yang nomor atau nominalnya disebut di chat; kalau tidak ada, yang paling atas.
- Ia bilang sudah bayar: jangan kirim link lagi dan jangan memastikan uangnya sudah masuk.
- Ia membahas produk lain atau hal lain: jawab itu, jangan menagih.${dibahas ? `\nPesan terakhirnya tentang melanjutkan pesanan ${dibahas.nomor}${linkBenar(dibahas, kini).length ? `. Link untuk jawabanmu sekarang: ${kodeBenar(d, dibahas, kini)}` : ""}` : ""}
</pesanan_belum_dibayar>`;
}

// ---------- Pesanan yang sedang ingin dilanjutkan ----------

const BAYAR = /\b(?:(?:di|mem|pem)?bayar\w*|byr\w*|pelunasan|lunas\w*|transfer|tf|qris|va|virtual\s+account|e-?wallet|lanjut\w*|checkout)\b/i;
const SUDAH_BAYAR = /\b(?:sudah|udah|udh|sdh|dah|telah|habis|barusan|tadi)\b[^.?!\n]{0,20}\b(?:bayar|byr|transfer|tf|lunas)\b|\b(?:bayar|transfer|tf|lunas)\w*\s+(?:sudah|udah|udh|sdh|ya+|kak)?\s*(?:berhasil|sukses|masuk)\b|\bbukti\b/i;
const BATAL = /\b(?:batal\w*|cancel\w*|(?:ga|gak|nggak|ngga|enggak|tidak|tdk|gk)\s+(?:jadi|usah|mau)|nanti|besok|refund|cod)\b/i;
/** Jawaban setuju yang pendek ("gas sekarang", "boleh kak", "iya lanjut"). Hanya berarti bila kita baru membahas pembayarannya. */
const SETUJU = /^\s*(?:ok(?:e|ay|ey)?|gas\w*|mau|deal|boleh|sip|siap|ya+|iya+|iy|yes|yuk|ayo|jadi|silakan|bantu|minta|kirim|mana)\b(?:[\s,.!]+[\p{L}]+){0,5}[\s.!]*$/iu;
const SOAL_BAYAR = /\b(?:pembayaran\w*|bayar\w*|belum\s+selesai|link\s+pembayaran|lanjut\w*\s+(?:pesanan|proses))\b/i;

/**
 * Pesanan belum dibayar yang sedang ingin dilanjutkan pelanggan, atau null bila ia tidak sedang membahas itu. `lalu` = isi chat
 * sebelumnya, TERBARU dulu (termasuk pesan otomatis toko). Nomor pesanan yang paling akhir disebut menang; bila yang terakhir
 * dibahas produk lain, permintaan link-nya memang untuk produk itu.
 */
export function tagihanDibahas<P extends ProdukLink>(d: readonly Tagihan[], pesan: string, lalu: readonly string[], produk: P[]): Tagihan | null {
  if (!d.length || SUDAH_BAYAR.test(pesan) || BATAL.test(pesan)) return null;
  const bernomor = (t: string): Tagihan | undefined => d.find((x) => t.toUpperCase().includes(x.nomor.toUpperCase()));
  const berisi = (p: P[]): Tagihan | undefined => d.find((t) => p.some((x) => { const l = tautanProduk(x); return l ? halaman(t).includes(l) : t.produk.some((y) => y.nama === x.nama); }));
  const disebut = bernomor(pesan);
  if (!disebut) {
    if (CARI_LAIN.test(pesan)) return null;
    const p = produkDibahas(produk, pesan, []);
    if (p.length && !berisi(p)) return null;
  }
  const minta = BAYAR.test(pesan) || (MINTA_LINK.test(pesan) && !BUKAN_PRODUK.test(pesan));
  if (!minta && !MAU_BELI.test(pesan) && !SETUJU.test(pesan)) return null;
  if (disebut) return disebut;
  let soal = false;
  for (const b of lalu.slice(0, 8)) {
    const t = tanpaAwalan(b);
    const ada = bernomor(t);
    if (ada) return ada;
    const p = produkDibahas(produk, t, []);
    if (p.length) return berisi(p) ?? null;
    soal ||= SOAL_BAYAR.test(t) && !/^(?:\[[^\]]*\]\s*)?Pelanggan\b/.test(b);
  }
  return minta || soal ? d[0] : null;
}

// ---------- Jawaban AI ----------

export interface JagaTagihan {
  daftar: readonly Tagihan[];
  /** Hasil tagihanDibahas untuk pesan ini. */
  dibahas: Tagihan | null;
  /** Katalog nomor ini: link halaman produknya dikenali supaya bisa ditukar. */
  produk: readonly ProdukLink[];
  kini: number;
}

const POLA_KODE = /[{[<`%(]*\b(BAYAR|PESAN)[_ -]?(\d)\b[}\]>`%)]*/g;
/** Kode link menjadi alamat asli. Kode pembayaran yang keburu kedaluwarsa menjadi halaman produknya; yang tidak dikenal dibuang. */
export function gantiKodeTagihan(t: string, j: Pick<JagaTagihan, "daftar" | "kini">): string {
  if (!/(?:BAYAR|PESAN)[_ -]?\d/.test(t)) return t;
  return t
    .replace(/\[([^\]\n]+)\]\(\s*(\{{1,2}\s*(?:BAYAR|PESAN)[^)]*?\}{1,2})\s*\)/g, "$1: $2")
    .replace(POLA_KODE, (_, _jenis: string, n: string) => { const x = j.daftar[Number(n) - 1]; return x ? linkBenar(x, j.kini).join("\n") : ""; })
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/[^\S\n]+([.,!?\n]|$)/g, "$1");
}

const POLA_ALAMAT = /https?:\/\/[^\s<>"')\]]+/g;
const samakan = (u: string): string => u.replace(/[.,;!?]+$/, "").replace(/\/+$/, "");
const memuat = (t: string, link: readonly string[]): boolean => { const ada = new Set([...t.matchAll(POLA_ALAMAT)].map((m) => samakan(m[0]))); return link.some((l) => ada.has(samakan(l))); };

/**
 * Link yang keliru ditukar dengan yang benar tanpa memanggil AI lagi. Link pembayaran yang sudah kedaluwarsa (mis. disalin dari
 * chat sebelumnya) selalu ditukar. Link halaman produk hanya bila jawabannya memang tentang pesanan yang sedang dilanjutkan;
 * `paksa` = tulisan ulang pun masih keliru.
 */
export function tukarLink(t: string, j: JagaTagihan, paksa = false): string {
  const mati = new Map(j.daftar.filter((x) => x.bayar && !bisaDibayar(x, j.kini)).map((x) => [samakan(x.bayar!), x]));
  const d = j.dibahas;
  const benar = d ? linkBenar(d, j.kini) : [];
  const milik = new Set((d ? halaman(d) : []).map(samakan));
  const toko = new Set(j.produk.map(tautanProduk).filter((l): l is string => !!l).flatMap((l) => [samakan(l), samakan(new URL(l).origin)]));
  const tentang = !!d && (paksa || t.toUpperCase().includes(d.nomor.toUpperCase()));
  let sudah = memuat(t, benar);
  return t
    .replace(POLA_ALAMAT, (m) => {
      const u = samakan(m);
      const ekor = /[.,;!?]+$/.exec(m)?.[0] ?? "";
      const lama = mati.get(u);
      if (lama) return linkBenar(lama, j.kini).join("\n") + ekor;
      if (!d || !benar.length || benar.some((l) => samakan(l) === u) || !(milik.has(u) || (tentang && toko.has(u)))) return m;
      if (sudah) return "";
      sudah = true;
      return benar.join("\n") + ekor;
    })
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Ia mau melanjutkan pesanannya tetapi draf tidak memberi link yang benar: ditulis ulang sekali. */
export function periksaTagihan(t: string, j: JagaTagihan): Pelanggaran[] {
  const d = j.dibahas;
  const benar = d ? linkBenar(d, j.kini) : [];
  if (!d || !benar.length || memuat(t, benar)) return [];
  const kode = kodeBenar(j.daftar, d, j.kini);
  return [{
    jenis: "belanja",
    kutipan: bisaDibayar(d, j.kini)
      ? `pelanggan mau melanjutkan pesanan ${d.nomor}${rupiah(d.total)} yang belum dibayar, tetapi draf tidak memberi link pembayarannya: ${kode}. Jangan beri link halaman produk`
      : `link pembayaran pesanan ${d.nomor} sudah kedaluwarsa, tetapi draf tidak memberi halaman produknya untuk pesan ulang: ${kode}`,
  }];
}

/** Pengaman terakhir sesudah ditulis ulang: link yang benar pasti ada di jawaban. */
export function pastikanLink(t: string, j: JagaTagihan): string {
  const d = j.dibahas;
  const benar = d ? linkBenar(d, j.kini) : [];
  if (!d || !benar.length || !t) return t;
  const baru = tukarLink(t, j, true);
  return memuat(baru, benar) ? baru : `${baru}\n\n${bisaDibayar(d, j.kini) ? `Link pembayaran pesanan ${d.nomor}` : `Batas waktu pembayaran ${d.nomor} sudah lewat, pesan ulangnya di sini`}:\n${benar.join("\n")}`;
}
