/**
 * Otak produk nomor CS akbaralatas.com: data toko (hasil sinkron-aa.ts) -> kartu knowledge + indeks pencarian di memori.
 *
 * Kenapa bukan pencarian teks biasa: di toko dengan puluhan produk, kata seperti "produk", "harga", "beli" ada di ratusan
 * potongan. Pencarian yang menghitung semua kata sama berat membuat potongan produk yang ditanyakan tersisih, dan AI
 * menjawab "belum punya info" padahal datanya ada. Di sini, untuk tiap pesan:
 *   1. PETA PRODUK selalu ikut: semua produk yang dijual (nama, sebutan lain, guna, bentuk, harga, link), jadi AI bisa
 *      mencocokkan sebutan apa pun dari pelanggan. Sebutan diambil otomatis dari data produk; produk baru tidak perlu
 *      didaftarkan di sini.
 *   2. PRODUK YANG DIBAHAS dikenali dari pesan sekarang, atau dari obrolan sebelumnya bila pesannya menggantung ("isinya
 *      apa?", "bisa buat pemula?"). Kartu rinciannya diambil langsung.
 *   3. INFO TOKO (cara bayar, refund, FAQ, ...) dicari dengan BM25: kata yang jarang lebih menentukan daripada kata umum.
 *
 * Murni dan tanpa database: indeks dibangun sekali tiap data berubah, pencarian per pesan tidak menyentuh database.
 */

export interface Langkah {
  judul: string;
  teks: string;
}
export interface ProdukAa {
  id: string;
  jenis: "produk" | "paket";
  nama: string;
  kategori: string;
  subjudul: string;
  label: string;
  harga: number | null;
  hargaCoret: number | null;
  link: string;
  kataKunci: string[];
  judul: string;
  deskripsi: string;
  keunggulan: string[];
  masalah: string[];
  isiJudul: string;
  isi: Langkah[];
  dapat: string[];
  langkah: Langkah[];
  cocok: string[];
  faq: { t: string; j: string }[];
  voucher: { judul: string; keterangan: string } | null;
  isiPaket: string[];
  teksHalaman: string;
  /** Dijual di situsnya sendiri (mis. VideoJualan): `harga` = paket termurahnya; null = lihat di situs itu, bukan "belum dijual". */
  luar?: boolean;
  /** Tanggal rilis YYYY-MM-DD; kosong = tidak diketahui. */
  rilis?: string;
}
export interface DataAa {
  versi: number;
  situs: string;
  toko: string;
  bagian: { judul: string; isi: string; kunci: string }[];
  produk: ProdukAa[];
  dibuat: string;
  hash: string;
}

const MAKS_KARTU = 1_100;
const MAKS_BARIS = 700;

/**
 * daftar = daftar/harga semua produk (sudah tercakup peta, jadi tidak diambil lagi untuk konteks);
 * utama..halaman = kartu milik satu produk; umum = info toko.
 */
export type JenisKartu = "umum" | "daftar" | "utama" | "jelas" | "isi" | "faq" | "halaman";
export interface Kartu {
  jenis: JenisKartu;
  produk: string | null;
  /** Teks lengkap (disimpan sebagai dokumen & dipakai pencarian): termasuk link penutup dan kata kunci. */
  teks: string;
  /** Yang dibaca AI: tanpa kata kunci dan link penutup, karena keduanya sudah ada di peta produk. */
  inti: string;
}

// ---------- Kata ----------

const HENTI = new Set(
  "yang dan di ke dari untuk ini itu ada apa apakah ya kak kakak saya aku kamu anda lo gue mau bisa berapa gimana bagaimana kenapa dong sih nih deh aja saja juga atau dengan pada adalah tidak nggak gak ga enggak ngga sudah udah belum akan lagi masih kalau kalo jadi tapi buat dalam semua lain lebih min admin halo hallo hai pak bu mas mbak bang the and for you are how what oke okey baik terima kasih makasih tanya nanya soal tentang pakai pake dipakai dipake harus perlu kami tim punya info".split(" ")
);
/** Kata yang ada di banyak nama produk tapi tidak menunjuk produk tertentu ("cara bikin ...", "ebook ..."). */
const UMUM_NAMA = new Set("bikin jago cara rahasia panduan ebook tool tools produk harga beli belajar ai paket lengkap link materi dapat siap web online otomatis baru chat wa whatsapp prompt kelas naik tutorial akses isi buku orang usaha digital pribadi jam up".split(" "));

/**
 * Kata dasar kira-kira (imbuhan umum bahasa Indonesia & cakap): "pembayarannya", "dibayar", "bayarin" -> "bayar". Tidak
 * harus tepat secara bahasa, cukup sama untuk indeks dan pertanyaan.
 */
