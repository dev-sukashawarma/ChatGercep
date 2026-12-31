"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, Loader2, Search, WhatsAppIsi, X } from "@/components/ikon";
import { ApiIsi, MatahariIsi, RobotIsi, Snowflake, UserIsi } from "@/components/ikon";
import { bangunkanChatAction, bukanSpamAction, hapusPercakapanAction } from "@/app/actions";
import type { T } from "@/lib/bahasa";
import { angka, formatNomor, jamWib, kunciHariWib, tanggal, UMUR_HISTORI_HARI, waktuSingkatWib } from "@/lib/format";
import { tanpaLabelMedia } from "@/lib/media-chat-def";
import { tidakPerluJawab } from "@/lib/prospek-def";
import type { ItemPercakapan, ItemPesan } from "@/lib/percakapan";
import { useSearchParams } from "next/navigation";
import { useBahasa } from "./bahasa";
import { TUR_MEDIA_CHAT } from "./isi-tur";
import { MediaPesan } from "./media-chat";
import { Avatar, type NadaAvatar, kelasButir, kelasSegmen } from "./pola";
import { useTurOpsional } from "./tur";
import { TombolKonfirmasi } from "./ui";
import { useWaStatus } from "./wa-status";

/** Render cetak tebal WhatsApp (*teks*) menjadi elemen <b>. */
function TeksWa({ teks }: { teks: string }) {
  return (
    <>
      {teks.split(/(\*[^*\n]+\*)/g).map((bagian, i) =>
        bagian.length > 2 && bagian.startsWith("*") && bagian.endsWith("*") ? <b key={i}>{bagian.slice(1, -1)}</b> : <span key={i}>{bagian}</span>
      )}
    </>
  );
}

function namaTampil(p: ItemPercakapan, t: T): string {
  if (p.nama) return p.nama;
  if (p.telepon) return formatNomor(p.telepon);
  return t(`Pelanggan #${p.id}`, `Customer #${p.id}`);
}

/** Siapa yang memegang chat ini: hijau = AI, kuning = Anda, merah = masih menunggu jawaban. */
function pemegang(p: ItemPercakapan): NadaAvatar {
  if (p.pengirim_akhir === 1) return "ai";
  if (p.pengirim_akhir === 2) return "anda";
  if (p.spam === 1 || p.prospek >= 2) return "netral";
  if (tidakPerluJawab(p.cuplikan)) return p.manusia_n > 0 && p.bot_n === 0 ? "anda" : p.bot_n > 0 ? "ai" : "netral";
  return "tunggu";
}

function teksPemegang(p: ItemPercakapan, dijeda: boolean, t: T): [string, string] {
  if (p.spam === 1) return [t("Spam, tidak dibalas AI", "Spam, not answered by the AI"), "text-danger"];
  if (p.prospek === 3) return [t("Terdeteksi bot, AI berhenti membalas", "Looks like a bot, the AI stopped replying"), "text-muted"];
  if (p.prospek === 2) return [t("Dibisukan, bukan calon pembeli", "Muted, not a buyer"), "text-muted"];
  switch (pemegang(p)) {
    case "ai":
      return dijeda ? [t("Anda yang pegang, AI diam", "You're handling this, AI is quiet"), "text-kunyit-tua"] : [t("Dijawab AI", "Answered by the AI"), "text-accent-hover"];
    case "anda":
      return [t("Dijawab Anda", "Answered by you"), "text-kunyit-tua"];
    case "tunggu":
      return [t("Menunggu jawaban", "Waiting for a reply"), "text-danger"];
    default:
      return [t("Pesan baru", "New message"), "text-muted"];
  }
}

