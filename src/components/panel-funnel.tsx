"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bot, CircleHelp, FileSpreadsheet, FileText, Loader2, Pencil, X } from "@/components/ikon";
import type { KontakFunnel } from "@/lib/funnel";
import { KETERANGAN_TAHAP, MAKS_NAMA_TAHAP, PERIODE_FUNNEL, type PeriodeFunnel, type RekapFunnel, TAHAP_BAWAAN, persenDari, sampaiTahap } from "@/lib/funnel-def";
import { angka, formatNomor, tanggal } from "@/lib/format";
import { useBahasa } from "./bahasa";
import { LencanaMinat } from "./conversation-history";
import { TUR_FUNNEL } from "./isi-tur";
import { Avatar, JudulBagian, Pemberitahuan, kelasButir, kelasSegmen } from "./pola";
import { useTurOpsional } from "./tur";

/** Warna nomor & batang tiap tahap (urutan Inquiry -> Paid): makin dekat bayar makin hijau. */
const WARNA_TAHAP = ["bg-subtle text-muted", "bg-kunyit-soft text-kunyit-tua", "bg-accent-soft text-accent", "bg-accent-soft text-accent-hover"];
const BATANG_TAHAP = ["bg-batang", "bg-kunyit", "bg-accent", "bg-accent-hover"];

interface Data {
  rekap: RekapFunnel;
  daftar: KontakFunnel[];
  adaLagi: boolean;
}

/**
 * Funnel Lead satu nomor (src/lib/funnel.ts): rekap jumlah kontak per tahap untuk lead yang masuk dalam periode, daftar
 * kontak (bisa disaring per tahap, tahapnya bisa dikoreksi), nama tahap, dan ekspor Excel/PDF bermerek + CSV. Data awal dari server; ganti
 * periode/tahap = satu permintaan (yang basi diabaikan).
 */
