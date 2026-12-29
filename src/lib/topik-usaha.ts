/**
 * Topik yang paling sering ditanya pelanggan dan apakah Informasi Usaha sudah memuatnya. Murni (tanpa I/O, tanpa AI): dibaca
 * dari teks dokumen yang tersimpan, jadi halaman Informasi Usaha dan saran di Beranda selalu sejalan dengan isinya.
 */
export type KunciTopik = "produk" | "jam" | "alamat" | "pesan" | "bayar" | "ongkir" | "komplain";

export interface Topik {
  kunci: KunciTopik;
  label: { id: string; en: string };
  /** Pertanyaan pemandu saat mengisi topik ini. */
  tanya: { id: string; en: string };
}

export const TOPIK: readonly Topik[] = [
  { kunci: "produk", label: { id: "Produk dan harga", en: "Products and prices" }, tanya: { id: "Apa saja yang dijual dan berapa harganya? Satu produk per baris.", en: "What do you sell and for how much? One product per line." } },
  { kunci: "jam", label: { id: "Jam buka", en: "Opening hours" }, tanya: { id: "Hari dan jam berapa buka? Kapan libur?", en: "Which days and hours are you open? When are you closed?" } },
  { kunci: "alamat", label: { id: "Alamat", en: "Address" }, tanya: { id: "Di mana alamatnya? Tulis juga patokan atau tautan peta.", en: "Where are you? Add a landmark or map link too." } },
  { kunci: "pesan", label: { id: "Cara pesan", en: "How to order" }, tanya: { id: "Bagaimana cara memesan? Ada minimal pesanan, batas waktu, atau DP?", en: "How do customers order? Any minimum, deadline, or deposit?" } },
  { kunci: "bayar", label: { id: "Pembayaran", en: "Payment" }, tanya: { id: "Bisa bayar lewat apa saja? Tulis nomor rekening bila boleh dibagikan AI.", en: "Which payment methods do you accept? Add account details if the AI may share them." } },
  { kunci: "ongkir", label: { id: "Ongkir luar kota", en: "Out-of-town shipping" }, tanya: { id: "Kirim ke luar kota bisa? Lewat apa dan berapa ongkirnya?", en: "Do you ship out of town? By which courier and at what cost?" } },
  { kunci: "komplain", label: { id: "Komplain dan pengembalian", en: "Complaints and returns" }, tanya: { id: "Kalau pesanan salah atau rusak, apa yang harus dilakukan pelanggan?", en: "If an order is wrong or damaged, what should the customer do?" } },
];

const HARGA = /(?:rp\.?\s?\d|\d{1,3}(?:[.,]\d{3})+|\b\d+\s?(?:rb|ribu|k|jt|juta)\b)/i;
const POLA: Record<KunciTopik, RegExp> = {
  produk: HARGA,
  jam: /\b(?:buka|jam (?:buka|operasional|kerja|layanan)|open(?:ing)?|hours)\b[^\n]*\d{1,2}|\b(?:24 jam|setiap hari|senin)\b/i,
  alamat: /\b(?:alamat|address|lokasi|jl\.?|jalan|jln\.?|ruko|komplek|kompleks|gang|gg\.?|maps\.app|goo\.gl\/maps)\b/i,
  pesan: /\b(?:cara (?:pesan|order|memesan|booking|daftar)|how to order|pemesanan|(?:pesan|order|booking)\b[^\n]*(?:h-\d|minimal|lewat|via|paling lambat|sebelum|dp\b)|minimal (?:order|pesan)|dp \d)/i,
  bayar: /\b(?:pembayaran|cara bayar|payment|transfer|qris|cod|bayar di tempat|gopay|ovo|dana|shopeepay|rekening|tunai|cash|bca|bri|bni|mandiri)\b/i,
  ongkir: /\b(?:ongkir|ongkos kirim|shipping|luar kota|ekspedisi|jne|j&t|jnt|sicepat|anteraja|gosend|grabexpress|kurir)\b/i,
  komplain: /\b(?:komplain|keluhan|complaint|retur|return(?:s)?|refund|pengembalian|penukaran|tukar barang|garansi|warranty|klaim)\b/i,
};

export interface KeadaanTopik {
  kunci: KunciTopik;
  /** Dokumen yang memuat topik ini; null = belum diisi. */
  dokumen: { id: number; judul: string } | null;
  /** Kalimat yang memuatnya, untuk ditampilkan sebagai ringkasan. */
  ringkas: string | null;
  /** Jumlah baris berharga (khusus produk). */
  jumlah: number;
}

const potong = (teks: string): string[] => teks.split(/\n+|(?<=[a-z)%\d]{2}[.!?])\s+(?=[A-Z])/);

/** Potongan pendek yang memuat topik: kalimat/baris pertama yang cocok, tanpa label di depannya ("Alamat: ..."). */
function kalimat(teks: string, pola: RegExp): string | null {
  for (const baris of potong(teks)) {
    if (!pola.test(baris)) continue;
    const bersih = baris.replace(/^[\s\-*•#>\d.)]*(?=\D)/, "").replace(/^\**[\p{L} /&]{3,28}\**\s*:\s*/u, "").replace(/\*+/g, "").replace(/[\s.;,]+$/, "").trim();
    if (bersih) return bersih.length > 90 ? `${bersih.slice(0, 88).replace(/\s+\S*$/, "")}…` : bersih;
  }
  return null;
}

/** Keadaan ketujuh topik dari dokumen (judul + isi) milik satu nomor. Dokumen yang judulnya = nama topik didahulukan. */
export function keadaanTopik(dokumen: { id: number; judul: string; isi: string }[], jumlahKatalog = 0): KeadaanTopik[] {
  return TOPIK.map(({ kunci, label }) => {
    const khusus = dokumen.find((d) => d.isi.trim() && (d.judul === label.id || d.judul === label.en));
    const d = khusus ?? dokumen.find((x) => POLA[kunci].test(x.isi));
    if (!d) return { kunci, dokumen: null, ringkas: null, jumlah: kunci === "produk" ? jumlahKatalog : 0 };
    const ringkas = kalimat(d.isi, POLA[kunci]) ?? kalimat(d.isi, /\S/);
    // Baris berharga yang berbeda: daftar yang tertulis dua kali tidak dihitung dua kali.
    const jumlah = kunci === "produk" ? Math.max(jumlahKatalog, new Set(potong(d.isi).map((x) => x.trim().toLowerCase()).filter((x) => HARGA.test(x))).size) : 0;
    return { kunci, dokumen: { id: d.id, judul: d.judul }, ringkas, jumlah };
  });
}

export const topikKosong = (k: readonly KeadaanTopik[]): Topik | undefined => {
  const kosong = k.find((x) => !x.dokumen && !(x.kunci === "produk" && x.jumlah > 0));
  return kosong && TOPIK.find((t) => t.kunci === kosong.kunci);
};
