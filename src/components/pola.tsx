import type { ReactNode } from "react";
import { ArrowRight, JamIsi, RobotIsi, UserIsi } from "@/components/ikon";
import Link from "@/components/link";
import { inisial } from "./menu-sisi";

/** Pola tampilan dari FigCraft (halaman "Komponen"), dipakai di semua halaman dashboard & panel admin. */

/** Kepala halaman: judul, satu kalimat, dan tindakan di kanan. */
export function KepalaHalaman({ judul, teks, aksi }: { judul: ReactNode; teks?: ReactNode; aksi?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6 lg:mb-8">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="t-h max-lg:text-[28px]">{judul}</h1>
        {teks && <p className="t-in text-muted">{teks}</p>}
      </div>
      {aksi && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{aksi}</div>}
    </header>
  );
}

/**
 * Kepala satu bagian. <section> yang diawali komponen ini otomatis menjadi kartu (dasbor.css ".judul-bagian"): satu kelompok
 * isi = satu kartu. `samping` = penjelasan di kolom kiri dan isian di kanan (pengaturan & formulir), supaya kartunya terisi
 * penuh di layar lebar dan tiap isian jelas milik penjelasan yang mana.
 */
export function JudulBagian({ id, judul, teks, aksi, samping = false, className = "" }: { id?: string; judul: ReactNode; teks?: ReactNode; aksi?: ReactNode; samping?: boolean; className?: string }) {
  return (
    <div className={`judul-bagian flex flex-wrap items-start justify-between gap-x-4 gap-y-2.5 pb-4 ${samping ? "judul-samping" : ""} ${className}`}>
      <div className="min-w-0 max-lg:flex-1 max-lg:basis-48">
        <h2 id={id} className="t-k">
          {judul}
        </h2>
        {teks && <p className="t-ik mt-1 max-w-2xl text-muted">{teks}</p>}
      </div>
      {aksi && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{aksi}</div>}
    </div>
  );
}

/** Kumpulan info singkat (nama di atas, nilai di bawah) sebagai kotak berdampingan; pengganti baris panjang nama-nilai. */
export function KotakInfo({ data, kolom = 4, className = "" }: { data: ({ label: ReactNode; nilai: ReactNode; ket?: ReactNode; persen?: number | null; nada?: "biasa" | "hijau" | "kuning" | "merah" } | false | null | undefined)[]; kolom?: 2 | 3 | 4; className?: string }) {
  const LATAR = { biasa: "bg-santan", hijau: "bg-accent-soft", kuning: "bg-kunyit-soft", merah: "bg-danger-soft" } as const;
  return (
    <dl className={`grid grid-cols-2 gap-3 max-lg:[&>:last-child:nth-child(odd)]:col-span-2 ${kolom === 4 ? "lg:grid-cols-4" : kolom === 3 ? "lg:grid-cols-3" : ""} ${className}`}>
      {data.map(
        (d, i) =>
          d && (
            <div key={i} className={`flex min-w-0 flex-col rounded-[14px] px-4 py-3.5 ${LATAR[d.nada ?? "biasa"]}`}>
              <dt className="t-ik text-muted">{d.label}</dt>
              <dd className="t-k mt-1 break-words tabular-nums">{d.nilai}</dd>
              {d.persen != null && (
                <dd aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
                  <span className={`block h-full rounded-full ${d.persen >= 90 ? "bg-danger" : d.persen >= 70 ? "bg-kunyit" : "bg-accent"}`} style={{ width: `${Math.max(d.persen, 2)}%` }} />
                </dd>
              )}
              {d.ket && <dd className="t-im mt-1 text-muted">{d.ket}</dd>}
            </div>
          ),
      )}
    </dl>
  );
}

/** Baris daftar: isi di kiri, tindakan di kanan, garis tipis di bawahnya. */
export const kelasBaris = "flex min-h-20 items-center gap-4 border-b border-line py-3";

/** Tautan teks hijau dengan panah. */
export function TautanPanah({ href, children, ...props }: { href: string; children: ReactNode } & Record<`data-${string}`, string>) {
  return (
    <Link href={href} {...props} className="t-lk inline-flex items-center gap-1.5 rounded text-accent hover:underline">
      {children} <ArrowRight className="size-4" aria-hidden />
    </Link>
  );
}

/** Pilihan sejajar (periode, saringan): wadah + butir. Di HP digeser ke samping, tidak pernah turun baris. */
export const kelasSegmen = "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-subtle p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
export const kelasButir = (aktif: boolean): string =>
  `inline-flex shrink-0 items-center gap-1.5 rounded-[9px] px-3.5 py-[7px] whitespace-nowrap transition-colors ${aktif ? "t-lk bg-surface text-fg shadow-[0_1px_3px_rgba(74,46,18,0.16)]" : "t-ik text-muted hover:text-fg"}`;

/** Lingkaran inisial orang + siapa yang memegang chatnya: ai (hijau), anda (kuning), tunggu (merah), atau netral. */
const NADA = {
  netral: ["bg-subtle text-muted", "", null],
  ai: ["bg-accent-soft text-accent-hover", "bg-accent text-white", RobotIsi],
  anda: ["bg-[#ffe4a3] text-kunyit-tua", "bg-kunyit text-fg", UserIsi],
  tunggu: ["bg-danger-soft text-danger", "bg-sambal text-white", JamIsi],
} as const;
export type NadaAvatar = keyof typeof NADA;
export function Avatar({ nama, nada = "netral" }: { nama: string; nada?: NadaAvatar }) {
  const [dasar, tanda, Ikon] = NADA[nada];
  return (
    <span aria-hidden data-analitik-privat className={`t-lk relative grid size-11 shrink-0 place-items-center rounded-full ${dasar}`}>
      {/^\+?[\d\s-]+$/.test(nama) ? nama.replace(/\D/g, "").slice(-2) : inisial(nama)}
      {Ikon && (
        <span className={`absolute top-[30px] left-[31px] grid size-[19px] place-items-center rounded-full ring-2 ring-white ${tanda}`}>
          <Ikon className="size-3" />
        </span>
      )}
    </span>
  );
}

/** Pemberitahuan satu baris; paling banyak satu per halaman. */
const JENIS = { kuning: ["bg-kunyit-soft", "text-kunyit-tua"], merah: ["bg-danger-soft", "text-danger"], hijau: ["bg-accent-soft", "text-accent"] } as const;
export function Pemberitahuan({ jenis = "kuning", ikon, judul, teks, aksi, role = "status" }: { jenis?: keyof typeof JENIS; ikon: ReactNode; judul: ReactNode; teks?: ReactNode; aksi?: ReactNode; role?: "status" | "alert" }) {
  const [latar, warna] = JENIS[jenis];
  return (
    <div role={role} className={`flex flex-col gap-3.5 rounded-[14px] py-3.5 pr-4 pl-[18px] sm:flex-row sm:items-center ${latar}`}>
      <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:items-center">
        <span className={`shrink-0 [&>svg]:size-6 ${warna}`}>{ikon}</span>
        <div className="min-w-0">
          <p className="t-ln">{judul}</p>
          {teks && <p className="t-ik mt-0.5 text-muted">{teks}</p>}
        </div>
      </div>
      {aksi && <div className="flex shrink-0 flex-wrap gap-2.5">{aksi}</div>}
    </div>
  );
}
