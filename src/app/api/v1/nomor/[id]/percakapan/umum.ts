import { NextResponse } from "next/server";
import { type InfoKontak, infoKontak, kontakDiam } from "@/lib/kontak";
import type { Nomor } from "@/lib/numbers";
import { mungkinPenutup } from "@/lib/penutup";
import { type ItemPercakapan, type ItemPesan, chatSelesai } from "@/lib/percakapan";

const PERAN = ["pelanggan", "ai", "manusia"] as const;
const MINAT = ["dingin", "hangat", "panas"] as const;

/** Bentuk percakapan di API v1 (id string, status bot ringkas). Kontak dibaca dari memori, tanpa query per baris. */
export async function percakapanApi(p: ItemPercakapan, n: Pick<Nomor, "id" | "abaikan_kontak">, kini = Math.floor(Date.now() / 1000), selesai?: Set<number>) {
  const k: InfoKontak | null = await infoKontak(n.id, p.telepon).catch(() => null);
  const tutup = selesai ?? (await selesaiDari([p]));
  return {
    id: String(p.id),
    kunci: p.kunci,
    telepon: p.telepon,
    nama: p.nama,
    cuplikan: p.cuplikan,
    pengirim_akhir: PERAN[p.pengirim_akhir] ?? "pelanggan",
    jumlah: { masuk: p.masuk_n, ai: p.bot_n, manusia: p.manusia_n },
    terakhir_pada: p.terakhir_pada,
    bot: p.prospek === 2 ? "dibisukan" : p.jeda_sampai > kini ? "dijeda" : "aktif",
    jeda_sampai: p.jeda_sampai,
    spam: p.spam === 1,
    /** Pesan terakhir pelanggan menutup obrolan ("ok makasih"): sengaja tidak dibalas. */
    selesai: tutup.has(p.id),
    /** Kontak tersimpan: nama & aturannya (umum | balas | diam). null = tidak tersimpan. */
    kontak: k,
    /** AI tidak membalas chat ini karena kontaknya (aturan "diam", atau "umum" saat sakelar kontak menyala). */
    kontak_diam: kontakDiam(k, n.abaikan_kontak),
    /** Tingkat minat beli (lead): dingin | hangat | panas; null = belum dinilai / bukan prospek. */
    minat: p.minat === null || p.minat === undefined ? null : MINAT[p.minat],
  };
}

/** Chat yang sengaja tidak dibalas. Histori hanya dibaca untuk yang cuplikannya mirip penutup. */
export const selesaiDari = (daftar: ItemPercakapan[]): Promise<Set<number>> => chatSelesai(daftar.filter((p) => p.pengirim_akhir === 0 && mungkinPenutup(p.cuplikan ?? "")).map((p) => p.id));

export const pesanApi = (m: ItemPesan) => ({ id: String(m.id), peran: PERAN[m.peran] ?? "pelanggan", teks: m.teks, waktu: m.waktu });

export const idSah = (v: string | undefined): number | null => {
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

export type Jawab = NextResponse;
