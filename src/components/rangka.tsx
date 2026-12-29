import type { ReactNode } from "react";
import Link from "@/components/link";
import { Logo } from "@/components/logo";
import { TemaDasbor } from "@/components/tema-dasbor";
import { teksHalaman } from "@/lib/bahasa-halaman";

/**
 * Rangka aplikasi. Desktop (lg+): sidebar krem tetap di kiri. HP/tablet: bilah atas tipis (`atas` atau logo, lalu aksi)
 * dan bilah menu di bawah layar seperti aplikasi HP (`bawah`); sidebar tidak dirender sebagai laci.
 */
export async function Rangka({
  sidebar,
  bawah,
  atas,
  aksiAtas,
  children,
  beranda = "/dashboard",
  lencana,
}: {
  sidebar: ReactNode;
  /** Bilah menu bawah untuk layar di bawah lg. */
  bawah: ReactNode;
  /** Pengganti logo di bilah atas HP, mis. pemilih nomor. */
  atas?: ReactNode;
  /** Aksi kecil di kanan bilah atas HP, mis. lonceng notifikasi. */
  aksiAtas?: ReactNode;
  children: ReactNode;
  beranda?: string;
  /** Penanda kecil di samping logo di bilah atas HP, mis. "Admin". */
  lencana?: string;
}) {
  const { t } = await teksHalaman();
  return (
    <TemaDasbor>
      <div className="min-h-svh lg:grid lg:grid-cols-[256px_minmax(0,1fr)]">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-santan/95 px-4 backdrop-blur sm:px-6 lg:hidden">
          <div className="min-w-0 flex-1">{atas ?? (
            <Link href={beranda} className="inline-flex min-w-0 items-center gap-2 rounded-lg">
              <Logo />
              {lencana && <span className="t-lk shrink-0 rounded-md bg-ink px-2 py-0.5 text-ink-fg">{lencana}</span>}
            </Link>
          )}</div>
          {aksiAtas && <div className="-mr-2 flex shrink-0 items-center gap-1">{aksiAtas}</div>}
        </header>

        <aside aria-label={t("Navigasi", "Navigation")} className="hidden border-r border-line bg-santan lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col">
          <div className="shrink-0 px-4 pt-5 pb-4 pendek:pt-3 pendek:pb-2">
            <Link href={beranda} className="flex rounded-lg px-2 py-1">
              <Logo ukuran="sisi" />
            </Link>
          </div>
          {/* Satu area gulir untuk seluruh isi sidebar: di layar pendek tidak ada bagian yang terjepit atau terpotong. */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">{sidebar}</div>
        </aside>

        <div className="min-w-0">{children}</div>
        {bawah}
      </div>
    </TemaDasbor>
  );
}
