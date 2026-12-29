import Link from "next/link";
import LinkNiat from "@/components/link-niat";
import { sekarang } from "@/lib/db";
import { ArrowDownRight, ArrowUpRight, Download, Search } from "@/components/ikon";
import { LencanaPaket } from "@/components/lencana-paket";
import { TombolSalin } from "@/components/tombol-salin";
import { angka, rupiahRingkas, tanggal, waktuSingkatWib } from "@/lib/format";
import { KartuGrafik } from "@/components/kartu-grafik";
import { JudulBagian, kelasButir, kelasSegmen } from "@/components/pola";
import { daftarPaket } from "@/lib/langganan";
import { requireStaf } from "@/lib/session";
import { tingkatPaket } from "@/lib/tingkat-paket";
import { FILTER_STATUS_TRX, cariTransaksi, hitungTransaksi, labelMetode, opsiDariParam, ringkasanTransaksi, satu } from "@/lib/transaksi-admin";
import { PilihOpsi } from "@/components/pilih-opsi";
import { PilihTanggal } from "@/components/pilih-tanggal";

export { labelMetode };

type Cari = Record<string, string | string[] | undefined>;

export const STATUS_TRX: Record<string, { label: string; kelas: string }> = {
  menunggu: { label: "Menunggu", kelas: "bg-kunyit-soft text-kunyit-tua" },
  lunas: { label: "Lunas", kelas: "bg-accent-soft text-accent-hover" },
  gagal: { label: "Gagal", kelas: "bg-danger-soft text-danger" },
  kedaluwarsa: { label: "Kedaluwarsa", kelas: "bg-subtle text-muted" },
  dibatalkan: { label: "Dibatalkan", kelas: "bg-subtle text-muted" },
  dikembalikan: { label: "Dikembalikan", kelas: "bg-subtle text-muted" },
};

export const rp = (n: number) => `Rp${angka(n)}`;

const WARNA_PAKET = ["#0a7a58", "#e5a41c", "#3a5ba6", "#bf3a21"];

