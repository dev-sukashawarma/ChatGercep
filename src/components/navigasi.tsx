"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Bell,
  BookOpenText,
  BukuIsi,
  ChatIsi,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Code2,
  CreditCard,
  Ellipsis,
  GerigiIsi,
  House,
  HouseIsi,
  KartuIsi,
  KirimIsi,
  LogOut,
  MessageCircleMore,
  OrangIsi,
  Send,
  Settings2,
  Share2,
  ShieldCheck,
  TriangleAlert,
  UserRound,
  UsersRound,
} from "@/components/ikon";
import { logoutAction } from "@/app/actions";
import Link from "@/components/link";
import type { T } from "@/lib/bahasa";
import type { StatusSesiWa } from "@/lib/types";
import { AJARI, type IdBagian, LABEL_BAGIAN, bukaBagian, diAjari, ingatNomor, turUntuk, useHalamanNomor, useNomorDipilih } from "./bagian-nomor";
import { useBahasa, useJalur, useRouterBahasa } from "./bahasa";
import { BilahBawah, Lembar, LencanaTab, TabBawah, TabLembar } from "./bilah-bawah";
import { GantiBahasa } from "./ganti-bahasa";
import { TUR_DASHBOARD, TUR_NOMOR } from "./isi-tur";
import { Logo, TandaMerek } from "./logo";
import { Hitungan, IsiAkun, kelasAnak, kelasMenu } from "./menu-sisi";
import { TombolTambahNomor } from "./tambah-nomor";
import { TombolTur } from "./tur";
import { useSesiNomor, useWaStatus } from "./wa-status";

export interface ItemNomorNav {
  id: number;
  label: string;
}

export interface PropsNav {
  nomor: ItemNomorNav[];
  /** Nomor yang dipilih (cookie, dibaca server); 0 = belum punya nomor. */
  pilihan: number;
  admin: boolean;
  pengguna: { nama: string; email: string; paket: string };
  /** Tautan portal Developer API: hanya akun yang dipilih developer internal (users.akses_api) di server pusat. */
  developer?: boolean;
}

function teksStatus(s: StatusSesiWa | undefined, t: T): string {
  if (!s) return t("Memeriksa WhatsApp", "Checking WhatsApp");
  if (s === "WORKING") return t("WhatsApp terhubung", "WhatsApp connected");
  if (s === "SCAN_QR_CODE") return t("Menunggu scan QR", "Waiting for QR scan");
  if (s === "STARTING") return t("Menyiapkan", "Starting up");
  if (s === "FAILED") return t("Perlu dimulai ulang", "Needs a restart");
  return t("Belum terhubung", "Not connected");
}
const warnaTitik = (s: StatusSesiWa | undefined): string => (!s ? "bg-line-strong" : s === "WORKING" ? "bg-merek" : s === "SCAN_QR_CODE" || s === "STARTING" ? "bg-kunyit" : "bg-sambal");
const warnaStatus = (s: StatusSesiWa | undefined): string => (!s ? "text-muted" : s === "WORKING" ? "text-accent-hover" : s === "SCAN_QR_CODE" || s === "STARTING" ? "text-warning" : "text-danger");

function StatusNomor({ id }: { id: number }) {
  const { t } = useBahasa();
  const s = useSesiNomor(id)?.status;
  return (
    <span className={`t-im flex min-w-0 items-center gap-1.5 ${warnaStatus(s)}`}>
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${warnaTitik(s)}`} />
      <span className="truncate">{teksStatus(s, t)}</span>
    </span>
  );
}

/** Nomor yang berlaku untuk menu: yang halamannya sedang dibuka, atau yang dipilih. */
function useNomorMenu(nomor: ItemNomorNav[], pilihan: number) {
  const jalur = useJalur();
  const dipilih = useNomorDipilih();
  const terpilih = nomor.some((x) => x.id === dipilih) ? dipilih : pilihan;
  const id = Number(/^\/nomor\/(\d+)/.exec(jalur)?.[1] ?? 0) || terpilih;
  const n = nomor.find((x) => x.id === id);
  // Halaman nomor sendiri yang dibuka lewat tautan ikut menjadi pilihan.
  useEffect(() => {
    if (n && n.id !== terpilih) ingatNomor(n.id);
  }, [n, terpilih]);
  return { jalur, id, n };
}

/** Menu sebuah nomor: di halaman nomor itu cukup mengganti bagian yang tampil, dari halaman lain membuka halamannya. */
function useKeBagian(id: number) {
  const hal = useHalamanNomor();
  return useCallback(
    (bagian: IdBagian) => ({
      href: `/nomor/${id}#${bagian}`,
      onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
        if (hal?.id !== id || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        bukaBagian(bagian);
      },
    }),
    [hal, id],
  );
}

