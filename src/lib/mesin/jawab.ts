import "server-only";
import { buangTandaSistem, tanpaIngatan, tanyaAiTerjaga } from "../ai";
import { formatWa } from "../bridge";
import { balasanLalu, buangBasaBasiUlang, buangSalamUlang } from "../gaya";
import { daftarProduk } from "../katalog";
import { susunSistem } from "../knowledge";
import { aiUntukAkun } from "../langganan";
import type { Nomor } from "../numbers";
import { TOLAK_KODE, adaKode } from "../penjaga";
import { fokusBelanja } from "../tautan-produk";
import { fiturBoleh } from "./lisensi";

export interface BarisRiwayat {
  ai: boolean;
  teks: string;
}
export interface HasilJawab {
  jawaban: string;
  ms: number;
  token: { masuk: number | null; keluar: number | null };
  abaikan?: string;
}

/**
 * Jawaban AI untuk API (POST /ai/jawab dan saran balasan): jalur yang sama dengan balasan WhatsApp, yaitu Informasi
 * Usaha nomor + penjaga jawaban, tanpa mengirim apa pun. Melempar galat bila penyedia AI tidak menjawab.
 */
export async function jawabAi(nomor: Nomor, pertanyaan: string, masukan: BarisRiwayat[], sesi: string): Promise<HasilJawab> {
  const riwayat = masukan.slice(-20).map((m) => `${m.ai ? "Kamu (AI)" : "Pelanggan"}: ${(m.ai ? buangTandaSistem(m.teks) : m.teks).replace(/\s*\n\s*/g, " / ").slice(0, 500)}`);
  const [ai, katalog] = await Promise.all([aiUntukAkun(nomor.user_id), daftarProduk(nomor.id)]);
  const lengkap = tanpaIngatan(ai.penyedia);
  // Posisi obrolan dari riwayat pemanggil (waktu tidak diketahui): sudah ada balasan = jangan membuka dengan salam lagi.
  const posisi = { balasan: riwayat.filter((r) => r.startsWith("Kamu (AI)")).length, detikSejakBalasan: null };
  const fokus = fokusBelanja(katalog, pertanyaan, [...riwayat].reverse());
  const saringSpam = nomor.saring_spam && fiturBoleh("spam");
  const { sistem } = await susunSistem(nomor, pertanyaan, { riwayat: lengkap ? riwayat : [], riwayatLengkap: lengkap, saringSpam, katalog, fokus, posisi, obrolan: { pesan: pertanyaan, lalu: async () => [...riwayat].reverse() } });
  const j = await tanyaAiTerjaga(
    { sessionId: sesi, sistem, pesan: pertanyaan, paksa: { penyedia: ai.penyedia }, cadanganHermes: ai.cadanganHermes },
    [sistem, pertanyaan, ...riwayat].join("\n"),
    { saringSpam, katalog: katalog.length > 0, gaya: true, belanja: fokus && { produk: katalog, fokus, pesan: pertanyaan } },
  );
  const token = { masuk: j.tokenMasuk, keluar: j.tokenKeluar };
  if (j.abaikan) return { jawaban: "", ms: j.ms, token, abaikan: j.abaikan.jenis };
  return { jawaban: adaKode(j.teks) ? TOLAK_KODE : buangBasaBasiUlang(buangSalamUlang(formatWa(j.teks), posisi), balasanLalu(riwayat)), ms: j.ms, token };
}
