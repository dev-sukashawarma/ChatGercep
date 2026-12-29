import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import LinkNiat from "@/components/link-niat";
import { ChevronRight, ShieldCheck, TriangleAlert, Wifi, WifiOff } from "@/components/ikon";
import { formatNomor, tanggal, waktuSingkatWib } from "@/lib/format";
import { type KeadaanCrm, INFO_KEADAAN, JEDA_HUBUNGI_HARI, KEADAAN_CRM, LABEL_SUMBER, chatPertama, keadaanSah, statusTombol } from "@/lib/crm-def";
import { resmiTersambung } from "@/lib/crm-wa";
import { TEMPLAT_CRM, isiTemplat } from "@/lib/crm-wa-def";
import { sapaanAkun, setelanOtomatis } from "@/lib/crm-wa-otomatis";
import { batasPertama, daftarCrm, hitungCrm, pertamaHariIni } from "@/lib/crm";
import { sekarang } from "@/lib/db";
import { JEJAK, type JenisJejak, jejakTerakhir } from "@/lib/jejak-akun";
import { requireStaf } from "@/lib/session";
import { Avatar, kelasButir, kelasSegmen } from "@/components/pola";
import { KepalaCrm } from "./kepala-crm";
import { StatusSapaan } from "./status-sapaan";
import { FormBatas, TombolChat } from "./tombol-chat";

export const metadata: Metadata = { title: "CRM" };

const WARNA: Record<(typeof INFO_KEADAAN)[KeadaanCrm]["nada"], string> = {
  bahaya: "bg-danger-soft text-danger",
  waspada: "bg-kunyit-soft text-kunyit-tua",
  info: "bg-nila-soft text-nila",
  sukses: "bg-accent-soft text-accent-hover",
  netral: "bg-subtle text-muted",
};

