"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, Loader2 } from "@/components/ikon";
import { matikanIntiAction, ubahIntiAction } from "@/app/actions";
import { angka, waktuSingkatWib } from "@/lib/format";
import type { BuktiBelajar, ItemInti } from "@/lib/pelajaran-inti";
import type { AlasanTolak } from "@/lib/rangkum-def";
import { useBahasa } from "./bahasa";
import { TUR_BELAJAR } from "./isi-tur";
import { JudulBagian, KotakInfo } from "./pola";
import { useTurOpsional } from "./tur";
import { TombolKonfirmasi } from "./ui";

/** Yang langsung terlihat; sisanya dilipat. */
const TAMPIL_AWAL = 5;

const ALASAN: Record<AlasanTolak, { id: string; en: string }> = {
  tanpa_bukti: { id: "Tidak sepenuhnya tertulis di balasan Anda", en: "Not fully backed by your replies" },
  angka: { id: "Memuat angka yang tidak pernah Anda tulis", en: "Contains a number you never wrote" },
  kabar: { id: "Kabar untuk satu pesanan saja", en: "An update about a single order" },
  pribadi: { id: "Memuat data pribadi, tautan, atau harga", en: "Contains personal data, a link, or a price" },
  bertentangan: { id: "Berbeda dengan Informasi Usaha", en: "Conflicts with your Business Info" },
  khusus: { id: "Hanya berlaku untuk satu pelanggan", en: "Only applies to one customer" },
};

