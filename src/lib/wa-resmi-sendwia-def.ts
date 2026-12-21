import { variabelTemplat } from "./wa-resmi-def";

/**
 * Definisi murni (tanpa I/O) nomor WhatsApp resmi lewat SendWia di jalur resmi per nomor (wa-resmi.ts,
 * wa-resmi-sendwia.ts). Rencana: docs/plans/2026-12-19-clorismen-wa-resmi.md.
 *
 * Biaya: chat yang kita mulai = template (selalu berbayar). Balasan dalam 24 jam = pesan layanan, gratis 1.000 per nomor
 * per bulan dari Meta (reset tiap awal bulan, sisanya hangus). Mendekati batas itu, balasan dijawab satu pesan berisi
 * tautan ke nomor QR cadangan, dan AI melanjutkan di sana tanpa biaya WhatsApp.
 */

export type Penyedia = "meta" | "sendwia";
export const penyediaSah = (v: unknown): v is Penyedia => v === "meta" || v === "sendwia";

/** Jatah pesan layanan gratis Meta per nomor per bulan. */
export const JATAH_GRATIS = 1_000;
/** Mulai pindah ke nomor cadangan pada balasan ke-sekian (sisa = cadangan untuk pesan tautan & selisih hitungan). */
export const BATAS_GRATIS_BAWAAN = 900;
export const BATAS_GRATIS_MIN = 0;
export const BATAS_GRATIS_MAKS = JATAH_GRATIS;
/** Pagar biaya satu balasan (Rp): SendWia menolak bila biayanya lebih dari ini. */
export const MAKS_BIAYA_LAYANAN = 700;
/** Pagar biaya satu template (Rp). */
export const MAKS_BIAYA_TEMPLAT = 5_000;
/** Tautan pindah paling sering sekali per pelanggan dalam rentang ini. */
export const JEDA_TAUTAN_DTK = 24 * 3600;
/** Saat dialihkan, AI di nomor resmi diam di chat itu selama ini (pesan berikutnya tetap tercatat). */
export const JEDA_AI_DIALIHKAN_DTK = 24 * 3600;
export const PESAN_PINDAH_BAWAAN = "Terima kasih sudah menghubungi kami 🙏 Supaya bisa kami balas lebih cepat, lanjutkan chat di nomor ini ya:\n{tautan}";

export const POLA_KEY_SENDWIA = /^swk_[A-Za-z0-9_-]{8,200}$/;
export const POLA_AKUN_SENDWIA = /^[A-Za-z0-9_-]{1,100}$/;

/** Bulan WIB (YYYYMM) dari detik epoch: jatah Meta di-reset tiap awal bulan. */
export function bulanWib(detik: number): number {
  const d = new Date((detik + 7 * 3600) * 1000);
  return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
}

export interface PakaiBulan {
  bulan: number;
  /** Pesan layanan (non-template) terkirim. */
  layanan: number;
  /** Pesan layanan yang ternyata ditagih (jatah gratis habis di Meta). */
  layanan_berbayar: number;
  templat: number;
  /** Pesan tautan pindah ke nomor cadangan. */
  tautan: number;
  /** Total biaya (Rp) menurut SendWia. */
  biaya: number;
}
export const pakaiKosong = (bulan: number): PakaiBulan => ({ bulan, layanan: 0, layanan_berbayar: 0, templat: 0, tautan: 0, biaya: 0 });

export type ModeJatah = "gratis" | "tautan";
/** tautan = balasan dialihkan ke nomor cadangan. Tanpa nomor cadangan AI tetap menjawab di nomor resmi. */
export function modeJatah(p: Pick<PakaiBulan, "layanan" | "layanan_berbayar">, batas: number, adaCadangan: boolean): ModeJatah {
  return adaCadangan && (p.layanan >= batas || p.layanan_berbayar > 0) ? "tautan" : "gratis";
}

// ---------- Setelan nomor ----------

export interface SetelanSendwia {
  cadangan_id?: number | null;
  batas_gratis?: number;
  pesan_pindah?: string | null;
}

