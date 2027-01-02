/**
 * Mengenali pembeli yang sedang chat (harness). Aplikasi toko (CRM/ERP) mengirim pesanan orang itu dan pesan otomatis yang
 * pernah dikirimnya dari luar mesin ini (PUT /api/v1/nomor/{id}/pelanggan). Tanpa itu AI hanya melihat "Yg ini ka" dan tidak
 * tahu apa yang dibeli, lalu mengelak. Empat bagian:
 *   1. blokPelanggan: pesanan orang ini di pesan sistem, dan arti "produknya" / "yang ini".
 *   2. pilihPotonganMilik: pengetahuan tentang produk miliknya selalu ikut, walau pesannya tidak memuat kata kunci apa pun.
 *   3. kutipanDikenal: pesan yang dikutip pelanggan, dikenali dari id pesannya.
 *   4. periksaNyambung: draf yang mengelak atau mengulang jawaban sebelumnya ditolak dan ditulis ulang.
 * Murni fungsi teks (tanpa I/O); baca/tulisnya di pelanggan.ts.
 */
import type { Pelanggaran } from "./pemeriksa";
import { type Tagihan, rapikanTagihan } from "./tagihan-def";

export interface PesananPelanggan {
  /** Detik epoch. */
  waktu: number;
  /** Keadaan pesanan dalam kata-kata, mis. "sudah dikirim". */
  status: string;
  produk: string[];
}
export interface PesanLuar {
  /** Id pesan WhatsApp (wamid), untuk mengenali pesan yang dikutip. */
  id: string | null;
  waktu: number;
  teks: string;
}
export interface DataPelanggan {
  /** Terbaru dulu. */
  pesanan: PesananPelanggan[];
  /** Pesanan website yang belum dibayar, terbaru dulu (tagihan-def.ts). */
  tagihan: Tagihan[];
  /** Pesan otomatis dari aplikasi toko, terbaru dulu. */
  pesan: PesanLuar[];
}

export const MAKS_PESANAN = 5;
export const MAKS_PESAN_LUAR = 6;
const MAKS_PRODUK = 12;

const teks = (v: unknown, maks: number): string => (typeof v === "string" ? v.replace(/[\u0000<>]/g, " ").replace(/[^\S\n]+/g, " ").trim().slice(0, maks) : "");
const detik = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : 0);
const daftar = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

/** Data dari API (atau database) menjadi bentuk yang pasti; isian yang rusak dilewati. */
export function rapikanPelanggan(v: Record<string, unknown>): DataPelanggan {
  const baru = (a: { waktu: number }, b: { waktu: number }) => b.waktu - a.waktu;
  return {
    pesanan: daftar(v.pesanan)
      .map((p) => ({
        waktu: detik(p.waktu),
        status: teks(p.status, 60),
        produk: [...new Set((Array.isArray(p.produk) ? p.produk : []).map((x) => teks(x, 160).replace(/\n/g, " ").replace(/^(?:\[[^\]]*\]\s*)+/, "").slice(0, 120)).filter(Boolean))].slice(0, MAKS_PRODUK),
      }))
      .filter((p) => p.waktu && p.produk.length)
      .sort(baru)
      .slice(0, MAKS_PESANAN),
    tagihan: rapikanTagihan(v.tagihan),
    pesan: daftar(v.pesan)
      .map((p) => ({ id: teks(p.id, 300) || null, waktu: detik(p.waktu), teks: teks(p.teks, 1_200) }))
      .filter((p) => p.waktu && p.teks)
      .sort(baru)
      .slice(0, MAKS_PESAN_LUAR),
  };
}

/** Produk di pesanan terakhirnya: yang dimaksud "produknya" bila ia tidak menyebut nama. */
export const produkMilik = (d: DataPelanggan | null | undefined): string[] => d?.pesanan[0]?.produk ?? [];

const tanggal = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });

