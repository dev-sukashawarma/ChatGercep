import { Suspense } from "react";
import { BannerGagalBayar } from "@/components/banner-akun";
import type { Metadata } from "next";
import Link from "@/components/link";
import { ArrowRight, Check } from "@/components/ikon";
import { JudulBagian, KepalaHalaman } from "@/components/pola";
import { KartuLangganan } from "@/components/kartu-langganan";
import { angka, tanggal, uang, UMUR_HISTORI_HARI } from "@/lib/format";
import { labelKanal, ringkasKanal } from "@/lib/harga";
import type { T } from "@/lib/bahasa";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { kursUsd } from "@/lib/kurs";
import { METODE_MANUAL, ORDER_TAMPIL, daftarPaket, hakAkun, riwayatTransaksi } from "@/lib/langganan";
import { tingkatPaket } from "@/lib/tingkat-paket";
import { LencanaPaket } from "@/components/lencana-paket";
import { TombolSalin } from "@/components/tombol-salin";
import { kanalAktif, pembayaranAktif } from "@/lib/gateway";
import { customTampil, idPaketCustom, paketCustom, tautanCustom } from "@/lib/paket-custom";
import { KartuCustom, TombolWaCustom } from "@/components/kartu-custom";
import { requireUser } from "@/lib/session";
import { cekJaminan, modeRefundAkun } from "@/lib/jaminan";
import { namaBankTampil } from "@/lib/afiliasi-def";
import { JAMINAN_MAKS_PAKAI_PERSEN, syaratJaminan, teksProsesRefund, MASA_ID, MASA_EN_ADJ } from "@/lib/jaminan-def";
import { sekarang } from "@/lib/db";
import { FormJaminan } from "./jaminan";
import { MEREK } from "@/lib/merek";
import { staf } from "@/lib/peran";
import { pengaturanVoucher, voucherBelumDiklaimEmail } from "@/lib/voucher";
import { KotakKlaimVoucher } from "@/components/klaim-voucher";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await teksHalaman();
  return { title: `${t("Langganan", "Subscription")} · ${MEREK}` };
}

const STATUS = (t: T): Record<string, { label: string; kelas: string }> => ({
  menunggu: { label: t("Menunggu pembayaran", "Awaiting payment"), kelas: "bg-kunyit-soft text-kunyit-tua" },
  lunas: { label: t("Lunas", "Paid"), kelas: "bg-accent-soft text-accent-hover" },
  gagal: { label: t("Gagal", "Failed"), kelas: "bg-danger-soft text-danger" },
  kedaluwarsa: { label: t("Kedaluwarsa", "Expired"), kelas: "bg-subtle text-muted" },
  dibatalkan: { label: t("Dibatalkan", "Cancelled"), kelas: "bg-subtle text-muted" },
  dikembalikan: { label: t("Dikembalikan", "Refunded"), kelas: "bg-subtle text-muted" },
});

/** Nama metode pembayaran manual (dicatat admin) dalam bahasa Inggris; versi Indonesia memakai METODE_MANUAL. */
const METODE_MANUAL_EN: Record<keyof typeof METODE_MANUAL, string> = {
  manual_transfer: "Bank transfer",
  manual_qris: "QRIS / e-wallet",
  manual_tunai: "Cash",
  manual_lainnya: "Other",
  kompensasi: "Free / compensation",
};

export default async function HalamanLangganan() {
  const { t } = await teksHalaman();
  return (
    <div className="flex flex-col gap-8 [&>header]:mb-0">
      <KepalaHalaman judul={t("Langganan", "Subscription")} teks={t("Paket aktif, sisa kuota balasan AI, dan pembayaran.", "Your active plan, remaining AI reply quota, and payments.")} />
      <Suspense fallback={null}>
        <BannerGagalBayar />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="h-52 animate-denyut rounded-[20px] bg-subtle" />}>
        <KartuLangganan />
      </Suspense>
      <Suspense fallback={null}>
        <BagianVoucher />
      </Suspense>
      <Suspense fallback={null}>
        <Jaminan />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-80 animate-denyut rounded-[20px] bg-subtle" />)}</div>}>
        <Paket />
      </Suspense>
      <Suspense fallback={<div aria-hidden className="order-2 h-48 animate-denyut rounded-[20px] bg-subtle" />}>
        <Riwayat />
      </Suspense>
    </div>
  );
}

/**
 * Kotak klaim voucher Panduan Produk Digital / Promo, termasuk deteksi 1-klik otomatis berdasarkan email akun.
 */