export async function RingkasanTransaksi() {
  await requireStaf();
  const r = await ringkasanTransaksi();
  const selisih = r.bulanLalu > 0 ? Math.round(((r.bulanIni - r.bulanLalu) / r.bulanLalu) * 100) : null;
  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <KartuGrafik
          latar="kuning"
          judul="Bulan ini (WIB)"
          nilai={rupiahRingkas(r.bulanIni)}
          ket={
            <>
              {rp(r.bulanIni)} dari {angka(r.bulanIniN)} transaksi lunas
              {selisih !== null && (
                <span className={`t-lm mt-1 flex items-center gap-1 ${selisih >= 0 ? "text-accent-hover" : "text-danger"}`}>
                  {selisih >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden /> : <ArrowDownRight className="size-3.5" aria-hidden />}
                  {selisih >= 0 ? "+" : ""}
                  {selisih}% dari bulan lalu ({rp(r.bulanLalu)})
                </span>
              )}
            </>
          }
        />
        <KartuGrafik latar="putih" judul="Per paket (lunas)" kanan={<p className="t-ik text-muted">Total {rp(r.pendapatan)}</p>}>
          {r.perPaket.length === 0 ? (
            <p className="t-ik text-muted">Belum ada transaksi lunas.</p>
          ) : (
            <ul className="space-y-2.5 pt-3">
              {r.perPaket.map((p, i) => (
                <li key={p.nama_paket} className="flex items-center gap-3">
                  <span className="t-lk w-[92px] shrink-0 truncate">{p.nama_paket}</span>
                  <span aria-hidden className="h-3 min-w-0 flex-1 overflow-hidden rounded-md bg-subtle">
                    <span className="block h-full min-w-3 rounded-md" style={{ width: `${(p.total / Math.max(1, ...r.perPaket.map((x) => x.total))) * 100}%`, background: WARNA_PAKET[i % WARNA_PAKET.length] }} />
                  </span>
                  <span className="t-ik shrink-0 text-right tabular-nums sm:w-[136px]">
                    <b className="t-ln">{rp(p.total)}</b> <span className="text-muted">· {angka(p.n)}×</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </KartuGrafik>
      </div>
      <p className="t-in mt-4 text-muted">
        {angka(r.lunas)} transaksi lunas dari {angka(r.pembeli)} akun yang pernah membayar. {angka(r.menunggu)} tagihan belum dibayar dan belum kedaluwarsa.
      </p>
    </div>
  );
}

export async function DaftarTransaksi({ searchParams }: { searchParams: Promise<Cari> }) {
  await requireStaf();
  const sp = await searchParams;
  const opsi = opsiDariParam(sp);
  const [sb, sbId] = satu(sp.sebelum).split(".").map(Number);
  const sebelum = Number.isInteger(sb) && Number.isInteger(sbId) ? { dibuat: sb, id: sbId } : undefined;
  const [{ daftar, adaLagi }, jumlah, paket] = await Promise.all([cariTransaksi({ ...opsi, sebelum }), hitungTransaksi(opsi), daftarPaket({ semua: true, custom: true })]);
  const kini = sekarang();

  const param = (ubah: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const semua = { q: opsi.q || undefined, s: opsi.status === "semua" ? undefined : opsi.status, paket: satu(sp.paket) || undefined, dari: satu(sp.dari) || undefined, sampai: satu(sp.sampai) || undefined, ...ubah };
    for (const [k, v] of Object.entries(semua)) if (v) q.set(k, v);
    return q.toString();
  };
  const tautan = (ubah: Record<string, string | undefined>) => {
    const s = param(ubah);
    return s ? `/admin/transaksi?${s}` : "/admin/transaksi";
  };
  const adaSaring = !!(opsi.q || opsi.paketId || opsi.dari || opsi.sampai);

  return (
    <section aria-label="Riwayat transaksi" className="min-w-0">
      <JudulBagian
        judul="Riwayat transaksi"
        aksi={
          <a href={`/api/admin/transaksi?${param({ sebelum: undefined })}`} className="btn btn-ghost btn-kecil" download>
            <Download aria-hidden /> Ekspor CSV
          </a>
        }
      />
      <div className="space-y-3 pb-4">
        <nav aria-label="Saring status" className={kelasSegmen}>
          {FILTER_STATUS_TRX.map((f) => (
            <Link
              key={f.nilai}
              data-analitik={`Saring status: ${f.label}`}
              prefetch={false}
              href={tautan({ s: f.nilai === "semua" ? undefined : f.nilai, sebelum: undefined })}
              aria-current={opsi.status === f.nilai ? "page" : undefined}
              className={kelasButir(opsi.status === f.nilai)}
            >
              {f.label}
              <span className="tabular-nums">{angka(jumlah[f.nilai])}</span>
            </Link>
          ))}
        </nav>
        <form action="/admin/transaksi" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto]">
          {opsi.status !== "semua" && <input type="hidden" name="s" value={opsi.status} />}
          <label className="relative">
            <span className="sr-only">Cari transaksi</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-faint" aria-hidden />
            <input name="q" defaultValue={opsi.q} placeholder="ID pembelian, email, nama, atau ID pengguna" className="field pl-11!" />
          </label>
          <PilihOpsi
            name="paket"
            nilai={satu(sp.paket)}
            label="Paket"
            opsi={[{ id: "", label: "Semua paket" }, ...paket.map((p) => ({ id: String(p.id), label: p.nama, lencana: p.aktif ? undefined : "nonaktif" }))]}
          />
          <PilihTanggal name="dari" nilai={satu(sp.dari)} label="Dari tanggal" placeholder="Dari tanggal" />
          <PilihTanggal name="sampai" nilai={satu(sp.sampai)} label="Sampai tanggal" placeholder="Sampai tanggal" />
          <div className="flex gap-2.5 sm:col-span-2 lg:col-span-1">
            <button type="submit" className="btn btn-primary flex-1 lg:flex-none">
              Terapkan
            </button>
            {adaSaring && (
              <Link prefetch={false} href={opsi.status === "semua" ? "/admin/transaksi" : `/admin/transaksi?s=${opsi.status}`} className="btn btn-ghost">
                Reset
              </Link>
            )}
          </div>
        </form>
      </div>

      {daftar.length === 0 ? (
        <p className="t-in border-y border-line py-7 text-muted">{adaSaring || opsi.status !== "semua" ? "Tidak ada transaksi yang cocok dengan saringan ini." : "Belum ada transaksi."}</p>
      ) : (
        <>
          {/* HP: daftar baris per transaksi. */}
          <ul data-analitik-privat className="border-t border-line lg:hidden">
            {daftar.map((t) => (
              <li key={t.id} className="border-b border-line py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <LinkNiat href={`/admin/pengguna/${t.user_id}`} data-analitik="Buka pengguna" className="t-lb block truncate hover:underline">
                      {t.nama_user || t.email}
                    </LinkNiat>
                    <LinkNiat href={`/admin/transaksi/${encodeURIComponent(t.order_id)}`} data-analitik="Buka transaksi" className="t-im block truncate font-mono text-muted underline">
                      {t.order_id}
                    </LinkNiat>
                  </div>
                  <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${STATUS_TRX[t.status]?.kelas ?? ""}`}>{STATUS_TRX[t.status]?.label ?? t.status}</span>
                </div>
                <div className="t-ik mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <LencanaPaket tingkat={tingkatPaket(t.kode_paket, t.nama_paket)} nama={t.nama_paket} ukuran="sm" />
                  <b className="t-lk tabular-nums">{rp(t.jumlah)}</b>
                  <span className="text-muted">{labelMetode(t)}</span>
                  <span className="text-muted">{waktuSingkatWib(t.dibuat, kini)}</span>
                </div>
              </li>
            ))}
          </ul>
          <table className="hidden w-full table-fixed text-left lg:table">
            <thead className="t-ik border-b border-line text-muted">
              <tr>
                <th className="w-[23%] py-2 pr-3 font-normal">Pengguna</th>
                <th className="w-[22%] py-2 pr-3 font-normal">ID pembelian</th>
                <th className="w-[19%] py-2 pr-3 font-normal">Paket</th>
                <th className="w-[11%] py-2 pr-3 font-normal">Jumlah</th>
                <th className="w-[17%] py-2 pr-3 font-normal">Status</th>
                <th className="w-[92px] py-2">
                  <span className="sr-only">Detail</span>
                </th>
              </tr>
            </thead>
            <tbody data-analitik-privat>
              {daftar.map((t) => (
                <tr key={t.id} className="h-[76px] border-b border-line">
                  <td className="py-3 pr-3">
                    <LinkNiat href={`/admin/pengguna/${t.user_id}`} data-analitik="Buka pengguna" className="t-ln block truncate hover:underline">
                      {t.nama_user || "(tanpa nama)"}
                    </LinkNiat>
                    <span className="t-ik block truncate text-muted">{t.email}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="flex items-center gap-1">
                      <LinkNiat href={`/admin/transaksi/${encodeURIComponent(t.order_id)}`} data-analitik="Buka transaksi" title={t.order_id} className="t-im min-w-0 truncate font-mono hover:underline">
                        {t.order_id}
                      </LinkNiat>
                      <TombolSalin teks={t.order_id} />
                    </span>
                    <span className="t-im block text-muted">
                      #{t.id} · {waktuSingkatWib(t.dibuat, kini)}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <LencanaPaket tingkat={tingkatPaket(t.kode_paket, t.nama_paket)} nama={t.nama_paket} ukuran="sm" />
                    {t.langganan_mulai && t.langganan_sampai && (
                      <span className="t-im mt-1 block text-muted">
                        {tanggal(t.langganan_mulai)} – {tanggal(t.langganan_sampai)}
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <span className="t-ln block tabular-nums">{rp(t.jumlah)}</span>
                    <span className="t-im block text-muted">{labelMetode(t)}</span>
                    {t.catatan && <span className="t-im block truncate text-muted" title={t.catatan}>{t.catatan}</span>}
                  </td>
                  <td className="py-3 pr-3">
                    <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 whitespace-nowrap ${STATUS_TRX[t.status]?.kelas ?? ""}`}>{STATUS_TRX[t.status]?.label ?? t.status}</span>
                    <span className="t-im mt-1 block text-muted">{t.dibayar ? `Dibayar ${waktuSingkatWib(t.dibayar, kini)}` : t.status === "menunggu" && t.kedaluwarsa ? `Batas ${waktuSingkatWib(t.kedaluwarsa, kini)}` : "—"}</span>
                  </td>
                  <td className="py-3 text-right">
                    <LinkNiat href={`/admin/transaksi/${encodeURIComponent(t.order_id)}`} data-analitik="Detail transaksi" aria-label={`Detail ${t.order_id}`} className="btn btn-ghost btn-kecil">
                      Detail
                    </LinkNiat>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
        <p className="t-ik text-muted">
          Menampilkan <b className="t-lk text-fg tabular-nums">{angka(daftar.length)}</b> dari <b className="t-lk text-fg tabular-nums">{angka(jumlah[opsi.status])}</b> transaksi
          {opsi.q ? ` yang cocok dengan "${opsi.q}"` : ""} · lunas di saringan ini: <b className="t-lk text-fg tabular-nums">{rp(jumlah.nominal)}</b>
        </p>
        {(adaLagi || sebelum) && (
          <div className="flex gap-2">
            <Link prefetch={false} href={tautan({ sebelum: undefined })} className="btn btn-ghost btn-kecil">
              Ke awal
            </Link>
            {adaLagi && (
              <Link prefetch={false} href={tautan({ sebelum: `${daftar[daftar.length - 1].dibuat}.${daftar[daftar.length - 1].id}` })} className="btn btn-ghost btn-kecil">
                Berikutnya
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
