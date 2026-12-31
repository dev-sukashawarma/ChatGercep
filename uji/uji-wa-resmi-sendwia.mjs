// Uji nomor jalur resmi lewat SendWia (penyedia 'sendwia'): src/lib/wa-resmi-sendwia-def.ts, wa-resmi-sendwia.ts,
// wa-resmi.ts (pasang, kirim, template, webhook, jatah gratis & pengalihan ke nomor QR cadangan), antrean API (templat).
// Yang asli: semua modul itu + PostgreSQL 15 (sementara). Tiruan: SendWia (sendwia-tiruan.mjs) & Hermes. Tanpa jaringan.
// Pakai (dari akar proyek): node --no-warnings --import ./uji/loader.mjs uji/uji-wa-resmi-sendwia.mjs
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";
import { eventSendwia, mulaiSendwia } from "./sendwia-tiruan.mjs";

const akar = process.cwd();
const tmp = path.join(os.tmpdir(), "wa-uji-resmi-sendwia");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
process.env.DATABASE_URL = pg.url;
process.env.DATA_DIR = path.join(tmp, "data-kosong");
process.env.WA_SKALA_WAKTU ??= "0.2";
process.env.ML_PELUANG_AUDIT = "0";
process.env.AUTH_SECRET = "rahasia-uji-wa-resmi-sendwia-0123";
process.env.APP_URL = "https://mesin.contoh.test";
const sw = await mulaiSendwia();
process.env.SENDWIA_API_URL = sw.url;
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const kini = () => Math.floor(Date.now() / 1000);
async function tunggu(fn, ms = 8000, apa = "") {
  const t = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t > ms) throw new Error(`habis waktu menunggu ${apa || fn}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

// ---------- Hermes tiruan ----------
const hermes = { panggilan: 0, akhir: null };
const srvAi = http.createServer((req, res) => {
  let b = "";
  req.on("data", (c) => (b += c));
  req.on("end", () => {
    if (req.url.endsWith("/models")) return res.end("{}");
    hermes.panggilan++;
    hermes.akhir = { sesi: req.headers["x-hermes-session-id"], isi: b };
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: "Halo kak, pengiriman dilakukan tiap pagi." } }] }));
  });
});
await new Promise((r) => srvAi.listen(0, "127.0.0.1", r));
process.env.HERMES_API_URL = `http://127.0.0.1:${srvAi.address().port}`;
process.env.HERMES_API_KEY = "uji";

const def = await lib("src/lib/wa-resmi-sendwia-def.ts");
const { db } = await lib("src/lib/db.ts");
const wa = await lib("src/lib/wa.ts");
const bridge = await lib("src/lib/bridge.ts");
const resmi = await lib("src/lib/wa-resmi.ts");
const server = await lib("src/lib/wa-resmi-server.ts");
const antrean = await lib("src/lib/mesin/antrean.ts");
const { tambahNomor, nomorById } = await lib("src/lib/numbers.ts");
const { tambahDokumen } = await lib("src/lib/knowledge.ts");
const { dengar } = await lib("src/lib/peristiwa.ts");
const sql = await db();

let lolos = 0;
const gagalList = [];
async function cek(nama, fn) {
  const t0 = performance.now();
  try {
    await fn();
    lolos += 1;
    console.log(`  ok    ${nama} (${((performance.now() - t0) / 1000).toFixed(1)} dtk)`);
  } catch (e) {
    gagalList.push(nama);
    console.log(`  GAGAL ${nama}\n        ${String(e?.stack ?? e).split("\n").slice(0, 8).join("\n        ")}`);
  }
}
const peristiwa = [];
dengar((p) => peristiwa.push(p));

const KEY = "swk_live_benar_0123456789";
const BUDI = "628444000002";
const QR = "6281299990000";
let kunci = "";
let rahasia = "";
let urut = 0;
async function masuk(dari, teks, o = {}) {
  const e = eventSendwia(o.rahasia ?? rahasia, "message.received", {
    account_id: "acc_resmi",
    message_id: o.id ?? `wamid.SW${++urut}`,
    from: dari,
    type: "text",
    text: teks,
    contact_name: "Budi",
    received_at: new Date().toISOString(),
  });
  return resmi.terimaWebhookSendwia(o.kunci ?? kunci, e.body, e.tanda);
}
const kirimanKe = (tel) => sw.st.kiriman.filter((k) => k.to === tel);

const mulai = Date.now();
console.log("\n== Nomor resmi lewat SendWia: template, jatah gratis, pengalihan ==");

await cek("definisi murni: variabel bernama -> {{varN}}, mode jatah, bulan WIB, setelan & tombol divalidasi", async () => {
  const { body, urutan } = def.bodySendwia("Halo {{nama}}, {{produk}} sudah dikirim. Terima kasih {{nama}} sudah belanja di toko kami.");
  assert.equal(body, "Halo {{var1}}, {{var2}} sudah dikirim. Terima kasih {{var1}} sudah belanja di toko kami.");
  assert.deepEqual(urutan, ["nama", "produk"]);
  assert.equal(def.modeJatah({ layanan: 899, layanan_berbayar: 0 }, 900, true), "gratis");
  assert.equal(def.modeJatah({ layanan: 900, layanan_berbayar: 0 }, 900, true), "tautan");
  assert.equal(def.modeJatah({ layanan: 3, layanan_berbayar: 1 }, 900, true), "tautan", "balasan mulai ditagih = langsung pindah");
  assert.equal(def.modeJatah({ layanan: 5000, layanan_berbayar: 9 }, 900, false), "gratis", "tanpa nomor cadangan AI tetap menjawab");
  // 31 Des 2026 17.30 UTC = 1 Jan 2027 00.30 WIB
  assert.equal(def.bulanWib(Date.UTC(2026, 11, 31, 17, 30) / 1000), 202701);
  assert.equal(def.bulanWib(Date.UTC(2026, 11, 31, 16, 30) / 1000), 202612);
  assert.ok("galat" in def.rapikanSetelan({ batas_gratis: 1001 }));
  assert.ok("galat" in def.rapikanSetelan({ pesan_pindah: "lanjut di nomor lain ya" }), "pesan pindah wajib memuat {tautan}");
  assert.deepEqual(def.rapikanSetelan({ nomor_cadangan_id: "12", batas_gratis: 800 }), { data: { cadangan_id: 12, batas_gratis: 800 } });
  assert.ok("galat" in def.rapikanEkstra({ tombol: { teks: "Lacak", url: "http://x.id/{{1}}" } }), "harus https");
  assert.ok("galat" in def.rapikanEkstra({ tombol: { teks: "Lacak", url: "https://x.id/{{1}}" } }), "tombol dinamis butuh contoh");
  assert.ok("galat" in def.rapikanEkstra({ tombol: { teks: "Lacak", url: "https://x.id/{{1}}/a", contoh: "A1" } }), "{{1}} hanya di akhir");
  assert.deepEqual(def.rapikanEkstra({ tombol: { teks: "Lacak", url: "https://x.id/l/{{1}}", contoh: "INV1" }, footer: "Balas STOP untuk berhenti" }), {
    data: { tombol: { teks: "Lacak", url: "https://x.id/l/{{1}}", contoh: "INV1" }, footer: "Balas STOP untuk berhenti" },
  });
  assert.equal(def.rapikanKategori("utility"), "UTILITY");
  assert.equal(def.rapikanKategori("X"), null);
  assert.match(def.isiPesanPindah(null, def.tautanPindah(QR, def.teksAwalPindah("kapan  dikirim\nkak?"))), /wa\.me\/6281299990000\?text=kapan%20dikirim%20kak%3F/);
});

const [{ id: pemilik }] = await sql`INSERT INTO users(email, nama, password_hash, peran, created_at, followup_izin) VALUES ('sw@uji.id', 'Toko Skincare', 'x', 'user', ${kini() - 40 * 86400}, true) RETURNING id`;
await sql`INSERT INTO langganan(user_id, nama_paket, mulai, sampai, kuota_nomor, kuota_balasan, sumber) VALUES (${pemilik}, 'Bisnis', ${kini() - 86400}, ${kini() + 30 * 86400}, 3, 100000, 'admin')`;
const nQr = await tambahNomor("CS QR", pemilik);
const n0 = await tambahNomor("Nomor resmi", pemilik);
await sql`UPDATE numbers SET tunggu_detik = 1, tunggu_baca_detik = 3, saring_prospek = false, created_at = ${kini() - 30 * 86400} WHERE id = ${n0.id}`;
globalThis.__waNomor.janji = null;
await tambahDokumen({ numberId: n0.id, judul: "Usaha", sumber: "teks", teks: "Kamu CS toko skincare. Pengiriman tiap pagi, resi dikabari lewat chat." });
// Nomor QR cadangan "terhubung": jalur luar tiruan, supaya uji tidak butuh Baileys.
wa.pasangJalurLuar(
  {
    punya: (n) => n === nQr.sesi,
    info: () => ({ status: "WORKING", waId: QR, nama: "CS QR", alasan: null }),
    kesehatan: () => ({ stabilMs: 86400000, bahaya: null }),
    kirimTeks: async () => "x",
    kirimGambar: async () => "x",
    kirimDokumen: async () => "x",
    kirimVideo: async () => "x",
    kirimTemplat: async () => "x",
    tandaiDibaca: async () => {},
    lepas: async () => {},
  },
  "uji-qr",
);
await sql`UPDATE numbers SET wa_id = ${QR} WHERE id = ${nQr.id}`;
globalThis.__waNomor.janji = null;
await resmi.muatResmi();

// Chat dari masa scan QR: orangnya dikenali lewat LID, nomor HP-nya sudah diketahui.
const { createHash } = await import("node:crypto");
const kunciDari = (alamat) => createHash("sha256").update(`${n0.sesi}|${alamat}`).digest("hex").slice(0, 32);
const { catatPesan } = await lib("src/lib/percakapan.ts");
const LAMA = "628555000009";
await catatPesan({ numberId: n0.id, kunci: kunciDari("777@lid"), peran: 0, teks: "Serum untuk kulit sensitif ada?", waktu: kini() - 9000, telepon: LAMA, nama: "Sari", alamat: "777@lid" });

await cek("pasang: key salah ditolak, nomor Official dipilih, webhook SendWia terdaftar ke mesin, kredensial terenkripsi", async () => {
  await assert.rejects(resmi.pasangResmiSendwia(n0.id, { api_key: "sw_salah", setelan: {} }), /swk_/);
  await assert.rejects(resmi.pasangResmiSendwia(n0.id, { api_key: "swk_live_salah_0123456789", setelan: {} }), /API key SendWia ditolak/);
  await assert.rejects(resmi.pasangResmiSendwia(n0.id, { api_key: KEY, setelan: { cadangan_id: n0.id } }), /nomor ini sendiri/);
  const h = await resmi.pasangResmiSendwia(n0.id, { api_key: KEY, setelan: { cadangan_id: nQr.id } });
  assert.equal(h.nomor, "6281100001234");
  assert.match(h.webhook_url, /^https:\/\/mesin\.contoh\.test\/api\/wa\/sendwia\/[A-Za-z0-9_-]{20,}$/);
  kunci = h.webhook_url.split("/").pop();
  const w = sw.st.webhook.at(-1);
  assert.equal(w.url, h.webhook_url);
  assert.deepEqual(w.account_ids, ["acc_resmi"], "hanya nomor Official, bukan nomor QR di akun yang sama");
  rahasia = w.rahasia;
  const [r] = await sql`SELECT penyedia, phone_number_id, token_enkrip, rahasia_enkrip, cadangan_id, batas_gratis, aktif FROM nomor_resmi WHERE number_id = ${n0.id}`;
  assert.equal(r.penyedia, "sendwia");
  assert.equal(r.phone_number_id, "acc_resmi");
  assert.ok(!r.token_enkrip.includes("swk_") && !r.rahasia_enkrip.includes("whsec"), "tersimpan terenkripsi");
  assert.equal(r.cadangan_id, nQr.id);
  assert.equal(r.batas_gratis, 900);
  assert.equal((await nomorById(n0.id)).jalur, "resmi");
  assert.equal(wa.infoSesi(n0.sesi).status, "WORKING");
  const st = await resmi.statusResmi(n0.id);
  assert.equal(st.penyedia, "sendwia");
  assert.equal(st.verify_token, null);
});

await cek("pindah dari QR: chat lama ikut pindah saat nomor dipasang, jadi tidak ada chat kedua", async () => {
  const b = await sql`SELECT kunci, alamat, nama FROM percakapan WHERE number_id = ${n0.id}`;
  assert.deepEqual([...b], [{ kunci: kunciDari(`${LAMA}@s.whatsapp.net`), alamat: `${LAMA}@s.whatsapp.net`, nama: "Sari" }]);
});

await cek("chat yang telanjur dobel digabung: pesan urut, penghitung, jeda, stop, funnel, tautan akun; AI ingat obrolan lama", async () => {
  const { satukanChat } = await lib("src/lib/satukan-chat.ts");
  const [T, L, P] = ["628555000010", kunciDari("888@lid"), kunciDari("628555000010@s.whatsapp.net")];
  const t = kini() - 5000;
  const catat = (kunci, peran, teks, waktu, alamat, nama) => catatPesan({ numberId: n0.id, kunci, peran, teks, waktu, telepon: T, nama, alamat });
  await catat(L, 0, "Kak, toner mawar masih ada?", t, "888@lid", "Dewi");
  await catat(L, 1, "Masih ada, kak.", t + 5, "888@lid");
  await catat(P, 1, "Halo Dewi, jadi ambil tonernya?", t + 900, `${T}@s.whatsapp.net`);
  await sql`UPDATE percakapan SET minat = 2, minat_pada = ${t}, prospek = 1 WHERE kunci = ${L}`;
  await sql`INSERT INTO chat_state(kunci, sesi_ke, last_at, jeda_sampai, prospek) VALUES (${L}, 3, ${t}, ${t + 60}, 1), (${P}, 1, ${t + 900}, 0, 0)`;
  await sql`INSERT INTO followup_stop(kunci, dibuat) VALUES (${L}, ${t})`;
  await sql`INSERT INTO funnel(kunci, number_id, telepon, tahap, tahap1_pada, diubah) VALUES (${L}, ${n0.id}, ${T}, 3, ${t}, ${t}), (${P}, ${n0.id}, ${T}, 1, ${t + 900}, ${t + 900})`;
  await sql`UPDATE users SET cs_kunci = ${L} WHERE id = ${pemilik}`;
  // Tanpa nomor HP, dan orang yang sama di nomor lain: tidak disentuh.
  await catatPesan({ numberId: n0.id, kunci: "tanpa-hp", peran: 0, teks: "halo", telepon: null, alamat: "999@lid" });
  await catatPesan({ numberId: nQr.id, kunci: "nomor-lain", peran: 0, teks: "halo", telepon: T, alamat: "888@lid" });
  assert.equal(await satukanChat(n0.id, n0.sesi), 1);
  assert.equal(await satukanChat(n0.id, n0.sesi), 0, "aman diulang");
  const b = await sql`SELECT * FROM percakapan WHERE number_id = ${n0.id} AND telepon = ${T}`;
  assert.equal(b.length, 1);
  assert.deepEqual([b[0].kunci, b[0].nama, b[0].masuk_n, b[0].bot_n, b[0].cuplikan, b[0].minat, b[0].prospek, Number(b[0].terakhir_pada)], [P, "Dewi", 1, 2, "Halo Dewi, jadi ambil tonernya?", 2, 1, t + 900]);
  assert.deepEqual((await sql`SELECT teks FROM pesan_chat WHERE percakapan_id = ${b[0].id} ORDER BY id`).map((x) => x.teks), ["Kak, toner mawar masih ada?", "Masih ada, kak.", "Halo Dewi, jadi ambil tonernya?"]);
  assert.deepEqual((await sql`SELECT kunci, tahap FROM funnel WHERE telepon = ${T}`).map((x) => [x.kunci, x.tahap]), [[P, 3]]);
  assert.deepEqual((await sql`SELECT kunci FROM followup_stop`).map((x) => x.kunci), [P]);
  assert.equal((await sql`SELECT cs_kunci FROM users WHERE id = ${pemilik}`)[0].cs_kunci, P);
  assert.deepEqual((await sql`SELECT kunci, sesi_ke, prospek FROM chat_state WHERE kunci IN (${L}, ${P})`).map((x) => [x.kunci, x.sesi_ke, x.prospek]), [[P, -4, 1]]);
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM percakapan WHERE kunci IN ('tanpa-hp', 'nomor-lain')`)[0].n, 2);
  await sql`DELETE FROM percakapan WHERE kunci IN ('tanpa-hp', 'nomor-lain')`;
  await sql`UPDATE users SET cs_kunci = NULL WHERE id = ${pemilik}`;

  const n = hermes.panggilan;
  await masuk(T, "Jadi kak, yang tadi");
  await tunggu(() => hermes.panggilan > n, 8000, "AI menjawab chat gabungan");
  assert.match(hermes.akhir.isi, /toner mawar/, "obrolan masa QR ikut dibaca AI");
  await tunggu(() => kirimanKe(T).length, 8000, "jawaban terkirim");
  await bridge.tulisTuntas();
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM percakapan WHERE number_id = ${n0.id} AND telepon = ${T}`)[0].n, 1);
  assert.equal((await sql`SELECT sesi_ke FROM chat_state WHERE kunci = ${P}`)[0].sesi_ke, 4);
  // Jatah balasan gratis dihitung uji berikutnya dari nol.
  await sql`DELETE FROM pakai_resmi WHERE number_id = ${n0.id}`;
  globalThis.__waResmiSw.pakai.delete(n0.id);
});

