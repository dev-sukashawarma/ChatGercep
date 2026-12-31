/**
 * Pengumuman fitur baru untuk pengguna lama: kartu sekali tampil di dasbor + notifikasi lonceng, lalu tombolnya
 * membuka halaman tujuan dan memutar tur sorotan fitur itu (tur.tsx). Murni data, aman di server maupun klien.
 *
 * Menambah pengumuman: tulis satu entri di FITUR_BARU (paling baru di atas). Yang ditampilkan hanya satu, yang
 * pertama memenuhi syarat dan belum dilihat. "Dilihat" = `baru:<kode>` atau nama turnya ada di users.tur_selesai.
 */

export interface Teks {
  id: string;
  en: string;
}

export interface FiturBaru {
  kode: string;
  /** Detik epoch fitur dirilis. Akun yang dibuat sesudahnya tidak diberi pengumuman (fiturnya sudah ada sejak daftar). */
  rilis: number;
  /** Lama pengumuman berlaku sejak rilis (hari); lewat dari ini tidak ditampilkan lagi. */
  berlakuHari: number;
  judul: Teks;
  isi: Teks;
  /** Nama tur sorotan yang diputar di halaman tujuan (TUR_SAH di actions.ts). */
  tur: string;
  /**
   * Halaman tujuan. `nomor-qr` = tab Pengaturan nomor pertama yang tersambung lewat scan QR (pengguna tanpa nomor itu
   * dilewati); `nomor-katalog` = tab Katalog nomor pertama; `nomor-statistik` = angka di menu Pelanggan
   * nomor pertama; `nomor-belajar` = Belajar dari Anda di nomor yang sudah punya hasil belajar; `nomor-chat` = menu Chat nomor pertama; `beranda` = Beranda (hanya akun yang sudah punya nomor).
   */
  tujuan: "nomor-qr" | "nomor-katalog" | "nomor-funnel" | "nomor-statistik" | "nomor-belajar" | "nomor-chat" | "beranda";
  /**
   * Hanya untuk akun yang memenuhi syarat ini (mis. diizinkan staf). Fitur bersyarat juga diumumkan ke akun yang dibuat
   * sesudah rilis, karena aksesnya baru diberikan belakangan.
   */
  syarat?: "katalog-pintar" | "salin-katalog" | "funnel";
}

