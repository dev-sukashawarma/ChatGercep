"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, BellRing, ChevronDown, FileText, Film, Image as IkonGambar, Loader2, Lock, Megaphone, MessageSquareText, Paperclip, Pencil, Plus, Send, Trash2, UserRound, X } from "@/components/ikon";
import { BATAS_MATERI, type JenisMateri, MAKS_TEKS_SAPAAN, type Materi, type Produk, type SapaanIklan, teksSapaan } from "@/lib/katalog-def";
import { useBahasa } from "./bahasa";
import { Pesan, Saklar } from "./ui";
import Link from "./link";
import { JudulBagian, kelasButir, kelasSegmen } from "./pola";
import { useTurOpsional } from "./tur";
import { TUR_KATALOG_PINTAR } from "./isi-tur";

/** Perkecil foto di browser (sisi terpanjang `maks` px, JPEG): cukup tajam di WhatsApp, unggahan & database tetap kecil. */
export async function perkecil(berkas: File, maks = 1080): Promise<Blob> {
  const bmp = await createImageBitmap(berkas);
  const skala = Math.min(1, maks / Math.max(bmp.width, bmp.height));
  const kanvas = document.createElement("canvas");
  kanvas.width = Math.max(1, Math.round(bmp.width * skala));
  kanvas.height = Math.max(1, Math.round(bmp.height * skala));
  const ctx = kanvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // PNG transparan jadi latar putih, bukan hitam
  ctx.fillRect(0, 0, kanvas.width, kanvas.height);
  ctx.drawImage(bmp, 0, 0, kanvas.width, kanvas.height);
  bmp.close();
  return new Promise((ok, gagal) => kanvas.toBlob((b) => (b ? ok(b) : gagal(new Error("foto"))), "image/jpeg", 0.85));
}

