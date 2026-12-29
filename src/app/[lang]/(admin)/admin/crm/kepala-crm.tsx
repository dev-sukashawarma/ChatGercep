import { type ReactNode, Suspense } from "react";
import Link from "next/link";
import { KepalaHalaman, kelasButir, kelasSegmen } from "@/components/pola";
import { jumlahBelumInbox } from "@/lib/crm-wa";
import { requireStaf } from "@/lib/session";

async function Belum() {
  await requireStaf();
  const n = await jumlahBelumInbox();
  return n > 0 ? (
    <span className="t-lm grid h-5 min-w-5 place-items-center rounded-full bg-sambal px-1.5 text-white tabular-nums" aria-label={`${n} chat belum dibaca`}>
      {n > 99 ? "99+" : n}
    </span>
  ) : null;
}

/** Tab CRM: daftar akun | inbox WhatsApp resmi | sambungan WhatsApp resmi. */
export function TabCrm({ aktif }: { aktif: "akun" | "inbox" | "resmi" }) {
  const tab = [
    { id: "akun", href: "/admin/crm", label: "Daftar akun" },
    { id: "inbox", href: "/admin/crm/inbox", label: "Inbox" },
    { id: "resmi", href: "/admin/crm/resmi", label: "WhatsApp resmi" },
  ] as const;
  return (
    <nav aria-label="Bagian CRM" className={`${kelasSegmen} self-start`}>
      {tab.map((t) => (
        <Link key={t.id} prefetch={false} href={t.href} aria-current={aktif === t.id ? "page" : undefined} data-analitik={`CRM: tab ${t.label}`} className={kelasButir(aktif === t.id)}>
          {t.label}
          {t.id === "inbox" && (
            <Suspense fallback={null}>
              <Belum />
            </Suspense>
          )}
        </Link>
      ))}
    </nav>
  );
}

/** Kepala halaman CRM beserta tabnya. */
export function KepalaCrm({ aktif, children }: { aktif: "akun" | "resmi"; children: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col">
      <KepalaHalaman judul="CRM" teks={children} />
      <div className="-mt-2 flex lg:-mt-3">
        <TabCrm aktif={aktif} />
      </div>
    </div>
  );
}
