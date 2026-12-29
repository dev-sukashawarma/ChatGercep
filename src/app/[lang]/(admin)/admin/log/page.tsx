import { Suspense } from "react";
import { KepalaHalaman } from "@/components/pola";
import { Log } from "../bagian";

export default function HalamanLog() {
  return (
    <>
      <KepalaHalaman judul="Log admin" teks="Jejak semua tindakan admin." />
      <Suspense fallback={<div aria-hidden className="h-96 animate-denyut rounded-[20px] bg-subtle/60" />}>
        <Log batas={100} />
      </Suspense>
    </>
  );
}