await cek("template: variabel bebas -> {{varN}}, contoh berurutan, tombol & footer; isi yang sudah diajukan tidak bisa diubah", async () => {
  const isi = "Halo {{nama}}, terima kasih sudah membeli {{produk}} di toko kami. Pesanan {{invoice}} sedang kami siapkan, balas pesan ini kalau ada pertanyaan.";
  await assert.rejects(resmi.simpanTemplat(n0.id, { nama: "terima_kasih_pesanan", isi, kategori: "UTILITY", contoh: { produk: "Serum" } }), /contoh untuk variabel \{\{invoice\}\}/);
  const ekstra = { tombol: { teks: "Lihat pesanan", url: "https://toko.contoh/p/{{1}}", contoh: "INV-1" }, footer: "Balas STOP untuk berhenti" };
  const t = await resmi.simpanTemplat(n0.id, { nama: "terima_kasih_pesanan", isi, kategori: "UTILITY", contoh: { produk: "Face Wash 100 ml", invoice: "INV-2026-0042" }, ekstra });
  assert.equal(t.status, "PENDING");
  assert.deepEqual(t.ekstra, ekstra);
  const aju = sw.st.templat.at(-1).aju;
  assert.equal(aju.body, "Halo {{var1}}, terima kasih sudah membeli {{var2}} di toko kami. Pesanan {{var3}} sedang kami siapkan, balas pesan ini kalau ada pertanyaan.");
  assert.deepEqual(aju.examples, ["Budi", "Face Wash 100 ml", "INV-2026-0042"]);
  assert.equal(aju.category, "UTILITY");
  assert.equal(aju.account, "acc_resmi");
  assert.deepEqual(aju.buttons, [{ type: "URL", text: "Lihat pesanan", url: "https://toko.contoh/p/{{1}}", example: "INV-1" }]);
  assert.equal(aju.footer, "Balas STOP untuk berhenti");
  await assert.rejects(resmi.simpanTemplat(n0.id, { nama: "terima_kasih_pesanan", isi: isi.replace("Halo", "Hai"), contoh: { produk: "a", invoice: "b" }, ekstra }), /_v2/);
  await assert.rejects(resmi.siapkanTemplatKirim(n0.id, { nama: "terima_kasih_pesanan", bahasa: "id", variabel: {} }), /belum disetujui/);
  sw.st.templat.at(-1).statusMeta = "APPROVED";
  const daftar = await resmi.sinkronTemplat(n0.id);
  assert.equal(daftar.find((x) => x.nama === "terima_kasih_pesanan").status, "APPROVED");
  assert.ok(peristiwa.some((p) => p.jenis === "templat.status" && p.status === "APPROVED"), "event templat.status");
});

