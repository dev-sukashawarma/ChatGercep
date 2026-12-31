import "server-only";
import { db, sekarang } from "./db";
import type { Nomor } from "./numbers";
import { pancarkan } from "./peristiwa";
import type { TemplatKirim } from "./wa";
import { KODE_CS, TEMPLAT_CS, contohCs } from "./followup-templat";
import { alasanKuota, daftarTemplat, nomorResmi, siapkanTemplatKirim, simpanTemplat, templatTahap } from "./wa-resmi";
import { type KodeTahap, dalamJendela, isiVariabel, templatBawaan } from "./wa-resmi-def";

/**
 * Bentuk pesan follow-up menurut jalur nomor (docs/plans/2026-11-18-followup-dua-jalur-wa-resmi.md §4):
 *   - Baileys: teks AI apa adanya (perilaku lama).
 *   - Resmi, di dalam jendela 24 jam sejak pesan masuk terakhir: teks AI bebas.
 *   - Resmi, di luar jendela: template APPROVED untuk tahap itu, variabel diisi dari data (nama pelanggan, nama usaha).
 *     Tidak ada template yang disetujui / kuota tier hampir habis = TahanJalur (ditunda, tidak pernah teks bebas).
 * Logika pemilihan lead, AI, pemeriksa, dan rem lain tetap di followup*.ts.
 */

export class TahanJalur extends Error {}

export interface Kiriman {
  teks: string;
  templat: TemplatKirim | null;
}

async function masukPada(kunci: string): Promise<number | null> {
  const sql = await db();
  const [r] = await sql<{ masuk_pada: number | null }[]>`SELECT masuk_pada FROM percakapan WHERE kunci = ${kunci}`;
  return r?.masuk_pada ?? null;
}

type NomorKirim = Pick<Nomor, "id" | "sesi" | "label" | "nama_wa">;

/**
 * Pesan ke chat ini harus berupa template? Nomor QR: tidak pernah. Nomor resmi: ya, kecuali pelanggan chat dalam 24 jam
 * terakhir. Chat beralamat @lid berasal dari masa nomor ini masih scan QR: jendelanya di WhatsApp resmi belum pernah
 * terbuka, walau pesannya baru.
 */
export async function butuhTemplat(nomor: Pick<Nomor, "sesi">, chat: { kunci: string; alamat: string | null }): Promise<boolean> {
  if (!nomorResmi(nomor.sesi)) return false;
  return !!chat.alamat?.endsWith("@lid") || !dalamJendela(await masukPada(chat.kunci), sekarang());
}

/** Alamat kirim: nomor resmi hanya mengenal nomor telepon, jadi chat lama ber-@lid dikirim ke teleponnya. null = tidak bisa. */
export function alamatKirim(nomor: Pick<Nomor, "sesi">, chat: { alamat: string | null; telepon: string | null }): string | null {
  const pn = chat.telepon ? `${chat.telepon}@s.whatsapp.net` : null;
  if (nomorResmi(nomor.sesi)) return pn ?? (chat.alamat?.endsWith("@s.whatsapp.net") ? chat.alamat : null);
  return chat.alamat ?? pn;
}

/** Ajukan template follow-up nomor CS yang belum ada. Mengembalikan yang belum diterima beserta alasannya. */
export async function pastikanTemplatCs(numberId: number): Promise<{ diajukan: number; gagal: string[] }> {
  const ada = new Set((await daftarTemplat(numberId)).filter((t) => t.status !== "GAGAL_AJU").map((t) => t.nama));
  const gagal: string[] = [];
  let diajukan = 0;
  for (const k of KODE_CS) {
    const t = TEMPLAT_CS[k];
    if (ada.has(t.nama)) continue;
    const b = await simpanTemplat(numberId, { nama: t.nama, isi: t.isi, kode_tahap: k, kategori: "MARKETING", contoh: contohCs(t), ekstra: t.ekstra });
    diajukan++;
    if (b.status === "GAGAL_AJU" || b.status === "REJECTED") gagal.push(`${t.judul}: ${b.alasan ?? "ditolak"}`);
  }
  return { diajukan, gagal };
}

export async function siapkanKiriman(
  nomor: NomorKirim,
  kunci: string,
  teks: string,
  kode: KodeTahap,
  /** Isian template; `alamat` menandai chat lama ber-@lid, `tombol` = isi tautan tombol dinamis (kode bayar). */
  nilai: { nama?: string | null; usaha?: string | null; topik?: string | null; paket?: string | null; masalah?: string | null; tombol?: string | null; alamat?: string | null },
): Promise<Kiriman> {
  if (!nomorResmi(nomor.sesi)) return { teks, templat: null };
  if (!(await butuhTemplat(nomor, { kunci, alamat: nilai.alamat ?? null }))) return { teks, templat: null };
  const t = templatTahap(nomor.id, kode);
  if (!t) {
    const label = templatBawaan(kode)?.label ?? kode;
    throw new TahanJalur(`Di luar jendela 24 jam dan template "${label}" belum disetujui Meta`);
  }
  const kuota = await alasanKuota(nomor.id);
  if (kuota) throw new TahanJalur(kuota);
  const variabel = isiVariabel(t.isi, { ...nilai, usaha: nilai.usaha ?? nomor.nama_wa ?? nomor.label });
  const templat = { nama: t.nama, bahasa: t.bahasa, variabel, tombol: nilai.tombol ?? null };
  // Teks lengkap dengan tombol & footernya, supaya histori dan AI melihat persis yang diterima orangnya.
  return { teks: (await siapkanTemplatKirim(nomor.id, templat)).teks, templat };
}

export function catatTerkirim(numberId: number, kunci: string, jenisFollowup: string, tahap: number, k: Kiriman): void {
  pancarkan({ jenis: "followup.terkirim", numberId, kunci, jenisFollowup, tahap, bentuk: k.templat ? "templat" : "teks", teks: k.teks });
}