export function HistoriPercakapan({
  numberId,
  daftarAwal,
  adaLagiAwal,
  pesanAwal,
  adaSebelumnyaAwal,
  kiniAwal,
}: {
  numberId: number;
  daftarAwal: ItemPercakapan[];
  adaLagiAwal: boolean;
  pesanAwal: ItemPesan[];
  adaSebelumnyaAwal: boolean;
  kiniAwal: number;
}) {
  const [daftar, setDaftar] = useState<ItemPercakapan[]>(daftarAwal);
  const [adaLagi, setAdaLagi] = useState<boolean>(adaLagiAwal);
  const [inputCari, setInputCari] = useState("");
  const [cariAktif, setCariAktif] = useState("");
  /** Hanya yang belum dijawab siapa pun (filter=menunggu). */
  const [hanyaMenunggu, setHanyaMenunggu] = useState(false);
  const [info, setInfo] = useState(false);
  const [memuatDaftar, setMemuatDaftar] = useState(false);
  const [memuatLagi, setMemuatLagi] = useState(false);

  const [aktifId, setAktifId] = useState<number | null>(daftarAwal[0]?.id ?? null);
  const [detailMobile, setDetailMobile] = useState(false);
  const [pesan, setPesan] = useState<ItemPesan[]>(pesanAwal);
  const [adaSebelumnya, setAdaSebelumnya] = useState<boolean>(adaSebelumnyaAwal);
  const [memuatPesan, setMemuatPesan] = useState(false);
  const [memuatSebelumnya, setMemuatSebelumnya] = useState(false);
  const [menyegarkan, setMenyegarkan] = useState(false);
  const [tersalin, setTersalin] = useState(false);
  const [kini, setKini] = useState(kiniAwal);
  const { b, t } = useBahasa();

  const wadahPesanRef = useRef<HTMLDivElement>(null);
  const gulirKeBawahRef = useRef(true);

  const percakapanAktif = daftar.find((p) => p.id === aktifId) ?? null;

  const gulirBawah = useCallback(() => {
    const el = wadahPesanRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    if (gulirKeBawahRef.current) {
      gulirBawah();
      gulirKeBawahRef.current = false;
    }
  }, [pesan, gulirBawah]);

  const muatPesan = useCallback(
    async (id: number) => {
      setMemuatPesan(true);
      try {
        const res = await fetch(`/api/percakapan?number_id=${numberId}&percakapan_id=${id}`, { cache: "no-store" });
        if (!res.ok) return;
        const d = (await res.json()) as { percakapan: ItemPercakapan; pesan: ItemPesan[]; adaSebelumnya: boolean };
        gulirKeBawahRef.current = true;
        setPesan(d.pesan);
        setAdaSebelumnya(d.adaSebelumnya);
        setDaftar((lama) => lama.map((item) => (item.id === d.percakapan.id ? d.percakapan : item)));
      } finally {
        setMemuatPesan(false);
      }
    },
    [numberId]
  );

  const pilihPercakapan = useCallback(
    (id: number) => {
      setAktifId(id);
      setDetailMobile(true);
      void muatPesan(id);
      setInfo(false);
    },
    [muatPesan]
  );

  // Debounce pencarian custom (250 ms) supaya tidak memicu query di tiap ketikan huruf.
  useEffect(() => {
    const t = setTimeout(() => {
      setCariAktif(inputCari.trim());
    }, 250);
    return () => clearTimeout(t);
  }, [inputCari]);

  const muatUlangDaftar = useCallback(
    async (q: string, pilihPertama = false) => {
      setMemuatDaftar(true);
      try {
        const params = new URLSearchParams({ number_id: String(numberId) });
        if (q) params.set("cari", q);
        if (hanyaMenunggu) params.set("filter", "menunggu");
        const res = await fetch(`/api/percakapan?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) return;
        const d = (await res.json()) as { daftar: ItemPercakapan[]; adaLagi: boolean };
        setDaftar(d.daftar);
        setAdaLagi(d.adaLagi);
        setKini(Math.floor(Date.now() / 1000));
        if (pilihPertama) {
          const idBaru = d.daftar[0]?.id ?? null;
          setAktifId(idBaru);
          if (idBaru !== null) void muatPesan(idBaru);
          else {
            setPesan([]);
            setAdaSebelumnya(false);
          }
        }
      } finally {
        setMemuatDaftar(false);
      }
    },
    [numberId, muatPesan, hanyaMenunggu]
  );

  // Muat ulang hanya bila kata kunci / saringannya benar-benar berubah; daftar pertama sudah dikirim server.
  const saringanRef = useRef("|false");
  useEffect(() => {
    const kunci = `${cariAktif}|${hanyaMenunggu}`;
    if (saringanRef.current === kunci) return;
    saringanRef.current = kunci;
    void muatUlangDaftar(cariAktif, true);
  }, [cariAktif, hanyaMenunggu, muatUlangDaftar]);

  async function muatLebihBanyakPercakapan() {
    if (!adaLagi || memuatLagi || daftar.length === 0) return;
    const terakhir = daftar[daftar.length - 1];
    setMemuatLagi(true);
    try {
      const params = new URLSearchParams({
        number_id: String(numberId),
        sebelum_waktu: String(terakhir.terakhir_pada),
        sebelum_id: String(terakhir.id),
      });
      if (cariAktif) params.set("cari", cariAktif);
      if (hanyaMenunggu) params.set("filter", "menunggu");
      const res = await fetch(`/api/percakapan?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as { daftar: ItemPercakapan[]; adaLagi: boolean };
      setDaftar((lama) => {
        const ada = new Set(lama.map((x) => x.id));
        return [...lama, ...d.daftar.filter((x) => !ada.has(x.id))];
      });
      setAdaLagi(d.adaLagi);
    } finally {
      setMemuatLagi(false);
    }
  }

  async function muatPesanSebelumnya() {
    if (!aktifId || !adaSebelumnya || memuatSebelumnya || pesan.length === 0) return;
    const tertua = pesan[0];
    const el = wadahPesanRef.current;
    const tinggiSebelum = el?.scrollHeight ?? 0;
    setMemuatSebelumnya(true);
    try {
      const res = await fetch(`/api/percakapan?number_id=${numberId}&percakapan_id=${aktifId}&sebelum_id=${tertua.id}`, { cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as { pesan: ItemPesan[]; adaSebelumnya: boolean };
      gulirKeBawahRef.current = false;
      setPesan((lama) => {
        const ada = new Set(lama.map((x) => x.id));
        return [...d.pesan.filter((x) => !ada.has(x.id)), ...lama];
      });
      setAdaSebelumnya(d.adaSebelumnya);
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - tinggiSebelum;
      });
    } finally {
      setMemuatSebelumnya(false);
    }
  }

  const segarkan = useCallback(async () => {
    if (menyegarkan) return;
    setMenyegarkan(true);
    try {
      const params = new URLSearchParams({ number_id: String(numberId) });
      if (cariAktif) params.set("cari", cariAktif);
      if (hanyaMenunggu) params.set("filter", "menunggu");
      const janjiDaftar = fetch(`/api/percakapan?${params.toString()}`, { cache: "no-store" });
      const idTerakhir = pesan.length > 0 ? pesan[pesan.length - 1].id : 0;
      const janjiPesan =
        aktifId !== null
          ? fetch(
              `/api/percakapan?number_id=${numberId}&percakapan_id=${aktifId}${idTerakhir > 0 ? `&setelah_id=${idTerakhir}` : ""}`,
              { cache: "no-store" }
            )
          : null;

      const [resDaftar, resPesan] = await Promise.all([janjiDaftar, janjiPesan]);
      if (resDaftar.ok) {
        const d = (await resDaftar.json()) as { daftar: ItemPercakapan[]; adaLagi: boolean };
        setDaftar(d.daftar);
        setAdaLagi(d.adaLagi);
        setKini(Math.floor(Date.now() / 1000));
        if (aktifId === null && d.daftar[0]) {
          setAktifId(d.daftar[0].id);
          void muatPesan(d.daftar[0].id);
        }
      }
      if (resPesan && resPesan.ok) {
        const dp = (await resPesan.json()) as { percakapan: ItemPercakapan; pesan: ItemPesan[]; adaSebelumnya: boolean };
        if (dp.pesan.length > 0) {
          gulirKeBawahRef.current = true;
          setPesan((lama) => {
            if (idTerakhir === 0) return dp.pesan;
            const ada = new Set(lama.map((x) => x.id));
            return [...lama, ...dp.pesan.filter((x) => !ada.has(x.id))];
          });
        }
      }
    } finally {
      setMenyegarkan(false);
    }
  }, [menyegarkan, numberId, cariAktif, hanyaMenunggu, pesan, aktifId, muatPesan]);

  // Penyegaran ringan otomatis tiap 15 detik HANYA bila tab browser sedang terbuka/terlihat.
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void segarkan();
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [segarkan]);

  async function salinNomor(telepon: string) {
    try {
      await navigator.clipboard.writeText(telepon);
      setTersalin(true);
      setTimeout(() => setTersalin(false), 1800);
    } catch {
      // Clipboard tidak diizinkan pada konteks ini.
    }
  }

  async function hapusSatu() {
    if (aktifId === null) return { ok: false, pesan: t("Pilih percakapan dulu.", "Select a conversation first.") };
    const h = await hapusPercakapanAction(numberId, aktifId);
    if (h.ok) {
      setInfo(false); // jangan biarkan dialognya berganti isi ke pelanggan berikutnya
      setDetailMobile(false);
      await muatUlangDaftar(cariAktif, true); // daftar + ringkasan terbaru, pilih yang teratas
    }
    return h;
  }

  const [menandai, setMenandai] = useState(false);
  async function bukanSpam(id: number) {
    setMenandai(true);
    try {
      const h = await bukanSpamAction(numberId, id);
      if (h.ok) setDaftar((d) => d.map((p) => (p.id === id ? { ...p, spam: 2 } : p)));
    } finally {
      setMenandai(false);
    }
  }

  async function bangunkan(id: number) {
    setMenandai(true);
    try {
      const h = await bangunkanChatAction(numberId, id);
      if (h.ok) setDaftar((d) => d.map((p) => (p.id === id ? { ...p, prospek: 0, prospek_alasan: null } : p)));
    } finally {
      setMenandai(false);
    }
  }

  // Dibuka dari Beranda / Pelanggan (?chat=ID): pilih chat itu, lalu bersihkan alamatnya.
  const dibukaRef = useRef(false);
  useEffect(() => {
    const buka = (id: number) => {
      setHanyaMenunggu(false);
      setAktifId(id);
      setDetailMobile(true);
      void (async () => {
        const res = await fetch(`/api/percakapan?number_id=${numberId}&percakapan_id=${id}`, { cache: "no-store" });
        if (!res.ok) return;
        const d = (await res.json()) as { percakapan: ItemPercakapan; pesan: ItemPesan[]; adaSebelumnya: boolean };
        gulirKeBawahRef.current = true;
        setPesan(d.pesan);
        setAdaSebelumnya(d.adaSebelumnya);
        setDaftar((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? d.percakapan : x)) : [d.percakapan, ...l]));
      })();
    };
    const dariLuar = (e: Event) => buka((e as CustomEvent<number>).detail);
    window.addEventListener("chat:buka", dariLuar);
    if (!dibukaRef.current) {
      dibukaRef.current = true;
      const u = new URL(location.href);
      const id = Number(u.searchParams.get("chat"));
      if (id) {
        u.searchParams.delete("chat");
        history.replaceState(history.state, "", u);
        buka(id);
      }
    }
    return () => window.removeEventListener("chat:buka", dariLuar);
  }, [numberId]);

  // Datang dari pengumuman "Fitur baru" (?tur=media-chat): putar panduannya, lalu buang parameternya.
  const tur = useTurOpsional();
  const turDiminta = useSearchParams().get("tur") === "media-chat";
  useEffect(() => {
    if (!turDiminta || !tur) return;
    const id = setTimeout(() => {
      tur.mulai("media-chat", TUR_MEDIA_CHAT(t));
      const u = new URL(location.href);
      u.searchParams.delete("tur");
      history.replaceState(history.state, "", u);
    }, 900);
    return () => clearTimeout(id);
  }, [turDiminta, tur, t]);

  const menunggu = useWaStatus().data?.menunggu?.[numberId] ?? 0;
  const p = percakapanAktif;
  const dijeda = !!p && p.jeda_sampai > kini;
  const satuHari = pesan.length > 0 && kunciHariWib(pesan[0].waktu) === kunciHariWib(kini);

  return (
    <section id="histori" aria-label={t("Chat pelanggan", "Customer chats")} data-tur="histori" className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] lg:grid-cols-[380px_minmax(0,1fr)]">
      {/* ---------- Daftar chat ---------- */}
      <div className={`min-h-0 flex-col gap-4 px-4 pt-5 lg:border-r lg:border-line lg:pt-7 ${detailMobile ? "hidden lg:flex" : "flex"}`}>
        <h1 className="t-h px-2 max-lg:text-[28px]">{t("Chat", "Chats")}</h1>
        <div>
          <div role="group" aria-label={t("Saring chat", "Filter chats")} className={kelasSegmen}>
            {[
              { m: true, label: menunggu > 0 ? t(`Menunggu ${menunggu > 50 ? "50+" : menunggu}`, `Waiting ${menunggu > 50 ? "50+" : menunggu}`) : t("Menunggu", "Waiting") },
              { m: false, label: t("Semua", "All") },
            ].map((o) => (
              <button key={String(o.m)} type="button" aria-pressed={hanyaMenunggu === o.m} data-analitik={o.m ? "Chat: menunggu" : "Chat: semua"} onClick={() => setHanyaMenunggu(o.m)} className={kelasButir(hanyaMenunggu === o.m)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div role="search" className="relative">
          <Search className="pointer-events-none absolute top-[15px] left-[15.5px] size-5 text-faint" aria-hidden />
          <input
            type="text"
            value={inputCari}
            onChange={(e) => setInputCari(e.target.value)}
            maxLength={80}
            placeholder={t("Cari nama atau isi chat", "Search name or message")}
            aria-label={t("Cari chat", "Search chats")}
            className="field pr-11 pl-[45px]"
          />
          {inputCari && (
            <button type="button" onClick={() => setInputCari("")} aria-label={t("Hapus pencarian", "Clear search")} className="absolute top-[5px] right-1.5 grid size-10 place-items-center rounded-lg text-faint hover:text-fg">
              <X className="size-4" aria-hidden />
            </button>
          )}
        </div>

        <div className="relative -mx-4 min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {memuatDaftar ? (
            <p className="t-ik flex items-center justify-center gap-2 py-16 text-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden /> {t("Memuat chat…", "Loading chats…")}
            </p>
          ) : daftar.length === 0 ? (
            <div className="px-3 py-10">
              <p className="t-ln">
                {cariAktif ? t("Tidak ada chat yang cocok", "No matching chats") : hanyaMenunggu ? t("Tidak ada yang menunggu", "Nobody is waiting") : t("Belum ada chat", "No chats yet")}
              </p>
              <p className="t-ik mt-1 text-muted">
                {cariAktif
                  ? t("Coba kata kunci lain.", "Try a different search term.")
                  : hanyaMenunggu
                    ? t("Semua chat sudah dijawab AI atau Anda.", "Every chat has been answered by the AI or by you.")
                    : t("Saat pelanggan mengirim pesan ke nomor ini, chatnya langsung tampil di sini.", "When customers message this number, their chats show up here right away.")}
              </p>
            </div>
          ) : (
            <ul data-analitik-privat className="space-y-0.5">
              {daftar.map((item) => {
                const nama = namaTampil(item, t);
                const [ket] = teksPemegang(item, item.jeda_sampai > kini, t);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-analitik="Buka percakapan"
                      aria-current={item.id === aktifId ? "true" : undefined}
                      onClick={() => pilihPercakapan(item.id)}
                      className={`flex h-[76px] w-full items-center gap-3.5 rounded-[14px] px-3 text-left transition-colors ${item.id === aktifId ? "lg:bg-santan" : "hover:bg-santan/60"}`}
                    >
                      <Avatar nama={nama} nada={pemegang(item)} />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-center gap-2">
                          <span className="t-ln min-w-0 flex-1 truncate">{nama}</span>
                          <span className="t-im shrink-0 text-muted">{waktuSingkatWib(item.terakhir_pada, kini, b)}</span>
                        </span>
                        <span className="t-ik truncate text-muted">{item.cuplikan || "…"}</span>
                      </span>
                      <span className="sr-only">({ket})</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {adaLagi && !memuatDaftar && (
            <button type="button" onClick={() => void muatLebihBanyakPercakapan()} disabled={memuatLagi} className="btn btn-ghost btn-kecil mt-3 w-full">
              {memuatLagi && <Loader2 className="animate-spin" aria-hidden />}
              {t("Muat chat lainnya", "Load more chats")}
            </button>
          )}
        </div>
      </div>

      {/* ---------- Percakapan ---------- */}
      <div className={`min-h-0 min-w-0 flex-col ${detailMobile ? "flex" : "hidden lg:flex"}`}>
        {!p ? (
          <div className="grid flex-1 place-items-center bg-santan px-6 text-center">
            <p className="t-in text-muted">{t("Pilih chat di sebelah kiri untuk membaca isinya.", "Pick a chat on the left to read it.")}</p>
          </div>
        ) : (
          <>
            <header data-tur="chat-media" className="flex h-[72px] shrink-0 items-center gap-3 border-b border-line px-4 lg:h-[84px] lg:gap-3.5 lg:px-7">
              <button type="button" onClick={() => setDetailMobile(false)} aria-label={t("Kembali ke daftar chat", "Back to chat list")} className="-ml-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted lg:hidden">
                <ArrowLeft className="size-5" aria-hidden />
              </button>
              <Avatar nama={namaTampil(p, t)} nada={pemegang(p)} />
              <div data-analitik-privat className="flex min-w-0 flex-1 flex-col gap-px">
                <h2 className="t-k truncate">{namaTampil(p, t)}</h2>
                <p className={`t-ik truncate ${teksPemegang(p, dijeda, t)[1]}`}>{teksPemegang(p, dijeda, t)[0]}</p>
              </div>
              <button type="button" onClick={() => setInfo(true)} aria-haspopup="dialog" className="btn btn-ghost btn-kecil shrink-0">
                <span className="sm:hidden">{t("Info", "Info")}</span>
                <span className="max-sm:hidden">{t("Info pelanggan", "Customer info")}</span>
              </button>
            </header>

            <div ref={wadahPesanRef} data-isi-chat data-analitik-privat className="relative flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto bg-santan p-4 lg:p-7">
              <div className="mt-auto" />
              {adaSebelumnya && !memuatPesan && (
                <button type="button" data-analitik="Muat pesan sebelumnya" onClick={() => void muatPesanSebelumnya()} disabled={memuatSebelumnya} className="btn btn-ghost btn-kecil self-center">
                  {memuatSebelumnya && <Loader2 className="animate-spin" aria-hidden />}
                  {t("Muat pesan sebelumnya", "Load earlier messages")}
                </button>
              )}
              {memuatPesan ? (
                <p className="t-ik m-auto flex items-center gap-2 text-muted">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> {t("Memuat isi chat…", "Loading messages…")}
                </p>
              ) : pesan.length === 0 ? (
                <p className="t-ik m-auto text-muted">{t("Belum ada pesan di chat ini.", "No messages in this chat yet.")}</p>
              ) : (
                pesan.map((m, i) => (
                  <Pesan key={m.id} m={m} hari={!satuHari && (i === 0 || kunciHariWib(m.waktu) !== kunciHariWib(pesan[i - 1].waktu)) ? tanggal(m.waktu, b) : null} />
                ))
              )}
            </div>

            <footer className="flex min-h-[72px] shrink-0 items-center gap-4 border-t border-line px-4 py-3 lg:h-[88px] lg:px-7">
              {p.spam === 1 ? (
                <>
                  <p className="t-in min-w-0 flex-1 text-muted max-lg:text-[15px]">{t("AI tidak membalas spam di chat ini.", "The AI doesn't reply to spam in this chat.")}</p>
                  <button type="button" onClick={() => void bukanSpam(p.id)} disabled={menandai} className="btn btn-ghost shrink-0">
                    {menandai && <Loader2 className="animate-spin" aria-hidden />}
                    {t("Bukan spam", "Not spam")}
                  </button>
                </>
              ) : p.prospek >= 2 ? (
                <>
                  <p className="t-in min-w-0 flex-1 text-muted max-lg:text-[15px]">{p.prospek === 3 ? t("AI berhenti karena lawan bicara terdeteksi bot.", "The AI stopped because the other side looks like a bot.") : t("AI tidak lagi melayani chat ini.", "The AI no longer serves this chat.")}</p>
                  <button type="button" onClick={() => void bangunkan(p.id)} disabled={menandai} className="btn btn-ghost shrink-0">
                    {menandai && <Loader2 className="animate-spin" aria-hidden />}
                    {t("Layani lagi", "Serve again")}
                  </button>
                </>
              ) : (
                <p className="t-in min-w-0 flex-1 text-muted max-lg:text-[15px]">{t("Mau menjawab sendiri? AI otomatis diam.", "Want to answer yourself? The AI steps back.")}</p>
              )}
              {p.telepon && (
                <a href={`https://wa.me/${p.telepon}`} target="_blank" rel="noopener noreferrer" data-analitik="Chat: balas di WhatsApp" className="btn btn-primary shrink-0">
                  <WhatsAppIsi aria-hidden /> <span className="sm:hidden">{t("Balas", "Reply")}</span>
                  <span className="max-sm:hidden">{t("Balas di WhatsApp", "Reply on WhatsApp")}</span>
                </a>
              )}
            </footer>
          </>
        )}
      </div>

      {p && info && <InfoPelanggan p={p} dijeda={dijeda} tersalin={tersalin} salin={salinNomor} hapus={hapusSatu} tutup={() => setInfo(false)} />}
    </section>
  );
}

function Pesan({ m, hari }: { m: ItemPesan; hari: string | null }) {
  const { b, t } = useBahasa();
  const pelanggan = m.peran === 0;
  const ai = m.peran === 1;
  const media = m.media ?? [];
  const teks = media.length ? tanpaLabelMedia(m.teks) : m.teks;
  return (
    <>
      {hari && <p className="t-im self-center text-muted">{hari}</p>}
      <div
        className={`flex max-w-[min(420px,88%)] flex-col gap-1.5 ${
          pelanggan ? "self-start rounded-[18px] rounded-bl-[4px] border-[1.5px] border-line bg-surface px-4 py-3" : `self-end rounded-[18px] rounded-br-[4px] px-4 py-3 ${ai ? "bg-accent-soft" : "bg-[#ffe4a3]"}`
        }`}
      >
        {!pelanggan && (
          <p className={`t-lm flex items-center gap-1.5 ${ai ? "text-accent-hover" : "text-kunyit-tua"}`}>
            {ai ? <RobotIsi className="size-4 text-accent" aria-hidden /> : <UserIsi className="size-4" aria-hidden />}
            {ai ? "AI" : t("Anda, dari HP", "You, from your phone")}
          </p>
        )}
        {media.length > 0 && <MediaPesan media={media} />}
        {(teks || pelanggan) && (
          <p className={teks ? "t-in whitespace-pre-wrap [overflow-wrap:anywhere]" : "sr-only"}>
            {pelanggan && <span className="sr-only">{t("Pelanggan: ", "Customer: ")}</span>}
            <TeksWa teks={teks || m.teks} />
          </p>
        )}
        <time dateTime={new Date(m.waktu * 1000).toISOString()} className="t-im text-muted">
          {jamWib(m.waktu, b)}
        </time>
      </div>
    </>
  );
}

/** Rincian pelanggan & tindakan yang jarang dipakai (salin nomor, alasan penilaian, hapus chat), dibuka dari kepala chat. */
function InfoPelanggan({ p, dijeda, tersalin, salin, hapus, tutup }: { p: ItemPercakapan; dijeda: boolean; tersalin: boolean; salin: (t: string) => Promise<void>; hapus: () => Promise<{ ok: boolean; pesan?: string }>; tutup: () => void }) {
  const { b, t } = useBahasa();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const baris: [string, React.ReactNode][] = [
    [t("Dipegang", "Handled by"), <span key="p" className={teksPemegang(p, dijeda, t)[1]}>{teksPemegang(p, dijeda, t)[0]}</span>],
    [t("Status prospek", "Prospect status"), p.minat === null ? t("Belum dinilai", "Not rated yet") : <LencanaMinat key="m" minat={p.minat} t={t} />],
    [t("Pesan pelanggan", "Customer messages"), angka(p.masuk_n, b)],
    [t("Dijawab AI", "Answered by the AI"), angka(p.bot_n, b)],
    [t("Dijawab Anda", "Answered by you"), angka(p.manusia_n, b)],
  ];
  return (
    <dialog
      ref={ref}
      onClose={tutup}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="judul-info-pelanggan"
      className="mr-0 ml-auto h-full max-h-none w-[min(400px,100vw)] max-w-none bg-surface p-0 text-fg backdrop:bg-fg/40"
    >
      <div className="flex min-h-full flex-col gap-6 p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 id="judul-info-pelanggan" className="t-g">
            {t("Info pelanggan", "Customer info")}
          </h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label={t("Tutup", "Close")} className="-mr-2.5 grid size-11 place-items-center rounded-xl text-muted hover:text-fg">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div data-analitik-privat className="flex items-center gap-3.5">
          <Avatar nama={namaTampil(p, t)} nada={pemegang(p)} />
          <div className="min-w-0">
            <p className="t-lb truncate">{namaTampil(p, t)}</p>
            {p.telepon && (
              <button type="button" data-analitik="Salin nomor WhatsApp" onClick={() => void salin(p.telepon!)} className="t-in inline-flex items-center gap-1.5 text-muted hover:text-fg">
                {formatNomor(p.telepon)}
                {tersalin ? <Check className="size-4 text-accent" aria-hidden /> : <Copy className="size-4" aria-hidden />}
                <span className="sr-only">{tersalin ? t("Tersalin", "Copied") : t("Salin nomor", "Copy number")}</span>
              </button>
            )}
          </div>
        </div>
        <dl className="border-t border-line">
          {baris.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 border-b border-line py-3">
              <dt className="t-ik text-muted">{k}</dt>
              <dd className="t-lk text-right">{v}</dd>
            </div>
          ))}
        </dl>
        {(p.spam_alasan || p.prospek_alasan) && (
          <p data-analitik-privat className="t-ik rounded-[14px] bg-santan px-4 py-3 text-muted">
            <b className="t-lk text-fg">{t("Penilaian AI:", "AI's assessment:")}</b> {p.spam === 1 && p.spam_alasan ? p.spam_alasan : p.prospek_alasan}
            {p.prospek === 2 && t(". Dilayani lagi otomatis bila ia menanyakan usaha Anda.", ". Served again automatically if they ask about your business.")}
            {p.prospek === 3 && t(". Dicoba lagi otomatis setelah 6 jam.", ". Tried again automatically after 6 hours.")}
          </p>
        )}
        <div className="mt-auto space-y-4">
          <p className="t-ik text-muted">{t(`Chat disimpan ${UMUR_HISTORI_HARI} hari, lalu terhapus otomatis.`, `Chats are kept for ${UMUR_HISTORI_HARI} days, then deleted automatically. Times are in WIB (UTC+7).`)}</p>
          <div className="flex justify-start">
            <TombolKonfirmasi label={t("Hapus chat ini", "Delete this chat")} tanya={t("Hapus chat ini beserta isinya?", "Delete this chat and all its messages?")} ya={t("Ya, hapus", "Yes, delete")} aksi={hapus} className="btn btn-danger btn-kecil" />
          </div>
        </div>
      </div>
    </dialog>
  );
}

/** Hapus semua chat satu nomor (halaman Pengaturan). */
export function HapusSemuaChat({ numberId, total }: { numberId: number; total: number }) {
  const { b, t } = useBahasa();
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
      <div className="min-w-[16rem] flex-1">
        <p className="t-ln">{t("Hapus semua chat", "Delete all chats")}</p>
        <p className="t-ik text-muted">{t("Riwayat chat nomor ini di dashboard terhapus. Chat di HP Anda tidak berubah.", "This number's chat history in the dashboard is deleted. Chats on your phone stay as they are.")}</p>
      </div>
      <TombolKonfirmasi
        label={t("Hapus semua chat", "Delete all chats")}
        tanya={t(`Hapus ${angka(total)} chat beserta isinya? Tidak bisa dikembalikan.`, `Delete ${angka(total, b)} ${total === 1 ? "chat" : "chats"} and all their messages? This can't be undone.`)}
        ya={t("Ya, hapus semua", "Yes, delete all")}
        aksi={async () => {
          const h = await hapusPercakapanAction(numberId);
          if (h.ok) location.reload();
          return h;
        }}
        className="btn btn-danger btn-kecil"
      />
    </div>
  );
}

/** Tingkat minat beli: Panas / Hangat / Dingin; tanpa lencana bila belum dinilai. */
export function LencanaMinat({ minat, t }: { minat: ItemPercakapan["minat"]; t: T }) {
  if (minat === null || minat === undefined) return null;
  const gaya = [
    { Ikon: Snowflake, label: t("Dingin", "Cold"), kelas: "bg-nila-soft text-nila", judul: t("Minat beli masih tipis", "Low buying intent") },
    { Ikon: MatahariIsi, label: t("Hangat", "Warm"), kelas: "bg-kunyit-soft text-kunyit-tua", judul: t("Menimbang serius: tanya harga, stok, atau cara order", "Seriously considering: asked price, stock, or how to order") },
    { Ikon: ApiIsi, label: t("Panas", "Hot"), kelas: "bg-danger-soft text-danger", judul: t("Siap membeli: minta total, rekening, atau sudah menyebut pesanan", "Ready to buy: asked for total or payment, or named an order") },
  ][minat];
  return (
    <span title={gaya.judul} className={`t-lm inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${gaya.kelas}`}>
      <gaya.Ikon className="size-4" aria-hidden /> {gaya.label}
    </span>
  );
}
