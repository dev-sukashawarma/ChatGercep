import { CheckCheck } from "lucide-react";
import type { T } from "@/lib/bahasa";

/**
 * Inti landing: satu percakapan WhatsApp yang sama dari iklan sampai order ulang. Kiri = apa yang dikerjakan ChatGerCep di
 * tahap itu, kanan = chat-nya. Statis (tanpa JS). Semua tahap ada fiturnya: balasan AI, Katalog Pintar, follow-up prospek
 * (paling banyak 3 pesan), dan pengingat order ulang.
 */
interface Bubble {
  ai?: boolean;
  teks: string;
  jam: string;
  produk?: { nama: string; harga: string };
}
interface Tahap {
  waktu: string;
  judul: string;
  teks: string;
  chat: Bubble[];
}

const tahap = (t: T): Tahap[] => [
  {
    waktu: t("Senin, dari iklan", "Monday, from an ad"),
    judul: t("Balas duluan, sebelum pindah toko", "Reply first, before they move on"),
    teks: t(
      "Calon pembeli sering chat ke beberapa toko sekaligus, dan yang balas duluan yang dapat. Robot langsung menyambut, menjawab harga dan stok, lalu menggali kebutuhannya.",
      "Buyers often message several shops at once, and the first to reply wins. The robot greets them right away, answers price and stock questions, and finds out what they need.",
    ),
    chat: [
      { teks: t("Kak, serum yang di iklan masih ada?", "Hi, is the serum from your ad still available?"), jam: "21.14" },
      { ai: true, teks: t("Masih ready, kak. Vitamin C Serum 30 ml Rp129.000. Kulitnya cenderung kering atau berminyak?", "Yes, it's in stock! Vitamin C Serum 30 ml is $9. Is your skin more dry or oily?"), jam: "21.14" },
    ],
  },
  {
    waktu: t("Dua menit kemudian", "Two minutes later"),
    judul: t("Jangan berhenti di “harganya segini”", "Don't stop at “here's the price”"),
    teks: t(
      "Robot menawarkan yang paling cocok, mengirim foto, brosur, sampai video, dan menjawab “kok mahal” memakai alasan yang Anda tulis sendiri: isi paket, kualitas, bonus, atau garansi.",
      "The robot offers the best fit, sends photos, brochures, and videos, and answers “too expensive” with the reasons you wrote yourself: what's included, quality, bonuses, or warranty.",
    ),
    chat: [
      { teks: t("Berminyak, gampang jerawatan", "Oily, and I break out easily"), jam: "21.16" },
      { ai: true, teks: t("Kalau begitu lebih pas paket ini, kak. Sudah termasuk serum tadi.", "Then this set suits you better. It includes that serum too."), jam: "21.16", produk: { nama: "Acne Care Set", harga: t("Rp219.000", "$15") } },
      { teks: t("Agak mahal ya kak", "Hmm, a bit pricey"), jam: "21.18" },
      { ai: true, teks: t("Wajar kak nanya gitu. Isinya 3 produk dan serum Rp129.000 tadi sudah termasuk, jadi lebih hemat daripada beli satuan.", "Fair question! You get 3 products, and the $9 serum is already included, so it's cheaper than buying them one by one."), jam: "21.18" },
    ],
  },
  {
    waktu: t("Selasa, ia belum membalas", "Tuesday, still no reply"),
    judul: t("Kejar yang bilang “nanti dulu”", "Chase the “maybe later”"),
    teks: t(
      "Yang bilang “nanti” biasanya tidak pernah ditanya lagi, padahal tinggal didorong sedikit. Robot menyapa sesuai obrolannya, paling banyak tiga kali, dan berhenti begitu dibalas.",
      "People who say “later” rarely hear from the shop again, when all they needed was a nudge. The robot follows up based on the conversation, three times at most, and stops as soon as they reply.",
    ),
    chat: [
      { ai: true, teks: t("Kak Dita, Acne Care Set kemarin jadi diambil? Bisa bayar di tempat juga.", "Hi Dita, still want the Acne Care Set? You can pay on delivery too."), jam: "10.02" },
      { teks: t("Oh iya lupa. Jadi kak, COD ya", "Oh right, I forgot. Yes please, cash on delivery"), jam: "10.05" },
    ],
  },
  {
    waktu: t("Lima minggu kemudian", "Five weeks later"),
    judul: t("Ajak yang sudah beli, beli lagi", "Get past buyers to buy again"),
    teks: t(
      "Pelanggan lama lebih mudah diajak beli daripada orang baru. Robot mengingatkan saat waktunya order ulang, tanpa Anda mencatat satu per satu.",
      "Past customers are easier to sell to than strangers. The robot reminds them when it's time to reorder, so you don't have to keep a list.",
    ),
    chat: [
      { ai: true, teks: t("Kak Dita, serumnya biasanya habis minggu ini. Mau dikirim lagi ke alamat yang sama?", "Hi Dita, your serum usually runs out about now. Shall we send another to the same address?"), jam: "09.30" },
      { teks: t("Boleh kak, dua ya sekalian", "Sure, make it two"), jam: "09.41" },
    ],
  },
];

