"use client";

import { useActionState, useState } from "react";
import { Check, Copy, Landmark, Pencil, Share2 } from "@/components/ikon";
import { JudulBagian } from "@/components/pola";
import { daftarAfiliasiAction, tarikKomisiAction, ubahAfiliasiAction } from "@/app/actions";
import { PilihOpsi } from "@/components/pilih-opsi";
import { Pesan, SubmitButton } from "@/components/ui";
import { useBahasa } from "@/components/bahasa";
import { DAFTAR_BANK, namaBankTampil } from "@/lib/afiliasi-def";
import { angka, uang } from "@/lib/format";
import { MASA_ID, MASA_EN } from "@/lib/jaminan-def";

const OPSI_BANK = DAFTAR_BANK.map((b) => ({
  id: b.id,
  label: b.nama,
  lencana: b.kategori,
}));

export function FormGabungAfiliasi() {
  const { b, t } = useBahasa();
  const [hasil, aksi] = useActionState(daftarAfiliasiAction, null);
  const [bank, setBank] = useState<string>(DAFTAR_BANK[0].id);

  return (
    <form action={aksi} className="max-w-xl space-y-5">
      <div className="t-ik rounded-[14px] bg-santan px-5 py-4 text-muted">
        {b === "en" ? (
          <>
            Your unique referral link code is <strong className="t-lk text-fg">generated automatically</strong> as soon as you join.
          </>
        ) : (
          <>
            Kode tautan referral unik akan dibuat secara <strong className="t-lk text-fg">acak otomatis</strong> oleh sistem begitu Anda bergabung.
          </>
        )}
      </div>

      <div className="space-y-5">
        <div>
          <label htmlFor="af-bank" className="label">
            {t("Bank atau E-Wallet tujuan komisi", "Bank or e-wallet for commission payouts")}
          </label>
          <PilihOpsi
            id="af-bank"
            name="bank_nama"
            nilai={bank}
            onUbah={setBank}
            opsi={OPSI_BANK}
            label={t("Bank atau E-Wallet", "Bank or e-wallet")}
          />
        </div>
        <div>
          <label htmlFor="af-nomor" className="label">
            {t("Nomor rekening / nomor E-Wallet", "Account number / e-wallet number")}
          </label>
          <input
            id="af-nomor"
            name="bank_nomor"
            inputMode="numeric"
            placeholder={t("Contoh: 1234567890", "e.g. 1234567890")}
            required
            minLength={6}
            maxLength={30}
            className="field tabular-nums"
          />
        </div>
      </div>

      <div>
        <label htmlFor="af-pemilik" className="label">
          {t("Nama pemilik rekening (sesuai buku tabungan / akun E-Wallet)", "Account holder name (as shown on your bank / e-wallet account)")}
        </label>
        <input
          id="af-pemilik"
          name="bank_pemilik"
          placeholder={t("Nama lengkap pemilik rekening", "Account holder's full name")}
          required
          minLength={2}
          maxLength={80}
          className="field"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <SubmitButton className="btn btn-primary w-full sm:w-auto">
          <Share2 aria-hidden /> {t("Gabung Program Afiliasi Sekarang", "Join the Affiliate Program Now")}
        </SubmitButton>
        <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
      </div>
    </form>
  );
}

