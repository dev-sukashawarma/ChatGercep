"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Calendar, Check, CircleAlert, MessageSquare, Smartphone, Sparkles, Ticket } from "@/components/ikon";
import Link from "@/components/link";
import { Pemberitahuan } from "@/components/pola";
import { klaimVoucherAction } from "@/app/actions";
import { useBahasa } from "@/components/bahasa";
import { angka, tanggal } from "@/lib/format";
import { type VoucherTersedia, normalisasiKodeVoucher } from "@/lib/voucher-def";

interface Props {
  voucherEmail?: VoucherTersedia[];
  ringkas?: boolean;
}

export function KotakKlaimVoucher({ voucherEmail = [], ringkas = false }: Props) {
  const { b, t } = useBahasa();
  const router = useRouter();
  const searchParams = useSearchParams();
  const voucherDariUrl = normalisasiKodeVoucher(searchParams.get("voucher") ?? "");

  const [kode, setKode] = useState(voucherDariUrl);
  const [terbukaInput, setTerbukaInput] = useState(!ringkas || Boolean(voucherDariUrl));
  const [sedangKlaim, mulaiTransisi] = useTransition();
  const [kodeSedangDiklaim, setKodeSedangDiklaim] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [sukses, setSukses] = useState<{
    kode: string;
    nama_paket: string;
    sampai: number;
    kuota_nomor: number;
    kuota_balasan: number;
    tambahan_balasan: number;
    durasi_hari: number;
    diperpanjang: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      sessionStorage.removeItem("cg_lanjut");
    } catch {}
  }, []);

  function jalankanKlaim(targetKode: string) {
    const bersih = normalisasiKodeVoucher(targetKode);
    if (!bersih) {
      setGalat(t("Masukkan kode voucher terlebih dahulu.", "Please enter a voucher code first."));
      return;
    }
    setGalat(null);
    setKodeSedangDiklaim(bersih);
    mulaiTransisi(async () => {
      const res = await klaimVoucherAction(bersih);
      setKodeSedangDiklaim(null);
      if (!res.ok || !res.hasil) {
        setGalat(res.pesan ?? t("Gagal mengklaim voucher.", "Failed to claim voucher."));
        return;
      }
      setSukses(res.hasil);
      setKode("");
      if (voucherDariUrl) {
        router.replace("/langganan", { scroll: false });
      } else {
        router.refresh();
      }
    });
  }

  const daftarBelumDiklaim = voucherEmail.filter((v) => v.kode !== sukses?.kode);

  if (ringkas && daftarBelumDiklaim.length === 0 && !voucherDariUrl && !sukses) {
    return null;
  }

  // Voucher yang menunggu diaktifkan tampil menonjol dan lebih dulu; kalau tidak ada, cukup satu baris di bawah paket.
  const mendesak = daftarBelumDiklaim.length > 0 || Boolean(voucherDariUrl) || Boolean(sukses);

  return (
    <div id="klaim-voucher" className={mendesak ? "space-y-4 rounded-[20px] bg-santan px-4 py-4 sm:px-6 sm:py-5" : "kartu-bagian order-1"}>
      {sukses && (
        <Pemberitahuan
          jenis="hijau"
          ikon={<Check aria-hidden />}
          judul={t(`Voucher ${sukses.kode} berhasil diaktifkan!`, `Voucher ${sukses.kode} successfully activated!`)}
          teks={
            sukses.diperpanjang
                  ? t(
                      `Paket Anda diperpanjang +${sukses.durasi_hari} hari dan kuota balasan AI bertambah +${angka(sukses.tambahan_balasan, b)} balasan (aktif sampai ${tanggal(sukses.sampai, b)}).`,
                      `Your plan was extended by +${sukses.durasi_hari} days and AI reply quota increased by +${angka(sukses.tambahan_balasan, b)} replies (active until ${tanggal(sukses.sampai, b)}).`,
                    )
                  : t(
                      `${sukses.nama_paket} aktif dengan ${angka(sukses.kuota_balasan, b)} kuota balasan AI dan ${sukses.kuota_nomor} nomor WhatsApp (aktif sampai ${tanggal(sukses.sampai, b)}).`,
                      `${sukses.nama_paket} is now active with ${angka(sukses.kuota_balasan, b)} AI replies and ${sukses.kuota_nomor} WhatsApp number(s) (active until ${tanggal(sukses.sampai, b)}).`,
                    )
          }
          aksi={
            <Link href="/dashboard" className="btn btn-primary btn-kecil">
              {t("Hubungkan & Atur Nomor WhatsApp", "Connect & Set Up WhatsApp Number")}
              <ArrowRight aria-hidden />
            </Link>
          }
        />
      )}

      {daftarBelumDiklaim.length > 0 && (
        <div>
          <p className="t-lk text-accent">{t("Voucher Terdeteksi Otomatis untuk Email Anda", "Voucher Automatically Detected for Your Email")}</p>
          <ul>
            {daftarBelumDiklaim.map((v) => {
              const sibuk = sedangKlaim && kodeSedangDiklaim === v.kode;
              return (
                <li key={v.id} className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-line py-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="t-lk rounded-lg bg-surface px-2.5 py-0.5 font-mono text-accent">{v.kode}</span>
                      <span className="t-lb">{v.nama_paket}</span>
                      {v.order_id && (
                        <span className="t-im text-muted">
                          · {t("Pesanan", "Order")} #{v.order_id}
                        </span>
                      )}
                    </div>
                    <div className="t-ik flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="size-4 text-accent" aria-hidden />+{angka(v.kuota_balasan, b)} {t("balasan AI", "AI replies")}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Smartphone className="size-4" aria-hidden />
                        {v.kuota_nomor} {t("nomor WhatsApp", "WhatsApp number")}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="size-4" aria-hidden />
                        {v.durasi_hari} {t("hari masa aktif", "days active")}
                      </span>
                    </div>
                  </div>
                  <button type="button" disabled={sedangKlaim} onClick={() => jalankanKlaim(v.kode)} className="btn btn-primary btn-kecil shrink-0">
                    <Check aria-hidden />
                    {sibuk ? t("Mengaktifkan…", "Activating…") : t("Aktifkan Sekarang (1-Klik)", "Activate Now (1-Click)")}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
        <div className="min-w-0 lg:w-[300px] lg:shrink-0">
          <h2 className="t-k flex flex-wrap items-center gap-2">
            {t("Punya Voucher Panduan / Promo?", "Have a Guide / Promo Voucher?")}
            {(daftarBelumDiklaim.length > 0 || voucherDariUrl) && !sukses && (
              <span className="t-lm inline-flex h-7 items-center gap-1 rounded-lg bg-accent-soft px-2.5 text-accent-hover">
                <Sparkles className="size-3.5" aria-hidden />
                {t("Siap Diaktifkan", "Ready to Activate")}
              </span>
            )}
          </h2>
        </div>
        {terbukaInput ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              jalankanKlaim(kode);
            }}
            className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-center"
          >
            <input
              type="text"
              value={kode}
              onChange={(e) => {
                setKode(e.target.value.toUpperCase());
                if (galat) setGalat(null);
              }}
              placeholder={t("Masukkan kode voucher, contoh: CG-8K2M-9P4Q", "Enter voucher code, e.g. CG-8K2M-9P4Q")}
              maxLength={32}
              aria-label={t("Kode Voucher", "Voucher Code")}
              className="field min-w-0 flex-1 font-mono uppercase placeholder:font-sans placeholder:normal-case"
            />
            <button type="submit" disabled={sedangKlaim || !kode.trim()} className={`btn shrink-0 ${voucherDariUrl ? "btn-primary" : "btn-ghost"}`}>
              <Ticket aria-hidden />
              {sedangKlaim && kodeSedangDiklaim === normalisasiKodeVoucher(kode)
                ? t("Mengaktifkan Voucher…", "Activating Voucher…")
                : t("Klaim & Aktifkan Voucher", "Claim & Activate Voucher")}
            </button>
          </form>
        ) : (
          !sukses && (
            <button type="button" onClick={() => setTerbukaInput(true)} className="btn btn-ghost btn-kecil self-start lg:ml-auto">
              {t("Masukkan Kode Manual", "Enter Code Manually")}
            </button>
          )
        )}
      </div>
      <p className="t-ik mt-2 text-muted">
        {t(
          "Beli Panduan ChatGerCep di akbaralatas.com? Klaim kode voucher Anda di sini untuk langsung mengaktifkan paket dan kuota balasan AI.",
          "Bought the ChatGerCep Guide on akbaralatas.com? Claim your voucher code here to instantly activate your plan and AI reply quota.",
        )}
      </p>
      {terbukaInput && voucherDariUrl && !sukses && (
        <p className="t-lk mt-2 text-accent">
          {t(
            "Kode voucher dari tautan pembelian Anda sudah terisi otomatis. Klik tombol \"Klaim & Aktifkan Voucher\" untuk mengaktifkan paket.",
            "Your voucher code from the purchase link has been filled in automatically. Click \"Claim & Activate Voucher\" to activate your plan.",
          )}
        </p>
      )}

      {galat && (
        <div role="alert" className="t-lk mt-3 flex items-center gap-2 rounded-[14px] bg-danger-soft px-4 py-3 text-danger">
          <CircleAlert className="size-4 shrink-0" aria-hidden />
          <span>{galat}</span>
        </div>
      )}
    </div>
  );
}