await cek("kirim template: variabel & tombol wajib, isi tercatat, biaya dihitung sebagai templat (bukan jatah gratis)", async () => {
  const t = { nama: "terima_kasih_pesanan", bahasa: "id", variabel: { nama: "Budi", produk: "Face Wash 100 ml" } };
  await assert.rejects(resmi.siapkanTemplatKirim(n0.id, t), /invoice/);
  await assert.rejects(resmi.siapkanTemplatKirim(n0.id, { ...t, variabel: { ...t.variabel, invoice: "INV-9" } }), /tombol/);
  const lengkap = { ...t, variabel: { ...t.variabel, invoice: "INV-9" }, tombol: "INV-9" };
  const { teks } = await resmi.siapkanTemplatKirim(n0.id, lengkap);
  assert.match(teks, /^Halo Budi, terima kasih sudah membeli Face Wash 100 ml di toko kami\. Pesanan INV-9/);
  assert.match(teks, /\[Lihat pesanan\]\n\nBalas STOP untuk berhenti$/);
  // Lewat antrean API: masuk dengan teks hasil render, ditolak bila digabung dengan teks lain / nomor bukan resmi.
  const n = await nomorById(n0.id);
  await assert.rejects(antrean.masukkanPesan({ nomor: n, ke: BUDI, teks: "halo", templat: lengkap }), /tidak bisa digabung/);
  await assert.rejects(antrean.masukkanPesan({ nomor: await nomorById(nQr.id), ke: BUDI, templat: lengkap }), /jalur WhatsApp resmi/);
  const p = await antrean.masukkanPesan({ nomor: n, ke: BUDI, templat: lengkap });
  const [isiAntre] = await sql`SELECT isi FROM pesan_keluar WHERE id = ${p.id}`;
  assert.equal(isiAntre.isi.teks, teks);
  assert.equal(isiAntre.isi.templat.tombol, "INV-9");
  const id = await wa.kirimTemplat(n0.sesi, `${BUDI}@s.whatsapp.net`, lengkap);
  const k = kirimanKe(BUDI).at(-1);
  assert.equal(k.type, "template");
  assert.equal(k.template_id, sw.st.templat.at(-1).id);
  assert.equal(k.from, "acc_resmi");
  assert.equal(k.max_charge_idr, 5000);
  assert.deepEqual(k.components, [
    { type: "body", parameters: [{ type: "text", text: "Budi" }, { type: "text", text: "Face Wash 100 ml" }, { type: "text", text: "INV-9" }] },
    { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "INV-9" }] },
  ]);
  assert.match(id, /^wamid\./);
  const [pk] = await sql`SELECT layanan, templat, biaya FROM pakai_resmi WHERE number_id = ${n0.id}`;
  assert.deepEqual({ ...pk }, { layanan: 0, templat: 1, biaya: 666 });
});

