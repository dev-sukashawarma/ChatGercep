import { type ReactNode, Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowDown, CheckCircle2, ChevronRight, Code2, Download, Server, ShieldCheck, Wallet } from "@/components/ikon";
import Link from "@/components/link";
import { JudulBagian, KepalaHalaman } from "@/components/pola";
import { labelFitur, samarkanNomor } from "@/lib/api-def";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { aplikasiMilik, daftarInstalasi, daftarKunci, fiturUntuk, pengaturanSandbox, sandboxMilik } from "@/lib/developer-api";
import { sekarang } from "@/lib/db";
import { jamWib, tanggal } from "@/lib/format";
import { sembunyikanKunci } from "@/lib/lisensi-def";
import { MEREK } from "@/lib/merek";
import { modeMesin } from "@/lib/mode";
import { requireAksesApi } from "@/lib/session";
import { FormAjukan } from "./form-developer";
import { TombolKeySandbox, TombolNomorUji, TombolPerpanjangSandbox } from "./kartu-sandbox";
import { Label, PillStatus } from "./umum";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Developer API", "Developer API")} · ${MEREK}` };
}

/** Portal developer luar: ajukan aplikasi, lihat status, lalu kelola key & mesin di halaman detailnya. */
export default async function HalamanDeveloper() {
  if (modeMesin()) notFound();
  const { t } = await teksHalaman();
  const poin = [
    { ikon: Code2, judul: t("Satu API key", "One API key"), isi: t("Semua fitur yang dibuka untuk aplikasi Anda dipanggil dengan satu key.", "Every feature opened for your app is called with a single key.") },
    {
      ikon: Server,
      judul: t("Jalan di server Anda", "Runs on your server"),
      isi: t("Mesin ChatGerCep dipasang di server Anda (Docker). Server, nomor WA, database, dan kunci AI milik Anda.", "The ChatGerCep engine runs on your server (Docker). Server, WhatsApp numbers, database, and AI keys are yours."),
    },
    { ikon: ShieldCheck, judul: t("Data tetap di Anda", "Your data stays with you"), isi: t("Isi chat & Informasi Usaha tidak pernah dikirim ke server kami.", "Chats & Business Info are never sent to our servers.") },
    { ikon: Wallet, judul: t("Gratis secara bawaan", "Free by default"), isi: t("Biaya (bila ada) ditentukan saat pengajuan disetujui.", "Pricing (if any) is set when your application is approved.") },
  ];
  return (
    <div>
      <KepalaHalaman
        judul="Developer API"
        teks={t(
          "Pakai fitur ChatGerCep (WhatsApp, bot AI, Informasi Usaha) di aplikasi Anda sendiri tanpa membangun dari nol.",
          "Use ChatGerCep features (WhatsApp, AI bot, Business Info) in your own app without building them from scratch.",
        )}
        aksi={
          <Link href="/docs/api" className="btn btn-ghost">
            {t("Baca dokumentasi", "Read the docs")}
          </Link>
        }
      />
      <div className="space-y-10">
        <ul className="grid gap-x-8 md:grid-cols-2">
          {poin.map((p) => (
            <li key={p.judul} className="flex min-h-20 items-center gap-4 border-b border-line py-3">
              <p.ikon className="size-6 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0">
                <span className="t-lb block">{p.judul}</span>
                <span className="t-ik block text-muted">{p.isi}</span>
              </span>
            </li>
          ))}
        </ul>
        <Suspense fallback={<div aria-hidden className="h-56 animate-denyut rounded-[20px] bg-subtle" />}>
          <KartuSandbox />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-64 animate-denyut rounded-[20px] bg-subtle" />}>
          <DaftarAplikasi />
        </Suspense>
        <section id="ajukan" className="scroll-mt-6">
          <JudulBagian judul={t("Ajukan akses API production", "Apply for production API access")} teks={t("Tim kami meninjau setiap pengajuan dan membuka fitur yang sesuai.", "Our team reviews every application and opens the matching features.")} />
          <div className="mt-2">
            <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-subtle" />}>
              <Ajukan />
            </Suspense>
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Kartu Sandbox: key cg_test_ untuk mencoba API dengan WhatsApp asli sebelum production. Sandbox milik akun ini lewat
 * indeks unik parsial; key & instalasi hanya dibaca bila sandbox ada (paling banyak 4 query kecil).
 */
async function KartuSandbox() {
  const user = await requireAksesApi();
  const { b, t } = await teksHalaman();
  const [sb, umum] = await Promise.all([sandboxMilik(user.id), pengaturanSandbox()]);
  const [kunci, instalasi] = sb ? await Promise.all([daftarKunci(sb.id), daftarInstalasi(sb.id)]) : [[], []];
  const kini = sekarang();
  const kunciAktif = kunci.find((k) => !k.dicabut_pada);
  const mesin = instalasi[0];
  const habis = !!sb && (sb.sandbox_sampai ?? 0) <= kini;
  const aktif = !!sb && sb.status === "disetujui";
  const kodeMenunggu = !!sb?.uji_kode_sampai && sb.uji_kode_sampai > kini;
  // Alur lengkap dengan status nyata tiap langkah (dari data pusat: key, laporan mesin saat menyala / nomor terhubung).
  const langkah: { judul: string; isi: ReactNode; selesai: boolean; info?: string }[] = [
    {
      judul: t("Buat key sandbox", "Create a sandbox key"),
      isi: t("Klik Buat key sandbox, salin key cg_test_…, lalu unduh .env sandbox & docker-compose.yml.", "Click Create sandbox key, copy the cg_test_… key, then download the sandbox .env & docker-compose.yml."),
      selesai: !!kunciAktif,
    },
    {
      judul: t("Nyalakan mesin", "Start the engine"),
      isi: (
        <>
          {t("Tempel key ke CHATGERCEP_KEY di .env, isi ADMIN_EMAIL & ADMIN_PASSWORD, lalu jalankan ", "Put the key in CHATGERCEP_KEY in .env, fill ADMIN_EMAIL & ADMIN_PASSWORD, then run ")}
          <code className="rounded bg-subtle px-1 font-mono">docker compose up -d</code>
          {t(". Boleh di laptop, tanpa domain/HTTPS.", ". A laptop is fine, no domain/HTTPS needed.")}
        </>
      ),
      selesai: !!mesin?.terakhir_sukses,
      info: mesin?.terakhir_sukses ? t(`Menyala ${tanggal(mesin.terakhir_sukses)} ${jamWib(mesin.terakhir_sukses)}`, `Started ${tanggal(mesin.terakhir_sukses, b)} ${jamWib(mesin.terakhir_sukses, b)}`) : undefined,
    },
    {
      judul: t("Sambungkan nomor bot", "Connect the bot number"),
      isi: (
        <>
          {t("Buka dashboard mesin di ", "Open the engine dashboard at ")}
          <code className="rounded bg-subtle px-1 font-mono">http://localhost:{umum.port}</code>
          {t(
            " (login pakai ADMIN_EMAIL & ADMIN_PASSWORD) → Nomor → Tambah nomor. Di HP yang jadi bot: WhatsApp → Perangkat tertaut → Tautkan perangkat → scan QR. Atau lewat API: POST /api/v1/nomor lalu GET /api/v1/nomor/{id}/qr.",
            " (log in with ADMIN_EMAIL & ADMIN_PASSWORD) → Numbers → Add number. On the bot phone: WhatsApp → Linked devices → Link a device → scan the QR. Or via the API: POST /api/v1/nomor then GET /api/v1/nomor/{id}/qr.",
          )}
        </>
      ),
      selesai: !!mesin?.nomor_bot,
      info: mesin?.nomor_bot ? t(`Terhubung: ${samarkanNomor(mesin.nomor_bot)}`, `Connected: ${samarkanNomor(mesin.nomor_bot)}`) : undefined,
    },
    {
      judul: t("Daftarkan nomor penguji", "Register the tester number"),
      isi: t("Klik Daftarkan nomor penguji, lalu dari HP Anda kirim WA berisi kode UJI ke nomor bot. Nomor bot membalas ✅.", "Click Register tester number, then from your phone send the UJI code over WhatsApp to the bot number. The bot replies ✅."),
      selesai: !!sb?.uji_diverifikasi,
      info: sb?.uji_diverifikasi ? (sb.uji_telepon ? samarkanNomor(sb.uji_telepon) : t("Terverifikasi", "Verified")) : undefined,
    },
    {
      judul: t("Mulai mencoba", "Start testing"),
      isi: t("Kirim pesan lewat API ke nomor penguji, atau chat dari HP penguji ke nomor bot: webhook masuk dan bot AI menjawab.", "Send a message via the API to the tester number, or chat from the tester phone to the bot number: webhooks fire and the AI bot replies."),
      selesai: !!sb?.uji_diverifikasi && !!mesin?.nomor_bot,
    },
  ];
  return (
    <section id="sandbox" className="scroll-mt-6">
      <JudulBagian
        className="pb-4"
        judul={
          <span className="flex flex-wrap items-center gap-2.5">
            Sandbox
            {sb ? (
              sb.status !== "disetujui" ? (
                <PillStatus status={sb.status} t={t} />
              ) : habis ? (
                <Label nada="merah">{t("Kedaluwarsa", "Expired")}</Label>
              ) : (
                <Label nada="hijau">{t("Aktif", "Active")}</Label>
              )
            ) : (
              <Label nada="abu">{t("Gratis, langsung aktif", "Free, instant")}</Label>
            )}
          </span>
        }
        teks={t(
          "Coba API dengan WhatsApp asli sebelum production, tanpa menunggu pengajuan disetujui. Sandbox hanya bisa berkomunikasi dengan 1 nomor penguji milik Anda.",
          "Try the API with real WhatsApp before production, without waiting for approval. The sandbox can only talk to 1 tester number of yours.",
        )}
        aksi={
          <Link href="#ajukan" className="btn btn-ghost btn-kecil">
            <ArrowDown aria-hidden /> {t("Ajukan production", "Apply for production")}
          </Link>
        }
      />

      {!umum.aktif && !sb ? (
        <p className="t-in rounded-[14px] bg-santan px-5 py-4 text-muted">{t("Sandbox sedang dimatikan oleh ChatGerCep. Coba lagi nanti.", "The sandbox is currently turned off by ChatGerCep. Please try again later.")}</p>
      ) : (
        <div className="space-y-8">
          <div className="min-w-0 space-y-5">
            <div>
              <h3 className="t-lb">{t("Key sandbox", "Sandbox key")}</h3>
              {kunciAktif && <code className="t-ik mt-1.5 block font-mono">{sembunyikanKunci(kunciAktif.awalan, "sandbox")}</code>}
              <div className="mt-2.5">{(aktif || !sb) && <TombolKeySandbox ada={!!sb} />}</div>
            </div>
            {sb && (
              <div>
                <h3 className="t-lb">{t("Berlaku sampai", "Valid until")}</h3>
                <p className={`t-ln mt-1 ${habis ? "text-danger" : ""}`}>{sb.sandbox_sampai ? tanggal(sb.sandbox_sampai, b) : "-"}</p>
                <p className="t-ik text-muted">
                  {t(`Perpanjang menambah ${umum.hari} hari dari sekarang.`, `Extending adds ${umum.hari} days from now.`)}
                </p>
                {aktif && (
                  <div className="mt-2.5">
                    <TombolPerpanjangSandbox />
                  </div>
                )}
              </div>
            )}
            {sb && (
              <dl>
                <div className="border-y border-line py-3">
                  <dt className="t-ik text-muted">{t("Mesin sandbox", "Sandbox engine")}</dt>
                  <dd className="t-ln mt-0.5">
                    {mesin?.terakhir_sukses ? t(`Menyala ${tanggal(mesin.terakhir_sukses)} ${jamWib(mesin.terakhir_sukses)}`, `Started ${tanggal(mesin.terakhir_sukses, b)} ${jamWib(mesin.terakhir_sukses, b)}`) : t("Belum pernah menyala", "Never started")}
                  </dd>
                </div>
              </dl>
            )}
          </div>

          <div className="min-w-0 space-y-5">
            {sb && (
              <div>
                <h3 className="t-lb">{t("Nomor penguji (maks 1)", "Tester number (max 1)")}</h3>
                {sb.uji_diverifikasi ? (
                  <p className="t-ln mt-1.5 flex flex-wrap items-center gap-1.5">
                    <CheckCircle2 className="size-5 text-accent" aria-hidden />
                    {sb.uji_telepon ? samarkanNomor(sb.uji_telepon) : t("Terverifikasi", "Verified")}
                    <span className="t-im text-muted">· {t(`sejak ${tanggal(sb.uji_diverifikasi)}`, `since ${tanggal(sb.uji_diverifikasi, b)}`)}</span>
                  </p>
                ) : (
                  <p className="t-in mt-1.5 text-muted">
                    {kodeMenunggu ? t("Menunggu pesan kode UJI dari HP penguji.", "Waiting for the UJI code message from the tester's phone.") : t("Belum ada. Mesin sandbox belum bisa mengirim pesan ke siapa pun.", "None yet. The sandbox engine can't message anyone yet.")}
                  </p>
                )}
                <p className="t-ik mt-1 max-w-2xl text-muted">
                  {t(
                    "Hanya nomor ini yang boleh dikirimi pesan dan dilayani bot. Chat dari nomor lain diabaikan.",
                    "Only this number can receive messages and be served by the bot. Chats from other numbers are ignored.",
                  )}
                </p>
                <div className="mt-2.5">
                  <TombolNomorUji ada={!!sb.uji_diverifikasi} boleh={aktif && !habis} />
                </div>
              </div>
            )}
            {sb ? (
              <div className="flex flex-wrap gap-2">
                <a href={`/api/developer/${sb.id}/berkas?nama=.env.contoh`} className="btn btn-ghost btn-kecil" download>
                  <Download aria-hidden /> .env sandbox
                </a>
                <a href={`/api/developer/${sb.id}/berkas?nama=docker-compose.yml`} className="btn btn-ghost btn-kecil" download>
                  <Download aria-hidden /> docker-compose.yml
                </a>
                <a href="/api/developer/starter" className="btn btn-ghost btn-kecil" download>
                  <Download aria-hidden /> {t("SDK + contoh UI", "SDK + sample UI")}
                </a>
              </div>
            ) : null}
            <div>
              <h3 className="t-lb">{t("Langkah mencoba", "Steps to try it")}</h3>
              <ol className="mt-2">
                {langkah.map((l, i) => (
                  <li key={l.judul} className="flex min-h-20 items-center gap-4 border-b border-line py-3">
                    {l.selesai ? (
                      <CheckCircle2 className="size-7 shrink-0 text-accent" aria-label={t("Selesai", "Done")} />
                    ) : (
                      <span className="t-lm grid size-7 shrink-0 place-items-center rounded-full bg-subtle text-muted">{i + 1}</span>
                    )}
                    <span className="min-w-0">
                      <span className={`t-lb block ${l.selesai ? "text-accent" : ""}`}>
                        {l.judul}
                        {l.info && <span className="t-ik text-muted"> · {l.info}</span>}
                      </span>
                      <span className="t-ik block text-muted">{l.isi}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Formulir pengajuan dengan fitur yang dibagikan untuk akun ini (global atau khusus per pengguna; satu query PK). */
async function Ajukan() {
  const user = await requireAksesApi();
  return <FormAjukan fitur={(await fiturUntuk(user.id)).fitur} />;
}

async function DaftarAplikasi() {
  const user = await requireAksesApi();
  const { b, t } = await teksHalaman();
  const daftar = await aplikasiMilik(user.id);
  return (
    <section>
      <JudulBagian className="pb-2" judul={t("Aplikasi saya", "My applications")} teks={t(`${daftar.length} aplikasi`, `${daftar.length} ${daftar.length === 1 ? "application" : "applications"}`)} />
      {daftar.length ? (
        <ul>
          {daftar.map((a) => (
            <li key={a.id}>
              <Link href={`/developer/${a.id}`} className="flex min-h-20 items-center gap-4 border-b border-line py-3 transition-colors hover:bg-santan">
                <span className="t-k grid size-11 shrink-0 place-items-center rounded-full bg-[#ffe4a3] uppercase">{a.nama.charAt(0)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="t-lb truncate">{a.nama}</span>
                    <PillStatus status={a.status} t={t} />
                  </span>
                  <span className="t-ik block truncate text-muted">{(a.status === "menunggu" ? a.fitur_diminta : a.fitur).map(labelFitur).join(" · ") || "-"}</span>
                  <span className="t-im block text-faint">{t(`Diajukan ${tanggal(a.created_at)}`, `Applied ${tanggal(a.created_at, b)}`)}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-in border-b border-line py-10 text-center text-muted">{t("Belum ada pengajuan. Isi formulir di bawah untuk mulai.", "No applications yet. Fill in the form to get started.")}</p>
      )}
    </section>
  );
}
