import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Store, WhatsAppIsi } from "@/components/ikon";
import { inisial } from "@/components/menu-sisi";
import { JudulBagian, TautanPanah, kelasButir, kelasSegmen } from "@/components/pola";
import { namaHalaman } from "@/lib/analitik-nama";
import { angka, formatNomor, uang, waktuSingkatWib } from "@/lib/format";
import { TEMPLAT_LEADS } from "@/lib/leads/def";
import { MAKS_PENGUNJUNG, type PengunjungLead, type TahapLeads, corongLeads, pengunjungLeads } from "@/lib/leads/kunjungan";

/**
 * Perjalanan leads dari Google Maps: disapa lewat WhatsApp -> buka landing page -> form daftar -> punya akun -> bayar,
 * plus siapa saja orangnya. Periode = kapan mereka disapa, jadi yang bayar belakangan tetap masuk ke angkatannya.
 */
const TAB: { id: TahapLeads; label: string }[] = [
  { id: "semua", label: "Semua" },
  { id: "lihat", label: "Hanya lihat-lihat" },
  { id: "akun", label: "Punya akun" },
  { id: "bayar", label: "Sudah bayar" },
];
/** Orang yang langsung terlihat; sisanya di balik "Tampilkan ... lainnya". */
const TAMPIL_AWAL = 8;
const KOSONG: Record<TahapLeads, string> = {
  semua: "Belum ada leads yang membuka landing page di periode ini.",
  lihat: "Tidak ada yang hanya lihat-lihat di periode ini.",
  akun: "Belum ada leads yang membuat akun di periode ini.",
  bayar: "Belum ada leads yang membayar di periode ini.",
};