/** Blok pesan sistem: siapa yang sedang chat dan apa yang ia beli. Kosong bila tidak pernah memesan. */
export function blokPelanggan(d: DataPelanggan | null | undefined): string {
  if (!d?.pesanan.length) return "";
  const [akhir, ...lama] = d.pesanan;
  const baris = (p: PesananPelanggan): string => `${tanggal.format(p.waktu * 1000)}${p.status ? ` (${p.status})` : ""}: ${p.produk.join("; ")}`;
  return `<pelanggan_ini>
Orang yang sedang chat ini pembeli. Dari catatan pesanan toko, pasti benar:
- Pesanan terakhir, ${baris(akhir)}
${lama.map((p) => `- Pesanan sebelumnya, ${baris(p)}\n`).join("")}Cara memakainya:
- "Produknya", "yang ini", "yg itu", "yang aku beli", "semuanya", atau tanya cara pakai, urutan, manfaat, dan sejenisnya tanpa menyebut nama produk = ${akhir.produk.length > 1 ? "semua produk" : "produk"} di pesanan terakhirnya. Kamu sudah tahu barangnya, jadi LANGSUNG jawab untuk barang itu dan sebut namanya dengan singkat.
- JANGAN bertanya "produk yang mana" atau "lagi pakai apa", dan JANGAN menjawab mengambang seperti "disesuaikan sama produk yang kakak punya".
- Ditanya urutan atau step: tulis daftar bernomor, satu langkah singkat per produk, menurut urutan pakai yang benar. Produk untuk bagian tubuh lain (badan, rambut, parfum) bukan lanjutan perawatan wajah: jelaskan terpisah sesudahnya, kapan dipakainya.
- Satu langkah tidak tertulis rinci di pengetahuan: tetap jawab gunanya dan posisinya di urutan dari yang tertulis, tanpa mengarang angka atau khasiat.
- Kalau ia menyebut produk lain, jawab produk yang ia sebut.
</pelanggan_ini>`;
}

// ---------- Kutipan ----------

/** Pesan otomatis toko yang dikutip pelanggan, atau null bila id-nya bukan salah satunya. */
export const kutipanDikenal = (d: DataPelanggan | null | undefined, id: string): string | null => d?.pesan.find((p) => p.id === id)?.teks ?? null;

// ---------- Pencarian pengetahuan ----------

const kata = (t: string): string[] =>
  t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** Pertanyaan tentang memakai produk, dengan segala cara mengetiknya. */
const PEMAKAIAN = /\b(?:cara|carany?a?|urut(?:an|annya|in)?|step\w*|langkah\w*|tahap\w*|(?:di)?pak(?:ai|e(?!t))\w*|pemaka\w*|memakai|make|gunain|guna(?:kan|in)|digunakan|penggunaan|dulu(?:an)?|pagi|malam|sehari)\b/i;
export const tanyaPemakaian = (pesan: string): boolean => PEMAKAIAN.test(pesan);

/** Kata nama produk untuk mencari: `inti` = namanya, `sisa` = keterangan sesudah tanda pisah ("– 2 PCS", "– Paket Cerah"). */
function uraiNama(nama: string, pisah: (t: string) => string[]): { inti: string[]; sisa: string[] } {
  const bagian = nama.replace(/\[[^\]]*\]/g, " ").split(/\s[-–—|]\s/).map((t) => pisah(t).filter((k) => k !== "x")).filter((k) => k.length);
  const i = Math.max(0, bagian.findIndex((k) => k.length > 1));
  const inti = [...new Set(bagian[i] ?? [])].slice(0, 10);
  return { inti, sisa: [...new Set(bagian.flatMap((k, n) => (n === i ? [] : k)))].filter((k) => !inti.includes(k)) };
}
export const kataProduk = (nama: string): string[] => uraiNama(nama, kata).inti;

const PAKET = /\b(?:paket|bundling|bundle|series|isi\s*\d)\b|[&+]/i;

/** Kata dengan huruf kembar dirapatkan, karena paling sering salah ketik: "micelar" = "micellar", "youthfull" = "youthful". */
const kataRapat = (t: string): string[] => kata(t).map((k) => k.replace(/([a-z])\1+/g, "$1"));
/** Kata nama cocok dengan kata judul: sama, awalannya ("serum" ~ "serumnya"), atau ukuran yang ditulis rapat ("40" ~ "40gr"). */
const serupa = (nama: string, judul: string): boolean =>
  judul === nama || (judul.length > nama.length && judul.startsWith(nama) && (nama.length >= 4 ? !/^\d+$/.test(nama) : false)) || (/^\d+$/.test(nama) && judul.startsWith(nama) && /^\D/.test(judul.slice(nama.length)));