/** Bukti bahwa AI belajar: tanya-jawab hasil rangkuman, seberapa sering jadi acuan, yang ditolak, dan gaya mengetik admin. */
export function PanelBuktiBelajar({ numberId, bukti, kini }: { numberId: number; bukti: BuktiBelajar; kini: number }) {
  const { b, t } = useBahasa();
  const [hilang, setHilang] = useState<ReadonlySet<number>>(new Set());
  const aktif = bukti.aktif.filter((x) => !hilang.has(x.id));
  const buang = (id: number) => setHilang((h) => new Set(h).add(id));
  const tur = useTurOpsional();
  const turDiminta = useSearchParams().get("tur") === "belajar";
  // Datang dari pengumuman "Fitur baru" (?tur=belajar): putar panduannya, lalu buang parameternya.
  useEffect(() => {
    if (!turDiminta || !tur) return;
    const id = setTimeout(() => {
      tur.mulai("belajar", TUR_BELAJAR(t));
      const u = new URL(location.href);
      u.searchParams.delete("tur");
      history.replaceState(history.state, "", u);
    }, 900);
    return () => clearTimeout(id);
  }, [turDiminta, tur, t]);
  return (
    <>
      <section>
        <JudulBagian
          judul={t("Yang sudah dipahami AI", "What the AI has learned")}
          teks={t("Tiap malam, balasan Anda dirangkum menjadi tanya-jawab, diperiksa, lalu dipakai menjawab pelanggan lain.", "Every night your replies are condensed into Q&As, checked, then used to answer other customers.")}
        />
        <div data-tur="belajar-paham">
          <KotakInfo
            kolom={4}
            data={[
              { label: t("Tanya-jawab dipakai", "Q&As in use"), nilai: angka(aktif.length, b), nada: aktif.length ? "hijau" : "biasa" },
              { label: t("Jadi acuan balasan", "Used in replies"), nilai: t(`${angka(bukti.dipakai, b)} kali`, `${angka(bukti.dipakai, b)}×`) },
              { label: t("Balasan layak ditiru", "Replies worth reusing"), nilai: t(`${angka(bukti.layak, b)} dari ${angka(bukti.semua, b)}`, `${angka(bukti.layak, b)} of ${angka(bukti.semua, b)}`) },
              { label: t("Terakhir belajar", "Last learned"), nilai: bukti.terakhir ? waktuSingkatWib(bukti.terakhir, kini, b) : t("Belum", "Not yet") },
            ]}
          />
        </div>
        {aktif.length ? (
          <div className="mt-4">
            <Daftar isi={aktif.slice(0, TAMPIL_AWAL)} numberId={numberId} kini={kini} onHapus={buang} />
            {aktif.length > TAMPIL_AWAL && (
              <Lipatan judul={t(`Tampilkan ${angka(aktif.length - TAMPIL_AWAL)} lainnya`, `Show ${angka(aktif.length - TAMPIL_AWAL, b)} more`)}>
                <Daftar isi={aktif.slice(TAMPIL_AWAL)} numberId={numberId} kini={kini} onHapus={buang} />
              </Lipatan>
            )}
          </div>
        ) : (
          <p className="kosong t-in mt-4 text-muted">
            {bukti.terakhir
              ? t("Belum ada balasan yang cukup umum untuk dirangkum. AI mencoba lagi tiap malam.", "No replies general enough to condense yet. The AI tries again every night.")
              : t("AI mulai merangkum malam ini, setelah ada beberapa balasan Anda.", "The AI starts condensing tonight, once there are a few of your replies.")}
          </p>
        )}
        {bukti.ditolak.length > 0 && (
          <Lipatan judul={t(`${angka(bukti.ditolak.length)} rangkuman tidak dipakai, ini alasannya`, `${angka(bukti.ditolak.length, b)} not used, and why`)}>
            <ul data-analitik-privat className="grid gap-3 lg:grid-cols-2">
              {bukti.ditolak.map((x) => (
                <li key={x.id} className="!border-b-0 min-w-0 space-y-1 rounded-[14px] bg-santan px-4 py-3.5 [overflow-wrap:anywhere]">
                  <p className="t-lm text-kunyit-tua">{ALASAN[x.alasan] ? t(ALASAN[x.alasan].id, ALASAN[x.alasan].en) : x.alasan}</p>
                  <p className="t-lk">{x.tanya}</p>
                  <p className="t-ik line-clamp-3 text-muted">{x.jawab}</p>
                </li>
              ))}
            </ul>
          </Lipatan>
        )}
      </section>

      <section data-tur="belajar-gaya">
        <JudulBagian judul={t("Gaya mengetik Anda", "Your writing style")} teks={t("Dipelajari dari balasan Anda sendiri, supaya balasan AI terdengar seperti Anda.", "Learned from your own replies, so the AI sounds like you.")} />
        {bukti.gaya ? (
          <div data-analitik-privat className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <ul className="t-in list-disc space-y-1.5 pl-5 marker:text-accent">
              {bukti.gaya.arahan.map((x) => (
                <li key={x} className="!border-b-0">{x}</li>
              ))}
            </ul>
            <div className="min-w-0">
              <p className="t-ik text-muted">{t(`Kata khas dari ${angka(bukti.gaya.contoh)} contoh`, `Signature words from ${angka(bukti.gaya.contoh, b)} samples`)}</p>
              <p className="mt-2 flex flex-wrap gap-2">
                {bukti.gaya.kata.map((k) => (
                  <span key={k} className="t-lm inline-flex h-7 items-center rounded-lg bg-accent-soft px-2.5 text-accent-hover">
                    {k}
                  </span>
                ))}
              </p>
            </div>
          </div>
        ) : (
          <p className="kosong t-in text-muted">{t("Belum cukup contoh. AI butuh minimal 5 balasan Anda ke pelanggan.", "Not enough samples yet. The AI needs at least 5 of your replies to customers.")}</p>
        )}
      </section>
    </>
  );
}

function Lipatan({ judul, children }: { judul: string; children: React.ReactNode }) {
  return (
    <details className="group mt-3">
      <summary className="t-lk flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-accent [&::-webkit-details-marker]:hidden">
        {judul} <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pt-1">{children}</div>
    </details>
  );
}

