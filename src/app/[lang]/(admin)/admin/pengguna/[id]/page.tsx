import { Suspense } from "react";
import { LencanaPaket } from "@/components/lencana-paket";
import { tingkatPaket } from "@/lib/tingkat-paket";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, ChevronLeft, ChevronRight, History, LayoutGrid, MessageCircle, Package, Receipt, Settings, ShieldAlert } from "@/components/ikon";
import { formatNomor, tanggal, waktuSingkatWib } from "@/lib/format";
import { nomorMilik } from "@/lib/numbers";
import { penggunaById } from "@/lib/pengguna";
import { kuotaBawaan, requireStaf } from "@/lib/session";
import { infoSesi } from "@/lib/wa";
import { AksiAkun, FormAiAkun, FormFunnel, FormIzinFollowup, FormIzinPengirim, FormKatalogPintar, FormBonusKuota, FormBlokir, FormKuota, FormNomorTambahan, HapusAkun, HentikanLangganan, PutuskanWa } from "../../form-admin";
import { BerikanPaket } from "../../berikan-paket";
import { sekarang } from "@/lib/db";
import { garisWaktu } from "@/lib/jejak-akun";
import { sebutKejadian } from "@/lib/jejak-akun-teks";
import { kursUsd } from "@/lib/kurs";
import { paketCustom } from "@/lib/paket-custom";
import { angka } from "@/lib/format";
import { kunciAnthropic, pengaturanAi, perkiraanPerBalasan } from "@/lib/ai";
import { aiUntukAkun, balasanTerpakai, daftarPaket, hakAkun, langgananAktif, pemakaianNyata, riwayatBonus, riwayatLangganan } from "@/lib/langganan";
import { MEREK } from "@/lib/merek";
import { asalAkun } from "@/lib/asal";
import { TEMPLAT_AI } from "@/lib/templat-ai-def";
import { followupAkun } from "@/lib/followup";
import { LABEL_ACK, LABEL_STATUS } from "@/lib/followup-def";
import { AntrekanUlang, FormTautChatCs } from "../../followup/followup-akun";
import { labelPeran, staf } from "@/lib/peran";
import { JudulBagian, KotakInfo } from "@/components/pola";
import { TabBilah, type TabBilahDef } from "@/components/tab-bilah";

export const metadata: Metadata = { title: `Kelola pengguna · ${MEREK}` };

const STATUS: Record<string, string> = {
  WORKING: "Terhubung",
  SCAN_QR_CODE: "Menunggu scan QR",
  STARTING: "Menyiapkan",
  FAILED: "Gagal",
  STOPPED: "Terputus",
  BELUM_ADA: "Belum tersambung",
};

export default function HalamanPengguna(props: PageProps<"/[lang]/admin/pengguna/[id]">) {
  return (
    <Suspense fallback={<div aria-hidden className="h-[520px] animate-denyut rounded-[20px] bg-santan" />}>
      <Isi params={props.params} />
    </Suspense>
  );
}

