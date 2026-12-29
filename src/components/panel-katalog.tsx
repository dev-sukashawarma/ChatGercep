"use client";

import { useRef, useState, useTransition } from "react";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Film, ImagePlus, Loader2, Lock, Plus, Search, Trash2 } from "@/components/ikon";
import { geserProdukAction, hapusProdukAction, tersediaProdukAction } from "@/app/actions";
import { BATAS_KATALOG, type Produk } from "@/lib/katalog-def";
import { useBahasa } from "./bahasa";
import { Pesan, Saklar } from "./ui";
import { DialogKatalog, MateriProduk, perkecil } from "./katalog-pintar";
import { JudulBagian } from "./pola";
import { SalinKatalog } from "./salin-katalog";

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
const urlFoto = (p: Produk) => `/api/katalog/foto?id=${p.id}&v=${p.diubah}`;

/**
 * Katalog produk satu nomor (fitur paket berbayar). Produk berisi foto, nama, harga, dan keterangan; AI memakainya
 * sebagai sumber harga dan bisa mengirim daftar katalog atau foto produk ke pelanggan di WhatsApp.
 */
/**
 * `nomorLain` = jumlah nomor lain di akun yang sama: tombol "Salin ke nomor lain" hanya tampil bila ada tujuannya.
 */
export function PanelKatalog({ numberId, produk, boleh, pintar = false, nomorLain = 0 }: { numberId: number; produk: Produk[]; boleh: boolean; pintar?: boolean; nomorLain?: number }) {
  const [edit, setEdit] = useState<Produk | "baru" | null>(null);
  /** Produk yang baru ditambahkan: form "Materi jawaban"-nya langsung dibuka supaya video/PDF bisa diunggah. */
  const [bukaMateri, setBukaMateri] = useState<number | null>(null);
  const [cari, setCari] = useState("");
  const q = cari.trim().toLowerCase();
  const tampil = q ? produk.filter((p) => `${p.nama} ${p.deskripsi}`.toLowerCase().includes(q)) : produk;
  const penuh = produk.length >= BATAS_KATALOG.produk;
  const { t } = useBahasa();

  if (!boleh)
    return (
      <section>
        <JudulBagian
          judul={t("Tersedia di paket berbayar", "Available on paid plans")}
          aksi={
            <span className="t-lm inline-flex h-7 items-center gap-1.5 rounded-lg bg-subtle px-2.5 text-muted">
              <Lock className="size-3.5" aria-hidden /> {t("Paket berbayar", "Paid plans")}
            </span>
          }
        />
        <p className="t-in max-w-2xl text-muted">
          {t(
            "Tambahkan produk lengkap dengan foto dan harga. Saat pelanggan minta katalog atau menanyakan produk, AI langsung mengirim daftar dan foto produknya di WhatsApp.",
            "Add products with photos and prices. When customers ask for the catalog or about a product, AI sends the list and product photos right in WhatsApp.",
          )}
        </p>
        <ul aria-hidden className="mt-4 opacity-60">
          {[t("Produk A", "Product A"), t("Produk B", "Product B"), t("Produk C", "Product C")].map((n) => (
            <li key={n} className="flex min-h-20 items-center gap-4 border-b border-line py-3">
              <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-subtle text-faint">
                <ImagePlus className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="t-lb block truncate">{n}</span>
                <span className="t-in block text-muted">Rp…</span>
              </span>
            </li>
          ))}
        </ul>
        {produk.length > 0 && (
          <p className="t-ik mt-4 text-kunyit-tua">
            {t(
              `${produk.length} produk tersimpan. AI tidak memakai katalog sampai paket aktif lagi.`,
              `${produk.length} ${produk.length === 1 ? "product" : "products"} saved. AI won't use the catalog until a plan is active again.`,
            )}
          </p>
        )}
        <Link href="/langganan" className="btn btn-primary mt-5">
          {t("Lihat paket", "See plans")}
        </Link>
      </section>
    );

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="t-ik text-muted tabular-nums">
          {t(`${produk.length} dari ${BATAS_KATALOG.produk} produk`, `${produk.length} of ${BATAS_KATALOG.produk} products`)}
        </p>
        <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
          {nomorLain > 0 && produk.length > 0 && <SalinKatalog numberId={numberId} produk={produk} pintar={pintar} />}
          <button
            type="button"
            onClick={() => {
              setBukaMateri(null);
              setEdit("baru");
            }}
            disabled={penuh}
            className="btn btn-primary"
          >
            <Plus aria-hidden /> {t("Tambah produk", "Add product")}
          </button>
        </div>
      </div>

      {edit && (
        <FormProduk
          key={edit === "baru" ? "baru" : edit.id}
          numberId={numberId}
          produk={edit === "baru" ? null : edit}
          pintar={pintar}
          selesai={(idBaru) => {
            if (idBaru && pintar) setBukaMateri(idBaru);
            setEdit(null);
          }}
        />
      )}

      {produk.length > 6 && (
        <div className="relative mt-4 max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-faint" aria-hidden />
          <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder={t("Cari produk…", "Search products…")} aria-label={t("Cari produk", "Search products")} className="field !pl-11" />
        </div>
      )}

      {produk.length === 0 ? (
        <div className="mt-3 border-y border-line py-10 text-center">
          <p className="t-lb">{t("Belum ada produk", "No products yet")}</p>
          <p className="t-in mt-1 text-muted">
            {t(
              "Tambahkan foto, nama, dan harga. Lalu coba tanya AI: “kirim katalognya dong”.",
              "Add a photo, name, and price. Then try it in Test the bot: “can you send me the catalog?”",
            )}
          </p>
        </div>
      ) : (
        <ul data-analitik-privat className="mt-3 border-t border-line">
          {tampil.map((p) => (
            <BarisProduk key={p.id} numberId={numberId} p={p} semua={produk} salin={nomorLain > 0} pertama={p.id === produk[0]?.id} terakhir={p.id === produk[produk.length - 1]?.id} bisaGeser={!q} ubah={() => setEdit(p)} pintar={pintar} bukaMateri={bukaMateri === p.id} />
          ))}
          {!tampil.length && <li className="t-in border-b border-line py-8 text-center text-muted">{t("Tidak ada produk yang cocok.", "No matching products.")}</li>}
        </ul>
      )}

      <details className="mt-4">
        <summary className="t-lk cursor-pointer text-muted hover:text-fg">{t("Bagaimana AI memakai katalog ini?", "How does the AI use this catalog?")}</summary>
        <p className="t-ik mt-2 max-w-2xl text-muted">
          {pintar
            ? t(
                "AI mengirim daftar, foto, dan materi jawaban (brosur, video, PDF) sesuai pertanyaan pelanggan. Produk yang habis tidak ditawarkan.",
                "AI sends the list, photos, and answer materials (brochures, videos, PDFs) based on the customer's question. Sold-out products aren't offered.",
              )
            : t(
                "AI mengirim daftar & foto produk saat pelanggan minta katalog atau menanyakan produk. Produk yang habis tidak ditawarkan.",
                "AI sends the product list & photos when customers ask for the catalog or about a product. Sold-out products aren't offered.",
              )}
        </p>
      </details>
    </section>
  );
}