function Daftar({ isi, numberId, kini, onHapus }: { isi: ItemInti[]; numberId: number; kini: number; onHapus: (id: number) => void }) {
  return (
    <ul data-analitik-privat>
      {isi.map((x) => (
        <Butir key={x.id} x={x} numberId={numberId} kini={kini} onHapus={() => onHapus(x.id)} />
      ))}
    </ul>
  );
}

function Butir({ x, numberId, kini, onHapus }: { x: ItemInti; numberId: number; kini: number; onHapus: () => void }) {
  const { b, t } = useBahasa();
  const [tunggu, mulai] = useTransition();
  const [jawab, setJawab] = useState({ teks: x.jawab, diubah: x.diubah });
  const [draf, setDraf] = useState<string | null>(null);
  const [galat, setGalat] = useState("");
  const isian = useRef<HTMLTextAreaElement>(null);
  const terbuka = draf !== null;
  useEffect(() => {
    if (terbuka) isian.current?.focus();
  }, [terbuka]);
  const simpan = () =>
    mulai(async () => {
      const h = await ubahIntiAction(numberId, x.id, draf ?? "");
      if (!h.ok || !h.jawab) return setGalat(h.pesan ?? t("Gagal menyimpan.", "Couldn't save."));
      setJawab({ teks: h.jawab, diubah: true });
      setDraf(null);
    });
  if (draf !== null)
    return (
      <li className="space-y-3 border-b border-line py-4">
        <label htmlFor={`inti-${x.id}`} className="t-ln block [overflow-wrap:anywhere]">{x.tanya}</label>
        <textarea ref={isian} id={`inti-${x.id}`} value={draf} onChange={(e) => (setDraf(e.target.value), setGalat(""))} rows={4} maxLength={800} className="field" />
        {galat && <p role="alert" className="t-ik text-danger">{galat}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary btn-kecil" disabled={tunggu || draf.trim().length < 3} onClick={simpan}>
            {tunggu && <Loader2 className="animate-spin" aria-hidden />}
            {t("Simpan", "Save")}
          </button>
          <button type="button" className="btn btn-ghost btn-kecil" disabled={tunggu} onClick={() => (setDraf(null), setGalat(""))}>
            {t("Batal", "Cancel")}
          </button>
          <p className="t-im text-muted">{t("Berlaku mulai chat berikutnya, dan AI tidak akan menggantinya lagi.", "Applies from the next chat on, and the AI won't replace it.")}</p>
        </div>
      </li>
    );
  return (
    <li className="flex flex-col gap-3 border-b border-line py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
        <p className="t-ln">{x.tanya}</p>
        <p className="t-in whitespace-pre-wrap">{jawab.teks}</p>
        <p className="t-im text-muted">
          {jawab.diubah ? t("Sudah Anda ubah", "Edited by you") : t(`Dari ${angka(x.sumber)} balasan Anda`, `From ${angka(x.sumber, b)} of your replies`)}
          {" · "}
          {x.dipakai_n && x.dipakai_pada
            ? t(`jadi acuan ${angka(x.dipakai_n)}×, terakhir ${waktuSingkatWib(x.dipakai_pada, kini)}`, `used ${angka(x.dipakai_n, b)}×, last ${waktuSingkatWib(x.dipakai_pada, kini, b)}`)
            : t("belum pernah jadi acuan", "not used yet")}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-start gap-2">
        <button type="button" className="btn btn-ghost btn-kecil" aria-label={`${t("Ubah", "Edit")}: ${x.tanya}`} data-analitik="Ubah hasil belajar" onClick={() => setDraf(jawab.teks)}>
          {t("Ubah", "Edit")}
        </button>
        <TombolKonfirmasi
          label={t("Jangan dipakai", "Don't use")}
          tanya={t("Berhenti memakai jawaban ini?", "Stop using this answer?")}
          ya={t("Ya, hentikan", "Yes, stop")}
          className="btn btn-ghost btn-kecil"
          aksi={async () => {
            const h = await matikanIntiAction(numberId, x.id);
            if (h.ok) mulai(onHapus);
            return h;
          }}
        />
      </div>
    </li>
  );
}