await cek("webhook: tanda salah 401, kunci asing 404 (route lanjut ke CRM), balasan pelanggan dijawab AI di nomor resmi (jatah gratis)", async () => {
  assert.equal(await masuk(BUDI, "kapan dikirim kak?", { rahasia: "whsec_salah" }), 401);
  assert.equal(await masuk(BUDI, "kapan dikirim kak?", { kunci: "kunci-asing-xyz" }), 404);
  const awal = kirimanKe(BUDI).length;
  const ai = hermes.panggilan;
  assert.equal(await masuk(BUDI, "kapan dikirim kak?", { id: "wamid.BUDI-1" }), 200);
  assert.equal(await masuk(BUDI, "kapan dikirim kak?", { id: "wamid.BUDI-1" }), 200, "kiriman ulang tetap 200");
  await tunggu(() => kirimanKe(BUDI).length > awal, 8000, "balasan AI lewat SendWia");
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(kirimanKe(BUDI).length, awal + 1, "duplikat tidak dijawab dua kali");
  assert.ok(hermes.panggilan > ai);
  const k = kirimanKe(BUDI).at(-1);
  assert.equal(k.type, "text");
  assert.match(k.text.body, /tiap pagi/);
  assert.equal(k.max_charge_idr, 700, "pagar biaya balasan");
  assert.equal(k.context?.message_id, "wamid.BUDI-1");
  const s = await resmi.statusSendwia(n0.id);
  assert.equal(s.jatah.terpakai, 1);
  assert.equal(s.mode, "gratis");
  assert.equal(s.nomor_cadangan, QR);
  // Histori: template yang kita kirim + pesan Budi + balasan AI (AI tahu konteks pesanan).
  await bridge.tulisTuntas();
  const isi = await sql`SELECT m.peran, m.teks FROM pesan_chat m JOIN percakapan p ON p.id = m.percakapan_id WHERE p.number_id = ${n0.id} AND p.telepon = ${BUDI} ORDER BY m.id`;
  assert.ok(isi.some((x) => x.peran === 0 && /kapan dikirim/.test(x.teks)));
  assert.ok(isi.some((x) => x.peran !== 0 && /tiap pagi/.test(x.teks)));
});

