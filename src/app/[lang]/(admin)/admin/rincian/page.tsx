import { Suspense } from "react";
import { KepalaHalaman } from "@/components/pola";
import { KerangkaKpi, KpiRingkasan } from "../kpi";
import { PilihPeriode } from "../periode-klien";

/** Semua angka layanan per periode; dibuka dari kartu di Ringkasan. */
export default function HalamanRincian() {
  return (
    <>
      <KepalaHalaman judul="Angka lengkap" teks="Pendapatan, pelanggan, pemakaian AI, dan laba per periode." />
      <Suspense fallback={<KerangkaKpi />}>
        <div className="space-y-6">
          <PilihPeriode />
          <KpiRingkasan />
        </div>
      </Suspense>
    </>
  );
}
