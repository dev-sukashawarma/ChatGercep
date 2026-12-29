import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "@/components/ikon";
import Link from "@/components/link";
import LinkNiat from "@/components/link-niat";
import { Avatar, JudulBagian, KepalaHalaman, kelasButir, kelasSegmen } from "@/components/pola";
import { FITUR_API, type FiturApi, LABEL_STATUS_APLIKASI, labelFitur, samarkanNomor } from "@/lib/api-def";
import { ENDPOINT_DOK } from "@/lib/api-dok";
import {
  type FilterAplikasi,
  akunFitur,
  biayaEfektif,
  cariAkunAkses,
  daftarAplikasi,
  daftarFiturKhusus,
  daftarSandbox,
  hitungAplikasi,
  pemakaianFitur,
  pengaturanApi,
  pengaturanSandbox,
} from "@/lib/developer-api";
import { sekarang } from "@/lib/db";
import { jamWib, tanggal } from "@/lib/format";
import { modeMesin } from "@/lib/mode";
import { requireDeveloper } from "@/lib/session";
import { AksesPengguna } from "./akses-pengguna";
import { CariLangsung } from "./cari-langsung";
import { type EndpointRingkas, FormFiturGlobal, LingkupFitur } from "./fitur-global";
import { type BarisPenggunaFitur, PilihPenggunaFitur } from "./pilih-pengguna-fitur";
import { FormPengaturanApi, FormStatus } from "./form-developer-api";
import { FormFiturSandbox, FormPengaturanSandbox, FormUbahSandbox } from "./sandbox-panel";
import { NADA_STATUS, labelNada } from "./umum";

type SP = Record<string, string | string[] | undefined>;
type Tab = "aplikasi" | "sandbox" | "fitur" | "akses" | "pengaturan";

const FILTER: { nilai: FilterAplikasi; label: string }[] = [
  { nilai: "menunggu", label: "Menunggu" },
  { nilai: "aktif", label: "Aktif" },
  { nilai: "ditolak", label: "Ditolak" },
  { nilai: "semua", label: "Semua" },
];

const tabDari = (sp: SP): Tab => (sp.tab === "sandbox" || sp.tab === "fitur" || sp.tab === "akses" || sp.tab === "pengaturan" ? sp.tab : "aplikasi");

