import { Suspense } from "react";
import { KepalaHalaman } from "@/components/pola";
import { KelolaPaket, KelolaPaketCustom, KelolaVoucher } from "../bagian";

export default function HalamanPaket() {
  return (
    <div>
      <KepalaHalaman judul="Paket & harga" teks="Harga paket langganan, simulasi margin, voucher, dan paket Custom." />
      <div className="space-y-5">
        <Suspense fallback={<div aria-hidden className="h-[400px] animate-denyut rounded-[20px] bg-santan" />}>
          <KelolaPaket />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-20 animate-denyut rounded-[20px] bg-santan" />}>
          <KelolaVoucher />
        </Suspense>
        <Suspense fallback={<div aria-hidden className="h-20 animate-denyut rounded-[20px] bg-santan" />}>
          <KelolaPaketCustom />
        </Suspense>
      </div>
    </div>
  );
}
