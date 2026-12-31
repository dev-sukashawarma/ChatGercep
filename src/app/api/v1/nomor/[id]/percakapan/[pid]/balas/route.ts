import type { KodeGalat } from "@/lib/api-def";
import { aturJedaChat } from "@/lib/bridge";
import { sekarang } from "@/lib/db";
import { catatPesan, ambilPesanPercakapan } from "@/lib/percakapan";
import { kabariBalasanAdmin } from "@/lib/gaya-admin";
import { kontakDiabaikan } from "@/lib/kontak";
import { pelajariBalasan } from "@/lib/pelajaran";
import { aman, bacaJson, bukanKonteks, galat, nomorAtau404, ok, otorisasi } from "@/lib/mesin/api";
import { AntreanError, type IsianPesan, catatanPesan, masukkanPesan } from "@/lib/mesin/antrean";
import { TANPA_ID_WA, pesanWa } from "@/lib/mesin/chat-api";
import { fiturBoleh } from "@/lib/mesin/lisensi";
import { idSah } from "../../umum";

type Ctx = { params: Promise<{ id: string; pid: string }> };

/**
 * POST /api/v1/nomor/{id}/percakapan/{pid}/balas -> 202 {id, status: "antre"}. Isi: {teks, balas_ke?: "<id pesan>"} (balas_ke =
 * mengutip pesan itu), atau salah satu dari gambar | video | suara | dokumen | lokasi seperti POST /pesan.
 * Balas manual sebagai manusia lewat antrean anti-blokir. Bot dijeda untuk chat ini selama `jeda_detik` nomor (seperti
 * saat pemilik membalas dari HP). Butuh fitur `percakapan` + `pesan.kirim`.
 */
export async function POST(req: Request, ctx: Ctx) {
  const k = await otorisasi(req, "percakapan");
  if (bukanKonteks(k)) return k;
  if (!fiturBoleh("pesan.kirim")) return galat("fitur_tidak_dibuka", "Fitur 'pesan.kirim' belum dibuka untuk aplikasi ini.", k.id, k.kepala);
  const b = await bacaJson(req, k, 140 * 1024 * 1024);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const p = await ctx.params;
    const n = await nomorAtau404(p.id, k);
    if (n instanceof Response) return n;
    const pid = idSah(p.pid);
    const h = pid ? await ambilPesanPercakapan(n.id, pid, { batas: 1 }) : null;
    if (!h) return galat("tidak_ditemukan", "Percakapan tidak ditemukan.", k.id, k.kepala);
    if (!h.percakapan.telepon) return galat("isian_tidak_sah", "Nomor telepon lawan bicara belum diketahui (hanya LID). Balas dari HP atau tunggu pesan berikutnya.", k.id, k.kepala);
    const objek = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
    const d = b.data;
    const teks = typeof d.teks === "string" ? d.teks : "";
    const isian: IsianPesan = { nomor: n, ke: h.percakapan.telepon, teks, gambar: objek(d.gambar), video: objek(d.video), suara: objek(d.suara), dokumen: objek(d.dokumen), lokasi: objek(d.lokasi), dicatat: true };
    if (d.balas_ke !== undefined && d.balas_ke !== null) {
      if (isian.gambar || isian.video || isian.suara || isian.dokumen || isian.lokasi) return galat("isian_tidak_sah", "`balas_ke` hanya untuk balasan teks.", k.id, k.kepala);
      const m = await pesanWa(h.percakapan.id, d.balas_ke);
      if (!m) return galat("tidak_ditemukan", "Pesan `balas_ke` tidak ditemukan di percakapan ini.", k.id, k.kepala);
      if (!m.waId) return galat("isian_tidak_sah", TANPA_ID_WA, k.id, k.kepala);
      isian.kutip = { id: m.waId, dariSaya: m.peran !== 0, teks: m.teks.slice(0, 500) };
    }
    try {
      const pesan = await masukkanPesan(isian);
      const catatan = catatanPesan(isian);
      const kini = sekarang();
      await aturJedaChat(h.percakapan.kunci, kini + Math.max(60, n.jeda_detik));
      await catatPesan({ numberId: n.id, kunci: h.percakapan.kunci, peran: 2, teks: [isian.kutip ? `↩ "${isian.kutip.teks.slice(0, 200)}"` : "", catatan.teks].filter(Boolean).join("\n"), waktu: kini, telepon: h.percakapan.telepon, media: catatan.media });
      // Balasan dari CRM/panel juga diketik admin: dipelajari seperti balasan dari HP. Gagal belajar tidak menggagalkan balasan.
      if (teks.trim() && n.belajar && fiturBoleh("belajar") && !(await kontakDiabaikan(n.id, h.percakapan.telepon, "", n.abaikan_kontak))) {
        await pelajariBalasan({ numberId: n.id, kunci: h.percakapan.kunci, jawaban: teks, waktu: kini }).catch((e) => console.warn("[belajar] balasan API gagal dicatat:", e instanceof Error ? e.message : e));
        kabariBalasanAdmin(n);
      }
      return ok({ id: String(pesan.id), status: pesan.status }, k, 202);
    } catch (e) {
      if (e instanceof AntreanError) return galat(e.kode as KodeGalat, e.message, k.id, k.kepala);
      throw e;
    }
  });
}
