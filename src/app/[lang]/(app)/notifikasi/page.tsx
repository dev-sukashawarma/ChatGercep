import { Suspense } from "react";
import type { Metadata } from "next";
import { DaftarNotifikasi } from "@/components/daftar-notifikasi";
import { KepalaHalaman } from "@/components/pola";
import { PengaturPush } from "@/components/push-admin";
import { staf } from "@/lib/peran";
import { bahasaSah, pembuatT } from "@/lib/bahasa";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { sekarang } from "@/lib/db";
import { MEREK } from "@/lib/merek";
import { daftarNotif } from "@/lib/notifikasi";
import { requireUser } from "@/lib/session";

export async function generateMetadata({ params }: PageProps<"/[lang]/notifikasi">): Promise<Metadata> {
  const { lang } = await params;
  const t = pembuatT(bahasaSah(lang) ? lang : "id");
  return { title: `${t("Notifikasi", "Notifications")} · ${MEREK}` };
}

export default async function HalamanNotifikasi() {
  const { t } = await teksHalaman();
  return (
    <div>
      <KepalaHalaman judul={t("Notifikasi", "Notifications")} teks={t("Aktivitas penting akun Anda, terbaru di atas. Disimpan 90 hari.", "Important activity on your account, newest first. Kept for 90 days.")} />
      <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-subtle" />}>
        <Isi />
      </Suspense>
    </div>
  );
}

async function Isi() {
  const user = await requireUser();
  const { daftar, adaLagi } = await daftarNotif(user.id, { batas: 30 });
  return (
    <>
      {/* Lonceng di sidebar desktop sudah tidak ada: staf mengatur push perangkat ini di sini. */}
      {staf(user.peran) && <PengaturPush baris />}
      <DaftarNotifikasi awal={daftar} adaLagiAwal={adaLagi} kini={sekarang()} />
    </>
  );
}