/** Panel developer internal (hanya peran developer): pengajuan & aplikasi, akses portal per akun, pengaturan umum. */
export default function HalamanDeveloperApi(props: { searchParams: Promise<SP> }) {
  if (modeMesin()) notFound();
  return (
    <div>
      <KepalaHalaman judul="Developer API" teks="Tinjau pengajuan, atur fitur yang dibagikan, akses portal per akun, dan lisensi mesin self-host." />
      <Suspense fallback={<Kerangka />}>
        <Panel searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

function Kerangka() {
  return (
    <div aria-hidden className="space-y-4">
      <div className="h-11 w-80 max-w-full animate-denyut rounded-xl bg-subtle" />
      <div className="h-80 animate-denyut rounded-[20px] bg-subtle/60" />
    </div>
  );
}

async function Panel({ searchParams }: { searchParams: Promise<SP> }) {
  await requireDeveloper();
  const sp = await searchParams;
  const tab = tabDari(sp);
  const [jumlah, akses, umum] = await Promise.all([hitungAplikasi(), cariAkunAkses(), pengaturanApi()]);
  const TAB: { nilai: Tab; label: string; hitung?: number | string; sorot?: boolean }[] = [
    { nilai: "aplikasi", label: "Aplikasi", hitung: jumlah.menunggu, sorot: jumlah.menunggu > 0 },
    { nilai: "sandbox", label: "Sandbox" },
    { nilai: "fitur", label: "Fitur", hitung: `${umum.fitur.length}/${FITUR_API.length}` },
    { nilai: "akses", label: "Akses pengguna", hitung: akses.jumlahAkses },
    { nilai: "pengaturan", label: "Pengaturan" },
  ];
  return (
    <>
      {/* Tautan yang hanya mengganti parameter URL di halaman yang sama (tab, saring, halaman) memakai prefetch={false}:
          dengan partialPrefetching, App Shell hasil prefetch dipakai tanpa meminta isi dinamis, jadi URL berganti tetapi
          isinya tidak pernah diperbarui (diukur lewat docs/serah-terima-skrip/ukur-navigasi.mjs, DIAG_TAB=1). */}
      <nav aria-label="Bagian Developer API" className={`${kelasSegmen} mb-8`}>
        {TAB.map((t) => {
          const aktif = t.nilai === tab;
          return (
            <Link
              key={t.nilai}
              prefetch={false}
              href={t.nilai === "aplikasi" ? "/admin/developer-api" : `/admin/developer-api?tab=${t.nilai}`}
              aria-current={aktif ? "page" : undefined}
              className={kelasButir(aktif)}
            >
              {t.label}
              {t.hitung !== undefined && (
                <span className={`tabular-nums ${t.sorot ? "text-kunyit-tua" : aktif ? "text-accent" : "text-faint"}`}>
                  {typeof t.hitung === "number" ? t.hitung.toLocaleString("id-ID") : t.hitung}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      {tab === "fitur" ? (
        <Fitur sp={sp} global={umum.fitur} />
      ) : tab === "akses" ? (
        <AksesPengguna awal={akses.daftar} jumlahAwal={akses.jumlahAkses} />
      ) : tab === "pengaturan" ? (
        <Pengaturan />
      ) : tab === "sandbox" ? (
        <Sandbox sp={sp} />
      ) : (
        <Aplikasi sp={sp} jumlah={jumlah} />
      )}
    </>
  );
}

async function Aplikasi({ sp, jumlah }: { sp: SP; jumlah: Record<FilterAplikasi, number> }) {
  const cari = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const filter = FILTER.find((f) => f.nilai === sp.f)?.nilai ?? "menunggu";
  const setelah = Number(sp.setelah);
  const [{ daftar, adaLagi }, umum] = await Promise.all([
    daftarAplikasi({ filter, cari, setelah: Number.isInteger(setelah) && setelah > 0 ? setelah : undefined }),
    pengaturanApi(),
  ]);
  const query = (ubah: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: cari || undefined, f: filter === "menunggu" ? undefined : filter, ...ubah })) if (v) q.set(k, v);
    return q.toString();
  };
  const tautan = (ubah: Record<string, string | undefined>) => {
    const s = query(ubah);
    return s ? `/admin/developer-api?${s}` : "/admin/developer-api";
  };
  const terakhir = daftar.at(-1);
  return (
    <section className="kartu-bagian">
      <div className="flex flex-col gap-3 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Saring aplikasi" className={`${kelasSegmen} self-start`}>
          {FILTER.map((f) => (
            <Link
              key={f.nilai}
              prefetch={false}
              href={tautan({ f: f.nilai === "menunggu" ? undefined : f.nilai })}
              aria-current={filter === f.nilai ? "page" : undefined}
              className={kelasButir(filter === f.nilai)}
            >
              {f.label}
              <span className={`tabular-nums ${filter === f.nilai ? "text-accent" : "text-faint"}`}>{jumlah[f.nilai].toLocaleString("id-ID")}</span>
            </Link>
          ))}
        </nav>
        <div className="w-full lg:w-80">
          <CariLangsung awal={cari} dasar={query({ q: undefined })} placeholder="Cari aplikasi, pemilik, email…" label="Cari aplikasi" />
        </div>
      </div>
      {daftar.length ? (
        <ul data-analitik-privat className="border-t border-line">
          {daftar.map((a) => {
            const aktif = a.status === "disetujui" || a.status === "ditangguhkan";
            const fitur = (aktif ? a.fitur : a.fitur_diminta).map(labelFitur).join(", ") || "-";
            return (
              <li key={a.id}>
                <LinkNiat href={`/admin/developer-api/${a.id}`} className="flex min-h-20 items-center gap-4 border-b border-line py-3">
                  <Avatar nama={a.nama} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="t-lb truncate">{a.nama}</span>
                      <span className={labelNada(NADA_STATUS[a.status])}>{LABEL_STATUS_APLIKASI[a.status]}</span>
                    </span>
                    <span className="t-ik block truncate text-muted">
                      {a.pemilik} · {a.email}
                    </span>
                    <span className="t-im block truncate text-faint">
                      {fitur}
                      {aktif ? ` · ${biayaEfektif(a, umum) === "gratis" ? "Gratis" : "Berbayar"}` : ""}
                    </span>
                  </span>
                  <span className="t-ik hidden shrink-0 text-muted tabular-nums sm:block">{tanggal(a.created_at)}</span>
                  <ChevronRight className="size-5 shrink-0 text-faint" aria-hidden />
                </LinkNiat>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="kosong t-in text-muted">
          {cari ? `Tidak ada aplikasi yang cocok dengan "${cari}".` : filter === "menunggu" ? "Tidak ada pengajuan yang menunggu." : "Belum ada aplikasi di saringan ini."}
        </p>
      )}
      {(adaLagi || sp.setelah) && (
        <div className="flex items-center justify-end gap-2.5 pt-4">
          {sp.setelah && (
            <Link prefetch={false} href={tautan({})} className="btn btn-ghost">
              Ke awal
            </Link>
          )}
          {adaLagi && terakhir && (
            <Link prefetch={false} href={tautan({ setelah: String(terakhir.id) })} className="btn btn-ghost">
              Berikutnya
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

/** Tab Sandbox: pengaturan umum + daftar sandbox (indeks parsial, kursor id, 50 per halaman). */
async function Sandbox({ sp }: { sp: SP }) {
  const cari = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const setelah = Number(sp.setelah);
  const [umum, { daftar, adaLagi, jumlah }, api] = await Promise.all([
    pengaturanSandbox(),
    daftarSandbox({ cari, setelah: Number.isInteger(setelah) && setelah > 0 ? setelah : undefined }),
    pengaturanApi(),
  ]);
  const kini = sekarang();
  const terakhir = daftar.at(-1);
  const tautan = (ubah: Record<string, string | undefined>) => {
    const q = new URLSearchParams({ tab: "sandbox" });
    for (const [k, v] of Object.entries({ q: cari || undefined, ...ubah })) if (v) q.set(k, v);
    return `/admin/developer-api?${q}`;
  };
  return (
    <div className="space-y-5">
      <section>
        <JudulBagian samping judul="Pengaturan sandbox" teks="Sandbox dipakai developer untuk mencoba API tanpa menunggu persetujuan." />
        <div>
        <details className="mb-4">
          <summary data-analitik="Apa itu sandbox" className="t-lk cursor-pointer text-accent select-none">
            Apa itu sandbox
          </summary>
          <p className="t-ik mt-2 text-muted">
            Sandbox = key <code className="font-mono">cg_test_</code> untuk mencoba API dengan WhatsApp asli: langsung aktif tanpa peninjauan, 1 nomor WA, hanya dengan 1 nomor penguji
            terverifikasi. Resource &amp; kunci AI milik developer, jadi tanpa limit AI. Hanya akun yang punya akses portal.
          </p>
        </details>
        <FormPengaturanSandbox aktif={umum.aktif} hari={umum.hari} port={umum.port} />
        </div>
      </section>
      <section>
        <JudulBagian
          judul="Daftar sandbox"
          teks={`${jumlah.toLocaleString("id-ID")} akun memakai sandbox`}
          aksi={
            <form action="/admin/developer-api" className="w-full sm:w-72">
              <input type="hidden" name="tab" value="sandbox" />
              <input name="q" defaultValue={cari} placeholder="Cari email / nama akun" aria-label="Cari sandbox" className="field" />
            </form>
          }
        />
        {daftar.length ? (
          <ul className="border-t border-line">
            {daftar.map((s) => {
              const habis = (s.sandbox_sampai ?? 0) <= kini;
              return (
                <li key={s.id} className="border-b border-line">
                  <details className="group">
                    <summary className="flex min-h-20 cursor-pointer list-none items-center gap-3 py-3">
                      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                      <span className="block min-w-0 sm:flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="t-lb truncate">{s.email}</span>
                          {s.status !== "disetujui" ? (
                            <span className={labelNada(NADA_STATUS[s.status])}>{LABEL_STATUS_APLIKASI[s.status]}</span>
                          ) : habis ? (
                            <span className={labelNada("merah")}>Kedaluwarsa</span>
                          ) : (
                            <span className={labelNada("hijau")}>Aktif</span>
                          )}
                        </span>
                        <span className="t-ik block text-muted">
                          Nomor penguji {s.uji_diverifikasi ? (s.uji_telepon ? samarkanNomor(s.uji_telepon) : "terverifikasi (LID)") : "belum ada"}
                        </span>
                      </span>
                      {/* HP: di bawah email (email tidak terpotong); layar lebar: kolom kanan. */}
                      <span className="t-im mt-1 block text-muted tabular-nums sm:mt-0 sm:text-right">
                        <span className="block">Berlaku s.d. {s.sandbox_sampai ? tanggal(s.sandbox_sampai) : "-"}</span>
                        <span className="block text-faint">{s.terakhir_menyala ? `Mesin menyala ${tanggal(s.terakhir_menyala)} ${jamWib(s.terakhir_menyala)}` : "Mesin belum pernah menyala"}</span>
                      </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-faint transition-transform group-open:rotate-90" aria-hidden />
                    </summary>
                    <div className="max-w-xl space-y-6 pt-2 pb-5">
                      {s.status === "dicabut" ? (
                        <p className="t-ik text-muted">Sandbox ini sudah dicabut permanen.</p>
                      ) : (
                        <>
                          <FormUbahSandbox id={s.id} hari={umum.hari} />
                          <FormStatus id={s.id} status={s.status === "ditangguhkan" ? "ditangguhkan" : "disetujui"} />
                          <FormFiturSandbox id={s.id} khusus={s.fitur_khusus} fitur={s.fitur} global={s.api_fitur ?? api.fitur} />
                        </>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="kosong t-in text-muted">
            {cari ? "Tidak ada sandbox yang cocok." : "Belum ada akun yang membuat sandbox."}
          </p>
        )}
        {(sp.setelah || adaLagi) && (
          <div className="flex items-center justify-end gap-2.5 pt-4">
            {sp.setelah && (
              <Link prefetch={false} href={tautan({})} className="btn btn-ghost">
                Ke awal
              </Link>
            )}
            {adaLagi && terakhir && (
              <Link prefetch={false} href={tautan({ setelah: String(terakhir.id) })} className="btn btn-ghost">
                Berikutnya
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/** Endpoint per fitur dari sumber dokumentasi yang sama dengan /docs/api (murni, dihitung sekali per proses). */
const ENDPOINT_PER_FITUR: Record<string, EndpointRingkas[]> = {};
for (const e of ENDPOINT_DOK) if (e.fitur) (ENDPOINT_PER_FITUR[e.fitur] ??= []).push({ metode: e.metode, jalur: e.jalur });

/**
 * Tab Fitur: lingkup Global (daftar untuk semua akun) atau Per pengguna (daftar khusus satu akun yang menggantikan
 * global). Per pengguna tanpa `u` = pemilih akun; dengan `u` = form centang akun itu.
 */
async function Fitur({ sp, global }: { sp: SP; global: FiturApi[] }) {
  const lingkup = sp.lingkup === "pengguna" ? "pengguna" : "global";
  const uid = Number(sp.u);
  const [khusus, pemakaian, akun, akses] = await Promise.all([
    daftarFiturKhusus(),
    lingkup === "global" ? pemakaianFitur() : Promise.resolve({}),
    lingkup === "pengguna" && Number.isInteger(uid) && uid > 0 ? akunFitur(uid) : Promise.resolve(undefined),
    lingkup === "pengguna" && !sp.u ? cariAkunAkses({ hanyaAkses: true }) : Promise.resolve(null),
  ]);
  let isi: React.ReactNode;
  if (lingkup === "global") {
    isi = <FormFiturGlobal dibagikan={global} pemakaian={pemakaian} endpoint={ENDPOINT_PER_FITUR} />;
  } else if (sp.u) {
    isi = (
      <div className="space-y-3">
        <Link prefetch={false} href="/admin/developer-api?tab=fitur&lingkup=pengguna" className="t-lk inline-flex items-center gap-1.5 text-accent hover:underline">
          <ArrowLeft className="size-4" aria-hidden />
          Semua pengguna
        </Link>
        {akun ? (
          <FormFiturGlobal
            key={akun.id}
            dibagikan={akun.fitur ?? global}
            pemakaian={{}}
            endpoint={ENDPOINT_PER_FITUR}
            pengguna={{ id: akun.id, email: akun.email, nama: akun.nama, akses_api: akun.akses_api, khusus: akun.fitur !== null, global }}
          />
        ) : (
          <p className="kosong t-in text-muted">Akun tidak ditemukan.</p>
        )}
      </div>
    );
  } else {
    // Akun yang diatur khusus dulu, lalu akun dengan akses portal yang belum ada di daftar itu.
    const awal: BarisPenggunaFitur[] = khusus.daftar.map((k) => ({ id: k.id, email: k.email, nama: k.nama, akses_api: true, fitur_khusus: k.fitur.length }));
    const ada = new Set(awal.map((a) => a.id));
    for (const a of akses?.daftar ?? []) {
      if (ada.has(a.id)) {
        const x = awal.find((b) => b.id === a.id)!;
        x.akses_api = a.akses_api;
      } else awal.push({ id: a.id, email: a.email, nama: a.nama, akses_api: a.akses_api, fitur_khusus: a.fitur_khusus });
    }
    isi = <PilihPenggunaFitur awal={awal} total={FITUR_API.length} global={global.length} />;
  }
  return (
    <div className="space-y-5">
      <LingkupFitur lingkup={lingkup} jumlahKhusus={khusus.jumlah} />
      {isi}
    </div>
  );
}

async function Pengaturan() {
  const umum = await pengaturanApi();
  return (
    <section>
      <JudulBagian
        samping
        judul="Pengaturan umum"
        teks={
          <>
            Biaya bawaan untuk semua aplikasi; pengaturan per aplikasi mengalahkannya. Fitur yang dibagikan diatur di tab{" "}
            <Link prefetch={false} href="/admin/developer-api?tab=fitur" className="t-lk text-accent hover:underline">
              Fitur
            </Link>
            .
          </>
        }
      />
      <FormPengaturanApi biaya={umum.biaya} harga={umum.harga} />
    </section>
  );
}
