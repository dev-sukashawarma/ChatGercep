import { Suspense } from "react";
import type { Viewport } from "next";
import { BannerAkun } from "@/components/banner-akun";
import { BannerSandbox } from "@/components/banner-sandbox";
import { LoncengNotifikasi } from "@/components/notifikasi";
import { AtasHp, NavBawah, NavBawahKerangka, NavKerangka, NavUtama } from "@/components/navigasi";
import { Rangka } from "@/components/rangka";
import { PenyediaTur } from "@/components/tur";
import { WaStatusProvider } from "@/components/wa-status";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { hakAkunSekali } from "@/lib/langganan";
import { nomorPilihan } from "@/lib/nomor-pilihan";
import { requireUser } from "@/lib/session";
import { staf } from "@/lib/peran";
import { modeMesin } from "@/lib/mode";
import { cookies } from "next/headers";
import { COOKIE_VOUCHER } from "@/lib/voucher-def";
import { ModalVoucher } from "@/components/modal-voucher";
import { KartuFiturBaru } from "@/components/kartu-fitur-baru";
import { KUNCI_LIHAT } from "@/lib/fitur-baru-def";
import { pengumumanFiturBaru } from "@/lib/fitur-baru";

export const viewport: Viewport = { themeColor: "#fff8eb" };

/**
 * Daftar nomor milik pengguna untuk sidebar (desktop), bilah atas, dan bilah bawah (HP): dari cache memori (tanpa query);
 * pemeriksaan sesi dibagi dengan halaman, jadi dipanggil beberapa kali pun tidak menambah query.
 */
async function NavData({ bagian }: { bagian: "sisi" | "atas" | "bawah" }) {
  const [user, { t }] = await Promise.all([requireUser(), teksHalaman()]);
  const { nomor: semua, pilihan } = await nomorPilihan(user.id);
  const nomor = semua.map((n) => ({ id: n.id, label: n.label }));
  if (bagian === "atas") return <AtasHp nomor={nomor} pilihan={pilihan?.id ?? 0} />;
  const hak = await hakAkunSekali(user);
  const paket = hak.paket === "Admin" ? "Admin" : hak.sampai !== null ? t(`Paket ${hak.paket}`, `${hak.paket} plan`) : hak.percobaan ? t("Masa percobaan", "Free trial") : t("Belum berlangganan", "No plan yet");
  const props = { nomor, pilihan: pilihan?.id ?? 0, admin: staf(user.peran), developer: !modeMesin() && !!user.aksesApi, pengguna: { nama: user.nama || user.email.split("@")[0], email: user.email, paket } };
  return bagian === "bawah" ? <NavBawah {...props} /> : <NavUtama {...props} />;
}

/**
 * Modal klaim voucher: muncul otomatis bila pengguna datang dari tautan "Klaim voucher" di email pembelian
 * (kode disimpan di cookie oleh proxy.ts, jadi tetap terbawa melewati login / daftar / Google). Tanpa cookie = tanpa query.
 */
async function ModalVoucherOtomatis() {
  const kode = (await cookies()).get(COOKIE_VOUCHER)?.value;
  if (!kode || modeMesin()) return null;
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const { infoVoucherModal } = await import("@/lib/voucher");
  const info = await infoVoucherModal(kode, user.id);
  return info ? <ModalVoucher info={info} /> : null;
}

/**
 * Pengumuman fitur baru untuk pengguna lama (lib/fitur-baru.ts). Yang memenuhi syarat juga dicatat sekali di lonceng
 * notifikasi (kunci anti-dobel), supaya tetap bisa dibuka setelah kartunya ditutup. Mesin self-host dan staf tidak
 * diberi pengumuman.
 */
async function PengumumanFiturBaru() {
  if (modeMesin()) return null;
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const p = await pengumumanFiturBaru(user.id);
  if (!p) return null;
  const { b } = await teksHalaman();
  const { kirimNotif } = await import("@/lib/notifikasi");
  void kirimNotif(user.id, { jenis: "fitur_baru", judul: p.f.judul, isi: p.f.isi, tautan: p.tujuan, kunci: KUNCI_LIHAT(p.f.kode) });
  return <KartuFiturBaru kode={p.f.kode} judul={p.f.judul[b]} isi={p.f.isi[b]} tujuan={p.tujuan} />;
}

export default async function AppLayout({ children }: LayoutProps<"/[lang]">) {
  const { t } = await teksHalaman();
  return (
    <WaStatusProvider>
      <PenyediaTur>
      <Rangka
        atas={
          <Suspense fallback={null}>
            <NavData bagian="atas" />
          </Suspense>
        }
        aksiAtas={<LoncengNotifikasi />}
        bawah={
          <Suspense fallback={<NavBawahKerangka />}>
            <NavData bagian="bawah" />
          </Suspense>
        }
        sidebar={
          // Tanpa min-h-0: nav tidak boleh menyusut di bawah isinya; bila layar terlalu pendek, sidebar yang digulir.
          <nav aria-label={t("Navigasi utama", "Main navigation")} className="flex flex-1 flex-col">
            <Suspense fallback={<NavKerangka />}>
              <NavData bagian="sisi" />
            </Suspense>
          </nav>
        }
      >
        <main className="isi-dasbor mx-auto w-full max-w-[1184px] px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 lg:px-[72px] lg:py-11">
          <Suspense fallback={null}>
            <BannerSandbox />
          </Suspense>
          <Suspense fallback={null}>
            <BannerAkun />
          </Suspense>
          {children}
          <Suspense fallback={null}>
            <ModalVoucherOtomatis />
          </Suspense>
          <Suspense fallback={null}>
            <PengumumanFiturBaru />
          </Suspense>
        </main>
      </Rangka>
      </PenyediaTur>
    </WaStatusProvider>
  );
}
