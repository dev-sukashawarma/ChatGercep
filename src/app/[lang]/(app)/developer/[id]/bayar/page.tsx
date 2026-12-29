import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "@/components/ikon";
import Link from "@/components/link";
import { KepalaHalaman } from "@/components/pola";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { sekarang } from "@/lib/db";
import { HARI_PER_BAYAR, aplikasiMilikById, biayaEfektif, hargaEfektif, pengaturanApi } from "@/lib/developer-api";
import { angka, tanggal, uang } from "@/lib/format";
import { penyediaKanal } from "@/lib/gateway";
import type { KanalBayar } from "@/lib/harga";
import { kursUsd } from "@/lib/kurs";
import { MEREK } from "@/lib/merek";
import { teleponPembeli } from "@/lib/langganan";
import { modeMesin } from "@/lib/mode";
import { requireAksesApi } from "@/lib/session";
import { PilihMetode } from "../../../langganan/bayar/[paket]/pilih-metode";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Pembayaran", "Payment")} · Developer API · ${MEREK}` };
}

/** Checkout 30 hari aplikasi Developer API berbayar; memakai ulang pilihan kanal bayar halaman paket. */
export default async function HalamanBayarApi(props: { params: Promise<{ id: string }> }) {
  if (modeMesin()) notFound();
  return (
    <div>
      <Suspense fallback={<div aria-hidden className="grid gap-5 lg:grid-cols-[1fr_20rem]"><div className="h-[30rem] animate-denyut rounded-[20px] bg-subtle" /><div className="h-64 animate-denyut rounded-[20px] bg-subtle" /></div>}>
        <Isi params={props.params} />
      </Suspense>
    </div>
  );
}

async function Isi({ params }: { params: Promise<{ id: string }> }) {
  const [user, { b, t }] = await Promise.all([requireAksesApi(), teksHalaman()]);
  const id = Number((await params).id);
  const [pembeli, a, umum, penyedia, kurs] = await Promise.all([teleponPembeli(user.id), aplikasiMilikById(user.id, id), pengaturanApi(), penyediaKanal(), b === "en" ? kursUsd() : Promise.resolve(undefined)]);
  if (!a || a.mode === "sandbox") notFound(); // sandbox dikelola di kartu Sandbox / tab Sandbox
  const harga = hargaEfektif(a, umum);
  if (a.status !== "disetujui" || biayaEfektif(a, umum) !== "berbayar" || harga < 1000) {
    return (
      <section className="mx-auto max-w-xl py-10 text-center">
        <h1 className="t-g">{t("Tidak perlu dibayar", "No payment needed")}</h1>
        <p className="t-in mt-1 text-muted">{t("Aplikasi ini gratis atau belum disetujui.", "This application is free or not approved yet.")}</p>
        <Link href={`/developer/${a.id}`} className="btn btn-primary mt-5">
          {t("Kembali ke aplikasi", "Back to the application")} <ArrowRight aria-hidden />
        </Link>
      </section>
    );
  }
  const kini = sekarang();
  const mulai = Math.max(a.dibayar_sampai ?? 0, kini);
  const kanal = Object.keys(penyedia) as KanalBayar[];
  return (
    <>
      <KepalaHalaman
        judul={<span id="judul-metode">{t("Pilih metode pembayaran", "Choose a payment method")}</span>}
        teks={t("Tagihan dibuat setelah Anda memilih. Lisensi diperpanjang otomatis begitu pembayaran diterima.", "The invoice is created once you choose. Your license is renewed automatically as soon as payment is received.")}
        aksi={
          <Link href={`/developer`} className="btn btn-ghost btn-kecil">
            <ArrowLeft aria-hidden /> Developer API
          </Link>
        }
      />
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <aside className="rounded-[20px] bg-santan px-[22px] py-5 lg:sticky lg:top-6 lg:order-2" aria-labelledby="judul-ringkasan">
        <h2 id="judul-ringkasan" className="t-ln">
          {t("Ringkasan", "Summary")}
        </h2>
        <p className="t-g mt-3">Developer API · {a.nama}</p>
        <p className="t-ik text-muted">{t(`${HARI_PER_BAYAR} hari`, `${HARI_PER_BAYAR} days`)}</p>
        <ul className="t-ik mt-4 space-y-2">
          {[
            t("Lisensi mesin self-host diperpanjang", "Self-host engine license renewed"),
            t(`Aktif sampai ${tanggal(mulai + HARI_PER_BAYAR * 86_400)}`, `Active until ${tanggal(mulai + HARI_PER_BAYAR * 86_400, b)}`),
            t("Dikirim otomatis ke mesin Anda", "Sent to your engine automatically"),
          ].map((x) => (
            <li key={x} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /> {x}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex items-baseline justify-between border-t border-line pt-4">
          <span className="t-ik text-muted">Total</span>
          <span className="t-h tabular-nums">{uang(harga, b, kurs)}</span>
        </div>
        {b === "en" && <p className="t-im mt-1 text-right text-muted tabular-nums">Billed as Rp{angka(harga, b)}</p>}
      </aside>
      <section className="min-w-0 lg:order-1" aria-labelledby="judul-metode">
        {kanal.length ? (
          <PilihMetode paketId={0} aplikasiApi={a.id} harga={harga} kanal={kanal} kurs={kurs} penyedia={penyedia} telepon={pembeli.telepon} />
        ) : (
          <p className="t-in text-warning">{t("Pembayaran online belum diaktifkan admin.", "Online payment has not been enabled by the admin yet.")}</p>
        )}
      </section>
    </div>
    </>
  );
}
