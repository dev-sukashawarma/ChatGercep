"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Check, ChevronDown, Search } from "@/components/ikon";
import { useBahasa } from "./bahasa";

export interface ItemOpsi {
  id: string;
  label: string;
  sub?: string;
  lencana?: string;
  /** Tampil redup dan tidak bisa dipilih. */
  mati?: boolean;
}

/** Lebih dari sekian pilihan = kolom cari muncul. */
const BATAS_TANPA_CARI = 5;
/** Lebar minimal daftar (px): kolom sempit tetap punya daftar yang terbaca. */
const LEBAR_CARI = 224;
const LEBAR_BIASA = 152;

/** Huruf kecil tanpa tanda aksen, supaya "Bandar" ketemu dengan "bandar". */
const rapikan = (s: string): string => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * Dropdown di seluruh dashboard (design system FigCraft: Komponen, "Pilihan"), pengganti <select> bawaan browser:
 * - kolom cari muncul sendiri bila pilihan > 5 dan langsung bisa diketik; yang awalannya cocok tampil lebih dulu;
 * - membuka ke atas / rata kanan bila ruangnya tidak cukup (HP), navigasi penuh keyboard (Panah, Enter, Escape);
 * - `name` = ikut terkirim di <form> lewat input tersembunyi; `ikon` = bentuk ruas (nama & ikon di dalam kotak, untuk
 *   beberapa pilihan yang menyatu dalam satu kotak seperti di Cari leads).
 */
