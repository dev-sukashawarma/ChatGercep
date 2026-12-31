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
  /** Contoh chat di template "contoh": pertanyaan khas pelanggannya dan jawaban AI (tanpa harga karangan). */
  tanya: string;
  jawab: string;
}
/** Kata kunci yang ditulis sendiri: kalimat yang berlaku untuk usaha apa pun. */
export const USAHA_UMUM: Pick<JenisUsaha, "peluang" | "tanya" | "jawab"> = {
  peluang: "calon pembeli yang tanya harga",
  tanya: "Kak, ini masih ada? Harganya berapa?",
  jawab: "Masih ada, kak. Saya kirimkan pilihan dan harganya ya. Rencananya butuh untuk kapan?",
};
export const JENIS_USAHA: readonly JenisUsaha[] = [
  { kode: "kecantikan", label: "Klinik kecantikan", kueri: "klinik kecantikan", peluang: "calon pasien yang tanya harga treatment", tanya: "Kak, treatment buat bekas jerawat ada?", jawab: "Ada, kak. Kulitnya sensitif atau normal? Saya bantu pilihkan treatment dan jadwal yang kosong." },
  { kode: "gigi", label: "Klinik gigi", kueri: "klinik gigi", peluang: "calon pasien yang mau buat janji", tanya: "Mau scaling, Sabtu masih bisa?", jawab: "Bisa, kak. Sabtu lebih enak pagi atau siang? Saya catat dulu nama dan jamnya ya." },
  { kode: "salon", label: "Salon & barbershop", kueri: "salon kecantikan", peluang: "pelanggan yang mau booking jadwal", tanya: "Besok sore bisa smoothing?", jawab: "Bisa, kak. Rambutnya sebahu atau lebih panjang? Saya cek durasi dan jam yang kosong." },
  { kode: "travel", label: "Travel umrah", kueri: "travel umrah", peluang: "calon jamaah yang tanya paket", tanya: "Paket umrah buat 4 orang ada?", jawab: "Ada, kak. Rencana berangkat bulan apa? Saya kirim pilihan paket dan rincian fasilitasnya." },
  { kode: "kursus", label: "Kursus & bimbel", kueri: "kursus bimbingan belajar", peluang: "orang tua yang tanya biaya kursus", tanya: "Les buat anak kelas 6 ada?", jawab: "Ada, Bunda. Fokusnya mata pelajaran apa? Saya kirim jadwal dan pilihan kelasnya ya." },
  { kode: "properti", label: "Properti", kueri: "agen properti", peluang: "calon pembeli yang tanya unit", tanya: "Unit dua kamar masih ada?", jawab: "Masih ada, kak. Rencananya cash atau KPR? Saya kirim brosur dan simulasinya sekarang." },
  { kode: "rental", label: "Rental mobil", kueri: "rental mobil", peluang: "penyewa yang tanya mobil kosong", tanya: "Besok ada mobil kosong buat 6 orang?", jawab: "Saya cek ya, kak. Dipakai berapa hari dan perlu sopir? Saya kirim pilihan mobilnya." },
  { kode: "bengkel", label: "Bengkel", kueri: "bengkel mobil", peluang: "pelanggan yang tanya biaya servis", tanya: "Servis AC mobil bisa hari ini?", jawab: "Bisa, kak. Mobilnya apa dan tahun berapa? Saya bantu perkirakan servisnya dan jam datangnya." },
  { kode: "laundry", label: "Laundry", kueri: "laundry", peluang: "pelanggan yang tanya harga dan antar jemput", tanya: "Bisa dijemput hari ini?", jawab: "Bisa, kak. Kirim alamat dan perkiraan beratnya ya, saya jadwalkan penjemputannya." },
  { kode: "catering", label: "Catering", kueri: "catering", peluang: "calon pemesan yang tanya menu dan harga", tanya: "Nasi box 100 porsi buat Jumat bisa?", jawab: "Bisa, kak. Untuk acara apa? Saya kirim pilihan menu yang cocok beserta harganya." },
  { kode: "wedding", label: "Wedding organizer", kueri: "wedding organizer", peluang: "calon pengantin yang tanya paket", tanya: "Paket untuk 300 tamu ada?", jawab: "Ada, kak. Tanggal dan kotanya sudah ada? Saya kirim paket yang sesuai dan jadwal konsultasinya." },
  { kode: "furnitur", label: "Toko furnitur", kueri: "toko furniture", peluang: "calon pembeli yang tanya stok dan harga", tanya: "Meja makan kursi enam ready?", jawab: "Ada beberapa pilihan, kak. Ukuran ruangannya kira-kira berapa? Saya kirim foto yang pas." },
  { kode: "hotel", label: "Hotel & penginapan", kueri: "penginapan", peluang: "tamu yang tanya kamar kosong", tanya: "Malam Minggu masih ada kamar?", jawab: "Saya cek ya, kak. Untuk berapa orang dan berapa malam? Saya kirim foto kamar dan harganya." },
  { kode: "cetak", label: "Percetakan", kueri: "percetakan", peluang: "calon pemesan yang minta harga cetak", tanya: "Cetak brosur 500 lembar berapa hari?", jawab: "Saya bantu hitung, kak. Ukuran dan jenis kertasnya apa? Desainnya sudah siap atau mau dibuatkan?" },
  { kode: "hewan", label: "Klinik hewan & petshop", kueri: "klinik hewan petshop", peluang: "pemilik hewan yang mau buat janji", tanya: "Kak, vaksin kucing bisa besok?", jawab: "Bisa, kak. Umur kucingnya berapa dan sudah pernah vaksin? Saya bantu pilihkan jam yang kosong." },
  { kode: "optik", label: "Optik", kueri: "optik kacamata", peluang: "calon pembeli yang tanya harga kacamata", tanya: "Bikin kacamata minus berapa hari jadi?", jawab: "Saya bantu cek ya, kak. Ukuran minusnya sudah ada atau mau periksa dulu di sini?" },
  { kode: "gym", label: "Gym & studio olahraga", kueri: "gym fitness", peluang: "calon member yang tanya biaya", tanya: "Ada kelas buat pemula?", jawab: "Ada, kak. Lebih pas latihan pagi atau malam? Saya kirim jadwal dan pilihan membernya." },
  { kode: "spa", label: "Spa & pijat", kueri: "spa pijat", peluang: "pelanggan yang mau booking jadwal", tanya: "Nanti malam masih bisa pijat?", jawab: "Saya cek ya, kak. Untuk berapa orang dan jam berapa? Saya kirim pilihan perawatannya." },
  { kode: "foto", label: "Studio foto", kueri: "studio foto", peluang: "calon pelanggan yang tanya paket foto", tanya: "Foto keluarga 6 orang ada paketnya?", jawab: "Ada, kak. Rencananya hari apa? Saya kirim pilihan paket dan contoh hasilnya." },
  { kode: "bangunan", label: "Toko bangunan", kueri: "toko bangunan", peluang: "calon pembeli yang tanya stok dan harga", tanya: "Keramik 60x60 ready?", jawab: "Ada beberapa motif, kak. Luas ruangannya berapa? Saya bantu hitung kebutuhannya." },
  { kode: "gadget", label: "Toko & servis HP", kueri: "servis hp", peluang: "pelanggan yang tanya biaya servis", tanya: "Ganti LCD bisa ditunggu?", jawab: "Saya cek ya, kak. HP-nya tipe apa? Saya bantu perkirakan biaya dan lama pengerjaannya." },
  { kode: "bunga", label: "Toko bunga", kueri: "toko bunga florist", peluang: "calon pemesan yang butuh cepat", tanya: "Karangan bunga buat besok pagi bisa?", jawab: "Bisa saya cek, kak. Untuk acara apa dan dikirim ke mana? Saya kirim pilihan modelnya." },
  { kode: "kue", label: "Toko kue", kueri: "toko kue ulang tahun", peluang: "calon pemesan yang tanya kue custom", tanya: "Kue ulang tahun buat Sabtu masih bisa?", jawab: "Saya cek jadwalnya ya, kak. Untuk berapa orang dan temanya apa? Saya kirim pilihan desainnya." },
  { kode: "tenda", label: "Sewa alat pesta", kueri: "sewa tenda pesta", peluang: "calon penyewa yang tanya paket", tanya: "Sewa tenda dan 100 kursi ada?", jawab: "Ada, kak. Tanggal dan lokasinya di mana? Saya kirim pilihan paketnya." },
  { kode: "ac", label: "Servis AC", kueri: "service ac", peluang: "pelanggan yang butuh teknisi hari ini", tanya: "AC tidak dingin, bisa datang hari ini?", jawab: "Saya cek jadwal teknisinya ya, kak. Alamatnya di mana dan AC-nya berapa PK?" },
  { kode: "pindahan", label: "Jasa pindahan", kueri: "jasa pindahan", peluang: "calon pelanggan yang tanya ongkos", tanya: "Pindahan antar kota bisa Minggu ini?", jawab: "Saya cek jadwalnya, kak. Dari mana ke mana dan barangnya kira-kira apa saja?" },
  { kode: "konveksi", label: "Konveksi", kueri: "konveksi seragam kaos", peluang: "calon pemesan yang minta harga seragam", tanya: "Kaos komunitas 50 pcs berapa lama?", jawab: "Saya bantu hitung, kak. Bahannya mau apa dan desainnya sudah ada? Saya kirim pilihannya." },
  { kode: "interior", label: "Interior & kontraktor", kueri: "jasa interior rumah", peluang: "calon klien yang tanya biaya", tanya: "Bikin kitchen set kira-kira berapa?", jawab: "Saya bantu perkirakan, kak. Panjang dapurnya berapa meter? Saya kirim contoh hasil dan bahannya." },
  { kode: "rias", label: "Rias pengantin", kueri: "make up pengantin mua", peluang: "calon pengantin yang tanya tanggal kosong", tanya: "Tanggal 12 masih kosong, kak?", jawab: "Saya cek jadwalnya ya, kak. Untuk akad, resepsi, atau keduanya? Saya kirim pilihan paketnya." },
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

// ---------- Kecocokan ----------

/** Kantor pemerintah, sekolah negeri, bank, dan jaringan nasional: chatnya diurus pusat, bukan pemilik usaha. */
const BUKAN_SASARAN = /\b(puskesmas|rsud|rumah sakit|dinas|kantor (?:desa|camat|lurah|pos)|polres|polsek|samsat|bpjs|kua|sdn?|smpn?|sman?|smkn?|universitas|bank|atm|koperasi|indomaret|alfamart|alfamidi|astra|auto ?2000|honda|toyota|daihatsu|suzuki|mitsubishi|informa|ikea|ace hardware|mitra10|depo bangunan|reddoorz|oyo|optik (?:melawai|seis|tunggal)|ruangguru|ganesha operation|primagama|kimia farma)\b/i;
/** Tautan yang bukan website sendiri: pelanggannya tetap diarahkan ke chat. */
const TAUTAN_CHAT = /(?:^|[/.])(?:wa\.me|wa\.link|whatsapp\.com|instagram\.com|facebook\.com|fb\.com|tiktok\.com|linktr\.ee|lynk\.id|s\.id|bit\.ly|shopee\.co\.id|tokopedia\.com|business\.site|blogspot\.com)(?:[/:?]|$)/i;
export const tanpaWebsite = (website: string | null): boolean => !website || TAUTAN_CHAT.test(website);

/**
 * Seberapa cocok usaha ini memakai ChatGerCep, 0 sampai 100; null = jangan ditawari. Yang dicari: usaha yang sudah ramai
 * (banyak yang chat) tapi masih dikelola sendiri, dan belum punya website sehingga pelanggannya bertanya lewat WhatsApp.
 */
export function skorCocok(u: { nama: string; kategori: string | null; website: string | null; rating: number | null; ulasan: number | null }): number | null {
  const ulasan = u.ulasan ?? 0;
  const rating = u.rating ?? 0;
  if (ulasan < 15 || rating < 3.8 || BUKAN_SASARAN.test(`${u.nama} ${u.kategori ?? ""}`)) return null;
  const ramai = ulasan < 30 ? 20 : ulasan <= 800 ? 40 : ulasan <= 2_000 ? 25 : 10;
  return Math.round(ramai + ((Math.min(5, rating) - 3.8) / 1.2) * 25 + (tanpaWebsite(u.website) ? 35 : 10));
}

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
  /** Pembuka yang diterimanya. */
  templat: KodeLeads | null;
  /** Sudah mendaftar ChatGerCep setelah disapa. */
  daftar: boolean;
  /** Pernah membayar paket. */
  bayar: boolean;
  kunjungN: number;
  kunjungTerakhir: number | null;
}

