"use client";

import { useEffect, useRef, useState } from "react";
import { AJARI, type IdBagian, LABEL_BAGIAN, TUR_BAGIAN, bukaBagian, catatHalamanNomor, diAjari, turUntuk } from "./bagian-nomor";
import { useBahasa } from "./bahasa";
import { KepalaHalaman } from "./pola";

export interface TabNomorDef {
  id: IdBagian;
  /** Satu kalimat di bawah judul; tanpa ini bagiannya punya kepala sendiri (Chat, Informasi Usaha). */
  teks?: { id: string; en: string };
  /** Memenuhi layar tanpa jarak tepi (Chat). */
  penuh?: boolean;
  isi: React.ReactNode;
}

/** Tautan lama ke bagian halaman tetap mendarat di tempat yang benar. */
const ALIAS: Record<string, IdBagian> = { histori: "percakapan", uji: "uji-bot", funnel: "pelanggan", laporan: "pelanggan" };

/** Buka bagian dari komponen lain di halaman ini (mis. kartu "Langkah memulai"). */
export const bukaTabNomor = (id: string): void => bukaBagian((ALIAS[id] ?? id) as IdBagian);

/**
 * Isi halaman nomor: satu bagian tampil per layar, dipilih dari sidebar (desktop) atau bilah bawah (HP). Semua bagian
 * sudah dirender server dan tetap terpasang saat berpindah (hanya disembunyikan), jadi pindah bagian instan, tanpa
 * permintaan baru, dan isian form tidak hilang. Bagian aktif disimpan di hash URL (#knowledge) supaya bisa dibagikan,
 * bertahan saat dimuat ulang, dan tombol Kembali peramban bekerja.
 */
export function TabNomor({ numberId, nama, awal: awalServer, tab }: { numberId: number; nama: string; /** Bagian yang dibuka bila alamatnya tanpa hash. */ awal: IdBagian; tab: TabNomorDef[] }) {
  const { b, t } = useBahasa();
  // Dibekukan: nomor yang baru tersambung mengubah `awal` dari server, tetapi layar tidak boleh melompat sendiri.
  const [awal] = useState(awalServer);
  const [aktif, setAktif] = useState<IdBagian>(awal);
  const [daftar] = useState(() => tab.map((x) => x.id));

  useEffect(() => {
    const sah = (id: string): id is IdBagian => (daftar as string[]).includes(id);
    const dariHash = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      const id = ALIAS[h] ?? h;
      setAktif(sah(id) ? id : awal);
    };
    const buka = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (!sah(id)) return;
      setAktif(id);
      if (location.hash !== `#${id}`) history.pushState(null, "", `#${id}`);
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    const tur = (e: Event) => {
      const s = (e as CustomEvent<string>).detail;
      const id = daftar.find((x) => TUR_BAGIAN[x]?.includes(s));
      if (id) setAktif(id);
    };
    dariHash();
    window.addEventListener("hashchange", dariHash);
    window.addEventListener("popstate", dariHash);
    window.addEventListener("nomor:tab", buka);
    window.addEventListener("tur:sasaran", tur);
    return () => {
      window.removeEventListener("hashchange", dariHash);
      window.removeEventListener("popstate", dariHash);
      window.removeEventListener("nomor:tab", buka);
      window.removeEventListener("tur:sasaran", tur);
    };
  }, [awal, daftar]);

  // Sidebar & bilah bawah menandai menu dari catatan ini.
  useEffect(() => {
    catatHalamanNomor({ id: numberId, nama, aktif, ada: daftar });
  }, [numberId, nama, aktif, daftar]);
  useEffect(() => () => catatHalamanNomor(null), []);

  // HP: pilihan yang sedang dibuka selalu terlihat di deretan submenu (geser ke samping saja, halaman tidak ikut bergulir).
  const deretan = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = deretan.current;
    const p = d?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (d && p) d.scrollLeft = p.offsetLeft - (d.clientWidth - p.offsetWidth) / 2;
  }, [aktif]);

  const kini = tab.find((x) => x.id === aktif) ?? tab[0];
  return (
    <div data-penuh={kini.penuh ? "" : undefined} className={kini.penuh ? "flex flex-col" : undefined}>
      {/* HP: submenu "Ajari AI" dipilih di atas isi; di desktop sudah ada di sidebar. */}
      {diAjari(aktif) && (
        <div ref={deretan} role="group" aria-label={t("Ajari AI", "Teach the AI")} className="relative -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:hidden [&::-webkit-scrollbar]:hidden">
          {AJARI.filter((x) => daftar.includes(x)).map((x) => {
            const ya = x === aktif || (x === "knowledge" && aktif === "uji-bot");
            return (
              <button key={x} type="button" aria-pressed={ya} data-tur-tab={turUntuk([x])} data-analitik={`Bagian: ${LABEL_BAGIAN[x].id}`} onClick={() => bukaBagian(x)} className={`h-10 shrink-0 rounded-[10px] px-3.5 whitespace-nowrap ${ya ? "t-lk bg-accent-soft text-accent-hover" : "t-ik bg-subtle text-muted"}`}>
                {LABEL_BAGIAN[x][b]}
              </button>
            );
          })}
        </div>
      )}
      {kini.teks && <KepalaHalaman judul={LABEL_BAGIAN[kini.id][b]} teks={kini.teks[b]} />}
      {tab.map((x) => (
        <section key={x.id} id={`panel-${x.id}`} aria-label={LABEL_BAGIAN[x.id][b]} hidden={aktif !== x.id} className={x.penuh ? "min-h-0 flex-1 [&:not([hidden])]:block" : undefined}>
          {x.isi}
        </section>
      ))}
    </div>
  );
}