export function dasar(kata: string): string {
  let k = kata;
  const buang = (pola: RegExp, sisa: number) => {
    const x = k.replace(pola, "");
    if (x.length >= sisa) k = x;
  };
  buang(/(?:nya|lah|kah|pun|ku|mu)$/, 3);
  buang(/(?:kan|an|in|i)$/, 4);
  buang(/^(?:meng|meny|men|mem|me|peng|peny|pen|pem|per|pe|ber|be|ter|te|di|ke|se)/, 4);
  return k;
}
/** Penanda lampiran di histori chat, bukan kata dari pelanggan. */
const LAMPIRAN = /\[(?:Foto|Lampiran media|Dokumen|Video|Pesan suara|Stiker|Pelanggan )[^\]]*\]/gi;
const kataTeks = (t: string): string[] => t.replace(LAMPIRAN, " ").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((k) => k.length >= 2);
/** Kata yang ikut dihitung: bukan kata umum, sudah jadi kata dasar. */
const kataInti = (t: string): string[] => kataTeks(t).filter((w) => !HENTI.has(w)).map(dasar);
/** Istilah pembeli -> kata yang dipakai di halaman toko (sudah kata dasar); ikut dicari dengan bobot kecil. */
const PADANAN = new Map<string, string[]>(
  [
    [["gaptek", "awam", "pemula", "usia", "tua", "lansia", "ibu"], ["gaptek", "awam", "pemula", "mulai", "coding", "klik"]],
    [["bayar", "transfer", "tf", "qris", "dana", "gopay", "cicil"], ["bayar", "qris", "virtual", "metode"]],
    [["refund", "garansi", "batal", "tipu", "penipuan", "aman", "amanah", "percaya"], ["refund", "garansi", "aman", "uang", "kembali"]],
    [["selamanya", "seumur", "langganan", "bulanan", "perpanjang", "expired", "kadaluarsa"], ["selamanya", "masa", "akses", "sekali", "langganan", "bulanan"]],
    [["hp", "ponsel", "android", "iphone", "laptop", "komputer", "pc"], ["hp", "laptop", "browser"]],
    [["vidio", "video", "format", "pdf"], ["video", "ebook", "pdf", "menit"]],
    [["dikirim", "kirim", "terima", "masuk", "buka", "download", "unduh"], ["akses", "email", "member", "spam"]],
  ].flatMap(([dari, ke]) => dari.map((d): [string, string[]] => [dasar(d), [...new Set(ke.map(dasar))]]))
);
const normal = (t: string): string => ` ${t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ")} `;

// ---------- Susun kartu ----------

const rp = (n: number): string => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const titik = (s: string): string => s.trim().replace(/([^.!?:])$/, "$1.");

/** Baris yang terlalu panjang dipecah di akhir kalimat, supaya satu kartu tetap satu potongan pencarian. */
function pecah(baris: string): string[] {
  const out: string[] = [];
  let sisa = baris.trim();
  while (sisa.length > MAKS_BARIS) {
    const jendela = sisa.slice(0, MAKS_BARIS);
    const t = Math.max(jendela.lastIndexOf(". "), jendela.lastIndexOf("; "), jendela.lastIndexOf("? "));
    const batas = t > MAKS_BARIS / 3 ? t + 1 : jendela.lastIndexOf(" ") > 0 ? jendela.lastIndexOf(" ") : MAKS_BARIS;
    out.push(sisa.slice(0, batas).trim());
    sisa = sisa.slice(batas).trim();
  }
  if (sisa) out.push(sisa);
  return out;
}

/** Kelompokkan baris jadi kartu <= MAKS_KARTU karakter; tiap kartu berdiri sendiri (judul, penutup & kata kunci diulang). */
function kartu(milik: { jenis: JenisKartu; produk?: string }, judul: string, baris: string[], kunci: string, penutup = ""): Kartu[] {
  const hasil: Kartu[] = [];
  let kini: string[] = [];
  const k = kunci.length > 260 ? kunci.slice(0, kunci.lastIndexOf(",", 260)) : kunci;
  const buat = (isi: string[], ke: number): Kartu => {
    const inti = [`${judul}${ke > 1 ? ` (lanjutan ${ke})` : ""}`, ...isi].join("\n");
    return { jenis: milik.jenis, produk: milik.produk ?? null, inti, teks: [inti, ...(penutup ? [penutup] : []), `Kata kunci: ${k}`].join("\n") };
  };
  for (const b of baris.flatMap(pecah)) {
    if (kini.length && buat([...kini, b], hasil.length + 1).teks.length > MAKS_KARTU) {
      hasil.push(buat(kini, hasil.length + 1));
      kini = [];
    }
    kini.push(b);
  }
  if (kini.length || !hasil.length) hasil.push(buat(kini, hasil.length + 1));
  return hasil;
}

function hargaTeks(p: ProdukAa): string {
  if (p.luar) return `${p.harga ? `mulai ${rp(p.harga)} (paket termurah), ` : ""}pilihan paket dan harga terbaru tampil di situsnya`;
  if (p.harga === null) return "belum dijual, harga belum diumumkan";
  return `${rp(p.harga)}${p.hargaCoret ? ` (harga normal ${rp(p.hargaCoret)})` : ""}, sekali bayar`;
}