export function PanelFunnel({ numberId, nama: namaAwal, aktif, awal }: { numberId: number; nama: string[]; aktif: boolean; awal: Data }) {
  const { b, t } = useBahasa();
  const [nama, setNama] = useState(namaAwal);
  const [periode, setPeriode] = useState<PeriodeFunnel>(30);
  const [tahap, setTahap] = useState(0);
  const [data, setData] = useState(awal);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [ubahNama, setUbahNama] = useState(false);
  const permintaan = useRef(0);
  const tur = useTurOpsional();

  // Datang dari pengumuman "Fitur baru" (?tur=funnel): buka tab Funnel, putar panduannya, buang parameternya.
  const turDiminta = useSearchParams().get("tur") === "funnel";
  useEffect(() => {
    if (!turDiminta) return;
    let lanjut: ReturnType<typeof setTimeout> | undefined;
    const id = setTimeout(() => {
      window.dispatchEvent(new CustomEvent("nomor:tab", { detail: "funnel" }));
      lanjut = setTimeout(() => {
        tur?.mulai("funnel", TUR_FUNNEL(t));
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

  const ambil = async (o: { hari: number; tahap: number; kursor?: { t: number; k: string } }) => {
    const q = new URLSearchParams({ nomor: String(numberId), hari: String(o.hari), tahap: String(o.tahap) });
    if (o.kursor) {
      q.set("t", String(o.kursor.t));
      q.set("k", o.kursor.k);
    }
    const r = await fetch(`/api/funnel?${q}`, { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as Partial<Data> & { error?: string };
    if (!r.ok) throw new Error(j.error ?? t("Gagal memuat data.", "Couldn't load data."));
    return j as Data & { rekap: RekapFunnel | null };
  };

  const muat = async (hari: PeriodeFunnel, th: number) => {
    const no = ++permintaan.current;
    setMemuat(true);
    setGalat(null);
    try {
      const j = await ambil({ hari, tahap: th });
      if (no !== permintaan.current) return;
      setData({ rekap: j.rekap ?? data.rekap, daftar: j.daftar, adaLagi: j.adaLagi });
    } catch (e) {
      if (no === permintaan.current) setGalat(e instanceof Error ? e.message : String(e));
    } finally {
      if (no === permintaan.current) setMemuat(false);
    }
  };

  const pilihPeriode = (p: PeriodeFunnel) => {
    setPeriode(p);
    void muat(p, tahap);
  };
  const pilihTahap = (n: number) => {
    const baru = tahap === n ? 0 : n;
    setTahap(baru);
    void muat(periode, baru);
  };

  const muatLagi = async () => {
    const akhir = data.daftar[data.daftar.length - 1];
    if (!akhir) return;
    const no = permintaan.current;
    setMemuat(true);
    try {
      const j = await ambil({ hari: periode, tahap, kursor: { t: akhir.pada[0]!, k: akhir.kunci } });
      if (no !== permintaan.current) return;
      setData((d) => ({ ...d, daftar: [...d.daftar, ...j.daftar.filter((x) => !d.daftar.some((y) => y.kunci === x.kunci))], adaLagi: j.adaLagi }));
    } catch (e) {
      setGalat(e instanceof Error ? e.message : String(e));
    } finally {
      setMemuat(false);
    }
  };

  const koreksi = async (k: KontakFunnel, baru: number) => {
    if (baru === k.tahap) return;
    setGalat(null);
    // Langsung terlihat; rekap & daftar disegarkan dari server sesudahnya (satu permintaan).
    setData((d) => ({ ...d, daftar: d.daftar.map((x) => (x.kunci === k.kunci ? { ...x, tahap: baru, otomatis: false } : x)) }));
    const r = await fetch("/api/funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ number_id: numberId, aksi: "tahap", kunci: k.kunci, tahap: baru }) });
    if (!r.ok) setGalat(((await r.json().catch(() => ({}))) as { error?: string }).error ?? t("Gagal menyimpan.", "Couldn't save."));
    void muat(periode, tahap);
  };

  const { per, total } = data.rekap;
  const sampai = sampaiTahap(per);
  const labelPeriode = (p: number) => (p === 0 ? t("Semua", "All") : t(`${p} hari`, `${p} days`));
  const ekspor = (jenis: "kontak" | "pesan" | "excel" | "pdf") =>
    `/api/funnel/ekspor?nomor=${numberId}&jenis=${jenis}${jenis === "pdf" ? `&hari=${periode}&tahap=${tahap}` : ""}`;

  return (
    <section data-tur="funnel">
      <JudulBagian
        judul="Funnel Lead"
        teks={t("Sampai di mana tiap calon pelanggan, dari bertanya sampai membayar.", "How far each lead has got, from asking to paying.")}
        aksi={
          <>
            {tur && (
              <button type="button" onClick={() => tur.mulai("funnel", TUR_FUNNEL(t))} className="btn btn-ghost btn-kecil" data-analitik="Panduan Funnel Lead">
                <CircleHelp aria-hidden />
                <span className="max-sm:sr-only">{t("Panduan", "Guide")}</span>
              </button>
            )}
            <div className="flex gap-2.5" data-tur="funnel-ekspor" role="group" aria-label={t("Ekspor laporan", "Export report")}>
              <a href={ekspor("excel")} download className="btn btn-primary btn-kecil" data-analitik="Ekspor Excel funnel">
                <FileSpreadsheet aria-hidden />
                Excel
              </a>
              <a href={ekspor("pdf")} download className="btn btn-ghost btn-kecil" data-analitik="Ekspor PDF funnel">
                <FileText aria-hidden />
                PDF
              </a>
            </div>
          </>
        }
      />

      <div className="space-y-5">
        {!aktif && (
          <Pemberitahuan
            ikon={<CircleHelp aria-hidden />}
            judul={t("Paket akun sedang tidak aktif", "The account's plan isn't active")}
            teks={t("Tahap kontak baru tidak diperbarui otomatis sampai paket aktif lagi.", "New stages won't update automatically until the plan is active again.")}
          />
        )}

        <div role="group" aria-label={t("Periode lead masuk", "Lead entry period")} className={kelasSegmen}>
          {PERIODE_FUNNEL.map((p) => (
            <button key={p} type="button" aria-pressed={periode === p} onClick={() => pilihPeriode(p)} className={kelasButir(periode === p)}>
              {labelPeriode(p)}
            </button>
          ))}
        </div>

        {/* Corong per tahap: batang = porsi lead yang sudah sampai tahap itu; angka kanan = yang SEKARANG di sana. */}
        <div data-tur="funnel-tahap">
          {nama.map((n, i) => {
            const pilih = tahap === i + 1;
            const pct = persenDari(sampai[i], total);
            const ket =
              i === 0
                ? t(`dari ${angka(total)} lead`, `of ${angka(total, b)} leads`)
                : pct === null
                  ? "–"
                  : t(`${angka(sampai[i])} sampai tahap ini (${pct.toLocaleString("id-ID")}%)`, `${angka(sampai[i], b)} reached (${pct}%)`);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={pilih}
                onClick={() => pilihTahap(i + 1)}
                title={KETERANGAN_TAHAP[i]}
                className={`flex min-h-[68px] w-full items-center gap-3 rounded-[14px] px-2 py-2.5 text-left transition-colors sm:gap-4 sm:px-3 ${pilih ? "bg-santan" : "hover:bg-santan"}`}
              >
                <span className={`t-lk grid size-9 shrink-0 place-items-center rounded-full ${WARNA_TAHAP[i]}`}>{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-6">
                  <span className="min-w-0 sm:w-64 sm:shrink-0">
                    <span className="t-lb block truncate">{n}</span>
                    <span className="t-ik block text-muted tabular-nums">{ket}</span>
                  </span>
                  <span className="block h-3 min-w-0 overflow-hidden rounded-md bg-subtle sm:flex-1" aria-hidden>
                    <span className={`block h-full rounded-md ${BATANG_TAHAP[i]}`} style={{ width: `${pct ?? 0}%` }} />
                  </span>
                </span>
                <span className="t-k w-12 shrink-0 text-right tabular-nums">{angka(per[i], b)}</span>
              </button>
            );
          })}
        </div>

        {galat && <p className="t-ik text-danger">{galat}</p>}

        {/* Daftar kontak */}
        <div data-tur="funnel-kontak" className="border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <p className="t-k">{tahap ? t(`Kontak di tahap ${nama[tahap - 1]}`, `Contacts at ${nama[tahap - 1]}`) : t("Semua kontak", "All contacts")}</p>
            <span className="flex items-center gap-3">
              {memuat && <Loader2 className="size-4 animate-spin text-faint" aria-label={t("Memuat", "Loading")} />}
              {tahap > 0 && (
                <button type="button" onClick={() => pilihTahap(tahap)} className="t-lk inline-flex items-center gap-1.5 text-accent hover:underline">
                  <X className="size-4" aria-hidden />
                  {t("Semua tahap", "All stages")}
                </button>
              )}
            </span>
          </div>
          {data.daftar.length === 0 ? (
            <p className="kosong t-in mt-3 text-muted">
              {total === 0
                ? t("Belum ada lead di periode ini. Kontak masuk ke sini begitu AI menilai chat-nya sebagai calon pelanggan.", "No leads in this period yet. Contacts appear here once the AI judges their chat as a potential customer.")
                : t("Tidak ada kontak di tahap ini.", "No contacts at this stage.")}
            </p>
          ) : (
            <ul data-analitik-privat>
              {data.daftar.map((k) => {
                const namaKontak = k.nama || (k.telepon ? formatNomor(k.telepon) : t("Tanpa nama", "No name"));
                return (
                  <li key={k.kunci} className="flex min-h-20 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3 sm:flex-nowrap">
                    <Avatar nama={namaKontak} />
                    <div className="min-w-0 flex-1">
                      <p className="t-lb flex flex-wrap items-center gap-x-2 gap-y-1 [overflow-wrap:anywhere]">
                        {namaKontak}
                        <LencanaMinat minat={k.minat as 0 | 1 | 2 | null} t={t} />
                      </p>
                      <p className="t-ik mt-0.5 text-muted tabular-nums">
                        {k.nama && k.telepon ? `${formatNomor(k.telepon)} · ` : ""}
                        {t(`Masuk ${tanggal(k.pada[0]!, "id")}`, `Joined ${tanggal(k.pada[0]!, b)}`)}
                      </p>
                    </div>
                    <label className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:pl-[60px]">
                      <span className="t-im inline-flex items-center gap-1.5 text-faint" title={k.otomatis ? t("Dinilai AI otomatis", "Set automatically by the AI") : t("Dikoreksi manual", "Corrected manually")}>
                        {k.otomatis ? <Bot className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
                        {k.otomatis ? t("otomatis", "auto") : t("manual", "manual")}
                      </span>
                      <span className="sr-only">{t(`Tahap ${k.nama ?? ""}`, `Stage of ${k.nama ?? ""}`)}</span>
                      <select value={k.tahap} onChange={(e) => void koreksi(k, Number(e.target.value))} className="field w-48 max-sm:min-w-0 max-sm:flex-1">
                        {nama.map((n, i) => (
                          <option key={i} value={i + 1}>
                            {i + 1}. {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {data.adaLagi && (
            <button type="button" onClick={() => void muatLagi()} disabled={memuat} className="btn btn-ghost btn-kecil mt-4">
              {t("Muat lagi", "Load more")}
            </button>
          )}
        </div>

        {/* Nama tahap & keterangan ekspor */}
        <div>
          <div className="rounded-[14px] bg-santan px-4 py-3.5">
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="t-ln">{t("Nama tahap", "Stage names")}</p>
                <p className="t-ik text-muted">{nama.join(" → ")}</p>
              </div>
              {!ubahNama && (
                <button type="button" onClick={() => setUbahNama(true)} className="btn btn-ghost btn-kecil shrink-0">
                  <Pencil aria-hidden />
                  {t("Ubah", "Edit")}
                </button>
              )}
            </div>
            {ubahNama && (
              <FormNama
                numberId={numberId}
                nama={nama}
                onSelesai={(n) => {
                  if (n) setNama(n);
                  setUbahNama(false);
                }}
              />
            )}
          </div>
          <details className="mt-2">
            <summary className="t-lk flex min-h-14 cursor-pointer items-center text-accent select-none">{t("Cara kerja funnel dan isi ekspor", "How the funnel works and what's exported")}</summary>
            <div className="t-ik max-w-2xl space-y-3 pb-4 text-muted">
              <p>
                {t(
                  "Tahap tiap calon pelanggan dinilai AI otomatis dari isi chat dan hanya naik. Label minat (panas/hangat/dingin) tetap terpisah.",
                  "Each lead's stage is judged automatically by the AI from the chat and only moves up. Interest labels (hot/warm/cold) stay separate.",
                )}
              </p>
              <p>
                {t(
                  "Excel: data lengkap & rapi berlogo ChatGercep (ringkasan, kontak + semua label, riwayat chat 30 hari). PDF: laporan siap dibagikan, mengikuti periode & tahap yang sedang dipilih.",
                  "Excel: complete, tidy data with the ChatGercep logo (summary, contacts + all labels, 30-day chat history). PDF: a shareable report that follows the period & stage selected above.",
                )}{" "}
                {t(`PDF sekarang: ${labelPeriode(periode)}${tahap ? `, ${nama[tahap - 1]}` : ""}.`, `PDF now: ${labelPeriode(periode)}${tahap ? `, ${nama[tahap - 1]}` : ""}.`)}
              </p>
              <p>{t("Sesuaikan nama tahap dengan usaha Anda, mis. “Trial” jadi “Survei lokasi”. Urutannya tetap.", "Match the stage names to your business, e.g. “Trial” to “Site visit”. The order stays.")}</p>
            </div>
          </details>
          <p className="t-ik pt-3 text-muted">
            {t("Untuk impor ke database: ", "For database import: ")}
            <a href={ekspor("kontak")} download className="t-lk text-accent hover:underline" data-analitik="Ekspor kontak funnel">
              {t("CSV kontak", "Contacts CSV")}
            </a>
            {" · "}
            <a href={ekspor("pesan")} download className="t-lk text-accent hover:underline" data-analitik="Ekspor riwayat chat funnel">
              {t("CSV riwayat chat", "Chat history CSV")}
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}

function FormNama({ numberId, nama, onSelesai }: { numberId: number; nama: string[]; onSelesai: (nama: string[] | null) => void }) {
  const { t } = useBahasa();
  const [isi, setIsi] = useState(nama);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const simpan = async (e: FormEvent) => {
    e.preventDefault();
    setSibuk(true);
    setGalat(null);
    const r = await fetch("/api/funnel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ number_id: numberId, aksi: "nama", nama: isi }) });
    const j = (await r.json().catch(() => ({}))) as { nama?: string[]; error?: string };
    setSibuk(false);
    if (!r.ok || !j.nama) return setGalat(j.error ?? t("Gagal menyimpan.", "Couldn't save."));
    onSelesai(j.nama);
  };
  return (
    <form onSubmit={simpan} className="space-y-4 pt-3 pb-1">
      <div className="grid grid-cols-2 gap-3">
        {isi.map((n, i) => (
          <label key={i} className="block">
            <span className="label block">{t(`Tahap ${i + 1}`, `Stage ${i + 1}`)}</span>
            <input value={n} maxLength={MAKS_NAMA_TAHAP} placeholder={TAHAP_BAWAAN[i]} onChange={(e) => setIsi((x) => x.map((y, j) => (j === i ? e.target.value : y)))} className="field" />
          </label>
        ))}
      </div>
      {galat && <p className="t-ik text-danger">{galat}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={sibuk} className="btn btn-primary btn-kecil">
          {sibuk && <Loader2 className="animate-spin" aria-hidden />}
          {t("Simpan", "Save")}
        </button>
        <button type="button" onClick={() => setIsi([...TAHAP_BAWAAN])} className="btn btn-ghost btn-kecil">
          {t("Kembalikan bawaan", "Reset to default")}
        </button>
        <button type="button" onClick={() => onSelesai(null)} className="btn btn-ghost btn-kecil">
          {t("Batal", "Cancel")}
        </button>
      </div>
    </form>
  );
}
