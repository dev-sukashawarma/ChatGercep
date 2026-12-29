"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, ImagePlus, Loader2, RobotIsi, RotateCcw, Send, X } from "@/components/ikon";
import { jamWib } from "@/lib/format";
import { useBahasa } from "./bahasa";

interface Gelembung {
  /** info = AI sengaja tidak membalas (spam); tidak ikut riwayat uji. */
  dari: "saya" | "bot" | "galat" | "info";
  teks: string;
  meta?: string;
  /** Detik epoch saat gelembung muncul, untuk jam di bawahnya. */
  waktu?: number;
  foto?: string;
  /** Materi Katalog Pintar: video atau dokumen PDF yang di WhatsApp dikirim setelah jawaban. */
  video?: string;
  dokumen?: { url: string; nama: string };
}

interface MateriUji {
  id: number;
  jenis: "gambar" | "video" | "dokumen" | null;
  caption: string;
  nama: string | null;
  v: number;
}

const urlMateri = (m: MateriUji) => `/api/katalog/materi/berkas?id=${m.id}&v=${m.v}`;

/** Gelembung yang akan terkirim di WhatsApp untuk satu materi. */
function gelembungMateri(m: MateriUji): Gelembung {
  if (m.jenis === "gambar") return { dari: "bot", teks: m.caption, foto: urlMateri(m) };
  if (m.jenis === "video") return { dari: "bot", teks: m.caption, video: urlMateri(m) };
  if (m.jenis === "dokumen") return { dari: "bot", teks: m.caption, dokumen: { url: urlMateri(m), nama: m.nama ?? "Brosur.pdf" } };
  return { dari: "bot", teks: m.caption };
}

const kini = () => Math.floor(Date.now() / 1000);

const sesiBaru = () => Math.random().toString(36).slice(2, 14).padEnd(8, "0");

const MODE = {
  kosong: { id: "tanpa Informasi Usaha", en: "no Business Info" },
  utuh: { id: "Informasi Usaha utuh", en: "full Business Info" },
  relevan: { id: "potongan relevan", en: "relevant excerpts" },
} as const;
/** Penilaian AI atas pesan uji (penyaring prospek). */
const NILAI = {
  prospek: { id: "dinilai prospek", en: "judged a lead" },
  netral: { id: "dinilai netral", en: "judged neutral" },
  selesai: { id: "dinilai penutup", en: "judged a closing message" },
  bukan: { id: "dinilai bukan prospek", en: "judged not a lead" },
} as const;

/** Tebal ala WhatsApp (*teks*) dirender sebagai <b>. */
function TeksWa({ teks }: { teks: string }) {
  return (
    <>
      {teks.split(/(\*[^*\n]+\*)/g).map((bagian, i) =>
        bagian.length > 2 && bagian.startsWith("*") && bagian.endsWith("*") ? <b key={i}>{bagian.slice(1, -1)}</b> : <span key={i}>{bagian}</span>
      )}
    </>
  );
}

/** Perkecil foto di browser (sisi terpanjang 1568 px, JPEG) supaya unggahan kecil; model tidak memakai resolusi di atas itu. */
async function perkecil(berkas: File): Promise<string> {
  const bmp = await createImageBitmap(berkas);
  const skala = Math.min(1, 1568 / Math.max(bmp.width, bmp.height));
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.max(1, Math.round(bmp.width * skala));
  kanvas.height = Math.max(1, Math.round(bmp.height * skala));
  kanvas.getContext("2d")!.drawImage(bmp, 0, 0, kanvas.width, kanvas.height);
  bmp.close();
  return kanvas.toDataURL("image/jpeg", 0.85);
}