/** Kata judul yang cocok, termasuk yang di nama produknya ditulis serangkai ("cleanskin" = "Clean Skin"). */
const cocokJudul = (nama: string, judul: string[]): string[] => {
  const i = judul.findIndex((k, n) => n + 1 < judul.length && k + judul[n + 1] === nama);
  return i >= 0 ? judul.slice(i, i + 2) : judul.filter((k) => serupa(nama, k));
};

/**
 * Dari potongan pengetahuan yang mungkin cocok, ambil yang memang tentang produk milik pelanggan. Yang dibandingkan judul
 * barisnya (sebelum kurung, garis, atau titik dua), dua arah: seberapa banyak nama produknya ada di judul, dan seberapa
 * banyak judul itu bicara hal lain. Jadi produk satuan menang atas paket yang memuatnya dan atas varian lain. Di antara yang
 * sama tepatnya, didahulukan bagian yang ditanyakan (`niat`).
 */
export function pilihPotonganMilik<P extends { isi: string }>(potongan: P[], produk: string[], niat: string): P[] {
  const jatah = produk.length > 1 ? 2 : 4;
  const tanya = kataRapat(niat).filter((k) => k.length >= 4);
  const dicari = [...new Set([...tanya, ...(tanyaPemakaian(niat) || !tanya.length ? ["cara", "langkah", "pakai", "pemakaian", "urutan"] : [])])];
  const kena = (k: Set<string>): number => dicari.filter((d) => [...k].some((x) => serupa(d, x) || serupa(x, d))).length;
  const siap = potongan.map((p) => ({
    p,
    kena: kena(new Set(kataRapat(p.isi))),
    baris: p.isi.split("\n").map((b) => ({ paket: PAKET.test(b.slice(0, 160)), kepala: b.includes("|"), judul: [...new Set(kataRapat(b.split(/[(|:]/)[0]))], teks: b })).filter((b) => b.judul.length && b.judul.length <= 16),
  }));
  // Kata di hampir semua judul (merek, "PRODUK") tidak membedakan apa pun.
  const n = new Map<string, number>();
  for (const s of siap) for (const k of new Set(s.baris.flatMap((b) => b.judul))) n.set(k, (n.get(k) ?? 0) + 1);
  const umum = (k: string): boolean => potongan.length >= 5 && (n.get(k) ?? 0) >= potongan.length * 0.6;

  const hasil: P[] = [];
  for (const nama of produk.slice(0, 6)) {
    const { inti, sisa } = uraiNama(nama, kataRapat);
    const khas = inti.filter((k) => !umum(k));
    const cari = khas.length ? khas : inti;
    const paket = PAKET.test(nama);
    if (!cari.length) continue;
    const nilai = siap.map((s) => {
      let tepat = 0;
      let judulnya: string[] = [];
      for (const b of s.baris) {
        const ada = cari.filter((c) => cocokJudul(c, b.judul).length).length / cari.length;
        if (ada < 0.7) continue;
        const judul = b.judul.filter((k) => !umum(k) && k !== "x");
        const kenal = new Set([...inti, ...sisa].flatMap((c) => cocokJudul(c, b.judul)));
        // Judul bagian ("PRODUK … | Cara pakai") lebih dipercaya daripada kalimat yang kebetulan menyebut nama itu.
        const t = ada * 2 + (judul.length ? judul.filter((k) => kenal.has(k)).length / judul.length : 1) + (b.kepala ? 1 : 0) - (b.paket && !paket ? 0.5 : 0);
        if (t > tepat + 0.001) [tepat, judulnya] = [t, [b.teks]];
        else if (Math.abs(t - tepat) <= 0.001) judulnya.push(b.teks);
      }
      return { p: s.p, tepat, judulnya, kena: s.kena };
    });
    const puncak = Math.max(0, ...nilai.map((x) => x.tepat));
    if (!puncak) continue;
    nilai
      .filter((x) => x.tepat >= puncak - 0.001)
      .map((x) => ({ ...x, baris: Math.max(...x.judulnya.map((b) => kena(new Set(kataRapat(b))))) }))
      .sort((x, y) => y.baris - x.baris || y.kena - x.kena)
      .slice(0, jatah)
      .forEach((x) => hasil.includes(x.p) || hasil.push(x.p));
  }
  return hasil;
}

/**
 * Kueri pencarian untuk pesan pelanggan. Pesan pendek ("yg ini ka", "terus?") tidak punya kata kunci, jadi beberapa pesan
 * pelanggan sebelumnya ikut dicari. `riwayat` = baris riwayatUntukAi, lama ke baru.
 */
export function kueriObrolan(pesan: string, sebelumnya: string, riwayat: readonly string[]): string {
  const bagian = [pesan, sebelumnya];
  if (kata(pesan).filter((k) => k.length >= 3).length < 4)
    bagian.push(...riwayat.flatMap((b) => /^(?:\[[^\]]*\] )?Pelanggan: ([\s\S]*)$/.exec(b)?.[1] ?? []).slice(-3).reverse());
  return bagian.filter(Boolean).join("\n");
}