await cek("status kiriman SendWia -> ack (delivered = 3)", async () => {
  const id = `wamid.${sw.st.kiriman.length}`;
  const e = eventSendwia(rahasia, "message.status", { account_id: "acc_resmi", message_id: id, status: "delivered" });
  assert.equal(await resmi.terimaWebhookSendwia(kunci, e.body, e.tanda), 200);
  await tunggu(() => peristiwa.some((p) => p.jenis === "pesan.status" && p.waId === id && p.status === 3), 2000, "pesan.status 3");
});

await cek("jatah hampir habis: pesan tercatat tanpa AI, satu tautan ke nomor QR cadangan berisi pertanyaannya, tidak diulang dalam 24 jam", async () => {
  await resmi.aturSendwia(n0.id, { batas_gratis: 1 });
  const SITI = "628444000003";
  const ai = hermes.panggilan;
  assert.equal(await masuk(SITI, "serumnya cocok buat kulit berminyak?"), 200);
  await tunggu(() => kirimanKe(SITI).length === 1, 4000, "tautan pindah");
  const k = kirimanKe(SITI)[0];
  assert.match(k.text.body, /wa\.me\/6281299990000\?text=serumnya%20cocok%20buat%20kulit%20berminyak%3F/);
  assert.equal(k.max_charge_idr, 700);
  assert.equal(await masuk(SITI, "halo?"), 200);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(kirimanKe(SITI).length, 1, "tautan paling sering sekali per 24 jam");
  assert.equal(hermes.panggilan, ai, "AI nomor resmi tidak dipanggil");
  await bridge.tulisTuntas();
  const isi = await sql`SELECT m.teks FROM pesan_chat m JOIN percakapan p ON p.id = m.percakapan_id WHERE p.number_id = ${n0.id} AND p.telepon = ${SITI} ORDER BY m.id`;
  assert.ok(isi.some((x) => /kulit berminyak/.test(x.teks)), "pesan pelanggan tetap tercatat (dan sampai ke webhook aplikasi)");
  const s = await resmi.statusSendwia(n0.id);
  assert.equal(s.mode, "tautan");
  assert.equal(s.tautan, 1);
  // Tanpa nomor cadangan: AI tetap menjawab di nomor resmi.
  await resmi.aturSendwia(n0.id, { cadangan_id: null });
  const RUDI = "628444000004";
  assert.equal(await masuk(RUDI, "ada promo?"), 200);
  await tunggu(() => kirimanKe(RUDI).length === 1, 8000, "AI menjawab karena tanpa cadangan");
  assert.doesNotMatch(kirimanKe(RUDI)[0].text.body, /wa\.me/);
  await resmi.aturSendwia(n0.id, { cadangan_id: nQr.id, batas_gratis: 900 });
});

