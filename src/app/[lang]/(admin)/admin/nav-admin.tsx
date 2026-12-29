"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, Bell, ChevronDown, ChevronRight, Ellipsis, KotakIsi, LayoutDashboard, LogOut, Megaphone, Settings2, UsersRound, UserRound, Wallet } from "@/components/ikon";
import { logoutAction } from "@/app/actions";
import { BilahBawah, TabBawah, TabLembar } from "@/components/bilah-bawah";
import { IsiAkun, kelasAnak, kelasMenu } from "@/components/menu-sisi";

/**
 * `pusat`: hanya di server pusat chatgercep.com (disembunyikan di mesin self-host).
 * `developer`: hanya untuk peran developer (admin pun tidak melihatnya; fitur belum dibuka umum).
 */
type ItemMenu = { href: string; label: string; pusat?: boolean; developer?: boolean };
type Kelompok = { label: string; ikon: typeof Wallet; isi: ItemMenu[] };

/** Menu dikelompokkan menurut urusan, supaya sidebar hanya berisi lima pilihan. */
const KELOMPOK: Kelompok[] = [
  {
    label: "Pelanggan",
    ikon: UsersRound,
    isi: [
      { href: "/admin/pengguna", label: "Pengguna" },
      { href: "/admin/crm", label: "CRM", pusat: true },
      { href: "/admin/crm/inbox", label: "Kotak masuk", pusat: true },
    ],
  },
  {
    label: "Uang",
    ikon: Wallet,
    isi: [
      { href: "/admin/transaksi", label: "Transaksi", pusat: true },
      { href: "/admin/paket", label: "Paket dan harga", pusat: true },
      { href: "/admin/afiliasi", label: "Afiliasi", pusat: true },
    ],
  },
  {
    label: "Pemasaran",
    ikon: Megaphone,
    isi: [
      { href: "/admin/leads", label: "Cari leads", pusat: true },
      { href: "/admin/followup", label: "Follow-up WA", pusat: true },
      { href: "/admin/analitik", label: "Analitik" },
      { href: "/admin/pixel", label: "Meta Pixel", pusat: true },
    ],
  },
  {
    label: "Sistem",
    ikon: Settings2,
    isi: [
      { href: "/admin/ai", label: "Mesin AI" },
      { href: "/admin/aturan", label: "Aturan" },
      { href: "/admin/developer-api", label: "Developer API", pusat: true, developer: true },
      { href: "/admin/log", label: "Log admin" },
    ],
  },
];

const kelompokUntuk = (mesin: boolean, developer: boolean): Kelompok[] =>
  KELOMPOK.map((k) => ({ ...k, isi: k.isi.filter((m) => !(mesin && m.pusat) && (developer || !m.developer)) })).filter((k) => k.isi.length);

/**
 * usePathname() tanpa segmen bahasa internal. Saat static shell diprerender, jalurnya berupa jalur hasil rewrite
 * ("/id/admin/log"), sedangkan di peramban jalur URL-nya ("/admin/log"). Tanpa dinormalkan, menu aktif di HTML server
 * berbeda dari klien (penanda aktif hanya ada di klien) -> galat hidrasi React #418 di setiap halaman admin statis.
 */
function useJalurAdmin(): string {
  return (usePathname() ?? "/").replace(/^\/(?:id|en)(?=\/|$)/, "") || "/";
}

/** Menu yang paling cocok dengan alamat (yang terpanjang): /admin/crm/inbox menandai "Kotak masuk", bukan "CRM". */
function menuAktif(kelompok: Kelompok[], jalur: string): string | undefined {
  return kelompok
    .flatMap((k) => k.isi.map((m) => m.href))
    .filter((h) => jalur === h || jalur.startsWith(`${h}/`))
    .sort((a, b) => b.length - a.length)[0];
}