async function BagianVoucher() {
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const [cfg, voucherEmail] = await Promise.all([pengaturanVoucher(), voucherBelumDiklaimEmail(user.email)]);
  if (!cfg.aktif) return null;
  return <KotakKlaimVoucher voucherEmail={voucherEmail} />;
}

/**
 * Kartu jaminan uang kembali untuk pembayaran pertama: tampil selama masa jaminan (atau bila sudah pernah diajukan).
 * Syarat dihitung di server (jaminan.ts); di luar masa jaminan dan tanpa pengajuan, kartu tidak tampil sama sekali.
 */
async function Jaminan() {
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  if (staf(user.peran)) return null;
  const [j, mode] = await Promise.all([cekJaminan(user.id), modeRefundAkun(user.id)]);
  if (!j || (!j.pengajuan && sekarang() > j.sampai)) return null;
  const rp = uang(j.jumlah, b);
  const p = j.pengajuan;
  const selesai = p?.status === "selesai";
  const tujuan = p?.tujuan ? `${namaBankTampil(p.tujuan.bank)} ${p.tujuan.nomor} a.n. ${p.tujuan.nama}` : null;
  return (
    <section aria-labelledby="judul-jaminan" className="order-3">
      <JudulBagian id="judul-jaminan" className="pb-2" judul={selesai ? t("Dana sudah dikembalikan", "Money refunded") : t(`Jaminan uang kembali ${MASA_ID}`, `${MASA_EN_ADJ} money-back guarantee`)} />
      {selesai ? (
        <p className="t-in max-w-2xl text-muted">
          {p.cara === "manual"
            ? t(
                `${rp} dari pembelian ${j.orderId} sudah ditransfer kembali${tujuan ? ` ke ${tujuan}` : ""} pada ${tanggal(p.selesai ?? p.dibuat, b)}.`,
                `${rp} from purchase ${j.orderId} was transferred back${tujuan ? ` to ${tujuan}` : ""} on ${tanggal(p.selesai ?? p.dibuat, b)}.`,
              )
            : t(
                `${rp} dari pembelian ${j.orderId} dikembalikan ke metode bayar asal pada ${tanggal(p.selesai ?? p.dibuat, b)}. GoPay biasanya masuk dalam 1×24 jam; QRIS dari aplikasi lain bisa sampai 15–20 hari kerja.`,
                `${rp} from purchase ${j.orderId} was refunded to the original payment method on ${tanggal(p.selesai ?? p.dibuat, b)}. GoPay usually arrives within 24 hours; QRIS from other apps can take up to 15–20 business days.`,
              )}
        </p>
      ) : p?.status === "menunggu" || p?.status === "diproses" ? (
        <p className="t-in max-w-2xl text-muted">
          {p.cara === "manual"
            ? t(
                `Pengajuan diterima pada ${tanggal(p.dibuat, b)}. Admin akan mentransfer ${rp}${tujuan ? ` ke ${tujuan}` : ""} dalam ${teksProsesRefund(t)}, lalu Anda dapat notifikasi. Paket tetap aktif sampai dana ditransfer.`,
                `Request received on ${tanggal(p.dibuat, b)}. The admin will transfer ${rp}${tujuan ? ` to ${tujuan}` : ""} within ${teksProsesRefund(t)} and you'll be notified. Your plan stays active until then.`,
              )
            : t("Pengembalian dana sedang diproses Midtrans. Halaman ini diperbarui begitu selesai.", "Midtrans is processing your refund. This page updates once it's done.")}
        </p>
      ) : p?.status === "ditolak" ? (
        <p className="t-in max-w-2xl text-muted">
          {t(`Pengajuan uang kembali ditolak admin${p.catatan ? `: ${p.catatan}` : "."} Paket Anda tetap aktif.`, `The refund request was declined by the admin${p.catatan ? `: ${p.catatan}` : "."} Your plan stays active.`)}
        </p>
      ) : (
        <>
          <p className="t-in max-w-2xl text-muted">
            {t(
              `Kurang cocok? Pembayaran pertama ${rp} bisa diminta kembali penuh sampai ${tanggal(j.sampai, b)}, selama balasan AI yang terpakai paling banyak ${angka(j.batasPakai)} (${JAMINAN_MAKS_PAKAI_PERSEN}% kuota). Terpakai sekarang: ${angka(j.terpakai)}.`,
              `Not a fit? Your first payment of ${rp} can be fully refunded until ${tanggal(j.sampai, b)}, as long as you've used at most ${angka(j.batasPakai, b)} AI replies (${JAMINAN_MAKS_PAKAI_PERSEN}% of the quota). Used so far: ${angka(j.terpakai, b)}.`,
            )}
          </p>
          {p?.status === "gagal" && (
            <p className="t-ik mt-2 text-warning">
              {t("Percobaan sebelumnya belum diproses Midtrans. Admin sudah diberi tahu; Anda juga bisa mencoba lagi.", "The previous attempt wasn't processed by Midtrans. The admin has been notified; you can also try again.")}
            </p>
          )}
          {j.boleh ? (
            <div className="mt-4">
              <FormJaminan jumlah={rp} mode={mode} kanal={j.kanal} />
            </div>
          ) : (
            j.alasan && <p className="t-lk mt-2">{b === "en" ? j.alasan.en : j.alasan.id}</p>
          )}
          <details className="group mt-4 border-y border-line py-3">
            <summary className="t-lk cursor-pointer marker:text-muted">{t("Syarat & ketentuan garansi", "Guarantee terms")}</summary>
            <ol className="t-ik mt-2 max-w-2xl list-decimal space-y-1 pl-5 text-muted">
              {syaratJaminan(t).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </details>
        </>
      )}
    </section>
  );
}

/** Ke halaman checkout kita sendiri (pilih metode -> instruksi bayar). Tautan biasa: tanpa JavaScript tambahan. */
function TombolBayar({ paketId, label, nonaktif, utama = true }: { paketId: number; label: string; nonaktif: boolean; utama?: boolean }) {
  const kelas = `btn w-full ${utama ? "btn-primary" : "btn-ghost"}`;
  return nonaktif ? (
    <button type="button" disabled className={kelas}>
      {label}
    </button>
  ) : (
    <Link href={`/langganan/bayar/${paketId}`} className={kelas}>
      {label} <ArrowRight aria-hidden />
    </Link>
  );
}

async function Paket() {
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  const [paket, k, hak, custom, idCustom, kanal, kurs] = await Promise.all([
    daftarPaket(),
    pembayaranAktif(),
    hakAkun(user),
    paketCustom(),
    idPaketCustom(),
    kanalAktif(),
    b === "en" ? kursUsd() : Promise.resolve(undefined),
  ]);
  const caraBayar = k ? ringkasKanal(kanal, b) : "";
  const dijual = paket.filter((p) => p.harga > 0);
  const adaCustom = customTampil(custom) && (custom.aksi === "wa" || idCustom !== null);
  if (!dijual.length && !adaCustom) return null;
  return (
    <section aria-labelledby="judul-paket">
      <JudulBagian id="judul-paket" judul={t("Pilih paket", "Choose a plan")} />
      {!k && <p className="t-ik mb-3 text-warning">{t("Pembayaran online belum diaktifkan admin.", "Online payment has not been enabled by the admin yet.")}</p>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {dijual.map((p) => (
          <article key={p.id} className={`flex flex-col rounded-[20px] ${p.unggulan ? "bg-accent-soft px-[22px] py-5" : "border-[1.5px] border-line bg-surface px-[20.5px] py-[18.5px]"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="t-g">{p.nama}</h3>
              {p.unggulan && <span className="t-lm inline-flex h-7 items-center rounded-lg bg-surface px-2.5 text-accent-hover">{t("Paling banyak dipilih", "Most popular")}</span>}
            </div>
            {p.deskripsi && <p className="t-ik mt-1 text-muted">{p.deskripsi}</p>}
            <p className="t-ab mt-4 whitespace-nowrap tabular-nums">{uang(p.harga, b, kurs)}</p>
            <p className="t-ik mt-1 text-muted">/ {t(`${p.durasi_hari} hari`, `${p.durasi_hari} ${p.durasi_hari === 1 ? "day" : "days"}`)}</p>
            <ul className="t-ik mt-4 flex-1 space-y-2">
              {[
                t(`${angka(p.kuota_nomor)} nomor WhatsApp`, `${angka(p.kuota_nomor, b)} WhatsApp ${p.kuota_nomor === 1 ? "number" : "numbers"}`),
                t(`${angka(p.kuota_balasan)} balasan AI`, `${angka(p.kuota_balasan, b)} AI ${p.kuota_balasan === 1 ? "reply" : "replies"}`),
                t("Informasi Usaha & belajar dari balasan Anda", "Business Info & learns from your replies"),
                t(`Histori percakapan ${UMUR_HISTORI_HARI} hari`, `${UMUR_HISTORI_HARI}-day chat history`),
              ].map((x) => (
                <li key={x} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden /> {x}
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <TombolBayar paketId={p.id} label={hak.paket === p.nama ? t("Perpanjang", "Renew") : t("Pilih paket", "Choose plan")} nonaktif={!k} utama={p.unggulan || hak.paket === p.nama} />
            </div>
          </article>
        ))}
        {adaCustom && (
          <KartuCustom
            p={custom}
            varian="app"
            b={b}
            kurs={kurs}
            aksi={
              custom.aksi === "bayar" && idCustom !== null ? (
                <TombolBayar paketId={idCustom} label={hak.paket === custom.nama ? t("Perpanjang", "Renew") : custom.tombol} nonaktif={!k} />
              ) : (
                <TombolWaCustom href={tautanCustom(custom, t(`Email akun: ${user.email}`, `Account email: ${user.email}`))} label={custom.tombol} />
              )
            }
          />
        )}
      </div>
      <p className="t-ik mt-3 text-muted">
        {caraBayar && t(`Bayar lewat ${caraBayar}. `, `Pay with ${caraBayar}. `)}
        {t(
          "Perpanjang paket yang sama = masa & kuota ditambahkan. Ganti paket = paket baru mulai hari itu.",
          "Renewing the same plan adds the time & quota to what you have. Switching plans starts the new plan that day.",
        )}
        {b === "en" && " Prices in USD are approximate; payment is charged in Indonesian rupiah (IDR)."}
      </p>
    </section>
  );
}

async function Riwayat() {
  const [user, { b, t }] = await Promise.all([requireUser(), teksHalaman()]);
  const [daftar, kurs] = await Promise.all([riwayatTransaksi({ userId: user.id, batas: 20 }), b === "en" ? kursUsd() : Promise.resolve(undefined)]);
  if (!daftar.length) return null;
  const status = STATUS(t);
  const metode = (x: (typeof daftar)[number]) =>
    x.kanal
      ? labelKanal(x.kanal, b)
      : x.metode === "voucher"
        ? t("Voucher Panduan", "Guide Voucher")
        : x.metode
          ? x.metode in METODE_MANUAL
            ? (b === "en" ? METODE_MANUAL_EN : METODE_MANUAL)[x.metode as keyof typeof METODE_MANUAL]
            : x.metode.replace(/_/g, " ")
          : "—";
  return (
    <section className="order-2">
      <JudulBagian
        judul={t("Riwayat pembayaran", "Payment history")}
        teks={t(
          "Sebutkan ID pembelian saat menghubungi admin soal pembayaran, supaya transaksinya langsung ketemu.",
          "Mention the purchase ID when you contact the admin about a payment, so it can be found right away.",
        )}
      />
      <ul data-analitik-privat>
        {daftar.map((x) => {
          const st = status[x.status];
          const bisaDibuka = ORDER_TAMPIL.test(x.order_id);
          return (
            <li key={x.id} className="flex min-h-20 flex-col gap-3 border-b border-line py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="t-lb tabular-nums">{uang(x.jumlah, b, kurs)}</span>
                  <LencanaPaket tingkat={tingkatPaket(x.kode_paket, x.nama_paket)} nama={x.nama_paket} ukuran="sm" />
                </p>
                <p className="t-ik text-muted">
                  {t("Metode", "Method")}: {metode(x)} · {t("Dibuat", "Created")}: {tanggal(x.dibuat, b)} · {t("Dibayar", "Paid")}: {x.dibayar ? tanggal(x.dibayar, b) : "-"}
                </p>
                <p className="t-im flex min-w-0 items-center gap-0.5 text-muted">
                  <span className="shrink-0">{t("ID pembelian", "Purchase ID")}:&nbsp;</span>
                  <span className="truncate font-mono">{x.order_id}</span>
                  <TombolSalin teks={x.order_id} label={t(`Salin ID pembelian ${x.order_id}`, `Copy purchase ID ${x.order_id}`)} />
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${st?.kelas ?? ""}`}>{st?.label ?? x.status}</span>
                {bisaDibuka &&
                  (x.status === "menunggu" && (x.kanal || x.redirect_url) ? (
                    <Link href={`/langganan/tagihan/${encodeURIComponent(x.order_id)}`} data-analitik="Riwayat: lanjutkan bayar" className="btn btn-primary btn-kecil">
                      {t("Lanjutkan bayar", "Continue payment")}
                    </Link>
                  ) : (
                    <Link href={`/langganan/tagihan/${encodeURIComponent(x.order_id)}`} data-analitik="Riwayat: lihat detail pembayaran" className="btn btn-ghost btn-kecil">
                      {t("Lihat detail pembayaran", "View payment details")}
                    </Link>
                  ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