export function TestChat({ numberId }: { numberId: number }) {
  const [pesan, setPesan] = useState<Gelembung[]>([]);
  const [teks, setTeks] = useState("");
  const [tunggu, setTunggu] = useState(false);
  const [foto, setFoto] = useState<string | null>(null);
  const inputFoto = useRef<HTMLInputElement>(null);
  const sesi = useRef(sesiBaru());
  const lalu = useRef("");
  const bawah = useRef<HTMLDivElement>(null);
  const { b, t } = useBahasa();

  useEffect(() => {
    bawah.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [pesan, tunggu]);

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    const isi = teks.trim();
    const lampiran = foto;
    if ((!isi && !lampiran) || tunggu) return;
    setTeks("");
    setFoto(null);
    setPesan((p) => [...p, { dari: "saya", teks: isi, foto: lampiran ?? undefined, waktu: kini() }]);
    setTunggu(true);
    try {
      const res = await fetch("/api/uji", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numberId,
          pesan: isi,
          sesi: sesi.current,
          kueriLalu: lalu.current,
          // Percakapan uji sejauh ini: dipakai mesin AI yang tidak menyimpan ingatan sesi.
          riwayat: pesan.filter((g) => g.dari === "saya" || g.dari === "bot").slice(-12).map((g) => ({ ai: g.dari === "bot", teks: g.teks })),
          ...(lampiran ? { foto: lampiran } : {}),
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { teks?: string; ms?: number; mode?: keyof typeof MODE; pelajaran?: number; diblokir?: boolean; error?: string; abaikan?: string; selesai?: boolean; nilai?: keyof typeof NILAI | null; katalog?: { daftar: string; foto: { id: number; caption: string }[]; materi?: MateriUji[] } | null };
      if (res.ok && d.abaikan) {
        setPesan((p) => [
          ...p,
          {
            dari: "info",
            teks: t(
              `Tidak dibalas: terdeteksi spam. ${d.abaikan}. Di WhatsApp pesan ini hanya tercatat di histori dengan tanda Spam.`,
              `Not answered: detected as spam. ${d.abaikan}. On WhatsApp this message is only logged in the history with a Spam tag.`,
            ),
          },
        ]);
      } else if (res.ok && d.selesai) {
        setPesan((p) => [
          ...p,
          {
            dari: "info",
            teks: t(
              "Tidak dibalas: AI menilai ini ucapan penutup dan urusannya sudah tuntas, jadi tidak perlu dijawab.",
              "Not answered: AI judged this a closing message and the matter is settled, so no reply is needed.",
            ),
          },
        ]);
      } else if (res.ok && d.teks) {
        lalu.current = isi;
        const detik = ((d.ms ?? 0) / 1000).toFixed(1);
        const meta = [
          t(`${detik.replace(".", ",")} dtk`, `${detik} s`),
          MODE[d.mode ?? "kosong"][b],
          d.pelajaran ? t(`${d.pelajaran} balasan admin`, `${d.pelajaran} admin ${d.pelajaran === 1 ? "reply" : "replies"}`) : "",
          d.diblokir ? t("kode diblokir", "code blocked") : "",
          d.nilai ? NILAI[d.nilai][b] : "",
        ]
          .filter(Boolean)
          .join(" · ");
        // Katalog: di WhatsApp dikirim sebagai pesan terpisah setelah jawaban (daftar, lalu foto + nama + harga).
        const kat = d.katalog;
        const kiriman: Gelembung[] = kat
          ? [
              ...(kat.daftar ? [{ dari: "bot" as const, teks: kat.daftar }] : []),
              ...kat.foto.map((f) => ({ dari: "bot" as const, teks: f.caption, foto: `/api/katalog/foto?id=${f.id}` })),
              ...(kat.materi ?? []).map(gelembungMateri),
            ]
          : [];
        const waktu = kini();
        setPesan((p) => [...p, ...[{ dari: "bot" as const, teks: d.teks!, meta }, ...kiriman].map((g) => ({ ...g, waktu }))]);
      } else setPesan((p) => [...p, { dari: "galat", teks: d.error ?? t(`Gagal (HTTP ${res.status}).`, `Failed (HTTP ${res.status}).`) }]);
    } catch {
      setPesan((p) => [...p, { dari: "galat", teks: t("Koneksi terputus.", "Connection lost.") }]);
    } finally {
      setTunggu(false);
    }
  }

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="t-ik text-muted">{t("Jawabannya sama persis dengan di WhatsApp.", "Exactly the same answers as on WhatsApp.")}</p>
        <button
          type="button"
          data-analitik="Uji bot: mulai baru"
          aria-label={t("Mulai percakapan baru", "Start a new conversation")}
          title={t("Mulai percakapan baru", "Start a new conversation")}
          className="btn btn-ghost btn-kecil shrink-0"
          onClick={() => {
            sesi.current = sesiBaru();
            lalu.current = "";
            setPesan([]);
          }}
        >
          <RotateCcw aria-hidden /> {t("Mulai baru", "Start over")}
        </button>
      </div>

      <div data-analitik-privat className="flex h-[min(30rem,55svh)] min-h-72 flex-col gap-3.5 overflow-y-auto rounded-[20px] bg-santan p-4 sm:p-7" aria-live="polite">
        {pesan.length === 0 && !tunggu && (
          <p className="t-ik m-auto max-w-64 text-center text-muted">
            {t("Coba tanyakan sesuatu yang ada di Informasi Usaha, lalu yang tidak ada.", "Ask something that's in your Business Info, then something that isn't.")}
          </p>
        )}
        {pesan.map((g, i) =>
          g.dari === "info" || g.dari === "galat" ? (
            <p key={i} className={`t-ik max-w-md animate-masuk self-center rounded-[14px] px-4 py-3 text-center ${g.dari === "galat" ? "bg-danger-soft text-danger" : "bg-surface text-muted"}`}>
              {g.teks}
            </p>
          ) : (
            <div key={i} className={`flex max-w-[min(420px,88%)] animate-masuk flex-col gap-1 ${g.dari === "saya" ? "items-start self-start" : "items-end self-end"}`}>
              <div className={`flex max-w-full flex-col gap-1.5 rounded-[18px] px-4 py-3 ${g.dari === "saya" ? "rounded-bl-[4px] border-[1.5px] border-line bg-surface" : "rounded-br-[4px] bg-accent-soft"}`}>
                {g.dari === "bot" && (
                  <p className="t-lm flex items-center gap-1.5 text-accent-hover">
                    <RobotIsi className="size-4 text-accent" aria-hidden /> AI
                  </p>
                )}
                {g.foto && (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL lokal / foto katalog privat, bukan aset yang perlu dioptimasi
                  <img src={g.foto} alt={g.dari === "bot" ? t("Foto produk", "Product photo") : t("Foto uji", "Test photo")} className="max-h-48 rounded-xl object-cover" />
                )}
                {g.video && <video src={g.video} controls preload="metadata" className="max-h-56 w-full rounded-xl bg-black" />}
                {g.dokumen && (
                  <a href={g.dokumen.url} target="_blank" rel="noopener" className="t-lk flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
                    <FileText className="size-4 shrink-0 text-danger" aria-hidden />
                    <span className="min-w-0 truncate">{g.dokumen.nama}</span>
                  </a>
                )}
                {g.teks && <p className="t-in whitespace-pre-wrap [overflow-wrap:anywhere]">{g.dari === "bot" ? <TeksWa teks={g.teks} /> : g.teks}</p>}
                {g.waktu && <time dateTime={new Date(g.waktu * 1000).toISOString()} className="t-im text-muted">{jamWib(g.waktu, b)}</time>}
              </div>
              {g.meta && <p className="t-im text-muted">{g.meta}</p>}
            </div>
          ),
        )}
        {tunggu && (
          <div className="t-ik flex items-center gap-2 self-end rounded-[18px] rounded-br-[4px] bg-accent-soft px-4 py-3 text-accent-hover">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t("mengetik…", "typing…")}
          </div>
        )}
        <div ref={bawah} />
      </div>

      <form onSubmit={kirim} className="mt-4">
        {foto && (
          <div className="mb-2 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau data URL lokal */}
            <img src={foto} alt={t("Foto yang akan dikirim", "Photo to send")} className="size-14 rounded-xl object-cover" />
            <button type="button" data-analitik="Uji bot: batalkan foto" onClick={() => setFoto(null)} aria-label={t("Batalkan foto", "Remove photo")} className="grid size-9 place-items-center rounded-xl text-faint hover:bg-subtle hover:text-fg">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-analitik="Uji bot: lampirkan foto"
            onClick={() => inputFoto.current?.click()}
            disabled={tunggu}
            aria-label={t("Lampirkan foto", "Attach photo")}
            title={t("Lampirkan foto", "Attach photo")}
            className="btn btn-ghost shrink-0"
          >
            <ImagePlus aria-hidden />
          </button>
          <input
            ref={inputFoto}
            type="file"
            aria-label={t("Lampirkan foto", "Attach photo")}
            tabIndex={-1}
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={async (e) => {
              const berkas = e.target.files?.[0];
              e.target.value = "";
              if (!berkas) return;
              try {
                setFoto(await perkecil(berkas));
              } catch {
                setPesan((p) => [...p, { dari: "galat", teks: t("Foto tidak bisa dibaca.", "Couldn't read the photo.") }]);
              }
            }}
          />
          <input value={teks} onChange={(e) => setTeks(e.target.value)} maxLength={2000} placeholder={
              foto
                ? t("Keterangan foto (opsional)…", "Photo caption (optional)…")
                : t("Tulis pesan seperti orang yang chat ke nomor ini…", "Write a message as if you were a customer chatting this number…")
            }
            aria-label={t("Pesan uji", "Test message")} className="field min-w-0 flex-1" />
          <button type="submit" data-analitik="Uji bot: kirim" disabled={tunggu || (!teks.trim() && !foto)} aria-label={t("Kirim", "Send")} className="btn btn-primary shrink-0">
            <Send aria-hidden /> <span className="max-sm:hidden">{t("Kirim", "Send")}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