await cek("balasan yang mulai ditagih SendWia: nomor langsung beralih ke mode tautan", async () => {
  sw.st.hargaLayanan = 397;
  await sql`UPDATE pakai_resmi SET layanan = 0, layanan_berbayar = 0 WHERE number_id = ${n0.id}`;
  globalThis.__waResmiSw.pakai.delete(n0.id);
  const ANI = "628444000005";
  assert.equal(await masuk(ANI, "berapa harga toner?"), 200);
  await tunggu(() => kirimanKe(ANI).length === 1, 8000, "AI menjawab (berbayar)");
  // Biaya dicatat sesaat sesudah SendWia menjawab.
  await tunggu(async () => (await resmi.statusSendwia(n0.id)).mode === "tautan", 2000, "mode tautan");
  sw.st.hargaLayanan = 0;
});

await cek("SendWia lambat: jawaban 'masih diproses' ditunggu sampai ada hasil (bukan gagal palsu), satu pesan & satu biaya", async () => {
  const t = { nama: "terima_kasih_pesanan", bahasa: "id", variabel: { nama: "Sari", produk: "Serum", invoice: "INV-LAMBAT" }, tombol: "INV-LAMBAT" };
  const [awal] = await sql`SELECT templat, biaya FROM pakai_resmi WHERE number_id = ${n0.id}`;
  const SARI = "628444000077";
  sw.st.lambat = 2;
  assert.match(await wa.kirimTemplat(n0.sesi, `${SARI}@s.whatsapp.net`, t), /^wamid\./);
  assert.equal(kirimanKe(SARI).length, 1);
  const kunciKirim = sw.st.permintaan.filter((x) => x.jalur.endsWith("/messages") && x.j?.to === SARI).map((x) => x.idem);
  assert.equal(kunciKirim.length, 4, "1 kirim + 2 'masih diproses' + 1 hasil");
  assert.equal(new Set(kunciKirim).size, 1, "kunci yang sama");
  const [akhir] = await sql`SELECT templat, biaya FROM pakai_resmi WHERE number_id = ${n0.id}`;
  assert.deepEqual([akhir.templat - awal.templat, akhir.biaya - awal.biaya], [1, sw.st.harga]);
  // Kunci dipakai untuk isi lain = penolakan biasa, tidak ditunggu.
  sw.st.galatKirim = { status: 409, code: "idempotency_conflict", message: "Idempotency-Key sudah dipakai untuk isi yang berbeda" };
  const mulaiTolak = Date.now();
  await assert.rejects(wa.kirimTemplat(n0.sesi, `${SARI}@s.whatsapp.net`, t), /isi yang berbeda/);
  assert.ok(Date.now() - mulaiTolak < 500);
  sw.st.galatKirim = null;
});

