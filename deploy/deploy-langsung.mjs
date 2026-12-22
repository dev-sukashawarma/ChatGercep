// Deploy langsung dari komputer ini ke VPS, tanpa GitHub Actions. Jalan di Windows maupun Linux.
//
//   node deploy/deploy-langsung.mjs <host-ssh>                 uji + build + coba di wadah terpisah + pasang
//   node deploy/deploy-langsung.mjs <host-ssh> --coba          sama, tapi berhenti sebelum memasang
//   node deploy/deploy-langsung.mjs <host-ssh> --tanpa-uji     lewati uji otomatis (sudah dijalankan sendiri)
//   ... --ref=<commit|cabang>                                  bawaan: origin/main
//
// <host-ssh> = nama di ~/.ssh/config yang masuk sebagai root. Yang dipasang selalu commit bersih dari git (worktree
// sementara), bukan isi folder kerja, jadi perubahan yang belum di-commit dan .env lokal tidak pernah ikut.
//
// Yang dikirim hanya aplikasinya (±10 MB). Pustaka Linux, model ML, dan inti Rust memakai lapisan yang sudah ada di
// server; bila salah satunya berubah sejak versi yang sedang jalan, skrip ini MENOLAK (butuh build Linux: CI atau
// deploy/deploy.sh). Pemasangan lewat deploy/terima-deploy.sh yang sama dengan CI: ada cek sehat dan kembali otomatis.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { constants, zstdCompressSync } from "node:zlib";

const AKAR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const arg = process.argv.slice(2);
const HOST = arg.find((a) => !a.startsWith("--"));
const HANYA_COBA = arg.includes("--coba");
const TANPA_UJI = arg.includes("--tanpa-uji");
const REF = arg.find((a) => a.startsWith("--ref="))?.slice(6) ?? "origin/main";
const TUJUAN = "/opt/wa-automation";
const WINDOWS = process.platform === "win32";
if (!HOST || !/^[\w.@-]+$/.test(HOST)) {
  console.error("Pakai: node deploy/deploy-langsung.mjs <host-ssh> [--coba] [--tanpa-uji] [--ref=origin/main]");
  process.exit(2);
}

