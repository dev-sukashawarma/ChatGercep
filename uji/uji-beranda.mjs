// Uji Beranda: chat hari ini menurut siapa yang menjawab, status prospek, chat yang menunggu, dan topik Informasi Usaha.
// node --import ./uji/loader.mjs uji/uji-beranda.mjs
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mulaiPg } from "./pg-lokal.mjs";

const pg = await mulaiPg({ dir: path.join(os.tmpdir(), `wa-uji-beranda-${process.pid}`), sementara: true });
process.env.DATABASE_URL = pg.url;
process.env.AUTH_SECRET = "s".repeat(48);
const { db, sekarang } = await import("../src/lib/db.ts");
const { tambahNomor, tanggalWib } = await import("../src/lib/numbers.ts");
const { tambahDokumen } = await import("../src/lib/knowledge.ts");
const { buatAkun } = await import("../src/lib/pengguna.ts");
const { angkaBeranda } = await import("../src/lib/stat-periode.ts");
const { daftarMenunggu, jumlahMenunggu } = await import("../src/lib/menunggu.ts");
const { daftarPercakapan } = await import("../src/lib/percakapan.ts");
const { topikNomor } = await import("../src/lib/topik-nomor.ts");
const { keadaanTopik, topikKosong } = await import("../src/lib/topik-usaha.ts");
const { penutupSaja, tidakPerluJawab } = await import("../src/lib/prospek-def.ts");
const { awalWib } = await import("../src/lib/periode-nomor.ts");

let gagal = 0;
const cek = async (nama, f) => {
  try {
    await f();
    console.log(`  ok ${nama}`);
  } catch (e) {
    gagal++;
    console.error(`  GAGAL ${nama}\n${e.stack}`);
  }
};
const sql = await db();
const HARI = tanggalWib();
const t = sekarang();
const pagi = awalWib(HARI);
const u = await buatAkun({ email: "a@contoh.test", nama: "A", password: "Rahasia-uji-2026" });
const n = await tambahNomor("Satu", u.id);
const lain = await tambahNomor("Dua", u.id);
/** pesan: [peran, detik epoch, teks]. */
async function chat(kunci, nomor, pesan, k = {}) {
  const a = pesan.at(-1);
  const [p] = await sql`
    INSERT INTO percakapan (number_id, kunci, cuplikan, pengirim_akhir, terakhir_pada, prospek, minat, minat_pada, spam, beli_pada)
    VALUES (${nomor}, ${kunci}, ${a[2] ?? "Ada ukuran besar?"}, ${a[0]}, ${a[1]}, ${k.prospek ?? 0}, ${k.minat ?? null}, ${k.minatPada ?? null}, ${k.spam ?? 0}, ${k.beli ?? null}) RETURNING id`;
  for (const [r, w, teks] of pesan) await sql`INSERT INTO pesan_chat (percakapan_id, peran, teks, waktu) VALUES (${p.id}, ${r}, ${teks ?? "x"}, ${w})`;
}
const kini = Math.max(pagi, t - 60);
await chat("ai", n.id, [[0, pagi], [1, kini]], { prospek: 1, minat: 2, minatPada: kini });
await chat("anda", n.id, [[0, pagi], [2, kini]], { prospek: 1, minat: 1, minatPada: kini });
await chat("beli", n.id, [[0, pagi], [1, kini]], { prospek: 1, minat: 2, minatPada: kini - 1, beli: kini });
await chat("belum", n.id, [[0, kini]], { prospek: 1, minat: 0, minatPada: kini });
await chat("spam", n.id, [[0, kini]], { spam: 1 });
await chat("bisu", n.id, [[0, kini]], { prospek: 2 });
await chat("kemarin", n.id, [[0, pagi - 3600], [1, pagi - 3500]], { prospek: 1, minat: 2, minatPada: pagi - 3500 });
await chat("lain", lain.id, [[0, kini]]);

