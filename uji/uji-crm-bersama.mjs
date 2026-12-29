// Uji CRM yang memakai nomor & API key GercepBot (nomor CS di WhatsApp resmi SendWia), bukan nomor CRM terpisah:
// pemindahan sekali dari nomor lama, saldo & template akun baru, sapaan, balasan pelanggan, Inbox, dan GercepBot tidak
// terganggu. SendWia & Hermes tiruan. Pakai: node --import ./uji/loader.mjs uji/uji-crm-bersama.mjs
import assert from "node:assert/strict";
import { mkdirSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";
import { eventSendwia, mulaiSendwia } from "./sendwia-tiruan.mjs";

const akar = process.cwd();
const tmp = path.join(os.tmpdir(), `wa-uji-crm-bersama-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
const { st: sw, url, tutup } = await mulaiSendwia();
const hermes = [];
const srvAi = http.createServer(async (req, res) => {
  let b = "";
  for await (const c of req) b += c;
  if (req.url.endsWith("/models")) return res.end("{}");
  hermes.push(b);
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ choices: [{ message: { content: "Siap, paketnya bisa dibayar lewat GoPay.\n<nilai>prospek</nilai><minat>hangat</minat>" } }] }));
});
await new Promise((r) => srvAi.listen(0, "127.0.0.1", r));
Object.assign(process.env, {
  DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "kosong"), AUTH_SECRET: "s".repeat(48), SENDWIA_API_URL: url, APP_URL: "https://uji.test", WA_SKALA_WAKTU: "0.02",
  HERMES_API_URL: `http://127.0.0.1:${srvAi.address().port}`, HERMES_API_KEY: "uji", SENDWIA_LEADS_API_KEY: "swk_live_benar_baru", ML_PELUANG_AUDIT: "0",
});
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const { db, sekarang, setSetting, getSetting } = await lib("src/lib/db.ts");
const F = await lib("src/lib/followup.ts");
const W = await lib("src/lib/crm-wa.ts");
const O = await lib("src/lib/crm-wa-otomatis.ts");
const L = await lib("src/lib/leads/leads.ts");
const R = await lib("src/lib/wa-resmi.ts");
const P = await lib("src/lib/pengguna.ts");
const B = await lib("src/lib/bridge.ts");
const N = await lib("src/lib/numbers.ts");
const { jalurSesi } = await lib("src/lib/wa.ts");
const sql = await db();
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
async function tunggu(fn, apa) {
  for (let i = 0; i < 400; i++, await tidur(20)) {
    const v = await fn();
    if (v) return v;
  }
  throw new Error(`habis waktu: ${apa}`);
}
let lolos = 0;
const cek = async (nama, fn) => {
  await fn();
  lolos++;
  console.log(`  ok  ${nama}`);
};

const WA_LAMA = "6281100001111";
const WA_CS = "6281100002222";
const admin = await P.buatAkun({ email: "admin@uji.id", nama: "Admin", password: "rahasia-uji-01", peran: "admin" });
await sql`UPDATE users SET peran = 'admin' WHERE id = ${admin.id}`;
let urut = 0;
const calon = async (nama, wa) => {
  const u = await P.buatAkun({ email: `${nama.toLowerCase()}@uji.id`, nama, password: "rahasia-uji-01" });
  await sql`INSERT INTO numbers(sesi, label, created_at, user_id, wa_id) VALUES (${`s-${urut++}`}, 'Toko', ${sekarang()}, ${u.id}, ${wa})`;
  return u;
};
const budi = await calon("Budi", "6281200000001");
const citra = await calon("Citra", "6281200000002");
const dodi = await calon("Dodi", "6281200000003");
const cs = await N.tambahNomor("GercepBot", null);
await sql`UPDATE numbers SET wa_id = ${WA_CS} WHERE id = ${cs.id}`;
N.segarkanNomor();
await (await lib("src/lib/knowledge.ts")).tambahDokumen({ numberId: cs.id, judul: "Data ChatGerCep", sumber: "teks", teks: "Paket Starter bisa dibayar lewat GoPay." });
await setSetting("followup", JSON.stringify({ aktif: false, nomorId: cs.id }));
F.mulaiFollowup();
for (const t of ["timer", "timerPindai", "timerUsaha"]) clearInterval(globalThis.__waFollowup[t]);
const pasangAkun = (id, nomor) => Object.assign(sw.akun[0], { id, phone_number: nomor });
const hidup = () => sw.webhook.filter((w) => !w.dihapus);