await cek("lepas: webhook di SendWia dicabut, kembali ke QR; kunci lama 404", async () => {
  const w = sw.st.webhook.at(-1);
  await resmi.lepasResmi(n0.id);
  assert.ok(sw.st.webhook.find((x) => x.id === w.id).dihapus);
  assert.equal((await nomorById(n0.id)).jalur, "baileys");
  assert.equal(await masuk(BUDI, "halo"), 404);
});

await cek("hemat resource: 200 webhook status beruntun (median < 2 ms), status pemakaian dari memori", async () => {
  await resmi.pasangResmiSendwia(n0.id, { api_key: KEY, setelan: {} });
  kunci = sw.st.webhook.at(-1).url.split("/").pop();
  rahasia = sw.st.webhook.at(-1).rahasia;
  const ms = [];
  for (let i = 0; i < 200; i++) {
    const e = eventSendwia(rahasia, "message.status", { account_id: "acc_resmi", message_id: `wamid.lain${i}`, status: "delivered" });
    const t0 = performance.now();
    assert.equal(await resmi.terimaWebhookSendwia(kunci, e.body, e.tanda), 200);
    ms.push(performance.now() - t0);
  }
  ms.sort((a, b) => a - b);
  const t1 = performance.now();
  for (let i = 0; i < 100; i++) await resmi.statusSendwia(n0.id);
  const msStatus = (performance.now() - t1) / 100;
  console.log(`        (200 webhook status: median ${ms[100].toFixed(2)} ms, p95 ${ms[190].toFixed(2)} ms; statusSendwia rata-rata ${msStatus.toFixed(2)} ms)`);
  assert.ok(ms[100] < 2, `median ${ms[100]} ms`);
});

await cek("SENDWIA_NOMOR: diurai ketat, entri salah tidak ikut dipakai", async () => {
  const { nomor, salah } = server.uraiNomorServer(` 12:6281234567890:${KEY} , 13:abc:${KEY},14:6281234567891:kunci, 12:6281234567892:${KEY},`);
  assert.deepEqual(nomor, [{ id: 12, waId: "6281234567890", kunci: KEY }]);
  assert.deepEqual(salah, [2, 3, 4]);
  assert.deepEqual(server.uraiNomorServer(undefined), { nomor: [], salah: [] });
});

await cek("SENDWIA_NOMOR: QR tidak disentuh sampai nomornya tersambung Official, lalu dipindah sekali dan AI menjawab di nomor resmi", async () => {
  const WA = "6285200001111";
  const n = await tambahNomor("Toko pindah", pemilik);
  await sql`UPDATE numbers SET wa_id = ${WA}, tunggu_detik = 1, tunggu_baca_detik = 3, saring_prospek = false, created_at = ${kini() - 30 * 86400} WHERE id = ${n.id}`;
  globalThis.__waNomor.janji = null;
  await tambahDokumen({ numberId: n.id, judul: "Usaha", sumber: "teks", teks: "Kamu CS toko skincare pria. Pengiriman tiap pagi." });
  const s = { id: n.id, waId: WA, kunci: KEY };
  const webhook = sw.st.webhook.length;
  const jalur = async () => (await nomorById(n.id)).jalur;

  assert.equal(await server.sambungNomor(s), "menunggu", "nomornya belum ada di SendWia");
  const akun = { object: "account", id: "acc_pindah", name: "Toko pindah", phone_number: "+62 852-0000-1111", gateway: "unofficial", status: "connected", waba_mode: null };
  sw.st.akun.push(akun);
  assert.equal(await server.sambungNomor(s), "menunggu", "Unofficial tidak pernah dipakai");
  Object.assign(akun, { gateway: "official", waba_mode: "managed", status: "pending" });
  assert.equal(await server.sambungNomor(s), "menunggu", "Official tapi belum aktif");
  assert.equal(await jalur(), "baileys");
  assert.equal(sw.st.webhook.length, webhook, "belum ada webhook yang didaftarkan");
  await assert.rejects(server.sambungNomor({ ...s, waId: "6285200002222" }), /berbeda/);

  akun.status = "connected";
  assert.deepEqual(await server.putaranSambung([s]), [], "beres: tidak diperiksa lagi");
  assert.equal(await jalur(), "resmi");
  const w = sw.st.webhook.at(-1);
  assert.deepEqual(w.account_ids, ["acc_pindah"], "akun yang nomornya cocok, walau ada Official lain");

  const e = eventSendwia(w.rahasia, "message.received", { account_id: "acc_pindah", message_id: "wamid.PINDAH1", from: "628444000099", type: "text", text: "kapan dikirim kak?", contact_name: "Ani", received_at: new Date().toISOString() });
  assert.equal(await resmi.terimaWebhookSendwia(w.url.split("/").pop(), e.body, e.tanda), 200);
  const k = (await tunggu(() => kirimanKe("628444000099").length && kirimanKe("628444000099"), 15000, "balasan AI"))[0];
  assert.equal(k.from, "acc_pindah");
  assert.notEqual(k.type, "template", "balasan AI = pesan layanan, bukan template");

  const minta = sw.st.permintaan.length;
  assert.equal(await server.sambungNomor(s), "sudah");
  assert.equal(sw.st.permintaan.length, minta, "sesudah beres tidak ada permintaan ke SendWia");
  await resmi.lepasResmi(n.id);
  assert.equal(await server.sambungNomor(s), "dikembalikan", "dikembalikan ke QR = tidak dipaksa pindah lagi");
  assert.equal(await jalur(), "baileys");
});

