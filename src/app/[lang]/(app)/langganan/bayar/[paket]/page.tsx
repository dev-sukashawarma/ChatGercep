import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "@/components/link";
import { KepalaHalaman } from "@/components/pola";
import { ArrowLeft, ArrowRight, Check, Clock } from "@/components/ikon";
import { angka, uang, UMUR_HISTORI_HARI } from "@/lib/format";
import { labelKanal } from "@/lib/harga";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { kursUsd } from "@/lib/kurs";
import { hakAkun, paketById, tagihanMenunggu, teleponPembeli } from "@/lib/langganan";
import { penyediaKanal } from "@/lib/gateway";
import type { KanalBayar } from "@/lib/harga";
import { MEREK } from "@/lib/merek";
import { requireUser } from "@/lib/session";
import { sudahPernahBayar } from "@/lib/jaminan";
import { PilihMetode } from "./pilih-metode";
import { staf } from "@/lib/peran";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Pembayaran", "Payment")} · ${MEREK}` };
}

/** Checkout paket: ringkasan + pilihan kanal pembayaran (Midtrans / iPaymu menurut mode admin, di halaman kita sendiri). */
export default async function HalamanBayar(props: PageProps<"/[lang]/langganan/bayar/[paket]">) {
  return (
    <div>
      <Suspense fallback={<div aria-hidden className="grid gap-5 lg:grid-cols-[1fr_20rem]"><div className="h-[30rem] animate-denyut rounded-[20px] bg-subtle" /><div className="h-64 animate-denyut rounded-[20px] bg-subtle" /></div>}>
        <Isi params={props.params} />
      </Suspense>
    </div>
  );
}

async function Isi({ params }: { params: Promise<{ paket: string }> }) {
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  const id = Number((await params).paket);
  const [p, penyedia, kurs] = await Promise.all([
    Number.isInteger(id) && id > 0 ? paketById(id) : undefined,
    penyediaKanal(),
    b === "en" ? kursUsd() : Promise.resolve(undefined),
  ]);
  if (!p || !p.aktif || p.harga < 1) {
    return (
      <section className="mx-auto max-w-xl py-10 text-center">
        <h1 className="t-g">{t("Paket tidak tersedia", "Plan not available")}</h1>
        <p className="t-in mt-1 text-muted">{t("Paket ini sudah tidak dijual. Silakan pilih paket lain.", "This plan is no longer offered. Please choose another plan.")}</p>
        <Link href="/langganan" className="btn btn-primary mt-5">
          {t("Pilih paket", "Choose a plan")} <ArrowRight aria-hidden />
        </Link>
      </section>
    );
  }
  const kanal = Object.keys(penyedia) as KanalBayar[];
  const k = kanal.length > 0;
  const [hak, lama, pernahBayar, pembeli] = await Promise.all([hakAkun(user), tagihanMenunggu(user.id, p.id), sudahPernahBayar(user.id), teleponPembeli(user.id)]);
  const perpanjang = hak.paket === p.nama;
  return (
    <>
      <KepalaHalaman
        judul={<span id="judul-metode">{t("Pilih metode pembayaran", "Choose a payment method")}</span>}
        teks={t("Tagihan dibuat setelah Anda memilih. Paket aktif otomatis begitu pembayaran diterima.", "The invoice is created once you choose. Your plan activates automatically as soon as payment is received.")}
        aksi={
          <Link href="/langganan" className="btn btn-ghost btn-kecil">
            <ArrowLeft aria-hidden /> {t("Langganan", "Subscription")}
          </Link>
        }
      />
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <aside className="rounded-[20px] bg-santan px-[22px] py-5 lg:sticky lg:top-6 lg:order-2" aria-labelledby="judul-ringkasan">
        <h2 id="judul-ringkasan" className="t-ln">
          {t("Ringkasan", "Summary")}
        </h2>
        <p className="t-g mt-3">
          {t(`Paket ${p.nama}`, `${p.nama} plan`)} {perpanjang && <span className="t-lk text-accent">· {t("Perpanjang", "Renewal")}</span>}
        </p>
        <p className="t-ik text-muted">{t(`${p.durasi_hari} hari`, `${p.durasi_hari} ${p.durasi_hari === 1 ? "day" : "days"}`)}</p>
        <ul className="t-ik mt-4 space-y-2">
          {[
            t(`${angka(p.kuota_nomor)} nomor WhatsApp`, `${angka(p.kuota_nomor, b)} WhatsApp ${p.kuota_nomor === 1 ? "number" : "numbers"}`),
            t(`${angka(p.kuota_balasan)} balasan AI`, `${angka(p.kuota_balasan, b)} AI ${p.kuota_balasan === 1 ? "reply" : "replies"}`),
            t(`Histori percakapan ${UMUR_HISTORI_HARI} hari`, `${UMUR_HISTORI_HARI}-day chat history`),
          ].map((x) => (
            <li key={x} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /> {x}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex items-baseline justify-between border-t border-line pt-4">
          <span className="t-ik text-muted">Total</span>
          <span className="t-h tabular-nums">{uang(p.harga, b, kurs)}</span>
        </div>
        {b === "en" && <p className="t-im mt-1 text-right text-muted tabular-nums">Billed as Rp{angka(p.harga, b)}</p>}
        <p className="t-im mt-2 text-muted">
          {perpanjang
            ? t("Masa aktif & kuota balasan ditambahkan ke paket yang sedang berjalan.", "The active period & reply quota are added to your current plan.")
            : hak.sampai
              ? t("Paket baru mulai hari ini menggantikan paket yang sedang aktif.", "The new plan starts today and replaces your current plan.")
              : t("Paket mulai aktif begitu pembayaran diterima.", "Your plan becomes active as soon as payment is received.")}
        </p>
      </aside>

      <section className="min-w-0 lg:order-1" aria-labelledby="judul-metode">
        {lama && (
          <Link
            href={`/langganan/tagihan/${encodeURIComponent(lama.order_id)}`}
            className="t-ik mb-5 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] bg-kunyit-soft px-5 py-4 text-kunyit-tua transition-opacity hover:opacity-90"
          >
            <Clock className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 basis-48">
              {b === "en" ? (
                <>
                  You still have an unpaid <strong className="t-lk">{labelKanal(lama.kanal, b)}</strong> invoice for this plan.
                </>
              ) : (
                <>
                  Anda masih punya tagihan <strong className="t-lk">{labelKanal(lama.kanal)}</strong> untuk paket ini yang belum dibayar.
                </>
              )}
            </span>
            <span className="t-lk ml-auto inline-flex shrink-0 items-center gap-1">
              {t("Lanjutkan", "Continue")} <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </Link>
        )}
        {k ? (
          <PilihMetode paketId={p.id} harga={p.harga} kanal={kanal} kurs={kurs} jaminan={!pernahBayar && !staf(user.peran)} penyedia={penyedia} telepon={pembeli.telepon} />
        ) : (
          <p className="t-in text-warning">{t("Pembayaran online belum diaktifkan admin.", "Online payment has not been enabled by the admin yet.")}</p>
        )}
      </section>
    </div>
    </>
  );
}
