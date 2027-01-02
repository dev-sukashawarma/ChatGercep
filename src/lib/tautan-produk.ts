import type { Pelanggaran } from "./pemeriksa";

/**
 * Link halaman produk & produk yang sedang dibahas (harness jualan). Tiga pengaman supaya AI menutup penjualan dengan
 * benar, apa pun modelnya:
 *   1. Link ditulis AI sebagai kode {{LINK_P12}}, lalu diganti sistem dengan alamat aslinya: tidak ada link salah ketik.
 *   2. produkDibahas: produk yang terakhir ditawarkan/disebut di chat dikenali di kode dan diberitahukan ke AI, jadi
 *      "mana linknya" / "mau yang itu" tidak meleset ke produk lain dengan harga berbeda.
 *   3. periksaBelanja: jawaban yang hanya memberi beranda website, atau mengganti produk & harga yang sedang dibahas,
 *      ditolak dan ditulis ulang; rapikanBeranda membetulkan sisanya tanpa memanggil AI.
 * Link produk = baris "Link: https://…" (atau "Link beli: …") di keterangan produk. Produk tanpa link tidak berubah.
 * Murni fungsi teks (tanpa I/O).
 */

export interface ProdukLink {
  id: number;
  nama: string;
  harga: number | null;
  deskripsi: string;
  tersedia: boolean;
}

