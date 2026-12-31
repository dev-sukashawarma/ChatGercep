"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, Film, X } from "@/components/ikon";
import { type ItemMedia, teksDurasi, teksUkuran } from "@/lib/media-chat-def";
import { useBahasa } from "./bahasa";

const alamat = (id: number, tambahan = ""): string => `/api/percakapan/media?id=${id}${tambahan}`;

/** Ukuran tampil di gelembung: proporsi asli dalam kotak maksimal, supaya tata letak tidak melompat saat gambar tiba. */
function kotak(m: ItemMedia, maksL: number, maksT: number): { width: number; aspectRatio: string } {
  const l = m.lebar ?? 4;
  const t = m.tinggi ?? 3;
  const skala = Math.min(maksL / l, maksT / t);
  return { width: Math.max(120, Math.round(l * skala)), aspectRatio: `${l} / ${t}` };
}

/** Foto, video, suara, stiker, dan dokumen di satu pesan. Isinya baru dimuat saat terlihat atau diputar. */
export function MediaPesan({ media }: { media: ItemMedia[] }) {
  return (
    <div className="flex flex-col gap-2">
      {media.map((m) => (
        <SatuMedia key={m.id} m={m} />
      ))}
    </div>
  );
}

function SatuMedia({ m }: { m: ItemMedia }) {
  const { t } = useBahasa();
  const [gagal, setGagal] = useState(!m.ada);
  const [putar, setPutar] = useState(false);
  const [besar, setBesar] = useState(false);
  if (gagal)
    return (
      <p className="t-ik rounded-xl border border-dashed border-line px-3 py-2.5 text-muted">
        {t(`${NAMA[m.jenis][0]} ini sudah tidak bisa diambil. Lihat di HP Anda.`, `This ${NAMA[m.jenis][1]} is no longer available here. Check your phone.`)}
      </p>
    );
  const saatGagal = () => setGagal(true);

  if (m.jenis === "stiker")
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={alamat(m.id)} alt={t("Stiker", "Sticker")} loading="lazy" decoding="async" onError={saatGagal} className="size-32 object-contain" />;

  if (m.jenis === "foto")
    return (
      <>
        <button
          type="button"
          data-analitik="Chat: buka foto"
          onClick={() => setBesar(true)}
          aria-label={t("Perbesar foto", "Enlarge photo")}
          className="block max-w-full cursor-zoom-in overflow-hidden rounded-xl bg-line bg-cover bg-center"
          style={{ ...kotak(m, 300, 320), ...(m.mini ? { backgroundImage: `url("${alamat(m.id, "&mini=1")}")` } : {}) }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={alamat(m.id)} alt={t("Foto di chat", "Photo in chat")} loading="lazy" decoding="async" onError={saatGagal} className="size-full object-cover" />
        </button>
        {besar && <FotoBesar id={m.id} tutup={() => setBesar(false)} />}
      </>
    );

  if (m.jenis === "video") {
    const poster = m.mini ? alamat(m.id, "&mini=1") : undefined;
    return putar ? (
      // Video pelanggan tidak punya teks takarir.
      <video src={alamat(m.id)} poster={poster} controls autoPlay playsInline onError={saatGagal} className="max-w-full rounded-xl bg-black" style={kotak(m, 300, 360)} />
    ) : (
      <button
        type="button"
        data-analitik="Chat: putar video"
        onClick={() => setPutar(true)}
        aria-label={t("Putar video", "Play video")}
        className="relative grid max-w-full place-items-center overflow-hidden rounded-xl bg-fg/80 bg-cover bg-center"
        style={{ ...kotak(m, 300, 320), ...(poster ? { backgroundImage: `url("${poster}")` } : {}) }}
      >
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-black/60">
          <span className="ml-1 border-y-[11px] border-l-[18px] border-y-transparent border-l-white" />
        </span>
        <span className="t-lm absolute bottom-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/60 px-2 py-1 text-white">
          <Film className="size-3.5" aria-hidden /> {[teksDurasi(m.detik), teksUkuran(m.ukuran)].filter(Boolean).join(" · ") || "Video"}
        </span>
      </button>
    );
  }

  if (m.jenis === "suara" || m.jenis === "audio")
    return <audio src={alamat(m.id)} controls preload="none" onError={saatGagal} aria-label={m.jenis === "suara" ? t("Pesan suara", "Voice message") : t("Rekaman audio", "Audio recording")} className="h-11 w-[280px] max-w-full" />;

  const nama = m.nama ?? t("Dokumen", "Document");
  return (
    <a href={alamat(m.id)} target="_blank" rel="noopener noreferrer" data-analitik="Chat: buka dokumen" className="flex w-[300px] max-w-full items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 transition-colors hover:bg-santan">
      <FileText className="size-6 shrink-0 text-accent" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="t-ln block truncate">{nama}</span>
        <span className="t-im block text-muted">{[/\.([a-z0-9]{1,6})$/i.exec(nama)?.[1]?.toUpperCase(), teksUkuran(m.ukuran)].filter(Boolean).join(" · ") || t("Dokumen", "Document")}</span>
      </span>
      <Download className="size-5 shrink-0 text-muted" aria-hidden />
    </a>
  );
}

const NAMA: Record<ItemMedia["jenis"], [string, string]> = {
  foto: ["Foto", "photo"],
  video: ["Video", "video"],
  suara: ["Pesan suara", "voice message"],
  audio: ["Audio", "audio"],
  dokumen: ["Dokumen", "document"],
  stiker: ["Stiker", "sticker"],
};

function FotoBesar({ id, tutup }: { id: number; tutup: () => void }) {
  const { t } = useBahasa();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const kelas = "grid size-11 place-items-center rounded-xl bg-black/60 text-white hover:bg-black/80";
  return (
    <dialog ref={ref} onClose={tutup} onClick={() => ref.current?.close()} aria-label={t("Foto", "Photo")} className="m-auto max-h-[92dvh] max-w-[94vw] overflow-hidden rounded-2xl bg-transparent p-0 backdrop:bg-black/80">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={alamat(id)} alt={t("Foto di chat", "Photo in chat")} className="max-h-[92dvh] max-w-[94vw] object-contain" />
      <div className="absolute top-3 right-3 flex gap-2">
        <a href={alamat(id, "&unduh=1")} onClick={(e) => e.stopPropagation()} aria-label={t("Unduh foto", "Download photo")} className={kelas}>
          <Download className="size-5" aria-hidden />
        </a>
        <button type="button" onClick={() => ref.current?.close()} aria-label={t("Tutup", "Close")} className={kelas}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
    </dialog>
  );
}
