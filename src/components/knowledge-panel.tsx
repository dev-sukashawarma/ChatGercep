"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Download, FileText, Loader2, PencilLine, Sparkles, Trash2, Type, UploadCloud, X } from "@/components/ikon";
import { hapusDokumenAction, pratinjauAction } from "@/app/actions";
import { angka, ukuran } from "@/lib/format";
import { useBahasa } from "./bahasa";
import { EditorKnowledge } from "./editor-knowledge";
import { kelasButir, kelasSegmen } from "./pola";

export interface ItemDokumen {
  id: number;
  judul: string;
  sumber: "pdf" | "berkas" | "teks";
  ukuran_byte: number;
  jumlah_karakter: number;
  tanggal: string;
}

interface Unggahan {
  nama: string;
  status: "proses" | "ok" | "gagal";
  pesan?: string;
}

const MAKS_BYTE = 10 * 1024 * 1024;

export function KnowledgePanel({ numberId, dokumen, total, batasUtuh }: { numberId: number; dokumen: ItemDokumen[]; total: number; batasUtuh: number }) {
  const [tab, setTab] = useState<"tulis" | "unggah">("tulis");
  // Dokumen yang sedang disempurnakan AI (editor dibuka dalam mode ganti).
  const [edit, setEdit] = useState<{ id: number; judul: string } | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const { b, t } = useBahasa();
  const sempurnakan = (d: ItemDokumen) => {
    setTab("tulis");
    setEdit({ id: d.id, judul: d.judul });
    editor.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="space-y-8">
      <div ref={editor} className="scroll-mt-20">
        <div role="tablist" aria-label={t("Cara mengisi Informasi Usaha", "How to add Business Info")} className={kelasSegmen}>
          {(
            [
              ["tulis", t("Tulis", "Write"), t("dengan bantuan AI", "with AI help"), Sparkles],
              ["unggah", t("Unggah", "Upload"), t("berkas", "files"), UploadCloud],
            ] as const
          ).map(([k, label, ekor, Ikon]) => (
            <button key={k} role="tab" aria-selected={tab === k} type="button" onClick={() => setTab(k)} className={kelasButir(tab === k)}>
              <Ikon className="size-4" aria-hidden />
              <span>
                {label}
                <span className="max-sm:hidden">{` ${ekor}`}</span>
              </span>
            </button>
          ))}
        </div>
        <p className="t-ik mt-3 text-muted">
          {total === 0
            ? t(
                "Catatan yang dipakai AI untuk menjawab pelanggan: produk, harga, jam buka, alamat, cara pesan. Yang tidak tertulis tidak akan dikarang AI.",
                "The notes AI uses to answer customers: products, prices, opening hours, address, how to order. AI never makes up what isn't written here.",
              )
            : total <= batasUtuh
              ? t(`${angka(total)} karakter · seluruh isi dibaca AI di setiap pesan.`, `${angka(total, b)} characters · AI reads all of it for every message.`)
              : t(
                  `${angka(total)} karakter · AI membaca bagian yang paling relevan dengan pertanyaan pelanggan.`,
                  `${angka(total, b)} characters · AI reads the parts most relevant to each customer question.`,
                )}
        </p>
        <div className="mt-5">
          {tab === "tulis" ? (
            <EditorKnowledge key={edit ? `edit-${edit.id}` : "baru"} numberId={numberId} edit={edit} tutup={edit ? () => setEdit(null) : undefined} />
          ) : (
            <Unggah numberId={numberId} />
          )}
        </div>
      </div>

      <div>
        <h3 className="t-k pb-2">
          {t("Tersimpan", "Saved")} ({dokumen.length})
        </h3>
        {dokumen.length === 0 ? (
          <p className="t-in border-y border-line py-6 text-muted">
            {t(
              "Belum ada. Tulis info usaha Anda di atas, atau unggah daftar harga/menu dalam PDF.",
              "Nothing yet. Write your business info above, or upload a price list/menu as a PDF.",
            )}
          </p>
        ) : (
          <ul data-analitik-privat className="border-t border-line">
            {dokumen.map((d) => (
              <Baris key={d.id} d={d} numberId={numberId} sempurnakan={() => sempurnakan(d)} sedangDiedit={edit?.id === d.id} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Unggah({ numberId }: { numberId: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [seret, setSeret] = useState(false);
  const [daftar, setDaftar] = useState<Unggahan[]>([]);
  const sibuk = daftar.some((u) => u.status === "proses");
  const { b: bhs, t } = useBahasa();

  async function kirim(berkas: File[]) {
    if (!berkas.length || sibuk) return;
    setDaftar(berkas.map((b) => ({ nama: b.name, status: "proses" })));
    const tandai = (i: number, u: Partial<Unggahan>) => setDaftar((lama) => lama.map((x, j) => (j === i ? { ...x, ...u } : x)));
    let adaBerhasil = false;
    // Berurutan: satu PDF diproses sekali waktu supaya memori server tetap kecil.
    for (const [i, b] of berkas.entries()) {
      if (b.size > MAKS_BYTE) {
        tandai(i, { status: "gagal", pesan: t("Lebih dari 10 MB.", "Larger than 10 MB.") });
        continue;
      }
      const form = new FormData();
      form.set("number_id", String(numberId));
      form.set("berkas", b);
      try {
        const res = await fetch("/api/knowledge/upload", { method: "POST", body: form });
        const d = (await res.json().catch(() => ({}))) as { error?: string; karakter?: number };
        if (res.ok) {
          adaBerhasil = true;
          tandai(i, { status: "ok", pesan: t(`${angka(d.karakter ?? 0)} karakter terbaca`, `${angka(d.karakter ?? 0, bhs)} characters read`) });
        } else tandai(i, { status: "gagal", pesan: d.error ?? t(`Gagal (HTTP ${res.status}).`, `Failed (HTTP ${res.status}).`) });
      } catch {
        tandai(i, { status: "gagal", pesan: t("Koneksi terputus.", "Connection lost.") });
      }
    }
    if (adaBerhasil) router.refresh();
  }

  return (
    <div>
      <button
        type="button"
        data-analitik="Pilih berkas knowledge"
        onClick={() => input.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setSeret(true))}
        onDragLeave={() => setSeret(false)}
        onDrop={(e) => {
          e.preventDefault();
          setSeret(false);
          void kirim([...e.dataTransfer.files]);
        }}
        disabled={sibuk}
        className={`grid w-full place-items-center rounded-[20px] px-4 py-9 text-center transition-colors ${seret ? "bg-accent-soft" : "bg-santan hover:bg-accent-soft"}`}
      >
        <UploadCloud className="mb-2 size-7 text-accent" aria-hidden />
        <span className="t-ln">
          <span className="sm:hidden">{t("Ketuk untuk memilih berkas", "Tap to choose files")}</span>
          <span className="max-sm:hidden">{t("Seret berkas ke sini atau klik untuk memilih", "Drag files here or click to choose")}</span>
        </span>
        <span className="t-ik mt-1 text-muted">{t("PDF atau teks (.txt, .md, .csv) · maks 10 MB per berkas", "PDF or text (.txt, .md, .csv) · max 10 MB per file")}</span>
      </button>
      <input
        ref={input}
        type="file"
        aria-label={t("Pilih berkas Informasi Usaha", "Choose Business Info files")}
        tabIndex={-1}
        multiple
        accept=".pdf,.txt,.md,.csv,application/pdf,text/plain,text/markdown,text/csv"
        className="sr-only"
        onChange={(e) => {
          void kirim([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      {daftar.length > 0 && (
        <ul data-analitik-privat className="mt-3 space-y-2">
          {daftar.map((u, i) => (
            <li key={`${u.nama}-${i}`} className="t-ik flex items-center gap-2">
              {u.status === "proses" ? (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted" aria-hidden />
              ) : u.status === "ok" ? (
                <Check className="size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <X className="size-4 shrink-0 text-danger" aria-hidden />
              )}
              <span className="t-lk truncate">{u.nama}</span>
              <span className={u.status === "gagal" ? "text-danger" : "text-muted"}>{u.status === "proses" ? t("membaca…", "reading…") : u.pesan}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Baris({ d, numberId, sempurnakan, sedangDiedit }: { d: ItemDokumen; numberId: number; sempurnakan: () => void; sedangDiedit: boolean }) {
  const [buka, setBuka] = useState(false);
  const [isi, setIsi] = useState<string | null>(null);
  const [tanya, setTanya] = useState(false);
  const [tunggu, mulai] = useTransition();
  const Ikon = d.sumber === "teks" ? Type : FileText;
  const { b, t } = useBahasa();

  const togglePratinjau = () => {
    setBuka((x) => !x);
    // Isi dokumen baru diambil saat pertama kali dibuka.
    if (isi === null) mulai(async () => setIsi((await pratinjauAction(d.id, numberId)) ?? ""));
  };

  return (
    <li className="border-b border-line">
      <div className="flex min-h-[76px] items-center gap-2 py-2 sm:gap-3">
        <Ikon className="size-6 shrink-0 text-muted max-sm:hidden" aria-hidden />
        <button type="button" data-analitik="Buka pratinjau dokumen" onClick={togglePratinjau} className="min-w-0 flex-1 text-left" aria-expanded={buka}>
          <p className="t-lb truncate">{d.judul}</p>
          <p className="t-ik text-muted">
            {d.sumber === "pdf" ? "PDF" : d.sumber === "berkas" ? t("Berkas teks", "Text file") : t("Teks", "Text")}
            {d.ukuran_byte > 0 && ` · ${ukuran(d.ukuran_byte)}`} · {angka(d.jumlah_karakter, b)} {t("karakter", "characters")} · {d.tanggal}
          </p>
        </button>
        {tanya ? (
          <div className="flex animate-masuk items-center gap-1.5">
            <button type="button" data-analitik="Hapus dokumen: ya" disabled={tunggu} className="btn btn-danger btn-kecil" onClick={() => mulai(async () => void (await hapusDokumenAction(d.id, numberId)))}>
              {tunggu && <Loader2 className="animate-spin" aria-hidden />}
              {t("Hapus", "Delete")}
            </button>
            <button type="button" data-analitik="Hapus dokumen: batal" disabled={tunggu} className="btn btn-ghost btn-kecil" onClick={() => setTanya(false)}>
              {t("Batal", "Cancel")}
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              data-analitik="Sempurnakan dokumen"
              onClick={sempurnakan}
              disabled={sedangDiedit}
              title={t("Rapikan & lengkapi dokumen ini dengan AI", "Tidy up & complete this document with AI")}
              className="btn btn-ghost btn-kecil shrink-0 max-sm:!hidden"
            >
              <Sparkles aria-hidden /> {sedangDiedit ? t("Sedang dirapikan", "Being refined") : t("Sempurnakan", "Refine")}
            </button>
            <button type="button" data-analitik="Sempurnakan dokumen" onClick={sempurnakan} disabled={sedangDiedit} aria-label={t(`Sempurnakan ${d.judul} dengan AI`, `Refine ${d.judul} with AI`)} className="grid size-9 shrink-0 place-items-center rounded-xl text-accent hover:bg-accent-soft sm:hidden">
              <PencilLine className="size-4" aria-hidden />
            </button>
            <button type="button" data-analitik="Lihat isi dokumen" onClick={togglePratinjau} aria-label={t("Lihat isi", "View content")} className="grid size-9 shrink-0 place-items-center rounded-xl text-faint hover:bg-subtle hover:text-fg">
              <ChevronDown className={`size-4 transition-transform ${buka ? "rotate-180" : ""}`} aria-hidden />
            </button>
            <a
              href={`/api/knowledge/unduh?id=${d.id}&nomor=${numberId}`}
              download
              data-analitik="Unduh dokumen"
              aria-label={t(`Unduh ${d.judul}`, `Download ${d.judul}`)}
              title={t("Unduh sebagai .txt", "Download as .txt")}
              className="hidden size-9 shrink-0 place-items-center rounded-xl text-faint hover:bg-subtle hover:text-fg sm:grid"
            >
              <Download className="size-4" aria-hidden />
            </a>
            <button type="button" data-analitik="Hapus dokumen" onClick={() => setTanya(true)} aria-label={t(`Hapus ${d.judul}`, `Delete ${d.judul}`)} className="grid size-9 shrink-0 place-items-center rounded-xl text-faint hover:bg-danger-soft hover:text-danger">
              <Trash2 className="size-4" aria-hidden />
            </button>
          </>
        )}
      </div>
      {buka && (
        <div className="mb-3 rounded-[14px] bg-santan px-5 py-4">
          {isi === null ? (
            <Loader2 className="size-4 animate-spin text-faint" aria-hidden />
          ) : (
            <p className="t-ik max-h-64 overflow-y-auto whitespace-pre-wrap text-muted [overflow-wrap:anywhere]">{isi || t("(kosong)", "(empty)")}</p>
          )}
        </div>
      )}
    </li>
  );
}