// ---------- Template ----------

export const FOOTER_LEADS = "Balas STOP untuk berhenti";
export const KODE_PEMBUKA = ["contoh", "ramai", "biaya"] as const;
export const KODE_LEADS = [...KODE_PEMBUKA, "pengingat"] as const;
export type KodePembuka = (typeof KODE_PEMBUKA)[number];
export type KodeLeads = (typeof KODE_LEADS)[number];
export const kodeLeadsSah = (v: unknown): v is KodeLeads => (KODE_LEADS as readonly unknown[]).includes(v);

export interface TemplatLeads {
  /** Nama di Meta. Isi berubah = naikkan versinya. */
  nama: string;
  judul: string;
  /** Kapan dipakai, untuk admin. */
  untuk: string;
  isi: string;
  tombol: { teks: string; url: string; contoh: string };
}
/** Tautannya pribadi per lead (tautan.ts), jadi kunjungan sampai pembayarannya tercatat di Analitik. */
const tombol = (kampanye: KodeLeads) => ({ teks: "Lihat cara kerjanya", url: "https://chatgercep.com/l/{{1}}", contoh: `${kampanye}-Ab3kd9XqZ7` });

/**
 * Bahasa hard selling yang tetap jujur: rasa rugi yang nyata, bukti cara kerjanya, harga, lalu satu ajakan. Tanpa
 * kelangkaan palsu, angka karangan, atau testimoni yang tidak ada; rating & ulasan berasal dari Google Maps usaha itu
 * sendiri. Aturan Meta: isi tidak boleh diawali/diakhiri variabel, dan variabel tidak boleh berdampingan.
 */