export default function HalamanCrm(props: PageProps<"/[lang]/admin/crm">) {
  return (
    <div>
      <KepalaCrm aktif="akun">Sapa pemilik akun sesuai keadaannya.</KepalaCrm>
      <Suspense fallback={<div aria-hidden className="h-[560px] animate-denyut rounded-[20px] bg-santan" />}>
        <DaftarCrm searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function DaftarCrm({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireStaf();
  const sp = await searchParams;
  const cari = typeof sp.q === "string" ? sp.q : "";
  const keadaan: KeadaanCrm | "" = keadaanSah(sp.k) ? sp.k : "";
  const kursor = typeof sp.sebelum === "string" ? sp.sebelum.slice(0, 16) : undefined;
  const [{ daftar, berikut }, jumlah, batas, hariIni, resmi, oto] = await Promise.all([
    daftarCrm({ keadaan, cari, kursor }),
    hitungCrm({ cari }),
    batasPertama(),
    pertamaHariIni(admin.id),
    resmiTersambung(),
    setelanOtomatis(),
  ]);
  const ids = daftar.map((u) => u.id);
  const [sapaan, jejak] = await Promise.all([sapaanAkun(ids), jejakTerakhir(ids)]);
  const otomatis = resmi && oto.aktif;
  const kini = sekarang();
  const sisa = Math.max(0, batas - hariIni);
  const persen = batas > 0 ? Math.min(100, Math.round((hariIni / batas) * 100)) : 100;
  const tautan = (ubah: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: cari || undefined, k: keadaan || undefined, ...ubah })) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/admin/crm?${s}` : "/admin/crm";
  };
  const tab: { nilai: KeadaanCrm | ""; label: string; n: number }[] = [
    { nilai: "", label: "Semua", n: jumlah.semua },
    ...KEADAAN_CRM.map((k) => ({ nilai: k, label: INFO_KEADAAN[k].label, n: jumlah[k] })),
  ];

  return (
    <div className="space-y-5">
      <section aria-label="Pengaman chat" className={`rounded-[20px] px-4 py-4 sm:px-6 sm:py-5 ${sisa === 0 ? "bg-kunyit-soft" : "bg-santan"}`}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <p className="t-ln flex items-center gap-2">
              {sisa === 0 ? <TriangleAlert className="size-5 text-kunyit-tua" aria-hidden /> : <ShieldCheck className="size-5 text-accent" aria-hidden />}
              Chat pertama hari ini: <span className="tabular-nums">{hariIni.toLocaleString("id-ID")} / {batas.toLocaleString("id-ID")}</span>
            </p>
            <div className="mt-2 h-3 max-w-md overflow-hidden rounded-md bg-white" aria-hidden>
              <div className={`h-full rounded-md ${sisa === 0 || persen >= 75 ? "bg-kunyit" : "bg-accent"}`} style={{ width: `${persen}%` }} />
            </div>
            <p className="t-ik mt-2 text-muted">
              {sisa === 0
                ? "Batas hari ini tercapai: nomor yang belum pernah chat CS dikunci sampai besok."
                : `Sisa ${sisa.toLocaleString("id-ID")} chat ke nomor yang belum pernah chat CS kita.`}
            </p>
          </div>
          <FormBatas batas={batas} />
        </div>
        <details className="mt-2">
          <summary className="t-lk cursor-pointer text-accent">Cara kerja sapaan dan tombol Chat</summary>
          <p className="t-ik mt-2 max-w-2xl text-muted">
            Sapaan otomatis lewat nomor WhatsApp resmi diatur di tab WhatsApp resmi. Tombol <b className="t-lk text-fg">Chat</b> membuka WhatsApp Anda sendiri untuk menghubungi manual. Yang pernah chat CS
            tetap bisa dihubungi walau batas tercapai. Akun yang baru dihubungi dikunci {JEDA_HUBUNGI_HARI} hari. Kirim dari nomor admin sendiri, <b className="t-lk text-fg">jangan dari nomor CS/GercepBot</b>.
          </p>
        </details>
      </section>
      <section className="kartu-bagian">
        <div className="space-y-3 pb-4">
          <nav aria-label="Saring keadaan" className={kelasSegmen}>
            {tab.map((t) => (
              <Link
                key={t.nilai || "semua"}
                prefetch={false}
                data-analitik={`Saring CRM: ${t.label}`}
                href={tautan({ k: t.nilai || undefined })}
                aria-current={keadaan === t.nilai ? "page" : undefined}
                title={t.nilai ? INFO_KEADAAN[t.nilai].keterangan : undefined}
                className={kelasButir(keadaan === t.nilai)}
              >
                {t.label}
                <span className="tabular-nums">{t.n.toLocaleString("id-ID")}</span>
              </Link>
            ))}
          </nav>
          <form action="/admin/crm" className="flex w-full gap-2.5 sm:max-w-md">
            {keadaan && <input type="hidden" name="k" value={keadaan} />}
            <label htmlFor="cari-crm" className="sr-only">
              Cari pengguna
            </label>
            <input id="cari-crm" name="q" defaultValue={cari} placeholder="Cari nama, email, atau nomor WA…" className="field" />
            <button type="submit" className="btn btn-ghost shrink-0">
              Cari
            </button>
          </form>
          {keadaan && <p className="t-ik text-muted">{INFO_KEADAAN[keadaan].keterangan}</p>}
        </div>

        <ul data-analitik-privat className="border-t border-line">
          {daftar.map((u) => {
            const info = INFO_KEADAAN[u.keadaan];
            const sapa = sapaan.get(u.id);
            const akhir = jejak.get(u.id);
            const tombol = statusTombol(u, kini, sisa);
            // Yang ditampilkan = yang benar-benar dikirim: template untuk keadaan yang disapa otomatis, selain itu pesan wa.me.
            const pakaiTemplat = otomatis && oto.keadaan.includes(u.keadaan);
            const t = TEMPLAT_CRM[u.keadaan];
            const pesan = pakaiTemplat ? isiTemplat(t, t.nilai(u, kini)) : u.pesan;
            return (
              <li key={u.id} className="grid min-h-20 grid-cols-1 items-center gap-x-4 gap-y-2 border-b border-line py-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_auto_168px]">
                {/* Akun + keadaan */}
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar nama={u.nama || u.email} />
                  <div className="min-w-0 flex-1">
                    <p className="flex min-w-0 flex-wrap items-center gap-2">
                      <LinkNiat href={`/admin/pengguna/${u.id}`} data-analitik="CRM: buka pengguna" className="t-lb truncate hover:underline">
                        {u.nama || "(tanpa nama)"}
                      </LinkNiat>
                      <span className={`t-lm inline-flex h-6 items-center rounded-lg px-2 ${WARNA[info.nada]}`}>{info.label}</span>
                    </p>
                    <p className="t-ik truncate text-muted">
                      {u.email}
                      {u.paket && ` · ${u.paket}`}
                      {u.sampai && ` · ${u.keadaan === "paket_habis" ? "berakhir" : "s.d."} ${tanggal(u.sampai)}`}
                    </p>
                    {akhir && (
                      <p className="t-im truncate text-muted">
                        {JEJAK[akhir.jenis as JenisJejak]}
                        {akhir.detail ? ` (${akhir.detail})` : ""}, {waktuSingkatWib(akhir.pada)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Nomor */}
                <div className="t-im min-w-0 text-muted max-lg:pl-14">
                  {u.telepon ? <p className="t-ln text-fg tabular-nums">{formatNomor(u.telepon)}</p> : <p className="t-ik">Belum ada nomor</p>}
                  <p className="flex flex-wrap items-center gap-x-2">
                    {u.telepon &&
                      (chatPertama(u.sumber) ? (
                        <span className="t-lm text-kunyit-tua" title="Nomor ini belum pernah chat CS kita: pesan pertama paling berisiko dilaporkan.">
                          Chat pertama
                        </span>
                      ) : (
                        <span className="t-lm text-accent" title="Sudah ada riwayat chat dengan CS kita: paling aman dihubungi.">
                          Aman
                        </span>
                      ))}
                    {u.telepon && u.sumber ? <span>{LABEL_SUMBER[u.sumber]}{u.sumber === "bot" && ", AI bisa ikut membalas"}</span> : null}
                    {u.terhubung !== null && (
                      <span className={`inline-flex items-center gap-1 ${u.terhubung ? "text-accent" : "text-kunyit-tua"}`}>
                        {u.terhubung ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
                        Bot WA {u.terhubung ? "terhubung" : "terputus"}
                      </span>
                    )}
                  </p>
                </div>

                {/* Teks sapaan: dilipat; saat dibuka memakai seluruh lebar di bawah baris. */}
                <details className="group min-w-0 max-lg:pl-14 lg:open:order-last lg:open:col-span-full lg:open:pl-14">
                  <summary className="t-lk flex cursor-pointer list-none items-center gap-1 text-accent [&::-webkit-details-marker]:hidden">
                    Lihat pesan
                    <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                  </summary>
                  <div className="mt-2 max-w-2xl rounded-[14px] bg-santan px-5 py-4">
                    <p className="t-lk">{pakaiTemplat ? "Template sapaan otomatis" : "Pesan yang akan terisi"}</p>
                    <p className="t-ik mt-1 whitespace-pre-line">{pesan}</p>
                  </div>
                </details>

                {/* Aksi */}
                <div className="flex flex-wrap items-center gap-2 max-lg:pl-14 lg:flex-col lg:items-stretch lg:gap-1">
                  <StatusSapaan s={sapa} menunggu={otomatis && oto.keadaan.includes(u.keadaan) && statusTombol(u, kini, 1) === "boleh"} kini={kini} />
                  {(!sapa || tombol === "boleh") && (
                    <TombolChat tenang={otomatis} id={u.id} keadaan={u.keadaan} url={u.urlWa} status={tombol} bukaLagi={u.hubungiPada ? tanggal(u.hubungiPada + JEDA_HUBUNGI_HARI * 86400) : undefined} />
                  )}
                  <span className="t-im text-muted lg:text-center">
                    {u.hubungiPada ? `Dihubungi ${waktuSingkatWib(u.hubungiPada)} · ${u.hubungiOleh?.split(/\s+/)[0] || "otomatis"}` : "Belum dihubungi"}
                  </span>
                </div>
              </li>
            );
          })}
          {daftar.length === 0 && <li className="kosong t-in text-muted">Tidak ada pengguna di keadaan ini.</li>}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <p className="t-ik text-muted">
            Menampilkan <b className="t-lk text-fg tabular-nums">{daftar.length.toLocaleString("id-ID")}</b> dari{" "}
            <b className="t-lk text-fg tabular-nums">{(keadaan ? jumlah[keadaan] : jumlah.semua).toLocaleString("id-ID")}</b> akun
            {cari ? ` yang cocok dengan "${cari}"` : ""}
          </p>
          {(berikut || sp.sebelum) && (
            <div className="flex gap-2">
              <Link prefetch={false} href={tautan({})} className="btn btn-ghost btn-kecil">
                Ke awal
              </Link>
              {berikut && (
                <Link prefetch={false} href={tautan({ sebelum: berikut })} className="btn btn-ghost btn-kecil">
                  Berikutnya
                </Link>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
