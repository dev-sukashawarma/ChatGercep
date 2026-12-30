// Uji belajar pintar (belajar-pintar.ts, rangkum-pelajaran.ts, pelajaran-inti.ts): balasan admin disaring, dirangkum AI
// menjadi tanya-jawab yang diperiksa, lalu menjadi acuan hanya bila cocok. AI tiruan, PostgreSQL & embedding sungguhan.
// Pakai (dari akar proyek): node --import ./uji/loader.mjs uji/uji-belajar-pintar.mjs
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";

const tmp = path.join(os.tmpdir(), `wa-uji-belajar-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
Object.assign(process.env, { DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "kosong"), AUTH_SECRET: "r".repeat(48), AI_PENYEDIA: "openai", AI_API_KEY: "uji", AI_MODEL: "model-uji", AI_API_URL: "http://ai.uji/v1", BELAJAR_PINTAR: "" });
const lib = (f) => import(pathToFileURL(path.join(process.cwd(), f)).href);
const { db, setSetting } = await lib("src/lib/db.ts");
const D = await lib("src/lib/rangkum-def.ts");
const R = await lib("src/lib/rangkum-pelajaran.ts");
const I = await lib("src/lib/pelajaran-inti.ts");
const P = await lib("src/lib/pelajaran.ts");
const K = await lib("src/lib/knowledge.ts");
const N = await lib("src/lib/numbers.ts");
const { belajarPintar } = await lib("src/lib/belajar-pintar.ts");
const sql = await db();
let lolos = 0;
const cek = async (nama, fn) => (await fn(), (lolos += 1), console.log(`  ok  ${nama}`));

const minta = [];
let jawabAi = () => "{}";
const asli = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  if (!String(url).startsWith("http://ai.uji/")) return asli(url, o);
  const b = JSON.parse(o.body);
  const sistem = b.messages.find((m) => m.role === "system")?.content ?? "";
  const isi = b.messages.at(-1).content;
  const jenis = sistem.includes("Kamu merangkum") ? "rangkum" : sistem.includes("Kamu memeriksa rangkuman") ? "periksa" : "lain";
  minta.push({ jenis, isi });
  return new Response(JSON.stringify({ model: "model-uji", choices: [{ message: { content: jawabAi(jenis, isi) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
};

const kini = Math.floor(Date.now() / 1000);
const [cs] = await sql`INSERT INTO numbers(sesi, label, created_at, wa_id) VALUES ('cs', 'GercepBot', ${kini}, '6281100000001') RETURNING id`;
const [lain] = await sql`INSERT INTO numbers(sesi, label, created_at, wa_id) VALUES ('lain', 'Toko', ${kini}, '6281100000002') RETURNING id`;
await setSetting("followup", JSON.stringify({ nomorId: cs.id }));
let urut = 0;
const ajar = async (nomor, pertanyaan, jawaban) => (await sql`INSERT INTO pelajaran(number_id, sidik, pertanyaan, jawaban, terakhir_pada) VALUES (${nomor}, ${`s${++urut}`}, ${pertanyaan}, ${jawaban}, ${kini - 1000 + urut}) RETURNING id`)[0].id;
const cari = async (nomor, pesan) => K.susunSistem(await N.nomorById(nomor), pesan, {});

await cek("saringan: kabar satu pesanan, data pribadi, dan tanpa pertanyaan tidak jadi acuan; soal paket langganan tetap boleh", () => {
  const s = (pertanyaan, jawaban) => D.alasanSaring({ pertanyaan, jawaban });
  assert.equal(s("bedanya paket Starter sama Bisnis apa kak", "Paket Bisnis bisa untuk beberapa nomor, kalau Starter satu nomor saja ya kak"), null);
  assert.equal(s("", "Bisa kak, tinggal scan QR dari menu pengaturan"), "tanpa_pertanyaan");
  assert.equal(s("halo\nkak", "Bisa kak, tinggal scan QR dari menu pengaturan"), "tanpa_pertanyaan");
  assert.equal(s("punya saya gimana kak", "Akun kamu sudah kami aktifkan ya, silakan dicek"), "kabar");
  assert.equal(s("resinya mana kak", "Ini resinya ya kak, ditunggu"), "kabar");
  assert.equal(s("bayarnya kemana kak", "Transfer ke 1234567890 ya kak"), "pribadi");
  assert.equal(s("harganya berapa kak", "Cuma 79rb aja kak sebulan"), "pribadi");
});

await cek("hasil AI diperiksa di kode: kutipan karangan, angka karangan, tautan, dan kabar ditolak", () => {
  const bahan = new Map([[1, { id: 1, pertanyaan: "bisa berhenti kapan saja?", jawaban: "Bisa kak, berhenti kapan saja tanpa denda. Maksimal 3 nomor per akun." }]]);
  const x = (o) => ({ tanya: "Apakah bisa berhenti kapan saja?", jawab: "Bisa, tanpa denda.", sumber: [1], kutipan: "berhenti kapan saja tanpa denda", ...o });
  const h = D.uraiRangkuman(`Berikut:\n${JSON.stringify({ inti: [x(), x({ kutipan: "garansi seumur hidup" }), x({ jawab: "Bisa, maksimal 5 nomor." }), x({ jawab: "Bisa, maksimal 3 nomor." }), x({ jawab: "Buka https://jahat.test ya" }), x({ jawab: "Akun kamu sudah aktif" }), x({ sumber: [99] })] })}`, bahan);
  assert.deepEqual([h.calon.length, h.tolak.map((t) => t.alasan)], [2, ["tanpa_bukti", "angka", "pribadi", "kabar", "tanpa_bukti"]]);
  assert.equal(D.uraiRangkuman("maaf, tidak bisa", bahan), null);
  const p = D.uraiPutusan('{"putusan":{"1":"sah"}}', h.calon);
  assert.deepEqual([p.sah.length, p.tolak[0].alasan], [1, "tanpa_bukti"]); // yang tidak dinilai = tidak dipakai
});

await cek("nomor CS aplikasi: calon pelanggan yang membahas fitur, login, dan trial bukan rekan kerja", async () => {
  const G = await lib("src/lib/gaya-admin-def.ts");
  const chat = (id, ...b) => ({ id, nama: null, baris: b.map(([peran, teks], i) => ({ id: id * 10 + i, peran, teks })) });
  const calon = chat(1, [0, "kak fitur broadcast nya ada? saya mau trial dulu, loginnya gimana"], [2, "ada kak, daftar dulu ya"]);
  const rekan = chat(2, [0, "besok saya izin cuti ya, laptop saya taruh di kantor"], [2, "oke siap"]);
  const tanya = async (sistem) => (assert.match(sistem, /layanan pelanggan sebuah aplikasi/), JSON.stringify({ chat: { C1: { bukti: "saya mau trial dulu", jenis: "pelanggan" } } }));
  assert.deepEqual([G.tandaKerja(calon) >= 2, G.tandaKerja(calon, true)], [true, 0]);
  assert.deepEqual([...(await G.pilahChat([calon, rekan], tanya, true))].sort(), [[1, 1], [2, 2]]);
});

const id = {};
id.refund = await ajar(cs.id, "kalau ternyata tidak cocok uang saya bisa kembali?", "Bisa kak, ada jaminan uang kembali selama masa jaminan, tinggal ajukan dari menu Langganan");
id.lama = await ajar(cs.id, "nomor WhatsApp lama saya bisa dipakai?", "Bisa banget kak, pakai nomor yang sudah ada, tinggal scan QR seperti WhatsApp Web");
id.jam = await ajar(cs.id, "kalau malam AI nya masih jawab?", "Iya kak AI menjawab 24 jam, malam dan hari libur juga tetap jalan");
id.salah = await ajar(cs.id, "bisa dipakai buat telepon juga?", "Bisa kak buat telepon juga otomatis dijawab");
await ajar(cs.id, "punya saya kok belum aktif kak", "Akun kamu sudah kami aktifkan ya kak, coba dibuka lagi");
await ajar(cs.id, "", "Siap kak ditunggu kabar baiknya ya, semoga lancar usahanya");
const butir = { refund: ["Apakah ada jaminan uang kembali?", "Ada, uang bisa kembali selama masa jaminan. Ajukan dari menu Langganan.", "ada jaminan uang kembali selama masa jaminan"], lama: ["Apakah bisa memakai nomor WhatsApp yang sudah ada?", "Bisa, pakai nomor yang sudah ada dengan scan QR seperti WhatsApp Web.", "pakai nomor yang sudah ada"], jam: ["Apakah AI menjawab 24 jam?", "Ya, AI menjawab 24 jam, termasuk malam dan hari libur.", "AI menjawab 24 jam"], salah: ["Apakah AI bisa menjawab telepon?", "Bisa, telepon juga dijawab otomatis.", "buat telepon juga otomatis dijawab"] };
const rangkuman = (isi) => JSON.stringify({ inti: Object.entries(butir).filter(([k]) => isi.includes(`#${id[k]}\n`)).map(([k, [tanya, jawab, kutipan]]) => ({ tanya, jawab, sumber: [id[k]], kutipan })) });
const putusan = (isi) => JSON.stringify({ putusan: Object.fromEntries([...isi.matchAll(/\[(\d+)\]\nTANYA: (.+)/g)].map(([, n, t]) => [n, /telepon/.test(t) ? "bertentangan" : "sah"])) });
const normal = (jenis, isi) => (jenis === "rangkum" ? rangkuman(isi) : jenis === "periksa" ? putusan(isi) : "{}");

await cek("masa percobaan: hanya nomor CS ChatGerCep; nomor lain tidak memanggil AI", async () => {
  assert.deepEqual([await belajarPintar(cs.id), await belajarPintar(lain.id)], [true, false]);
  for (let i = 0; i < 4; i++) await ajar(lain.id, `pertanyaan nomor ${i} soal ukuran baju`, `Ukuran nomor ${i} tersedia lengkap ya kak`);
  assert.equal(await R.rangkumNomor(lain.id, true), null);
  assert.equal(minta.length, 0);
});
await cek("jawaban AI rusak: tidak ada yang tersimpan dan balasannya dicoba lagi berikutnya", async () => {
  jawabAi = () => "maaf saya tidak bisa";
  await assert.rejects(R.rangkumNomor(cs.id), /tidak terbaca/);
  assert.equal((await sql`SELECT 1 FROM pelajaran_inti`).length, 0);
  assert.equal((await sql`SELECT 1 FROM pelajaran_rangkum`).length, 0);
});
await cek("dirangkum: yang sah dipakai, yang bertentangan dengan Informasi Usaha disimpan sebagai ditolak", async () => {
  jawabAi = normal;
  minta.length = 0;
  assert.deepEqual(await R.rangkumNomor(cs.id), { bahan: 4, jadi: 3, ditolak: 1 });
  const bahan = minta.find((m) => m.jenis === "rangkum").isi;
  assert.ok(!/aktifkan|kabar baiknya/.test(bahan));
  assert.deepEqual([...(await sql`SELECT status, COUNT(*)::int n FROM pelajaran_inti GROUP BY 1 ORDER BY 1`)].map((x) => [x.status, x.n]), [[1, 3], [2, 1]]);
});
await cek("cara merangkum berubah: dirangkum ulang dari awal tanpa dobel; hasil lama tetap ada bila AI gagal", async () => {
  await sql`UPDATE pelajaran_rangkum SET versi = 1`;
  jawabAi = () => "rusak";
  await assert.rejects(R.rangkumNomor(cs.id), /tidak terbaca/);
  assert.equal((await I.buktiBelajar(cs.id)).aktif.length, 3);
  jawabAi = normal;
  assert.deepEqual(await R.rangkumNomor(cs.id), { bahan: 4, jadi: 3, ditolak: 1 });
  const b = await I.buktiBelajar(cs.id);
  assert.deepEqual([b.aktif.length, b.ditolak.length], [3, 1]);
});
await cek("kutipan yang salah ketiknya dirapikan AI tetap sah, yang karangan tetap ditolak", () => {
  const bahan = new Map([[1, { id: 1, pertanyaan: "bot diam ga kalau saya balas", jawaban: "bot diam ketika kakak balas manual kak jeda waktunya bisa di atur sama kaka di dashboard" }]]);
  const h = (kutipan) => D.uraiRangkuman(JSON.stringify({ inti: [{ tanya: "Apakah bot diam setelah dibalas manual?", jawab: "Ya, jedanya bisa diatur di dashboard.", sumber: [1], kutipan }] }), bahan).calon.length;
  assert.deepEqual([h("jeda waktunya bisa diatur kakak di dashboard"), h("bot akan mati selama tujuh hari penuh")], [1, 0]);
});
await cek("malam berikutnya tanpa balasan baru: tidak ada panggilan AI", async () => {
  minta.length = 0;
  assert.equal((await R.rangkumNomor(cs.id)).bahan, 0);
  assert.equal(minta.filter((m) => m.jenis !== "lain").length, 0);
});
await cek("pertanyaan semakna dengan kata lain menemukan jawabannya; yang tidak nyambung tidak membawa acuan apa pun", async () => {
  const a = await cari(cs.id, "uangnya bisa balik ga kalau ga cocok kak");
  assert.match(a.sistem, /Tanya: Apakah ada jaminan uang kembali\?\nJawab: Ada, uang bisa kembali/);
  assert.equal(a.inti.length >= 1, true);
  assert.match((await cari(cs.id, "bisa pakai nomor wa saya yang sekarang?")).sistem, /scan QR seperti WhatsApp Web/);
  const c = await cari(cs.id, "resep rendang padang yang enak gimana ya");
  assert.deepEqual([c.pelajaran, c.inti], [0, []]);
  assert.ok(!/telepon juga dijawab otomatis/.test((await cari(cs.id, "bisa jawab telepon ga kak")).sistem));
  assert.ok(!/sudah kami aktifkan/.test((await cari(cs.id, "akun saya kok belum aktif kak")).sistem));
});
await cek("nomor lain tetap memakai cara lama", async () => {
  const s = await cari(lain.id, "ukuran baju yang tersedia apa saja kak");
  assert.ok(s.pelajaran >= 1);
  assert.deepEqual(s.inti, []);
});
await cek("dipakai tercatat; dimatikan pemilik = tidak jadi acuan dan tidak dibuat lagi", async () => {
  const [x] = await sql`SELECT id FROM pelajaran_inti WHERE tanya LIKE '%24 jam%'`;
  await I.catatDipakai([x.id]);
  await I.catatDipakai([x.id]);
  let b = await I.buktiBelajar(cs.id);
  assert.deepEqual([b.aktif.length, b.dipakai, b.aktif[0].dipakai_n, b.ditolak[0].alasan, b.layak, b.semua], [3, 2, 2, "bertentangan", 4, 6]);
  assert.equal(await I.matikanInti(lain.id, x.id), false);
  assert.equal(await I.matikanInti(cs.id, x.id), true);
  assert.ok(!(await cari(cs.id, "apakah AI menjawab 24 jam?")).inti.includes(x.id));
  await sql`UPDATE pelajaran SET terakhir_pada = ${kini + 5} WHERE id = ANY(${[id.jam, id.refund, id.lama]})`;
  await R.rangkumNomor(cs.id, true);
  b = await I.buktiBelajar(cs.id);
  assert.equal(b.aktif.length, 2); // refund & lama diperbarui di tempat, jam tetap mati
});
await cek("balasan asal dihapus pemilik: rangkumannya ikut hilang; belajar dimatikan = tidak ada acuan", async () => {
  await P.hapusPelajaran(cs.id, id.refund);
  assert.ok(!/jaminan uang kembali/.test((await cari(cs.id, "uangnya bisa balik ga kalau ga cocok kak")).sistem));
  await N.setBelajar(cs.id, false);
  assert.equal((await cari(cs.id, "bisa pakai nomor wa lama?")).pelajaran, 0);
  assert.equal(await R.rangkumNomor(cs.id, true), null);
  await N.setBelajar(cs.id, true);
  await P.hapusPelajaran(cs.id);
  assert.equal((await sql`SELECT 1 FROM pelajaran_inti WHERE number_id = ${cs.id}`).length, 0);
});
await cek("kecepatan: 150 tanya-jawab dan 500 balasan", async () => {
  await sql`INSERT INTO pelajaran(number_id, sidik, pertanyaan, jawaban, terakhir_pada) SELECT ${cs.id}, 'b' || i, 'pertanyaan pelanggan soal fitur nomor ' || i, 'Fitur nomor ' || i || ' bisa dipakai langsung dari menu ya kak', ${kini} + i FROM generate_series(1, 500) i`;
  await sql`INSERT INTO pelajaran_inti(number_id, tanya, jawab, status, dibuat, diperbarui) SELECT ${cs.id}, 'Bagaimana cara memakai fitur ke ' || i, 'Buka menu lalu pilih fitur ke ' || i, 1, ${kini}, ${kini} FROM generate_series(1, 150) i`;
  I.segarkanInti(cs.id);
  const d = { numberId: cs.id, nomorChat: cs.id, kueri: "cara pakai fitur nomor 7 gimana kak", pesan: "cara pakai fitur nomor 7 gimana kak", cari: "fitur:* | nomor:*", dokumenToko: "" };
  const t0 = performance.now();
  await I.konteksPintar(d);
  const pertama = performance.now() - t0;
  const w = [];
  for (let i = 0; i < 9; i++) {
    const t = performance.now();
    await I.konteksPintar({ ...d, pesan: `cara pakai fitur nomor ${20 + i} gimana kak` });
    w.push(performance.now() - t);
  }
  const ms = w.sort((a, b) => a - b)[4];
  console.log(`        pertama ${pertama.toFixed(0)} ms (vektor belum ada), berikutnya median ${ms.toFixed(1)} ms`);
  assert.ok(ms < 120, `${ms} ms`);
});

console.log(`SEMUA LOLOS: ${lolos} uji belajar pintar`);
await sql.end({ timeout: 2 }).catch(() => {});
await pg.berhenti().catch(() => {});
process.exit(0);
