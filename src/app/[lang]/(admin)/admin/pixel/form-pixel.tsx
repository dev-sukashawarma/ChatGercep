"use client";

import { useActionState, useState, useTransition } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Send,
  Trash2,
  XCircle,
} from "@/components/ikon";
import { JudulBagian } from "@/components/pola";
import { adminMetaPixelAction, adminUjiMetaPixelAction } from "@/app/actions";
import { lacakUjiBrowserPixel } from "@/components/meta-pixel";
import { Pesan, Saklar } from "@/components/ui";
import {
  EVENT_META_PIXEL,
  KUNCI_EVENT_META,
  type KunciEventMeta,
  type PengaturanMetaPixel,
  ekstrakPixelId,
} from "@/lib/meta-pixel-def";

export function FormMetaPixel({ awal }: { awal: PengaturanMetaPixel }) {
  const [hasil, aksi, menyimpan] = useActionState(adminMetaPixelAction, null);
  const [, mulaiSimpan] = useTransition();
  const [menguji, mulaiUji] = useTransition();

  const [inputPixel, setInputPixel] = useState(awal.pixelId);
  const [aktif, setAktif] = useState(awal.aktif || !awal.pixelId);
  const [event, setEvent] = useState<Record<KunciEventMeta, boolean>>(awal.event);
  const [bukaCapi, setBukaCapi] = useState(Boolean(awal.capiToken || awal.testEventCode));
  const [capiToken, setCapiToken] = useState(awal.capiToken);
  const [lihatToken, setLihatToken] = useState(false);
  const [testCode, setTestCode] = useState(awal.testEventCode);
  const [disalin, setDisalin] = useState(false);
  const [hasilUji, setHasilUji] = useState<{ ok: boolean; pesan: string } | null>(null);

  const idTerdeteksi = ekstrakPixelId(inputPixel);
  const inputTerisi = inputPixel.trim().length > 0;
  const apakahPotonganKode = inputTerisi && idTerdeteksi && inputPixel.trim() !== idTerdeteksi;
  const sah = idTerdeteksi !== null;

  const ubahInputPixel = (nilaiBaru: string) => {
    const idLama = ekstrakPixelId(inputPixel);
    const idBaru = ekstrakPixelId(nilaiBaru);
    setInputPixel(nilaiBaru);
    // Bila sebelumnya kosong lalu diisi ID yang valid, otomatis nyalakan saklar aktif
    if (!idLama && idBaru) {
      setAktif(true);
    }
  };

  const tempelClipboard = async () => {
    try {
      const teks = await navigator.clipboard.readText();
      if (teks) ubahInputPixel(teks);
    } catch {
      // Clipboard API tidak diizinkan browser, pengguna tetap bisa Ctrl+V
    }
  };

  const salinId = () => {
    if (!idTerdeteksi) return;
    navigator.clipboard?.writeText(idTerdeteksi);
    setDisalin(true);
    setTimeout(() => setDisalin(false), 1800);
  };

  const kirimEventUji = () => {
    if (!idTerdeteksi) return;
    setHasilUji(null);
    lacakUjiBrowserPixel(idTerdeteksi);
    mulaiUji(async () => {
      const res = await adminUjiMetaPixelAction();
      setHasilUji({
        ok: res.ok,
        pesan: res.pesan ?? (res.ok ? "Event uji berhasil dikirim." : "Gagal mengirim event uji."),
      });
    });
  };

  const jumlahEventAktif = KUNCI_EVENT_META.filter((k) => event[k]).length;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        mulaiSimpan(() => aksi(fd));
      }}
      className="space-y-10"
    >
      {/* Baris Status & Saklar Utama */}
      <div className="flex min-h-20 items-center justify-between gap-4 border-y border-line py-3">
        <div className="min-w-0">
          <p className="t-lb flex flex-wrap items-center gap-2">
            Status pelacakan
            <span className={`t-lm inline-flex h-7 items-center rounded-lg px-2.5 ${aktif && idTerdeteksi ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>
              {aktif && idTerdeteksi ? `Aktif · ID ${idTerdeteksi}` : "Belum Aktif"}
            </span>
          </p>
          <p className="t-in text-muted">
            {aktif && idTerdeteksi
              ? "Skrip Meta Pixel otomatis dimuat di halaman publik dan aplikasi. Perubahan langsung berlaku tanpa restart server."
              : "Masukkan ID Pixel atau tempel kode dari Meta Events Manager untuk mulai melacak iklan."}
          </p>
        </div>
        <Saklar aktif={aktif} onUbah={setAktif} label="Aktifkan Meta Ads Pixel" />
        {aktif && <input type="hidden" name="aktif" value="on" />}
      </div>

      {/* Input Utama: ID Pixel / Kode Script */}
      <fieldset className="max-w-xl">
        <div className="space-y-2">
          <label htmlFor="input-meta-pixel" className="label">
            ID Meta Pixel atau Kode Script Meta
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={tempelClipboard}
              className="btn btn-ghost btn-kecil"
            >
              <ClipboardPaste aria-hidden /> Tempel
            </button>
            {idTerdeteksi && (
              <button
                type="button"
                onClick={salinId}
                className="btn btn-ghost btn-kecil"
              >
                {disalin ? <Check className="text-success" aria-hidden /> : <Copy aria-hidden />}
                {disalin ? "Disalin" : "Salin ID"}
              </button>
            )}
            {inputTerisi && (
              <button
                type="button"
                onClick={() => setInputPixel("")}
                className="btn btn-ghost btn-kecil"
              >
                <Trash2 aria-hidden /> Kosongkan
              </button>
            )}
          </div>
        </div>
        <p className="t-ik mt-2 text-muted">
          Cukup ketik angka <strong>Dataset / Pixel ID</strong> (mis. <code className="font-mono text-fg">123456789012345</code>) atau{" "}
          <strong>tempel langsung seluruh kode HTML/script</strong> dari Meta Events Manager — sistem otomatis mengambil ID-nya.
        </p>

        <textarea
          id="input-meta-pixel"
          name="pixel_id"
          rows={apakahPotonganKode ? 4 : 2}
          value={inputPixel}
          onChange={(e) => ubahInputPixel(e.target.value)}
          placeholder="Contoh: 123456789012345 atau tempel kode <script>...fbq('init', '123456789012345')...</script>"
          className="field mt-3 font-mono"
        />

        {/* Umpan balik deteksi ID otomatis */}
        <div className="t-ik mt-2.5 flex flex-wrap items-center justify-between gap-2">
          {!inputTerisi ? (
            <span className="text-muted">Belum ada ID Pixel yang diisi.</span>
          ) : idTerdeteksi ? (
            <span className="t-lk flex flex-wrap items-center gap-x-1.5 gap-y-1 text-accent-hover">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              ID Pixel terdeteksi: <code className="rounded bg-accent-soft px-1.5 py-0.5 font-mono">{idTerdeteksi}</code>
              {apakahPotonganKode && (
                <button
                  type="button"
                  onClick={() => setInputPixel(idTerdeteksi)}
                  className="ml-0 underline hover:no-underline sm:ml-1"
                >
                  Rapikan jadi angka ID saja
                </button>
              )}
            </span>
          ) : (
            <span className="t-lk inline-flex items-center gap-1.5 text-danger">
              <XCircle className="size-4 shrink-0" aria-hidden />
              Format belum dikenali. Masukkan 8–25 digit angka ID Pixel atau kode script resmi Meta Pixel.
            </span>
          )}
        </div>
      </fieldset>

      {/* Pilihan Event Otomatis */}
      <fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div>
            <legend className="t-g">
              Event Konversi yang Dilacak Otomatis ({jumlahEventAktif}/{KUNCI_EVENT_META.length})
            </legend>
            <p className="t-in mt-0.5 text-muted">Pilih event standar Meta Ads yang dikirim otomatis saat pengunjung berinteraksi.</p>
          </div>
          <button
            type="button"
            onClick={() => setEvent(Object.fromEntries(KUNCI_EVENT_META.map((k) => [k, true])) as Record<KunciEventMeta, boolean>)}
            className="btn btn-ghost btn-kecil"
          >
            Aktifkan semua
          </button>
        </div>

        <div>
          {KUNCI_EVENT_META.map((k) => {
            const info = EVENT_META_PIXEL[k];
            const nyala = event[k];
            return (
              <div key={k} className="flex min-h-20 items-center justify-between gap-4 border-b border-line py-3">
                <div className="min-w-0">
                  <p className="t-lb flex flex-wrap items-center gap-2">
                    {info.label.replace(`${info.kode} `, "").replace(/^\((.*)\)$/, "$1")}
                    <span className="t-lm inline-flex h-6 items-center rounded-lg bg-subtle px-2 font-mono text-muted">{info.kode}</span>
                  </p>
                  <p className="t-in text-muted">{info.ket}</p>
                </div>
                <div className="shrink-0">
                  <Saklar aktif={nyala} onUbah={(v) => setEvent((lama) => ({ ...lama, [k]: v }))} label={info.label} />
                  {nyala && <input type="hidden" name={`ev_${k}`} value="on" />}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>

      {/* Opsional: Conversions API (CAPI) & Test Event Code */}
      <div>
        <JudulBagian
          judul="Conversions API & kode uji (opsional)"
          teks="Kirim juga event pendaftaran, checkout, dan pembayaran dari server ke Meta agar tetap tercatat walau browser memakai ad-blocker."
          aksi={
            <button type="button" onClick={() => setBukaCapi((v) => !v)} aria-expanded={bukaCapi} className="btn btn-ghost btn-kecil">
              {bukaCapi ? "Sembunyikan" : "Atur CAPI & Kode Uji"}
            </button>
          }
        />

        {/* Input tersembunyi bila panel ditutup agar nilai tersimpan tidak hilang saat submit */}
        {!bukaCapi && (
          <>
            <input type="hidden" name="capi_token" value={capiToken} />
            <input type="hidden" name="test_event_code" value={testCode} />
          </>
        )}

        {bukaCapi && (
          <div className="max-w-xl space-y-5">
            <div>
              <label htmlFor="capi_token" className="label">
                Conversions API Access Token (Opsional)
              </label>
              <div className="relative flex items-center">
                <input
                  id="capi_token"
                  name="capi_token"
                  type={lihatToken ? "text" : "password"}
                  value={capiToken}
                  onChange={(e) => setCapiToken(e.target.value)}
                  placeholder="EAA..."
                  autoComplete="off"
                  className="field pr-11 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setLihatToken((v) => !v)}
                  aria-label={lihatToken ? "Sembunyikan token" : "Tampilkan token"}
                  className="absolute right-1 grid size-9 place-items-center rounded-lg text-muted hover:bg-subtle hover:text-fg"
                >
                  {lihatToken ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
              <p className="t-im mt-1 text-faint">
                Dapatkan dari Meta Events Manager → Data Sources → Settings → Conversions API → Generate access token.
              </p>
            </div>

            <div className="max-w-xs">
              <label htmlFor="test_event_code" className="label">
                Test Event Code (Opsional, untuk uji coba)
              </label>
              <input
                id="test_event_code"
                name="test_event_code"
                type="text"
                value={testCode}
                onChange={(e) => setTestCode(e.target.value)}
                placeholder="Mis. TEST12345"
                maxLength={64}
                className="field font-mono"
              />
              <p className="t-im mt-1 text-faint">
                Kosongkan setelah pengujian selesai agar event produksi tidak masuk ke tab Test Events.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Tombol Simpan & Kirim Event Uji */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={menyimpan || !sah} className="btn btn-primary">
            {menyimpan && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Simpan Pengaturan Pixel
          </button>

          {awal.pixelId && (
            <button
              type="button"
              disabled={menguji || !idTerdeteksi}
              onClick={kirimEventUji}
              className="btn btn-ghost"
            >
              {menguji ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send aria-hidden />}
              Kirim Event Uji
            </button>
          )}

          <Pesan ok={!!hasil?.ok}>{hasil?.pesan}</Pesan>
        </div>
      </div>

      {hasilUji && (
        <div
          role="status"
          className={`t-ik rounded-[14px] px-5 py-4 ${hasilUji.ok ? "bg-accent-soft text-accent-hover" : "bg-danger-soft text-danger"}`}
        >
          {hasilUji.pesan}
        </div>
      )}
    </form>
  );
}