export function PilihOpsi({
  id,
  name,
  nilai,
  onUbah,
  opsi,
  label,
  placeholder: placeholderProp,
  disabled,
  ikon,
  analitik = label,
}: {
  id?: string;
  name?: string;
  nilai: string;
  onUbah?: (id: string) => void;
  opsi: readonly ItemOpsi[];
  label: string;
  placeholder?: string;
  disabled?: boolean;
  ikon?: ReactNode;
  /** Nama di analitik; wajib diisi bila `label` memuat data pelanggan. */
  analitik?: string;
}) {
  const { t } = useBahasa();
  const placeholder = placeholderProp ?? t("Pilih opsi…", "Choose an option…");
  const [lokal, setLokal] = useState(nilai);
  const aktif = onUbah ? nilai : lokal;
  const [buka, setBuka] = useState(false);
  const [cari, setCari] = useState("");
  const [sorot, setSorot] = useState(0);
  const [keAtas, setKeAtas] = useState(false);
  const [rataKanan, setRataKanan] = useState(false);
  const akar = useRef<HTMLDivElement>(null);
  const tombol = useRef<HTMLButtonElement>(null);
  const daftar = useRef<HTMLUListElement>(null);
  const kolomCari = useRef<HTMLInputElement>(null);
  const idDaftar = useId();

  const pakaiCari = opsi.length > BATAS_TANPA_CARI;
  const q = rapikan(cari);
  const cocok = q ? opsi.filter((o) => rapikan(`${o.label} ${o.id} ${o.sub ?? ""} ${o.lencana ?? ""}`).includes(q)) : opsi;
  const depan = (o: ItemOpsi) => rapikan(o.label).startsWith(q);
  const tampil = q ? [...cocok.filter(depan), ...cocok.filter((o) => !depan(o))] : opsi;
  const lebar = pakaiCari ? LEBAR_CARI : LEBAR_BIASA;
  const terpilih = opsi.find((o) => o.id === aktif);

  useEffect(() => {
    if (!buka) return;
    const luar = (e: MouseEvent) => {
      if (!akar.current?.contains(e.target as Node)) setBuka(false);
    };
    document.addEventListener("pointerdown", luar);
    (pakaiCari ? kolomCari.current : daftar.current)?.focus({ preventScroll: true });
    return () => document.removeEventListener("pointerdown", luar);
  }, [buka, pakaiCari]);

  useEffect(() => {
    if (buka) daftar.current?.querySelector<HTMLElement>(`[data-i="${sorot}"]`)?.scrollIntoView({ block: "nearest" });
  }, [buka, sorot]);

  const bukaDaftar = () => {
    if (disabled) return;
    // Ruang di bawah tombol kurang dari tinggi daftar (mis. di HP dekat bilah bawah) dan di atas lebih lega: buka ke atas.
    const r = tombol.current?.getBoundingClientRect();
    if (r) {
      const bawah = window.innerHeight - r.bottom - 80; // bilah menu bawah di HP
      setKeAtas(bawah < 300 && r.top > bawah);
      setRataKanan(r.left + Math.max(r.width, lebar) > window.innerWidth - 8);
    }
    setCari("");
    setSorot(Math.max(0, opsi.findIndex((o) => o.id === aktif)));
    setBuka(true);
  };
  const tutup = () => {
    setBuka(false);
    tombol.current?.focus();
  };
  const pilih = (o: ItemOpsi) => {
    if (o.mati) return;
    if (onUbah) onUbah(o.id);
    else setLokal(o.id);
    tutup();
  };
  const tombolDaftar = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const arah = e.key === "ArrowDown" ? 1 : -1;
      setSorot((i) => {
        for (let k = 1; k <= tampil.length; k++) {
          const j = (((i + arah * k) % tampil.length) + tampil.length) % tampil.length;
          if (!tampil[j].mati) return j;
        }
        return i;
      });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (tampil[sorot]) pilih(tampil[sorot]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      tutup();
    } else if (e.key === "Tab") {
      setBuka(false);
    }
  };

  return (
    <div ref={akar} className="relative">
      {name !== undefined && <input type="hidden" name={name} value={aktif} />}
      <button
        ref={tombol}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={buka}
        aria-controls={idDaftar}
        onClick={() => (buka ? setBuka(false) : bukaDaftar())}
        onKeyDown={(e) => {
          if (!buka && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            bukaDaftar();
          }
        }}
        className={
          ikon
            ? "group relative flex h-[70px] w-full items-center gap-3 rounded-xl pr-3.5 pl-4 text-left -outline-offset-2 aria-expanded:shadow-[inset_0_0_0_2px_var(--c-accent)] disabled:cursor-not-allowed"
            : "field flex items-center justify-between gap-3 text-left disabled:cursor-not-allowed"
        }
      >
        {ikon && (
          <span aria-hidden className="shrink-0 text-accent [&>svg]:size-5">
            {ikon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          {ikon && <span className="t-im block truncate text-muted">{label}</span>}
          {terpilih ? (
            <span className={`block truncate ${ikon ? "t-ln" : ""} ${disabled ? "text-faint" : ""}`}>
              {terpilih.label}
              {terpilih.sub && !ikon && <span className="t-ik ml-2 text-muted">{terpilih.sub}</span>}
            </span>
          ) : (
            <span className="block truncate text-muted">{placeholder}</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {terpilih?.lencana && <span className="t-lm rounded-lg bg-subtle px-2 py-0.5 text-muted">{terpilih.lencana}</span>}
          <ChevronDown className={`size-4 text-muted transition-transform ${buka ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>

      {buka && (
        <div
          style={{ minWidth: `max(100%, ${lebar}px)` }}
          className={`absolute z-50 max-w-[calc(100vw-2rem)] animate-masuk rounded-2xl bg-surface p-2 text-fg shadow-[0_18px_48px_rgba(74,46,18,0.2),0_2px_6px_rgba(74,46,18,0.08)] ${rataKanan ? "right-0" : "left-0"} ${keAtas ? "bottom-[calc(100%+7px)]" : "top-[calc(100%+7px)]"}`}
        >
          {pakaiCari && (
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted" aria-hidden />
              <input
                ref={kolomCari}
                type="text"
                role="combobox"
                aria-expanded
                aria-autocomplete="list"
                aria-activedescendant={tampil[sorot] ? `${idDaftar}-${sorot}` : undefined}
                value={cari}
                onChange={(e) => {
                  // Mengetik di sini bukan perubahan isi formulir yang memuatnya.
                  e.stopPropagation();
                  setCari(e.target.value);
                  setSorot(0);
                  daftar.current?.scrollTo({ top: 0 });
                }}
                onKeyDown={tombolDaftar}
                placeholder={t("Ketik untuk mencari", "Type to search")}
                aria-label={t(`Cari ${label}`, `Search ${label}`)}
                aria-controls={idDaftar}
                autoComplete="off"
                spellCheck={false}
                className="t-in h-11 w-full rounded-[10px] bg-santan pr-3 pl-[42px] outline-none placeholder:text-faint focus:shadow-[inset_0_0_0_1.5px_var(--c-line-strong)]"
              />
            </div>
          )}
          <ul
            ref={daftar}
            id={idDaftar}
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            onKeyDown={tombolDaftar}
            // Membuka ke atas: tingginya tetap, supaya kolom cari tidak bergeser saat hasilnya menyusut.
            className={`max-h-[min(18rem,50svh)] space-y-0.5 overflow-y-auto overscroll-contain outline-none ${keAtas && pakaiCari ? "h-[min(18rem,50svh)]" : ""}`}
          >
            {tampil.map((o, i) => {
              const dipilih = o.id === aktif;
              return (
                <li
                  key={o.id}
                  id={`${idDaftar}-${i}`}
                  data-i={i}
                  role="option"
                  data-analitik={`${analitik}: pilih opsi`}
                  aria-selected={dipilih}
                  aria-disabled={o.mati || undefined}
                  onMouseMove={() => !o.mati && i !== sorot && setSorot(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pilih(o)}
                  className={`flex min-h-11 items-center justify-between gap-3 rounded-[10px] px-3 py-1.5 ${o.mati ? "cursor-not-allowed text-faint opacity-60" : "cursor-pointer"} ${dipilih ? "bg-accent-soft text-accent-hover" : i === sorot ? "bg-subtle" : ""} ${dipilih && i === sorot ? "shadow-[inset_0_0_0_1.5px_var(--c-accent)]" : ""}`}
                >
                  <span className="min-w-0">
                    <span className={`block truncate ${dipilih ? "t-ln" : "t-in"}`}>{o.label}</span>
                    {o.sub && <span className="t-im block truncate text-muted">{o.sub}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {o.lencana && <span className="t-lm rounded-lg bg-subtle px-2 py-0.5 text-muted">{o.lencana}</span>}
                    {dipilih && <Check className="size-5 text-accent" aria-hidden />}
                  </span>
                </li>
              );
            })}
            {!tampil.length && (
              <li role="presentation" className="px-3 pt-4 pb-5 text-center">
                <span className="t-ln block">{t("Tidak ditemukan", "Nothing found")}</span>
                <span className="t-ik mt-0.5 block text-muted">{t(`Tidak ada pilihan yang cocok dengan “${cari.trim()}”.`, `No options match “${cari.trim()}”.`)}</span>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
