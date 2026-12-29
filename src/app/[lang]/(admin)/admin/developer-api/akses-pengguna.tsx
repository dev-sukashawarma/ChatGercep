"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Search } from "@/components/ikon";
import { Avatar, JudulBagian, kelasButir, kelasSegmen } from "@/components/pola";
import { aturAksesAction } from "@/app/actions-developer";
import { Saklar } from "@/components/ui";

export interface AkunPilihan {
  id: number;
  email: string;
  nama: string;
  peran: string;
  akses_api: boolean;
}

const BATAS = 30;
const LABEL_PERAN: Record<string, string> = { admin: "Admin", developer: "Developer" };
const SARING = [
  { nilai: false, label: "Semua" },
  { nilai: true, label: "Punya akses" },
] as const;

/**
 * Pemilih akses portal Developer API: daftar akun + cari langsung (debounce 200 ms; permintaan lama dibatalkan lewat
 * AbortController supaya hasil yang telat tidak menimpa yang baru). Sakelar per akun = beri/cabut akses, optimistis
 * dan dikembalikan bila server menolak.
 */
export function AksesPengguna({ awal, jumlahAwal }: { awal: AkunPilihan[]; jumlahAwal: number }) {
  const [cari, setCari] = useState("");
  const [hanyaAkses, setHanyaAkses] = useState(false);
  const [daftar, setDaftar] = useState(awal);
  const [jumlah, setJumlah] = useState(jumlahAwal);
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [proses, setProses] = useState<ReadonlySet<number>>(new Set());
  const [, mulai] = useTransition();
  const pertama = useRef(true);

  useEffect(() => {
    if (pertama.current) {
      pertama.current = false;
      return;
    }
    const ctrl = new AbortController();
    const kata = cari.trim();
    const t = setTimeout(
      async () => {
        setMemuat(true);
        try {
          const q = new URLSearchParams({ q: kata });
          if (hanyaAkses) q.set("akses", "1");
          const r = await fetch(`/api/admin/developer-api/pengguna?${q}`, { signal: ctrl.signal, cache: "no-store" });
          if (!r.ok) throw new Error(String(r.status));
          const d = (await r.json()) as { daftar: AkunPilihan[]; jumlahAkses: number };
          setDaftar(d.daftar);
          setJumlah(d.jumlahAkses);
        } catch (e) {
          if ((e as Error).name !== "AbortError") setPesan({ ok: false, teks: "Gagal memuat daftar akun. Coba lagi." });
        } finally {
          if (!ctrl.signal.aborted) setMemuat(false);
        }
      },
      kata ? 200 : 0,
    );
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [cari, hanyaAkses]);

  const ubah = (akun: AkunPilihan, aktif: boolean) => {
    const ganti = (v: boolean) => setDaftar((d) => d.map((x) => (x.id === akun.id ? { ...x, akses_api: v } : x)));
    ganti(aktif);
    setJumlah((n) => n + (aktif ? 1 : -1));
    setProses((s) => new Set(s).add(akun.id));
    setPesan(null);
    mulai(async () => {
      const h = await aturAksesAction(akun.id, aktif);
      if (!h.ok) {
        ganti(!aktif);
        setJumlah((n) => n - (aktif ? 1 : -1));
      }
      setPesan({ ok: h.ok, teks: h.pesan ?? (h.ok ? "Tersimpan." : "Gagal.") });
      setProses((s) => {
        const b = new Set(s);
        b.delete(akun.id);
        return b;
      });
    });
  };

  const kata = cari.trim();
  return (
    <section>
      <JudulBagian
        judul="Akses portal"
        teks="Hanya akun yang dinyalakan di sini yang melihat menu Developer API di workspace-nya."
        aksi={<span className="t-lm inline-flex h-7 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover">{jumlah.toLocaleString("id-ID")} punya akses</span>}
      />

      <div className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center">
        <div className="relative w-full min-w-0 max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-faint" aria-hidden />
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama atau email…"
            aria-label="Cari akun"
            autoComplete="off"
            className="field !pr-10 !pl-12"
          />
          {memuat && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-faint" aria-hidden />}
        </div>
        <div role="radiogroup" aria-label="Saring akun" className={`${kelasSegmen} shrink-0 self-start sm:self-auto`}>
          {SARING.map((o) => (
            <button key={o.label} type="button" role="radio" aria-checked={hanyaAkses === o.nilai} onClick={() => setHanyaAkses(o.nilai)} className={kelasButir(hanyaAkses === o.nilai)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {pesan && (
        <p role="status" className={`t-ik mb-3 rounded-[14px] px-5 py-3 ${pesan.ok ? "bg-accent-soft text-accent-hover" : "bg-danger-soft text-danger"}`}>
          {pesan.teks}
        </p>
      )}

      {daftar.length ? (
        <ul data-analitik-privat aria-busy={memuat} className={`border-t border-line transition-opacity ${memuat ? "opacity-60" : ""}`}>
          {daftar.map((u) => (
            <li key={u.id} className="flex min-h-[76px] items-center gap-4 border-b border-line py-3">
              <Avatar nama={u.nama || u.email} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="t-lb truncate">{u.nama || u.email.split("@")[0]}</span>
                  {LABEL_PERAN[u.peran] && <span className="t-lm shrink-0 rounded-lg bg-subtle px-2 py-0.5 text-muted">{LABEL_PERAN[u.peran]}</span>}
                </span>
                <span className="t-ik block truncate text-muted">{u.email}</span>
              </span>
              <span className={`t-lm hidden sm:inline ${u.akses_api ? "text-accent" : "text-faint"}`}>{u.akses_api ? "Punya akses" : "Tanpa akses"}</span>
              <Saklar aktif={u.akses_api} onUbah={(v) => ubah(u, v)} disabled={proses.has(u.id)} label={`Akses Developer API untuk ${u.email}`} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-in border-y border-line py-7 text-muted">
          {memuat ? "Memuat…" : kata ? `Tidak ada akun yang cocok dengan "${kata}".` : hanyaAkses ? "Belum ada akun yang diberi akses." : "Belum ada akun."}
        </p>
      )}
      {daftar.length >= BATAS && <p className="t-im pt-3 text-faint">Menampilkan {BATAS} akun teratas. Ketik nama atau email untuk mempersempit.</p>}
    </section>
  );
}
