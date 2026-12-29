import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import LinkNiat from "@/components/link-niat";
import { CheckCircle2, ChevronRight, Package, XCircle } from "@/components/ikon";
import { KartuGrafik } from "@/components/kartu-grafik";
import { JudulBagian, KepalaHalaman } from "@/components/pola";
import { labelKomisiPaket, namaBankTampil, ringkasanAfiliasiAdmin } from "@/lib/afiliasi";
import { angka, waktuSingkatWib } from "@/lib/format";
import { MEREK } from "@/lib/merek";
import { requireStaf } from "@/lib/session";
import { AksiStatusAfiliator, FormAturanAfiliasi, FormProsesPenarikan } from "./form-afiliasi-admin";

export const metadata: Metadata = { title: `Afiliasi · Admin · ${MEREK}` };

const BADGE_STATUS_AF: Record<string, { label: string; kelas: string }> = {
  aktif: { label: "Aktif", kelas: "bg-accent-soft text-accent-hover" },
  menunggu: { label: "Menunggu ACC", kelas: "bg-kunyit-soft text-kunyit-tua" },
  nonaktif: { label: "Nonaktif", kelas: "bg-danger-soft text-danger" },
};

const BADGE_PENARIKAN: Record<string, { label: string; kelas: string }> = {
  menunggu: { label: "Menunggu diproses", kelas: "bg-kunyit-soft text-kunyit-tua" },
  selesai: { label: "Lunas / Selesai", kelas: "bg-accent-soft text-accent-hover" },
  ditolak: { label: "Ditolak", kelas: "bg-danger-soft text-danger" },
};

