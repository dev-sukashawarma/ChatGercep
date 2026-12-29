import { Suspense } from "react";
import { KepalaHalaman } from "@/components/pola";
import { MetodeBayar } from "../bagian";
import { DaftarTransaksi, RingkasanTransaksi } from "./bagian-transaksi";
import { PengembalianDana } from "./pengembalian";

export default function HalamanTransaksi(props: PageProps<"/[lang]/admin/transaksi">) {
  return (
    <div>
      <KepalaHalaman judul="Transaksi" teks="Siapa membeli paket apa, berapa, lewat apa, dan kapan." />
      <div className="space-y-10">
        <Suspense fallback={<div aria-hidden className="grid gap-4 lg:grid-cols-[1fr_2fr]"><div className="h-[212px] animate-denyut rounded-[20px] bg-kunyit-soft" /><div className="h-[212px] animate-denyut rounded-[20px] bg-santan" /></div>}>
          <RingkasanTransaksi />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-santan" />}>
          <DaftarTransaksi searchParams={props.searchParams} />
        </Suspense>
        <div id="pengembalian" className="scroll-mt-24">
          <Suspense fallback={<div aria-hidden className="h-40 animate-denyut rounded-[20px] bg-santan" />}>
            <PengembalianDana />
          </Suspense>
        </div>
        <Suspense fallback={<div aria-hidden className="h-72 animate-denyut rounded-[20px] bg-santan" />}>
          <MetodeBayar />
        </Suspense>
      </div>
    </div>
  );
}
