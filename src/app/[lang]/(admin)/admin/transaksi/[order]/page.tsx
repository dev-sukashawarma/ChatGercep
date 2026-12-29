import { Suspense } from "react";
import Link from "next/link";
import { sekarang } from "@/lib/db";
import { notFound } from "next/navigation";
import { ExternalLink } from "@/components/ikon";
import { Avatar, JudulBagian, KepalaHalaman } from "@/components/pola";
import { LencanaPaket } from "@/components/lencana-paket";
import { TombolSalin } from "@/components/tombol-salin";
import { angka, jamWib, tanggal, waktuSingkatWib } from "@/lib/format";
import { requireStaf } from "@/lib/session";
import { tingkatPaket } from "@/lib/tingkat-paket";
import { detailTransaksi } from "@/lib/transaksi-admin";
import { STATUS_TRX, labelMetode, rp } from "../bagian-transaksi";
import { labelGateway } from "@/lib/gateway-def";
import { BarisRefund } from "../pengembalian";
import { pengembalianTransaksi } from "@/lib/jaminan";

export default function HalamanDetailTransaksi(props: PageProps<"/[lang]/admin/transaksi/[order]">) {
  return (
    <div>
      <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-santan" />}>
        <Isi params={props.params} />
      </Suspense>
    </div>
  );
}

const waktuLengkap = (d: number) => `${tanggal(d)}, ${jamWib(d)} WIB`;

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4">
      <dt className="t-ik text-muted">{label}</dt>
      <dd className="t-in min-w-0 break-words">{children}</dd>
    </div>
  );
}

