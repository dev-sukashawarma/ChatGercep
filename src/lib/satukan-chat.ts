import "server-only";
import { transaksi } from "./db";

/**
 * Satu orang = satu chat setelah nomor pindah dari scan QR ke WhatsApp resmi. Baileys mengenali orang lewat id internal
 * (`…@lid`), WhatsApp resmi lewat nomor HP, dan kunci chat adalah hash alamat itu (kunciChat di bridge.ts). Tanpa ini
 * orang yang sama mendapat chat kedua di halaman Chat dan AI lupa obrolan sebelumnya.
 *
 * Semua chat nomor ini yang nomor HP-nya diketahui dipindah ke kunci versi nomor HP; yang dobel digabung (pesan,
 * penghitung, minat, jeda, follow-up, funnel). Satu transaksi, aman diulang, dan tanpa yang perlu dipindah hanya satu
 * query. Dijalankan sebelum nomor resmi menerima pesan (wa-resmi.ts). Mengembalikan banyaknya chat yang dipindah.
 */
export async function satukanChat(numberId: number, sesi: string): Promise<number> {
  return transaksi(async (tx) => {
    // utama = baris yang dipertahankan: yang pesannya paling banyak, jadi paling sedikit pesan yang dipindah.
    await tx`
      CREATE TEMP TABLE satukan_peta ON COMMIT DROP AS
      SELECT p.id, p.kunci AS lama, t.baru, p.telepon,
             first_value(p.id) OVER (PARTITION BY t.baru ORDER BY p.masuk_n + p.bot_n + p.manusia_n DESC, p.id) AS utama,
             bool_or(p.kunci <> t.baru) OVER (PARTITION BY t.baru) AS perlu
        FROM percakapan p
       CROSS JOIN LATERAL (SELECT substr(encode(sha256(convert_to(${sesi}::text || '|' || p.telepon || '@s.whatsapp.net', 'UTF8')), 'hex'), 1, 32) AS baru) t
       WHERE p.number_id = ${numberId} AND p.telepon ~ '^[0-9]{8,15}$'`;
    await tx`DELETE FROM satukan_peta WHERE NOT perlu`;
    const [{ n }] = await tx<{ n: number }[]>`SELECT COUNT(*) FILTER (WHERE lama <> baru)::int AS n FROM satukan_peta`;
    if (!n) return 0;
    // Kunci tujuan ikut dimuat: keadaannya bisa sudah ada walau histori chat-nya sudah terhapus.
    await tx`CREATE TEMP TABLE satukan_kunci ON COMMIT DROP AS SELECT lama, baru, telepon FROM satukan_peta UNION SELECT baru, baru, telepon FROM satukan_peta`;

    await tx`UPDATE pesan_chat m SET percakapan_id = s.utama FROM satukan_peta s WHERE m.percakapan_id = s.id AND s.id <> s.utama`;
    await tx`UPDATE pelajaran l SET percakapan_id = s.utama FROM satukan_peta s WHERE l.percakapan_id = s.id AND s.id <> s.utama`;
    await tx`
      CREATE TEMP TABLE satukan_isi ON COMMIT DROP AS
      SELECT s.utama, s.baru, s.telepon, SUM(p.masuk_n)::int AS masuk_n, SUM(p.bot_n)::int AS bot_n, SUM(p.manusia_n)::int AS manusia_n,
             MAX(p.terakhir_pada) AS terakhir_pada, MAX(p.masuk_pada) AS masuk_pada, MAX(p.beli_pada) AS beli_pada, MAX(p.notif_minat) AS notif_minat,
             (array_agg(p.nama ORDER BY p.terakhir_pada DESC) FILTER (WHERE p.nama IS NOT NULL))[1] AS nama,
             (array_agg(p.cuplikan ORDER BY p.terakhir_pada DESC, p.id DESC))[1] AS cuplikan,
             (array_agg(p.pengirim_akhir ORDER BY p.terakhir_pada DESC, p.id DESC))[1] AS pengirim_akhir,
             (array_agg(p.spam ORDER BY p.spam DESC, p.id))[1] AS spam, (array_agg(p.spam_alasan ORDER BY p.spam DESC, p.id))[1] AS spam_alasan,
             (array_agg(p.prospek ORDER BY p.prospek > 0 DESC, p.terakhir_pada DESC, p.id))[1] AS prospek,
             (array_agg(p.prospek_alasan ORDER BY p.prospek > 0 DESC, p.terakhir_pada DESC, p.id))[1] AS prospek_alasan,
             (array_agg(p.minat ORDER BY p.minat_pada DESC NULLS LAST, p.id))[1] AS minat, MAX(p.minat_pada) AS minat_pada,
             (array_agg(p.iklan ORDER BY p.terakhir_pada DESC) FILTER (WHERE p.iklan IS NOT NULL))[1] AS iklan,
             (array_agg(p.pihak ORDER BY p.terakhir_pada DESC) FILTER (WHERE p.pihak IS NOT NULL))[1] AS pihak
        FROM satukan_peta s JOIN percakapan p ON p.id = s.id GROUP BY s.utama, s.baru, s.telepon`;
    await tx`DELETE FROM percakapan p USING satukan_peta s WHERE p.id = s.id AND s.id <> s.utama`;
    await tx`
      UPDATE percakapan p SET kunci = i.baru, alamat = i.telepon || '@s.whatsapp.net', nama = i.nama, masuk_n = i.masuk_n, bot_n = i.bot_n, manusia_n = i.manusia_n,
             terakhir_pada = i.terakhir_pada, masuk_pada = i.masuk_pada, beli_pada = i.beli_pada, notif_minat = i.notif_minat, cuplikan = i.cuplikan,
             pengirim_akhir = i.pengirim_akhir, spam = i.spam, spam_alasan = i.spam_alasan, prospek = i.prospek, prospek_alasan = i.prospek_alasan,
             minat = i.minat, minat_pada = i.minat_pada, iklan = i.iklan, pihak = i.pihak
        FROM satukan_isi i WHERE p.id = i.utama`;

    // sesi_ke negatif = giliran AI berikutnya memakai sesi Hermes baru, yang diberi isi chat gabungan (ambilGiliran di bridge.ts).
    await tx`
      CREATE TEMP TABLE satukan_keadaan ON COMMIT DROP AS
      SELECT k.baru, -(MAX(abs(c.sesi_ke)) + 1) AS sesi_ke, MAX(c.last_at) AS last_at, MAX(c.jeda_sampai) AS jeda_sampai, MAX(c.jendela_awal) AS jendela_awal,
             MAX(c.jendela_n) AS jendela_n, (array_agg(c.prospek ORDER BY c.prospek > 0 DESC, c.last_at DESC))[1] AS prospek, MAX(c.strike) AS strike, MAX(c.bisu_sampai) AS bisu_sampai
        FROM satukan_kunci k JOIN chat_state c ON c.kunci = k.lama GROUP BY k.baru`;
    await tx`DELETE FROM chat_state c USING satukan_kunci k WHERE c.kunci = k.lama`;
    await tx`
      INSERT INTO chat_state (kunci, sesi_ke, last_at, jeda_sampai, jendela_awal, jendela_n, prospek, strike, bisu_sampai)
      SELECT baru, sesi_ke, last_at, jeda_sampai, jendela_awal, jendela_n, prospek, strike, bisu_sampai FROM satukan_keadaan`;

    // Satu baris per chat: yang paling berarti dipertahankan. "stop" selalu menang supaya permintaan berhenti tetap berlaku.
    for (const [tabel, urutan] of [
      ["ai_tertunda", tx`x.sejak DESC`],
      ["followup_prospek", tx`x.status = 'stop' DESC, x.diperbarui DESC`],
      ["followup_ulang", tx`x.status = 'stop' DESC, x.diperbarui DESC`],
      ["followup_stop", tx`x.dibuat`],
      ["funnel", tx`x.tahap DESC, x.tahap1_pada`],
    ] as const) {
      await tx`
        DELETE FROM ${tx(tabel)} WHERE kunci IN (
          SELECT lama FROM (SELECT k.lama, row_number() OVER (PARTITION BY k.baru ORDER BY ${urutan}, k.lama) AS ke FROM satukan_kunci k JOIN ${tx(tabel)} x ON x.kunci = k.lama) z WHERE ke > 1)`;
      await tx`UPDATE ${tx(tabel)} x SET kunci = k.baru FROM satukan_kunci k WHERE x.kunci = k.lama AND k.lama <> k.baru`;
    }
    await tx`UPDATE ai_tertunda x SET alamat = k.telepon || '@s.whatsapp.net' FROM satukan_kunci k WHERE x.kunci = k.baru`;
    await tx`UPDATE followup x SET kunci = k.baru FROM satukan_kunci k WHERE x.kunci = k.lama AND k.lama <> k.baru`;
    await tx`UPDATE users x SET cs_kunci = k.baru FROM satukan_kunci k WHERE x.cs_kunci = k.lama AND k.lama <> k.baru`;
    await tx`UPDATE kiriman_luar x SET kunci = k.baru FROM satukan_kunci k WHERE x.number_id = ${numberId} AND x.kunci = k.lama AND k.lama <> k.baru`;
    await tx`UPDATE teruskan x SET chat = k.baru FROM satukan_kunci k WHERE x.number_id = ${numberId} AND x.chat = k.lama AND k.lama <> k.baru`;
    return n;
  });
}
