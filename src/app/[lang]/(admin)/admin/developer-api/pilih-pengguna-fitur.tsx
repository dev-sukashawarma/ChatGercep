"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, Loader2, Search } from "@/components/ikon";
import Link from "@/components/link";
import { Avatar, JudulBagian } from "@/components/pola";

export interface BarisPenggunaFitur {
  id: number;
  email: string;
  nama: string;
  akses_api: boolean;
  /** Jumlah fitur khusus; null = ikut global. */
  fitur_khusus: number | null;
}

/**
 * Pemilih akun untuk aturan fitur per pengguna. Tanpa kata kunci: akun yang diatur khusus lalu akun yang punya akses
 * portal (dari server). Cari langsung lewat rute pencarian Akses pengguna (debounce 200 ms, permintaan lama dibatalkan).
 */
export function PilihPenggunaFitur({ awal, total, global }: { awal: BarisPenggunaFitur[]; total: number; global: number }) {
  const [cari, setCari] = useState("");
  const [hasil, setHasil] = useState<BarisPenggunaFitur[] | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [gagal, setGagal] = useState(false);
  const pertama = useRef(true);

  useEffect(() => {
    if (pertama.current) {
      pertama.current = false;
      return;
    }
    const kata = cari.trim();
    if (!kata) return; // tanpa kata kunci: daftar awal dari server (lihat `daftar` di bawah)
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setMemuat(true);
      setGagal(false);
      try {
        const r = await fetch(`/api/admin/developer-api/pengguna?${new URLSearchParams({ q: kata })}`, { signal: ctrl.signal, cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        setHasil(((await r.json()) as { daftar: BarisPenggunaFitur[] }).daftar);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setGagal(true);
      } finally {
        if (!ctrl.signal.aborted) setMemuat(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [cari]);

  const kata = cari.trim();
  const daftar = kata ? (hasil ?? awal) : awal;
  const sibuk = memuat && !!kata;
  return (
    <section>
      <JudulBagian
        judul="Aturan fitur per pengguna"
        teks={`Pilih akun untuk membuka atau menutup fitur khusus. Akun tanpa aturan khusus mengikuti daftar global (${global} fitur).`}
      />
      <div className="relative max-w-xl pb-3">
        <Search className="pointer-events-none absolute top-[25px] left-4 size-5 -translate-y-1/2 text-faint" aria-hidden />
        <input
          type="search"
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          placeholder="Cari nama atau email akun…"
          aria-label="Cari akun"
          autoComplete="off"
          className="field !pr-10 !pl-12"
        />
        {sibuk && <Loader2 className="absolute top-[25px] right-3 size-4 -translate-y-1/2 animate-spin text-faint" aria-hidden />}
      </div>
      {gagal && kata && <p className="t-ik mb-3 rounded-[14px] bg-danger-soft px-5 py-3 text-danger">Gagal memuat daftar akun. Coba lagi.</p>}
      {!kata && daftar.length > 0 && <p className="t-ik border-b border-line pb-2 text-muted">Diatur khusus & punya akses portal</p>}
      {daftar.length ? (
        <ul data-analitik-privat aria-busy={sibuk} className={`transition-opacity ${sibuk ? "opacity-60" : ""}`}>
          {daftar.map((u) => (
            <li key={u.id}>
              <Link prefetch={false} href={`/admin/developer-api?tab=fitur&lingkup=pengguna&u=${u.id}`} className="flex min-h-[76px] items-center gap-4 border-b border-line py-3">
                <Avatar nama={u.nama || u.email} />
                <span className="min-w-0 flex-1">
                  <span className="t-lb block truncate">{u.nama || u.email.split("@")[0]}</span>
                  <span className="t-ik block truncate text-muted">
                    {u.email}
                    {!u.akses_api && <span className="text-faint"> · tanpa akses portal</span>}
                  </span>
                </span>
                {u.fitur_khusus !== null ? (
                  <span className="t-lm inline-flex h-7 shrink-0 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover tabular-nums">
                    Khusus {u.fitur_khusus}/{total}
                  </span>
                ) : (
                  <span className="t-lm inline-flex h-7 shrink-0 items-center rounded-lg bg-subtle px-2.5 text-muted">Ikut global</span>
                )}
                <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-in border-y border-line py-7 text-muted">
          {sibuk ? "Memuat…" : kata ? `Tidak ada akun yang cocok dengan "${kata}".` : "Belum ada akun dengan aturan khusus atau akses portal. Cari akun di atas."}
        </p>
      )}
    </section>
  );
}