/** Kolom setelan dari API (hanya yang dikirim). */
export function rapikanSetelan(v: Record<string, unknown>): { galat: string } | { data: SetelanSendwia } {
  const out: SetelanSendwia = {};
  if ("nomor_cadangan_id" in v) {
    const c = v.nomor_cadangan_id;
    if (c === null || c === "") out.cadangan_id = null;
    else {
      const n = Number(c);
      if (!Number.isSafeInteger(n) || n <= 0) return { galat: "nomor_cadangan_id harus id nomor (angka) atau null." };
      out.cadangan_id = n;
    }
  }
  if ("batas_gratis" in v) {
    const n = Number(v.batas_gratis);
    if (!Number.isInteger(n) || n < BATAS_GRATIS_MIN || n > BATAS_GRATIS_MAKS) return { galat: `batas_gratis harus bilangan bulat ${BATAS_GRATIS_MIN}–${BATAS_GRATIS_MAKS}.` };
    out.batas_gratis = n;
  }
  if ("pesan_pindah" in v) {
    const p = v.pesan_pindah;
    if (p === null || p === "") out.pesan_pindah = null;
    else {
      if (typeof p !== "string") return { galat: "pesan_pindah harus teks atau null." };
      const t = p.replace(/\u0000/g, "").trim();
      if (!t.includes("{tautan}")) return { galat: "pesan_pindah wajib memuat {tautan} (diganti tautan wa.me ke nomor cadangan)." };
      if (t.length > 600) return { galat: "pesan_pindah maksimal 600 karakter." };
      out.pesan_pindah = t;
    }
  }
  return { data: out };
}

export const tautanPindah = (wa: string, teks: string): string => `https://wa.me/${wa}?text=${encodeURIComponent(teks)}`;
export const isiPesanPindah = (pola: string | null | undefined, tautan: string): string => (pola || PESAN_PINDAH_BAWAAN).replace("{tautan}", tautan);
/** Pertanyaan pelanggan menjadi isi awal chat di nomor cadangan (tinggal tekan kirim). */
export const teksAwalPindah = (isi: string): string => isi.replace(/\s+/g, " ").trim().slice(0, 160) || "Halo, saya mau lanjut tanya.";

// ---------- Template ----------

export const KATEGORI_SENDWIA = ["UTILITY", "MARKETING"] as const;
export type KategoriSendwia = (typeof KATEGORI_SENDWIA)[number];

export interface TombolTemplat {
  teks: string;
  /** https://...; boleh diakhiri {{1}} (diisi per pesan lewat `tombol` saat mengirim). */
  url: string;
  /** Contoh isi {{1}} untuk peninjau Meta. */
  contoh?: string;
}
export interface EkstraTemplat {
  tombol?: TombolTemplat;
  footer?: string;
}
export const tombolDinamis = (e: EkstraTemplat | null | undefined): boolean => !!e?.tombol?.url.endsWith("{{1}}");