/** Baris teks bagian -> butir; baris lanjutan (mis. "  J: ..." di FAQ) digabung ke butir sebelumnya. */
function butir(isi: string): string[] {
  const out: string[] = [];
  for (const b of isi.split("\n")) {
    if (!b.trim()) continue;
    if (/^\s+\S/.test(b) && out.length) out[out.length - 1] += ` ${b.trim()}`;
    else out.push(b.trim());
  }
  return out;
}

const tanggalPanjang = (ymd: string): string =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${ymd}T00:00:00+07:00`));

/** Susun data toko jadi kartu-kartu yang ramah pencarian (satu topik per kartu, link & kata kunci di tiap kartu). */
export function susunKartuAa(d: DataAa): Kartu[] {
  const situs = d.situs.replace(/\/+$/, "");
  const semua: Kartu[] = [];
  const satuan = d.produk.filter((p) => p.jenis === "produk");
  const paket = d.produk.filter((p) => p.jenis === "paket");
  const allIn = paket.find((p) => p.id === "all-in");

  // Aturan link & cara beli (yang paling sering ditanya pelanggan WhatsApp)
  semua.push(
    ...kartu(
      { jenis: "umum" },
      "Cara beli produk akbaralatas.com dan link landing page",
      [
        `Semua produk ${d.toko} dijual di website ${situs}. Setiap produk punya landing page (halaman penjualan) sendiri berisi penjelasan lengkap, harga terbaru, dan tombol beli ke checkout.`,
        "Kalau pelanggan tanya cara beli, beli di mana, minta link, mau order, atau tertarik dengan produk tertentu: kirim link landing page produk itu persis seperti di data ini, lalu bilang tinggal klik tombol beli di halaman tersebut. Jangan mengarang atau mengubah link.",
        "Langkah beli: buka link landing page produknya, klik tombol beli, isi nama, email, dan nomor WhatsApp di checkout (akses produk dikirim ke email itu), lalu bayar. Setelah lunas produk langsung masuk Member Area dan dikirim ke email, tanpa perlu kirim bukti transfer.",
        `Kalau produk yang dimaksud belum jelas, tanya dulu kebutuhannya lalu kirim link produk yang paling cocok, atau kirim link katalog semua produk: ${situs}/`,
        ...(allIn ? [`Pertanyaan paket semua produk, bundling, atau beli semua sekaligus: kirim link ${allIn.nama} ${allIn.link}`] : []),
      ],
      "cara beli, beli di mana, belinya gimana, cara order, cara pesan, minta link, link produk, link beli, landing page, website, katalog, order, checkout, mau beli"
    )
  );

  // Batas info isi produk: nilai jualnya ada di materi (aturan tegasnya juga dipasang di sistem AI, knowledge.ts)
  semua.push(
    ...kartu(
      { jenis: "umum" },
      "Batas menjelaskan isi produk (materi berbayar)",
      [
        `Semua produk ${d.toko} adalah produk digital berbayar. Yang boleh disampaikan: apa yang didapat, manfaat, cocok untuk siapa, kebutuhan alat, harga, dan garis besar isi (judul bab/fitur) seperti di landing page.`,
        "Yang TIDAK boleh disampaikan di chat: langkah detail, rumus, strategi, prompt, template, skrip, contoh jadi, atau isi tiap bab, termasuk saat pelanggan minta bocoran, minta sedikit contoh, atau mengaku sudah beli. Jangan juga menggantinya dengan tutorial buatan sendiri.",
        "Jawab dengan satu kalimat gambaran umum, bilang langkah lengkapnya ada di produk, lalu kirim link landing page produknya. Pembeli yang mentok saat praktek: minta nomor pesanan atau email pembelian, lalu serahkan ke tim.",
      ],
      "ajarin, ajari, caranya gimana, cara bikin, step by step, langkah-langkah, tutorial, contoh prompt, prompt-nya, minta prompt, template, bocoran, bocorin, kasih contoh, isi ebook, isi materi, rumusnya, gratis aja, spill"
    )
  );

  // Produk terbaru: ditulis dari tanggal rilis, jadi produk baru langsung jadi jawaban "ada produk baru apa?"
  const baru = satuan.filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.rilis ?? "")).sort((a, b) => b.rilis!.localeCompare(a.rilis!) || a.id.localeCompare(b.id));
  if (baru.length)
    semua.push(
      ...kartu(
        { jenis: "umum" },
        "Produk terbaru akbaralatas.com (urut dari yang paling baru)",
        baru.slice(0, 5).map((p) => `- ${p.nama}, rilis ${tanggalPanjang(p.rilis!)}: ${hargaTeks(p)}. Link: ${p.link}`),
        "produk baru, produk terbaru, paling baru, baru rilis, new release, launching, update produk"
      )
    );

  // Daftar semua produk + harga + link, per kategori
  const kategori = new Map<string, ProdukAa[]>();
  for (const p of satuan) {
    if (!kategori.has(p.kategori)) kategori.set(p.kategori, []);
    kategori.get(p.kategori)!.push(p);
  }
  const barisDaftar = (p: ProdukAa) => `- ${p.nama}: ${hargaTeks(p)}. Link: ${p.link}`;
  semua.push(
    ...kartu(
      { jenis: "daftar" },
      `Daftar semua produk akbaralatas.com (${satuan.length} produk satuan${paket.length ? ` + ${paket.length} paket` : ""})`,
      [
        `Ini daftar lengkap produk yang dijual di ${situs}. Produk yang tidak ada di daftar ini tidak dijual. Kategorinya: ${[...kategori.keys()].join(", ")}${paket.length ? ", dan Paket" : ""}.`,
        ...[...kategori].map(([k, ps]) => `- ${k}: ${ps.map((p) => p.nama).join(", ")}.`),
        ...(paket.length ? [`- Paket: ${paket.map((p) => p.nama).join(", ")}.`] : []),
      ],
      "produk apa saja, jual apa aja, ada produk apa, daftar produk, list produk, katalog, semua produk, pilihan produk, kategori"
    )
  );
  for (const [k, ps] of kategori)
    semua.push(...kartu({ jenis: "daftar" }, `Harga dan link produk kategori ${k}`, ps.map(barisDaftar), `daftar harga, price list, harga, berapa, link, ${k.toLowerCase()}, ${ps.map((p) => p.nama.toLowerCase()).join(", ")}`));
  if (paket.length) semua.push(...kartu({ jenis: "daftar" }, "Harga dan link paket", paket.map(barisDaftar), "paket, bundling, bundle, paket hemat, paket lengkap, beli semua, harga paket"));

  // Per produk / paket
  for (const p of d.produk) {
    const kunci = [p.nama.toLowerCase(), ...sebutanLain(p).map((x) => x.toLowerCase()), ...p.kataKunci.map((x) => x.toLowerCase())].filter((x, i, a) => a.indexOf(x) === i).join(", ");
    const link = `Link beli ${p.nama}: ${p.link}`;
    const milik = (jenis: JenisKartu) => ({ jenis, produk: p.id });
    const utama = [
      `${p.nama} adalah ${p.jenis === "paket" ? "paket" : "produk digital"} dari ${d.toko}${p.jenis === "produk" ? `, kategori ${p.kategori}` : ""}.${p.subjudul ? ` ${titik(p.subjudul)}` : ""}`,
      `- Harga ${p.nama}: ${hargaTeks(p)}.`,
      `- Landing page (link beli): ${p.link}`,
      p.luar
        ? `- Cara beli: buka ${p.link}, lalu daftar dan pilih paketnya langsung di situs itu (pembayarannya terpisah dari akbaralatas.com).`
        : `- Cara beli: buka ${p.link}, klik tombol beli, isi data di checkout, lalu bayar.`,
      ...(p.label ? [`- Label di website: ${p.label}.`] : []),
      ...(p.judul ? [`- ${titik(p.judul)}`] : []),
      ...(p.isiPaket.length ? [`- Isi ${p.nama} (${p.isiPaket.length} produk): ${p.isiPaket.join(", ")}.`] : []),
      ...(p.voucher ? [`- Bonus voucher: ${p.voucher.judul}. ${p.voucher.keterangan}`.trim()] : []),
      `- Isi lengkap materi ${p.nama} hanya untuk pembeli: di chat cukup garis besar & manfaatnya, lalu kirim link belinya.`,
    ];
    semua.push(...kartu(milik("utama"), `Produk: ${p.nama}`, utama, `${kunci}, harga, berapa, link, beli, cara beli, order`));

    const jelas = [
      ...(p.deskripsi ? [titik(p.deskripsi)] : []),
      ...p.keunggulan.map((x) => `- Keunggulan: ${x}`),
      ...p.masalah.map((x) => `- Masalah yang dibereskan: ${x}`),
      ...(p.cocok.length ? [`- Cocok buat: ${p.cocok.join(", ")}.`] : []),
    ];
    if (jelas.length) semua.push(...kartu(milik("jelas"), `Penjelasan ${p.nama}`, jelas, `${kunci}, apa itu, isinya apa, cocok buat siapa, manfaat, kelebihan`, link));

    const isi = [
      ...p.isi.map((x) => `- ${p.isiJudul ? "" : "Isi: "}${x.judul}${x.teks ? `: ${x.teks}` : ""}`),
      ...p.dapat.map((x) => `- Yang didapat: ${x}`),
      ...p.langkah.map((x, i) => `${i + 1}. ${x.judul}${x.teks ? `: ${x.teks}` : ""}`),
    ];
    if (isi.length) semua.push(...kartu(milik("isi"), `Isi dan yang didapat ${p.nama}${p.isiJudul ? ` (${p.isiJudul})` : ""}`, isi, `${kunci}, isi, dapat apa, materi, bab, modul, cara pakai, langkah`, link));

    if (p.faq.length) semua.push(...kartu(milik("faq"), `Tanya jawab ${p.nama}`, p.faq.map((f) => `- T: ${f.t} J: ${f.j}`), `${kunci}, pertanyaan, bisa, gimana, apakah, perlu, harus`, link));

    if (p.teksHalaman) semua.push(...kartu(milik("halaman"), `Isi halaman penjualan ${p.nama}`, p.teksHalaman.split("\n").filter((b) => b.trim()), kunci, `${link} (harga resmi: ${hargaTeks(p)})`));
  }

  // Info toko, cara bayar, kelas member, Member Area, refund, S&K, FAQ, kontak
  for (const b of d.bagian) {
    const judul = `${b.judul.charAt(0)}${b.judul.slice(1).toLowerCase()} (akbaralatas.com)`;
    semua.push(...kartu({ jenis: "umum" }, judul, butir(b.isi), b.kunci || b.judul.toLowerCase()));
  }
  return semua;
}

// ---------- Peta produk ----------

/** Nama alat/bagian di dalam produk yang sering dipakai pelanggan sebagai nama produknya ("yang timelapse generator"). */
const NAMA_ALAT = /\b(?:tools?|generator|kalkulator|robot|gems)\b/i;

/** Sebutan lain sebuah produk, otomatis dari datanya: alias dari akbaralatas.com + nama alat di isi/yang didapat. */
export function sebutanLain(p: ProdukAa): string[] {
  const alat = [...p.isi.map((x) => x.judul), ...p.dapat.filter((x) => /^akses /i.test(x))].filter((x) => NAMA_ALAT.test(x) && x.length <= 60).slice(0, 3);
  const alias = p.kataKunci.filter((x) => x.includes(" ") || /[A-Z]/.test(x));
  // Sebutan yang tidak menambah kata baru ("Ebook Rahasia Konten AI Viral" untuk "Rahasia Konten AI Viral") dilewati
  const lihat = new Set(kataTeks(p.nama).map(dasar));
  return [...alias, ...alat].filter((x) => {
    const kata = kataTeks(x).filter((w) => !UMUM_NAMA.has(w)).map(dasar);
    if (kata.every((w) => lihat.has(w))) return false;
    kata.forEach((w) => lihat.add(w));
    return true;
  });
}

const potongKata = (s: string, maks: number): string => {
  if (s.length <= maks) return s;
  const t = s.lastIndexOf(" ", maks);
  return `${s.slice(0, t > maks / 2 ? t : maks).replace(/[\s,;:.]+$/, "")}…`;
};
function gabungSampai(daftar: string[], maks: number, pemisah: string): string {
  let out = "";
  for (const x of daftar) {
    if (out && out.length + pemisah.length + x.length > maks) break;
    out += out ? pemisah + x : potongKata(x, maks);
  }
  return out;
}

/** Tingkat kepadatan peta: dipakai yang pertama muat di anggaran. Nama, harga, dan link tidak pernah dibuang. */
const TINGKAT = [
  { sebutan: 130, guna: 120, bentuk: 110 },
  { sebutan: 90, guna: 90, bentuk: 60 },
  { sebutan: 60, guna: 60, bentuk: 0 },
  { sebutan: 40, guna: 0, bentuk: 0 },
  { sebutan: 0, guna: 0, bentuk: 0 },
];

export function susunPeta(d: DataAa, anggaran: number): string {
  const baris = (p: ProdukAa, t: (typeof TINGKAT)[number]): string => {
    const sebutan = t.sebutan ? gabungSampai(sebutanLain(p), t.sebutan, ", ") : "";
    const guna = t.guna ? potongKata(p.subjudul || p.deskripsi || p.judul, t.guna) : "";
    const bentuk = t.bentuk ? gabungSampai(p.isiPaket.length ? [`isi paket: ${p.isiPaket.join(", ")}`] : p.dapat, t.bentuk, "; ") : "";
    const harga = p.luar ? `${p.harga ? `mulai ${rp(p.harga)}, ` : ""}paket lengkap lihat di situsnya` : p.harga === null ? "belum dijual" : `${rp(p.harga)}${p.hargaCoret ? ` (normal ${rp(p.hargaCoret)})` : ""}`;
    return `- ${p.nama}${sebutan ? ` [sebutan lain: ${sebutan}]` : ""}${guna ? `: ${guna}` : ""}${bentuk ? ` | dapat: ${bentuk}` : ""} | ${harga} | ${p.link}`;
  };
  let teks = "";
  for (const t of TINGKAT) {
    const kelompok = new Map<string, string[]>();
    for (const p of d.produk) {
      const k = p.jenis === "paket" ? "Paket" : p.kategori;
      if (!kelompok.has(k)) kelompok.set(k, []);
      kelompok.get(k)!.push(baris(p, t));
    }
    teks = [...kelompok].map(([k, b]) => `${k}:\n${b.join("\n")}`).join("\n");
    if (teks.length <= anggaran) return teks;
  }
  return teks; // ratusan produk: tetap semua nama, harga, dan link (tidak ada produk yang hilang diam-diam)
}

// ---------- Indeks pencarian (BM25) ----------

/** Jarak salah ketik (sisip/hapus/ganti/tukar) dengan batas; > batas = batas + 1. */
function jarak(a: string, b: string, batas: number): number {
  if (Math.abs(a.length - b.length) > batas) return batas + 1;
  let lalu2: number[] = [];
  let lalu = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const kini = [i];
    let min = i;
    for (let j = 1; j <= b.length; j++) {
      const biaya = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(lalu[j] + 1, kini[j - 1] + 1, lalu[j - 1] + biaya);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, lalu2[j - 2] + 1);
      kini.push(v);
      if (v < min) min = v;
    }
    if (min > batas) return batas + 1;
    lalu2 = lalu;
    lalu = kini;
  }
  return lalu[b.length];
}

interface ProdukIndeks {
  id: string;
  nama: string;
  link: string;
  kata: Map<string, number>;
}
export interface Otak {
  kartu: Kartu[];
  peta: string;
  jumlahProduk: number;
  produk: ProdukIndeks[];
  /** Nama & sebutan (dinormalkan, terpanjang dulu) yang bila muncul utuh pasti menunjuk produknya. */
  frasa: { id: string; teks: string }[];
  kosakata: string[];
  pos: Map<string, [number, number][]>;
  panjang: number[];
  rata: number;
  /** Kata -> jumlah produk yang nama/sebutannya memuatnya. */
  dfProduk: Map<string, number>;
  kataProduk: string[];
}

/** Anggaran karakter konteks: peta selalu ikut, rincian mengikuti pertanyaan. */
export const ANGGARAN_PETA = 6_500;
const ANGGARAN_RINCI = 5_800;
const ANGGARAN_SATU_PRODUK = 3_700;
const ANGGARAN_BANYAK_PRODUK = 4_200;
const ANGGARAN_TANPA_PRODUK = 4_200;
const MAKS_PRODUK = 3;

export function bangunOtak(d: DataAa): Otak {
  const daftar = susunKartuAa(d);
  const pos = new Map<string, [number, number][]>();
  const panjang: number[] = [];
  daftar.forEach((k, i) => {
    const tf = new Map<string, number>();
    const kata = kataInti(k.teks.replace(/https?:\/\/\S+/g, " "));
    for (const w of kata) tf.set(w, (tf.get(w) ?? 0) + 1);
    panjang.push(kata.length);
    for (const [w, n] of tf) {
      const p = pos.get(w);
      if (p) p.push([i, n]);
      else pos.set(w, [[i, n]]);
    }
  });
  const produk = d.produk.map((p): ProdukIndeks => {
    const kata = new Map<string, number>();
    const isi = (teks: string, bobot: number) => {
      for (const w of kataTeks(teks)) if (!HENTI.has(w) && !UMUM_NAMA.has(w)) kata.set(dasar(w), Math.max(kata.get(dasar(w)) ?? 0, bobot));
    };
    isi(p.nama, BOBOT_NAMA);
    for (const s of sebutanLain(p)) isi(s, 2.5);
    isi(p.id.replace(/-/g, " "), 2.5);
    isi(p.link.split("/").pop() ?? "", 2);
    isi(p.kataKunci.join(" "), 1.5);
    isi(p.subjudul, 1.5);
    return { id: p.id, nama: p.nama, link: p.link.toLowerCase(), kata };
  });
  const frasa = d.produk
    .flatMap((p) => [...new Set([p.nama, ...p.kataKunci, ...sebutanLain(p)].map(normal))].map((teks) => ({ id: p.id, teks })))
    .filter((f) => f.teks.length > 7 && f.teks.trim().includes(" ") && f.teks.trim().split(" ").some((w) => !HENTI.has(w) && !UMUM_NAMA.has(w)))
    .sort((a, b) => b.teks.length - a.teks.length);
  // Kekhasan: kata di nama produk yang juga ramai di kartu produk lain ("foto", "up", "gratis") bukan penunjuk kuat
  for (const p of produk)
    for (const [w, bobot] of p.kata) {
      const kena = pos.get(w) ?? [];
      const milik = kena.filter(([i]) => daftar[i].produk === p.id).length;
      p.kata.set(w, bobot * Math.min(1, (bobot === BOBOT_NAMA ? 0.7 : 0.4) + milik / Math.max(1, kena.length)));
    }
  const dfProduk = new Map<string, number>();
  for (const p of produk) for (const w of p.kata.keys()) dfProduk.set(w, (dfProduk.get(w) ?? 0) + 1);
  return {
    kartu: daftar,
    peta: susunPeta(d, ANGGARAN_PETA),
    jumlahProduk: d.produk.length,
    produk,
    frasa,
    kosakata: [...pos.keys()],
    pos,
    panjang,
    rata: panjang.reduce((a, b) => a + b, 0) / Math.max(1, panjang.length),
    dfProduk,
    kataProduk: [...dfProduk.keys()],
  };
}

/** Kata pencarian dari pesan: tanpa kata umum, kata dasar, plus gabungan dua kata ("time lapse" -> "timelapse"). */
function kataCari(pesan: string, lewati?: Set<string>): string[] {
  const mentah = kataTeks(pesan.replace(/https?:\/\/\S+/g, " "));
  const out = new Set(mentah.filter((k) => !HENTI.has(k) && !lewati?.has(k)).map(dasar));
  for (let i = 1; i < mentah.length; i++) if (mentah[i - 1].length >= 3 && mentah[i].length >= 3) out.add(dasar(mentah[i - 1] + mentah[i]));
  return [...out].slice(0, 60);
}

/** Kata di kosakata yang cocok: sama, berawalan sama (≥ 4 huruf), atau bila tidak ada sama sekali: salah ketik ringan. */
function cocokKata(kata: string, kosakata: string[], ada: (k: string) => boolean): string[] {
  // Awalan harus sebagian besar kata itu: "shop" -> "shopee" ya, "chat" -> "chatgpt" tidak
  const kena = kata.length >= 4 ? kosakata.filter((w) => w.startsWith(kata) && kata.length >= w.length * 0.6) : ada(kata) ? [kata] : [];
  if (kena.length || kata.length < 5) return kena;
  const batas = kata.length >= 8 ? 2 : 1;
  return kosakata.filter((w) => w.length >= 5 && w[0] === kata[0] && jarak(kata, w, batas) <= batas);
}

/** Skor produk: di atas KUAT = ada kata/nama khas produk itu; LEMAH = hanya mirip (dipakai bila tidak ada petunjuk lain). */
const BOBOT_NAMA = 3;
const SKOR_KUAT = 6;
const SKOR_LEMAH = 3.5;

const idf = (n: number, df: number): number => Math.log(1 + (n - df + 0.5) / (df + 0.5));

/** Produk yang ditunjuk sebuah teks, dari yang paling yakin. Kosong = tidak menunjuk produk tertentu. */
export function produkDisebut(o: Otak, teks: string): { id: string; skor: number }[] {
  const n = o.produk.length;
  const kecil = teks.toLowerCase();
  let rapi = normal(teks.replace(/https?:\/\/\S+/g, " "));
  const pasti = new Map<string, number>();
  // Link (balasan AI selalu membawanya) lalu nama/sebutan utuh: penunjuk paling kuat. Frasa terpanjang dulu dan kata yang
  // sudah terpakai dibuang, supaya "Master Claude Ads" tidak ikut menunjuk semua produk yang memuat kata "Claude".
  for (const p of o.produk) {
    const i = kecil.indexOf(p.link);
    if (i >= 0 && !/[a-z0-9-]/.test(kecil[i + p.link.length] ?? "")) pasti.set(p.id, 12);
  }
  for (const f of o.frasa)
    if (rapi.includes(f.teks)) {
      pasti.set(f.id, (pasti.get(f.id) ?? 0) + 12);
      rapi = rapi.replaceAll(f.teks, " | ");
    }
  const cocok = kataCari(rapi, UMUM_NAMA)
    .map((k) => cocokKata(k, o.kataProduk, (x) => o.dfProduk.has(x)))
    .filter((c) => c.length);
  const skor = o.produk.map((p) => {
    let s = pasti.get(p.id) ?? 0;
    for (const c of cocok) {
      let terbaik = 0;
      for (const w of c) terbaik = Math.max(terbaik, (p.kata.get(w) ?? 0) * idf(n, o.dfProduk.get(w)!));
      s += terbaik;
    }
    return { id: p.id, skor: Math.min(s, 12) };
  });
  const urut = skor.filter((x) => x.skor >= SKOR_LEMAH).sort((a, b) => b.skor - a.skor);
  return urut.filter((x) => x.skor >= urut[0].skor * 0.5);
}

/**
 * Obrolan dengan pesan pembuka dari aplikasi lain (konteks-luar-def.ts): isian template yang menunjuk tepat satu produk
 * menggantikan seluruh teks pembukanya, karena kata manfaat dan nama usaha di teks itu bisa ikut menunjuk produk lain.
 * Pembuka yang sudah jauh di belakang (atau belum tercatat) menjadi petunjuk paling lama. Tanpa isian yang jelas,
 * obrolannya tidak diubah.
 */
export function laluTawaran(o: Otak, lalu: string[], tawaran: { isian: string[]; adalahPembuka: (teks: string) => boolean }): string[] {
  let pilih: { teks: string; skor: number } | null = null;
  for (const teks of tawaran.isian) {
    const s = produkDisebut(o, teks);
    if (s.length === 1 && s[0].skor >= SKOR_KUAT && s[0].skor > (pilih?.skor ?? 0)) pilih = { teks, skor: s[0].skor };
  }
  if (!pilih) return lalu;
  const { teks } = pilih;
  const ada = lalu.some(tawaran.adalahPembuka);
  return ada ? lalu.map((t) => (tawaran.adalahPembuka(t) ? teks : t)) : [...lalu, teks];
}

/**
 * Produk yang sedang dibahas. Produk yang disebut di pesan sekarang selalu ikut; pesan yang menggantung ("isinya apa?",
 * "bisa buat pemula?") memakai produk terakhir di obrolan (terbaru dulu). Bila AI baru mengirim daftar banyak produk,
 * produk dari obrolan yang lebih lama hanya dipakai kalau ada di daftar itu ("yang pertama" merujuk daftarnya).
 */
export function produkDibahas(o: Otak, pesan: string, lalu: string[]): string[] {
  const kini = produkDisebut(o, pesan);
  const kuat = kini.length > 0 && kini[0].skor >= SKOR_KUAT;
  const pilih = kini.slice(0, MAKS_PRODUK).map((x) => x.id);
  if (kuat && pilih.length > 1) return pilih;
  let daftar: Set<string> | null = null;
  for (const t of lalu) {
    const s = produkDisebut(o, t);
    if (!s.length || s[0].skor < SKOR_KUAT) continue;
    if (s.length > MAKS_PRODUK) {
      daftar ??= new Set(s.map((x) => x.id));
      continue;
    }
    const dulu = s.map((x) => x.id).filter((id) => !daftar || daftar.has(id));
    if (!dulu.length) break;
    return kuat ? [...new Set([...pilih, ...dulu])].slice(0, 2) : [...new Set([...dulu.slice(0, 2), ...pilih.slice(0, 1)])];
  }
  return pilih;
}

/** Skor BM25 semua kartu untuk pesan (bobot 1) dan pesan pelanggan sebelumnya (bobot kecil, sekadar petunjuk). */
function skorKartu(o: Otak, pesan: string, sebelumnya: string): Float64Array {
  const skor = new Float64Array(o.kartu.length);
  const kini = kataCari(pesan);
  const dulu = kataCari(sebelumnya).filter((k) => !kini.includes(k));
  const padan = [...new Set(kini.flatMap((k) => PADANAN.get(k) ?? []))].filter((k) => !kini.includes(k));
  const N = o.kartu.length;
  for (const [kata, bobot] of [...kini.map((k) => [k, 1] as const), ...padan.map((k) => [k, 0.5] as const), ...dulu.map((k) => [k, 0.25] as const)]) {
    const tf = new Map<number, number>();
    for (const w of cocokKata(kata, o.kosakata, (x) => o.pos.has(x))) for (const [i, n] of o.pos.get(w)!) tf.set(i, (tf.get(i) ?? 0) + n);
    if (!tf.size) continue;
    const b = idf(N, tf.size) * bobot;
    for (const [i, n] of tf) skor[i] += (b * n * 2.2) / (n + 1.2 * (0.4 + (0.6 * o.panjang[i]) / o.rata));
  }
  return skor;
}

const URUT_JENIS: Record<JenisKartu, number> = { utama: 0, faq: 1, isi: 2, jelas: 3, halaman: 4, umum: 5, daftar: 6 };

export interface HasilOtak {
  teks: string;
  /** Id produk yang dikenali sedang dibahas (untuk uji & diagnosis). */
  produk: string[];
}

/** Konteks untuk satu pesan: peta semua produk + rincian produk yang dibahas + info toko yang cocok. */
export function cariOtak(o: Otak, pesan: string, lalu: string[] = [], sebelumnya = ""): HasilOtak {
  const produk = produkDibahas(o, pesan, lalu);
  const skor = skorKartu(o, pesan, sebelumnya);
  const bagian = [`## DAFTAR PRODUK (lengkap, ${o.jumlahProduk} yang tampil di website saat ini)\n${o.peta}`];
  let sisa = ANGGARAN_RINCI;

  for (const id of produk) {
    let jatah = Math.min(sisa, produk.length === 1 ? ANGGARAN_SATU_PRODUK : Math.floor(ANGGARAN_BANYAK_PRODUK / produk.length));
    // Kartu utama selalu ikut; sisanya menurut kecocokan dengan pertanyaan (tanpa kecocokan: tanya jawab & isi dulu)
    const milik = o.kartu
      .map((k, i) => ({ k, s: k.jenis === "utama" ? Infinity : skor[i] }))
      .filter((x) => x.k.produk === id)
      .sort((a, b) => b.s - a.s || URUT_JENIS[a.k.jenis] - URUT_JENIS[b.k.jenis]);
    const isi: string[] = [];
    for (const { k } of milik) {
      if (k.inti.length > jatah) continue;
      isi.push(k.inti);
      jatah -= k.inti.length;
      sisa -= k.inti.length;
    }
    if (isi.length) bagian.push(`## RINCIAN PRODUK YANG SEDANG DIBAHAS: ${o.produk.find((p) => p.id === id)!.nama}\n${isi.join("\n\n")}`);
  }

  // Info toko; bila produknya belum jelas, kartu produk yang paling cocok ikut bersaing (mis. "yang bisa bikin video")
  const puncak = skor.reduce((a, b) => Math.max(a, b), 0);
  const calon = o.kartu
    .map((k, i) => ({ k, s: skor[i] }))
    .filter((x) => x.s > 0 && (x.k.jenis === "umum" || (!produk.length && x.k.jenis !== "daftar")))
    .sort((a, b) => b.s - a.s);
  if (!produk.length) sisa = Math.min(sisa, ANGGARAN_TANPA_PRODUK);
  const umum: string[] = [];
  for (const { k, s } of calon) {
    if (s < Math.max(calon[0].s * 0.5, puncak * 0.4)) break;
    if (k.produk && s < calon[0].s * 0.7) continue;
    if (k.inti.length > sisa) continue;
    umum.push(k.inti);
    sisa -= k.inti.length;
  }
  if (umum.length) bagian.push(`## INFO TERKAIT\n${umum.join("\n\n")}`);
  return { teks: bagian.join("\n\n"), produk };
}