const urlMateri = (m: Pick<Materi, "id" | "diubah">) => `/api/katalog/materi/berkas?id=${m.id}&v=${m.diubah}`;
const mb = (n: number) => `${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;

function IkonJenis({ jenis, className = "size-4" }: { jenis: JenisMateri | null; className?: string }) {
  if (jenis === "video") return <Film className={`${className} text-nila`} aria-hidden />;
  if (jenis === "dokumen") return <FileText className={`${className} text-danger`} aria-hidden />;
  if (jenis === "gambar") return <IkonGambar className={`${className} text-accent`} aria-hidden />;
  return <MessageSquareText className={`${className} text-muted`} aria-hidden />;
}

/** Dialog katalog (produk & materi), sebentuk dengan dialog Informasi Usaha. */
export function DialogKatalog({ judul, tutup, children }: { judul: string; tutup: () => void; children: React.ReactNode }) {
  const { t } = useBahasa();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={tutup} aria-label={judul} className="m-auto max-h-[92svh] w-[min(600px,100vw)] max-w-none rounded-3xl bg-surface p-0 text-fg shadow-pop backdrop:bg-fg/40 max-sm:mb-0 max-sm:rounded-b-none">
      <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="t-g">{judul}</h2>
          <button type="button" onClick={tutup} aria-label={t("Tutup", "Close")} className="-mr-2.5 grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Unggah dengan kemajuan (fetch belum punya progres unggah). */
function unggah(url: string, fd: FormData, padaProgres: (p: number) => void): Promise<{ status: number; isi: { error?: string } }> {
  return new Promise((ok, gagal) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.upload.onprogress = (e) => e.lengthComputable && padaProgres(e.loaded / e.total);
    x.onload = () => {
      let isi: { error?: string } = {};
      try {
        isi = JSON.parse(x.responseText);
      } catch {}
      ok({ status: x.status, isi });
    };
    x.onerror = () => gagal(new Error("jaringan"));
    x.send(fd);
  });
}

const SARAN_TOPIK = ["Brosur", "Lokasi", "Skema cicilan", "Video ke lokasi", "Denah & tipe", "Promo"];

/**
 * Materi jawaban satu item katalog (Katalog Pintar): brosur, lokasi, skema cicilan, video, dsb. AI mengirimnya saat
 * pelanggan menanyakan topik itu untuk item ini.
 */
export function MateriProduk({ numberId, produk, bukaAwal = false }: { numberId: number; produk: Produk; bukaAwal?: boolean }) {
  const router = useRouter();
  const daftar = produk.materi ?? [];
  // bukaAwal: produk baru saja ditambahkan, form materi langsung terbuka (video/PDF tidak bisa diunggah sebelum produk ada).
  const [edit, setEdit] = useState<Materi | "baru" | null>(bukaAwal ? "baru" : null);
  const kotak = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (bukaAwal) kotak.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [bukaAwal]);
  const [sedang, mulai] = useTransition();
  const [tanyaHapus, setTanyaHapus] = useState<number | null>(null);
  const [terbuka, setTerbuka] = useState(false);
  const { t } = useBahasa();
  const penuh = daftar.length >= BATAS_MATERI.perProduk;

  const jalankan = (fn: () => Promise<unknown>) =>
    mulai(async () => {
      await fn();
      router.refresh();
    });

  const kelasIkon = "grid size-9 place-items-center rounded-xl text-faint hover:bg-subtle hover:text-fg disabled:opacity-30";
  const geser = (id: number, arah: -1 | 1) => jalankan(() => fetch("/api/katalog/materi", { method: "PATCH", body: JSON.stringify({ number_id: numberId, id, arah }) }));
  return (
    <div ref={kotak} data-tur="katalog-pintar-materi" className="sm:pl-[72px]">
      {daftar.length === 0 ? (
        <button type="button" data-analitik="Katalog Pintar: tambah materi" onClick={() => setEdit("baru")} className="t-lk mt-1 inline-flex min-h-7 items-center gap-1.5 rounded text-accent hover:underline">
          <Plus className="size-4" aria-hidden /> {t("Tambah materi", "Add material")}
        </button>
      ) : (
        <button type="button" data-analitik="Katalog Pintar: buka materi" aria-expanded={terbuka} onClick={() => setTerbuka((x) => !x)} className="t-lk mt-1 inline-flex min-h-7 items-center gap-1.5 rounded text-accent hover:underline">
          {t(`${daftar.length} materi`, `${daftar.length} ${daftar.length === 1 ? "material" : "materials"}`)}
          <ChevronDown className={`size-4 transition-transform ${terbuka ? "rotate-180" : ""}`} aria-hidden />
        </button>
      )}
      {daftar.length > 0 && terbuka && (
        <div className={sedang ? "opacity-60" : ""}>
          <ul>
            {daftar.map((m, i) => (
              <li key={m.id} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2">
                <IkonJenis jenis={m.jenis} className="size-5 shrink-0" />
                <span className="min-w-[10rem] flex-1">
                  <span className="t-ln block truncate">{m.topik}</span>
                  <span className="t-ik block truncate text-muted">
                    {m.teks || (m.namaBerkas ?? "")}
                    {m.dikirimN > 0 && <span className="text-faint"> · {t(`terkirim ${m.dikirimN}×`, `sent ${m.dikirimN}×`)}</span>}
                  </span>
                </span>
                {tanyaHapus === m.id ? (
                  <span className="ml-auto flex shrink-0 items-center gap-2">
                    <button type="button" data-analitik="Katalog Pintar: hapus materi (ya)" onClick={() => jalankan(() => fetch(`/api/katalog/materi?number_id=${numberId}&id=${m.id}`, { method: "DELETE" }))} className="btn btn-danger btn-kecil">
                      {t("Hapus", "Delete")}
                    </button>
                    <button type="button" onClick={() => setTanyaHapus(null)} className="btn btn-ghost btn-kecil">
                      {t("Batal", "Cancel")}
                    </button>
                  </span>
                ) : (
                  <span className="ml-auto flex shrink-0 items-center">
                    <button type="button" aria-label={t(`Naikkan ${m.topik}`, `Move ${m.topik} up`)} disabled={i === 0 || sedang} onClick={() => geser(m.id, -1)} className={kelasIkon}>
                      <ArrowUp className="size-4" aria-hidden />
                    </button>
                    <button type="button" aria-label={t(`Turunkan ${m.topik}`, `Move ${m.topik} down`)} disabled={i === daftar.length - 1 || sedang} onClick={() => geser(m.id, 1)} className={kelasIkon}>
                      <ArrowDown className="size-4" aria-hidden />
                    </button>
                    <button type="button" data-analitik="Katalog Pintar: ubah materi" aria-label={t(`Ubah ${m.topik}`, `Edit ${m.topik}`)} onClick={() => setEdit(m)} className={kelasIkon}>
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button type="button" aria-label={t(`Hapus ${m.topik}`, `Delete ${m.topik}`)} onClick={() => setTanyaHapus(m.id)} className={`${kelasIkon} hover:!bg-danger-soft hover:!text-danger`}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-3 border-t border-line pt-2">
            <button type="button" data-analitik="Katalog Pintar: tambah materi" disabled={penuh} onClick={() => setEdit("baru")} className="btn btn-ghost btn-kecil">
              <Plus aria-hidden /> {t("Tambah materi", "Add material")}
            </button>
            <span className="t-im text-faint tabular-nums">
              {daftar.length}/{BATAS_MATERI.perProduk}
            </span>
          </div>
        </div>
      )}
      {edit && (
        <DialogKatalog judul={edit === "baru" ? t("Materi baru", "New material") : t("Ubah materi", "Edit material")} tutup={() => setEdit(null)}>
          <p className="t-lb -mt-3 mb-4 truncate">{produk.nama}</p>
          {bukaAwal && edit === "baru" && daftar.length === 0 && (
            <p className="t-ik mb-4 rounded-[14px] bg-santan px-5 py-4">
              {t("Produk tersimpan. Tambahkan video, brosur PDF, atau gambar untuk produk ini, atau tutup bila tidak perlu.", "Product saved. Add a video, PDF brochure, or image for this product, or close this if you don't need it.")}
            </p>
          )}
          {daftar.length === 0 && (
            <p className="t-ik mb-4 text-muted">
              {t("Mis. Brosur (PDF), Lokasi (gambar peta), Video ke lokasi, Skema cicilan.", "E.g. Brochure (PDF), Location (map image), Site video, Installment plan.")}
            </p>
          )}
          <FormMateri key={edit === "baru" ? "baru" : edit.id} numberId={numberId} produk={produk} materi={edit === "baru" ? null : edit} selesai={() => setEdit(null)} />
        </DialogKatalog>
      )}
    </div>
  );
}

function FormMateri({ numberId, produk, materi, selesai }: { numberId: number; produk: Produk; materi: Materi | null; selesai: () => void }) {
  const router = useRouter();
  const [topik, setTopik] = useState(materi?.topik ?? "");
  const [teks, setTeks] = useState(materi?.teks ?? "");
  const [berkas, setBerkas] = useState<{
    blob: Blob;
    nama: string;
    jenis: JenisMateri;
    url: string;
  } | null>(null);
  const [hapusBerkas, setHapusBerkas] = useState(false);
  const [progres, setProgres] = useState<number | null>(null);
  const [galat, setGalat] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { t } = useBahasa();
  const lama =
    materi?.jenis && !hapusBerkas
      ? {
          jenis: materi.jenis,
          url: urlMateri(materi),
          nama: materi.namaBerkas ?? materi.topik,
        }
      : null;
  const tampil = berkas ?? lama;

  useEffect(() => () => void (berkas && URL.revokeObjectURL(berkas.url)), [berkas]);

  const pilih = async (f: File) => {
    setGalat("");
    const jenis: JenisMateri | null = f.type.startsWith("image/") ? "gambar" : f.type.startsWith("video/") ? "video" : f.type === "application/pdf" || /\.pdf$/i.test(f.name) ? "dokumen" : null;
    if (!jenis) return setGalat(t("Pilih gambar (JPG/PNG/WebP), video MP4, atau PDF.", "Choose an image (JPG/PNG/WebP), an MP4 video, or a PDF."));
    try {
      const blob = jenis === "gambar" ? await perkecil(f, 1600) : f;
      const maks = jenis === "video" ? BATAS_MATERI.videoByte : jenis === "dokumen" ? BATAS_MATERI.dokumenByte : BATAS_MATERI.gambarByte;
      if (blob.size > maks) return setGalat(t(`Berkas ${mb(blob.size)}, maksimal ${mb(maks)}.`, `File is ${mb(blob.size)}, max ${mb(maks)}.`));
      setBerkas({
        blob,
        nama: jenis === "gambar" ? f.name.replace(/\.\w+$/, ".jpg") : f.name,
        jenis,
        url: URL.createObjectURL(blob),
      });
      setHapusBerkas(false);
    } catch {
      setGalat(t("Berkas tidak bisa dibaca.", "Couldn't read the file."));
    }
  };

  const simpan = async (e: React.FormEvent) => {
    e.preventDefault();
    setGalat("");
    const fd = new FormData();
    fd.set("number_id", String(numberId));
    fd.set("produk_id", String(produk.id));
    if (materi) fd.set("id", String(materi.id));
    fd.set("topik", topik);
    fd.set("teks", teks);
    if (berkas) fd.set("berkas", berkas.blob, berkas.nama);
    else if (hapusBerkas) fd.set("hapus_berkas", "1");
    setProgres(0);
    try {
      const r = await unggah("/api/katalog/materi", fd, setProgres);
      if (r.status !== 200) return setGalat(r.isi.error ?? t(`Gagal menyimpan (HTTP ${r.status}).`, `Couldn't save (HTTP ${r.status}).`));
      router.refresh();
      selesai();
    } catch {
      setGalat(t("Koneksi terputus. Coba lagi.", "Connection lost. Please try again."));
    } finally {
      setProgres(null);
    }
  };

  const sedang = progres !== null;
  return (
    <form onSubmit={simpan} className="space-y-5">
      <label className="block">
        <span className="label">{t("Topik (kapan dikirim)", "Topic (when it's sent)")}</span>
        <input
          value={topik}
          onChange={(e) => setTopik(e.target.value)}
          required
          minLength={2}
          maxLength={BATAS_MATERI.topik}
          placeholder={t("mis. Brosur, Lokasi, Skema cicilan", "e.g. Brochure, Location, Installments")}
          className="field"
        />
      </label>
      {!materi && (
        <div className="!mt-2 flex flex-wrap gap-1.5">
          {SARAN_TOPIK.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setTopik(s)}
              aria-pressed={topik === s}
              className={`h-8 rounded-lg px-2.5 ${topik === s ? "t-lm bg-accent-soft text-accent-hover" : "t-im bg-subtle text-muted hover:text-fg"}`}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <label className="block">
        <span className="label">{t("Teks jawaban (ikut terkirim sebagai keterangan)", "Answer text (sent as the caption)")}</span>
        <textarea
          value={teks}
          onChange={(e) => setTeks(e.target.value)}
          rows={3}
          maxLength={BATAS_MATERI.teks}
          placeholder={t("mis. Lokasi 5 menit dari tol, dekat sekolah & pasar. Link maps: …", "e.g. 5 minutes from the toll road, near schools & markets. Maps link: …")}
          className="field"
        />
        <span className="t-im mt-1 block text-right text-faint tabular-nums">
          {teks.length}/{BATAS_MATERI.teks}
        </span>
      </label>
      <div>
        <span className="label">{t("Lampiran (opsional)", "Attachment (optional)")}</span>
        {tampil ? (
          <div className="flex items-center gap-3 border-y border-line py-3">
            {tampil.jenis === "gambar" ? (
              // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal / berkas privat
              <img src={tampil.url} alt="" className="size-14 rounded-md object-cover" />
            ) : tampil.jenis === "video" ? (
              <video src={tampil.url} className="h-14 w-20 rounded-md bg-black object-cover" muted preload="metadata" />
            ) : (
              <span className="grid size-14 place-items-center rounded-md bg-danger-soft">
                <FileText className="size-6 text-danger" aria-hidden />
              </span>
            )}
            <span className="t-ik min-w-0 flex-1">
              <span className="t-lk block truncate">{tampil.nama}</span>
              <span className="text-muted">
                {tampil.jenis === "video" ? "Video" : tampil.jenis === "dokumen" ? "PDF" : t("Gambar", "Image")}
                {berkas ? ` · ${mb(berkas.blob.size)}` : ""}
              </span>
            </span>
            <button type="button" onClick={() => input.current?.click()} className="btn btn-ghost btn-kecil">
              {t("Ganti", "Replace")}
            </button>
            <button
              type="button"
              aria-label={t("Hapus lampiran", "Remove attachment")}
              onClick={() => {
                setBerkas(null);
                setHapusBerkas(true);
              }}
              className="grid size-9 place-items-center rounded-xl text-muted hover:bg-danger-soft hover:text-danger"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="t-ik flex min-h-14 w-full items-center justify-center gap-2 rounded-[14px] bg-santan px-4 py-3 text-muted hover:text-accent"
          >
            <Paperclip className="size-4" aria-hidden /> {t("Pilih gambar, video MP4 (≤16 MB), atau PDF (≤10 MB)", "Choose an image, MP4 video (≤16 MB), or PDF (≤10 MB)")}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,application/pdf"
          aria-label={t("Lampiran materi", "Material attachment")}
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void pilih(f);
          }}
        />
      </div>
      {galat && <Pesan ok={false}>{galat}</Pesan>}
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        <button type="button" onClick={selesai} className="btn btn-ghost">
          {t("Batal", "Cancel")}
        </button>
        <button type="submit" disabled={sedang} className="btn btn-primary">
          {sedang && <Loader2 className="animate-spin" aria-hidden />}
          {sedang && progres! < 1 && berkas
            ? t(`Mengunggah ${Math.round(progres! * 100)}%`, `Uploading ${Math.round(progres! * 100)}%`)
            : materi
              ? t("Simpan", "Save")
              : t("Tambah materi", "Add material")}
        </button>
      </div>
    </form>
  );
}

/** Kartu ajakan untuk nomor yang belum diizinkan memakai Katalog Pintar (izin per nomor). */
/** Izinnya sudah ada (atau katalog memang belum terbuka), tetapi akunnya tidak sedang berlangganan. */
export function SapaanPerluPaket() {
  const { t } = useBahasa();
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] bg-santan px-5 py-4">
      <p className="t-in">{t("Sapaan pertama berjalan selama akun Anda punya paket aktif.", "The first greeting runs while your account has an active plan.")}</p>
      <Link href="/langganan" className="btn btn-primary btn-kecil">
        {t("Lihat paket", "View plans")}
      </Link>
    </div>
  );
}