export const TEMPLAT_LEADS: Record<KodeLeads, TemplatLeads> = {
  contoh: {
    nama: "cg_leads_contoh_v2",
    judul: "Bukti langsung",
    untuk: "Semua usaha. Contoh chat mengikuti jenis usahanya.",
    isi: `Halo tim {{bisnis}}, kami dari ${MEREK}. Begini jadinya kalau AI kami yang menjaga WhatsApp usaha Anda:

Pelanggan, 21.40: "{{tanya}}"
AI, 21.40: "{{jawab}}"

Dijawab saat itu juga, walau usaha Anda sudah tutup. Calon pembeli tidak sempat chat usaha sebelah. Pakai nomor yang sudah ada, mulai {{harga}}.

Mau coba dengan daftar harga Anda sendiri? Balas MAU, kami tunjukkan sekarang di chat ini.`,
    tombol: tombol("contoh"),
  },
  ramai: {
    nama: "cg_leads_ramai_v2",
    judul: "Usaha yang sudah ramai",
    untuk: "Rating 4,2 ke atas dengan minimal 30 ulasan.",
    isi: `Halo tim {{bisnis}}, kami dari ${MEREK}.

Kami menemukan usaha Anda di Google Maps {{kota}} dengan {{reputasi}}. Orang sudah percaya. Sayang kalau {{peluang}} batal hanya karena chat-nya telat dibalas.

AI ${MEREK} menjaga WhatsApp Anda 24 jam: menjawab harga, mengirim katalog, lalu mengarahkan pelanggan sampai order. Mulai {{harga}}, tanpa tambah admin.

Mau lihat AI-nya melayani pelanggan Anda? Balas MAU, kami tunjukkan sekarang di chat ini.`,
    tombol: tombol("ramai"),
  },
  biaya: {
    nama: "cg_leads_biaya_v2",
    judul: "Hemat gaji admin",
    untuk: "Semua usaha.",
    isi: `Halo tim {{bisnis}}, kami dari ${MEREK}.

Siapa yang membalas WhatsApp usaha Anda saat admin libur atau sudah tidur? Kalau tidak ada, {{peluang}} di {{kota}} tinggal chat usaha sebelah.

Tambah satu admin berarti tambah gaji tiap bulan. AI ${MEREK} mulai {{harga}}: membalas 24 jam, tidak pernah libur, dan menjawab sesuai informasi usaha Anda.

Balas MAU untuk melihat AI-nya bekerja, langsung di chat ini.`,
    tombol: tombol("biaya"),
  },
  pengingat: {
    nama: "cg_leads_pengingat_v2",
    judul: "Pengingat terakhir",
    untuk: "Satu kali, untuk yang sudah menerima tapi belum membalas.",
    isi: `Halo tim {{bisnis}}, ini pesan terakhir dari ${MEREK}.

Coba cek WhatsApp usaha Anda semalam: ada {{peluang}} yang baru dibalas pagi ini? Itu uang yang hampir pindah ke tempat lain. AI kami menjaga semua chat itu 24 jam, mulai {{harga}}.

Balas MAU untuk coba langsung di chat ini. Kalau belum tertarik, abaikan saja dan kami tidak akan menghubungi lagi.`,
    tombol: tombol("pengingat"),
  },
};

