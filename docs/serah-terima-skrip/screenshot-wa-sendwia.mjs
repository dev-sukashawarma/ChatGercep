// Screenshot perubahan tampilan fitur Developer API "WhatsApp resmi lewat SendWia" (wa.sendwia): katalog fitur di landing
// /developer-api, tab Fitur & detail aplikasi di admin Developer API, dan dokumentasi /docs/api (jalur SendWia, kirim
// template). Build standalone lokal + PostgreSQL sementara + data contoh (bukan produksi, tanpa kredensial asli).
// Pakai dari akar proyek (setelah `next build`): node --import ./uji/loader.mjs <skrip ini> <folder keluaran>
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const akar = process.cwd();
const keluar = path.resolve(process.argv[2] ?? "screenshot-wa-sendwia");
mkdirSync(keluar, { recursive: true });
const tmp = path.join(os.tmpdir(), "wa-ss-sendwia");
const app = path.join(tmp, "app");
rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
mkdirSync(tmp, { recursive: true });
cpSync(path.join(akar, ".next/standalone"), app, { recursive: true });
cpSync(path.join(akar, ".next/static"), path.join(app, ".next/static"), { recursive: true });
if (existsSync(path.join(akar, "public"))) cpSync(path.join(akar, "public"), path.join(app, "public"), { recursive: true });
for (const f of [".env", ".env.local", ".env.production"]) rmSync(path.join(app, f), { force: true });

const { mulaiPg, portBebas } = await import(pathToFileURL(path.join(akar, "uji/pg-lokal.mjs")).href);
const pg = await mulaiPg({ dir: path.join(tmp, "pg"), sementara: true });
process.env.DATABASE_URL = pg.url;
process.env.DATA_DIR = path.join(tmp, "data");
process.env.AUTH_SECRET = "s".repeat(48);
const lib = (f) => import(pathToFileURL(path.join(akar, f)).href);
const { db } = await lib("src/lib/db.ts");
const P = await lib("src/lib/pengguna.ts");
const D = await lib("src/lib/developer-api.ts");
const sql = await db();

// ---------- Data contoh ----------
const PASS = "Rahasia-uji-2026";
const dev = await P.buatAkun({ email: "dev@contoh.test", nama: "Dev Internal", password: PASS, peran: "developer" });
const toko = await P.buatAkun({ email: "toko@contoh.test", nama: "Toko Skincare", password: PASS });
for (const u of [dev, toko]) for (const x of ["dashboard", "nomor", "admin", "developer"]) await P.tandaiTurSelesai(u.id, x).catch(() => {});
await sql`UPDATE users SET akses_api = true WHERE id = ${toko.id}`;
process.env.LISENSI_IZINKAN_HTTP = "1";
const appId = await D.ajukan({ id: toko.id, email: "toko@contoh.test", nama: "Toko Skincare", peran: "user" }, {
  nama: "TokoSkin ERP", kegunaan: "Ucapan terima kasih & resi tiap pembelian lewat nomor resmi, balasan pembeli dijawab AI.",
  situs: "tokoskin.test", pemilik: "PT Toko Skin", kontak_wa: "081298765432", perkiraan_nomor: "2", alamat_mesin: "tokoskin.test",
  fitur: ["nomor", "pesan.kirim", "pesan.terima", "wa.resmi", "wa.sendwia", "ai"], setuju: true,
});
await sql.end({ timeout: 2 });

// ---------- Server lokal ----------
const port = await portBebas();
const dasar = `http://127.0.0.1:${port}`;
const env = { ...process.env, NODE_ENV: "production", PORT: String(port), HOSTNAME: "127.0.0.1", APP_URL: dasar, HERMES_API_URL: "http://127.0.0.1:9", HERMES_API_KEY: "x" };
const server = spawn(process.execPath, ["server.js"], { cwd: app, env, stdio: ["ignore", "pipe", "pipe"] });
server.stderr.on("data", (b) => process.stderr.write(`[server] ${b}`));
let siap = false;
for (let i = 0; i < 200 && !siap; i++) {
  try {
    siap = (await fetch(`${dasar}/api/health`)).ok;
  } catch {}
  if (!siap) await new Promise((r) => setTimeout(r, 150));
}
if (!siap) throw new Error("server tidak siap");