export function KartuTautanReferral({
  tautanUtama,
  tautanDaftar,
  kode,
  bankNama,
  bankNomor,
  bankPemilik,
}: {
  tautanUtama: string;
  tautanDaftar: string;
  kode: string;
  bankNama: string;
  bankNomor: string;
  bankPemilik: string;
}) {
  const { b, t } = useBahasa();
  const [disalin, setDisalin] = useState<"utama" | "daftar" | null>(null);
  const [bukaEdit, setBukaEdit] = useState(false);
  const [hasil, aksi] = useActionState(ubahAfiliasiAction, null);
  const [bankEdit, setBankEdit] = useState(bankNama);

  const salin = (teks: string, jenis: "utama" | "daftar") => {
    navigator.clipboard?.writeText(teks);
    setDisalin(jenis);
    setTimeout(() => setDisalin((s) => (s === jenis ? null : s)), 2000);
  };

  return (
    <section>
      <div className="rounded-[20px] bg-santan px-[22px] py-5">
        <h2 className="t-g">{t("Tautan Afiliasi Anda", "Your Affiliate Links")}</h2>
        <p className="t-ik mt-1 max-w-2xl text-muted">
            {t(
              `Setiap pengguna baru yang mendaftar melalui tautan Anda dan membeli paket, komisinya langsung masuk ke saldo Anda dan bisa ditarik ${MASA_ID} setelah pembeli membayar (masa jaminan uang kembali).`,
              `Whenever a new user signs up through your link and buys a plan, the commission goes straight to your balance and can be withdrawn ${MASA_EN} after the buyer pays (the money-back guarantee period).`,
            )}
          </p>
        <div className="mt-4 space-y-4">
        <div>
          <p className="t-lk mb-1.5">{t("Tautan ke Halaman Utama (Landing Page)", "Link to the Home Page (Landing Page)")}</p>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <code className="t-k block min-w-0 flex-1 truncate rounded-xl bg-surface px-4 py-3 select-all">{tautanUtama}</code>
            <button type="button" data-analitik="Salin tautan afiliasi (landing)" onClick={() => salin(tautanUtama, "utama")} className="btn btn-primary shrink-0">
              {disalin === "utama" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {disalin === "utama" ? t("Disalin", "Copied") : t("Salin", "Copy")}
            </button>
          </div>
        </div>
        <div>
          <p className="t-lk mb-1.5">{t("Tautan Langsung ke Pendaftaran", "Direct Link to Sign-up")}</p>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <code className="t-k block min-w-0 flex-1 truncate rounded-xl bg-surface px-4 py-3 select-all">{tautanDaftar}</code>
            <button type="button" data-analitik="Salin tautan afiliasi (daftar)" onClick={() => salin(tautanDaftar, "daftar")} className="btn btn-ghost shrink-0">
              {disalin === "daftar" ? <Check aria-hidden /> : <Copy aria-hidden />}
              {disalin === "daftar" ? t("Disalin", "Copied") : t("Salin", "Copy")}
            </button>
          </div>
        </div>
        </div>
      </div>

      <div className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-line py-3">
        <span data-analitik-privat className="t-in flex min-w-0 flex-1 basis-64 items-start gap-2 text-muted">
          <Landmark className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t("Rekening tujuan pencairan:", "Payout account:")}{" "}
            <strong className="t-lk text-fg">
              {namaBankTampil(bankNama)} · {bankNomor}
            </strong>{" "}
            {b === "en" ? "in the name of" : "a.n."} <strong className="t-lk text-fg">{bankPemilik}</strong>
          </span>
        </span>
        <span className="t-im font-mono text-muted">{t("Kode", "Code")}: {kode}</span>
        <button type="button" onClick={() => setBukaEdit((v) => !v)} className="btn btn-ghost btn-kecil">
          <Pencil aria-hidden /> {bukaEdit ? t("Tutup pengaturan", "Close settings") : t("Ubah rekening pencairan", "Change payout account")}
        </button>
      </div>

      {bukaEdit && (
        <form action={aksi} className="mt-5 max-w-xl animate-masuk space-y-5">
          <p className="t-lb">{t("Ubah rekening tujuan pencairan komisi", "Change your commission payout account")}</p>
          <div className="space-y-5">
            <div>
              <label htmlFor="edit-bank" className="label">
                {t("Bank / E-Wallet", "Bank / e-wallet")}
              </label>
              <PilihOpsi
                id="edit-bank"
                name="bank_nama"
                nilai={bankEdit}
                onUbah={setBankEdit}
                opsi={OPSI_BANK}
                label={t("Bank atau E-Wallet", "Bank or e-wallet")}
              />
            </div>
            <div>
              <label htmlFor="edit-nomor" className="label">
                {t("Nomor rekening / E-Wallet", "Account / e-wallet number")}
              </label>
              <input
                id="edit-nomor"
                name="bank_nomor"
                defaultValue={bankNomor}
                inputMode="numeric"
                required
                minLength={6}
                maxLength={30}
                className="field tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="edit-pemilik" className="label">
                {t("Nama pemilik rekening", "Account holder name")}
              </label>
              <input
                id="edit-pemilik"
                name="bank_pemilik"
                defaultValue={bankPemilik}
                required
                minLength={2}
                maxLength={80}
                className="field"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton>{t("Simpan perubahan", "Save changes")}</SubmitButton>
            <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
          </div>
        </form>
      )}
    </section>
  );
}