export function KatalogPintarTerkunci() {
  const { t } = useBahasa();
  return (
    <section>
      <JudulBagian
        judul="Katalog Pintar"
        aksi={
          <span className="t-lm inline-flex h-7 items-center gap-1.5 rounded-lg bg-subtle px-2.5 text-muted">
            <Lock className="size-3.5" aria-hidden /> {t("Perlu diaktifkan", "Needs activation")}
          </span>
        }
      />
      <ul>
        {(
          [
            [FileText, t("AI mengirim brosur, video, & PDF per produk sesuai pertanyaan pelanggan.", "AI sends brochures, videos & PDFs per product based on the customer's question.")],
            [Megaphone, t("Sapaan otomatis untuk lead dari iklan Meta, lengkap dengan pilihan produk.", "Automatic greeting for Meta ad leads, with product choices.")],
            [BellRing, t("Laporan prospek hangat & panas langsung ke Telegram Anda.", "Warm & hot lead reports straight to your Telegram.")],
          ] as const
        ).map(([Ikon, isi]) => (
          <li key={isi} className="flex min-h-[76px] items-center gap-4 border-b border-line py-3">
            <Ikon className="size-6 shrink-0 text-accent" aria-hidden />
            <p className="t-in">{isi}</p>
          </li>
        ))}
      </ul>
      <p className="t-in mt-6 rounded-[14px] bg-santan px-5 py-4">
        {t("Hubungi CS ChatGerCep untuk mengaktifkan Katalog Pintar di nomor ini.", "Contact ChatGerCep support to enable Smart Catalog on this number.")}
      </p>
    </section>
  );
}

