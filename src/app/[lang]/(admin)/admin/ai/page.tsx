import { Suspense } from "react";
import { KepalaHalaman } from "@/components/pola";
import { MesinAi } from "../bagian";

export default function HalamanAi() {
  return (
    <>
      <KepalaHalaman judul="Mesin AI" teks="Pilih penyedia AI untuk semua nomor, model utama dan cadangan, serta pantau biaya per balasan." />
      <div className="max-w-2xl">
        <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-subtle/60" />}>
          <MesinAi />
        </Suspense>
      </div>
    </>
  );
}
