"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, CircleAlert, CircleCheck, Copy, ImagePlus, Loader2, Smartphone, X } from "@/components/ikon";
import Link from "@/components/link";
import type { Produk } from "@/lib/katalog-def";
import type { HasilSalin, TujuanSalin } from "@/lib/katalog-salin";
import { useBahasa } from "./bahasa";
import { useTurOpsional } from "./tur";
import { TUR_SALIN_KATALOG } from "./isi-tur";

type Hasil = { id: number } & ({ ok: true; hasil: HasilSalin } | { ok: false; error: string });

const kunci = (s: string) => s.trim().toLowerCase();

/**
 * Tombol + dialog "Salin ke nomor lain": pilih nomor tujuan (bisa lebih dari satu) dan produk yang disalin. Daftar
 * nomor tujuan baru diambil saat dialog dibuka. Materi jawaban Katalog Pintar ikut bila nomor tujuan juga punya
 * Katalog Pintar aktif.
 */
export function SalinKatalog({ numberId, produk, pintar, satu, ikon = false }: { numberId: number; produk: Produk[]; pintar: boolean; satu?: Produk; ikon?: boolean }) {
  const [buka, setBuka] = useState(false);
  const { t } = useBahasa();
  const tur = useTurOpsional();
  // Datang dari pengumuman "Fitur baru" (?tur=salin-katalog): buka tab Katalog, putar sorotannya, buang parameternya.
  const turDiminta = useSearchParams().get("tur") === "salin-katalog" && !ikon;
  useEffect(() => {
    if (!turDiminta) return;
    let lanjut: ReturnType<typeof setTimeout> | undefined;
    const id = setTimeout(() => {
      window.dispatchEvent(new CustomEvent("nomor:tab", { detail: "katalog" }));
      lanjut = setTimeout(() => {
        tur?.mulai("salin-katalog", TUR_SALIN_KATALOG(t));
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
  return (
    <>
      {ikon ? (
        <button
          type="button"
          data-tur="salin-katalog-satu"
          data-analitik="Katalog: salin satu produk"
          aria-label={t(`Salin ${satu?.nama ?? ""} ke nomor lain`, `Copy ${satu?.nama ?? ""} to another number`)}
          title={t("Salin ke nomor lain", "Copy to another number")}
          onClick={() => setBuka(true)}
          className="grid size-9 place-items-center rounded-xl text-faint hover:bg-subtle hover:text-fg"
        >
          <Copy className="size-4" aria-hidden />
        </button>
      ) : (
        <button type="button" data-tur="salin-katalog" data-analitik="Katalog: buka salin ke nomor lain" onClick={() => setBuka(true)} disabled={!produk.length} className="btn btn-ghost">
          <Copy aria-hidden /> {t("Salin ke nomor lain", "Copy to another number")}
        </button>
      )}
      {buka && <DialogSalin numberId={numberId} produk={produk} pintar={pintar} awal={satu ? [satu.id] : produk.map((p) => p.id)} tutup={() => setBuka(false)} />}
    </>
  );
}

function DialogSalin({ numberId, produk, pintar, awal, tutup }: { numberId: number; produk: Produk[]; pintar: boolean; awal: number[]; tutup: () => void }) {
  const { t } = useBahasa();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const router = useRouter();
  const [tujuan, setTujuan] = useState<TujuanSalin[] | null>(null);
  const [galatMuat, setGalatMuat] = useState("");
  const [ke, setKe] = useState<number[]>([]);
  const [pilih, setPilih] = useState<number[]>(awal);
  const [timpa, setTimpa] = useState(false);
  const [galat, setGalat] = useState("");
  const [hasil, setHasil] = useState<Hasil[] | null>(null);
  const [sedang, mulai] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    const ctl = new AbortController();
    fetch(`/api/katalog/salin?number_id=${numberId}`, { signal: ctl.signal })
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as { tujuan?: TujuanSalin[]; error?: string };
        if (!r.ok || !d.tujuan) throw new Error(d.error ?? "");
        setTujuan(d.tujuan);
        if (d.tujuan.length === 1) setKe([d.tujuan[0].id]); // satu-satunya pilihan: langsung terpilih
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setGalatMuat(e.message || t("Daftar nomor gagal dimuat. Coba lagi.", "Couldn't load the numbers. Please try again."));
      });
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numberId]);

  const dipilih = produk.filter((p) => pilih.includes(p.id));
  const tujuanDipilih = (tujuan ?? []).filter((x) => ke.includes(x.id));
  // Produk yang namanya sudah ada di salah satu nomor tujuan yang dipilih.
  const namaAda = new Set(tujuanDipilih.flatMap((x) => x.nama));
  const bentrok = dipilih.filter((p) => namaAda.has(kunci(p.nama)));
  const jumlahMateri = dipilih.reduce((n, p) => n + (p.materi?.length ?? 0), 0);
  const tanpaMateri = pintar && jumlahMateri > 0 ? tujuanDipilih.filter((x) => !x.pintar) : [];
  const semua = pilih.length === produk.length;

  const ubahKe = (x: number) => setKe((k) => (k.includes(x) ? k.filter((y) => y !== x) : [...k, x]));
  const ubahPilih = (x: number) => setPilih((k) => (k.includes(x) ? k.filter((y) => y !== x) : [...k, x]));

  function salin() {
    setGalat("");
    mulai(async () => {
      try {
        const r = await fetch("/api/katalog/salin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ number_id: numberId, ke, produk: pilih, timpa }),
        });
        const d = (await r.json().catch(() => ({}))) as { hasil?: Hasil[]; error?: string };
        if (!r.ok || !d.hasil) return setGalat(d.error ?? t(`Gagal menyalin (HTTP ${r.status}).`, `Couldn't copy (HTTP ${r.status}).`));
        setHasil(d.hasil);
        router.refresh();
      } catch {
        setGalat(t("Koneksi terputus. Coba lagi.", "Connection lost. Please try again."));
      }
    });
  }

  const tutupDialog = () => {
    ref.current?.close();
    tutup();
  };

  const namaTujuan = (x: number) => tujuan?.find((y) => y.id === x)?.label ?? `#${x}`;

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-judul`}
      onCancel={(e) => {
        e.preventDefault();
        if (!sedang) tutupDialog();
      }}
      className="m-auto w-[min(560px,calc(100vw-2rem))] max-w-none rounded-3xl bg-surface p-0 text-fg shadow-pop backdrop:bg-fg/40 max-sm:mb-0 max-sm:w-full max-sm:rounded-b-none"
    >
      <div className="animate-masuk flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-2 sm:px-7 sm:pt-7">
          <div className="min-w-0">
            <h2 id={`${id}-judul`} className="t-g">
              {t("Salin katalog ke nomor lain", "Copy catalog to another number")}
            </h2>
            <p className="t-ik mt-1 text-muted">
              {pintar
                ? t("Produk, foto, dan materi jawaban (brosur, video, PDF) disalin apa adanya. Katalog nomor ini tidak berubah.", "Products, photos, and answer materials (brochures, videos, PDFs) are copied as is. This number's catalog stays the same.")
                : t("Produk dan fotonya disalin apa adanya. Katalog nomor ini tidak berubah.", "Products and their photos are copied as is. This number's catalog stays the same.")}
            </p>
          </div>
          <button type="button" onClick={tutupDialog} disabled={sedang} aria-label={t("Tutup", "Close")} className="-mt-2 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        {hasil ? (
          <div className="overflow-y-auto px-5 py-4 sm:px-7 sm:pb-7">
            <ul>
              {hasil.map((h) => (
                <li key={h.id} className="flex min-h-[76px] items-center gap-3 border-b border-line py-3">
                  {h.ok ? <CircleCheck className="size-6 shrink-0 text-accent" aria-hidden /> : <CircleAlert className="size-6 shrink-0 text-danger" aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <p className="t-lb truncate">{namaTujuan(h.id)}</p>
                    <p className={`t-ik ${h.ok ? "text-muted" : "text-danger"}`}>{h.ok ? ringkas(h.hasil, t) : h.error}</p>
                  </div>
                  {h.ok && (
                    <Link href={`/nomor/${h.id}#katalog`} onClick={tutupDialog} className="t-lk shrink-0 self-center text-accent hover:underline">
                      {t("Lihat", "View")} <ArrowRight className="inline size-3.5" aria-hidden />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex justify-end pb-[env(safe-area-inset-bottom)]">
              <button type="button" onClick={tutupDialog} className="btn btn-primary">
                {t("Selesai", "Done")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4 sm:px-7">
              <section>
                <p className="t-ln">{t("1. Salin ke nomor", "1. Copy to number")}</p>
                {galatMuat ? (
                  <p className="t-ik mt-2 text-danger">{galatMuat}</p>
                ) : !tujuan ? (
                  <div className="mt-2 space-y-2" aria-busy>
                    {[0, 1].map((i) => (
                      <div key={i} className="h-[58px] animate-denyut rounded-xl bg-subtle" />
                    ))}
                  </div>
                ) : !tujuan.length ? (
                  <div className="mt-2 rounded-[14px] bg-santan px-5 py-4">
                    <p className="t-ln">{t("Belum ada nomor lain di akun ini", "There's no other number in this account yet")}</p>
                    <p className="t-ik mt-0.5 text-muted">{t("Tambahkan nomor WhatsApp kedua dulu, lalu salin katalog ini ke sana.", "Add a second WhatsApp number first, then copy this catalog there.")}</p>
                  </div>
                ) : (
                  <ul className="mt-1">
                    {tujuan.map((x) => {
                      const on = ke.includes(x.id);
                      return (
                        <li key={x.id}>
                          <label className="flex min-h-[76px] cursor-pointer items-center gap-3 border-b border-line py-3">
                            <input type="checkbox" checked={on} onChange={() => ubahKe(x.id)} className="peer sr-only" />
                            <Kotak on={on} />
                            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-muted">
                              <Smartphone className="size-4" aria-hidden />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="t-lb block truncate">{x.label}</span>
                              <span className="t-ik block text-muted tabular-nums">
                                {x.wa && x.label !== `+${x.wa}` ? `+${x.wa} · ` : ""}
                                {x.jumlah ? t(`${x.jumlah} produk`, `${x.jumlah} ${x.jumlah === 1 ? "product" : "products"}`) : t("Katalog masih kosong", "Catalog is empty")}
                              </span>
                            </span>
                            {pintar && (
                              <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${x.pintar ? "bg-nila-soft text-nila" : "bg-subtle text-muted"}`}>
                                {x.pintar ? t("Katalog Pintar", "Smart Catalog") : t("Tanpa materi", "No materials")}
                              </span>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section>
                <div className="flex items-center justify-between gap-2">
                  <p className="t-ln">
                    {t("2. Produk yang disalin", "2. Products to copy")}{" "}
                    <span className="tabular-nums">
                      ({pilih.length}/{produk.length})
                    </span>
                  </p>
                  {produk.length > 1 && (
                    <button type="button" onClick={() => setPilih(semua ? [] : produk.map((p) => p.id))} className="t-lk text-accent hover:underline">
                      {semua ? t("Kosongkan", "Clear all") : t("Pilih semua", "Select all")}
                    </button>
                  )}
                </div>
                <ul data-analitik-privat className="mt-1 max-h-[300px] divide-y divide-line overflow-y-auto border-b border-line">
                  {produk.map((p) => {
                    const on = pilih.includes(p.id);
                    const n = p.materi?.length ?? 0;
                    return (
                      <li key={p.id}>
                        <label className="flex min-h-16 cursor-pointer items-center gap-3 py-2 hover:bg-santan">
                          <input type="checkbox" checked={on} onChange={() => ubahPilih(p.id)} className="peer sr-only" />
                          <Kotak on={on} />
                          <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-subtle">
                            {p.adaFoto ? (
                              // eslint-disable-next-line @next/next/no-img-element -- foto privat dari API sendiri (perlu sesi)
                              <img src={`/api/katalog/foto?id=${p.id}&v=${p.diubah}`} alt="" className="size-full object-cover" loading="lazy" />
                            ) : (
                              <ImagePlus className="size-4 text-faint" aria-hidden />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="t-ln block truncate">{p.nama}</span>
                            <span className="t-ik block truncate text-muted">
                              {pintar && n > 0 ? t(`${n} materi jawaban`, `${n} answer ${n === 1 ? "material" : "materials"}`) : p.harga === null ? t("Harga tanya admin", "Price on request") : `Rp${p.harga.toLocaleString("id-ID")}`}
                            </span>
                          </span>
                          {namaAda.has(kunci(p.nama)) && (
                            <span className="t-lm inline-flex h-7 shrink-0 items-center rounded-lg bg-kunyit-soft px-2.5 text-kunyit-tua">{t("Sudah ada", "Exists")}</span>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {bentrok.length > 0 && (
                <section className="rounded-[14px] bg-kunyit-soft px-5 py-4">
                  <p className="t-ln">
                    {t(`${bentrok.length} produk sudah ada di nomor tujuan (nama sama). Mau diapakan?`, `${bentrok.length} ${bentrok.length === 1 ? "product already exists" : "products already exist"} on the target (same name). What should happen?`)}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    <Pilihan on={!timpa} pilih={() => setTimpa(false)} judul={t("Lewati", "Skip")} ket={t("Produk di nomor tujuan dibiarkan apa adanya.", "Products on the target number stay as they are.")} />
                    <Pilihan
                      on={timpa}
                      pilih={() => setTimpa(true)}
                      judul={t("Perbarui", "Update")}
                      ket={pintar ? t("Diganti dengan versi nomor ini, termasuk foto & materi jawabannya.", "Replaced with this number's version, including photo & answer materials.") : t("Diganti dengan versi nomor ini, termasuk fotonya.", "Replaced with this number's version, including the photo.")}
                    />
                  </div>
                </section>
              )}

              {tanpaMateri.length > 0 && (
                <p className="t-ik flex items-start gap-2 text-muted">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden />
                  <span>
                    {t(
                      `Katalog Pintar belum aktif di ${tanpaMateri.map((x) => x.label).join(", ")}: hanya produk & foto yang disalin, materi jawaban tidak ikut.`,
                      `Smart Catalog isn't active on ${tanpaMateri.map((x) => x.label).join(", ")}: only products & photos are copied, answer materials are left out.`,
                    )}
                  </span>
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3 border-t border-line px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-7">
              <p className="t-ik text-muted">
                {galat ? (
                  <span role="alert" className="text-danger">
                    {galat}
                  </span>
                ) : ke.length && pilih.length ? (
                  t(
                    `${pilih.length} produk${pintar && jumlahMateri ? ` (${jumlahMateri} materi)` : ""} → ${ke.length} nomor`,
                    `${pilih.length} ${pilih.length === 1 ? "product" : "products"}${pintar && jumlahMateri ? ` (${jumlahMateri} materials)` : ""} → ${ke.length} ${ke.length === 1 ? "number" : "numbers"}`,
                  )
                ) : !ke.length ? (
                  t("Pilih nomor tujuan dulu.", "Choose a target number first.")
                ) : (
                  t("Pilih minimal satu produk.", "Choose at least one product.")
                )}
              </p>
              <div className="flex gap-2.5">
                <button type="button" onClick={tutupDialog} disabled={sedang} className="btn btn-ghost flex-1 sm:flex-none">
                  {t("Batal", "Cancel")}
                </button>
                <button type="button" data-analitik="Katalog: salin ke nomor lain" onClick={salin} disabled={sedang || !ke.length || !pilih.length} className="btn btn-primary flex-1 sm:flex-none">
                  {sedang ? <Loader2 className="animate-spin" aria-hidden /> : <Copy aria-hidden />}
                  {sedang ? t("Menyalin…", "Copying…") : t("Salin sekarang", "Copy now")}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

function ringkas(h: HasilSalin, t: (id: string, en: string) => string): string {
  const bagian: string[] = [];
  if (h.baru) bagian.push(t(`${h.baru} produk baru`, `${h.baru} new ${h.baru === 1 ? "product" : "products"}`));
  if (h.diperbarui) bagian.push(t(`${h.diperbarui} diperbarui`, `${h.diperbarui} updated`));
  if (h.materi) bagian.push(t(`${h.materi} materi`, `${h.materi} ${h.materi === 1 ? "material" : "materials"}`));
  if (h.dilewati) bagian.push(t(`${h.dilewati} dilewati (sudah ada)`, `${h.dilewati} skipped (already there)`));
  return bagian.length ? t(`Berhasil: ${bagian.join(", ")}.`, `Done: ${bagian.join(", ")}.`) : t("Tidak ada yang berubah.", "Nothing changed.");
}

function Kotak({ on }: { on: boolean }) {
  return (
    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-md border-2 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50 ${on ? "border-accent bg-accent text-white" : "border-line-strong bg-surface"}`}>
      {on && <Check className="size-3.5" />}
    </span>
  );
}

function Pilihan({ on, pilih, judul, ket }: { on: boolean; pilih: () => void; judul: string; ket: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1">
      <input type="radio" checked={on} onChange={pilih} className="peer sr-only" />
      <span aria-hidden className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50 ${on ? "border-accent" : "border-line-strong"}`}>
        {on && <span className="size-2 rounded-full bg-accent" />}
      </span>
      <span className="t-ik">
        <span className="t-lk">{judul}</span> <span className="text-muted">· {ket}</span>
      </span>
    </label>
  );
}
