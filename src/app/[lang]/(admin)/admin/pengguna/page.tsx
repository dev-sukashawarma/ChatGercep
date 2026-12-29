import { Suspense } from "react";
import { KepalaHalaman } from "@/components/pola";
import { BuatAkun, TabelPengguna } from "../bagian";

export default function HalamanPengguna(props: PageProps<"/[lang]/admin/pengguna">) {
  return (
    <div>
      <KepalaHalaman
        judul="Pengguna"
        teks="Cari akun lalu kelola paket, kuota, password, atau blokirnya."
        aksi={
          <Suspense fallback={null}>
            <BuatAkun />
          </Suspense>
        }
      />
      <Suspense fallback={<div aria-hidden className="h-[480px] animate-denyut rounded-[20px] bg-santan" />}>
        <TabelPengguna searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
