"use client";

import Link from "@/components/link";
import { WifiOff } from "@/components/ikon";
import { useBahasa } from "./bahasa";
import { Pemberitahuan } from "./pola";
import { useSesiNomor } from "./wa-status";

/** Nomor yang dipilih tidak tersambung ke WhatsApp: AI tidak bisa membalas sampai disambungkan lagi. */
export function BannerSambungan({ id }: { id: number }) {
  const { t } = useBahasa();
  const s = useSesiNomor(id)?.status;
  if (!s || s === "WORKING" || s === "STARTING") return null;
  return (
    <Pemberitahuan
      jenis="merah"
      ikon={<WifiOff aria-hidden />}
      judul={t("WhatsApp belum terhubung", "WhatsApp isn't connected")}
      teks={t("Chat tetap masuk ke HP, tetapi AI tidak bisa membalas sampai disambungkan.", "Chats still reach your phone, but the AI can't reply until it's connected.")}
      aksi={
        <Link href={`/nomor/${id}#koneksi`} className="btn btn-ghost btn-kecil">
          {t("Sambungkan", "Connect")}
        </Link>
      }
    />
  );
}
