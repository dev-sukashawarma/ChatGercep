import { Suspense } from "react";
import { BannerSandbox } from "@/components/banner-sandbox";
import type { Metadata, Viewport } from "next";
import { NavBawahKerangka } from "@/components/navigasi";
import { LoncengNotifikasi } from "@/components/notifikasi";
import { Rangka } from "@/components/rangka";
import { PenyediaTur } from "@/components/tur";
import { getUser, requireStaf } from "@/lib/session";
import { modeMesin } from "@/lib/mode";
import { NavAdmin, NavAdminBawah } from "./nav-admin";
import { MEREK } from "@/lib/merek";

// Manifest hanya di panel admin: admin bisa memasang panel ke layar utama (syarat push di iPhone), sedangkan landing
// page dan dashboard pengguna tidak menjadi "aplikasi yang bisa dipasang".
export const metadata: Metadata = {
  title: `Panel admin · ${MEREK}`,
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "GerCep Admin" },
};
export const viewport: Viewport = { themeColor: "#fff8eb" };

/** Pemeriksa akses: bukan admin = 404 (keberadaan panel tidak dibocorkan). Di dalam Suspense supaya rangka tetap statis. */
async function Penjaga() {
  await requireStaf();
  return null;
}

/** Menu sesuai peran: Developer API hanya untuk peran developer. getUser di-memo per permintaan (berbagi query dengan Penjaga). */
async function Menu({ bawah = false }: { bawah?: boolean }) {
  const user = await getUser();
  const props = { mesin: modeMesin(), developer: user?.peran === "developer", akun: { nama: user?.nama || user?.email.split("@")[0] || "Admin", peran: user?.peran === "developer" ? "Developer" : "Admin" } };
  return bawah ? <NavAdminBawah {...props} /> : <NavAdmin {...props} />;
}

/** Panel admin: rangka, menu, dan halaman terpisah dari workspace pengguna (/dashboard, /nomor/...). */
export default function LayoutAdmin({ children }: LayoutProps<"/[lang]/admin">) {
  return (
    <PenyediaTur>
    <Rangka
      beranda="/admin"
      lencana="Admin"
      aksiAtas={<LoncengNotifikasi push />}
      bawah={
        <Suspense fallback={<NavBawahKerangka />}>
          <Menu bawah />
        </Suspense>
      }
      sidebar={
        <Suspense fallback={<div className="flex-1" />}>
          <Menu />
        </Suspense>
      }
    >
      <main className="isi-dasbor mx-auto w-full max-w-[1184px] px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 lg:px-[72px] lg:py-11">
        <Suspense fallback={null}>
          <Penjaga />
        </Suspense>
        <Suspense fallback={null}>
          <BannerSandbox />
        </Suspense>
        {children}
      </main>
    </Rangka>
    </PenyediaTur>
  );
}
