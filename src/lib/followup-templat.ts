import { MASA_ID } from "./jaminan-def";
import { MEREK } from "./merek";
import { ALAMAT_BAYAR } from "./tautan-bayar-def";
import type { KodeTahap } from "./wa-resmi-def";
import type { EkstraTemplat } from "./wa-resmi-sendwia-def";

/**
 * Template follow-up nomor CS ChatGerCep (GercepBot) di WhatsApp resmi, dipakai di luar jendela 24 jam. Di dalam jendela,
 * pesannya ditulis AI per orang tanpa template (followup-jalur.ts). Murni, dipakai server, panel, dan uji.
 *
 * Hard selling yang jujur: masalah nyata, hasil, harga dari database, satu ajakan. Tanpa kelangkaan palsu atau angka
 * karangan. {{topik}} = yang ia tanyakan sendiri (diringkas AI), {{paket}} = paket dari database, {{masalah}} = keadaan
 * akunnya. Isi berubah = naikkan versi namanya (Meta tidak mengizinkan isi yang sudah diajukan diubah).
 */
export type KodeCs = Exclude<KodeTahap, "ulang">;
export const KODE_CS = ["prospek_1", "prospek_2", "prospek_3", "akun_1", "akun_2"] as const satisfies readonly KodeCs[];

export interface TemplatCs {
  nama: string;
  judul: string;
  untuk: string;
  isi: string;
  ekstra: EkstraTemplat;
}
const CONTOH: Record<string, string> = {
  nama: "Budi",
  topik: "AI untuk membalas chat toko skincare",
  paket: "paket Starter Rp79.000 untuk 30 hari",
  masalah: "kuota balasan AI gratisnya sudah terpakai semua",
};
const footer = "Balas STOP untuk berhenti";
/**
 * Tombol prospek membuka halaman yang sesuai isi pesannya; utm-nya memisahkan hasil tiap pesan di Analitik. Jangan pakai
 * #harga: bagian di atasnya dimuat menyusul, jadi di HP layarnya berhenti sebelum daftar harga.
 */
const web = (n: 1 | 2 | 3, teks: string, jalur = "/", bagian = "") => ({ footer, tombol: { teks, url: `https://chatgercep.com${jalur}?utm_source=whatsapp&utm_medium=followup&utm_campaign=prospek_${n}${bagian}` } });
const bayar = { footer, tombol: { teks: "Aktifkan paket", url: `${ALAMAT_BAYAR}{{1}}`, contoh: "a1-3-fq9-contohkodebayar1" } };

export const TEMPLAT_CS: Record<KodeCs, TemplatCs> = {
  prospek_1: {
    nama: "cg_cs_prospek_1_v2",
    judul: "Prospek, pesan 1",
    untuk: "Sudah tanya, lalu diam.",
    isi: `Halo {{nama}}, ini CS ${MEREK}.

Kemarin sempat tanya soal {{topik}}. Selama belum jalan, chat pelanggan yang telat dibalas bisa keburu pindah ke usaha lain. Pilihannya mulai {{paket}}, dan AI langsung aktif begitu pembayaran masuk.

Balas *MAU*, kami siapkan sekarang di chat ini.`,
    ekstra: web(1, "Lihat cara kerjanya"),
  },
  prospek_2: {
    nama: "cg_cs_prospek_2_v2",
    judul: "Prospek, pesan 2",
    untuk: "Belum membalas pesan 1.",
    isi: `Halo {{nama}}, lanjut soal {{topik}} ya.

Coba cek chat yang masuk tadi malam: berapa yang baru dibalas pagi ini? AI ${MEREK} menjawabnya saat itu juga, 24 jam, memakai informasi usaha Kakak sendiri. Tinggal terima pesanannya, mulai {{paket}}.

Balas *CONTOH*, kami tunjukkan jawabannya untuk usaha Kakak.`,
    ekstra: web(2, "Coba untuk usaha saya", "/", "#buat-bot"),
  },
  prospek_3: {
    nama: "cg_cs_prospek_3_v2",
    judul: "Prospek, pesan 3 (pamit)",
    untuk: "Belum membalas pesan 2.",
    isi: `Halo {{nama}}, ini pesan terakhir dari kami soal {{topik}}.

Kalau masih ragu, pembayaran pertama lewat GoPay, ShopeePay, atau QRIS dilindungi garansi uang kembali ${MASA_ID}. Jadi bisa dicoba dulu dengan chat pelanggan sungguhan.

Balas *MAU* kapan saja, kami bantu sampai jalan. Setelah ini kami tidak akan mengganggu lagi.`,
    ekstra: web(3, "Daftar sekarang", "/daftar"),
  },
  akun_1: {
    nama: "cg_cs_akun_1_v1",
    judul: "Akun gratis, sapaan",
    untuk: "Kuota AI gratisnya habis.",
    isi: `Halo {{nama}}, AI di akun ${MEREK} Kakak berhenti membalas karena {{masalah}}.

Sejak itu chat pelanggan menunggu dibalas manual, dan yang tidak sabar bisa pindah ke usaha lain. Dari pemakaian Kakak, yang paling pas {{paket}}.

Tekan tombol di bawah, AI langsung aktif lagi begitu lunas. Ada yang mau ditanyakan? Balas saja chat ini.`,
    ekstra: bayar,
  },
  akun_2: {
    nama: "cg_cs_akun_2_v1",
    judul: "Akun gratis, pengingat",
    untuk: "Belum membalas sapaan.",
    isi: `Halo {{nama}}, AI di akun ${MEREK} Kakak masih berhenti membalas chat pelanggan.

Biar tidak ada lagi chat yang terlewat, aktifkan {{paket}} sekarang. Pembayaran pertama lewat GoPay, ShopeePay, atau QRIS dilindungi garansi uang kembali ${MASA_ID}.

Tekan tombol di bawah untuk lanjut, atau balas chat ini kalau mau dibantu pilih. Ini pengingat terakhir dari kami.`,
    ekstra: bayar,
  },
};

const POLA = /\{\{(\w+)\}\}/g;
export const contohCs = (t: TemplatCs): Record<string, string> => Object.fromEntries([...t.isi.matchAll(POLA)].map((m) => [m[1], CONTOH[m[1]]]));
/** Isi dipotong jadi teks tetap dan bagian yang berubah per orang, untuk pratinjau berwarna. */
export const potongCs = (t: TemplatCs): { teks: string; berubah: boolean }[] =>
  t.isi.split(/(\{\{\w+\}\})/).filter(Boolean).map((p) => {
    const k = /^\{\{(\w+)\}\}$/.exec(p)?.[1];
    return k ? { teks: CONTOH[k] ?? k, berubah: true } : { teks: p, berubah: false };
  });