function BarisProduk({ numberId, p, semua, salin, pertama, terakhir, bisaGeser, ubah, pintar, bukaMateri }: { numberId: number; p: Produk; semua: Produk[]; salin: boolean; pertama: boolean; terakhir: boolean; bisaGeser: boolean; ubah: () => void; pintar: boolean; bukaMateri: boolean }) {
  const router = useRouter();
  const [sedang, mulai] = useTransition();
  const [tanyaHapus, setTanyaHapus] = useState(false);
  const { t } = useBahasa();
  const jalankan = (fn: () => Promise<unknown>) =>
    mulai(async () => {
      await fn();
      router.refresh();
    });
  const kelasIkon = "grid size-9 place-items-center rounded-xl text-faint hover:bg-subtle hover:text-fg disabled:opacity-30";
  return (
    <li className="border-b border-line py-3">
      <div className={`flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 ${sedang ? "opacity-60" : ""}`}>
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-subtle">
          {p.adaFoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto privat dari API sendiri (perlu sesi), bukan aset publik
            <img src={urlFoto(p)} alt={p.nama} className="size-full object-cover" loading="lazy" />
          ) : (
            <ImagePlus className="size-5 text-faint" aria-hidden />
          )}
        </span>
        <span className="min-w-[9rem] flex-1">
          <span className="flex items-center gap-2">
            <span className="t-lb truncate">{p.nama}</span>
            {!p.tersedia && <span className="t-lm inline-flex h-7 shrink-0 items-center rounded-lg bg-kunyit-soft px-2.5 text-kunyit-tua">{t("Habis", "Sold out")}</span>}
          </span>
          <span className="t-in block truncate text-muted">
            <span className="tabular-nums">{p.harga === null ? t("Harga tanya admin", "Price on request") : rp(p.harga)}</span>
            {p.deskripsi && ` · ${p.deskripsi}`}
          </span>
        </span>
        {tanyaHapus ? (
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <button type="button" data-analitik="Katalog: hapus produk (ya)" disabled={sedang} onClick={() => jalankan(() => hapusProdukAction(numberId, p.id))} className="btn btn-danger btn-kecil">
              {t("Hapus", "Delete")}
            </button>
            <button type="button" data-analitik="Katalog: hapus produk (batal)" onClick={() => setTanyaHapus(false)} className="btn btn-ghost btn-kecil">
              {t("Batal", "Cancel")}
            </button>
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:justify-between">
            <span className="flex items-center gap-3">
              <Saklar aktif={p.tersedia} onUbah={(v) => jalankan(() => tersediaProdukAction(numberId, p.id, v))} label={t(`${p.nama} tersedia`, `${p.nama} available`)} analitik="Katalog: saklar tersedia" disabled={sedang} />
              <button type="button" data-analitik="Katalog: ubah produk" aria-label={t(`Ubah ${p.nama}`, `Edit ${p.nama}`)} onClick={ubah} className="btn btn-ghost btn-kecil">
                {t("Ubah", "Edit")}
              </button>
            </span>
            <span className="flex items-center">
              {bisaGeser && (
                <>
                  <button type="button" data-analitik="Katalog: naikkan produk" aria-label={t(`Naikkan ${p.nama}`, `Move ${p.nama} up`)} title={t("Naikkan", "Move up")} disabled={pertama || sedang} onClick={() => jalankan(() => geserProdukAction(numberId, p.id, -1))} className={kelasIkon}>
                    <ArrowUp className="size-4" aria-hidden />
                  </button>
                  <button type="button" data-analitik="Katalog: turunkan produk" aria-label={t(`Turunkan ${p.nama}`, `Move ${p.nama} down`)} title={t("Turunkan", "Move down")} disabled={terakhir || sedang} onClick={() => jalankan(() => geserProdukAction(numberId, p.id, 1))} className={kelasIkon}>
                    <ArrowDown className="size-4" aria-hidden />
                  </button>
                </>
              )}
              {salin && <SalinKatalog numberId={numberId} produk={semua} pintar={pintar} satu={p} ikon />}
              <button type="button" data-analitik="Katalog: hapus produk" aria-label={t(`Hapus ${p.nama}`, `Delete ${p.nama}`)} title={t("Hapus", "Delete")} onClick={() => setTanyaHapus(true)} className={`${kelasIkon} hover:!bg-danger-soft hover:!text-danger`}>
                <Trash2 className="size-4" aria-hidden />
              </button>
            </span>
          </span>
        )}
      </div>
      {pintar && <MateriProduk numberId={numberId} produk={p} bukaAwal={bukaMateri} />}
    </li>
  );
}