await cek("SENDWIA_NOMOR: kunci ditolak SendWia = QR tetap dipakai, dicoba lagi, kunci tidak masuk log", async () => {
  const n = await tambahNomor("Kunci salah", pemilik);
  await sql`UPDATE numbers SET wa_id = '6285200003333' WHERE id = ${n.id}`;
  globalThis.__waNomor.janji = null;
  const s = { id: n.id, waId: "6285200003333", kunci: "swk_live_salah_0123456789" };
  const log = [];
  const asli = console.info;
  console.info = (...a) => log.push(a.join(" "));
  try {
    assert.deepEqual(await server.putaranSambung([s]), [s]);
    assert.deepEqual(await server.putaranSambung([s]), [s]);
  } finally {
    console.info = asli;
  }
  assert.equal(log.length, 1, "kabar yang sama tidak diulang");
  assert.ok(!log[0].includes("swk_"));
  assert.equal((await nomorById(n.id)).jalur, "baileys");
});

await cek("menyatukan 5.000 chat (100.000 pesan) cepat, dan tanpa pekerjaan nyaris gratis", async () => {
  const { satukanChat } = await lib("src/lib/satukan-chat.ts");
  const n = await tambahNomor("Ramai", pemilik).catch(async () => (await sql`INSERT INTO numbers(sesi, label, created_at) VALUES ('ramai', 'Ramai', ${kini()}) RETURNING id, sesi`)[0]);
  await sql`INSERT INTO percakapan(number_id, kunci, telepon, alamat, masuk_n, terakhir_pada) SELECT ${n.id}, 'r' || i, '62877' || lpad((i / 2)::text, 7, '0'), i || '@lid', 20, ${kini()} FROM generate_series(1, 5000) i`;
  await sql`INSERT INTO pesan_chat(percakapan_id, peran, teks, waktu) SELECT p.id, 0, 'pesan', ${kini()} FROM percakapan p, generate_series(1, 20) WHERE p.number_id = ${n.id}`;
  await sql`INSERT INTO chat_state(kunci, last_at) SELECT kunci, 1 FROM percakapan WHERE number_id = ${n.id}`;
  await sql`ANALYZE percakapan, pesan_chat, chat_state`;
  let t0 = performance.now();
  assert.equal(await satukanChat(n.id, n.sesi), 5000);
  const penuh = performance.now() - t0;
  t0 = performance.now();
  assert.equal(await satukanChat(n.id, n.sesi), 0);
  const kosong = performance.now() - t0;
  console.log(`        digabung ${penuh.toFixed(0)} ms, tanpa pekerjaan ${kosong.toFixed(0)} ms`);
  const [r] = await sql`SELECT COUNT(*)::int AS n, SUM(masuk_n)::int AS m FROM percakapan WHERE number_id = ${n.id}`;
  assert.deepEqual([r.n, r.m], [2501, 100000]);
  assert.ok(penuh < 8000 && kosong < 200);
});

await bridge.tulisTuntas();
console.log(`\n${gagalList.length ? "ADA YANG GAGAL" : "SEMUA LOLOS"}: ${lolos} lolos, ${gagalList.length} gagal, ${((Date.now() - mulai) / 1000).toFixed(0)} dtk`);
if (gagalList.length) console.log("Gagal:\n- " + gagalList.join("\n- "));
srvAi.close();
sw.tutup();
await globalThis.__waPg?.sql.end({ timeout: 2 }).catch(() => {});
await pg.berhenti().catch(() => {});
process.exit(gagalList.length ? 1 : 0);