async function Isi({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireStaf();
  const id = Number((await params).id);
  const u = Number.isInteger(id) && id > 0 ? await penggunaById(id) : undefined;
  if (!u) notFound();
  const [nomor, bawaan, hak, aktif, paket, atur, ai, riwayat, custom, kurs, nyata, bonus] = await Promise.all([
    nomorMilik(id),
    kuotaBawaan(),
    hakAkun(u),
    langgananAktif(id),
    daftarPaket({ semua: true, custom: true }),
    pengaturanAi(),
    aiUntukAkun(id),
    riwayatLangganan(id),
    paketCustom(),
    kursUsd(),
    pemakaianNyata(),
    riwayatBonus(id),
  ]);
  const usdCustom = perkiraanPerBalasan(custom.model);
  const kini = sekarang();
  const umum =
    atur.mode === "anthropic"
      ? `Claude API (${atur.model})`
      : atur.mode === "per_paket"
        ? `otomatis menurut paket (${aktif ? "berbayar: Claude API" : "tanpa paket: Hermes"})`
        : "Hermes";
  const terpakai = hak.balasan === null ? 0 : await balasanTerpakai(id, hak.periodeMulai);
  const diriSendiri = u.id === admin.id;
  // Akun admin hanya boleh diubah admin: developer internal tidak melihat tombol yang pasti ditolak server.
  const terkunci = u.peran === "admin" && admin.peran !== "admin";

  // Kuota nyata akun (sama dengan yang dipakai saat menambah nomor): override staf > paket aktif > kuota gratis.
  const kuotaNomor = hak.nomor;
  const tersambung = nomor.filter((n) => infoSesi(n.sesi).status === "WORKING").length;
  const persenBalasan = hak.balasan ? Math.min(100, Math.round((terpakai / hak.balasan) * 100)) : null;
  const masaPaket = hak.sampai
    ? `Sampai ${tanggal(hak.sampai)}`
    : hak.percobaanDitolak
      ? "Tanpa free trial (nomor WA pernah dipakai akun lain)"
      : hak.percobaanBelumMulai
        ? "Free trial belum dimulai (menunggu nomor WA pertama)"
        : hak.percobaan
          ? hak.percobaanSampai === null
            ? "Free trial tanpa batas waktu"
            : `Free trial ${hak.percobaanBerakhir ? "berakhir" : "sampai"} ${tanggal(hak.percobaanSampai)}`
          : "Kuota gratis bulanan";
  const mesinAi = ai.penyedia === "anthropic" ? `Claude API · ${atur.model}${ai.cadanganHermes ? " (cadangan Hermes)" : ""}` : "Hermes";

  const kartuPerangkat = (
    <Bagian
      judul="Perangkat WhatsApp"
      keterangan={`${nomor.length} dari ${kuotaNomor ?? "∞"} kuota${hak.nomorTambahan ? ` (+${hak.nomorTambahan} tambahan)` : ""} · ${tersambung} tersambung`}
      aksi={!terkunci ? <PutuskanWa id={u.id} jumlah={nomor.filter((n) => n.wa_id).length} /> : undefined}
    >
      <ul className="border-t border-line">
        {nomor.map((n) => {
          const s = infoSesi(n.sesi);
          const ok = s.status === "WORKING";
          return (
            <li key={n.id} className="border-b border-line">
              <Link href={`/nomor/${n.id}`} className="group flex min-h-20 items-center gap-3 py-3">
                <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${ok ? "bg-accent" : "bg-line-strong"}`} />
                <span className="min-w-0 flex-1">
                  <span className="t-lb block truncate group-hover:underline">{n.label}</span>
                  <span className="t-in block text-muted tabular-nums">{n.wa_id ? formatNomor(n.wa_id) : "Belum ada nomor tertaut"}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className={`t-lk block ${ok ? "text-accent-hover" : "text-muted"}`}>{STATUS[s.status] ?? s.status}</span>
                  <span className={`t-ik block ${n.bot_aktif ? "text-accent" : "text-muted"}`}>{n.bot_aktif ? "AI aktif" : "AI mati"}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          );
        })}
        {nomor.length === 0 && <li className="kosong t-in text-muted">Belum menambahkan nomor.</li>}
      </ul>
    </Bagian>
  );

  const kartuRiwayat = (
    <Bagian judul="Riwayat langganan" keterangan={riwayat.length ? `${riwayat.length} periode` : undefined}>
      {riwayat.length ? (
        <ul className="border-t border-line">
          {riwayat.map((l) => (
            <li key={l.id} className="flex min-h-20 items-center justify-between gap-3 border-b border-line py-3">
              <span className="min-w-0">
                <span className="t-lb block truncate">{l.nama_paket}</span>
                <span className="t-ik block text-muted tabular-nums">
                  {tanggal(l.mulai)} – {tanggal(l.sampai)} · {angka(l.kuota_balasan)} balasan · {angka(l.kuota_nomor)} nomor · {l.sumber === "midtrans" ? "Midtrans" : "Admin"}
                </span>
              </span>
              <span className={`t-lm inline-flex h-7 shrink-0 items-center rounded-lg px-2.5 ${l.sampai > kini ? "bg-accent-soft text-accent-hover" : "bg-subtle text-muted"}`}>{l.sampai > kini ? "Aktif" : "Berakhir"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-in border-t border-line pt-5 text-muted">Belum pernah berlangganan.</p>
      )}
    </Bagian>
  );

  const ringkas = (
    <KotakInfo
      className="mt-5"
      data={[
        staf(u.peran) ? { label: "Peran", nilai: labelPeran(u.peran), ket: "Akses panel admin" } : { label: "Paket", nilai: hak.paket, ket: masaPaket, nada: aktif ? "hijau" : "biasa" },
        {
          label: "Balasan AI terpakai",
          nilai: `${angka(terpakai)} / ${hak.balasan === null ? "∞" : angka(hak.balasan)}`,
          persen: persenBalasan,
          ket: hak.bonus > 0 ? `Termasuk bonus +${angka(hak.bonus)}` : persenBalasan === null ? "Tanpa batas" : `${persenBalasan}% terpakai`,
        },
        {
          label: "Nomor WhatsApp",
          nilai: `${nomor.length} / ${kuotaNomor ?? "∞"}`,
          persen: kuotaNomor ? Math.min(100, Math.round((nomor.length / kuotaNomor) * 100))  : null,
          ket: `${tersambung} tersambung${hak.nomorTambahan ? ` · +${hak.nomorTambahan} tambahan` : ""}`,
        },
        staf(u.peran)
          ? { label: "Mesin AI", nilai: ai.penyedia === "anthropic" ? "Claude API" : "Hermes", ket: ai.penyedia === "anthropic" ? atur.model : "Bawaan" }
          : {
              label: "Pembelian",
              nilai: u.jumlah_order ? (
                <Link href={`/admin/transaksi?q=${u.id}&s=lunas`} className="text-accent hover:underline">
                  {u.jumlah_order} kali
                </Link>
              ) : (
                "Belum pernah"
              ),
              ket: u.jumlah_order >= 2 ? `Beli ulang ${u.jumlah_order - 1} kali` : u.jumlah_order === 1 ? "Pembeli baru" : "Belum membeli lewat pembayaran online",
            },
      ]}
    />
  );

  const tab: TabBilahDef[] = [
    {
      id: "ringkasan",
      label: { id: "Ringkasan", en: "Overview" },
      ikon: <LayoutGrid />,
      isi: (
        <div className={`grid items-start gap-5 ${staf(u.peran) ? "" : "xl:grid-cols-2"}`}>
          {kartuPerangkat}
          {!staf(u.peran) && kartuRiwayat}
        </div>
      ),
    },
  ];
  if (!staf(u.peran)) {
    tab.push({
      id: "paket",
      label: { id: "Paket & kuota", en: "Plan & quota" },
      ikon: <Package />,
      isi: (
        <div className="space-y-5">
          {aktif && (
            <Bagian judul={`Paket sekarang: ${aktif.nama_paket}`} keterangan={`Aktif sampai ${tanggal(aktif.sampai)}, dengan ${angka(aktif.kuota_balasan)} balasan AI dan ${angka(aktif.kuota_nomor)} nomor WhatsApp.`} aksi={<HentikanLangganan id={u.id} />} />
          )}
          <Bagian judul={aktif ? "Perpanjang atau ganti paket" : "Berikan paket"} keterangan="Untuk pembayaran di luar gateway (transfer, tunai) atau kompensasi. Pembayarannya ikut tercatat di Transaksi.">
            <BerikanPaket
              userId={u.id}
              paket={paket.map((p) => ({ id: p.id, kode: p.kode, nama: p.nama, harga: p.harga, durasi_hari: p.durasi_hari, kuota_nomor: p.kuota_nomor, kuota_balasan: p.kuota_balasan, aktif: p.aktif }))}
              sekarang={aktif ? { paket_id: aktif.paket_id, nama_paket: aktif.nama_paket, sampai: aktif.sampai, kuota_balasan: aktif.kuota_balasan } : null}
              kini={kini}
              saran={usdCustom === null ? null : { spek: custom, konteks: { usd: usdCustom, kurs, balasanPerNomorBulan: nyata.balasanPerNomorBulan } }}
            />
          </Bagian>
          <div className="grid min-w-0 gap-5 xl:grid-cols-3">
            <Bagian
              judul="Bonus kuota balasan AI"
              keterangan={`Gratis, tidak tercatat di Transaksi. Berlaku di periode ini (${hak.sampai ? `paket sampai ${tanggal(hak.sampai)}` : hak.percobaan ? "masa free trial" : "bulan ini"}).`}
            >
              <FormBonusKuota id={u.id} />
              {bonus.length > 0 && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="t-lk">Riwayat bonus</p>
                  <ul className="mt-2 max-h-48 space-y-2.5 overflow-y-auto pr-1">
                    {bonus.map((x) => (
                      <li key={x.id} className="flex items-start justify-between gap-3 t-ik">
                        <span className="min-w-0">
                          <span className="block t-lk tabular-nums">+{angka(x.jumlah)} balasan</span>
                          {x.catatan && <span className="block truncate text-muted">{x.catatan}</span>}
                        </span>
                        <span className="max-w-[45%] min-w-0 shrink text-right t-im text-faint">
                          {tanggal(x.dibuat)}
                          {x.oleh_email && <span className="block truncate">{x.oleh_email}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Bagian>
            <Bagian judul="Nomor WhatsApp tambahan" keterangan="Tambahan nomor di atas kuota paket, gratis. Bisa diberikan admin & developer, dengan masa berlaku; lewat masanya, mati otomatis.">
              <FormNomorTambahan
                id={u.id}
                tambahan={hak.nomorTambahan}
                mentah={u.nomor_tambahan}
                sampai={u.nomor_tambahan_sampai}
                dasar={(hak.nomor ?? 0) - hak.nomorTambahan}
                dipakai={nomor.length}
                kini={kini}
              />
            </Bagian>
            <Bagian judul="Kuota perangkat" keterangan="Mengganti kuota dasar dari paket. Nomor tambahan di atas tetap ditambahkan.">
              <FormKuota id={u.id} kuota={u.kuota_nomor} bawaan={bawaan} />
            </Bagian>
          </div>
        </div>
      ),
    });
  }
  tab.push({
    id: "pengaturan",
    label: { id: "Pengaturan", en: "Settings" },
    ikon: <Settings />,
    isi: (
      <div className="space-y-5">
        <Bagian samping judul="Mesin AI akun" keterangan={`Sekarang dijawab: ${mesinAi}`}>
          <FormAiAkun id={u.id} penyedia={u.ai_penyedia} umum={umum} adaKunci={!!kunciAnthropic()} />
        </Bagian>
        {!staf(u.peran) && admin.peran === "developer" && (
          <Bagian samping judul="Follow-up otomatis" keterangan="Khusus developer. Nyalakan setelah pengguna memintanya lewat WhatsApp.">
            <FormIzinFollowup id={u.id} nyala={!!u.followup_izin} berbayar={!!u.paket_nama} />
          </Bagian>
        )}
        {admin.peran === "developer" && (
          <Bagian samping judul="Sambungan aplikasi pengirim template" keterangan="Fitur internal, khusus developer. Aplikasi LEADS mengirim template pembuka, lalu balasannya dijawab AI nomor akun ini.">
            <FormIzinPengirim id={u.id} nyala={!!u.pengirim_izin} />
          </Bagian>
        )}
        {!staf(u.peran) && (
          <Bagian samping judul="Katalog Pintar" keterangan="Izin fitur katalog per nomor WhatsApp. Pilih nomor mana saja yang boleh memakainya dan berapa lama; lewat masanya, mati otomatis.">
            <FormKatalogPintar id={u.id} nomor={nomor.map((n) => ({ id: n.id, label: n.label, wa_id: n.wa_id, nyala: n.katalog_pintar, sampai: n.katalog_pintar_sampai }))}
              berbayar={!!u.paket_nama}
              kini={kini}
            />
          </Bagian>
        )}
        <Bagian samping judul="Funnel Lead" keterangan="Fitur custom: izin per nomor WhatsApp. Pilih nomor mana saja yang boleh memakainya dan berapa lama; lewat masanya, mati otomatis.">
          <FormFunnel id={u.id} nomor={nomor.map((n) => ({ id: n.id, label: n.label, wa_id: n.wa_id, nyala: n.funnel, sampai: n.funnel_sampai }))}
            berbayar={!!u.paket_nama || staf(u.peran)}
            kini={kini}
          />
        </Bagian>
      </div>
    ),
  });
  if (!staf(u.peran)) {
    tab.push({
      id: "aktivitas",
      label: { id: "Aktivitas", en: "Activity" },
      ikon: <History />,
      isi: (
        <div>
          <Suspense fallback={<div aria-hidden className="h-56 animate-denyut rounded-[20px] bg-santan" />}>
            <AktivitasAkun id={u.id} />
          </Suspense>
        </div>
      ),
    });
    tab.push({
      id: "followup",
      label: { id: "Follow-up WA", en: "WA follow-up" },
      ikon: <MessageCircle />,
      isi: (
        <div>
          <Suspense fallback={<div aria-hidden className="h-56 animate-denyut rounded-[20px] bg-santan" />}>
            <FollowupAkun id={u.id} />
          </Suspense>
        </div>
      ),
    });
  }
  tab.push({
    id: "akses",
    label: { id: "Akses & keamanan", en: "Access & security" },
    ikon: <ShieldAlert />,
    isi: (
      <div className="space-y-5">
        <Bagian samping judul="Tindakan akun" keterangan="Peran, password, dan sesi login.">
          <AksiAkun id={u.id} nama={u.nama} email={u.email} jumlahNomor={nomor.length} peran={u.peran} pelakuAdmin={admin.peran === "admin"} diriSendiri={diriSendiri} tanpaHapus />
        </Bagian>
        {!diriSendiri && !terkunci && (
          <Bagian samping judul="Zona bahaya" bahaya>
            <h3 className="t-lb">{u.status === "diblokir" ? "Akun diblokir" : "Blokir akun"}</h3>
            <div className="mt-2">
              <FormBlokir id={u.id} diblokir={u.status === "diblokir"} alasan={u.alasan_blokir} />
            </div>
            <div className="mt-5 border-t border-line pt-4">
              <h3 className="t-lb text-danger">Hapus akun</h3>
              <p className="mt-0.5 t-ik text-muted">Semua nomor, Informasi Usaha, dan histori percakapannya ikut terhapus permanen.</p>
              <div className="mt-3">
                <HapusAkun id={u.id} nama={u.nama} email={u.email} jumlahNomor={nomor.length} />
              </div>
            </div>
          </Bagian>
        )}
      </div>
    ),
  });

  const label = "t-lm inline-flex h-7 items-center rounded-lg px-2.5";
  return (
    <div>
      <Link href="/admin/pengguna" className="t-lk mb-4 inline-flex items-center gap-1 text-muted hover:text-fg">
        <ChevronLeft className="size-4" aria-hidden /> Semua pengguna
      </Link>
      {/* Nama & email akun: klik di dalamnya tercatat "(isi privat)" (analitik tidak menyimpan teks data pribadi). */}
      <header className="mb-5 rounded-[20px] border-[1.5px] border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span aria-hidden data-analitik-privat className="t-g grid size-16 shrink-0 place-items-center rounded-full bg-[#ffe4a3] text-kunyit-tua">
            {(u.nama || u.email).trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <h1 data-analitik-privat className="t-g break-words">
                {u.nama || "(tanpa nama)"}
              </h1>
              {staf(u.peran) && <span className={`${label} bg-accent-soft text-accent-hover`}>{labelPeran(u.peran)}</span>}
              {u.paket_nama && <LencanaPaket tingkat={tingkatPaket(u.paket_kode, u.paket_nama)} nama={u.paket_nama} />}
              <span className={`${label} ${u.status === "diblokir" ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent-hover"}`}>{u.status === "diblokir" ? "Diblokir" : "Aktif"}</span>
            </div>
            <p data-analitik-privat className="t-in mt-0.5 break-all text-muted">
              {u.email}
              {u.google && " · masuk dengan Google"}
            </p>
            <p className="t-ik mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-muted">
              <span>Terdaftar {tanggal(u.created_at)}</span>
              <span>Login terakhir {u.login_terakhir ? waktuSingkatWib(u.login_terakhir) : "belum pernah"}</span>
              <Suspense fallback={null}>
                <AsalDaftar id={u.id} />
              </Suspense>
              {u.telepon && (
                <span data-analitik-privat className="tabular-nums">
                  WhatsApp {formatNomor(u.telepon)}
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <Link href={`/admin/transaksi?q=${u.id}`} className="btn btn-ghost btn-kecil">
              <Receipt aria-hidden /> Transaksi
            </Link>
            <Link href={`/admin/analitik?pengguna=${u.id}`} className="btn btn-ghost btn-kecil">
              <Activity aria-hidden /> Analitik
            </Link>
          </div>
        </div>
        {ringkas}
      </header>
      <TabBilah tab={tab} />
    </div>
  );
}

async function AktivitasAkun({ id }: { id: number }) {
  const daftar = await garisWaktu(id);
  return (
    <Bagian judul="Aktivitas" keterangan={`${daftar.length} kejadian terbaru: pembayaran, WhatsApp, kuota, dan follow-up.`}>
      <ol data-analitik-privat className="border-t border-line">
        {daftar.map((k, i) => {
          const { teks, rinci, nada } = sebutKejadian(k);
          return (
            <li key={i} className="t-ik flex items-start gap-3 border-b border-line py-3">
              <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${nada}`} />
              <span className="min-w-0 flex-1">
                <span className="t-ln block">{teks}</span>
                {rinci && <span className="line-clamp-2 block break-words text-muted">{rinci}</span>}
              </span>
              <time className="shrink-0 t-im text-faint tabular-nums">{waktuSingkatWib(k.pada)}</time>
            </li>
          );
        })}
      </ol>
    </Bagian>
  );
}

/** Bagian tab: judul, keterangan singkat, tindakan di kanan. */
function Bagian({ judul, keterangan, aksi, bahaya, samping, children }: { judul: string; keterangan?: string; aksi?: React.ReactNode; bahaya?: boolean; samping?: boolean; children?: React.ReactNode }) {
  return (
    <section className="min-w-0">
      <JudulBagian judul={bahaya ? <span className="text-danger">{judul}</span> : judul} teks={keterangan} aksi={aksi} samping={samping} />
      {children && <div>{children}</div>}
    </section>
  );
}

/** Asal pendaftar dari LP industri / iklan (users.asal_*, diisi saat daftar). Akun lama atau daftar langsung = "Langsung". */
async function AsalDaftar({ id }: { id: number }) {
  const a = await asalAkun(id);
  const utm = a?.utm ?? {};
  const industri = a?.industri ? (TEMPLAT_AI.find((x) => x.slug === a.industri)?.label ?? a.industri) : null;
  const iklan = [utm.utm_source, utm.utm_medium, utm.utm_campaign].filter(Boolean).join(" / ");
  const klik = ["fbclid", "ttclid", "gclid"].filter((k) => utm[k]).map((k) => ({ fbclid: "Meta", ttclid: "TikTok", gclid: "Google" })[k]);
  const bagian = [
    industri && `LP ${industri}${a?.lp ? ` (${a.lp})` : ""}`,
    !industri && a?.lp && `LP ${a.lp}`,
    iklan,
    utm.paket && `paket ${utm.paket}`,
    klik.length && `klik iklan ${klik.join(", ")}`,
  ].filter(Boolean);
  return (
    <span className="min-w-0 break-words" title={a?.utm ? JSON.stringify(a.utm) : undefined}>
      Asal {bagian.length ? bagian.join(" · ") : "langsung"}
    </span>
  );
}

/** Follow-up WhatsApp nomor CS untuk akun ini: chat tujuan (otomatis / manual), status, dan isian nomor fallback. */
async function FollowupAkun({ id }: { id: number }) {
  const f = await followupAkun(id);
  const b = f.baris;
  return (
    <section>
      <JudulBagian
        samping
        judul="Follow-up WhatsApp"
        teks={f.tanpaNomorCs
          ? "Nomor CS follow-up belum diatur (Admin › Follow-up WA)."
          : f.chat
            ? `Tujuan: ${f.chat.nama || "(tanpa nama)"}${f.chat.telepon ? ` · ${formatNomor(f.chat.telepon)}` : ""}${f.chat.manual ? " · ditautkan manual" : " · cocok otomatis"}`
            : "Belum ada chat CS yang cocok: akun ini tidak akan dikirimi follow-up sampai nomornya diisi."}
      />
      {b && (
        <div className="t-ik mb-4 rounded-[14px] bg-santan px-5 py-4">
          <p className="t-lk">
            {LABEL_STATUS[b.status]}
            {b.tahap > 0 && <span className="t-ik text-muted"> · {b.tahap} pesan terkirim</span>}
          </p>
          {b.terkirim1 && <p className="text-muted">Sapaan {waktuSingkatWib(b.terkirim1)} · {LABEL_ACK[Math.min(4, b.ack1)]}</p>}
          {b.terkirim2 && <p className="text-muted">Pengingat {waktuSingkatWib(b.terkirim2)} · {LABEL_ACK[Math.min(4, b.ack2)]}</p>}
          {b.dibalas && <p className="text-success">Dibalas {waktuSingkatWib(b.dibalas)}</p>}
          {b.alasan && <p className="text-muted">{b.alasan}</p>}
          {b.tahap === 0 && (b.status === "batal" || b.status === "gagal") && (
            <div className="mt-2 flex justify-end">
              <AntrekanUlang id={id} />
            </div>
          )}
        </div>
      )}
      {!f.tanpaNomorCs && (
        <div>
          <FormTautChatCs id={id} manual={f.chat?.manual ? f.chat.telepon : null} />
        </div>
      )}
    </section>
  );
}