function FormProduk({ numberId, produk, pintar, selesai }: { numberId: number; produk: Produk | null; pintar: boolean; selesai: (idBaru?: number) => void }) {
  const router = useRouter();
  const [nama, setNama] = useState(produk?.nama ?? "");
  const [harga, setHarga] = useState(produk?.harga === null || produk === null ? "" : String(produk.harga));
  const [deskripsi, setDeskripsi] = useState(produk?.deskripsi ?? "");
  const [tersedia, setTersedia] = useState(produk?.tersedia ?? true);
  const [foto, setFoto] = useState<Blob | null>(null);
  const [pratinjau, setPratinjau] = useState<string | null>(produk?.adaFoto ? urlFoto(produk) : null);
  const [hapusFoto, setHapusFoto] = useState(false);
  const [galat, setGalat] = useState("");
  const [sedang, mulai] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const { t } = useBahasa();

  const simpan = (e: React.FormEvent) => {
    e.preventDefault();
    setGalat("");
    mulai(async () => {
      const fd = new FormData();
      fd.set("number_id", String(numberId));
      if (produk) fd.set("id", String(produk.id));
      fd.set("nama", nama);
      fd.set("harga", harga);
      fd.set("deskripsi", deskripsi);
      fd.set("tersedia", tersedia ? "1" : "0");
      if (foto) fd.set("foto", foto, "foto.jpg");
      else if (hapusFoto) fd.set("hapus_foto", "1");
      try {
        const res = await fetch("/api/katalog", { method: "POST", body: fd });
        const d = (await res.json().catch(() => ({}))) as { error?: string; id?: number };
        if (!res.ok) return setGalat(d.error ?? t(`Gagal menyimpan (HTTP ${res.status}).`, `Couldn't save (HTTP ${res.status}).`));
        router.refresh();
        selesai(produk ? undefined : d.id);
      } catch {
        setGalat(t("Koneksi terputus. Coba lagi.", "Connection lost. Please try again."));
      }
    });
  };

  return (
    <DialogKatalog judul={produk ? t("Ubah produk", "Edit product") : t("Produk baru", "New product")} tutup={() => selesai()}>
    <form onSubmit={simpan}>
      <div className="grid gap-5 sm:grid-cols-[132px_minmax(0,1fr)]">
        <div>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="group relative grid aspect-square w-full max-w-[132px] place-items-center overflow-hidden rounded-[14px] bg-santan text-muted hover:text-accent"
          >
            {pratinjau ? (
              // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal / foto privat
              <img src={pratinjau} alt={t("Foto produk", "Product photo")} className="size-full object-cover" />
            ) : (
              <span className="t-lm flex flex-col items-center gap-1.5">
                <ImagePlus className="size-5" aria-hidden /> {t("Pilih foto", "Choose photo")}
              </span>
            )}
          </button>
          <p className="t-im mt-2 max-w-[132px] text-faint">{t("Foto utama · JPG, PNG, WebP", "Main photo · JPG, PNG, WebP")}</p>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label={t("Foto produk", "Product photo")}
            tabIndex={-1}
            className="sr-only"
            onChange={async (e) => {
              const berkas = e.target.files?.[0];
              e.target.value = "";
              if (!berkas) return;
              try {
                const b = await perkecil(berkas);
                setFoto(b);
                setHapusFoto(false);
                setPratinjau(URL.createObjectURL(b));
              } catch {
                setGalat(t("Foto tidak bisa dibaca. Pakai JPG, PNG, atau WebP.", "Couldn't read the photo. Use JPG, PNG, or WebP."));
              }
            }}
          />
          {pratinjau && (
            <button
              type="button"
              onClick={() => {
                setFoto(null);
                setPratinjau(null);
                setHapusFoto(true);
              }}
              className="t-lk mt-1.5 text-danger hover:underline"
            >
              {t("Hapus foto", "Remove photo")}
            </button>
          )}
        </div>
        <div className="space-y-5">
          <label className="block">
            <span className="label">{t("Nama produk", "Product name")}</span>
            <input
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              required
              minLength={2}
              maxLength={BATAS_KATALOG.nama}
              placeholder={t("Nama produk, mis. dengan ukuran atau varian", "Product name, e.g. with size or variant")}
              className="field"
            />
          </label>
          <label className="block">
            <span className="label">{t("Harga", "Price")}</span>
            <span className="relative block">
              <span className="t-ln pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted">Rp</span>
              <input
                value={harga ? Number(harga).toLocaleString("id-ID") : ""}
                onChange={(e) => setHarga(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 10))}
                inputMode="numeric"
                placeholder={t("Kosongkan bila harga ditanyakan ke admin", "Leave empty if the price is on request")}
                className="field !pl-11 tabular-nums"
              />
            </span>
            {harga && (
              <span className="t-ik mt-2 block text-muted tabular-nums">
                {t("Tampil ke pelanggan:", "Shown to customers:")} {rp(Number(harga))}
              </span>
            )}
          </label>
          <label className="block">
            <span className="label">{t("Keterangan (opsional)", "Description (optional)")}</span>
            <textarea
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              rows={2}
              maxLength={BATAS_KATALOG.deskripsi}
              placeholder={t("Ukuran, varian, bahan, isi paket…", "Size, variant, material, what's included…")}
              className="field"
            />
          </label>
          <div className="flex min-h-14 items-center justify-between gap-3 border-y border-line py-3">
            <span className="t-lk">{tersedia ? t("Tersedia", "Available") : t("Habis (tidak ditawarkan AI)", "Sold out (AI won't offer it)")}</span>
            <Saklar aktif={tersedia} onUbah={setTersedia} label={t("Produk tersedia", "Product available")} />
          </div>
          {pintar && (
            <p className="t-ik flex items-start gap-2 text-muted">
              <Film className="mt-0.5 size-4 shrink-0 text-nila" aria-hidden />
              <span>
                {produk
                  ? t(
                      "Video, brosur PDF, dan gambar lain diatur lewat tautan materi di bawah produk ini.",
                      "Videos, PDF brochures, and other images are managed with the materials link below this product.",
                    )
                  : t(
                      "Mau tambah video, brosur PDF, atau gambar lain? Simpan produk dulu, lalu form “Materi baru” langsung terbuka untuk mengunggahnya.",
                      "Want to add a video, PDF brochure, or other images? Save the product first, then the “New material” form opens right away to upload them.",
                    )}
              </span>
            </p>
          )}
        </div>
      </div>
      {galat && (
        <div className="mt-3">
          <Pesan ok={false}>{galat}</Pesan>
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
        <button type="button" onClick={() => selesai()} className="btn btn-ghost">
          {t("Batal", "Cancel")}
        </button>
        <button type="submit" disabled={sedang} className="btn btn-primary">
          {sedang && <Loader2 className="animate-spin" aria-hidden />}
          {produk ? t("Simpan perubahan", "Save changes") : t("Tambah ke katalog", "Add to catalog")}
        </button>
      </div>
    </form>
    </DialogKatalog>
  );
}