export async function LeadsAnalitik({ hari, tahap, tautan }: { hari: number; tahap: TahapLeads; tautan: (t: TahapLeads) => string }) {
  const [{ total: c, templat }, orang] = await Promise.all([corongLeads(hari), pengunjungLeads(hari, tahap)]);
  const jumlah: Record<TahapLeads, number | null> = { semua: null, lihat: c.lihat, akun: c.akun, bayar: c.bayar };
  const persen = (n: number) => (c.disapa ? Math.round((n / c.disapa) * 100) : 0);
  const langkah = [
    { nama: "Disapa", nilai: c.disapa, latar: "bg-santan", batang: "bg-line-strong" },
    { nama: "Buka landing page", nilai: c.buka, latar: "bg-nila-soft", batang: "bg-nila" },
    { nama: "Buka form daftar", nilai: c.form, latar: "bg-nila-soft", batang: "bg-nila" },
    { nama: "Punya akun", nilai: c.akun, latar: "bg-kunyit-soft", batang: "bg-[#e5a41c]" },
    { nama: "Bayar", nilai: c.bayar, latar: "bg-accent-soft", batang: "bg-accent" },
  ];
  return (
    <section id="leads" aria-labelledby="judul-leads" className="min-w-0 scroll-mt-24">
      <JudulBagian id="judul-leads" judul="Perjalanan leads" teks={`Leads dari Google Maps yang disapa dalam ${hari} hari terakhir, dari pesan pertama sampai bayar.`} aksi={<TautanPanah href="/admin/leads">Cari leads</TautanPanah>} />
      {!c.disapa ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-santan px-5 py-9 text-center">
          <span aria-hidden className="grid size-12 place-items-center rounded-[14px] bg-kunyit-soft text-kunyit-tua">
            <Store className="size-6" />
          </span>
          <div>
            <p className="t-ln">Belum ada leads yang disapa</p>
            <p className="t-ik mt-1 text-muted">Begitu pesan pertama terkirim, kunjungan sampai pembayarannya tercatat di sini.</p>
          </div>
        </div>
      ) : (
        <>
          <ol className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            {langkah.map((l, i) => (
              <li key={l.nama} className={`min-w-0 rounded-[14px] px-4 py-3.5 max-xl:first:col-span-2 ${l.latar}`}>
                <p className="t-ik truncate text-muted">{l.nama}</p>
                <p className="t-g mt-0.5 tabular-nums">{angka(l.nilai)}</p>
                <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
                  <span className={`block h-full rounded-full ${l.batang}`} style={{ width: `${persen(l.nilai)}%` }} />
                </div>
                <p className="t-im mt-1.5 text-muted">{i ? `${persen(l.nilai)}% dari yang disapa` : "pesan sampai"}</p>
              </li>
            ))}
          </ol>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 rounded-[14px] px-4 py-3.5 shadow-[inset_0_0_0_1.5px_var(--c-line)] lg:grid-cols-4">
            <Info nama="Hanya lihat-lihat" nilai={`${angka(c.lihat)} orang`} />
            <Info nama="Membaca pesan" nilai={`${angka(c.dibaca)} orang`} />
            <Info nama="Membalas chat" nilai={`${angka(c.dibalas)} orang`} />
            <Info nama="Uang masuk" nilai={uang(c.uang)} />
          </dl>

          {templat.length > 0 && (
            <>
              <h3 className="t-ln mt-6 mb-2">Pesan pembuka mana yang paling menjual</h3>
              <div className="overflow-x-auto">
                <table className="t-ik w-full tabular-nums">
                  <thead>
                    <tr className="border-b border-line text-left text-muted">
                      <th scope="col" className="py-2 pr-4 font-normal">Pesan</th>
                      {["Disapa", "Buka", "Akun", "Bayar", "Uang"].map((x) => (
                        <th key={x} scope="col" className={`py-2 pl-2 text-right font-normal sm:pl-4 ${x === "Disapa" ? "max-sm:hidden" : ""}`}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {templat.map((t) => (
                      <tr key={t.kode} className="border-b border-line last:border-0">
                        <th scope="row" className="t-lk py-2.5 pr-2 text-left sm:pr-4">{TEMPLAT_LEADS[t.kode]?.judul ?? t.kode}</th>
                        <td className="py-2.5 pl-4 text-right max-sm:hidden">{angka(t.disapa)}</td>
                        <td className="py-2.5 pl-2 text-right sm:pl-4">{angka(t.buka)}</td>
                        <td className="py-2.5 pl-2 text-right sm:pl-4">{angka(t.akun)}</td>
                        <td className="py-2.5 pl-2 text-right sm:pl-4">{angka(t.bayar)}</td>
                        <td className="py-2.5 pl-2 text-right sm:pl-4">{uang(t.uang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 className="t-ln">Siapa saja orangnya</h3>
            <nav aria-label="Saring leads" className={kelasSegmen}>
              {TAB.map((t) => (
                <Link key={t.id} prefetch={false} scroll={false} href={tautan(t.id)} aria-current={tahap === t.id ? "page" : undefined} data-analitik={`Analitik leads: ${t.label}`} className={kelasButir(tahap === t.id)}>
                  {t.label}
                  {jumlah[t.id] !== null && <span className={`tabular-nums ${tahap === t.id ? "text-accent" : "text-faint"}`}>{angka(jumlah[t.id]!)}</span>}
                </Link>
              ))}
            </nav>
          </div>
          {orang.length ? (
            <>
              <DaftarOrang orang={orang.slice(0, TAMPIL_AWAL)} />
              {orang.length > TAMPIL_AWAL && (
                <details key={tahap} className="group mt-3">
                  <summary data-analitik="Analitik leads: tampilkan semua" className="t-lk flex min-h-11 cursor-pointer list-none items-center justify-center rounded-xl bg-santan px-4 text-accent transition-colors hover:bg-subtle group-open:hidden [&::-webkit-details-marker]:hidden">
                    Tampilkan {angka(orang.length - TAMPIL_AWAL)} orang lainnya
                  </summary>
                  <DaftarOrang orang={orang.slice(TAMPIL_AWAL)} />
                </details>
              )}
            </>
          ) : (
            <p className="kosong t-in text-muted">{KOSONG[tahap]}</p>
          )}
          {orang.length === MAKS_PENGUNJUNG && <p className="t-ik mt-3 text-muted">Menampilkan {MAKS_PENGUNJUNG} orang terbaru.</p>}
        </>
      )}
    </section>
  );
}

function DaftarOrang({ orang }: { orang: PengunjungLead[] }) {
  return (
    <ul data-analitik-privat className="grid gap-3 lg:grid-cols-2">
      {orang.map((o) => (
        <li key={o.id} className="min-w-0">
          <Orang o={o} />
        </li>
      ))}
    </ul>
  );
}

function Info({ nama, nilai }: { nama: string; nilai: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="t-ik text-muted">{nama}</dt>
      <dd className="t-ln mt-0.5 tabular-nums">{nilai}</dd>
    </div>
  );
}

function Orang({ o }: { o: PengunjungLead }) {
  const status = o.uang > 0 ? ["Sudah bayar", "bg-accent-soft text-accent-hover"] : o.userId ? ["Punya akun", "bg-kunyit-soft text-kunyit-tua"] : ["Lihat-lihat", "bg-nila-soft text-nila"];
  const halaman = o.jejak?.filter((j) => j.jenis === 0) ?? [];
  const klik = o.jejak?.filter((j) => j.jenis === 1 && !j.label.startsWith("(")) ?? [];
  return (
    <article className="flex h-full flex-col gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_1.5px_var(--c-line)]">
      <div className="flex items-start gap-3">
        <span aria-hidden className={`t-ln grid size-11 shrink-0 place-items-center rounded-xl ${status[1]}`}>
          {inisial(o.nama)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="t-ln truncate" title={o.nama}>{o.nama}</p>
          <p className="t-ik truncate text-muted">{[o.kategori, o.kota].filter(Boolean).join(", ")}</p>
        </div>
        <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${status[1]}`}>{status[0]}</span>
      </div>
      <dl className="t-ik space-y-1">
        <Baris nama="Kunjungan">{o.kunjungTerakhir ? `${angka(o.kunjungN)}x, terakhir ${waktuSingkatWib(o.kunjungTerakhir)}` : "Tidak lewat tautan pesan"}</Baris>
        {halaman.length > 0 && <Baris nama="Halaman">{halaman.map((h) => namaHalaman(h.halaman)).join(", ")}</Baris>}
        {klik.length > 0 && <Baris nama="Diklik">{klik.map((k) => k.label).join(", ")}</Baris>}
        {o.uang > 0 && <Baris nama="Dibayar"><b className="t-lk tabular-nums">{uang(o.uang)}</b>{o.paket ? `, paket ${o.paket}` : ""}</Baris>}
      </dl>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className="t-lm inline-flex h-[30px] items-center gap-1.5 rounded-lg bg-accent-soft pr-2.5 pl-2 text-accent-hover tabular-nums">
          <WhatsAppIsi className="size-4 text-accent" aria-hidden /> {formatNomor(o.telepon)}
        </span>
        {o.userId && (
          <Link prefetch={false} href={`/admin/pengguna/${o.userId}`} className="t-lk inline-flex min-h-8 items-center gap-1.5 text-accent hover:underline">
            Lihat akun <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </article>
  );
}

function Baris({ nama, children }: { nama: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-[76px] shrink-0 text-muted">{nama}</dt>
      <dd className="line-clamp-2 min-w-0 flex-1 break-words">{children}</dd>
    </div>
  );
}