await cek("chat hari ini: AI, Anda, belum; spam, bisu, dan nomor lain tidak dihitung", async () => {
  const a = await angkaBeranda(n.id, HARI);
  assert.equal(a.chat.length, 7);
  assert.deepEqual(a.chat.at(-1), { tanggal: HARI, jumlah: 4 });
  assert.equal(a.chat.at(-2).jumlah, 1);
  assert.deepEqual([a.ai, a.admin], [2, 1]);
});
await cek("status prospek: yang sudah beli tidak dihitung lagi sebagai panas", async () => {
  const { hot, warm, cold, beli } = await angkaBeranda(n.id, HARI);
  assert.deepEqual({ hot, warm, cold, beli }, { hot: 1, warm: 1, cold: 1, beli: 1 });
});
await cek("menunggu: daftar, jumlah menu, dan saringan Chat memakai aturan yang sama", async () => {
  await sql`DELETE FROM percakapan`;
  await chat("m1", n.id, [[0, t - 600]]);
  await chat("baru", n.id, [[0, t - 30]]);
  await chat("tua", n.id, [[0, t - 4 * 86400]]);
  await chat("tutup", n.id, [[0, t - 700, "Terima kasih infonya"]]);
  await chat("dijawab", n.id, [[0, t - 900], [1, t - 800]]);
  await chat("spam2", n.id, [[0, t - 600]], { spam: 1 });
  await chat("bisu2", n.id, [[0, t - 600]], { prospek: 2 });
  assert.equal((await daftarMenunggu([n.id])).length, 1);
  assert.deepEqual(await jumlahMenunggu(u.id, [n.id, lain.id]), { [n.id]: 1 });
  assert.deepEqual((await daftarPercakapan(n.id, { filter: "menunggu" })).daftar.map((x) => x.kunci), ["m1"]);
  assert.deepEqual(await daftarMenunggu([]), []);
});
await cek("ucapan penutup longgar hanya untuk tampilan; aturan AI tidak berubah", () => {
  assert.equal(penutupSaja("Terima kasih infonya"), false);
  assert.equal(tidakPerluJawab("Terima kasih infonya"), true);
  assert.equal(tidakPerluJawab("info harganya dong"), false);
  assert.equal(tidakPerluJawab("info"), false);
});
await cek("topik: terisi, kosong, ringkasannya, dan diperbarui saat dokumen berubah", async () => {
  assert.equal((await topikNomor(n.id)).terisi, false);
  await tambahDokumen({ numberId: n.id, judul: "Info toko", sumber: "teks", teks: "Kue lapis Rp50.000\nBolu Rp35.000\nJam buka: Setiap hari, 08.00 sampai 20.00\nAlamat: Jl. Melati 12, Depok\nPembayaran: Transfer bank dan QRIS" });
  const { topik, terisi } = await topikNomor(n.id);
  const per = Object.fromEntries(topik.map((x) => [x.kunci, x]));
  assert.equal(terisi, true);
  assert.equal(per.produk.jumlah, 2);
  assert.equal(per.jam.ringkas, "Setiap hari, 08.00 sampai 20.00");
  assert.equal(per.alamat.ringkas, "Jl. Melati 12, Depok");
  assert.equal(per.ongkir.dokumen, null);
  assert.equal(topikKosong(topik).kunci, "pesan");
  await tambahDokumen({ numberId: n.id, judul: "Cara pesan", sumber: "teks", teks: "Chat dulu lalu ambil di toko" });
  const lagi = (await topikNomor(n.id)).topik.find((x) => x.kunci === "pesan");
  assert.equal(lagi.dokumen.judul, "Cara pesan", "dokumen berjudul topiknya dianggap mengisi topik itu");
  assert.equal(topikKosong(keadaanTopik([], 3)).kunci, "jam", "katalog produk mengisi topik produk");
});

await cek("menunggu: nomor yang ramai tidak menghabiskan jatah nomor yang sepi", async () => {
  const u = await buatAkun({ email: "ramai@uji.test", nama: "Ramai", password: "rahasia-uji-01" });
  const [ramai, sepi] = [await tambahNomor("Ramai", u.id), await tambahNomor("Sepi", u.id)];
  const t = sekarang();
  const baris = (n, jumlah, mulai) => Array.from({ length: jumlah }, (_, i) => ({ number_id: n, kunci: `${n}-${i}`.padEnd(32, "x"), cuplikan: "Harganya berapa?", pengirim_akhir: 0, terakhir_pada: t - mulai - i }));
  await sql`INSERT INTO percakapan ${sql([...baris(ramai.id, 80, 600), ...baris(sepi.id, 5, 40000)])}`;
  const n = await jumlahMenunggu(u.id, [ramai.id, sepi.id]);
  assert.deepEqual([n[ramai.id], n[sepi.id]], [60, 5]);
  assert.equal((await daftarMenunggu([sepi.id])).length, 5);
});

await cek("tema: :has() mengabaikan halaman yang disembunyikan Next (Chat tidak menghapus jarak tepi halaman lain)", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync("src/app/[lang]/dasbor.css", "utf8");
  assert.doesNotMatch(css, /\[data-(?:dasbor|penuh)\](?!:not\(\[style\*="display: none"\], \[style\*="display: none"\] \*\)| di halaman)/);
});

await cek("semua nomor: Informasi Usaha berisi dibaca sekali untuk semua, nomor kosong tidak ikut", async () => {
  const { nomorBerisi } = await import("../src/lib/topik-nomor.ts");
  const u = await buatAkun({ email: "berisi@uji.test", nama: "Berisi", password: "rahasia-uji-01" });
  const [isi, kosong] = [await tambahNomor("Isi", u.id), await tambahNomor("Kosong", u.id)];
  await tambahDokumen({ numberId: isi.id, judul: "Info", sumber: "teks", teks: "Buka setiap hari jam 08.00 sampai 20.00." });
  assert.deepEqual([...(await nomorBerisi([isi.id, kosong.id]))], [isi.id]);
  assert.equal((await nomorBerisi([])).size, 0);
});

await sql.end({ timeout: 2 });
await pg.berhenti().catch((e) => console.log("folder sementara belum terhapus:", e.code)); // Windows: berkas postgres kadang masih terkunci
console.log(gagal ? `${gagal} uji gagal` : "semua uji beranda lolos");
process.exit(gagal ? 1 : 0);
