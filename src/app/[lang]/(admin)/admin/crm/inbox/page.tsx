import { Suspense } from "react";
import type { Metadata } from "next";
import { dataInbox, resmiTersambung, statusAiCrm } from "@/lib/crm-wa";
import { requireStaf } from "@/lib/session";
import { TabCrm } from "../kepala-crm";
import { Inbox } from "./inbox";

export const metadata: Metadata = { title: "Inbox CRM" };

export default function HalamanInbox(props: PageProps<"/[lang]/admin/crm/inbox">) {
  return (
    <Suspense fallback={<div data-penuh aria-hidden className="h-full animate-denyut bg-santan" />}>
      <Isi searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Isi({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireStaf();
  const n = Number((await searchParams).chat);
  const [awal, tersambung, ai] = await Promise.all([dataInbox(Number.isInteger(n) && n > 0 ? n : null), resmiTersambung(), statusAiCrm()]);
  return <Inbox awal={awal} tersambung={tersambung} pindah={ai?.pindah !== false} cs={ai?.otak ?? null} tab={<TabCrm aktif="inbox" />} />;
}