export const FITUR_BARU: readonly FiturBaru[] = [
  {
    kode: "media-chat",
    rilis: Math.floor(Date.UTC(2026, 11, 31, 8, 0) / 1000), // 31 Des 2026 15.00 WIB
    berlakuHari: 60,
    judul: { id: "Baru: foto, video, dan suara tampil di Chat", en: "New: photos, videos, and voice notes in Chats" },
    isi: {
      id: "Media yang dikirim pelanggan, Anda, dan AI di WhatsApp kini bisa dilihat, diputar, dan diunduh langsung dari menu Chat. Tidak perlu lagi membuka HP untuk melihat bukti transfer atau foto barang.",
      en: "Media sent by customers, by you, and by the AI on WhatsApp can now be viewed, played, and downloaded right from the Chats menu. No more reaching for your phone to check a payment receipt or a product photo.",
    },
    tur: "media-chat",
    tujuan: "nomor-chat",
  },
  {
    kode: "belajar-pintar",
    rilis: Math.floor(Date.UTC(2026, 11, 30, 4, 0) / 1000), // 30 Des 2026 11.00 WIB
    berlakuHari: 60,
    judul: { id: "Baru: AI belajar dari balasan Anda sendiri", en: "New: the AI learns from your own replies" },
    isi: {
      id: "Setiap kali Anda membalas pelanggan dari HP, AI merangkum jawabannya dan meniru cara Anda mengetik. Lihat apa saja yang sudah dipahaminya, lalu ubah atau hentikan yang kurang pas.",
      en: "Whenever you reply to a customer from your phone, the AI condenses your answer and picks up your writing style. See what it has understood, then edit or stop anything that isn't right.",
    },
    tur: "belajar",
    tujuan: "nomor-belajar",
  },
  {
    kode: "tampilan-baru",
    rilis: Math.floor(Date.UTC(2026, 11, 29, 8, 35) / 1000), // 29 Des 2026 15.35 WIB
    berlakuHari: 45,
    judul: { id: "Dashboard Anda sekarang lebih sederhana", en: "Your dashboard is simpler now" },
    isi: {
      id: "Pilih nomor WhatsApp cukup sekali di kiri atas, lalu semua menu mengikutinya. Beranda langsung menunjukkan siapa yang siap beli dan siapa yang menunggu jawaban Anda. Semua pengaturan lama tetap tersimpan.",
      en: "Pick your WhatsApp number once at the top left and every menu follows it. The Overview shows who is ready to buy and who is waiting for your reply. All your existing settings are still in place.",
    },
    tur: "tampilan",
    tujuan: "beranda",
  },
  {
    kode: "periode-nomor",
    rilis: Math.floor(Date.UTC(2026, 11, 17, 2, 0) / 1000), // 17 Des 2026 09.00 WIB
    berlakuHari: 60,
    judul: { id: "Baru: lihat statistik nomor per periode + jumlah prospek", en: "New: number stats by period + prospect count" },
    isi: {
      id: "Di halaman nomor, pilih Hari ini, Kemarin, 7 hari, 30 hari, Bulan ini, atau tanggal sendiri. Angka pesan masuk, balasan AI, pelanggan, dan prospek Hot/Warm/Cold ikut berubah, lengkap dengan perbandingan periode sebelumnya.",
      en: "On the number page, pick Today, Yesterday, 7 days, 30 days, This month, or your own dates. Incoming messages, AI replies, customers, and Hot/Warm/Cold prospects follow, compared with the previous period.",
    },
    tur: "periode",
    tujuan: "nomor-statistik",
  },
  {
    kode: "funnel",
    rilis: Math.floor(Date.UTC(2026, 11, 14, 7, 0) / 1000), // 14 Des 2026 14.00 WIB
    berlakuHari: 120,
    judul: { id: "Baru: Funnel Lead sudah aktif di nomor Anda", en: "New: Lead Funnel is now active on your number" },
    isi: {
      id: "Setiap calon pelanggan kini punya tahap Inquiry → Consultation → Trial → Paid yang dinilai AI otomatis dari chat. Lihat jumlahnya per tahap dan ekspor chat beserta labelnya ke CSV.",
      en: "Every lead now has an Inquiry → Consultation → Trial → Paid stage set automatically by the AI from the chat. See the count per stage and export chats with their labels to CSV.",
    },
    tur: "funnel",
    tujuan: "nomor-funnel",
    syarat: "funnel",
  },
  {
    kode: "salin-katalog",
    rilis: Math.floor(Date.UTC(2026, 11, 10, 17, 0) / 1000), // 11 Des 2026 00.00 WIB
    berlakuHari: 60,
    judul: { id: "Baru: salin katalog ke nomor WhatsApp lain", en: "New: copy your catalog to another WhatsApp number" },
    isi: {
      id: "Produk, foto, dan materi jawaban (brosur, video, PDF) di satu nomor kini bisa disalin ke nomor lain di akun Anda sekaligus. Pilih nomor tujuan dan produknya, selesai tanpa unggah ulang.",
      en: "Products, photos, and answer materials (brochures, videos, PDFs) on one number can now be copied to your other numbers at once. Pick the target numbers and products, no re-uploading needed.",
    },
    tur: "salin-katalog",
    tujuan: "nomor-katalog",
    syarat: "salin-katalog",
  },
  {
    kode: "katalog-pintar",
    rilis: Math.floor(Date.UTC(2026, 11, 5, 7, 0) / 1000), // 5 Des 2026 14.00 WIB
    berlakuHari: 120,
    judul: { id: "Baru: Katalog Pintar sudah aktif di akun Anda", en: "New: Smart Catalog is now active on your account" },
    isi: {
      id: "AI kini bisa mengirim brosur, video, dan PDF per produk sesuai pertanyaan pelanggan, menyapa lead dari iklan Meta secara otomatis, dan melaporkan prospek hangat & panas ke Telegram Anda.",
      en: "AI can now send brochures, videos, and PDFs per product based on the customer's question, greet Meta ad leads automatically, and report warm & hot leads to your Telegram.",
    },
    tur: "katalog-pintar",
    tujuan: "nomor-katalog",
    syarat: "katalog-pintar",
  },
  {
    kode: "kontak-tersimpan",
    rilis: Math.floor(Date.UTC(2026, 10, 24, 7, 0) / 1000), // 24 Nov 2026 14.00 WIB
    berlakuHari: 45,
    judul: { id: "Baru: AI tidak membalas kontak yang tersimpan di HP", en: "New: AI can skip contacts saved on your phone" },
    isi: {
      id: "Chat dari keluarga, teman, atau supplier yang Anda simpan di HP bisa Anda balas sendiri, sementara AI tetap melayani nomor baru. Anda juga bisa memilih kontak yang tetap dibalas AI.",
      en: "Chats from family, friends, or suppliers saved on your phone can be yours to answer, while the AI keeps serving new numbers. You can also pick contacts the AI should still reply to.",
    },
    tur: "kontak",
    tujuan: "nomor-qr",
  },
];

export const KUNCI_LIHAT = (kode: string) => `baru:${kode}`;

/** Jalur halaman tujuan (tanpa awalan bahasa); `?tur=` memutar turnya begitu halaman tampil. */
export const jalurFiturBaru = (f: FiturBaru, numberId: number) => f.tujuan === "beranda" ? `/dashboard?tur=${encodeURIComponent(f.tur)}` : `/nomor/${numberId}?tur=${encodeURIComponent(f.tur)}#${f.tujuan === "nomor-katalog" ? "katalog" : f.tujuan === "nomor-funnel" ? "funnel" : f.tujuan === "nomor-statistik" ? "pelanggan" : f.tujuan === "nomor-belajar" ? "belajar" : f.tujuan === "nomor-chat" ? "percakapan" : "pengaturan"}`;
