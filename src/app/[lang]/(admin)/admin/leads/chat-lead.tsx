"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Check, CheckCheck, CircleAlert, Clock, ExternalLink, Loader2, MessageSquareText, X } from "@/components/ikon";
import { leadChatAction } from "@/app/actions-leads";
import { formatNomor, jamWib, kunciHariWib, tanggal } from "@/lib/format";
import type { ChatLead, PesanLead } from "@/lib/leads/chat";
import { FOOTER_LEADS, INFO_STATUS, TEMPLAT_LEADS } from "@/lib/leads/def";

const SEGARKAN_MS = 8_000;

/** Tombol "Lihat chat" di kartu lead. Isi chat baru diambil saat dibuka. */
export function TombolChat({ id, nama, className = "" }: { id: number; nama: string; className?: string }) {
  const [buka, setBuka] = useState(false);
  return (
    <>
      <button
        type="button"
        data-analitik="Leads: lihat chat"
        aria-label={`Lihat chat ${nama}`}
        onClick={() => setBuka(true)}
        className={`t-lk inline-flex min-h-9 items-center gap-2 text-accent hover:underline ${className}`}
      >
        <MessageSquareText className="size-4" aria-hidden /> Lihat chat
      </button>
      {buka && <DialogChat id={id} nama={nama} tutup={() => setBuka(false)} />}
    </>
  );
}

function DialogChat({ id, nama, tutup }: { id: number; nama: string; tutup: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const gulir = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<ChatLead | null>(null);
  const [galat, setGalat] = useState(false);
  const muat = useCallback(async () => {
    const r = await leadChatAction(id).catch(() => null);
    setGalat(!r);
    if (r) setData(r);
  }, [id]);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    const awal = setTimeout(() => void muat(), 0);
    // Selama dibuka, balasan yang baru masuk ikut tampil.
    const t = setInterval(() => document.visibilityState === "visible" && void muat(), SEGARKAN_MS);
    return () => {
      clearTimeout(awal);
      clearInterval(t);
    };
  }, [muat]);
  const pesan = data?.pesan ?? [];
  const akhir = pesan.at(-1)?.id;
  const satuPesan = pesan.length <= 1;
  useEffect(() => {
    const el = gulir.current;
    if (el && !satuPesan) el.scrollTop = el.scrollHeight;
  }, [akhir, satuPesan]);

  return (
    <dialog
      ref={ref}
      onClose={tutup}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-label={`Chat ${nama}`}
      data-analitik-privat
      className="m-auto h-[min(720px,92svh)] w-[min(560px,calc(100vw-2rem))] max-w-none overflow-hidden rounded-3xl bg-surface p-0 text-fg shadow-pop backdrop:bg-fg/40 max-sm:mb-0 max-sm:w-full max-sm:rounded-b-none"
    >
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-line py-3.5 pr-3 pl-5 sm:pl-6">
          <div className="min-w-0 flex-1">
            <h2 className="t-k truncate">{nama}</h2>
            <p className="t-ik truncate text-muted tabular-nums">
              {data ? `${formatNomor(data.telepon)} · ${INFO_STATUS[data.status].label}${data.templat ? ` · Template "${TEMPLAT_LEADS[data.templat].judul}"` : ""}` : "Memuat chat"}
            </p>
          </div>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Tutup" className="grid size-11 shrink-0 place-items-center rounded-xl text-muted transition-colors hover:text-fg">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div ref={gulir} className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto bg-santan p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          {!data ? (
            <p className="t-in m-auto flex items-center gap-2 text-muted">
              {galat ? (
                <button type="button" onClick={() => void muat()} className="t-lk text-accent hover:underline">
                  Chat gagal dimuat, coba lagi
                </button>
              ) : (
                <Loader2 className="size-5 animate-spin" aria-label="Memuat" />
              )}
            </p>
          ) : !pesan.length ? (
            <p className="t-in m-auto max-w-xs text-center text-muted">Isi chat ini sudah tidak tersimpan. Histori dihapus setelah 30 hari.</p>
          ) : (
            pesan.map((p, i) => (
              <div key={p.id} className="flex flex-col gap-3.5">
                {(i === 0 || kunciHariWib(pesan[i - 1].waktu) !== kunciHariWib(p.waktu)) && <p className="t-im self-center text-muted">{tanggal(p.waktu)}</p>}
                <Gelembung p={p} />
              </div>
            ))
          )}
          {data && pesan.length > 0 && !pesan.some((p) => p.peran === 0) && <p className="t-ik self-center text-center text-muted">Belum ada balasan. Begitu dibalas, AI langsung melayani di sini.</p>}
        </div>
      </div>
    </dialog>
  );
}

/** *tebal* gaya WhatsApp. */
const isiWa = (teks: string): ReactNode[] => teks.split(/(\*[^*\n]+\*)/g).map((b, i) => (/^\*[^*\n]+\*$/.test(b) ? <b key={i}>{b.slice(1, -1)}</b> : b));

const DARI = { pembuka: "Template", 1: "AI", 2: "Admin" } as const;

function Gelembung({ p }: { p: PesanLead }) {
  const masuk = p.peran === 0;
  // Teks template tersimpan lengkap: isi, [tombol], lalu footer. Ditampilkan seperti yang dilihat penerimanya.
  let isi = p.teks;
  let tombol: string | null = null;
  let kaki: string | null = null;
  if (p.peran === "pembuka") {
    if (isi.endsWith(FOOTER_LEADS)) {
      kaki = FOOTER_LEADS;
      isi = isi.slice(0, -FOOTER_LEADS.length).trimEnd();
    }
    const t = /\n\n\[([^\]\n]+)\]$/.exec(isi);
    if (t) {
      tombol = t[1];
      isi = isi.slice(0, t.index);
    }
  }
  return (
    <div className={`flex max-w-[88%] flex-col ${masuk ? "self-start" : "self-end"}`}>
      <div className={`t-in rounded-[18px] px-4 py-3 ${masuk ? "rounded-bl-[4px] border-[1.5px] border-line bg-surface" : "rounded-br-[4px] bg-accent-soft"}`}>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{isiWa(isi)}</p>
        {kaki && <p className="t-im mt-2 text-muted">{kaki}</p>}
        <p className="t-im mt-1 flex items-center justify-end gap-1.5 text-muted tabular-nums">
          {p.peran !== 0 && <span>{DARI[p.peran]}</span>}
          <span>{jamWib(p.waktu)}</span>
          {p.peran === "pembuka" && <Tanda ack={p.ack ?? null} />}
        </p>
        {tombol && (
          <p className="t-lk mt-2.5 flex items-center justify-center gap-1.5 border-t border-white pt-2.5 text-accent">
            <ExternalLink className="size-4" aria-hidden /> {tombol}
          </p>
        )}
      </div>
    </div>
  );
}

function Tanda({ ack }: { ack: number | null }) {
  if (ack === null) return <Clock className="size-3.5" aria-label="Belum pasti terkirim" />;
  if (ack === 0) return <CircleAlert className="size-3.5 text-danger" aria-label="Tidak sampai" />;
  if (ack === 2) return <Check className="size-3.5" aria-label="Terkirim" />;
  return <CheckCheck className={`size-3.5 ${ack === 4 ? "text-nila" : ""}`} aria-label={ack === 4 ? "Dibaca" : "Sampai"} />;
}
