import { Ban, ChevronDown, MessageSquareOff, Unplug } from "lucide-react";
import { type Bahasa, type T, pembuatT } from "@/lib/bahasa";

/**
 * Syarat nomor WhatsApp yang disambungkan: tidak boleh ada sistem balas otomatis lain di nomor itu. Satu sumber teks
 * untuk landing page, dashboard, dan dialog tambah nomor. Murni tampilan (tanpa state): dipakai komponen server
 * maupun klien, jadi bahasa diterima lewat `t` / prop `b` (bukan konteks).
 */
export const syaratNomor = (t: T) =>
  [
    {
      ikon: MessageSquareOff,
      judul: t("Matikan balasan otomatis WhatsApp Business", "Turn off WhatsApp Business auto-replies"),
      teks: t(
        "Nonaktifkan Pesan salam dan Pesan tidak di tempat (menu Alat bisnis) di nomor yang akan disambungkan.",
        "Disable the Greeting message and Away message (under Business tools) on the number you're connecting.",
      ),
    },
    {
      ikon: Unplug,
      judul: t("Lepas layanan balas otomatis lain", "Disconnect other auto-reply services"),
      teks: t(
        "Putuskan chatbot, aplikasi auto-reply, atau perangkat tertaut lain yang ikut membalas chat dari nomor ini.",
        "Unlink any chatbot, auto-reply app, or other linked device that also replies to chats on this number.",
      ),
    },
    {
      ikon: Ban,
      judul: t("Bukan nomor WhatsApp Business API", "Not a WhatsApp Business API number"),
      teks: t(
        "Nomor yang terdaftar di WhatsApp Business API (Cloud API atau penyedia resminya) tidak bisa ditautkan lewat QR.",
        "Numbers registered with the WhatsApp Business API (Cloud API or an official provider) can't be linked by QR code.",
      ),
    },
  ] as const;

export const judulSyarat = (t: T) => t("Nomor tidak boleh terhubung ke balasan otomatis lain", "Your number can't be connected to another auto-reply system");
export const alasanSyarat = (t: T) =>
  t(
    "Bila dua sistem membalas bersamaan, pelanggan menerima balasan ganda yang saling bertabrakan dan nomor berisiko dibatasi WhatsApp.",
    "If two systems reply at the same time, customers get duplicate, conflicting replies and WhatsApp may restrict your number.",
  );

/** Versi Indonesia (kompatibel dengan pemakai lama); untuk bahasa lain pakai syaratNomor(t) / judulSyarat(t) / alasanSyarat(t). */
const tId = pembuatT("id");
export const SYARAT_NOMOR = syaratNomor(tId);
export const JUDUL_SYARAT = judulSyarat(tId);
export const ALASAN_SYARAT = alasanSyarat(tId);

/** Halaman Pengaturan nomor: satu baris yang bisa dibuka untuk membaca syaratnya. */
export function PanelSyaratNomor({ b = "id" }: { b?: Bahasa }) {
  const t = pembuatT(b);
  return (
    <details className="group border-y border-line">
      <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="t-lb block">{judulSyarat(t)}</span>
          <span className="t-in block text-muted">
            {t("Matikan auto-reply WhatsApp Business & layanan bot lain sebelum menyambungkan nomor.", "Turn off WhatsApp Business auto-replies and any other bots before connecting your number.")}
          </span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="space-y-4 pb-5">
        {syaratNomor(t).map((s) => (
          <li key={s.judul} className="flex gap-3">
            <s.ikon className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
            <span>
              <span className="t-ln block">{s.judul}</span>
              <span className="t-ik block text-muted">{s.teks}</span>
            </span>
          </li>
        ))}
        <li className="t-ik text-muted">{alasanSyarat(t)}</li>
      </ul>
    </details>
  );
}

/** Dialog tambah nomor: daftar ringkas tepat sebelum nomor dibuat. */
export function SyaratNomorRingkas({ b = "id" }: { b?: Bahasa }) {
  const t = pembuatT(b);
  return (
    <div className="rounded-[14px] bg-warning-soft px-[18px] py-3.5">
      <p className="t-ln">{judulSyarat(t)}</p>
      <ul className="mt-2 space-y-2">
        {syaratNomor(t).map((s) => (
          <li key={s.judul} className="t-ik flex gap-2.5 text-muted">
            <s.ikon className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <span>
              <span className="t-lk text-fg">{s.judul}.</span> {s.teks}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
