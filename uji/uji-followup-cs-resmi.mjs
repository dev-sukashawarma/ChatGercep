// Uji follow-up yang dikirim nomor CS sendiri di WhatsApp resmi (SendWia), bukan nomor resmi CRM yang terpisah:
// dalam 24 jam = teks AI tanpa template; di luar itu = template dinamis; chat lama masa scan QR (@lid) dikirim ke nomor
// teleponnya dan berhenti saat dibalas di chat barunya; rem masa QR dilepas sekali. SendWia & Hermes tiruan.
// Pakai: node --import ./uji/loader.mjs uji/uji-followup-cs-resmi.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { mulaiPg } from "./pg-lokal.mjs";
import { eventSendwia, mulaiSendwia } from "./sendwia-tiruan.mjs";

const akar = process.cwd();
const tmp = path.join(os.tmpdir(), `wa-uji-fu-cs-resmi-${process.pid}`);
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
const { st: sw, url, tutup } = await mulaiSendwia();
const ai = [];
const srvAi = http.createServer(async (req, res) => {
  let b = "";
  for await (const c of req) b += c;
  if (req.url.endsWith("/models")) return res.end("{}");
  const sistem = JSON.parse(b).messages[0].content;
  ai.push(sistem);
  const isi = sistem.includes("satu frasa Bahasa Indonesia") ? "AI untuk membalas chat toko skincare" : "Chat pelanggan yang telat dibalas bisa pindah ke toko lain. Balas *YA*, aku bantu sekarang.";
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ choices: [{ message: { content: isi } }] }));
});
await new Promise((r) => srvAi.listen(0, "127.0.0.1", r));
Object.assign(process.env, {
  DATABASE_URL: pg.url, DATA_DIR: path.join(tmp, "kosong"), AUTH_SECRET: "s".repeat(48), SENDWIA_API_URL: url, APP_URL: "https://uji.test", WA_SKALA_WAKTU: "0.02",
  HERMES_API_URL: `http://127.0.0.1:${srvAi.address().port}`, HERMES_API_KEY: "uji", SENDWIA_LEADS_API_KEY: "swk_live_benar1", ML_PELUANG_AUDIT: "0",
});
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const { db, sekarang, setSetting, getSetting } = await lib("src/lib/db.ts");
const F = await lib("src/lib/followup.ts");
const FP = await lib("src/lib/followup-prospek.ts");
const T = await lib("src/lib/followup-templat.ts");
const L = await lib("src/lib/leads/leads.ts");
const R = await lib("src/lib/wa-resmi.ts");
const P = await lib("src/lib/pengguna.ts");
await lib("src/lib/bridge.ts");
const { periksaIsiTemplat } = await lib("src/lib/wa-resmi-def.ts");
const { tambahNomor, segarkanNomor, nomorById } = await lib("src/lib/numbers.ts");
const sql = await db();
const JAM = 3600;
const HARI = 86400;
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
async function tunggu(fn, apa) {
  for (let i = 0; i < 300; i++, await tidur(20)) {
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

const WA_CS = "6281100001234";
const cs = await tambahNomor("GercepBot", null);
await sql`UPDATE numbers SET wa_id = ${WA_CS} WHERE id = ${cs.id}`;
segarkanNomor();
sw.akun[0].phone_number = "+62 811-0000-1234";
for (const [k, v] of [["kuota_percobaan", "2"], ["kuota_percobaan_ulang", "sekali"], ["kuota_percobaan_hari", "0"]]) await setSetting(k, v);
await setSetting("followup", JSON.stringify({ aktif: true, nomorId: cs.id, batasHarian: 60, jamMulai: 0, jamSelesai: 24, tundaJam: 1, pengingatHari: 1 }));
await setSetting("followup_rem", JSON.stringify({ pada: sekarang() - 40 * HARI, alasan: "Perangkat dikeluarkan dari WhatsApp (401)" }));
F.mulaiFollowup();
for (const t of ["timer", "timerPindai", "timerUsaha"]) clearInterval(globalThis.__waFollowup[t]);
await FP.simpanPengaturanProspek({ aktif: true, jedaPanasJam: 1, jedaHangatJam: 3, tahap2Jam: 24, tahap3Jam: 48, maksTahap: 3 });

let urut = 0;
/** Sama dengan kunciChat di bridge.ts. */
const kunciChat = (sesi, chat) => createHash("sha256").update(`${sesi}|${chat}`).digest("hex").slice(0, 32);
async function chat(nama, telepon, diam, { lid = false } = {}) {
  const t = sekarang() - diam;
  const alamat = lid ? `9${telepon}@lid` : `${telepon}@s.whatsapp.net`;
  const kunci = lid ? `lama-${++urut}` : kunciChat((await nomorById(cs.id)).sesi, alamat);
  const [p] = await sql`
    INSERT INTO percakapan(number_id, kunci, telepon, nama, alamat, terakhir_pada, masuk_n, pengirim_akhir, prospek, minat, minat_pada, masuk_pada)
    VALUES (${cs.id}, ${kunci}, ${telepon}, ${nama}, ${alamat}, ${t}, 1, 1, 1, 1, ${t}, ${t - 60}) RETURNING id`;
  await sql`INSERT INTO pesan_chat(percakapan_id, peran, teks, waktu) VALUES (${p.id}, 0, 'kak untuk toko skincare bisa? harganya berapa', ${t - 60}), (${p.id}, 1, 'Bisa kak, ada paket Starter.', ${t})`;
  return kunci;
}
const baris = async (k) => (await sql`SELECT * FROM followup_prospek WHERE kunci = ${k}`)[0];
const tempo = (k) => sql`UPDATE followup_prospek SET jadwal = ${sekarang() - 10} WHERE kunci = ${k}`;
async function putaran() {
  globalThis.__waFollowup.bolehPada = 0;
  globalThis.__waFollowupProspek.pindaiPada = 0;
  await F.putaranFollowup();
}
/** Putar sampai pesan 1 chat ini terkirim (bisa langsung jatuh tempo di putaran pertama). */
async function pesanPertama(k) {
  await putaran();
  if ((await baris(k)).tahap > 0) return;
  await tempo(k);
  await putaran();
}
const masuk = async (dari, teks) => {
  const w = sw.webhook.filter((x) => !x.dihapus).at(-1);
  const e = eventSendwia(w.rahasia, "message.received", { account_id: "acc_resmi", from: dari, contact_name: "x", message_id: `m-${++urut}`, type: "text", text: teks, received_at: new Date().toISOString() });
  assert.equal(await R.terimaWebhookSendwia(w.url.split("/").at(-1), e.body, e.tanda), 200);
};
const isiBody = (k) => k.components.find((c) => c.type === "body").parameters.map((p) => p.text);
const templat = (kode) => sw.templat.find((t) => t.meta_name === T.TEMPLAT_CS[kode].nama);

await cek("template: aturan Meta, variabel tidak dobel, ajakan jelas, tanpa kelangkaan palsu", () => {
  for (const k of T.KODE_CS) {
    const t = T.TEMPLAT_CS[k];
    assert.equal(periksaIsiTemplat(t.isi, true), null, k);
    const v = [...t.isi.matchAll(/\{\{(\w+)\}\}/g)].map((x) => x[1]);
    assert.equal(new Set(v).size, v.length, k);
    assert.ok(Object.values(T.contohCs(t)).every(Boolean), k);
    assert.ok(!/terbatas|hari ini saja|sisa \d|diskon/i.test(t.isi) && /balas/i.test(t.isi), k);
  }
});
await cek("selama nomor CS masih scan QR, pengirimnya tetap nomor resmi CRM", async () => assert.equal((await F.pengaturanFollowup()).lewat, "resmi"));
await cek("server mulai: nomor CS jadi resmi, follow-up pindah ke sana, 5 template diajukan, rem masa QR dilepas", async () => {
  assert.ok(await getSetting("followup_rem"));
  sw.templatPutus = 1; // jawaban pengajuan pertama hilang, padahal templatenya tersimpan
  await L.sambungDariServer();
  assert.equal(new Set(sw.templat.map((t) => t.meta_name)).size, sw.templat.length, "tidak ada template dobel");
  assert.equal((await sql`SELECT COUNT(*)::int AS n FROM templat_wa WHERE number_id = ${cs.id} AND meta_id IS NOT NULL AND status = 'PENDING'`)[0].n, 9);
  const s = await F.statusMesinFollowup();
  assert.deepEqual([s.setelan.lewat, s.csResmi, s.rem, s.nomor.terhubung], ["cs", true, null, true]);
  for (const k of T.KODE_CS) assert.ok(templat(k), k);
  assert.match(templat("akun_1").aju.buttons[0].url, /\/b\/\{\{1\}\}$/);
});
await cek("mulai ulang: template tidak diajukan dobel; rem yang menyala sesudah pindah tidak dilepas", async () => {
  const n = sw.templat.length;
  await setSetting("followup_rem", JSON.stringify({ pada: sekarang(), alasan: "baru" }));
  globalThis.__leads.sambungPada = 0;
  await L.sambungDariServer();
  assert.equal(sw.templat.length, n);
  assert.equal((await F.statusMesinFollowup()).rem.alasan, "baru");
  await F.lepasRemFollowup();
});
const k1 = await chat("Rina", "628111000001", 4 * JAM);
await cek("dalam 24 jam: teks AI biasa, tanpa template, di chat yang sama", async () => {
  await pesanPertama(k1);
  const k = sw.kiriman.at(-1);
  assert.deepEqual([k.type, k.to], ["text", "628111000001"]);
  assert.match(k.text.body, /telat dibalas/);
  assert.equal((await baris(k1)).tahap, 1);
});
await cek("lewat 24 jam & template belum disetujui: ditunda, tidak pernah teks bebas", async () => {
  await sql`UPDATE followup_prospek SET jadwal = ${sekarang() - 10}, terkirim1 = terkirim1 - ${HARI}, ack1 = 4 WHERE kunci = ${k1}`;
  await sql`UPDATE percakapan SET masuk_pada = masuk_pada - ${2 * HARI} WHERE kunci = ${k1}`;
  await sql`UPDATE pesan_chat SET waktu = waktu - ${2 * HARI} WHERE peran = 0`;
  const n = sw.kiriman.length;
  await putaran();
  assert.equal(sw.kiriman.length, n);
  assert.match((await baris(k1)).alasan, /belum disetujui Meta/);
});
await cek("disetujui: pesan 2 memakai template berisi nama, topik chat-nya, dan paket dari database", async () => {
  for (const t of sw.templat) t.statusMeta = "APPROVED";
  await R.sinkronTemplat(cs.id);
  await tempo(k1);
  await putaran();
  const k = sw.kiriman.at(-1);
  assert.deepEqual([k.type, k.template_id], ["template", templat("prospek_2").id]);
  const [nama, topik, paket] = isiBody(k);
  assert.deepEqual([nama, topik], ["Rina", "AI untuk membalas chat toko skincare"]);
  assert.match(paket, /^paket .+ Rp[\d.]+ untuk \d+ hari$/);
  const b = await baris(k1);
  assert.equal(b.tahap, 2);
  assert.match(b.pesan2, /^Halo Rina, lanjut soal AI untuk membalas chat toko skincare ya\./);
  assert.match(b.pesan2, /\n\n\[Coba untuk usaha saya\]\n\nBalas STOP untuk berhenti$/);
  assert.equal(k.components.length, 1, "tautan tombolnya tetap, jadi tidak dikirim sebagai isian");
});
const k2 = await chat("Dewi", "628111000002", 4 * JAM, { lid: true });
await cek("chat lama masa QR (@lid): dikirim ke nomor teleponnya dengan template walau baru 4 jam, tercatat di chat barunya", async () => {
  await pesanPertama(k2);
  const k = sw.kiriman.at(-1);
  assert.deepEqual([k.type, k.to, k.template_id], ["template", "628111000002", templat("prospek_1").id]);
  const baru = kunciChat((await nomorById(cs.id)).sesi, "628111000002@s.whatsapp.net");
  await tunggu(async () => (await sql`SELECT 1 FROM pesan_chat m JOIN percakapan p ON p.id = m.percakapan_id WHERE p.kunci = ${baru} AND m.peran = 1`)[0], "tercatat di chat baru");
});
await cek("ia membalas di chat baru: follow-up di chat lama berhenti", async () => {
  await masuk("628111000002", "mau kak");
  await tunggu(async () => (await baris(k2)).status === "dibalas", "status dibalas");
});
const k3 = await chat("Sari", "628111000003", 4 * JAM, { lid: true });
await setSetting("followup_prospek", JSON.stringify({ aktif: true, jedaPanasJam: 1, jedaHangatJam: 3, tahap2Jam: 24, tahap3Jam: 48, maksTahap: 3 }));
await cek("chat lagi sebelum pesan 1 terkirim: follow-up batal; STOP dicatat permanen untuk chat lamanya juga", async () => {
  await sql`INSERT INTO followup_prospek (kunci, number_id, status, tahap, minat, jadwal, siklus, dibuat, diperbarui) VALUES (${k3}, ${cs.id}, 'jalan', 0, 1, ${sekarang() + HARI}, ${sekarang()}, ${sekarang()}, ${sekarang()})`;
  await masuk("628111000003", "stop");
  await tunggu(async () => (await baris(k3)).status === "batal", "batal");
  await tunggu(async () => (await sql`SELECT 1 FROM followup_stop WHERE kunci = ${k3}`)[0], "stop tercatat");
});
await cek("akun gratis yang kuotanya habis: template dengan keadaan akun, paket, dan tombol bayar akunnya", async () => {
  const u = await P.buatAkun({ email: "budi@uji.test", nama: "Budi Santoso", password: "Rahasia-uji-2026" });
  await sql`UPDATE users SET created_at = ${sekarang() - 20 * HARI} WHERE id = ${u.id}`;
  const n = await tambahNomor("Toko Budi", u.id);
  for (let i = 0; i < 2; i++) await sql`INSERT INTO ai_pakai(number_id, waktu, penyedia, ms) VALUES (${n.id}, ${sekarang() - HARI + i}, 'hermes', 10)`;
  const k = await chat("Budi", "628111000004", 5 * HARI);
  await sql`UPDATE users SET cs_kunci = ${k} WHERE id = ${u.id}`;
  await sql`INSERT INTO followup (user_id, status, jadwal, dibuat, diperbarui) VALUES (${u.id}, 'antre', ${sekarang() - 10}, ${sekarang() - HARI}, ${sekarang()}) ON CONFLICT (user_id) DO UPDATE SET status = 'antre', jadwal = EXCLUDED.jadwal, dibuat = EXCLUDED.dibuat`;
  await putaran();
  const f = (await sql`SELECT * FROM followup WHERE user_id = ${u.id}`)[0];
  assert.equal(f.tahap, 1, `${f.status}: ${f.alasan}`);
  const kirim = sw.kiriman.at(-1);
  assert.equal(kirim.template_id, templat("akun_1").id);
  const [nama, masalah, paket] = isiBody(kirim);
  assert.equal(nama, "Budi");
  assert.match(masalah, /kuota|trial/);
  assert.match(paket, /^paket /);
  assert.match(kirim.components.find((c) => c.type === "button").parameters[0].text, /^[0-9a-z]+-[0-9a-z]+-/);
});

await cek("tombol prospek: tautan sah ke bagian landing page yang ada, teks maks 25 huruf, sampai ke pengajuan Meta", async () => {
  const { rapikanEkstra } = await lib("src/lib/wa-resmi-sendwia-def.ts");
  const { readFileSync } = await import("node:fs");
  const lp = readFileSync("src/app/[lang]/page.tsx", "utf8");
  for (const k of ["prospek_1", "prospek_2", "prospek_3"]) {
    const { tombol, footer } = T.TEMPLAT_CS[k].ekstra;
    assert.deepEqual(rapikanEkstra({ tombol, footer }), { data: { tombol, footer } });
    const u = new URL(tombol.url);
    assert.deepEqual([u.origin, u.searchParams.get("utm_campaign")], ["https://chatgercep.com", k]);
    if (u.hash) assert.ok(lp.includes(`id="${u.hash.slice(1)}"`), u.hash);
    assert.deepEqual(templat(k).aju.buttons, [{ type: "URL", text: tombol.teks, url: tombol.url }]);
  }
});
await cek("versi baru diajukan: yang lama tetap mengirim sampai yang baru disetujui, ditolak = tetap yang lama", async () => {
  const kini = () => R.templatTahap(cs.id, "prospek_1").nama;
  const lama = T.TEMPLAT_CS.prospek_1.nama;
  const aju = (nama) => R.simpanTemplat(cs.id, { nama, isi: T.TEMPLAT_CS.prospek_1.isi, kode_tahap: "prospek_1", contoh: T.contohCs(T.TEMPLAT_CS.prospek_1), ekstra: { footer: "Balas STOP untuk berhenti" } });
  const meta = async (nama, status) => ((sw.templat.find((t) => t.meta_name === nama).statusMeta = status), await R.sinkronTemplat(cs.id));
  await aju("cg_uji_a");
  assert.equal(kini(), lama);
  await meta("cg_uji_a", "REJECTED");
  assert.equal(kini(), lama);
  await aju("cg_uji_b");
  await meta("cg_uji_b", "APPROVED");
  assert.equal(kini(), "cg_uji_b");
  await R.sinkronTemplat(cs.id);
  assert.equal(kini(), "cg_uji_b");
  assert.deepEqual((await sql`SELECT nama FROM templat_wa WHERE number_id = ${cs.id} AND kode_tahap = 'prospek_1'`).map((x) => x.nama), ["cg_uji_b"]);
});

console.log(`\nSEMUA LOLOS: ${lolos} uji follow-up dari nomor CS resmi`);
await sql.end({ timeout: 2 }).catch(() => {});
srvAi.close();
tutup();
await pg.berhenti().catch(() => {});
process.exit(0);