/** Tutup saat menekan di luar atau Escape. */
function useTutupLuar(buka: boolean, tutup: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!buka) return;
    const luar = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest("dialog") && tutup();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && tutup();
    document.addEventListener("pointerdown", luar);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", luar);
      document.removeEventListener("keydown", esc);
    };
  }, [buka, tutup]);
  return ref;
}

/** Daftar nomor di dalam pemilih. Di halaman nomor: pindah ke nomor itu di bagian yang sama; di halaman lain: data dimuat ulang. */
function DaftarNomor({ nomor, aktif, pilih }: { nomor: ItemNomorNav[]; aktif: number; pilih: () => void }) {
  const hal = useHalamanNomor();
  const router = useRouterBahasa();
  return (
    <ul className="space-y-0.5">
      {nomor.map((n) => (
        <li key={n.id}>
          <button
            type="button"
            data-tutup-laci
            data-analitik="Pemilih nomor: ganti"
            aria-pressed={n.id === aktif}
            onClick={() => {
              pilih();
              if (n.id === aktif) return;
              ingatNomor(n.id);
              if (hal) router.push(`/nomor/${n.id}#${hal.aktif}`);
              else router.refresh();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-santan"
          >
            <span className="min-w-0 flex-1">
              <span data-analitik-privat className="t-ln block truncate">
                {n.label}
              </span>
              <StatusNomor id={n.id} />
            </span>
            {n.id === aktif && <Check className="size-[18px] shrink-0 text-accent" aria-hidden />}
          </button>
        </li>
      ))}
    </ul>
  );
}

function PemilihNomor({ nomor, id, n }: { nomor: ItemNomorNav[]; id: number; n: ItemNomorNav | undefined }) {
  const { t } = useBahasa();
  const hal = useHalamanNomor();
  const [buka, setBuka] = useState(false);
  const tutup = useCallback(() => setBuka(false), []);
  const ref = useTutupLuar(buka, tutup);
  const idPanel = useId();
  return (
    <div ref={ref} className="relative" data-tur="nav-nomor">
      <button type="button" aria-expanded={buka} aria-controls={idPanel} onClick={() => setBuka(!buka)} data-analitik="Pemilih nomor" className="flex h-14 w-full items-center gap-2.5 rounded-xl border-[1.5px] border-line bg-surface px-3 text-left">
        <span className="min-w-0 flex-1">
          {/* Nomor milik pengguna lain (dibuka staf) tidak ada di daftar: namanya dari halaman yang sedang terbuka. */}
          <span data-analitik-privat className="t-ln block truncate">
            {n?.label ?? (hal?.id === id ? hal.nama : t("Nomor", "Number"))}
          </span>
          <StatusNomor id={id} />
        </span>
        <ChevronDown className={`size-4 shrink-0 text-faint transition-transform ${buka ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {buka && (
        <div id={idPanel} className="absolute inset-x-0 top-full z-20 mt-1.5 animate-masuk rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          <div className="max-h-[46vh] overflow-y-auto">
            <DaftarNomor nomor={nomor} aktif={id} pilih={tutup} />
          </div>
          <div className="mt-1 border-t border-line pt-1.5">
            <TombolTambahNomor varian="nav" />
          </div>
        </div>
      )}
    </div>
  );
}

function ItemMenu({ href, aktif, ikon, isi, children, ...props }: { href: string; aktif: boolean; ikon: ReactNode; /** Ikon versi terisi selama menunya dibuka. */ isi?: ReactNode; children: ReactNode; onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void } & Record<`data-${string}`, string | undefined>) {
  return (
    <Link href={href} aria-current={aktif ? "page" : undefined} className={kelasMenu(aktif)} {...props}>
      {aktif && isi ? isi : ikon}
      {children}
    </Link>
  );
}

/** Chat pelanggan yang menunggu jawaban di satu nomor (ikut di polling status, lihat lib/menunggu.ts). */
const useMenunggu = (id: number): number => useWaStatus().data?.menunggu?.[id] ?? 0;
const batasi = (n: number): string => (n > 50 ? "50+" : String(n));

/** Tur halaman yang sedang dibuka (halaman nomor punya tur sendiri). */
const turHalaman = (jalur: string) => (jalur.startsWith("/nomor/") ? { nama: "nomor", langkah: TUR_NOMOR } : { nama: "dashboard", langkah: TUR_DASHBOARD });

/** AI yang tidak terjangkau ditulis di sidebar supaya terlihat dari halaman mana pun; dalam keadaan biasa tidak tampil. */
function PeringatanLayanan() {
  const { data } = useWaStatus();
  const { t } = useBahasa();
  if (!data || data.ai) return null;
  return (
    <p role="status" className="t-lk mb-1 flex items-center gap-2.5 rounded-xl bg-danger-soft px-3 py-2.5 text-danger">
      <TriangleAlert className="size-4 shrink-0" aria-hidden /> {t("AI tidak terjangkau", "AI unreachable")}
    </p>
  );
}

/** Isi menu akun: notifikasi, akun, dan halaman yang jarang dibuka. */
function IsiMenuAkun({ pengguna, admin, developer, tutup }: { pengguna: PropsNav["pengguna"]; admin: boolean; developer: boolean; tutup?: () => void }) {
  const { t } = useBahasa();
  const jalur = useJalur();
  const notif = useWaStatus().data?.notif ?? 0;
  return (
    <div onClick={(e) => (e.target as HTMLElement).closest("a") && tutup?.()}>
      <p data-analitik-privat className="t-ik truncate px-3 pt-1.5 pb-2 text-muted">
        {pengguna.email}
      </p>
      <ItemMenu href="/notifikasi" aktif={jalur === "/notifikasi"} ikon={<Bell aria-hidden />}>
        {t("Notifikasi", "Notifications")}
        {notif > 0 && <Hitungan label={t(`${notif} belum dibaca`, `${notif} unread`)}>{notif > 99 ? "99+" : notif}</Hitungan>}
      </ItemMenu>
      <ItemMenu href="/akun" aktif={jalur === "/akun"} ikon={<UserRound aria-hidden />} data-analitik="Akun saya">
        {t("Akun saya", "My account")}
      </ItemMenu>
      <ItemMenu href="/afiliasi" aktif={jalur === "/afiliasi"} ikon={<Share2 aria-hidden />}>
        {t("Afiliasi", "Affiliate")}
      </ItemMenu>
      {developer && (
        <ItemMenu href="/developer" aktif={jalur.startsWith("/developer")} ikon={<Code2 aria-hidden />}>
          Developer API
        </ItemMenu>
      )}
      {admin && (
        <ItemMenu href="/admin" aktif={false} ikon={<ShieldCheck aria-hidden />}>
          {t("Panel admin", "Admin panel")}
        </ItemMenu>
      )}
      <div className="mt-1 flex items-center border-t border-line pt-1">
        <form action={logoutAction} className="min-w-0 flex-1">
          <button type="submit" className={kelasMenu(false)}>
            <LogOut aria-hidden /> {t("Keluar", "Sign out")}
          </button>
        </form>
        <GantiBahasa className="h-11 shrink-0" />
      </div>
    </div>
  );
}

function BarisAkun({ pengguna, admin, developer }: { pengguna: PropsNav["pengguna"]; admin: boolean; developer: boolean }) {
  const { t } = useBahasa();
  const [buka, setBuka] = useState(false);
  const tutup = useCallback(() => setBuka(false), []);
  const ref = useTutupLuar(buka, tutup);
  const notif = useWaStatus().data?.notif ?? 0;
  return (
    <div ref={ref} className="relative">
      {buka && (
        <div className="absolute inset-x-0 bottom-full z-20 mb-1.5 animate-masuk rounded-2xl border border-line bg-surface p-1.5 shadow-pop">
          <IsiMenuAkun pengguna={pengguna} admin={admin} developer={developer} tutup={tutup} />
        </div>
      )}
      <button
        type="button"
        aria-expanded={buka}
        onClick={() => setBuka(!buka)}
        data-analitik="Menu akun"
        data-analitik-privat
        aria-label={notif > 0 ? t(`Menu akun, ${notif} notifikasi baru`, `Account menu, ${notif} new notifications`) : undefined}
        className="relative flex h-14 w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-[#f8eedb] pendek:h-12"
      >
        <IsiAkun nama={pengguna.nama} ket={pengguna.paket} />
        {/* Titik merah hanya selama ada notifikasi yang belum dibaca. */}
        {notif > 0 && <span aria-hidden className="absolute top-2 left-9 size-3 rounded-full bg-sambal ring-2 ring-santan" />}
        <ChevronRight className={`size-4 shrink-0 text-faint transition-transform ${buka ? "-rotate-90" : ""}`} aria-hidden />
      </button>
    </div>
  );
}

export function NavUtama({ nomor, pilihan, admin, pengguna, developer = false }: PropsNav) {
  const { b, t } = useBahasa();
  const { jalur, id, n } = useNomorMenu(nomor, pilihan);
  const hal = useHalamanNomor();
  const ke = useKeBagian(id);
  const menunggu = useMenunggu(id);
  const aktif = hal?.id === id ? hal.aktif : undefined;
  const tur = turHalaman(jalur);
  return (
    <div className="flex flex-1 flex-col gap-4 px-4 pb-4 pendek:gap-2 pendek:pb-2">
      {id ? (
        <PemilihNomor nomor={nomor} id={id} n={n} />
      ) : (
        <span data-tur="nav-nomor" className="block">
          <TombolTambahNomor varian="nav" />
        </span>
      )}
      <div className="space-y-0.5">
        <ItemMenu href="/dashboard" aktif={jalur === "/dashboard"} ikon={<House aria-hidden />} isi={<HouseIsi aria-hidden />}>
          {t("Beranda", "Overview")}
        </ItemMenu>
        {!!id && (
          <>
            {(!aktif || hal?.ada.includes("percakapan")) && (
              <ItemMenu {...ke("percakapan")} aktif={aktif === "percakapan"} ikon={<MessageCircleMore aria-hidden />} isi={<ChatIsi aria-hidden />} data-tur-tab={turUntuk(["percakapan"])}>
                {LABEL_BAGIAN.percakapan[b]}
                {menunggu > 0 && <Hitungan label={t(`${batasi(menunggu)} chat menunggu jawaban`, `${batasi(menunggu)} chats waiting for a reply`)}>{batasi(menunggu)}</Hitungan>}
              </ItemMenu>
            )}
            <ItemMenu {...ke("pelanggan")} aktif={aktif === "pelanggan"} ikon={<UsersRound aria-hidden />} isi={<OrangIsi aria-hidden />} data-tur-tab={turUntuk(["pelanggan"])}>
              {LABEL_BAGIAN.pelanggan[b]}
            </ItemMenu>
            <ItemMenu {...ke("knowledge")} aktif={diAjari(aktif)} ikon={<BookOpenText aria-hidden />} isi={<BukuIsi aria-hidden />} data-tur-tab={turUntuk([...AJARI, "uji-bot"])}>
              {t("Ajari AI", "Teach the AI")}
            </ItemMenu>
            {diAjari(aktif) &&
              AJARI.filter((x) => !hal || hal.ada.includes(x)).map((x) => (
                <Link key={x} {...ke(x)} aria-current={aktif === x ? "page" : undefined} data-tur-tab={turUntuk([x])} data-analitik={`Bagian: ${LABEL_BAGIAN[x].id}`} className={kelasAnak(aktif === x || (x === "knowledge" && aktif === "uji-bot"))}>
                  {LABEL_BAGIAN[x][b]}
                </Link>
              ))}
            <ItemMenu {...ke("followup")} aktif={aktif === "followup"} ikon={<Send aria-hidden />} isi={<KirimIsi aria-hidden />}>
              Follow-up
            </ItemMenu>
          </>
        )}
      </div>
      <div className="mt-auto space-y-0.5">
        <PeringatanLayanan />
        <ItemMenu href="/langganan" aktif={jalur === "/langganan" || jalur.startsWith("/langganan/")} ikon={<CreditCard aria-hidden />} isi={<KartuIsi aria-hidden />} data-tur="nav-langganan">
          {t("Langganan", "Subscription")}
        </ItemMenu>
        {!!id && (
          <ItemMenu {...ke("koneksi")} aktif={aktif === "koneksi"} ikon={<Settings2 aria-hidden />} isi={<GerigiIsi aria-hidden />} data-tur-tab={turUntuk(["koneksi"])}>
            {LABEL_BAGIAN.koneksi[b]}
          </ItemMenu>
        )}
        {/* Bantuan: tur halaman yang sedang dibuka (halaman nomor punya tur sendiri). */}
        <span data-tur="nav-panduan" className="block">
          <TombolTur nama={tur.nama} langkah={tur.langkah} className={kelasMenu(false)}>
            <CircleHelp aria-hidden /> {t("Bantuan", "Help")}
          </TombolTur>
        </span>
        <div className="pt-2 pendek:pt-0.5">
          <BarisAkun pengguna={pengguna} admin={admin} developer={developer} />
        </div>
      </div>
    </div>
  );
}

/** Kiri bilah atas HP: nomor yang sedang dipakai (ketuk untuk mengganti), atau logo bila belum ada nomor. */
export function AtasHp({ nomor, pilihan }: Pick<PropsNav, "nomor" | "pilihan">) {
  const { t } = useBahasa();
  const { id, n } = useNomorMenu(nomor, pilihan);
  const hal = useHalamanNomor();
  const [buka, setBuka] = useState(false);
  const tutup = useCallback(() => setBuka(false), []);
  if (!id)
    return (
      <Link href="/dashboard" className="inline-flex rounded-lg" data-tur="nav-nomor">
        <Logo />
      </Link>
    );
  return (
    <>
      <button type="button" data-tur="nav-nomor" aria-haspopup="dialog" aria-expanded={buka} onClick={() => setBuka(true)} className="flex h-12 max-w-full items-center gap-2.5 rounded-xl pr-2 text-left">
        <TandaMerek className="size-[30px]" />
        <span className="min-w-0">
          <span data-analitik-privat className="t-ln flex items-center gap-1">
            <span className="truncate">{n?.label ?? (hal?.id === id ? hal.nama : t("Nomor", "Number"))}</span>
            <ChevronDown className="size-4 shrink-0 text-faint" aria-hidden />
          </span>
          <StatusNomor id={id} />
        </span>
      </button>
      {buka && (
        <Lembar judul={t("Nomor WhatsApp", "WhatsApp numbers")} tutup={tutup}>
          <DaftarNomor nomor={nomor} aktif={id} pilih={tutup} />
          <div className="px-1 pt-3">
            <TombolTambahNomor varian="nav" />
          </div>
        </Lembar>
      )}
    </>
  );
}

/** Menu bawah HP: empat menu utama yang sama dengan sidebar, sisanya di lembar "Lainnya". */
export function NavBawah({ nomor, pilihan, admin, pengguna, developer = false }: PropsNav) {
  const { b, t } = useBahasa();
  const { jalur, id } = useNomorMenu(nomor, pilihan);
  const hal = useHalamanNomor();
  const ke = useKeBagian(id);
  const menunggu = useMenunggu(id);
  const notif = useWaStatus().data?.notif ?? 0;
  const aktif = hal?.id === id ? hal.aktif : undefined;
  const tur = turHalaman(jalur);
  const U = "size-[22px]";
  return (
    <BilahBawah label={t("Menu utama", "Main menu")}>
      <TabBawah href="/dashboard" label={t("Beranda", "Overview")} aktif={jalur === "/dashboard"} ikon={jalur === "/dashboard" ? <HouseIsi className={U} aria-hidden /> : <House className={U} aria-hidden />} />
      {id ? (
        <>
          {(!aktif || hal?.ada.includes("percakapan")) && (
            <TabBawah
              {...ke("percakapan")}
              label={LABEL_BAGIAN.percakapan[b]}
              turTab={turUntuk(["percakapan"])}
              aktif={aktif === "percakapan"}
              ikon={aktif === "percakapan" ? <ChatIsi className={U} aria-hidden /> : <MessageCircleMore className={U} aria-hidden />}
              lencana={menunggu > 0 && <LencanaTab>{batasi(menunggu)}</LencanaTab>}
            />
          )}
          <TabBawah {...ke("pelanggan")} label={LABEL_BAGIAN.pelanggan[b]} turTab={turUntuk(["pelanggan"])} aktif={aktif === "pelanggan"} ikon={aktif === "pelanggan" ? <OrangIsi className={U} aria-hidden /> : <UsersRound className={U} aria-hidden />} />
          <TabBawah {...ke("knowledge")} label={t("Ajari AI", "Teach AI")} turTab={turUntuk([...AJARI, "uji-bot"])} aktif={diAjari(aktif)} ikon={diAjari(aktif) ? <BukuIsi className={U} aria-hidden /> : <BookOpenText className={U} aria-hidden />} />
        </>
      ) : (
        <TabBawah href="/langganan" label={t("Langganan", "Plan")} aktif={jalur.startsWith("/langganan")} ikon={<CreditCard className={U} aria-hidden />} />
      )}
      <TabLembar
        label={t("Lainnya", "More")}
        judul={t("Menu lainnya", "More")}
        aktif={aktif === "followup" || aktif === "koneksi" || /^\/(akun|afiliasi|developer|langganan|notifikasi)/.test(jalur)}
        turTab={["nav-langganan", "nav-panduan", turUntuk(["koneksi"])].join(" ")}
        ikon={<Ellipsis className={U} aria-hidden />}
        lencana={notif > 0 && <LencanaTab>{notif > 99 ? "99+" : notif}</LencanaTab>}
      >
        {!!id && (
          <>
            <ItemMenu {...ke("followup")} aktif={aktif === "followup"} ikon={<Send aria-hidden />}>
              Follow-up
            </ItemMenu>
            <ItemMenu {...ke("koneksi")} aktif={aktif === "koneksi"} ikon={<Settings2 aria-hidden />}>
              {LABEL_BAGIAN.koneksi[b]}
            </ItemMenu>
          </>
        )}
        <ItemMenu href="/langganan" aktif={jalur.startsWith("/langganan")} ikon={<CreditCard aria-hidden />}>
          {t("Langganan", "Subscription")}
        </ItemMenu>
        <span data-tutup-laci className="block">
          <TombolTur nama={tur.nama} langkah={tur.langkah} className={kelasMenu(false)}>
            <CircleHelp aria-hidden /> {t("Bantuan", "Help")}
          </TombolTur>
        </span>
        <PeringatanLayanan />
        <div className="mt-2 border-t border-line pt-3">
          <div data-analitik-privat className="flex items-center gap-3 px-3">
            <IsiAkun nama={pengguna.nama} ket={pengguna.paket} />
          </div>
          <IsiMenuAkun pengguna={pengguna} admin={admin} developer={developer} />
        </div>
      </TabLembar>
    </BilahBawah>
  );
}

/** Kerangka bilah bawah selagi data menu dimuat (tinggi sama, tanpa lompatan tata letak). */
export function NavBawahKerangka() {
  return <div aria-hidden className="fixed inset-x-0 bottom-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-line bg-surface lg:hidden" />;
}

/** Kerangka daftar selagi data sidebar dimuat. */
export function NavKerangka() {
  return (
    <div aria-hidden className="px-4">
      <div className="h-14 animate-denyut rounded-xl border-[1.5px] border-line bg-surface" />
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="mx-3 mt-7 h-4 w-32 animate-denyut rounded bg-line" />
      ))}
    </div>
  );
}