// ---------- Chrome headless lewat CDP ----------
const portCdp = await portBebas();
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
  "--headless=new", `--remote-debugging-port=${portCdp}`, `--user-data-dir=${path.join(tmp, "chrome")}`, "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "about:blank",
]);
let ws;
for (let i = 0; i < 100 && !ws; i++) {
  try {
    const hal = (await (await fetch(`http://127.0.0.1:${portCdp}/json/list`)).json()).find((d) => d.type === "page");
    if (hal) ws = new WebSocket(hal.webSocketDebuggerUrl);
  } catch {}
  if (!ws) await new Promise((r) => setTimeout(r, 150));
}
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let idBerikut = 1;
const tunggu = new Map();
const pendengar = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && tunggu.has(m.id)) {
    const { ok, gagal } = tunggu.get(m.id);
    tunggu.delete(m.id);
    m.error ? gagal(new Error(m.error.message)) : ok(m.result);
  } else if (m.method) for (const f of pendengar) f(m);
});
const cdp = (method, params = {}) => new Promise((ok, gagal) => { const id = idBerikut++; tunggu.set(id, { ok, gagal }); ws.send(JSON.stringify({ id, method, params })); });
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
await cdp("Page.enable");
await cdp("Runtime.enable");
await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] });
const evaluasi = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
let kunjungan = 0;
async function buka(jalur) {
  const muat = new Promise((r) => { const f = (m) => { if (m.method === "Page.loadEventFired") { pendengar.splice(pendengar.indexOf(f), 1); r(); } }; pendengar.push(f); });
  const [j, h] = jalur.split("#");
  await cdp("Page.navigate", { url: `${dasar}${j}${j.includes("?") ? "&" : "?"}v=${++kunjungan}${h ? `#${h}` : ""}` });
  await muat;
  await tidur(1600);
}
async function ukuran(lebar, hp) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: lebar, height: hp ? 844 : 900, deviceScaleFactor: hp ? 2 : 1, mobile: hp });
}
async function foto(nama, { pilih } = {}) {
  await tidur(500);
  let clip;
  await evaluasi(`(() => { let st = document.getElementById("ss-sembunyi"); if (${!!pilih}) { if (!st) { st = document.createElement("style"); st.id = "ss-sembunyi"; document.head.append(st); } st.textContent = "header, .sticky, [class*='sticky'], .fixed:not([role=dialog]) { visibility: hidden !important; } .ld-muncul { opacity: 1 !important; transform: none !important; }"; } else if (st) st.remove(); })()`);
  if (pilih) {
    const r = await evaluasi(`(() => { const el = ${pilih}; if (!el) return null; el.scrollIntoView({ block: "start" }); const b = el.getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    if (!r) throw new Error(`elemen tidak ada: ${nama}`);
    await tidur(400);
    clip = { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: r.w + 24, height: r.h + 24, scale: 1 };
  }
  const { data } = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: !!clip, ...(clip ? { clip } : {}) });
  writeFileSync(path.join(keluar, `${nama}.png`), Buffer.from(data, "base64"));
  console.log(`  foto ${nama}.png`);
}
async function masuk(email) {
  await cdp("Network.enable");
  await cdp("Network.clearBrowserCookies");
  await buka("/login");
  await evaluasi(`(() => {
    const isi = (id, v) => { const el = document.getElementById(id); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); };
    isi("email", ${JSON.stringify(email)}); isi("password", ${JSON.stringify(PASS)});
    document.querySelector("form").requestSubmit();
  })()`);
  for (let i = 0; i < 60; i++) {
    await tidur(200);
    if ((await evaluasi("location.pathname")) !== "/login") break;
  }
  await tidur(800);
}
const tungguTeks = async (teks) => {
  for (let i = 0; i < 80; i++) {
    if (await evaluasi(`document.body.innerText.includes(${JSON.stringify(teks)})`)) return;
    await tidur(150);
  }
  throw new Error(`teks tidak muncul: ${teks}`);
};
const SENDWIA = "WhatsApp resmi lewat SendWia";
// Elemen terkecil di atas teks label yang memuat grup/judulnya.
const wadah = (teks, sel) => `[...document.querySelectorAll(${JSON.stringify(sel)})].filter((x) => x.offsetParent !== null && x.textContent.includes(${JSON.stringify(teks)})).sort((a, b) => a.textContent.length - b.textContent.length)[0]`;

try {
  for (const [lebar, hp, akhiran] of [[1440, false, "desktop"], [390, true, "hp"]]) {
    await ukuran(lebar, hp);
    // 1. Landing Developer API: kartu WhatsApp di bento fitur (jumlah fitur naik jadi 23).
    await buka("/developer-api#fitur");
    await tungguTeks(SENDWIA);
    await foto(`01-landing-judul-jumlah-fitur-${akhiran}`, { pilih: `document.querySelector("#fitur h2")` });
    await foto(`02-landing-kartu-whatsapp-${akhiran}`, { pilih: wadah(SENDWIA, "#fitur article") });
    // 2. Admin Developer API (developer internal): tab Fitur yang dibagikan, grup WhatsApp.
    await masuk("dev@contoh.test");
    await buka("/admin/developer-api?tab=fitur");
    await tungguTeks(SENDWIA);
    await foto(`03-admin-fitur-dibagikan-grup-wa-${akhiran}`, { pilih: `document.querySelector('section[aria-labelledby="grup-wa"]')` });
    // 3. Detail aplikasi: fitur yang dibuka (centang wa.sendwia).
    await buka(`/admin/developer-api/${appId}`);
    await tungguTeks(SENDWIA);
    await foto(`04-admin-aplikasi-fitur-dibuka-${akhiran}`, { pilih: `[...document.querySelectorAll("fieldset")].find((f) => f.querySelector("legend")?.textContent.trim() === "Fitur yang dibuka")` });
    // 4. Dokumentasi API.
    for (const [no, id, teks] of [
      ["05", "put-nomor-id-jalur", "penyedia"],
      ["06", "get-nomor-id-jalur-sendwia", "jatah_gratis"],
      ["07", "patch-nomor-id-jalur-sendwia", "batas_gratis"],
      ["08", "post-pesan", "templat"],
      ["09", "post-nomor-id-templat-wa", "SendWia"],
    ]) {
      await buka(`/docs/api/referensi#${id}`);
      await tungguTeks(teks);
      await foto(`${no}-docs-${id}-${akhiran}`, { pilih: `document.getElementById(${JSON.stringify(id)})` });
    }
  }
} finally {
  chrome.kill();
  server.kill();
  await pg.berhenti().catch(() => {});
}
process.exit(0);
