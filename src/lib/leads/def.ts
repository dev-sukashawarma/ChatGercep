/**
 * Cari Leads (admin): calon pelanggan ChatGerCep dari Google Maps yang disapa lewat nomor WhatsApp resmi. Bagian murni
 * (tanpa I/O), dipakai server, komponen klien, dan uji. Mesin pencarinya disalin dari Leads Maps AI (maps.ts); penyimpanan
 * & pengiriman di leads.ts.
 */
import { MEREK } from "../merek";

// ---------- Jenis usaha ----------

export interface JenisUsaha {
  kode: string;
  label: string;
  /** Kata yang dicari di Google Maps. */
  kueri: string;
  /** Yang hilang kalau chat telat dibalas; masuk ke template di tengah kalimat. */
  peluang: string;
}
export const PELUANG_UMUM = "calon pembeli yang tanya harga";
export const JENIS_USAHA: readonly JenisUsaha[] = [
  { kode: "kecantikan", label: "Klinik kecantikan", kueri: "klinik kecantikan", peluang: "calon pasien yang tanya harga treatment" },
  { kode: "gigi", label: "Klinik gigi", kueri: "klinik gigi", peluang: "calon pasien yang mau buat janji" },
  { kode: "salon", label: "Salon & barbershop", kueri: "salon kecantikan", peluang: "pelanggan yang mau booking jadwal" },
  { kode: "travel", label: "Travel umrah", kueri: "travel umrah", peluang: "calon jamaah yang tanya paket" },
  { kode: "kursus", label: "Kursus & bimbel", kueri: "kursus bimbingan belajar", peluang: "orang tua yang tanya biaya kursus" },
  { kode: "properti", label: "Properti", kueri: "agen properti", peluang: "calon pembeli yang tanya unit" },
  { kode: "rental", label: "Rental mobil", kueri: "rental mobil", peluang: "penyewa yang tanya mobil kosong" },
  { kode: "bengkel", label: "Bengkel", kueri: "bengkel mobil", peluang: "pelanggan yang tanya biaya servis" },
  { kode: "laundry", label: "Laundry", kueri: "laundry", peluang: "pelanggan yang tanya harga dan antar jemput" },
  { kode: "catering", label: "Catering", kueri: "catering", peluang: "calon pemesan yang tanya menu dan harga" },
  { kode: "wedding", label: "Wedding organizer", kueri: "wedding organizer", peluang: "calon pengantin yang tanya paket" },
  { kode: "furnitur", label: "Toko furnitur", kueri: "toko furniture", peluang: "calon pembeli yang tanya stok dan harga" },
  { kode: "hotel", label: "Hotel & penginapan", kueri: "penginapan", peluang: "tamu yang tanya kamar kosong" },
  { kode: "cetak", label: "Percetakan", kueri: "percetakan", peluang: "calon pemesan yang minta harga cetak" },
];
export const jenisUsaha = (kode: unknown): JenisUsaha | undefined => JENIS_USAHA.find((j) => j.kode === kode);

// ---------- Pencarian ----------

export const PILIHAN_MAKS = [20, 60, 100, 250] as const;
/** Tanpa kota tertentu: sekian kota terbesar disapu bergiliran. */
export const KOTA_SEMUA = 30;
/** Batas permintaan ke Google per bulan (WIB); satu permintaan memuat paling banyak 20 usaha. */
export const BATAS_GOOGLE_BULAN = 1_000;

export const STATUS_CARI = ["antre", "jalan", "selesai", "gagal", "batal"] as const;
export type StatusCari = (typeof STATUS_CARI)[number];

/**
 * Nomor HP Indonesia dari Google ("+62 812-3456-7890", "0812…") -> digit 62…; null = telepon kantor atau tidak ada.
 * Hanya nomor HP yang disimpan, karena telepon kantor hampir tidak pernah terdaftar di WhatsApp.
 */
export function nomorHp(mentah: string | null | undefined): string | null {
  const d = (mentah ?? "").replace(/\D/g, "").replace(/^0(?=8)/, "62").replace(/^620(?=8)/, "62");
  return /^628[1-9]\d{7,10}$/.test(d) ? d : null;
}

