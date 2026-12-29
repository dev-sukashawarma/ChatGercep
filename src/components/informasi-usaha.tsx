"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { tambahTeksAction } from "@/app/actions";
import { CentangIsi, CircleDashed, Loader2, MessageCircleMore, UploadCloud, X } from "@/components/ikon";
import { angka } from "@/lib/format";
import { type KeadaanTopik, TOPIK, type Topik } from "@/lib/topik-usaha";
import { bukaBagian } from "./bagian-nomor";
import { useBahasa } from "./bahasa";
import { type ItemDokumen, KnowledgePanel } from "./knowledge-panel";
import { KepalaHalaman } from "./pola";
import { Pesan, SubmitButton } from "./ui";

/**
 * Halaman Informasi Usaha: tujuh hal yang paling sering ditanya pelanggan, mana yang sudah bisa dijawab AI dan mana yang
 * belum. Berkas, tulisan bebas, dan perapian AI ada di balik tombol "Unggah berkas".
 */
export function InformasiUsaha({ numberId, topik, dokumen, total, batasUtuh }: { numberId: number; topik: KeadaanTopik[]; dokumen: ItemDokumen[]; total: number; batasUtuh: number }) {
  const { b, t } = useBahasa();
  const [buka, setBuka] = useState<"berkas" | KeadaanTopik | null>(null);
  const bolehUbah = new Set(dokumen.map((d) => d.id));
  return (
    <div data-tur="knowledge">
      <KepalaHalaman
        judul={t("Informasi Usaha", "Business Info")}
        teks={t("AI hanya menjawab dari yang tertulis di sini.", "The AI only answers from what's written here.")}
        aksi={
          <>
            <button type="button" onClick={() => setBuka("berkas")} aria-haspopup="dialog" className="btn btn-ghost">
              <UploadCloud aria-hidden /> {t("Unggah berkas", "Upload files")}
            </button>
            <button type="button" onClick={() => bukaBagian("uji-bot")} data-tur-tab="uji" className="btn btn-ghost">
              <MessageCircleMore aria-hidden /> {t("Coba tanya AI", "Try asking the AI")}
            </button>
          </>
        }
      />
      <section aria-label={t("Daftar Informasi Usaha", "Business Info list")} className="kartu-bagian">
      <ul className="-my-3">
        {topik.map((k) => {
          const info = TOPIK.find((x) => x.kunci === k.kunci)!;
          const ada = !!k.dokumen || k.jumlah > 0;
          const ket = !ada
            ? t("Belum diisi, AI belum bisa menjawab", "Not filled in, the AI can't answer yet")
            : k.kunci === "produk" && k.jumlah > 0
              ? `${t(`${angka(k.jumlah)} produk`, `${angka(k.jumlah, b)} ${k.jumlah === 1 ? "product" : "products"}`)}${k.dokumen?.judul ? t(`, dari ${k.dokumen.judul}`, `, from ${k.dokumen.judul}`) : t(", dari Katalog produk", ", from the Product catalog")}`
              : (k.ringkas ?? "");
          return (
            <li key={k.kunci} className="flex h-[76px] items-center gap-3 border-b border-line sm:gap-4">
              {ada ? <CentangIsi className="size-6 shrink-0 text-accent" aria-hidden /> : <CircleDashed className="size-6 shrink-0 text-kunyit-tua" aria-hidden />}
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <p className="t-lb truncate">{info.label[b]}</p>
                <p data-analitik-privat className={`t-in truncate ${ada ? "text-muted" : "text-kunyit-tua"}`}>
                  {ket}
                </p>
              </div>
              {/* Dokumen sinkron otomatis (judulnya dikosongkan di topik-nomor.ts) tidak bisa diubah dari sini. */}
              {ada && k.dokumen && (!k.dokumen.judul || !bolehUbah.has(k.dokumen.id)) ? null : ada && !k.dokumen ? (
                <button type="button" onClick={() => bukaBagian("katalog")} className="btn btn-ghost btn-kecil shrink-0">
                  {t("Ubah", "Edit")}
                </button>
              ) : (
                <button type="button" onClick={() => setBuka(k)} aria-haspopup="dialog" aria-label={`${ada ? t("Ubah", "Edit") : t("Isi", "Add")} ${info.label[b]}`} className={`btn btn-kecil shrink-0 ${ada ? "btn-ghost" : "btn-primary"}`}>
                  {ada ? t("Ubah", "Edit") : t("Isi", "Add")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      </section>
      {buka === "berkas" && (
        <Dialog judul={t("Berkas dan tulisan", "Files and notes")} lebar="min(760px, 100vw)" tutup={() => setBuka(null)}>
          <KnowledgePanel numberId={numberId} total={total} batasUtuh={batasUtuh} dokumen={dokumen} />
        </Dialog>
      )}
      {buka && buka !== "berkas" && <IsiTopik key={buka.kunci} numberId={numberId} info={TOPIK.find((x) => x.kunci === buka.kunci)!} dokumen={buka.dokumen} tutup={() => setBuka(null)} />}
    </div>
  );
}

function Dialog({ judul, lebar, tutup, children }: { judul: string; lebar: string; tutup: () => void; children: React.ReactNode }) {
  const { t } = useBahasa();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={tutup} aria-label={judul} style={{ width: lebar }} className="m-auto max-h-[92svh] max-w-none rounded-3xl bg-surface p-0 text-fg shadow-pop backdrop:bg-fg/40 max-sm:mb-0 max-sm:rounded-b-none">
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="t-g">{judul}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label={t("Tutup", "Close")} className="-mr-2.5 grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Mengisi satu topik (menjadi dokumen berjudul topiknya), atau mengubah dokumen yang memuatnya. Isi lama selalu dimuat utuh. */
function IsiTopik({ numberId, info, dokumen, tutup }: { numberId: number; info: Topik; dokumen: { id: number; judul: string } | null; tutup: () => void }) {
  const { b, t } = useBahasa();
  const [isi, setIsi] = useState<string | null>(dokumen ? null : "");
  const [gagal, setGagal] = useState(false);
  const [hasil, aksi] = useActionState(tambahTeksAction, null);
  const id = dokumen?.id;
  useEffect(() => {
    if (!id) return;
    let hidup = true;
    // Unduhan teks lengkap (bukan pratinjau yang dipotong), supaya menyimpan tidak pernah membuang sisanya.
    fetch(`/api/knowledge/unduh?id=${id}&nomor=${numberId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((x) => hidup && setIsi(x.replace(/^\uFEFF/, "")))
      .catch(() => hidup && setGagal(true));
    return () => {
      hidup = false;
    };
  }, [id, numberId]);
  useEffect(() => {
    if (hasil?.ok) tutup();
  }, [hasil, tutup]);
  return (
    <Dialog judul={info.label[b]} lebar="min(600px, 100vw)" tutup={tutup}>
      <form action={aksi}>
        <input type="hidden" name="number_id" value={numberId} />
        <input type="hidden" name="judul" value={dokumen?.judul || info.label[b]} />
        {dokumen && <input type="hidden" name="ganti_id" value={dokumen.id} />}
        <label htmlFor="isi-topik" className="label">
          {dokumen ? t(`Isi "${dokumen.judul}"`, `Contents of "${dokumen.judul}"`) : info.tanya[b]}
        </label>
        {gagal ? (
          <p role="alert" className="t-ik text-danger">
            {t("Isinya gagal dimuat. Tutup lalu coba lagi.", "Couldn't load it. Close and try again.")}
          </p>
        ) : isi === null ? (
          <p className="t-ik flex h-40 items-center justify-center gap-2 text-muted">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t("Memuat isi…", "Loading…")}
          </p>
        ) : (
          <textarea id="isi-topik" name="isi" data-analitik-privat autoFocus required value={isi} onChange={(e) => setIsi(e.target.value)} rows={dokumen ? 12 : 6} className="field resize-y" />
        )}
        <p className="t-ik mt-2 text-muted">{t("AI memakai isi baru mulai chat berikutnya.", "The AI uses the new text from the next chat on.")}</p>
        <Pesan ok={false}>{hasil && !hasil.ok ? hasil.pesan : null}</Pesan>
        <div className="mt-5 flex justify-end">
          <SubmitButton disabled={isi === null}>{t("Simpan", "Save")}</SubmitButton>
        </div>
      </form>
    </Dialog>
  );
}