export function FormTarikKomisi({
  saldo,
  minTarik,
  sedangMenunggu,
  bankNama,
  bankNomor,
  bankPemilik,
  kurs,
}: {
  saldo: number;
  minTarik: number;
  sedangMenunggu: number;
  bankNama: string;
  bankNomor: string;
  bankPemilik: string;
  /** Rp per 1 USD: versi Inggris menampilkan USD; penarikan tetap diajukan & ditransfer dalam Rupiah. */
  kurs?: number;
}) {
  const { b, t } = useBahasa();
  const u = (rp: number) => uang(rp, b, kurs);
  /** Nominal Rupiah persis (untuk isian penarikan yang tetap dalam Rupiah). */
  const rp = (n: number) => `Rp${angka(n, b)}`;
  const [hasil, aksi] = useActionState(tarikKomisiAction, null);
  const [nominal, setNominal] = useState<string>(saldo >= minTarik ? String(saldo) : "");
  const nilai = Number(nominal.replace(/[^\d]/g, "")) || 0;
  const bisaTarik = saldo >= minTarik && sedangMenunggu === 0 && nilai >= minTarik && nilai <= saldo;

  return (
    <section>
      <JudulBagian className="pb-1" judul={t("Tarik saldo komisi (Withdraw)", "Withdraw commission balance")} />
      <p className="t-in max-w-2xl text-muted">
        {b === "en" ? (
          <>
            Minimum payout <strong className="t-lk text-fg">{u(minTarik)}</strong> ({rp(minTarik)}). Funds will be sent to{" "}
            <strong className="t-lk text-fg">
              {namaBankTampil(bankNama)} ({bankNomor}, {bankPemilik})
            </strong>{" "}
            in Indonesian rupiah.
          </>
        ) : (
          <>
            Minimal penarikan <strong className="t-lk text-fg">Rp{angka(minTarik)}</strong>. Dana akan dikirim ke{" "}
            <strong className="t-lk text-fg">
              {namaBankTampil(bankNama)} ({bankNomor} a.n. {bankPemilik})
            </strong>
            .
          </>
        )}
      </p>

      {sedangMenunggu > 0 ? (
        <div className="t-ik mt-4 rounded-[14px] bg-kunyit-soft px-5 py-4 text-kunyit-tua">
          {b === "en" ? (
            <>
              You have a payout request of <strong className="tabular-nums">{u(sedangMenunggu)}</strong> being processed. You can submit a new request once this one is complete.
            </>
          ) : (
            <>
              Anda memiliki pengajuan penarikan sebesar <strong className="tabular-nums">Rp{angka(sedangMenunggu)}</strong> yang sedang diproses. Pengajuan baru dapat dilakukan setelah pengajuan saat ini selesai.
            </>
          )}
        </div>
      ) : (
        <form action={aksi} className="mt-4 space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-xs">
              <span className="t-lk pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
                Rp
              </span>
              <input
                name="nominal"
                aria-label={t("Nominal penarikan (Rp)", "Payout amount (IDR)")}
                inputMode="numeric"
                value={nominal ? angka(Number(nominal.replace(/[^\d]/g, "")), b) : ""}
                onChange={(e) => setNominal(e.target.value.replace(/[^\d]/g, ""))}
                placeholder={t(`Minimal ${angka(minTarik)}`, `Minimum ${angka(minTarik, b)}`)}
                disabled={saldo < minTarik}
                className="field pl-10! tabular-nums"
              />
            </div>
            {saldo >= minTarik && (
              <button
                type="button"
                data-analitik="Tarik semua saldo"
                onClick={() => setNominal(String(saldo))}
                className="btn btn-ghost shrink-0"
              >
                {t(`Tarik semua (Rp${angka(saldo)})`, `Withdraw all (${u(saldo)})`)}
              </button>
            )}
            <SubmitButton disabled={!bisaTarik} className="btn btn-primary shrink-0">
              {t("Ajukan penarikan", "Request payout")}
            </SubmitButton>
          </div>
          {b === "en" && nilai > 0 && <p className="t-im text-muted tabular-nums">≈ {u(nilai)}</p>}
          {saldo < minTarik && (
            <p className="t-ik text-muted">
              {t(
                `Saldo Anda saat ini Rp${angka(saldo)}. Kumpulkan minimal Rp${angka(minTarik)} untuk mencairkan komisi.`,
                `Your current balance is ${u(saldo)}. Reach at least ${u(minTarik)} to withdraw your commission.`,
              )}
            </p>
          )}
          <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
        </form>
      )}
    </section>
  );
}