function Gelembung({ b }: { b: Bubble }) {
  return (
    <div className={`flex ${b.ai ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-snug sm:max-w-[80%] ${b.ai ? "rounded-tr-md bg-[#0b5c4b] text-white" : "rounded-tl-md bg-white/[0.09] text-ink-fg"}`}>
        {b.teks}
        {b.produk && (
          <span className="mt-2 flex items-center gap-3 rounded-xl bg-black/20 p-2.5">
            {/* Botol serum + tube: foto produk tiruan. */}
            <svg viewBox="0 0 44 44" aria-hidden className="size-11 shrink-0 rounded-lg bg-[#d9f7ea]">
              <path d="M12 9h6v5h-6z" fill="#065f46" />
              <rect x="9" y="14" width="12" height="22" rx="3" fill="#12b981" />
              <rect x="9" y="21" width="12" height="8" fill="#fff" fillOpacity=".85" />
              <path d="M25 12h11l-1.5 19h-8z" fill="#0e9f6e" />
              <rect x="26" y="31" width="9" height="5" rx="1" fill="#065f46" />
            </svg>
            <span>
              <b className="block text-[13.5px] font-bold">{b.produk.nama}</b>
              <span className="text-[13px] text-white/80 tabular-nums">{b.produk.harga}</span>
            </span>
          </span>
        )}
        <span className={`mt-1 flex items-center justify-end gap-1 text-[11px] tabular-nums ${b.ai ? "text-white/70" : "text-ink-muted"}`}>
          {b.jam}
          {b.ai && <CheckCheck className="size-3.5 text-[#7fd6ff]" aria-hidden />}
        </span>
      </div>
    </div>
  );
}

export function PerjalananChat({ t }: { t: T }) {
  const daftar = tahap(t);
  return (
    <ol className="mt-12 lg:mt-14">
      {daftar.map((x, i) => (
        <li key={x.judul} className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16">
          <div className={`pb-5 lg:pb-0 ${i ? "pt-10 lg:border-t lg:border-line lg:pt-10" : "lg:pt-10"}`}>
            <h3 className="text-[22px] leading-tight font-extrabold tracking-tight sm:text-[26px]">{x.judul}</h3>
            <p className="mt-2.5 max-w-[46ch] text-[15.5px] leading-relaxed text-muted">{x.teks}</p>
          </div>
          {/* Desktop: keempat potongan menyambung menjadi satu layar chat. */}
          <div className={`bg-ink px-4 py-6 max-lg:rounded-3xl sm:px-7 lg:py-9 ${i === 0 ? "lg:rounded-t-[32px]" : ""} ${i === daftar.length - 1 ? "lg:rounded-b-[32px]" : ""}`}>
            <p className="mb-4 text-center text-[12.5px] font-semibold text-ink-muted">{x.waktu}</p>
            <div className="space-y-2.5">
              {x.chat.map((b) => (
                <Gelembung key={b.teks} b={b} />
              ))}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
