"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/pola";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CheckCheck, CircleAlert, Clock, FileText, Loader2, Send, UserRound } from "@/components/ikon";
import { crmWaBalasAction, crmWaDibacaAction } from "@/app/actions-crm-wa";
import { type ChatCrm, type DataInbox, type PesanCrm, JENDELA_DETIK, MAKS_BALASAN, jendelaBuka } from "@/lib/crm-wa-def";
import { formatNomor, jamWib, kunciHariWib, tanggal, waktuSingkatWib } from "@/lib/format";

/** Penyegaran saat tab terlihat. Server menjawab 204 tanpa query chat selama tidak ada yang berubah. */
const SEGARKAN_MS = 5_000;

export function Inbox({ awal, tersambung, pindah, cs, tab }: { awal: DataInbox; tersambung: boolean; pindah: boolean; cs: string | null; tab: ReactNode }) {
  const router = useRouter();
  const [data, setData] = useState(awal);
  const [pilih, setPilih] = useState<number | null>(awal.buka?.id ?? null);
  const [memuat, setMemuat] = useState(false);
  const versi = useRef(awal.versi);
  const aktif = useRef<number | null>(awal.buka?.id ?? null);

  const ambil = useCallback(async (paksa: boolean) => {
    const id = aktif.current;
    const r = await fetch(`/api/admin/crm-wa?v=${paksa ? "" : encodeURIComponent(versi.current)}${id ? `&chat=${id}` : ""}`).catch(() => null);
    if (!r || r.status !== 200 || aktif.current !== id) return;
    const d = (await r.json()) as DataInbox;
    if (aktif.current !== id) return;
    versi.current = d.versi;
    setData(d);
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void ambil(false);
    }, SEGARKAN_MS);
    return () => clearInterval(t);
  }, [ambil]);

  // Tombol kembali peramban / HP: kembali ke daftar chat.
  useEffect(() => {
    const f = () => {
      const n = Number(new URL(location.href).searchParams.get("chat")) || null;
      aktif.current = n;
      setPilih(n);
      void ambil(true);
    };
    window.addEventListener("popstate", f);
    return () => window.removeEventListener("popstate", f);
  }, [ambil]);

  const buka = data.buka && data.buka.id === pilih ? data.buka : null;
  const belumDibaca = buka?.belum ?? 0;
  useEffect(() => {
    if (pilih && belumDibaca > 0 && document.visibilityState === "visible") void crmWaDibacaAction(pilih).then(() => {
        void ambil(false);
        router.refresh(); // angka belum dibaca di tab Inbox dihitung server
      });
  }, [pilih, belumDibaca, ambil, router]);

  const bukaChat = async (id: number | null) => {
    aktif.current = id;
    setPilih(id);
    window.history.pushState(null, "", id ? `/admin/crm/inbox?chat=${id}` : "/admin/crm/inbox");
    setMemuat(true);
    await ambil(true);
    setMemuat(false);
  };

  return (
    // Susunan sama dengan halaman Chat: daftar 380px + percakapan. HP: chat yang dibuka memenuhi layar.
    <section
      data-penuh
      data-analitik-privat
      aria-label="Kotak masuk"
      className={`grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] bg-surface lg:grid-cols-[380px_minmax(0,1fr)] ${pilih ? "max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:h-dvh" : ""}`}
    >
      <div className={`min-h-0 flex-col gap-4 px-4 pt-5 lg:border-r lg:border-line lg:pt-7 ${pilih ? "hidden lg:flex" : "flex"}`}>
        <h1 className="t-h px-2 max-lg:text-[28px]">Kotak masuk</h1>
        <div className="flex">{tab}</div>
        <ul aria-label="Daftar chat" className="-mx-4 min-h-0 flex-1 space-y-0.5 overflow-y-auto px-4 pb-4">
          {data.chat.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => void bukaChat(c.id)}
                aria-current={pilih === c.id ? "true" : undefined}
                className={`flex h-[76px] w-full items-center gap-3.5 rounded-[14px] px-3 text-left transition-colors ${pilih === c.id ? "lg:bg-santan" : "hover:bg-santan/60"}`}
              >
                <Avatar nama={namaChat(c)} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="t-ln min-w-0 flex-1 truncate">{namaChat(c)}</span>
                    <span className={`shrink-0 tabular-nums ${c.belum ? "t-lm text-accent" : "t-im text-muted"}`}>{waktuSingkatWib(c.terakhirPada, data.kini)}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={`t-ik min-w-0 flex-1 truncate ${c.belum ? "text-fg" : "text-muted"}`}>
                      {c.terakhirMasuk ? "" : "Kita: "}
                      {c.terakhirTeks}
                    </span>
                    {c.belum > 0 && <span className="t-lm grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-sambal px-1.5 text-white tabular-nums">{c.belum}</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {!data.chat.length && (
            <li className="px-2 py-6">
              <p className="t-ln">{tersambung ? "Belum ada chat" : "Nomor WhatsApp resmi belum tersambung"}</p>
              <p className="t-ik mt-1 text-muted">
                {tersambung ? "Nyalakan sapaan otomatis di tab WhatsApp resmi. Chat pemilik akun akan muncul di sini." : "Balasan pemilik akun masuk ke sini setelah GercepBot tersambung ke WhatsApp resmi."}
              </p>
              <Link href="/admin/crm/resmi" prefetch={false} className="btn btn-primary mt-4">
                {tersambung ? "Atur sapaan otomatis" : "Lihat WhatsApp resmi"}
              </Link>
            </li>
          )}
        </ul>
      </div>

      <div className={`min-h-0 min-w-0 flex-col ${pilih ? "flex" : "hidden lg:flex"}`}>
        {buka && data.pesan ? (
          <Percakapan key={buka.id} c={buka} pesan={data.pesan} kini={data.kini} tersambung={tersambung} petunjuk={pindah ? `Pelanggan sudah diarahkan ke ${cs ?? "nomor CS"}. Anda tetap bisa membalas dari sini.` : "AI menjawab chat ini. Kalau Anda membalas, AI diam dulu 30 menit."} kembali={() => void bukaChat(null)} segarkan={() => ambil(true)} />
        ) : (
          <div className="t-in grid flex-1 place-items-center bg-santan px-6 text-center text-muted">
            {memuat ? (
              <Loader2 className="size-5 animate-spin" aria-label="Memuat" />
            ) : pilih ? (
              <span>
                Chat tidak ditemukan.{" "}
                <button type="button" onClick={() => void bukaChat(null)} className="t-lk text-accent hover:underline">
                  Kembali ke daftar
                </button>
              </span>
            ) : data.chat.length ? (
              "Pilih chat di sebelah kiri."
            ) : (
              "Belum ada percakapan."
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const namaChat = (c: ChatCrm) => c.nama || formatNomor(c.telepon);

function Percakapan({ c, pesan, kini, tersambung, petunjuk, kembali, segarkan }: { c: ChatCrm; pesan: PesanCrm[]; kini: number; tersambung: boolean; petunjuk: string; kembali: () => void; segarkan: () => Promise<void> }) {
  const [teks, setTeks] = useState("");
  const [galat, setGalat] = useState("");
  const [sedang, setSedang] = useState(false);
  const gulir = useRef<HTMLDivElement>(null);
  const kunci = useRef<string | null>(null);
  const akhir = pesan.at(-1)?.id;
  useEffect(() => {
    const el = gulir.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [akhir]);

  const buka = jendelaBuka(c.masukPada, kini);
  const sisaJam = c.masukPada ? Math.max(1, Math.ceil((c.masukPada + JENDELA_DETIK - kini) / 3600)) : 0;

  async function kirim() {
    if (!teks.trim() || sedang) return;
    setSedang(true);
    setGalat("");
    kunci.current ??= crypto.randomUUID();
    try {
      const r = await crmWaBalasAction(c.id, teks, kunci.current);
      kunci.current = null; // server sudah menjawab: kiriman berikutnya pesan baru
      if (r.ok) setTeks("");
      else setGalat(r.pesan ?? "Gagal dikirim.");
    } catch {
      setGalat("Koneksi terputus. Tekan kirim lagi, pesan tidak akan dobel.");
    }
    await segarkan();
    setSedang(false);
  }

  return (
    <>
      <header className="flex h-[72px] shrink-0 items-center gap-3 border-b border-line px-4 lg:h-[84px] lg:gap-3.5 lg:px-7">
        <button type="button" onClick={kembali} aria-label="Kembali ke daftar chat" className="-ml-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted lg:hidden">
          <ArrowLeft className="size-5" aria-hidden />
        </button>
        <Avatar nama={namaChat(c)} />
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <h2 className="t-k truncate">{namaChat(c)}</h2>
          <p className="t-ik truncate text-muted tabular-nums">{formatNomor(c.telepon)}</p>
        </div>
        {c.userId && (
          <Link href={`/admin/pengguna/${c.userId}`} prefetch={false} aria-label="Lihat akun" className="btn btn-ghost btn-kecil shrink-0">
            <UserRound aria-hidden /> <span className="max-sm:hidden">Lihat akun</span>
          </Link>
        )}
      </header>

      <div ref={gulir} className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto bg-santan p-4 lg:p-7">
        <div className="mt-auto" />
        {pesan.map((p, i) => {
          const hariBaru = i === 0 || kunciHariWib(pesan[i - 1].pada) !== kunciHariWib(p.pada);
          return (
            <div key={p.id} className="flex flex-col gap-3.5">
              {hariBaru && <p className="t-im self-center text-muted">{tanggal(p.pada)}</p>}
              <Gelembung p={p} />
            </div>
          );
        })}
      </div>

      <footer className="shrink-0 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:px-7 lg:py-4">
        {galat && (
          <p role="alert" className="mb-2 flex items-start gap-2 t-ik text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {galat}
          </p>
        )}
        {!tersambung || c.berhenti || !buka ? (
          <p className="flex items-start gap-2 t-ik rounded-[14px] bg-kunyit-soft px-4 py-3 text-kunyit-tua">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
            {!tersambung
              ? "WhatsApp resmi sedang tidak tersambung. Buka tab WhatsApp resmi."
              : c.berhenti
                ? "Pelanggan membalas STOP, jadi tidak bisa dikirimi pesan."
                : c.masukPada
                  ? "Sudah lewat 24 jam sejak pelanggan terakhir chat, jadi belum bisa dibalas sampai mereka chat lagi."
                  : "Menunggu balasan pelanggan. Begitu dibalas, ChatGerCep melanjutkan, dan Anda juga bisa ikut membalas."}
          </p>
        ) : (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void kirim();
              }}
              className="flex items-end gap-2"
            >
              <label htmlFor="balasan-crm" className="sr-only">
                Tulis balasan
              </label>
              <textarea
                id="balasan-crm"
                value={teks}
                onChange={(e) => setTeks(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(hover: hover)").matches) {
                    e.preventDefault();
                    void kirim();
                  }
                }}
                maxLength={MAKS_BALASAN}
                rows={Math.min(5, Math.max(1, teks.split("\n").length))}
                placeholder="Tulis balasan…"
                className="field flex-1 resize-none"
              />
              <button type="submit" disabled={!teks.trim() || sedang} data-analitik="CRM: balas Inbox" aria-label="Kirim balasan" className="btn btn-primary shrink-0">
                {sedang ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send aria-hidden />}
                <span className="max-sm:hidden">Kirim</span>
              </button>
            </form>
            <p className="mt-2 t-im text-muted">{petunjuk} Bisa dibalas sekitar {sisaJam} jam lagi.</p>
          </>
        )}
      </footer>
    </>
  );
}

function Gelembung({ p }: { p: PesanCrm }) {
  const gambar = p.mediaUrl && (p.jenis === "image" || p.jenis === "sticker");
  return (
    <div className={`flex max-w-[min(420px,88%)] flex-col${p.masuk ? " self-start" : " self-end"}`}>
      <div className={`t-in rounded-[18px] px-4 py-3 ${p.masuk ? "rounded-bl-[4px] border-[1.5px] border-line bg-surface" : p.status === "gagal" ? "rounded-br-[4px] bg-danger-soft" : "rounded-br-[4px] bg-accent-soft"}`}>
        {p.mediaUrl && (
          <a href={p.mediaUrl} target="_blank" rel="noopener noreferrer" className="mb-1.5 flex items-center gap-2 t-lk text-accent hover:underline">
            {gambar ? (
              // eslint-disable-next-line @next/next/no-img-element -- berkas sementara di penyimpanan SendWia, bukan aset kita
              <img src={p.mediaUrl} alt="Foto dari pelanggan" loading="lazy" referrerPolicy="no-referrer" className="max-h-60 rounded-xl" />
            ) : (
              <>
                <FileText className="size-4" aria-hidden /> Buka {p.jenis === "video" ? "video" : p.jenis === "audio" ? "pesan suara" : "dokumen"}
              </>
            )}
          </a>
        )}
        {(p.teks || !p.mediaUrl) && <p className="break-words whitespace-pre-wrap">{p.teks || `[${p.jenis}]`}</p>}
        <p className="mt-1 flex items-center justify-end gap-1.5 t-im text-muted tabular-nums">
          {!p.masuk && (p.oleh || p.otomatis) && <span className="truncate">{p.oleh ? p.oleh.split(/\s+/)[0] : p.jenis === "template" || /wa\.me\//.test(p.teks) ? "Otomatis" : "AI"}</span>}
          {!p.masuk && !!p.biaya && <span>Rp{p.biaya.toLocaleString("id-ID")}</span>}
          <span>{jamWib(p.pada)}</span>
          {!p.masuk && <Tanda status={p.status} />}
        </p>
        {p.status === "gagal" && p.galat && <p className="mt-1 t-im text-danger">{p.galat}</p>}
      </div>
    </div>
  );
}

function Tanda({ status }: { status: PesanCrm["status"] }) {
  if (status === "mengirim") return <Clock className="size-3.5" aria-label="Mengirim" />;
  if (status === "gagal") return <CircleAlert className="size-3.5 text-danger" aria-label="Gagal" />;
  if (status === "terkirim") return <Check className="size-3.5" aria-label="Terkirim" />;
  return <CheckCheck className={`size-3.5 ${status === "dibaca" ? "text-nila" : ""}`} aria-label={status === "dibaca" ? "Dibaca" : "Sampai"} />;
}
