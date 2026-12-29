import type { ReactNode } from "react";
import { Figtree, Gabarito } from "next/font/google";
import "@/app/[lang]/dasbor.css";

const gabarito = Gabarito({ subsets: ["latin"], weight: ["600", "700"] });
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });

/**
 * Menyalakan tema dashboard (app/[lang]/dasbor.css) untuk halaman di dalamnya. Nama hurufnya dipasang di :root, bukan di
 * pembungkus, supaya dialog & panel yang diportalkan ke <body> ikut memakainya. Saat pindah ke halaman publik, Next hanya
 * menyembunyikan layout ini (tetap di DOM); dasbor.css mengabaikan penanda yang tersembunyi, jadi temanya ikut lepas.
 */
export function TemaDasbor({ children }: { children: ReactNode }) {
  return (
    <div data-dasbor>
      <style>{`:root{--huruf-isi:${figtree.style.fontFamily};--huruf-judul:${gabarito.style.fontFamily}}`}</style>
      {children}
    </div>
  );
}