const t0 = Date.now();
const langkah = (s) => console.log(`\n[${((Date.now() - t0) / 1000).toFixed(0)} dtk] ${s}`);
class Berhenti extends Error {}
const berhenti = (s) => {
  throw new Berhenti(s);
};
const git = (...a) => execFileSync("git", a, { cwd: AKAR, encoding: "utf8" }).trim();
const SSH = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=20", HOST];
/** Perintah di server; `masuk` = stdin. Keluaran dikembalikan; gagal = berhenti. */
function ssh(perintah, { masuk, tampil = false } = {}) {
  const r = spawnSync("ssh", [...SSH, perintah], { input: masuk, maxBuffer: 64 * 1024 * 1024, stdio: ["pipe", tampil ? "inherit" : "pipe", tampil ? "inherit" : "pipe"] });
  if (r.status !== 0) berhenti(`perintah di server gagal (kode ${r.status}): ${String(r.stderr ?? "").trim().slice(-600)}`);
  return String(r.stdout ?? "");
}
function jalankan(perintah, cwd, env = {}) {
  return new Promise((selesai, gagal) => {
    const p = spawn(perintah, { cwd, shell: true, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let keluar = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (b) => (keluar = (keluar + b).slice(-200_000)));
    p.on("close", (kode) => (kode === 0 ? selesai(keluar) : gagal(new Berhenti(`"${perintah}" gagal (kode ${kode}):\n${keluar.slice(-3000)}`))));
  });
}

// ---------- Paket tar (GNU) ----------

const potong = [];
function kepala(nama, { ukuran = 0, jenis = "0", mode = 0o644, tautan = "" }) {
  const b = Buffer.alloc(512);
  const oktal = (n, pos, pjg) => b.write(n.toString(8).padStart(pjg - 1, "0") + "\0", pos, pjg, "latin1");
  b.write(nama, 0, 100, "utf8");
  oktal(mode, 100, 8);
  oktal(0, 108, 8);
  oktal(0, 116, 8);
  oktal(ukuran, 124, 12);
  oktal(0, 136, 12);
  b.write("        ", 148, 8, "latin1");
  b.write(jenis, 156, 1, "latin1");
  b.write(tautan, 157, 100, "utf8");
  b.write("ustar  \0", 257, 8, "latin1");
  oktal(b.reduce((a, x) => a + x, 0), 148, 7);
  return b;
}
const isi = (d) => potong.push(d, Buffer.alloc((512 - (d.length % 512)) % 512));
function entri(nama, data, opsi = {}) {
  if (Buffer.byteLength(nama) > 99) {
    const pjg = Buffer.from(`${nama}\0`);
    potong.push(kepala("././@LongLink", { ukuran: pjg.length, jenis: "L" }));
    isi(pjg);
  }
  potong.push(kepala(Buffer.from(nama).subarray(0, 99).toString("latin1"), { ukuran: data?.length ?? 0, ...opsi }));
  if (data?.length) isi(data);
}

/** Semua berkas di `dir` (tanpa mengikuti tautan) -> [jalur relatif bergaya Linux, jalur asli]. */
function* berkas(dir, awal = "", lewati = () => false) {
  for (const n of readdirSync(dir).sort()) {
    const rel = awal ? `${awal}/${n}` : n;
    const asli = path.join(dir, n);
    if (lewati(rel)) continue;
    const s = lstatSync(asli);
    if (s.isDirectory()) yield* berkas(asli, rel, lewati);
    else if (s.isFile()) yield [rel, asli];
    else if (s.isSymbolicLink() && statSync(asli).isFile()) yield [rel, realpathSync(asli)];
  }
}

/** Tautan pustaka luar di .next/node_modules (junction di Windows) -> tautan relatif Linux. */
function* tautanPustaka(dir, rel = "") {
  for (const n of existsSync(dir) ? readdirSync(dir).sort() : []) {
    const asli = path.join(dir, n);
    const jalur = rel ? `${rel}/${n}` : n;
    if (lstatSync(asli).isSymbolicLink()) {
      const ke = readlinkSync(asli).replace(/\\/g, "/").replace(/\/$/, "");
      const paket = ke.slice(ke.lastIndexOf("node_modules/") + "node_modules/".length);
      yield [jalur, `${"../".repeat(jalur.split("/").length + 1)}node_modules/${paket}`];
    } else yield* tautanPustaka(asli, jalur);
  }
}

function susunPaket(kerja, sha) {
  const alone = path.join(kerja, ".next/standalone");
  const daftar = new Map();
  // Lapisan (sudah di server), data & env lokal, dan tautan pustaka (dibuat ulang di bawah) tidak ikut.
  const lewati = (r) => /^(node_modules|ml|rust_core|data|\.next\/node_modules|\.next\/cache)$/.test(r) || /^\.env/.test(r);
  for (const [r, a] of berkas(alone, "", lewati)) daftar.set(r, a);
  for (const [r, a] of berkas(path.join(kerja, ".next/static"), ".next/static")) daftar.set(r, a);
  if (existsSync(path.join(kerja, "public"))) for (const [r, a] of berkas(path.join(kerja, "public"), "public")) daftar.set(r, a);
  if ([...daftar.keys()].some((r) => r.startsWith("public/public/"))) berhenti("app/public/public terbentuk: aset statis akan 404");

  // Alamat folder build hanya ada di konfigurasi server; di Linux diganti "/src" (tidak dipakai saat berjalan).
  const bentuk = [kerja.replace(/\\/g, "\\\\"), kerja, kerja.replace(/\\/g, "/")];
  const teks = new Map();
  for (const r of ["server.js", ".next/required-server-files.json"]) {
    let s = readFileSync(daftar.get(r), "utf8");
    for (const b of bentuk) s = s.split(b).join("/src");
    if (r.endsWith(".json")) {
      const j = JSON.parse(s);
      j.files = j.files?.map((f) => f.replace(/\\/g, "/"));
      s = JSON.stringify(j);
    }
    teks.set(r, Buffer.from(s));
  }
  const nama = path.basename(kerja);
  const folder = new Set();
  const pastikanFolder = (r) => {
    const d = path.posix.dirname(r);
    if (d === "." || folder.has(d)) return;
    pastikanFolder(d);
    folder.add(d);
    entri(`${d}/`, null, { jenis: "5", mode: 0o755 });
  };
  const tulis = (r, d) => {
    pastikanFolder(r);
    entri(r, d);
  };
  for (const [r, a] of [...daftar].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const d = teks.get(r) ?? readFileSync(a);
    if (d.includes(nama)) berhenti(`alamat folder build masih tertulis di ${r}`);
    tulis(`app/${r}`, d);
  }
  let tautan = 0;
  for (const [r, ke] of tautanPustaka(path.join(alone, ".next/node_modules"))) {
    pastikanFolder(`app/.next/node_modules/${r}`);
    entri(`app/.next/node_modules/${r}`, null, { jenis: "2", mode: 0o777, tautan: ke });
    tautan++;
  }
  tulis("app/VERSI", Buffer.from(`${sha}\n`));
  tulis("docker-compose.yml", readFileSync(path.join(kerja, "deploy/docker-compose.yml")));
  potong.push(Buffer.alloc(1024));
  const tar = Buffer.concat(potong);
  const zst = zstdCompressSync(tar, { params: { [constants.ZSTD_c_compressionLevel]: 19 } });
  console.log(`  ${daftar.size} berkas, ${tautan} tautan pustaka, ${(tar.length / 1e6).toFixed(0)} MB -> ${(zst.length / 1e6).toFixed(1)} MB`);
  return zst;
}

/** Berkas pustaka yang dipakai build ini harus sudah ada di lapisan node_modules server. */
function cekPustaka(kerja, hashModul) {
  const dir = path.join(kerja, ".next/standalone/node_modules");
  // Bukan pustaka yang hilang: @img & biner onnxruntime per platform (server punya versi Linux-nya), dan next/dist/build =
  // alat build yang di Windows ikut tercatat (diukur 2026-12-22: 244 berkas, di luar itu daftarnya sama persis).
  const abaikan = (r) => /^@img(\/|$)/.test(r) || /^onnxruntime-node\/bin(\/|$)/.test(r) || /^next\/dist\/build(\/|$)/.test(r);
  const butuh = [...berkas(dir, "", (r) => abaikan(r))].map(([r]) => r);
  const ada = new Set(ssh(`cd ${TUJUAN}/lapisan/node_modules-${hashModul} && find . -type f -printf '%P\\n'`).split("\n"));
  const hilang = butuh.filter((r) => !ada.has(r));
  if (hilang.length) berhenti(`${hilang.length} berkas pustaka belum ada di server (mis. ${hilang.slice(0, 3).join(", ")}). Butuh build Linux.`);
  console.log(`  ${butuh.length} berkas pustaka cocok dengan lapisan di server`);
}

/** Jalankan paket di server dalam jaringan tertutup + database kosong sementara: tidak menyentuh produksi & WhatsApp. */
const skripCoba = (sha, lapisan) => `set -u
N=coba-${sha.slice(0, 10)}; D=/root/$N; umask 022
bersih() { docker rm -f $N-app $N-db >/dev/null 2>&1; docker network rm $N >/dev/null 2>&1; rm -rf "$D"; }
trap bersih EXIT; bersih; mkdir -p $D && zstd -dc | tar xf - -C $D --no-same-owner || exit 1
chown -R 1001:1001 $D/app
IMG=$(grep -m1 -oE 'node:24[^ ]+' $D/docker-compose.yml)
docker network create --internal $N >/dev/null
docker run -d --name $N-db --network $N --memory 300m --tmpfs /var/lib/postgresql/data -e POSTGRES_USER=coba -e POSTGRES_PASSWORD=coba -e POSTGRES_DB=coba postgres:15-alpine >/dev/null || exit 1
for i in $(seq 1 30); do docker exec $N-db pg_isready -U coba -q 2>/dev/null && break; sleep 1; done
docker run -d --name $N-app --network $N --memory 1300m --cpus 1 -u 1001:1001 -w /app -v $D/app:/app ${lapisan.map(([n, h]) => `-v ${TUJUAN}/lapisan/${n}-${h}:/app/${n}:ro`).join(" ")} --tmpfs /data:uid=1001 \\
  -e NODE_ENV=production -e HOSTNAME=127.0.0.1 -e PORT=3200 -e DATA_DIR=/data -e DATABASE_URL=postgres://coba:coba@$N-db:5432/coba \\
  -e AUTH_SECRET=coba-coba-coba-coba-coba-coba-12 -e ADMIN_EMAIL=coba@contoh.test -e ADMIN_PASSWORD=Coba-coba-12345 -e APP_URL=https://coba.contoh.test $IMG node server.js >/dev/null || exit 1
ok=; for i in $(seq 1 60); do docker exec $N-app node -e "fetch('http://127.0.0.1:3200/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null && { ok=1; break; }; [ "$(docker inspect -f '{{.State.Running}}' $N-app)" = true ] || break; sleep 1; done
[ -n "$ok" ] || { echo "TIDAK SEHAT"; docker logs --tail 40 $N-app 2>&1; exit 1; }
echo "  sehat dalam \${i} dtk"
docker exec -i $N-app node - <<'JS' || { docker logs --tail 40 $N-app 2>&1; exit 1; }
(async () => {
  const b = "http://127.0.0.1:3200"; let gagal = 0;
  for (const [p, harap] of [["/", 200], ["/login", 200], ["/docs/api", 200], ["/api/v1/nomor", 0]]) {
    const r = await fetch(b + p, { headers: { "accept-language": "id" } }); const t = await r.text();
    const aset = [...new Set([...t.matchAll(/\\/_next\\/static\\/[^"'\\\\ ]+\\.(?:js|css)/g)].map((m) => m[0]))];
    let ok = 0; for (const a of aset) if ((await fetch(b + a)).status === 200) ok++;
    const baik = (harap ? r.status === harap : r.status < 500) && ok === aset.length; if (!baik) gagal++;
    console.log("  " + (baik ? "ok   " : "GAGAL") + " " + p + " " + r.status + (aset.length ? " aset " + ok + "/" + aset.length : ""));
  }
  process.exit(gagal ? 1 : 0);
})();
JS
if docker logs $N-app 2>&1 | grep -E "Cannot find module|MODULE_NOT_FOUND|ERR_DLOPEN"; then echo "ADA PUSTAKA HILANG"; exit 1; fi
echo "  $(docker exec $N-db psql -U coba -d coba -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='public'") tabel terbentuk"
`;

// ---------- Jalan ----------

let kerja = "";
try {
  langkah("Memeriksa versi di server");
  git("fetch", "-q", "origin");
  const sha = git("rev-parse", `${REF}^{commit}`);
  const aktif = ssh(`cat ${TUJUAN}/aktif/VERSI`).trim();
  const lapisan = ssh(`cat ${TUJUAN}/aktif/.lapisan`).trim().split("\n").map((b) => [b.slice(0, b.lastIndexOf("-")), b.slice(b.lastIndexOf("-") + 1)]);
  if (!lapisan.length || lapisan.some(([n, h]) => !/^[a-z_]+$/.test(n) || !/^[0-9a-f]{64}$/.test(h))) berhenti("daftar lapisan di server tidak terbaca");
  console.log(`  berjalan: ${aktif.slice(0, 7)}   akan dipasang: ${sha.slice(0, 7)} (${git("log", "-1", "--format=%s", sha)})`);
  if (aktif === sha && !HANYA_COBA) berhenti("versi ini sudah berjalan di server");
  if (spawnSync("git", ["cat-file", "-e", `${aktif}^{commit}`], { cwd: AKAR }).status !== 0) berhenti(`versi yang berjalan (${aktif}) tidak ada di git: perubahan pustaka tidak bisa dipastikan`);
  const berat = git("diff", "--name-only", aktif, sha, "--", "package-lock.json", "ml", "rust-core");
  if (berat) berhenti(`pustaka/ML/inti Rust berubah sejak versi yang berjalan, butuh build Linux (CI atau deploy/deploy.sh):\n${berat}`);
  if (spawnSync("git", ["merge-base", "--is-ancestor", aktif, sha], { cwd: AKAR }).status !== 0) console.log("  PERHATIAN: versi ini bukan lanjutan dari yang berjalan (mundur atau cabang lain)");

  langkah("Menyiapkan salinan bersih");
  kerja = path.join(os.tmpdir(), `wa-deploy-${sha.slice(0, 10)}`);
  if (existsSync(kerja)) git("worktree", "remove", "--force", kerja);
  git("-c", "core.autocrlf=false", "-c", "core.eol=lf", "worktree", "add", "-q", "--detach", kerja, sha);
  kerja = realpathSync.native(kerja);
  // node_modules disalin (bukan ditautkan): Turbopack menolak tautan keluar dari folder proyek.
  if (WINDOWS) {
    const r = spawnSync("robocopy", [path.join(AKAR, "node_modules"), path.join(kerja, "node_modules"), "/E", "/MT:32", "/XD", ".cache", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/R:1", "/W:1"]);
    if (r.status >= 8) berhenti("menyalin node_modules gagal");
  } else execFileSync("cp", ["-al", path.join(AKAR, "node_modules"), path.join(kerja, "node_modules")]);
  if (readFileSync(path.join(AKAR, "package-lock.json"), "utf8").replace(/\r/g, "") !== readFileSync(path.join(kerja, "package-lock.json"), "utf8").replace(/\r/g, "")) berhenti("package-lock.json di folder kerja berbeda dengan commit: jalankan npm ci dulu");

  langkah(TANPA_UJI ? "Build + cek tipe" : "Build + cek tipe, bersamaan dengan uji otomatis");
  await Promise.all([jalankan("npm run build", kerja), TANPA_UJI ? null : jalankan("npm run uji -- --jalur=alur,fitur", kerja)]);
  if (!TANPA_UJI) await jalankan("npm run uji -- --jalur=tolok", kerja);
  langkah("Uji server hasil build");
  await jalankan("node --no-warnings --import ./uji/loader.mjs uji/uji-next.mjs", kerja, { TANPA_WHATSAPP: "1" });

  langkah("Menyusun paket");
  cekPustaka(kerja, lapisan.find(([n]) => n === "node_modules")?.[1]);
  const paket = susunPaket(kerja, sha);

  langkah("Mencoba paket di server (jaringan tertutup, database kosong)");
  // Skrip lewat argumen (dikutip tunggal), paketnya lewat stdin.
  ssh(`bash -c '${skripCoba(sha, lapisan).replace(/'/g, "'\\''")}'`, { masuk: paket, tampil: true });

  if (HANYA_COBA) langkah("Percobaan lolos. Tidak ada yang dipasang (--coba).");
  else {
    langkah("Memasang (kembali otomatis bila tidak sehat)");
    const spek = lapisan.map(([n, h]) => `${n}:${h}`).join(" ");
    ssh(`SSH_ORIGINAL_COMMAND='pasang ${sha} ${spek}' ${TUJUAN}/bin/terima-deploy.sh`, { masuk: paket, tampil: true });
    const kini = ssh(`cat ${TUJUAN}/aktif/VERSI`).trim();
    if (kini !== sha) berhenti(`server masih di ${kini}`);
    langkah(`Selesai: ${sha.slice(0, 7)} berjalan di server.`);
  }
} catch (e) {
  console.error(`\nBERHENTI: ${e instanceof Berhenti ? e.message : (e?.stack ?? e)}`);
  process.exitCode = 1;
} finally {
  if (kerja && existsSync(kerja)) {
    // Tautan pustaka dilepas dulu supaya penghapusan tidak pernah menyentuh isi yang ditunjuknya.
    for (const d of [".next/standalone/.next/node_modules", ".next/node_modules"]) {
      const p = path.join(kerja, d);
      for (const n of existsSync(p) ? readdirSync(p) : []) if (lstatSync(path.join(p, n)).isSymbolicLink()) rmSync(path.join(p, n));
    }
    try {
      git("worktree", "remove", "--force", kerja);
    } catch {
      console.error(`Folder sementara belum terhapus: ${kerja}`);
    }
  }
}