export const tautanMaps = (placeId: string, nama: string): string => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(nama)}&query_place_id=${encodeURIComponent(placeId)}`;

// ---------- Lead ----------

/**
 * baru      ditemukan, belum dipilih
 * antre     menunggu giliran kirim
 * mengirim  sedang dikirim (tidak pernah diulang bila proses mati di tengah)
 * terkirim  pembuka sudah diterima WhatsApp
 * dibalas   lead membalas, chat dilanjutkan AI
 * stop      minta tidak dihubungi: tidak pernah dikirimi lagi
 * gagal     ditolak WhatsApp / tidak pasti terkirim
 * lewati    tidak disapa (sudah pengguna, pernah chat, atau dilewati admin)
 */
export const STATUS_LEAD = ["baru", "antre", "mengirim", "terkirim", "dibalas", "stop", "gagal", "lewati"] as const;
export type StatusLead = (typeof STATUS_LEAD)[number];
export const statusLeadSah = (v: unknown): v is StatusLead => (STATUS_LEAD as readonly unknown[]).includes(v);
export const INFO_STATUS: Record<StatusLead, { label: string; nada: "netral" | "info" | "sukses" | "waspada" | "bahaya" }> = {
  baru: { label: "Baru", nada: "netral" },
  antre: { label: "Antre", nada: "info" },
  mengirim: { label: "Mengirim", nada: "info" },
  terkirim: { label: "Terkirim", nada: "info" },
  dibalas: { label: "Dibalas", nada: "sukses" },
  stop: { label: "Minta berhenti", nada: "bahaya" },
  gagal: { label: "Gagal", nada: "bahaya" },
  lewati: { label: "Dilewati", nada: "waspada" },
};

export interface Lead {
  id: number;
  placeId: string;
  nama: string;
  kategori: string | null;
  kota: string | null;
  telepon: string;
  website: string | null;
  rating: number | null;
  ulasan: number | null;
  status: StatusLead;
  /** Status WhatsApp pesan terakhir: 2 terkirim, 3 sampai, 4 dibaca. */
  ack: number | null;
  galat: string | null;
  kirimPada: number | null;
  balasPada: number | null;
  balasan: string | null;
  /** Sudah mendaftar ChatGerCep setelah disapa. */
  daftar: boolean;
}

// ---------- Template ----------

export const FOOTER_LEADS = "Balas STOP untuk berhenti";
export interface TemplatLeads {
  /** Nama di Meta. Isi berubah = naikkan versinya. */
  nama: string;
  judul: string;
  isi: string;
  contoh: Record<string, string>;
  tombol: { teks: string; url: string };
}
const URL_LEADS = "https://chatgercep.com/?utm_source=whatsapp&utm_medium=leads&utm_campaign=";

/**
 * Bahasa hard selling yang tetap jujur: rasa rugi yang nyata, manfaat, harga, lalu satu ajakan. Tanpa kelangkaan palsu,
 * angka karangan, atau testimoni yang tidak ada. Aturan Meta: isi tidak boleh diawali/diakhiri variabel.
 */
export const TEMPLAT_LEADS: { pembuka: TemplatLeads; pengingat: TemplatLeads } = {
  pembuka: {
    nama: "cg_leads_pembuka_v1",
    judul: "Pesan pembuka",
    isi: `Halo tim {{bisnis}}, kami dari ${MEREK}.

Chat WhatsApp yang telat dibalas biasanya jadi rezeki kompetitor. Kalau {{peluang}} tidak langsung dijawab, mereka tinggal chat usaha sebelah.

${MEREK} memasang AI di nomor WhatsApp usaha Anda: membalas dalam hitungan detik, 24 jam, menjawab harga, lalu mengarahkan pelanggan sampai order. Mulai {{harga}}, tanpa tambah admin.

Mau lihat AI-nya menjawab pelanggan Anda? Balas MAU, kami tunjukkan sekarang di chat ini.`,
    contoh: { bisnis: "Klinik Cantika", peluang: "calon pasien yang tanya harga treatment", harga: "Rp79.000 untuk 30 hari" },
    tombol: { teks: "Lihat cara kerjanya", url: `${URL_LEADS}pembuka` },
  },
  pengingat: {
    nama: "cg_leads_pengingat_v1",
    judul: "Pengingat terakhir",
    isi: `Halo tim {{bisnis}}, ini pesan terakhir dari ${MEREK}.

Coba cek WhatsApp usaha Anda semalam: ada {{peluang}} yang baru dibalas pagi ini? Itu uang yang hampir pindah ke tempat lain. AI kami menjaga semua chat itu 24 jam, mulai {{harga}}.

