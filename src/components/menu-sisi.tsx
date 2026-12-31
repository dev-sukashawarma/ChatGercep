import type { ReactNode } from "react";

/** Kepingan sidebar yang dipakai bersama oleh menu pengguna, menu admin, dan lembar menu HP (ukuran dari FigCraft). */

export const kelasMenu = (aktif: boolean): string =>
  `t-ln flex h-[46px] w-full items-center gap-3 rounded-xl px-3 text-left transition-colors pendek:h-10 [&>svg]:size-5 [&>svg]:shrink-0 ${
    aktif ? "bg-accent-soft text-accent-hover [&>svg]:text-accent" : "text-fg hover:bg-[#f8eedb] [&>svg]:text-muted"
  }`;

export const kelasAnak = (aktif: boolean): string =>
  `flex h-[38px] w-full items-center rounded-[10px] pr-3 pl-11 text-left transition-colors pendek:h-8 ${aktif ? "t-lk text-accent-hover" : "t-ik text-muted hover:bg-[#f8eedb] hover:text-fg"}`;

/** Jumlah yang menunggu ditindak, di kanan nama menu. */
export function Hitungan({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span aria-label={label} className="t-lm ml-auto flex h-[22px] min-w-[22px] shrink-0 items-center justify-center rounded-[11px] bg-sambal px-[7px] text-white">
      {children}
    </span>
  );
}

export const inisial = (nama: string): string =>
  nama
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => [...x.normalize("NFKC").replace(/^[^\p{L}\p{N}]+/u, "")][0] ?? "") // huruf hias ("𝕁𝕦𝕒𝕝") tidak terbelah jadi tanda tanya
    .join("")
    .toUpperCase() || "#";

/** Baris akun di dasar sidebar: lingkaran inisial, nama, dan satu keterangan. */
export function IsiAkun({ nama, ket }: { nama: string; ket: string }) {
  return (
    <>
      <span aria-hidden className="t-lk grid size-[38px] shrink-0 place-items-center rounded-full bg-[#ffe4a3]">
        {inisial(nama)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="t-lk block truncate">{nama}</span>
        <span className="t-im block truncate text-muted">{ket}</span>
      </span>
    </>
  );
}