// Keadaan sebelum pindah: CRM punya nomor sendiri, templatenya sudah disetujui, dan remnya menyala.
pasangAkun("acc_lama", WA_LAMA);
await W.mulaiCrmWa();
await W.sambungkan("swk_live_benar_lama");
await W.ajukanTemplat();
for (const t of sw.templat) t.status = "APPROVED";
await W.sinkronTemplat();
await setSetting("crm_wa_otomatis_rem", JSON.stringify({ pada: sekarang(), alasan: "3 dari 10 pesan gagal" }));
const barisLama = (await sql`SELECT id FROM numbers WHERE wa_id = ${WA_LAMA}`)[0].id;
// Akun SendWia baru = nomor GercepBot, saldo & template sendiri.
const templatLama = sw.templat;

await cek("nomor CS tidak bisa dipasang sebagai nomor CRM terpisah (wa_id-nya akan hilang)", async () => {
  pasangAkun("acc_baru", WA_CS);
  await assert.rejects(() => W.sambungkan("swk_live_benar_baru"), /nomor CS/);
  assert.equal((await N.nomorById(cs.id)).wa_id, WA_CS);
});

await cek("key di server tersambung: CRM ikut pindah sendiri, sambungan lama dilepas, template diajukan ulang", async () => {
  sw.templat = [];
  sw.saldo = 50000;
  await L.sambungDariServer();
  const s = await W.statusCrmWa();
  assert.deepEqual([s.nomor, s.saldo, s.terhubung, s.bersama], [WA_CS, 50000, true, true]);
  assert.match(s.key, /baru$/);
  assert.equal(await getSetting("crm_wa_kredensial"), "");
  assert.ok(await getSetting("crm_wa_kredensial_lama"));
  assert.equal(await getSetting("crm_wa_otomatis_rem"), "");
  assert.deepEqual(hidup().map((w) => w.account_ids[0]), ["acc_baru"]);
  const crm = sw.templat.filter((t) => t.meta_name.startsWith("cg_crm_"));
  assert.equal(crm.length, 8);
  assert.ok(crm.every((t) => t.aju.account === "acc_baru"));
  assert.equal(sw.templat.filter((t) => t.meta_name.startsWith("cg_fu_")).length, 0);
  assert.equal((await O.setelanOtomatis()).aktif, false);
});

await cek("GercepBot utuh: wa_id & jalurnya tetap, dan pindah kedua kali tidak mengajukan dobel", async () => {
  const n = await N.nomorById(cs.id);
  assert.equal(n.wa_id, WA_CS);
  assert.equal(jalurSesi(n.sesi), "resmi");
  assert.equal((await N.nomorById(barisLama)).wa_id, WA_LAMA);
  const sebelum = sw.templat.length;
  await Promise.all([W.ikutNomorCs(), W.ikutNomorCs()]);
  await W.ikutNomorCs();
  assert.equal(sw.templat.length, sebelum);
  await assert.rejects(() => W.putuskan(), /GercepBot/);
  await assert.rejects(() => W.sambungkan("swk_live_benar_lain"), /GercepBot/);
});

await cek("belum disetujui Meta = tidak terkirim; id template lama tidak pernah dipakai", async () => {
  const p = await W.pratinjauTemplat(budi.id);
  assert.equal(p.boleh, false);
  assert.ok(!templatLama.some((t) => sw.kiriman.some((k) => k.template_id === t.id)));
  assert.equal(sw.kiriman.length, 0);
});

const sapa = async (u, siapa = null) => {
  const p = await W.pratinjauTemplat(u.id);
  return W.kirimTemplat(siapa, u.id, p.harga, crypto.randomUUID(), p.isi);
};
const event = async (type, d) => {
  const w = hidup().at(-1);
  const e = eventSendwia(w.rahasia, type, { account_id: "acc_baru", ...d });
  assert.equal(await R.terimaWebhookSendwia(w.url.split("/").at(-1), e.body, e.tanda), 200);
};
const masuk = (dari, teks) => event("message.received", { from: dari, contact_name: "x", message_id: `m-${++urut}`, type: "text", text: teks, received_at: new Date().toISOString() });
const inbox = async (tel) => {
  const [c] = await sql`SELECT id FROM crm_wa_chat WHERE telepon = ${tel}`;
  return c ? (await W.dataInbox(c.id)).pesan : null;
};