function DaftarKelompok({ kelompok, jalur, semuaTerbuka = false }: { kelompok: Kelompok[]; jalur: string; semuaTerbuka?: boolean }) {
  const aktif = menuAktif(kelompok, jalur);
  // Kelompok yang memuat halaman ini selalu terbuka; di Ringkasan kelompok pertama (Pelanggan) ikut terbuka.
  const [pilihan, setPilihan] = useState<Record<string, boolean>>({});
  return (
    <ul className="space-y-0.5">
      {kelompok.map((k, i) => {
        const memuat = k.isi.some((m) => m.href === aktif);
        const buka = semuaTerbuka || (pilihan[k.label] ?? (memuat || (!aktif && i === 0)));
        return (
          <li key={k.label}>
            {semuaTerbuka ? (
              <p className="flex items-center gap-3 px-3 pt-4 pb-1.5 text-[14px] font-semibold text-muted">
                <k.ikon className="size-4" aria-hidden /> {k.label}
              </p>
            ) : (
              <button type="button" aria-expanded={buka} onClick={() => setPilihan((p) => ({ ...p, [k.label]: !buka }))} className={kelasMenu(false)}>
                <k.ikon aria-hidden />
                <span className="flex-1">{k.label}</span>
                <ChevronDown className={`!size-4 text-faint transition-transform ${buka ? "rotate-180" : ""}`} aria-hidden />
              </button>
            )}
            {buka && (
              <ul className="mt-0.5 space-y-0.5">
                {k.isi.map((m) => (
                  <li key={m.href}>
                    <Link href={m.href} aria-current={m.href === aktif ? "page" : undefined} className={kelasAnak(m.href === aktif)}>
                      {m.label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const Kembali = (): ReactNode => (
  <Link href="/dashboard" className={kelasMenu(false)}>
    <ArrowLeft aria-hidden /> Dasbor saya
  </Link>
);

const MenuAkun = (): ReactNode => (
  <>
    <Link href="/notifikasi" className={kelasMenu(false)}>
      <Bell aria-hidden /> Notifikasi
    </Link>
    <Link href="/akun" className={kelasMenu(false)}>
      <UserRound aria-hidden /> Akun saya
    </Link>
    <form action={logoutAction}>
      <button type="submit" className={kelasMenu(false)}>
        <LogOut aria-hidden /> Keluar
      </button>
    </form>
  </>
);

export interface AkunAdmin {
  nama: string;
  peran: string;
}

function BarisAkun({ akun }: { akun: AkunAdmin }) {
  const [buka, setBuka] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!buka) return;
    const luar = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setBuka(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setBuka(false);
    document.addEventListener("pointerdown", luar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", luar);
      document.removeEventListener("keydown", esc);
    };
  }, [buka]);
  return (
    <div ref={ref} className="relative" data-analitik-privat>
      {buka && (
        <div className="absolute inset-x-0 bottom-full z-20 mb-1.5 animate-masuk rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          <MenuAkun />
        </div>
      )}
      <button type="button" aria-expanded={buka} onClick={() => setBuka(!buka)} className="flex h-14 w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-[#f8eedb] pendek:h-12">
        <IsiAkun nama={akun.nama} ket={akun.peran} />
        <ChevronRight className={`size-4 shrink-0 text-faint transition-transform ${buka ? "-rotate-90" : ""}`} aria-hidden />
      </button>
    </div>
  );
}

/** Menu panel admin (terpisah dari menu workspace pengguna). */
export function NavAdmin({ mesin = false, developer = false, akun }: { mesin?: boolean; developer?: boolean; akun: AkunAdmin }) {
  const jalur = useJalurAdmin();
  return (
    <nav aria-label="Menu admin" className="flex flex-1 flex-col gap-4 px-4 pb-4 pendek:gap-2 pendek:pb-2">
      <p className="t-lk flex h-10 shrink-0 items-center rounded-[10px] bg-ink px-3 text-white">Panel admin</p>
      <div className="space-y-0.5">
        <Link href="/admin" aria-current={jalur === "/admin" ? "page" : undefined} className={kelasMenu(jalur === "/admin")}>
          {jalur === "/admin" ? <KotakIsi aria-hidden /> : <LayoutDashboard aria-hidden />} Ringkasan
        </Link>
        <DaftarKelompok kelompok={kelompokUntuk(mesin, developer)} jalur={jalur} />
      </div>
      <div className="mt-auto space-y-0.5">
        <Kembali />
        <BarisAkun akun={akun} />
      </div>
    </nav>
  );
}

/** Tab utama di bilah bawah HP; sisanya (dan keluar) di lembar "Lainnya". */
const TAB_HP = [
  { href: "/admin/pengguna", label: "Pengguna", ikon: UsersRound, pusat: false },
  { href: "/admin/transaksi", label: "Transaksi", ikon: Wallet, pusat: true },
];

/** Menu bawah HP untuk panel admin. */
export function NavAdminBawah({ mesin = false, developer = false, akun }: { mesin?: boolean; developer?: boolean; akun: AkunAdmin }) {
  const jalur = useJalurAdmin();
  const kelompok = kelompokUntuk(mesin, developer);
  const aktif = menuAktif(kelompok, jalur);
  const tab = TAB_HP.filter((x) => !(mesin && x.pusat));
  return (
    <BilahBawah label="Menu admin">
      <TabBawah href="/admin" label="Ringkasan" aktif={jalur === "/admin"} ikon={<LayoutDashboard className="size-[22px]" aria-hidden />} />
      {tab.map((m) => (
        <TabBawah key={m.href} href={m.href} label={m.label} aktif={aktif === m.href} ikon={<m.ikon className="size-[22px]" aria-hidden />} />
      ))}
      <TabLembar label="Lainnya" judul="Menu admin" aktif={!!aktif && !tab.some((m) => m.href === aktif)} ikon={<Ellipsis className="size-[22px]" aria-hidden />}>
        <DaftarKelompok kelompok={kelompok} jalur={jalur} semuaTerbuka />
        <div className="mt-4 space-y-0.5 border-t border-line pt-3">
          <Kembali />
          <div data-analitik-privat className="flex h-14 items-center gap-3 px-2">
            <IsiAkun nama={akun.nama} ket={akun.peran} />
          </div>
          <MenuAkun />
        </div>
      </TabLembar>
    </BilahBawah>
  );
}