/** Pengaturan sapaan pertama untuk lead (chat baru dari iklan Meta / semua chat baru). */
export function KartuSapaan({ numberId, awal, produk, terkirim }: { numberId: number; awal: SapaanIklan; produk: Produk[]; terkirim: number }) {
  const router = useRouter();
  const { t } = useBahasa();
  // Belum pernah diisi: langsung berisi contoh dengan {nama}, supaya jelas nama pelanggan diisi sistem, bukan diketik.
  const [s, setS] = useState<SapaanIklan>(() =>
    awal.teks.trim()
      ? awal
      : { ...awal, teks: t("Halo {nama}, terima kasih sudah menghubungi kami 🙏\nMau info produk yang mana nih?", "Hi {nama}, thanks for reaching out 🙏\nWhich product would you like to know about?") },
  );
  const kolomTeks = useRef<HTMLTextAreaElement>(null);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);
  const [sedang, mulai] = useTransition();
  const tur = useTurOpsional();
  // Datang dari pengumuman "Fitur baru" (?tur=katalog-pintar): buka tab Katalog, putar panduannya, buang parameternya.
  const turDiminta = useSearchParams().get("tur") === "katalog-pintar";
  useEffect(() => {
    if (!turDiminta) return;
    let lanjut: ReturnType<typeof setTimeout> | undefined;
    const id = setTimeout(() => {
      window.dispatchEvent(new CustomEvent("nomor:tab", { detail: "katalog" }));
      lanjut = setTimeout(() => {
        tur?.mulai("katalog-pintar", TUR_KATALOG_PINTAR(t));
        const u = new URL(location.href);
        u.searchParams.delete("tur");
        history.replaceState(history.state, "", u);
      }, 450);
    }, 900);
    return () => {
      clearTimeout(id);
      clearTimeout(lanjut);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turDiminta]);
  const semuaMateri = produk.filter((p) => p.tersedia).flatMap((p) => (p.materi ?? []).map((m) => ({ ...m, produk: p.nama })));
  const ubah = (x: Partial<SapaanIklan>) => {
    setS((l) => ({ ...l, ...x }));
    setPesan(null);
  };
  // Pratinjau memakai contoh nama, supaya terlihat {nama} benar-benar diganti nama pelanggan.
  const CONTOH_NAMA = "Budi";
  const pratinjau = teksSapaan(s, produk, CONTOH_NAMA);
  const pakaiNama = /\{nama\}/i.test(s.teks);
  /** Sisipkan {nama} di posisi kursor (atau di akhir sapaan pertama "Halo"). */
  const sisipNama = () => {
    const el = kolomTeks.current;
    const a = el?.selectionStart ?? s.teks.length;
    const b = el?.selectionEnd ?? a;
    const teks = (s.teks.slice(0, a) + "{nama}" + s.teks.slice(b)).slice(0, MAKS_TEKS_SAPAAN);
    ubah({ teks });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(a + 6, a + 6);
    });
  };
  const lampiran = s.materi.map((id) => semuaMateri.find((m) => m.id === id)).filter((m): m is (typeof semuaMateri)[number] => !!m);

  const simpan = () =>
    mulai(async () => {
      const r = await fetch("/api/katalog/sapaan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number_id: numberId, ...s }),
      }).catch(() => null);
      const d = (await r?.json().catch(() => ({}))) as { error?: string } | undefined;
      if (!r?.ok)
        return setPesan({
          ok: false,
          teks: d?.error ?? t("Gagal menyimpan.", "Couldn't save."),
        });
      setPesan({ ok: true, teks: t("Tersimpan.", "Saved.") });
      router.refresh();
    });

  return (
    <section data-tur="katalog-pintar-sapaan">
      <div className="flex min-h-20 items-center justify-between gap-4 border-b border-line pb-4">
        <div className="min-w-0">
          <h2 className="t-lb">{t("Kirim sapaan pertama", "Send a first greeting")}</h2>
          <p className="t-in text-muted">
            {t(
              "Dikirim otomatis sekali, saat orang baru pertama kali chat. Pesan berikutnya dijawab AI seperti biasa.",
              "Sent automatically once, when someone chats for the first time. Later messages are answered by AI as usual.",
            )}
          </p>
        </div>
        <Saklar aktif={s.aktif} onUbah={(v) => ubah({ aktif: v })} label={t("Sapaan pertama aktif", "First greeting on")} analitik="Katalog Pintar: saklar sapaan" />
      </div>

      <div className={`mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] ${s.aktif ? "" : "opacity-60"}`}>
        <div className="min-w-0 space-y-5">
        <fieldset>
          <legend className="label">{t("Kirim untuk", "Send to")}</legend>
          <div>
            {(
              [
                ["iklan", t("Lead dari iklan Meta saja", "Meta ad leads only"), t("Chat yang masuk lewat iklan Click-to-WhatsApp", "Chats that come from Click-to-WhatsApp ads")],
                ["semua", t("Semua chat baru", "All new chats"), t("Setiap orang yang pertama kali chat", "Everyone who chats for the first time")],
              ] as const
            ).map(([v, judul, ket]) => (
              <label key={v} className="flex min-h-16 cursor-pointer items-center gap-3 border-b border-line py-2.5">
                <input type="radio" name={`cakupan-${numberId}`} checked={s.cakupan === v} onChange={() => ubah({ cakupan: v })} className="size-5 shrink-0 accent-[var(--color-accent)]" />
                <span>
                  <span className="t-ln block">{judul}</span>
                  <span className="t-ik block text-muted">{ket}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
            <label htmlFor={`sapaan-teks-${numberId}`} className="label !mb-0">
              {t("Teks sapaan", "Greeting text")}
            </label>
            <button
              type="button"
              onClick={sisipNama}
              title={t("Sisipkan nama pelanggan (diisi otomatis oleh sistem)", "Insert the customer's name (filled in automatically)")}
              className="btn btn-ghost btn-kecil"
            >
              <UserRound aria-hidden /> {t("+ Nama pelanggan", "+ Customer name")}
            </button>
          </div>
          <textarea
            id={`sapaan-teks-${numberId}`}
            ref={kolomTeks}
            value={s.teks}
            onChange={(e) => ubah({ teks: e.target.value })}
            rows={4}
            maxLength={MAKS_TEKS_SAPAAN}
            placeholder={t(
              "Halo {nama}, terima kasih sudah menghubungi kami 🙏\nMau info perumahan yang mana nih?",
              "Hi {nama}, thanks for reaching out 🙏\nWhich property would you like to know about?",
            )}
            className="field"
          />
          <span className="t-im mt-2 flex justify-between gap-3">
            <span className={pakaiNama ? "text-accent" : "text-muted"}>
              {pakaiNama
                ? t(
                    "✓ {nama} otomatis diganti nama profil WhatsApp tiap pelanggan. Tidak perlu diisi sendiri; kalau namanya kosong, ditulis \"Kak\".",
                    "✓ {nama} is replaced automatically with each customer's WhatsApp profile name. No need to fill it in; if there's no name, \"Kak\" is used.",
                  )
                : t("Tekan \"+ Nama pelanggan\" supaya sapaan menyebut nama tiap pelanggan secara otomatis.", "Tap \"+ Customer name\" so the greeting greets each customer by name automatically.")}
            </span>
            <span className="shrink-0 text-faint tabular-nums">
              {s.teks.length}/{MAKS_TEKS_SAPAAN}
            </span>
          </span>
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={s.pilihan} onChange={(e) => ubah({ pilihan: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]" />
          <span>
            <span className="t-ln block">{t("Sertakan daftar pilihan produk", "Include a product choice list")}</span>
            <span className="t-ik block text-muted">
              {t("Pelanggan cukup membalas angka, AI langsung fokus ke produk yang dipilih.", "Customers just reply with a number, and AI focuses on the chosen product.")}
            </span>
          </span>
        </label>

        <div>
          <span className="label">
            {t("Lampiran sapaan", "Greeting attachments")}{" "}
            <span className="t-ik text-faint">
              ({s.materi.length}/{BATAS_MATERI.perBalasan})
            </span>
          </span>
          {semuaMateri.length === 0 ? (
            <p className="t-ik text-muted">
              {t("Tambahkan materi (mis. brosur) di Katalog produk, lalu pilih di sini.", "Add materials (e.g. a brochure) in the Product catalog, then pick them here.")}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {semuaMateri.map((m) => {
                const dipilih = s.materi.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={!dipilih && s.materi.length >= BATAS_MATERI.perBalasan}
                    onClick={() =>
                      ubah({
                        materi: dipilih ? s.materi.filter((x) => x !== m.id) : [...s.materi, m.id],
                      })
                    }
                    aria-pressed={dipilih}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 disabled:opacity-40 ${dipilih ? "t-lm bg-accent-soft text-accent-hover" : "t-im bg-subtle text-muted hover:text-fg"}`}
                  >
                    <IkonJenis jenis={m.jenis} className="size-3.5" /> {m.produk} · {m.topik}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={simpan} disabled={sedang} className="btn btn-primary">
            {sedang && <Loader2 className="animate-spin" aria-hidden />}
            {t("Simpan sapaan", "Save greeting")}
          </button>
          {terkirim > 0 && <span className="t-ik text-muted tabular-nums">{t(`Sudah terkirim ${terkirim}×`, `Sent ${terkirim}×`)}</span>}
          {pesan && <Pesan ok={pesan.ok}>{pesan.teks}</Pesan>}
        </div>
        </div>

        {(pratinjau || lampiran.length > 0) && (
          <div className="flex min-w-0 flex-col gap-2 rounded-[20px] bg-santan p-4 lg:sticky lg:top-6">
            <p className="t-lk">
              {t("Pratinjau di WhatsApp", "WhatsApp preview")}
              {pakaiNama && <span className="t-im block text-muted">{t(`Contoh untuk pelanggan bernama ${CONTOH_NAMA}`, `Example for a customer named ${CONTOH_NAMA}`)}</span>}
            </p>
            {pratinjau && <div className="t-ik max-w-[92%] self-end rounded-[18px] rounded-br-[4px] bg-accent-soft px-4 py-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{pratinjau}</div>}
            {lampiran.map((m) => (
              <div key={m.id} className="t-ik flex max-w-[92%] items-center gap-2 self-end rounded-[18px] rounded-br-[4px] bg-accent-soft px-4 py-3">
                <IkonJenis jenis={m.jenis} />
                <span className="truncate">
                  {m.produk} · {m.topik}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

interface StatusTg {
  siap: boolean;
  tersambung: boolean;
  nama: string | null;
  notif: 0 | 1 | 2;
}

/** Sambungan Telegram untuk notifikasi prospek hangat/panas (per akun). */
export function KartuTelegram({ awal }: { awal: StatusTg }) {
  const [st, setSt] = useState<StatusTg>(awal);
  const [menunggu, setMenunggu] = useState(false);
  const [galat, setGalat] = useState("");
  const [sedang, mulai] = useTransition();
  const { t } = useBahasa();

  // Selagi pengguna menekan Start di Telegram: cek status tiap 3 dtk (paling lama 5 menit).
  useEffect(() => {
    if (!menunggu) return;
    const mulaiPada = Date.now();
    const id = setInterval(async () => {
      if (Date.now() - mulaiPada > 300_000) return setMenunggu(false);
      const r = await fetch("/api/telegram", { cache: "no-store" }).catch(() => null);
      const d = (await r?.json().catch(() => null)) as StatusTg | null;
      if (d?.tersambung) {
        setSt(d);
        setMenunggu(false);
      }
    }, 3000);
    return () => clearInterval(id);
  }, [menunggu]);

  const kirim = (isi: Record<string, unknown>) =>
    fetch("/api/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isi),
    }).then(async (r) => ({
      ok: r.ok,
      d: (await r.json().catch(() => ({}))) as { url?: string; error?: string },
    }));

  const sambung = () =>
    mulai(async () => {
      setGalat("");
      // Jendela dibuka dulu (masih dalam klik pengguna) supaya tidak diblokir browser, lalu diarahkan ke tautan.
      const jendela = window.open("about:blank", "_blank");
      const r = await kirim({ aksi: "sambung" }).catch(() => null);
      if (!r?.ok || !r.d.url) {
        jendela?.close();
        return setGalat(r?.d.error ?? t("Gagal membuat tautan.", "Couldn't create the link."));
      }
      if (jendela) jendela.location.href = r.d.url;
      else window.location.href = r.d.url;
      setMenunggu(true);
    });

  const aturNotif = (n: 0 | 1 | 2) =>
    mulai(async () => {
      setSt((x) => ({ ...x, notif: n }));
      await kirim({ aksi: "notif", notif: n }).catch(() => null);
    });

  const putus = () =>
    mulai(async () => {
      await kirim({ aksi: "putus" }).catch(() => null);
      setSt((x) => ({ ...x, tersambung: false, nama: null }));
    });

  return (
    <section data-tur="katalog-pintar-telegram">
      <JudulBagian
        judul={t("Notifikasi prospek ke Telegram", "Lead alerts on Telegram")}
        teks={t(
          "Saat AI menilai chat jadi prospek hangat atau panas, laporannya langsung masuk Telegram Anda supaya bisa di-follow up manual. Lewat Telegram, jadi nomor WhatsApp Anda tetap aman.",
          "When AI judges a chat a warm or hot lead, the report goes straight to your Telegram so you can follow up manually. Via Telegram, so your WhatsApp number stays safe.",
        )}
      />

      {!st.siap ? (
        <p className="t-in rounded-[14px] bg-santan px-5 py-4">
          {t("Bot Telegram ChatGerCep sedang disiapkan. Coba lagi nanti.", "The ChatGerCep Telegram bot is being set up. Please check back later.")}
        </p>
      ) : st.tersambung ? (
        <div className="space-y-5">
          <div className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-line py-3">
            <div className="min-w-0">
              <p className="t-lb">{t("Tersambung", "Connected")}</p>
              {st.nama && <p className="t-in truncate text-muted">{st.nama}</p>}
            </div>
            <button type="button" onClick={putus} disabled={sedang} className="btn btn-danger btn-kecil">
              {t("Putuskan", "Disconnect")}
            </button>
          </div>
          <fieldset>
            <legend className="label">{t("Kirim notifikasi untuk", "Send alerts for")}</legend>
            <div className={kelasSegmen}>
              {(
                [
                  [1, t("Hangat & panas", "Warm & hot")],
                  [2, t("Panas saja", "Hot only")],
                  [0, t("Mati", "Off")],
                ] as const
              ).map(([v, l]) => (
                <button key={v} type="button" onClick={() => aturNotif(v)} disabled={sedang} aria-pressed={st.notif === v} className={kelasButir(st.notif === v)}>
                  {l}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      ) : (
        <div className="space-y-4">
          <ol className="t-in space-y-1 text-muted">
            <li>1. {t("Tekan tombol di bawah, Telegram akan terbuka.", "Press the button below and Telegram will open.")}</li>
            <li>2. {t("Tekan Start / Mulai di chat bot ChatGerCep.", "Press Start in the ChatGerCep bot chat.")}</li>
            <li>3. {t("Selesai, halaman ini otomatis berubah jadi Tersambung.", "Done, this page switches to Connected automatically.")}</li>
          </ol>
          <button type="button" onClick={sambung} disabled={sedang} className="btn btn-primary">
            {sedang ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            {t("Sambungkan Telegram", "Connect Telegram")}
          </button>
          {menunggu && (
            <p className="t-ik flex items-center gap-2 text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden /> {t("Menunggu Anda menekan Start di Telegram…", "Waiting for you to press Start in Telegram…")}
            </p>
          )}
          {galat && <Pesan ok={false}>{galat}</Pesan>}
        </div>
      )}
    </section>
  );
}
