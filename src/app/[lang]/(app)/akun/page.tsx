import { Suspense } from "react";
import type { Metadata } from "next";
import { BannerKuota } from "@/components/banner-akun";
import { GantiBahasa } from "@/components/ganti-bahasa";
import { KartuLangganan } from "@/components/kartu-langganan";
import { JudulBagian, KepalaHalaman, kelasBaris } from "@/components/pola";
import { bahasaSah, pembuatT } from "@/lib/bahasa";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { tanggal } from "@/lib/format";
import { penggunaById } from "@/lib/pengguna";
import { requireUser } from "@/lib/session";
import { LencanaPaket } from "@/components/lencana-paket";
import { tingkatPaket } from "@/lib/tingkat-paket";
import { inisial } from "@/components/menu-sisi";
import { FormKeluarSemua, FormPassword, FormProfil } from "./form-akun";
import { MEREK } from "@/lib/merek";
import { labelPeran, staf } from "@/lib/peran";

export async function generateMetadata({ params }: PageProps<"/[lang]/akun">): Promise<Metadata> {
  const { lang } = await params;
  const t = pembuatT(bahasaSah(lang) ? lang : "id");
  return { title: `${t("Akun saya", "My account")} · ${MEREK}` };
}

export default async function HalamanAkun() {
  const { t } = await teksHalaman();
  return (
    <div>
      <div className="mb-6 empty:hidden">
        <Suspense fallback={null}>
          <BannerKuota />
        </Suspense>
      </div>
      <KepalaHalaman judul={t("Akun saya", "My account")} teks={t("Profil, keamanan login, dan kuota nomor WhatsApp Anda.", "Your profile, sign-in security, and WhatsApp number quota.")} />
      <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-subtle" />}>
        <Isi />
      </Suspense>
    </div>
  );
}

async function Isi() {
  const user = await requireUser();
  const { b, t } = await teksHalaman();
  const data = await penggunaById(user.id);
  const tingkat = data?.paket_nama ? tingkatPaket(data.paket_kode, data.paket_nama) : null;
  const nama = user.nama || user.email.split("@")[0];
  return (
    <div className="space-y-10">
      <section>
        {/* Identitas: lingkaran inisial (sama dengan sidebar), nama, dan lencana paket aktif (sama dengan yang dilihat admin). */}
        <div className="mb-6 flex flex-wrap items-center gap-4">
          <span aria-hidden className="t-g grid size-14 shrink-0 place-items-center rounded-full bg-[#ffe4a3]">{inisial(nama)}</span>
          <div data-analitik-privat className="min-w-0 flex-1">
            <p className="t-lb truncate">{nama}</p>
            <p className="t-in truncate text-muted">{user.email}</p>
          </div>
          {data?.paket_nama ? (
            <div className="text-right">
              <LencanaPaket tingkat={tingkat} nama={data.paket_nama} ukuran="lg" />
              {data.paket_sampai && <p className="t-im mt-1.5 text-muted">{t(`Aktif sampai ${tanggal(data.paket_sampai)}`, `Active until ${tanggal(data.paket_sampai, b)}`)}</p>}
            </div>
          ) : (
            !staf(user.peran) && <LencanaPaket tingkat={null} nama={t("Gratis", "Free")} ukuran="lg" />
          )}
        </div>
        <JudulBagian judul={t("Profil", "Profile")} teks={t("Email dipakai untuk masuk dan tidak bisa diubah sendiri.", "Your email is used to sign in and can't be changed by you.")} />
        <div className="mt-2">
          <FormProfil nama={user.nama} email={user.email} />
        </div>
      </section>
      <section>
        <JudulBagian
          judul={data?.punya_password === false ? t("Pasang password", "Set a password") : t("Ganti password", "Change password")}
          teks={
            data?.punya_password === false
              ? t(
                  "Akun ini dibuat lewat Google. Pasang password bila ingin bisa masuk juga dengan email.",
                  "This account was created with Google. Set a password if you also want to sign in with your email.",
                )
              : t("Setelah diganti, semua perangkat lain otomatis keluar.", "After you change it, all other devices are signed out automatically.")
          }
        />
        <div className="mt-2">
          <FormPassword punyaPassword={data?.punya_password !== false} />
        </div>
      </section>
      <section>
        <JudulBagian className="" judul={t("Sesi login", "Sign-in sessions")} />
        <div className="flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-line py-3">
          <p className="t-in min-w-0 flex-1 basis-64 text-muted">{t("Lupa keluar di komputer lain? Keluarkan semua perangkat selain yang ini.", "Forgot to sign out on another computer? Sign out every device except this one.")}</p>
          <FormKeluarSemua />
        </div>
      </section>
      <Suspense fallback={<div aria-hidden className="h-60 animate-denyut rounded-[20px] bg-subtle" />}>
        <KartuLangganan tautan />
      </Suspense>
      <section>
        <JudulBagian className="" judul={t("Keterangan akun", "Account details")} />
        <dl>
          {[
            [t("Peran", "Role"), staf(user.peran) ? labelPeran(user.peran) : t("Pengguna", "User")],
            ["Google", data?.google ? t("Tertaut", "Linked") : t("Belum tertaut", "Not linked")],
            [t("Terdaftar", "Joined"), data ? tanggal(data.created_at, b) : "-"],
          ].map(([k, v]) => (
            <div key={k} className="flex min-h-[76px] items-center justify-between gap-4 border-b border-line py-3">
              <dt className="t-lb">{k}</dt>
              <dd className="t-in text-muted">{v}</dd>
            </div>
          ))}
          <div className={`${kelasBaris} justify-between`}>
            <dt className="t-lb">{t("Bahasa", "Language")}</dt>
            <dd className="t-in flex items-center gap-1 text-muted">
              {b === "en" ? "English" : "Bahasa Indonesia"}
              <GantiBahasa className="-mr-2.5" />
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