async function Isi({ params }: { params: Promise<{ order: string }> }) {
  await requireStaf();
  const order = decodeURIComponent((await params).order).slice(0, 80);
  const t = await detailTransaksi(order);
  if (!t) notFound();
  const refund = await pengembalianTransaksi(t.id);
  const st = STATUS_TRX[t.status];
  const tingkat = tingkatPaket(t.kode_paket, t.nama_paket);
  const kini = sekarang();

  // Jejak waktu: dibuat -> dibayar / kedaluwarsa -> masa aktif paket.
  const jejak: { label: string; waktu: number; nada: "netral" | "baik" | "buruk" }[] = [{ label: "Tagihan dibuat", waktu: t.dibuat, nada: "netral" }];
  if (t.dibayar) jejak.push({ label: t.status === "dikembalikan" ? "Dibayar (kemudian dikembalikan)" : "Pembayaran diterima", waktu: t.dibayar, nada: "baik" });
  if (refund?.selesai) jejak.push({ label: "Dana dikembalikan", waktu: refund.selesai, nada: "buruk" });
  if (!t.dibayar && t.kedaluwarsa) jejak.push({ label: t.status === "menunggu" ? "Batas pembayaran" : "Kedaluwarsa", waktu: t.kedaluwarsa, nada: t.status === "menunggu" ? "netral" : "buruk" });
  if (t.langganan_mulai) jejak.push({ label: "Paket aktif mulai", waktu: t.langganan_mulai, nada: "baik" });
  if (t.langganan_sampai) jejak.push({ label: t.langganan_sampai > kini ? "Paket aktif sampai" : "Paket berakhir", waktu: t.langganan_sampai, nada: t.langganan_sampai > kini ? "baik" : "netral" });
  jejak.sort((a, b) => a.waktu - b.waktu);

  const bagian = "pb-1";
  return (
    <div>
      <KepalaHalaman
        judul={<span className="tabular-nums">{rp(t.jumlah)}</span>}
        teks={
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${st?.kelas ?? ""}`}>{st?.label ?? t.status}</span>
            <span>ID pembelian</span>
            <span className="t-ln min-w-0 font-mono break-all text-fg">{t.order_id}</span>
            <TombolSalin teks={t.order_id} className="max-sm:size-9!" />
            <span>Nomor internal #{t.id}</span>
          </span>
        }
      />
      <div className="grid grid-cols-1 items-start gap-10 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-10">
          <section>
            <JudulBagian judul="Rincian pembelian" className={bagian} />
            <dl data-analitik-privat className="divide-y divide-line border-b border-line">
              <Baris label="Paket">
                <span className="flex flex-wrap items-center gap-2">
                  <LencanaPaket tingkat={tingkat} nama={t.nama_paket} />
                  {!t.paket_id && <span className="t-ik text-muted">(isi khusus / paket sudah dihapus)</span>}
                </span>
              </Baris>
              <Baris label="Jumlah dibayar">{rp(t.jumlah)}</Baris>
              <Baris label="Metode pembayaran">{labelMetode(t)}</Baris>
              {t.kanal && <Baris label="Payment gateway">{labelGateway(t.gateway)}</Baris>}
              {t.metode && t.kanal && <Baris label={`Metode menurut ${labelGateway(t.gateway)}`}>{t.metode.replace(/_/g, " ")}</Baris>}
              {t.bayar?.va && <Baris label="Nomor virtual account">{t.bayar.va}</Baris>}
              <Baris label="Dibuat">{waktuLengkap(t.dibuat)}</Baris>
              <Baris label="Dibayar">{t.dibayar ? waktuLengkap(t.dibayar) : "—"}</Baris>
              {t.kedaluwarsa && !t.dibayar && <Baris label="Batas bayar">{waktuLengkap(t.kedaluwarsa)}</Baris>}
              <Baris label="Masa aktif paket">
                {t.langganan_mulai && t.langganan_sampai ? (
                  <>
                    {tanggal(t.langganan_mulai)} – {tanggal(t.langganan_sampai)}
                    {t.kuota_balasan !== null && (
                      <span className="t-ik block text-muted">
                        {angka(t.kuota_nomor ?? 0)} nomor · {angka(t.kuota_balasan)} balasan AI
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-muted">{t.status === "lunas" ? "—" : "Belum aktif (belum lunas)"}</span>
                )}
              </Baris>
              {t.catatan && <Baris label="Catatan admin">{t.catatan}</Baris>}
              <Baris label="Komisi afiliasi">
                {t.komisi ? (
                  <>
                    {rp(t.komisi.nominal)}{" "}
                    <span className="text-muted">
                      ({t.komisi.komisi_jenis === "persen" ? `${t.komisi.komisi_acuan}%` : rp(t.komisi.komisi_acuan)}) untuk{" "}
                      <Link href={`/admin/pengguna/${t.komisi.afiliator_id}`} data-analitik="Buka pengguna" className="t-lk text-fg hover:underline">
                        {t.komisi.email}
                      </Link>
                    </span>
                  </>
                ) : (
                  <span className="text-muted">Tidak ada</span>
                )}
              </Baris>
            </dl>
          </section>

          {refund && (
            <section aria-labelledby="judul-refund">
              <JudulBagian id="judul-refund" judul="Pengembalian dana" />
              <BarisRefund r={refund} tautan={false} />
            </section>
          )}

          <section>
            <JudulBagian judul="Jejak waktu" />
            <ol className="ml-1.5 space-y-4 border-l border-line pl-5">
              {jejak.map((j) => (
                <li key={`${j.label}-${j.waktu}`} className="relative">
                  <span aria-hidden className={`absolute top-1 -left-[26px] size-2.5 rounded-full ring-4 ring-surface ${j.nada === "baik" ? "bg-accent" : j.nada === "buruk" ? "bg-danger" : "bg-line-strong"}`} />
                  <p className="t-ln">{j.label}</p>
                  <p className="t-ik text-muted">{waktuLengkap(j.waktu)}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="space-y-10">
          <section data-analitik-privat>
            <JudulBagian judul="Pembeli" />
            <div className="flex items-center gap-3 border-y border-line py-3.5">
              <Avatar nama={t.nama_user || t.email} />
              <div className="min-w-0">
                <p className="t-lb truncate">{t.nama_user || "(tanpa nama)"}</p>
                <p className="t-ik truncate text-muted">{t.email}</p>
                <p className="t-im text-muted">ID pengguna {t.user_id}</p>
              </div>
            </div>
            <Link href={`/admin/pengguna/${t.user_id}`} data-analitik="Kelola pengguna" className="btn btn-ghost mt-4">
              Kelola pengguna <ExternalLink aria-hidden />
            </Link>
          </section>
          {t.lain.length > 0 && (
            <section>
              <JudulBagian judul="Transaksi lain pengguna ini" />
              <ul data-analitik-privat className="border-t border-line">
                {t.lain.map((x) => (
                  <li key={x.order_id} className="border-b border-line">
                    <Link href={`/admin/transaksi/${encodeURIComponent(x.order_id)}`} data-analitik="Buka transaksi" className="flex min-h-20 items-center justify-between gap-3 py-3 hover:underline">
                      <span className="min-w-0">
                        <span className="t-lm block truncate font-mono">{x.order_id}</span>
                        <span className="t-ik block text-muted">
                          {x.nama_paket} · {rp(x.jumlah)} · {waktuSingkatWib(x.dibuat, kini)}
                        </span>
                      </span>
                      <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${STATUS_TRX[x.status]?.kelas ?? ""}`}>{STATUS_TRX[x.status]?.label ?? x.status}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/admin/transaksi?q=${t.user_id}`} className="t-lk mt-3 inline-block text-accent hover:underline">
                Lihat semua transaksi pengguna ini
              </Link>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
