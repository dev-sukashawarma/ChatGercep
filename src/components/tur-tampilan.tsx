"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useBahasa } from "./bahasa";
import { TUR_TAMPILAN } from "./isi-tur";
import { useTurOpsional } from "./tur";

/** Datang dari pengumuman "Tampilan baru" (/dashboard?tur=tampilan): putar tur sorotannya sekali, lalu buang parameternya. */
export function TurTampilan() {
  const { t } = useBahasa();
  const tur = useTurOpsional();
  const diminta = useSearchParams().get("tur") === "tampilan";
  useEffect(() => {
    if (!diminta || !tur) return;
    const id = setTimeout(() => {
      tur.mulai("tampilan", TUR_TAMPILAN(t));
      const u = new URL(location.href);
      u.searchParams.delete("tur");
      history.replaceState(history.state, "", u);
    }, 900);
    return () => clearTimeout(id);
  }, [diminta, tur, t]);
  return null;
}
