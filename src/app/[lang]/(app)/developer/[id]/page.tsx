import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Download, FileText } from "@/components/ikon";
import Link from "@/components/link";
import { KepalaHalaman } from "@/components/pola";
import { RENTANG_BATAS, type BatasApi, labelFitur, teksBatas } from "@/lib/api-def";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { aplikasiMilikById, biayaEfektif, daftarInstalasi, daftarKunci, hargaEfektif, pengaturanApi, statusLisensi } from "@/lib/developer-api";
import { angka, tanggal, waktuSingkatWib } from "@/lib/format";
import { sembunyikanKunci } from "@/lib/lisensi-def";
import { MEREK } from "@/lib/merek";
import { modeMesin } from "@/lib/mode";
import { sekarang } from "@/lib/db";
import { requireAksesApi } from "@/lib/session";
import { KelolaKunci, TombolLepasInstalasi } from "../form-developer";
import { PillLisensi, PillStatus } from "../umum";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Aplikasi", "Application")} · Developer API · ${MEREK}` };
}

export default async function HalamanAplikasi(props: { params: Promise<{ id: string }> }) {
  if (modeMesin()) notFound();
  return (
    <div>
      <Suspense fallback={<div aria-hidden className="h-[34rem] animate-denyut rounded-[20px] bg-subtle" />}>
        <Isi params={props.params} />
      </Suspense>
    </div>
  );
}

const LABEL_BATAS_EN: Record<keyof BatasApi, string> = {
  nomor: "Max numbers per engine",
  pesan_menit: "Messages per minute per number",
  kontak_baru_hari: "New contacts per day per number",
  instalasi: "Max engine installations",
};

