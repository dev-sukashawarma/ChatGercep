import { Suspense } from "react";
import type { Metadata } from "next";
import { KepalaHalaman } from "@/components/pola";
import { MEREK } from "@/lib/merek";
import { IsiAnalitik, KerangkaAnalitik } from "./isi-analitik";

export const metadata: Metadata = { title: `Analitik · Admin · ${MEREK}` };

/**
 * Analitik perilaku pengguna. Judul statis masuk static shell; angka (bergantung searchParams & sesi admin) dialirkan di
 * dalam Suspense dengan kerangka berukuran sama (pola cacheComponents, lihat docs Next "Caching").
 */
export default function HalamanAnalitik(props: PageProps<"/[lang]/admin/analitik">) {
  return (
    <>
      <KepalaHalaman judul="Analitik pengguna" teks="Halaman yang dibuka, tombol yang diklik, dan fitur yang dipakai, dicatat tanpa merekam isi data pelanggan." />
      <Suspense fallback={<KerangkaAnalitik />}>
        <IsiAnalitik searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