const POLA_LINK = /\b(?:link|tautan|url)(?:\s+(?:beli|produk|order|pesan|pembelian|checkout|website))?\s*:\s*(https?:\/\/[^\s<>"')\]]+)/i;

/** Alamat halaman produk dari keterangannya, atau null (juga bila alamatnya belum lengkap, mis. "Link: https://..."). */
export function tautanProduk(p: Pick<ProdukLink, "deskripsi">): string | null {
  const u = POLA_LINK.exec(p.deskripsi)?.[1].replace(/[.,;!?]+$/, "");
  return u && URL.canParse(u) ? u : null;
}

/** Keterangan tanpa bagian link-nya (link ditampilkan terpisah sebagai kode). */
export const tanpaTautan = (deskripsi: string): string => deskripsi.replace(POLA_LINK, "").replace(/^[\s.|/·-]+/, "").trim();

export const kodeTautan = (id: number): string => `{{LINK_P${id}}}`;
/** Longgar: model kadang menulis satu kurung, kurung siku, `{%LINK_P1%}`, tanpa kurung, tanpa huruf P, atau beberapa kode sekaligus. */
const POLA_KODE = /\{+[^\p{L}\p{N}{}\n]*LINK([^{}\n]*)\}+|\[\s*LINK[\s_-]*(P?\d+)\s*\]|[<%`]*\bLINK[_-]P(\d+)\b[>%`]*/giu;

/** Ganti kode link dengan alamat aslinya. Kode yang tidak dikenal dibuang (tidak pernah sampai ke pelanggan). */
export function gantiKodeTautan(teks: string, produk: ProdukLink[]): string {
  if (!/LINK[\s_-]*P?\d|[{[][^\p{L}\p{N}\n]*LINK/iu.test(teks)) return teks;
  const per = new Map(produk.map((p) => [p.id, tautanProduk(p)]));
  return teks
    // Format tautan markdown "[beli di sini]({{LINK_P1}})" tidak terbaca di WhatsApp: sisakan teks + alamatnya.
    .replace(/\[([^\]\n]+)\]\(\s*(\{{1,2}\s*LINK[^)]*?\}{1,2})\s*\)/gi, "$1: $2")
    .replace(POLA_KODE, (_, a?: string, b?: string, c?: string) => [...(a ?? b ?? c ?? "").matchAll(/\d+/g)].map((m) => per.get(Number(m[0]))).filter(Boolean).join(" dan "))
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/[^\S\n]+([.,!?\n]|$)/g, "$1");
}

/**
 * Buang kode internal yang ikut tertulis di jawaban: kurung kosong "{{}}", "{%...%}", dan kode produk ("*P125*", "[P12]").
 * Dipanggil SETELAH tag kirim produk diambil, karena tag itu memakai kode yang sama. Hanya kode produk yang memang ada di
 * katalog, dan tidak bila nama produknya sendiri memuat tulisan itu ("Kursi P12").
 */
export function buangKodeInternal(teks: string, produk: Pick<ProdukLink, "id" | "nama">[]): string {
  const nama = produk.map((p) => p.nama).join(" ");
  const kode = new Set(produk.map((p) => String(p.id)).filter((id) => !new RegExp(`\\bP${id}\\b`).test(nama)));
  const buang = (utuh: string, id: string): string => (kode.has(id) ? "" : utuh);
  const hasil = teks
    .replace(/\{\{[^{}\n]{0,40}\}\}|\{%[^{}\n]{0,40}%\}/g, "")
    .replace(/[^\S\n]*(?:\*\[P(\d{1,9})\]\*|\[P(\d{1,9})\]|\(P(\d{1,9})\)|\*P(\d{1,9})\*|_P(\d{1,9})_|`P(\d{1,9})`)/g, (u, ...x) => buang(u, x.slice(0, 6).find(Boolean)))
    // Tanpa kurung hanya kode dua angka ke atas; bagian dari alamat, kode lain, atau ukuran tidak disentuh.
    .replace(/(?<![\w/.#-])P(\d{2,9})(?![\w/-]|[.,]\d)/g, buang);
  if (hasil === teks) return teks;
  return hasil
    .replace(/\([\s,]*\)|\[[\s,]*\]/g, "")
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/[^\S\n]+([.,!?\n]|$)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------- Produk yang sedang dibahas ----------

const kata = (t: string): string[] =>
  t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const hargaDalam = (t: string): Set<number> => {
  const s = new Set<number>();
  for (const m of t.matchAll(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+)|(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)\b/gi)) {
    if (m[1]) s.add(Number(m[1].replace(/[.,]/g, "")));
    else s.add(Math.round(Number(m[2].replace(",", ".")) * (/^j/i.test(m[3]) ? 1e6 : 1e3)));
  }
  return s;
};

interface Indeks<P extends ProdukLink> {
  p: P;
  /** Kata nama yang membedakan (tanpa kata yang ada di hampir semua produk, mis. merek). */
  inti: string[];
  utuh: string;
  link: string | null;
}

function indeks<P extends ProdukLink>(produk: P[]): Indeks<P>[] {
  const n = new Map<string, number>();
  const perKata = produk.map((p) => [...new Set(kata(p.nama))]);
  for (const k of perKata.flat()) n.set(k, (n.get(k) ?? 0) + 1);
  const umum = Math.max(3, produk.length * 0.6);
  return produk.map((p, i) => ({ p, inti: perKata[i].filter((k) => (n.get(k) ?? 0) < umum), utuh: kata(p.nama).join(" "), link: tautanProduk(p) }));
}

/** Produk yang disebut di satu teks, dengan kecocokan terkuat saja (link > nama utuh > kata nama + harga). */
function disebut<P extends ProdukLink>(teks: string, daftar: Indeks<P>[]): P[] {
  const k = new Set(kata(teks.replace(/https?:\/\/\S+/g, " ")));
  const rata = ` ${kata(teks).join(" ")} `;
  const harga = hargaDalam(teks);
  const alamat = new Set([...teks.matchAll(/https?:\/\/[^\s<>"')\]]+/g)].map((m) => m[0].replace(/[.,;!?]+$/, "")));
  let puncak = 0;
  let hasil: P[] = [];
  for (const d of daftar) {
    let nilai = 0;
    const cocok = d.inti.length ? d.inti.filter((x) => k.has(x)).length / d.inti.length : 0;
    const samaHarga = d.p.harga !== null && harga.has(d.p.harga);
    if (d.link && alamat.has(d.link)) nilai = 10;
    else if (d.utuh.length >= 6 && rata.includes(` ${d.utuh} `)) nilai = 5 + (samaHarga ? 2 : 0) + Math.min(1, d.utuh.length / 200);
    else if (samaHarga && cocok >= 0.6 && d.inti.length >= 2) nilai = 4 + cocok;
    else if (cocok >= 0.99 && d.inti.length >= 2) nilai = 3;
    if (!nilai) continue;
    if (nilai > puncak + 0.001) {
      puncak = nilai;
      hasil = [d.p];
    } else if (Math.abs(nilai - puncak) <= 0.001) hasil.push(d.p);
  }
  return hasil;
}

/** Awalan baris riwayat ("[22 Des 15.19] Kamu (AI): …") tidak ikut dinilai. */
export const tanpaAwalan = (t: string): string => t.replace(/^\[[^\]]{0,40}\]\s*/, "").replace(/^(?:Pelanggan|Kamu \(AI\)|Pemilik nomor)[^:]{0,20}:\s*/, "");

/**
 * Produk yang sedang dibahas: disebut di pesan pelanggan sekarang, kalau tidak ada di pesan terbaru sebelumnya (paling
 * jauh 8 pesan). `lalu` = isi chat sebelumnya, TERBARU dulu. Paling banyak 3; lebih dari itu dianggap belum jelas.
 */
export function produkDibahas<P extends ProdukLink>(produk: P[], pesan: string, lalu: string[]): P[] {
  if (!produk.length) return [];
  const daftar = indeks(produk);
  const kini = disebut(pesan, daftar);
  if (kini.length) return kini.length <= 3 ? kini : [];
  for (const t of lalu.slice(0, 8).map(tanpaAwalan)) {
    const ada = disebut(t, daftar);
    if (ada.length) return ada.length <= 3 && !pindahProduk(pesan, ada, daftar) ? ada : [];
  }
  return [];
}

export const CARI_LAIN = /\b(?:lain(?:nya)?|selain|ganti|bukan|alternatif|(?:lebih|paling|ter)\s?-?(?:murah|mahal|bagus|kecil|besar|hemat)|murahan)\b/i;

/**
 * Pelanggan beralih dari produk yang tadi dibahas walau namanya tidak lengkap: "mau yang serum aja", "yang 149rb", "ada yang
 * lebih murah?", "yang isi 2". Produk lama tidak dipaksakan; AI memilih sendiri dari katalog.
 */
function pindahProduk<P extends ProdukLink>(pesan: string, dibahas: P[], daftar: Indeks<P>[]): boolean {
  if (CARI_LAIN.test(pesan)) return true;
  const harga = hargaDalam(pesan);
  if (harga.size && !dibahas.some((p) => p.harga !== null && harga.has(p.harga))) return true;
  const milik = new Set(dibahas.flatMap((p) => kata(p.nama)));
  const adaVarian = [...milik].some((k) => /^\d/.test(k));
  const lain = new Set(daftar.flatMap((d) => d.inti).filter((k) => !milik.has(k) && (/^\d/.test(k) ? adaVarian : k.length >= 4)));
  return kata(pesan).some((k) => lain.has(k));
}

/**
 * Produk yang dibahas untuk satu balasan, atau undefined bila tidak ada satu pun produk yang punya link: nomor seperti itu
 * tidak berubah sama sekali (tanpa kode link, tanpa blok produk_dibahas, tanpa pemeriksa belanja).
 */
export const fokusBelanja = <P extends ProdukLink>(produk: P[], pesan: string, lalu: string[]): P[] | undefined =>
  produk.some((p) => p.tersedia && tautanProduk(p)) ? produkDibahas(produk, pesan, lalu) : undefined;

const rupiah = (n: number | null): string => (n === null ? "harga tanya admin" : `Rp${n.toLocaleString("id-ID")}`);

/** Blok pesan sistem: produk yang sedang dibahas, supaya pesan pendek ("mana linknya") merujuk ke produk yang benar. */
export function blokDibahas(fokus: ProdukLink[]): string {
  if (!fokus.length) return "";
  const baris = fokus.map((p) => `- [P${p.id}] ${p.nama}, ${rupiah(p.harga)}${p.tersedia ? "" : ", HABIS"}${tautanProduk(p) ? `, link: ${kodeTautan(p.id)}` : ""}`);
  return `<produk_dibahas>
Produk yang terakhir dibahas di chat ini:
${baris.join("\n")}
${
  fokus.length === 1
    ? 'Pesan seperti "mau", "yang itu", "mana linknya", "mau beli", "berapa" merujuk ke produk ini. Sebut nama dan harganya persis seperti di atas. Jangan menggantinya dengan produk, varian, atau harga lain kecuali pelanggan memintanya.'
    : 'Bila pelanggan bilang "mau" / "mana linknya" tanpa menyebut yang mana, beri link masing-masing dengan nama dan harganya, atau tanya singkat pilih yang mana.'
}
</produk_dibahas>`;
}

export const ATURAN_LINK_PRODUK = `LINK PRODUK: kode seperti {{LINK_P12}} adalah link halaman produk itu. Salin kodenya persis di jawabanmu; sistem menggantinya dengan alamat asli.
- Pelanggan minta link, mau beli/pesan, tanya cara atau tempat beli, atau setuju dengan tawaranmu: langsung beri link produk yang dimaksud di jawaban itu juga, bersama nama dan harganya. Jangan cuma memberi alamat beranda website dan jangan menyuruh mencari sendiri.
- Merekomendasikan produk tertentu: sertakan link-nya (paling banyak 2 link per jawaban).
- Belum jelas produk mana: tanya singkat sambil menyebut paling banyak 2 pilihan. Produk tanpa kode link: baru arahkan ke website.`;

// ---------- Pemeriksa ----------

export interface Belanja {
  produk: ProdukLink[];
  fokus: ProdukLink[];
  /** Pesan pelanggan yang sedang dijawab. */
  pesan: string;
}

const KATA_BELI = "(?:beli|pesan|pesen|order|checkout|co)(?:nya)?";
export const MINTA_LINK = new RegExp(
  String.raw`\b(?:link|tautan|url)(?:nya|\s?ny)?\b|\b${KATA_BELI}\s+(?:(?:di|ke|lewat|lwt)\s*)?(?:mana|gimana|gmn|gmna|bagaimana)\b|\b(?:di\s*mana|dimana|dmn|gimana|gmn|gmna|bagaimana|cara)\s+(?:cara(?:nya)?\s+)?${KATA_BELI}\b`,
  "i"
);
/** Yang diminta link-nya bukan produk: "link member area", "link ig", "link cek resi". */
export const BUKAN_PRODUK = /\b(?:member|akun|login|password|resi|lacak|paket(?:nya)?\s+(?:saya|aku)|shopee|tik\s?tok|tokopedia|lazada|ig|instagram|grup|group|maps|lokasi|alamat|konsultasi|e-?book|panduan)\b/i;
export const MAU_BELI = new RegExp(
  String.raw`\b(?:mau|jadi|pengen|pingin|ingin|langsung|fix|deal|gas|gaskeun|oke|ok)\b[^?\n]{0,30}\b${KATA_BELI}\b|\b(?:mau|ambil|gas|oke|ok|fix)\b[\s,]*(?:deh\s+|aja\s+)?(?:yg|yang)?\s*(?:itu|ini|tadi)\b|^\s*(?:ok(?:e|ay)?|gas|mau|deal|boleh|sip)(?:[\s,!.]+(?:kak|min|mau|dong|deh|gas|ambil))*[\s!.]*$`,
  "i"
);

/** Alamat beranda yang berdiri sendiri: "https://toko.id", "https://toko.id/", "toko.id" (bukan "toko.id/member"). */
const polaBeranda = (asal: string): RegExp => new RegExp(`(?<![\\w@/.-])(?:https?:\\/\\/)?(?:www\\.)?${new URL(asal).host.replace(/\./g, "\\.")}\\/?(?![\\w/-]|\\.\\w)`, "gi");

/** Pelanggaran khusus jualan. Hanya bila produk yang dibahas jelas (satu) dan punya link. */
export function periksaBelanja(teks: string, b: Belanja): Pelanggaran[] {
  const f = b.fokus.length === 1 ? b.fokus[0] : null;
  const link = f && tautanProduk(f);
  if (!f || !link || !f.tersedia) return [];
  const minta = MINTA_LINK.test(b.pesan);
  if (!minta && !MAU_BELI.test(b.pesan)) return [];
  const hasil: Pelanggaran[] = [];
  const harga = hargaDalam(teks);
  const lain = f.harga !== null && !harga.has(f.harga) ? b.produk.find((p) => p.id !== f.id && p.harga !== null && p.harga !== f.harga && harga.has(p.harga)) : undefined;
  if (lain) hasil.push({ jenis: "belanja", kutipan: `pelanggan sedang membahas ${f.nama} (${rupiah(f.harga)}), tetapi draf menyebut ${rupiah(lain.harga)}. Pakai ${f.nama}, ${rupiah(f.harga)}, link ${kodeTautan(f.id)}` });
  // Ada alamat lain di jawaban (member area, pelacakan resi, ...): yang diminta memang bukan link produk.
  else if (minta && !/https?:\/\//i.test(teks) && !BUKAN_PRODUK.test(b.pesan))
    hasil.push({ jenis: "belanja", kutipan: `pelanggan minta link/cara beli ${f.nama} (${rupiah(f.harga)}), tetapi draf tidak memberi link-nya: ${kodeTautan(f.id)}` });
  return hasil;
}

/**
 * Beranda website -> link produk, tanpa memanggil AI lagi: bila pelanggan mau beli/minta link dan produknya jelas (yang
 * dibahas, atau satu-satunya yang disebut di jawaban) tetapi jawabannya hanya memberi beranda.
 */
export function rapikanBeranda(teks: string, b: Belanja): string {
  if (!b.produk.length || (!MINTA_LINK.test(b.pesan) && !MAU_BELI.test(b.pesan))) return teks;
  if (b.produk.some((p) => { const u = tautanProduk(p); return !!u && teks.includes(u); })) return teks;
  const dariJawaban = disebut(teks, indeks(b.produk));
  const f = b.fokus.length === 1 ? b.fokus[0] : dariJawaban.length === 1 ? dariJawaban[0] : null;
  const link = f && f.tersedia ? tautanProduk(f) : null;
  if (!link) return teks;
  let sudah = false;
  return teks.replace(polaBeranda(new URL(link).origin), (m) => (sudah ? m : ((sudah = true), link)));
}