Balas MAU untuk coba langsung di chat ini. Kalau belum tertarik, abaikan saja dan kami tidak akan menghubungi lagi.`,
    contoh: { bisnis: "Klinik Cantika", peluang: "calon pasien yang tanya harga treatment", harga: "Rp79.000 untuk 30 hari" },
    tombol: { teks: "Lihat cara kerjanya", url: `${URL_LEADS}pengingat` },
  },
};
export type KodeLeads = keyof typeof TEMPLAT_LEADS;
export const KODE_LEADS = ["pembuka", "pengingat"] as const satisfies readonly KodeLeads[];

export const isiTemplatLeads = (t: TemplatLeads, nilai: Record<string, string>): string => t.isi.replace(/\{\{(\w+)\}\}/g, (_, k: string) => nilai[k] ?? "");
/** Isi dipotong jadi teks tetap dan bagian yang berubah per lead, untuk pratinjau berwarna. */
export const potongTemplatLeads = (t: TemplatLeads): { teks: string; berubah: boolean }[] =>
  t.isi.split(/(\{\{\w+\}\})/).filter(Boolean).map((p) => {
    const k = /^\{\{(\w+)\}\}$/.exec(p)?.[1];
    return k ? { teks: t.contoh[k] ?? k, berubah: true } : { teks: p, berubah: false };
  });

/** Nama usaha untuk sapaan: ekor promosi khas Google Maps ("Klinik X | Jasa Y Murah Bandung") dibuang. */
export function namaSapaan(nama: string): string {
  const inti = nama.normalize("NFKC").split(/\s*[|•·~]\s*|\s+[-–—]\s+|\s*\(/)[0].replace(/[{}<>*_]/g, "").replace(/\s+/g, " ").trim();
  const n = inti.length >= 3 ? inti : nama.replace(/[{}<>*_|]/g, " ").replace(/\s+/g, " ").trim();
  if (n.length <= 45) return n || "usaha Anda";
  return n.slice(0, 46).replace(/\s+\S*$/, "") || n.slice(0, 45);
}

/** Arahan untuk AI saat lead membalas (blok <tawaran_pembuka>, konteks-luar-def.ts). Fakta & harga tetap dari pengetahuan nomor. */
export const ARAHAN_LEADS = `Ini calon pelanggan ${MEREK} yang kita sapa lebih dulu. Tujuanmu: ia mendaftar lalu berlangganan. Jual dengan tegas dan percaya diri, tetap sopan.
1. Balasan pertama: maksimal 5 baris. Sebut satu kerugian nyata usaha sejenisnya kalau chat telat dibalas, lalu apa yang AI kerjakan untuknya, lalu satu contoh singkat tanya-jawab pelanggan usahanya.
2. Tutup SETIAP balasan dengan satu ajakan yang jelas: daftar dan pilih paket di link resmi, atau satu pertanyaan yang mendekatkan ke sana (berapa chat sehari, siapa yang membalas sekarang).
3. Keberatan harga: bandingkan dengan biaya menambah admin. Keberatan "nanti dulu": tunjukkan chat yang hilang hari ini. Paling banyak dua kali membujuk, sesudah itu hormati jawabannya.
4. Jangan mengarang diskon, batas waktu, stok terbatas, testimoni, atau angka hasil.`;

// ---------- Setelan kirim ----------

export interface SetelanLeads {
  aktif: boolean;
  batasHari: number;
  /** Jam WIB [mulai, akhir). */
  jamMulai: number;
  jamAkhir: number;
  /** Kirim satu pengingat ke yang belum membalas setelah sekian hari. */
  pengingat: boolean;
}
export const SETELAN_LEADS_AWAL: SetelanLeads = { aktif: false, batasHari: 20, jamMulai: 9, jamAkhir: 17, pengingat: false };
export const BATAS_LEADS = { batasHari: [1, 250], jam: [8, 20] } as const;
export const JEDA_PENGINGAT_HARI = 3;
/** Perkiraan biaya satu template marketing + PPN di SendWia (Rp). */
export const PERKIRAAN_BIAYA = 666;

export function uraiSetelan(mentah: unknown): SetelanLeads {
  const d = (mentah && typeof mentah === "object" ? mentah : {}) as Record<string, unknown>;
  const a = SETELAN_LEADS_AWAL;
  const angka = (v: unknown, [min, maks]: readonly [number, number], bawaan: number): number => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= maks ? v : bawaan);
  const jamMulai = angka(d.jamMulai, BATAS_LEADS.jam, a.jamMulai);
  const jamAkhir = angka(d.jamAkhir, BATAS_LEADS.jam, a.jamAkhir);
  return {
    aktif: d.aktif === true,
    batasHari: angka(d.batasHari, BATAS_LEADS.batasHari, a.batasHari),
    ...(jamMulai < jamAkhir ? { jamMulai, jamAkhir } : { jamMulai: a.jamMulai, jamAkhir: a.jamAkhir }),
    pengingat: d.pengingat === true,
  };
}
