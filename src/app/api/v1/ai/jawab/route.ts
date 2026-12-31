import { adaKnowledge } from "@/lib/knowledge";
import { nomorById } from "@/lib/numbers";
import { aman, bacaJson, bukanKonteks, galat, hitungLaju, idJalur, ok, otorisasi } from "@/lib/mesin/api";
import { AI_PER_MENIT } from "@/lib/mesin/batas-ai";
import { jawabAi } from "@/lib/mesin/jawab";

/**
 * POST /api/v1/ai/jawab {nomor_id, pertanyaan, id_sesi?, riwayat?: [{ai, teks}]}
 *   -> {jawaban, ms, token: {masuk, keluar}}
 * Jalur yang sama dengan balasan WhatsApp & Uji bot: product knowledge nomor + penjaga jawaban, tanpa mengirim WA.
 * Penyedia tanpa ingatan (Claude API / kompatibel OpenAI) memakai `riwayat` yang dikirim pemanggil.
 */
export async function POST(req: Request) {
  const k = await otorisasi(req, "ai");
  if (bukanKonteks(k)) return k;
  const laju = hitungLaju(`ai:${k.awalan}`, AI_PER_MENIT, 60_000);
  if (!laju.boleh) return galat("terlalu_sering", `Maks ${AI_PER_MENIT} panggilan AI per menit per key.`, k.id, laju.kepala);
  const b = await bacaJson(req, k);
  if (!("teks" in b)) return b;
  return aman(k, async () => {
    const salah = (pesan: string) => galat("isian_tidak_sah", pesan, k.id, k.kepala);
    const id = idJalur(String(b.data.nomor_id ?? ""));
    const nomor = id ? await nomorById(id) : undefined;
    if (!nomor) return galat("tidak_ditemukan", "Nomor tidak ditemukan.", k.id, k.kepala);
    const pertanyaan = typeof b.data.pertanyaan === "string" ? b.data.pertanyaan.trim() : "";
    if (!pertanyaan || pertanyaan.length > 4000) return salah("`pertanyaan` wajib diisi (maks 4.000 karakter).");
    const sesi = typeof b.data.id_sesi === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(b.data.id_sesi) ? b.data.id_sesi : "umum";
    if (!(await adaKnowledge(nomor.id))) return salah("Isi Informasi Usaha nomor ini dulu (POST /nomor/{id}/knowledge).");
    const riwayat = Array.isArray(b.data.riwayat) ? (b.data.riwayat as { ai?: unknown; teks?: unknown }[]).map((m) => ({ ai: !!m?.ai, teks: String(m?.teks ?? "") })) : [];
    try {
      return ok(await jawabAi(nomor, pertanyaan, riwayat, `api-${nomor.id}-${sesi}`), k);
    } catch (e) {
      console.error(`[api ${k.id}] AI tidak menjawab nomor=${nomor.id}: ${e instanceof Error ? e.message : e}`);
      return galat("ai_tidak_tersedia", "AI sedang tidak bisa menjawab. Coba lagi sebentar lagi.", k.id, k.kepala);
    }
  });
}