await cek("disetujui: sapaan dikirim dari nomor GercepBot, terhitung di pemakaian & kuota nomornya", async () => {
  for (const t of sw.templat) t.status = "APPROVED";
  await W.sinkronTemplat();
  await sapa(budi);
  assert.deepEqual([sw.kiriman[0].from, sw.kiriman[0].to], ["acc_baru", "6281200000001"]);
  const [p] = await sql`SELECT templat, biaya FROM pakai_resmi WHERE number_id = ${cs.id}`;
  assert.deepEqual([p.templat, Number(p.biaya)], [1, 666]);
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM kiriman_templat WHERE penerima = '6281200000001'`)[0].n, 1);
});

await cek("status dari webhook GercepBot sampai ke Inbox CRM", async () => {
  await event("message.status", { message_id: "wamid.1", status: "read" });
  await tunggu(async () => (await inbox("6281200000001"))[0].status === "dibaca", "status dibaca");
});

await cek("balasan pelanggan dijawab AI GercepBot satu kali tanpa tautan pindah, dan dua arahnya tampil di Inbox", async () => {
  await masuk("6281200000001", "bisa bayar pakai gopay?");
  await tunggu(() => sw.kiriman.length >= 2, "balasan AI");
  await tidur(500);
  assert.equal(sw.kiriman.length, 2);
  assert.match(sw.kiriman[1].text.body, /GoPay/);
  assert.doesNotMatch(sw.kiriman[1].text.body, /wa\.me/);
  assert.equal(hermes.filter((h) => h.includes("bisa bayar pakai gopay")).length, 1);
  assert.match(hermes.find((h) => h.includes("bisa bayar pakai gopay")), /budi@uji\.id/);
  const p = await inbox("6281200000001");
  assert.deepEqual(p.map((x) => [x.masuk, x.jenis]), [[false, "template"], [true, "text"], [false, "text"]]);
  assert.equal(p[2].otomatis, true);
});

await cek("chat GercepBot dari orang yang tidak disapa CRM tetap dijawab tapi tidak masuk Inbox", async () => {
  const n = sw.kiriman.length;
  await masuk("6281999990000", "halo mau tanya");
  await tunggu(() => sw.kiriman.length > n, "balasan AI");
  await tidur(200);
  assert.equal(await inbox("6281999990000"), null);
});

await cek("staf membalas dari Inbox lewat nomor GercepBot, lalu AI diam di chat itu", async () => {
  const [c] = await sql`SELECT id FROM crm_wa_chat WHERE telepon = '6281200000001'`;
  await W.balasChat(admin, c.id, "Halo Budi, saya bantu ya.", crypto.randomUUID());
  await B.tulisTuntas();
  const n = sw.kiriman.length;
  assert.equal(sw.kiriman.at(-1).from, "acc_baru");
  await tidur(3500); // jeda bawaan GercepBot (3 detik) sudah lewat, jeda 30 menit dari Inbox belum
  await masuk("6281200000001", "oke kak");
  await tidur(700);
  assert.equal(sw.kiriman.length, n);
});

await cek("sapaan otomatis melewati yang sedang chat dengan GercepBot dan yang pernah minta berhenti", async () => {
  await sql`INSERT INTO percakapan(number_id, kunci, telepon, nama, terakhir_pada) VALUES (${cs.id}, 'k-citra', '6281200000002', 'Citra', ${sekarang() - 3600}), (${cs.id}, 'k-dodi', '6281200000003', 'Dodi', ${sekarang() - 40 * 86400})`;
  await sql`INSERT INTO followup_stop(kunci, dibuat) VALUES ('k-dodi', ${sekarang()})`;
  const n = sw.kiriman.length;
  await assert.rejects(() => sapa(citra), /masih dalam percakapan/);
  await assert.rejects(() => sapa(dodi), /tidak dihubungi/);
  assert.equal(sw.kiriman.length, n);
});

await cek("stop dari pelanggan menandai Inbox", async () => {
  await masuk("6281200000001", "stop");
  await tunggu(async () => (await sql`SELECT stop_pada FROM crm_wa_chat WHERE telepon = '6281200000001'`)[0].stop_pada, "stop");
});

console.log(`\nSEMUA LOLOS: ${lolos} uji CRM di nomor GercepBot`);
srvAi.close();
tutup();
await sql.end({ timeout: 1 }).catch(() => {});
await pg.berhenti().catch(() => {});
rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(0);