// ---------- Isi dinamis per lead ----------

export interface DataTemplat {
  nama: string;
  jenis: string | null;
  kota: string | null;
  rating: number | null;
  ulasan: number | null;
}
const RAMAI = { rating: 4.2, ulasan: 30 } as const;

/** Bagian berwarna di template, dari data usaha itu. `harga` = paket termurah di database. */
export function nilaiLeads(l: DataTemplat, harga: string): Record<string, string> {
  const u = jenisUsaha(l.jenis) ?? USAHA_UMUM;
  return {
    bisnis: namaSapaan(l.nama),
    kota: l.kota ?? "Indonesia",
    reputasi: `rating ${(l.rating ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })} dari ${(l.ulasan ?? 0).toLocaleString("id-ID")} ulasan`,
    peluang: u.peluang,
    tanya: u.tanya,
    jawab: u.jawab,
    harga,
  };
}

/**
 * Pembuka untuk satu lead: hanya dari yang sudah disetujui Meta dan cocok dengan datanya, dibagi rata menurut id supaya
 * persentase balasan tiap template bisa dibandingkan. null = belum ada yang siap.
 */
export function pilihPembuka(l: DataTemplat & { id: number }, siap: readonly KodeLeads[]): KodePembuka | null {
  const cocok = KODE_PEMBUKA.filter((k) => siap.includes(k) && (k !== "ramai" || ((l.rating ?? 0) >= RAMAI.rating && (l.ulasan ?? 0) >= RAMAI.ulasan)));
  return cocok.length ? cocok[l.id % cocok.length] : null;
}