// ---------- Pemeriksa ----------

export interface Nyambung {
  /** Pesan pelanggan yang sedang dijawab. */
  pesan: string;
  /** Balasan kita sebelumnya di chat ini, terbaru dulu. */
  lalu: readonly string[];
  /** Produk di pesanan terakhirnya; [] = tidak diketahui. */
  milik: readonly string[];
}

const PENGISI = new Set("yang yg dan atau di ke dari untuk buat ini itu ada ya yaa yaaa kak kaa kakak kakk aku kamu kami bisa juga lagi sih nih deh aja saja dong kok sama dengan pada biar supaya kalau kalo jadi tapi udah sudah belum nya lebih makin banget".split(" "));
const isiKata = (t: string): Set<string> =>
  new Set(
    kata(t)
      .filter((k) => !PENGISI.has(k) && k.length >= 3)
      .map((k) => k.replace(/(?:nya|lah|kah)$/, ""))
  );
const MINTA_ULANG = /\b(?:ulang|ulangi|lagi\s+dong|tadi\s+apa|apa\s+tadi|kirim\w*\s+lagi|mana)\b/i;
/** Balik bertanya barangnya apa, atau menyerahkan jawabannya kepada pelanggan. */
const MENGELAK =
  /\b(?:produk|barang|varian|yang|yg|pakai|pake)\w*\s+(?:yang\s+|yg\s+)?(?:mana|apa(?:\s+(?:aja|saja))?)\b[^.!\n]*\?|\b(?:di)?sesuai(?:kan|in)?\b[^.!?\n]{0,25}\b(?:produk|kebutuhan|barang|yang\s+(?:lagi\s+)?(?:kakak?|kamu))\b|\btergantung\b[^.!?\n]{0,25}\bproduk/i;

/** Draf mengelak atau mengulang: ditulis ulang sekali dengan petunjuk barangnya. */
export function periksaNyambung(draf: string, n: Nyambung): Pelanggaran[] {
  const punya = n.milik.join("; ");
  const elak = n.milik.length ? MENGELAK.exec(draf) : null;
  if (elak) {
    // Barang miliknya disebut = pertanyaan pilihan yang wajar ("Face Wash atau Body Wash-nya?").
    const umum = new Map<string, number>();
    for (const m of n.milik) for (const k of kataProduk(m)) umum.set(k, (umum.get(k) ?? 0) + 1);
    const khas = [...umum].filter(([k, x]) => k.length >= 4 && (n.milik.length === 1 || x < n.milik.length)).map(([k]) => k);
    const d = new Set(kata(draf));
    if (!khas.some((k) => d.has(k))) return [{ jenis: "mengelak", kutipan: `${elak[0].trim().slice(0, 120)} (padahal ia sudah memesan ${punya})` }];
  }
  const baru = isiKata(draf);
  if (baru.size >= 5 && !/https?:\/\/|\d/.test(draf) && !MINTA_ULANG.test(n.pesan))
    for (const t of n.lalu.slice(0, 3)) {
      const dulu = isiKata(t);
      if ([...baru].filter((k) => dulu.has(k)).length / baru.size >= 0.7) return [{ jenis: "mengelak", kutipan: `mengulang balasanmu sebelumnya, ${t.replace(/\s+/g, " ").slice(0, 120)}${punya ? ` (ia sudah memesan ${punya})` : ""}` }];
    }
  return [];
}