async function Isi({ params }: { params: Promise<{ id: string }> }) {
  const [user, { b, t }] = await Promise.all([requireAksesApi(), teksHalaman()]);
  const id = Number((await params).id);
  const a = await aplikasiMilikById(user.id, id);
  if (!a || a.mode === "sandbox") notFound(); // sandbox dikelola di kartu Sandbox / tab Sandbox
  const disetujui = a.status === "disetujui" || a.status === "ditangguhkan";
  const [umum, kunci, instalasi] = await Promise.all([pengaturanApi(), disetujui ? daftarKunci(a.id) : [], disetujui ? daftarInstalasi(a.id) : []]);
  const kini = sekarang();
  const lisensi = statusLisensi(a, umum, kini);
  const biaya = biayaEfektif(a, umum);
  const harga = hargaEfektif(a, umum);
  const kunciAktif = kunci.filter((k) => !k.dicabut_pada && (k.berlaku_sampai === null || k.berlaku_sampai > kini));
  const fitur = a.status === "menunggu" || a.status === "ditolak" ? a.fitur_diminta : a.fitur;

  return (
    <div className="space-y-10">
      <div>
        <KepalaHalaman
          judul={a.nama}
          teks={t(`Diajukan ${tanggal(a.created_at)} · ${a.pemilik}`, `Applied ${tanggal(a.created_at, b)} · ${a.pemilik}`)}
          aksi={
            <>
              <PillStatus status={a.status} t={t} />
              {lisensi && lisensi !== "aktif" && <PillLisensi status={lisensi} t={t} />}
              <Link href="/developer" className="btn btn-ghost btn-kecil">
                <ArrowLeft aria-hidden /> Developer API
              </Link>
            </>
          }
        />
      </div>

      {a.status === "menunggu" && (
        <p className="t-in rounded-[14px] bg-kunyit-soft px-5 py-4 text-kunyit-tua">
          {t("Pengajuan sedang ditinjau tim kami. Anda akan mendapat notifikasi begitu ada keputusan.", "Your application is being reviewed. You'll be notified as soon as there's a decision.")}
        </p>
      )}
      {a.alasan && a.status !== "disetujui" && (
        <p className="t-in rounded-[14px] bg-danger-soft px-5 py-4 text-danger">
          <span className="t-ln">{t("Alasan: ", "Reason: ")}</span>
          {a.alasan}
        </p>
      )}

      <div className="space-y-10">
        <div className="min-w-0 space-y-10">
          {disetujui && (
            <section>
              <h2 className="t-g">API key</h2>
              <p className="t-in mt-0.5 max-w-2xl text-muted">
                {t(
                  "Satu key untuk aktivasi mesin dan untuk memanggil API dari aplikasi Anda. Simpan di server, jangan di aplikasi browser/HP.",
                  "One key to activate the engine and to call the API from your app. Keep it on your server, never in browser/mobile code.",
                )}
              </p>
              {kunci.length > 0 && (
                <ul className="mt-3 border-t border-line">
                  {kunci.map((k) => {
                    const aktif = !k.dicabut_pada && (k.berlaku_sampai === null || k.berlaku_sampai > kini);
                    return (
                      <li key={k.id} className="flex min-h-13 flex-wrap items-center justify-between gap-2 border-b border-line py-2">
                        <code className={`t-ik font-mono ${aktif ? "" : "text-faint line-through"}`}>{sembunyikanKunci(k.awalan)}</code>
                        <span className="t-ik text-muted">
                          {k.dicabut_pada
                            ? t(`Dicabut ${tanggal(k.dicabut_pada)}`, `Revoked ${tanggal(k.dicabut_pada, b)}`)
                            : k.berlaku_sampai
                              ? k.berlaku_sampai > kini
                                ? t(`Berlaku sampai ${waktuSingkatWib(k.berlaku_sampai, kini)}`, `Valid until ${waktuSingkatWib(k.berlaku_sampai, kini, b)}`)
                                : t("Kedaluwarsa", "Expired")
                              : t(`Aktif · dibuat ${tanggal(k.dibuat)}`, `Active · created ${tanggal(k.dibuat, b)}`)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="mt-4">
                <KelolaKunci aplikasiId={a.id} adaKunci={kunciAktif.length > 0} boleh={a.status === "disetujui"} />
              </div>
            </section>
          )}

          {disetujui && (
            <section>
              <h2 className="t-g">
                {t("Pasang mesin di server Anda", "Install the engine on your server")}
              </h2>
              <ol className="t-in mt-4 space-y-4">
                <li className="flex gap-3">
                  <span className="t-lm grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-hover">1</span>
                  <span>
                    {t("Unduh berkas pemasangan ke folder kosong di server (Linux + Docker).", "Download the install files into an empty folder on your server (Linux + Docker).")}
                    <span className="mt-2 flex flex-wrap gap-2">
                      <a href={`/api/developer/${a.id}/berkas?nama=docker-compose.yml`} className="btn btn-ghost btn-kecil" download>
                        <Download aria-hidden /> docker-compose.yml
                      </a>
                      <a href="/api/developer/starter" className="btn btn-ghost btn-kecil" download>
                        <Download aria-hidden /> {t("SDK + contoh UI", "SDK + sample UI")}
                      </a>
                      <a href={`/api/developer/${a.id}/berkas?nama=.env.contoh`} className="btn btn-ghost btn-kecil" download>
                        <Download aria-hidden /> .env.contoh
                      </a>
                    </span>
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="t-lm grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-hover">2</span>
                  <span>
                    {t("Salin .env.contoh menjadi .env, lalu isi ", "Copy .env.contoh to .env, then fill in ")}
                    <code className="rounded bg-subtle px-1 t-ik font-mono">CHATGERCEP_KEY</code>, <code className="rounded bg-subtle px-1 t-ik font-mono">ALAMAT_PUBLIK</code>{" "}
                    {t("(HTTPS), dan kunci AI Anda.", "(HTTPS), and your AI key.")}
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="t-lm grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-hover">3</span>
                  <span>
                    {t("Jalankan", "Run")} <code className="rounded bg-subtle px-1.5 py-0.5 t-ik font-mono">docker compose up -d</code>.{" "}
                    {t("Mesin mengaktivasi diri dan muncul di daftar instalasi di bawah.", "The engine activates itself and shows up in the installations list below.")}
                  </span>
                </li>
              </ol>
              <Link href="/docs/api" className="t-lk mt-4 inline-flex items-center gap-1.5 text-accent hover:underline">
                <FileText className="size-4" aria-hidden /> {t("Dokumentasi API lengkap", "Full API documentation")}
              </Link>
            </section>
          )}

          {disetujui && (
            <section>
              <div className="border-b border-line pb-3">
                <h2 className="t-g">{t("Instalasi mesin", "Engine installations")}</h2>
                <p className="t-in text-muted">
                  {t(`${instalasi.length} dari maks ${a.batas.instalasi} mesin`, `${instalasi.length} of max ${a.batas.instalasi} ${a.batas.instalasi === 1 ? "engine" : "engines"}`)}
                </p>
              </div>
              {instalasi.length ? (
                <ul>
                  {instalasi.map((i) => (
                    <li key={i.id} className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-line py-3">
                      <div className="min-w-0 flex-1">
                        <p className="t-lb truncate">{i.alamat}</p>
                        <p className="t-ik text-muted">
                          {t(`Versi ${i.versi_mesin ?? "-"} · ${angka(i.jumlah_nomor)} nomor`, `Version ${i.versi_mesin ?? "-"} · ${angka(i.jumlah_nomor, b)} ${i.jumlah_nomor === 1 ? "number" : "numbers"}`)}
                          {i.terakhir_sukses && t(` · terhubung ${waktuSingkatWib(i.terakhir_sukses, kini)}`, ` · reached ${waktuSingkatWib(i.terakhir_sukses, kini, b)}`)}
                        </p>
                        {i.gagal_sejak && (
                          <p className="t-ik mt-1 text-danger">
                            {t(`Webhook lisensi gagal sejak ${waktuSingkatWib(i.gagal_sejak, kini)}`, `License webhook failing since ${waktuSingkatWib(i.gagal_sejak, kini, b)}`)}
                            {i.galat_terakhir && `: ${i.galat_terakhir}`}
                          </p>
                        )}
                      </div>
                      <TombolLepasInstalasi aplikasiId={a.id} instalasiId={i.id} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="t-in border-b border-line py-8 text-center text-muted">{t("Belum ada mesin yang aktif.", "No engine activated yet.")}</p>
              )}
            </section>
          )}

          <section>
            <h2 className="t-g">{t("Detail pengajuan", "Application details")}</h2>
            <dl className="t-in mt-3 space-y-2">
              <div>
                <dt className="text-muted">{t("Kegunaan", "Purpose")}</dt>
                <dd className="mt-0.5 whitespace-pre-line">{a.kegunaan}</dd>
              </div>
              {a.situs && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{t("Situs", "Website")}</dt>
                  <dd className="t-ln truncate">{a.situs}</dd>
                </div>
              )}
              {a.alamat_mesin && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">{t("Domain aplikasi", "App domain")}</dt>
                  <dd className="t-ln truncate">{a.alamat_mesin}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        <div className="min-w-0 space-y-10">
          <section>
            <h2 className="t-g">{t("Fitur", "Features")}</h2>
            <p className="t-in text-muted">{a.status === "menunggu" || a.status === "ditolak" ? t("Yang diminta", "Requested") : t("Yang dibuka untuk aplikasi ini", "Opened for this app")}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {fitur.map((f) => (
                <li key={f} className="t-lm inline-flex h-7 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover">
                  {labelFitur(f)}
                </li>
              ))}
            </ul>
          </section>

          {disetujui && (
            <section>
              <h2 className="t-g">{t("Biaya", "Pricing")}</h2>
              {biaya === "gratis" ? (
                <p className="t-h mt-2">{t("Gratis", "Free")}</p>
              ) : (
                <>
                  <p className="t-h mt-2 tabular-nums">
                    Rp{angka(harga)}
                    <span className="t-ik text-muted"> / {t("30 hari", "30 days")}</span>
                  </p>
                  <p className="t-ik mt-1 text-muted">
                    {a.dibayar_sampai && a.dibayar_sampai > kini
                      ? t(`Dibayar sampai ${tanggal(a.dibayar_sampai)}`, `Paid until ${tanggal(a.dibayar_sampai, b)}`)
                      : t("Belum dibayar: mesin berhenti melayani sampai pembayaran diterima (WhatsApp tetap tersambung).", "Unpaid: the engine stops serving until payment is received (WhatsApp stays connected).")}
                  </p>
                  {a.status === "disetujui" && (
                    <Link href={`/developer/${a.id}/bayar`} className="btn btn-primary mt-4">
                      {a.dibayar_sampai && a.dibayar_sampai > kini ? t("Perpanjang 30 hari", "Extend 30 days") : t("Bayar sekarang", "Pay now")} <ArrowRight aria-hidden />
                    </Link>
                  )}
                </>
              )}
            </section>
          )}

          {disetujui && (
            <section>
              <h2 className="t-g">{t("Batas", "Limits")}</h2>
              <dl className="mt-3 border-t border-line">
                {(Object.keys(RENTANG_BATAS) as (keyof BatasApi)[]).map((k) => (
                  <div key={k} className="t-in flex min-h-13 items-center justify-between gap-3 border-b border-line py-2">
                    <dt className="text-muted">{b === "en" ? LABEL_BATAS_EN[k] : RENTANG_BATAS[k].label}</dt>
                    <dd className="t-ln tabular-nums">{teksBatas(a.batas[k], b === "en")}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
