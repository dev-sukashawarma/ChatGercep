"use client";

import { useEffect, useRef, useState } from "react";
import { useBahasa } from "./bahasa";

export interface TabBilahDef {
  id: string;
  label: { id: string; en: string };
  ikon: React.ReactNode;
  /** Angka kecil di samping label (mis. jumlah dokumen); null = tidak tampil. */
  hitung?: number | null;
  /** Nilai data-tur bagian di dalam tab ini: tur panduan membuka tab ini saat menyorotnya. */
  tur?: string[];
  isi: React.ReactNode;
}

/**
 * Tab mendatar (halaman admin > pengguna): satu bagian tampil per layar. Semua isi tab sudah dirender server dan tetap terpasang saat
 * berpindah (hanya disembunyikan), jadi pindah tab instan, tanpa permintaan baru, dan isian form tidak hilang.
 * Tab aktif disimpan di hash URL (#knowledge) supaya bisa dibagikan dan bertahan saat dimuat ulang.
 */
export function TabBilah({ tab }: { tab: TabBilahDef[] }) {
  const { b, t } = useBahasa();
  const [aktif, setAktif] = useState(tab[0].id);
  const nav = useRef<HTMLDivElement>(null);
  const daftar = useRef(tab.map((x) => ({ id: x.id, tur: x.tur ?? [] })));

  useEffect(() => {
    const sah = (id: string) => daftar.current.some((x) => x.id === id);
    const dariHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      if (sah(h)) setAktif(h);
    };
    dariHash();
    window.addEventListener("hashchange", dariHash);
    return () => {
      window.removeEventListener("hashchange", dariHash);
    };
  }, []);

  // Di HP daftar tab bisa digeser: jaga yang aktif tetap terlihat.
  useEffect(() => {
    const w = nav.current?.querySelector<HTMLElement>("[data-geser]");
    const el = w?.querySelector<HTMLElement>(`[data-id="${aktif}"]`);
    if (w && el && (el.offsetLeft < w.scrollLeft || el.offsetLeft + el.offsetWidth > w.scrollLeft + w.clientWidth)) {
      w.scrollTo({ left: el.offsetLeft - 16, behavior: "smooth" });
    }
  }, [aktif]);

  const pilih = (id: string) => {
    setAktif(id);
    history.replaceState(null, "", `#${id}`);
    const n = nav.current;
    // Tab bar menempel di atas; bila halaman sudah tergulir melewatinya, kembali ke awal isi tab.
    if (n && n.getBoundingClientRect().top < 0) n.scrollIntoView({ block: "start" });
  };

  return (
    <div>
      <div
        ref={nav}
        className="sticky top-14 z-20 -mx-4 scroll-mt-14 border-b border-line bg-canvas/95 px-4 backdrop-blur-md sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:scroll-mt-0 lg:px-10"
      >
        <div role="tablist" aria-label={t("Bagian halaman", "Page sections")} data-geser className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tab.map((x) => {
            const ya = aktif === x.id;
            return (
              <button
                key={x.id}
                type="button"
                role="tab"
                id={`tab-${x.id}`}
                data-id={x.id}
                data-tur-tab={x.tur?.join(" ") || undefined}
                data-analitik={`Tab ${x.label.id}`}
                aria-selected={ya}
                aria-controls={`panel-${x.id}`}
                tabIndex={ya ? 0 : -1}
                onClick={() => pilih(x.id)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                  e.preventDefault();
                  const i = tab.findIndex((y) => y.id === aktif);
                  const j = (i + (e.key === "ArrowRight" ? 1 : tab.length - 1)) % tab.length;
                  pilih(tab[j].id);
                  document.getElementById(`tab-${tab[j].id}`)?.focus();
                }}
                className={`t-ln relative inline-flex h-12 shrink-0 items-center gap-2 px-3 transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:rounded-t-full ${
                  ya ? "text-accent-hover after:bg-accent" : "text-muted after:bg-transparent hover:text-fg"
                }`}
              >
                <span className={`inline-flex [&_svg]:size-4 ${ya ? "text-accent" : "text-faint"}`}>{x.ikon}</span>
                {x.label[b]}
                {x.hitung != null && x.hitung > 0 && (
                  <span className={`t-lm rounded-lg px-1.5 py-0.5 tabular-nums ${ya ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>{x.hitung}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {tab.map((x) => (
        <div key={x.id} role="tabpanel" id={`panel-${x.id}`} aria-labelledby={`tab-${x.id}`} hidden={aktif !== x.id} className="pt-6">
          {x.isi}
        </div>
      ))}
    </div>
  );
}