/** Usaha contoh untuk peninjau Meta & pratinjau di panel. */
export const CONTOH_LEAD: DataTemplat = { nama: "Klinik Cantika", jenis: "kecantikan", kota: "Bandung", rating: 4.8, ulasan: 210 };
export const CONTOH_NILAI = nilaiLeads(CONTOH_LEAD, "Rp79.000 untuk 30 hari");
export const contohTemplat = (t: TemplatLeads): Record<string, string> => Object.fromEntries([...t.isi.matchAll(/\{\{(\w+)\}\}/g)].map((m) => [m[1], CONTOH_NILAI[m[1]]]));

export const isiTemplatLeads = (t: TemplatLeads, nilai: Record<string, string>): string => t.isi.replace(/\{\{(\w+)\}\}/g, (_, k: string) => nilai[k] ?? "");
/** Isi dipotong jadi teks tetap dan bagian yang berubah per lead, untuk pratinjau berwarna. */
export const potongTemplatLeads = (t: TemplatLeads): { teks: string; berubah: boolean }[] =>
  t.isi.split(/(\{\{\w+\}\})/).filter(Boolean).map((p) => {
    const k = /^\{\{(\w+)\}\}$/.exec(p)?.[1];
    return k ? { teks: CONTOH_NILAI[k] ?? k, berubah: true } : { teks: p, berubah: false };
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
  /** Tiap hari usaha yang cocok dicari dan ditawari sendiri (otomatis.ts). Terpisah dari `aktif`, yang mengirim antrean pilihan admin. */
  otomatis: boolean;
  jumlahOtomatis: number;
}
export const PILIHAN_OTOMATIS = [1, 3, 5, 10] as const;
export const SETELAN_LEADS_AWAL: SetelanLeads = { aktif: false, batasHari: 20, jamMulai: 9, jamAkhir: 17, pengingat: false, otomatis: true, jumlahOtomatis: 3 };
export const BATAS_LEADS = { batasHari: [1, 250], jam: [8, 20] } as const;
export const JEDA_PENGINGAT_HARI = 3;
/** Perkiraan biaya satu template marketing + PPN di SendWia (Rp). */
export const PERKIRAAN_BIAYA = 666;

export interface EstimasiBiaya {
  pesan: number;
  total: number;
  perHari: number;
  /** Berapa hari kirim sampai antrean habis. */
  hari: number;
  /** Tambahan paling banyak bila pengingat menyala dan tidak ada yang membalas. */
  pengingat: number;
  /** Saldo setelah semuanya terkirim (negatif = kurang); null = saldo belum terbaca. */
  sisa: number | null;
  /** Pesan yang tercukupi saldo sekarang; null = saldo belum terbaca. */
  cukup: number | null;
}
/** Biaya menyapa `pesan` lead. Batas atas: pengguna ChatGerCep dan orang yang pernah chat dilewati tanpa biaya. */
export function estimasiBiaya(pesan: number, batasHari: number, saldo: number | null, pengingat = false): EstimasiBiaya {
  const total = pesan * PERKIRAAN_BIAYA;
  const tambah = pengingat ? total : 0;
  const batas = Math.max(1, batasHari || 1);
  return {
    pesan,
    total,
    perHari: Math.min(pesan, batas) * PERKIRAAN_BIAYA,
    hari: Math.ceil(pesan / batas),
    pengingat: tambah,
    sisa: saldo === null ? null : Math.floor(saldo) - total - tambah,
    cukup: saldo === null ? null : Math.min(pesan, Math.max(0, Math.floor(saldo / PERKIRAAN_BIAYA))),
  };
}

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
    otomatis: typeof d.otomatis === "boolean" ? d.otomatis : a.otomatis,
    jumlahOtomatis: (PILIHAN_OTOMATIS as readonly unknown[]).includes(d.jumlahOtomatis) ? (d.jumlahOtomatis as number) : a.jumlahOtomatis,
  };
}