async function IsiAdminAfiliasi() {
  await requireStaf();
  const data = await ringkasanAfiliasiAdmin();
  const { statistik: s, pengaturan, irisSiap, penarikan, afiliator, komisiTerbaru } = data;
  const antreanMenunggu = penarikan.filter((p) => p.status === "menunggu");
  const riwayatSelesai = penarikan.filter((p) => p.status !== "menunggu");

  return (
    <div className="space-y-10">
      {/* Metrik Ringkasan */}
      <section aria-label="Ringkasan Afiliasi" className="grid gap-4 lg:grid-cols-2">
        <KartuGrafik latar="putih" judul="Komisi" kanan={<p className="t-ik text-muted">Total dibagikan Rp{angka(s.totalKomisiDibagikan)}</p>}>
          <ul className="space-y-2.5 pt-3">
            {(
              [
                ["Sudah dicairkan", s.totalSudahDitarik, "#0a7a58"],
                ["Menunggu pencairan", s.penarikanMenungguNominal, "#e5a41c"],
                ["Mengendap di mitra", s.saldoMengendap, "#3a5ba6"],
              ] as const
            ).map(([nama, n, warna]) => (
              <li key={nama} className="flex items-center gap-3">
                <span className="t-lk w-[140px] shrink-0">{nama}</span>
                <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-md bg-subtle">
                  {n > 0 && <span className="block h-full min-w-3 rounded-md" style={{ width: `${(n / Math.max(1, s.totalSudahDitarik, s.penarikanMenungguNominal, s.saldoMengendap)) * 100}%`, background: warna }} />}
                </span>
                <span className="t-ln shrink-0 text-right tabular-nums">Rp{angka(n)}</span>
              </li>
            ))}
          </ul>
        </KartuGrafik>
        <KartuGrafik latar="hijau" judul="Mitra afiliator" nilai={angka(s.totalAfiliator)} warnaNilai="text-accent-hover" ket={s.menungguPersetujuan > 0 ? `${angka(s.menungguPersetujuan)} pendaftar menunggu persetujuan` : "Semua pendaftar sudah aktif"}>
          <p className="t-ik text-muted">{angka(s.penarikanMenungguJumlah)} pengajuan menunggu pencairan</p>
        </KartuGrafik>
      </section>

      {/* Antrean Pencairan Komisi (Withdraw) */}
      <section>
        <JudulBagian
          judul="Pengajuan penarikan"
          teks={`Transfer ke rekening mitra lalu klik Tandai Sudah Ditransfer${irisSiap ? ", atau cairkan otomatis 1-klik lewat Midtrans Iris." : "."}`}
          aksi={<span className="t-lm inline-flex h-7 items-center rounded-lg bg-subtle px-2.5 text-muted tabular-nums">{antreanMenunggu.length} menunggu</span>}
        />
        {antreanMenunggu.length === 0 ? (
          <p className="t-in border-y border-line py-7 text-muted">Tidak ada pengajuan penarikan yang menunggu diproses.</p>
        ) : (
          <ul data-analitik-privat className="border-t border-line">
            {antreanMenunggu.map((p) => (
              <li key={p.id} className="t-ik border-b border-line py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="t-lb tabular-nums">
                      Rp{angka(p.nominal)}{" "}
                      <span className="t-lk text-accent">
                        → {namaBankTampil(p.bank_nama)} · {p.bank_nomor} a.n. {p.bank_pemilik}
                      </span>
                    </p>
                    <p className="mt-0.5 t-ik text-muted">
                      Mitra:{" "}
                      <LinkNiat href={`/admin/pengguna/${p.afiliator_id}`} data-analitik="Buka pengguna" className="t-lk text-fg hover:underline">
                        {p.afiliator_nama || p.afiliator_email}
                      </LinkNiat>{" "}
                      ({p.afiliator_email} · kode <code className="font-mono">{p.afiliator_kode}</code>) · Diajukan{" "}
                      {waktuSingkatWib(p.dibuat)}
                    </p>
                  </div>
                  <span className="t-lm inline-flex h-7 items-center rounded-lg bg-kunyit-soft px-2.5 text-kunyit-tua">
                    Menunggu pencairan
                  </span>
                </div>
                <FormProsesPenarikan
                  id={p.id}
                  nominal={p.nominal}
                  bankNama={namaBankTampil(p.bank_nama)}
                  bankNomor={p.bank_nomor}
                  irisSiap={irisSiap}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Daftar Mitra Afiliator */}
      <section>
        <JudulBagian judul={`Daftar mitra afiliator (${afiliator.length})`} />

        {afiliator.length === 0 ? (
          <p className="t-in border-y border-line py-7 text-muted">Belum ada pengguna yang mendaftar program afiliasi.</p>
        ) : (
          <>
          {/* HP: kartu per mitra, tombol tindakan langsung terlihat tanpa geser tabel. */}
          <ul data-analitik-privat className="border-t border-line lg:hidden">
            {afiliator.map((a) => {
              const badge = BADGE_STATUS_AF[a.status] ?? BADGE_STATUS_AF.aktif;
              return (
                <li key={a.user_id} className="t-ik space-y-2 border-b border-line py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <LinkNiat href={`/admin/pengguna/${a.user_id}`} data-analitik="Buka pengguna" className="block truncate t-lk hover:underline">
                        {a.nama || a.email}
                      </LinkNiat>
                      <span className="block t-im text-muted [overflow-wrap:anywhere]">
                        {a.email} · kode <code className="font-mono t-lk text-fg">{a.kode}</code>
                      </span>
                    </div>
                    <span className={`shrink-0 t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${badge.kelas}`}>{badge.label}</span>
                  </div>
                  <p className="t-im text-muted [overflow-wrap:anywhere]">
                    {namaBankTampil(a.bank_nama)} · <span className="font-mono tabular-nums">{a.bank_nomor}</span> a.n. {a.bank_pemilik}
                  </p>
                  <div className="t-im grid grid-cols-2 gap-2 tabular-nums">
                    <span>
                      <span className="t-lk">{angka(a.klik)}</span> klik · <span className="t-lk">{angka(a.pendaftar)}</span> daftar ·{" "}
                      <span className="t-lk text-accent">{angka(a.pembeli)}</span> beli
                    </span>
                    <span className="text-right">
                      <span className="t-lk">Rp{angka(a.saldo)}</span>
                      <span className="block text-muted">Total Rp{angka(a.total_komisi)}</span>
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <AksiStatusAfiliator userId={a.user_id} status={a.status} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto lg:block">
            <table className="t-ik w-full text-left">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="py-2 pr-3 font-normal">Mitra &amp; Kode</th>
                  <th className="py-2 pr-3 font-normal">Rekening Tujuan</th>
                  <th className="py-2 pr-3 text-right font-normal">Klik / Daftar / Beli</th>
                  <th className="py-2 pr-3 text-right font-normal">Saldo / Total Komisi</th>
                  <th className="py-2 pr-3 font-normal">Status</th>
                  <th className="py-2 text-right font-normal">Tindakan</th>
                </tr>
              </thead>
              <tbody data-analitik-privat>
                {afiliator.map((a) => {
                  const badge = BADGE_STATUS_AF[a.status] ?? BADGE_STATUS_AF.aktif;
                  return (
                    <tr key={a.user_id} className="h-[76px] border-b border-line">
                      <td className="py-3 pr-3">
                        <LinkNiat href={`/admin/pengguna/${a.user_id}`} data-analitik="Buka pengguna" className="t-lk hover:underline">
                          {a.nama || a.email}
                        </LinkNiat>
                        <span className="block t-im text-muted">
                          {a.email} · kode <code className="font-mono t-lk text-fg">{a.kode}</code>
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="t-lk">{namaBankTampil(a.bank_nama)}</span> ·{" "}
                        <span className="font-mono tabular-nums">{a.bank_nomor}</span>
                        <span className="block t-im text-muted">a.n. {a.bank_pemilik}</span>
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        <span className="t-lk">{angka(a.klik)}</span> klik ·{" "}
                        <span className="t-lk">{angka(a.pendaftar)}</span> daftar ·{" "}
                        <span className="t-lk text-accent">{angka(a.pembeli)}</span> beli
                      </td>
                      <td className="py-3 pr-3 text-right tabular-nums">
                        <span className="t-lk">Rp{angka(a.saldo)}</span>
                        <span className="block t-im text-muted">Total: Rp{angka(a.total_komisi)}</span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${badge.kelas}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <AksiStatusAfiliator userId={a.user_id} status={a.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {/* Riwayat Komisi & Riwayat Pencairan */}
      <section>
        <JudulBagian judul="Komisi afiliasi terbaru" />
        {komisiTerbaru.length === 0 ? (
          <p className="t-in border-y border-line py-7 text-muted">Belum ada transaksi yang menghasilkan komisi afiliasi.</p>
        ) : (
          <ul data-analitik-privat className="border-t border-line">
            {komisiTerbaru.map((k) => (
              <li key={k.id} className="flex min-h-20 items-center justify-between gap-3 border-b border-line py-3">
                <div className="min-w-0">
                  <p className="t-ln truncate">
                    <LinkNiat href={`/admin/pengguna/${k.afiliator_id}`} data-analitik="Buka pengguna" className="hover:underline">
                      {k.afiliator_email}
                    </LinkNiat>{" "}
                    (<code className="t-im font-mono">{k.afiliator_kode}</code>)
                  </p>
                  <p className="t-ik truncate text-muted">
                    Pembeli: {k.referred_email ?? "–"} · Paket {k.nama_paket} (Rp{angka(k.jumlah_bayar)} · {labelKomisiPaket(k.komisi_jenis, k.komisi_acuan)}) · {waktuSingkatWib(k.created_at)}
                  </p>
                </div>
                <span className="t-lm inline-flex h-7 shrink-0 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover tabular-nums">+Rp{angka(k.nominal)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <JudulBagian judul="Riwayat penarikan diproses" />
        {riwayatSelesai.length === 0 ? (
          <p className="t-in border-y border-line py-7 text-muted">Belum ada riwayat penarikan yang selesai diproses.</p>
        ) : (
          <ul data-analitik-privat className="border-t border-line">
            {riwayatSelesai.map((p) => {
              const badge = BADGE_PENARIKAN[p.status] ?? BADGE_PENARIKAN.selesai;
              return (
                <li key={p.id} className="flex min-h-20 items-center justify-between gap-3 border-b border-line py-3">
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <p className="t-ln tabular-nums">
                      Rp{angka(p.nominal)} ·{" "}
                      <LinkNiat href={`/admin/pengguna/${p.afiliator_id}`} data-analitik="Buka pengguna" className="hover:underline">
                        {p.afiliator_email}
                      </LinkNiat>
                    </p>
                    <p className="t-ik text-muted">
                      {namaBankTampil(p.bank_nama)} {p.bank_nomor} a.n. {p.bank_pemilik}
                      {p.diproses ? ` · ${waktuSingkatWib(p.diproses)}` : ""}
                      {p.metode ? ` · ${p.metode === "iris" ? "Midtrans Iris" : "Manual"}` : ""}
                      {p.referensi ? ` · Ref: ${p.referensi}` : ""}
                      {p.catatan ? ` · ${p.catatan}` : ""}
                    </p>
                  </div>
                  <span className={`t-lm inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2.5 ${badge.kelas}`}>
                    {p.status === "selesai" ? <CheckCircle2 className="size-3.5" aria-hidden /> : <XCircle className="size-3.5" aria-hidden />}
                    {badge.label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Pengaturan Program Afiliasi: jarang diubah, jadi dilipat. */}
      <details className="group border-y border-line">
        <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="t-lb block">Aturan program afiliasi</span>
            <span className="t-in block text-muted">Siklus komisi, persetujuan afiliator baru, dan minimal penarikan.</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted transition-transform group-open:rotate-90" aria-hidden />
        </summary>
        <div className="pt-1 pb-6">
          <p className="t-ik mb-3 text-muted">Besaran komisi tiap paket (% atau Rp) diatur di menu Paket &amp; harga.</p>
          <Link href="/admin/paket" className="btn btn-ghost btn-kecil mb-5">
            <Package aria-hidden /> Atur Komisi per Paket
          </Link>
          <div className="max-w-xl">
            <FormAturanAfiliasi awal={pengaturan} />
          </div>
        </div>
      </details>
    </div>
  );
}

export default function HalamanAdminAfiliasi() {
  return (
    <div>
      <KepalaHalaman judul="Afiliasi" teks="Proses pencairan komisi dan kelola mitra afiliator." />
      <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-santan" />}>
        <IsiAdminAfiliasi />
      </Suspense>
    </div>
  );
}