/** Tombol URL & footer template dari API. */
export function rapikanEkstra(v: Record<string, unknown>): { galat: string } | { data: EkstraTemplat } {
  const out: EkstraTemplat = {};
  const t = v.tombol;
  if (t !== undefined && t !== null) {
    if (typeof t !== "object") return { galat: "tombol harus objek {teks, url, contoh?}." };
    const o = t as Record<string, unknown>;
    const teks = typeof o.teks === "string" ? o.teks.trim() : "";
    const url = typeof o.url === "string" ? o.url.trim() : "";
    if (!teks || teks.length > 25) return { galat: "tombol.teks wajib, maksimal 25 karakter." };
    if (!/^https:\/\/[^\s{}]+(\{\{1\}\})?$/.test(url) || url.length > 2000) return { galat: "tombol.url harus https://… tanpa spasi; {{1}} hanya boleh di akhir." };
    const dinamis = url.endsWith("{{1}}");
    const contoh = typeof o.contoh === "string" ? o.contoh.trim() : "";
    if (dinamis && (!contoh || contoh.length > 200 || /\s/.test(contoh))) return { galat: "tombol.contoh wajib untuk url berakhiran {{1}} (contoh isi {{1}}, tanpa spasi, maks 200)." };
    out.tombol = { teks, url, ...(dinamis ? { contoh } : {}) };
  }
  const f = v.footer;
  if (f !== undefined && f !== null && f !== "") {
    if (typeof f !== "string" || f.trim().length > 60 || /\{\{/.test(f)) return { galat: "footer maksimal 60 karakter, tanpa variabel." };
    out.footer = f.trim();
  }
  return { data: out };
}

/** Kategori template dari API (bawaan MARKETING, sama dengan jalur Meta). */
export const rapikanKategori = (v: unknown): KategoriSendwia | null =>
  v === undefined || v === null ? "MARKETING" : typeof v === "string" && (KATEGORI_SENDWIA as readonly string[]).includes(v.toUpperCase()) ? (v.toUpperCase() as KategoriSendwia) : null;

/** {{nama}} {{produk}} -> {{var1}} {{var2}} (format SendWia), urutan = urutan kemunculan. */
export function bodySendwia(isi: string): { body: string; urutan: string[] } {
  const urutan = variabelTemplat(isi);
  const body = isi.replace(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/g, (_, n: string) => `{{var${urutan.indexOf(n) + 1}}}`);
  return { body, urutan };
}

/** Nilai variabel template: satu baris, tanpa kurung kurawal, maks 200 karakter, tidak kosong. */
export const rapikanNilaiSw = (v: unknown, cadangan = "-"): string =>
  (typeof v === "string" || typeof v === "number" ? String(v) : "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/[{}]/g, "")
    .trim()
    .slice(0, 200) || cadangan;

const CADANGAN_SW: Record<string, string> = { nama: "Kak", usaha: "kami" };

/** Nilai per variabel template, urut seperti isinya. Variabel yang tidak dikirim: "Kak"/"kami"/"-". */
export function nilaiTemplat(isi: string, variabel: Record<string, unknown>): string[] {
  return variabelTemplat(isi).map((n) => rapikanNilaiSw(variabel[n], CADANGAN_SW[n] ?? "-"));
}

/** Variabel yang wajib dikirim (selain nama/usaha yang punya cadangan) tapi kosong. */
export const variabelKurang = (isi: string, variabel: Record<string, unknown>): string[] =>
  variabelTemplat(isi).filter((n) => !(n in CADANGAN_SW) && !rapikanNilaiSw(variabel[n], "").length);

/** Komponen format Meta yang diminta SendWia untuk kirim template. */
export function komponenSendwia(nilai: string[], tombol?: string | null) {
  return [
    ...(nilai.length ? [{ type: "body", parameters: nilai.map((text) => ({ type: "text", text })) }] : []),
    ...(tombol ? [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: tombol }] }] : []),
  ];
}

/** Isi tombol dinamis per pesan: tanpa spasi, maks 200. */
export const rapikanTombol = (v: unknown): string | null => {
  const s = typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
  return s && s.length <= 200 && !/\s/.test(s) ? s : null;
};

/** Teks yang diterima pelanggan (isi + tombol + footer), untuk histori AI & riwayat. */
export function teksTemplat(isi: string, nilai: string[], ekstra: EkstraTemplat | null | undefined): string {
  const urut = variabelTemplat(isi);
  const badan = isi.replace(/\{\{\s*([a-z_][a-z0-9_]*)\s*\}\}/g, (_, n: string) => nilai[urut.indexOf(n)] ?? "");
  return [badan, ekstra?.tombol ? `[${ekstra.tombol.teks}]` : "", ekstra?.footer ?? ""].filter(Boolean).join("\n\n");
}

/** Status SendWia/Meta -> kode ack Baileys (0 gagal, 2 terkirim, 3 sampai, 4 dibaca). */
export const ackSendwia = (s: unknown): number | null => (s === "sent" ? 2 : s === "delivered" ? 3 : s === "read" ? 4 : s === "failed" ? 0 : null);
