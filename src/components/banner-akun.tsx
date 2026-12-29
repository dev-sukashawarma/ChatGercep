import Link from "@/components/link";
import { Pemberitahuan } from "@/components/pola";
import { AlertTriangle, CreditCard, MessageCircle, ShieldCheck } from "@/components/ikon";
import { aturan } from "@/lib/aturan";
import { db, sekarang } from "@/lib/db";
import { teksHalaman } from "@/lib/bahasa-halaman";
import { angka, tanggal, uang } from "@/lib/format";
import { tautanChatCs } from "@/lib/followup";
import { aturanPercobaan, hakAkunSekali, sisaKuotaAi } from "@/lib/langganan";
import { teksTrial } from "@/lib/percobaan-def";
import { requireUser } from "@/lib/session";
import { MASA_ID, MASA_EN_ADJ } from "@/lib/jaminan-def";
import { nomorMilik } from "@/lib/numbers";
import { staf } from "@/lib/peran";
import { gagalBayarTerakhir } from "@/lib/sapa-bayar";

/** Nomor milik pengguna yang belum punya base knowledge berisi (satu query, lewat documents_number_idx). */
async function nomorTanpaKnowledge(userId: number): Promise<{ id: number; label: string }[]> {
  const sql = await db();
  return sql<{ id: number; label: string }[]>`
    SELECT n.id, n.label FROM numbers n
     WHERE n.user_id = ${userId} AND NOT EXISTS (
       SELECT 1 FROM documents d WHERE d.number_id = n.id AND d.jumlah_karakter > 0
     )
     ORDER BY n.id`;
}

/**
 * Peringatan wajib di paling atas semua halaman workspace selama ada nomor tanpa base knowledge berisi.
 * Dibaca di dalam Suspense: rangka tetap statis.
 */
export async function BannerAkun() {
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const kosong = await nomorTanpaKnowledge(user.id);
  if (!kosong.length) return null;
  const { t } = await teksHalaman();

  return (
    <div className="mb-6">
      <Pemberitahuan
        role="alert"
        jenis="merah"
        ikon={<AlertTriangle aria-hidden />}
        judul={t("Peringatan: AI belum siap membalas pelanggan", "Warning: AI is not ready to reply to customers")}
        teks={
          <>
            {kosong.length === 1
              ? t(`Nomor ${kosong[0].label} belum memiliki Informasi Usaha.`, `Number ${kosong[0].label} does not have Business Info yet.`)
              : t(`${kosong.length} nomor WhatsApp Anda belum memiliki Informasi Usaha.`, `${kosong.length} of your WhatsApp numbers do not have Business Info yet.`)}{" "}
            {t(
              "Isi Informasi Usaha agar AI tahu fakta usaha Anda yang benar. Sampai diisi, pesan pelanggan tetap tercatat tetapi AI tidak membalas.",
              "Add Business Info so the AI knows the correct facts about your business. Until then, customer messages are recorded but the AI will not reply.",
            )}
          </>
        }
        aksi={
          <Link href={`/nomor/${kosong[0].id}#knowledge`} data-analitik="Banner: isi knowledge" className="btn btn-primary btn-kecil">
            {t("Isi Informasi Usaha sekarang", "Add Business Info now")}
          </Link>
        }
      />
    </div>
  );
}

/**
 * Kuota balasan AI hampir/sudah habis (ambang dari aturan admin), dengan tombol ke halaman Langganan. Hanya dipasang di
 * Ringkasan dan Akun saya: di halaman Langganan sendiri tombolnya tidak berguna (kuotanya sudah tampil di sana).
 */
export async function BannerKuota({ denganGagalBayar = false }: { /** Halamannya juga memasang BannerGagalBayar: ajakan "pilih paket" di sini diam bila yang itu tampil. */ denganGagalBayar?: boolean } = {}) {
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const ambang = await aturan("peringatan_kuota_persen");
  const [hak, sisa] = await Promise.all([hakAkunSekali(user), sisaKuotaAi(user.id)]);
  if (hak.sampai === null && hak.balasan === 0) {
    if (denganGagalBayar && (await gagalBayarTerakhir(user.id))) return null;
    // Tanpa free trial: belum (atau tidak lagi) berlangganan. Ajakan tenang, bukan peringatan merah.
    const { t } = await teksHalaman();
    return (
      <Pemberitahuan
        jenis="hijau"
        ikon={<ShieldCheck aria-hidden />}
        judul={t("AI belum membalas pelanggan", "The AI isn't replying to customers yet")}
        teks={
          hak.percobaanDitolak
            ? t(
                `Nomor WhatsApp ini sudah pernah memakai free trial di akun lain. Pilih paket supaya AI mulai membalas. Pembayaran pertama lewat GoPay, ShopeePay, atau QRIS dilindungi jaminan uang kembali ${MASA_ID}.`,
                `This WhatsApp number has already used a free trial on another account. Pick a plan so the AI starts replying. A first payment with GoPay, ShopeePay, or QRIS is covered by a ${MASA_EN_ADJ} money-back guarantee.`,
              )
            : t(
                `Coba dulu lewat "Coba tanya AI", lalu pilih paket supaya AI mulai membalas. Pembayaran pertama lewat GoPay, ShopeePay, atau QRIS dilindungi jaminan uang kembali ${MASA_ID}.`,
                `Use “Try the AI” first, then pick a plan so the AI starts replying. A first payment with GoPay, ShopeePay, or QRIS is covered by a ${MASA_EN_ADJ} money-back guarantee.`,
              )
        }
        aksi={
          <Link href="/langganan" data-analitik="Banner: pilih paket" className="btn btn-primary btn-kecil">
            {t("Pilih paket", "Choose a plan")}
          </Link>
        }
      />
    );
  }
  if (hak.percobaanBelumMulai) {
    // Free trial menunggu nomor pertama tersambung: ajakan menyambungkan nomor, bukan peringatan.
    const [{ b, t }, p, nomor] = await Promise.all([teksHalaman(), aturanPercobaan(), nomorMilik(user.id)]);
    return (
      <Pemberitahuan
        jenis="hijau"
        ikon={<ShieldCheck aria-hidden />}
        judul={t(`Free trial siap: ${teksTrial(p)}`, `Free trial ready: ${teksTrial(p, b)}`)}
        teks={t(
          "Scan QR untuk menyambungkan nomor WhatsApp usaha Anda dan isi Informasi Usaha. Begitu tersambung, AI langsung membalas pelanggan sungguhan.",
          "Scan the QR code to connect your business WhatsApp number and add your Business Info. Once connected, the AI starts replying to real customers right away.",
        )}
        aksi={
          nomor[0] && (
            <Link href={`/nomor/${nomor[0].id}`} data-analitik="Banner: mulai trial" className="btn btn-primary btn-kecil">
              {t("Sambungkan nomor", "Connect a number")}
            </Link>
          )
        }
      />
    );
  }
  if (!hak.balasan || sisa === null) return null;
  // Free trial: diingatkan juga menjelang masa berlakunya habis (<= 2 hari) dan setelah lewat.
  const sisaHari = hak.percobaanSampai === null ? null : Math.ceil((hak.percobaanSampai - sekarang()) / 86400);
  const masaHampir = !hak.percobaanBerakhir && sisaHari !== null && sisaHari <= 2;
  const kuotaTipis = ambang > 0 && (sisa / hak.balasan) * 100 <= ambang;
  if (!hak.percobaanBerakhir && !masaHampir && !kuotaTipis) return null;
  const { b, t } = await teksHalaman();
  const pilihPaket = t(
    "Pesan pelanggan tetap masuk, tapi tidak dijawab AI. Pilih paket untuk melanjutkan.",
    "Customer messages still come in, but the AI won't answer them. Choose a plan to continue.",
  );

  const [judul, isi] = hak.percobaanBerakhir
    ? [
        t(
          `Masa percobaan gratis berakhir ${tanggal(hak.percobaanSampai!, b)}: AI berhenti membalas`,
          `Your free trial ended on ${tanggal(hak.percobaanSampai!, b)}: the AI has stopped replying`,
        ),
        pilihPaket,
      ]
    : sisa === 0
      ? [
          t(
            `Kuota ${hak.percobaan ? "percobaan" : "balasan AI"} habis: AI berhenti membalas`,
            `Your ${hak.percobaan ? "trial quota" : "AI reply quota"} is used up: the AI has stopped replying`,
          ),
          hak.percobaan
            ? pilihPaket
            : t(
                "Pesan pelanggan tetap masuk, tapi tidak dijawab AI sampai paket diperpanjang.",
                "Customer messages still come in, but the AI won't answer them until your plan is renewed.",
              ),
        ]
      : masaHampir
        ? [
            t(
              `Masa percobaan gratis berakhir ${tanggal(hak.percobaanSampai!, b)} (${sisaHari! <= 0 ? "hari ini" : `${sisaHari} hari lagi`})`,
              `Your free trial ends on ${tanggal(hak.percobaanSampai!, b)} (${sisaHari! <= 0 ? "today" : sisaHari === 1 ? "in 1 day" : `in ${sisaHari} days`})`,
            ),
            t(
              `Sisa ${angka(sisa, b)} balasan AI percobaan. Pilih paket supaya AI tetap membalas setelah masa percobaan berakhir.`,
              `${angka(sisa, b)} trial AI ${sisa === 1 ? "reply" : "replies"} left. Choose a plan so the AI keeps replying after your trial ends.`,
            ),
          ]
        : [
            t(
              `Kuota ${hak.percobaan ? "percobaan" : "balasan AI"} tinggal ${angka(sisa, b)} dari ${angka(hak.balasan, b)} balasan`,
              `Only ${angka(sisa, b)} of ${angka(hak.balasan, b)} ${hak.percobaan ? "trial" : "AI"} replies left`,
            ),
            hak.percobaan
              ? t(
                  "Pilih paket sebelum kuota percobaan habis supaya AI tidak berhenti di tengah jalan.",
                  "Choose a plan before your trial quota runs out so the AI doesn't stop mid-conversation.",
                )
              : t("Perpanjang atau naikkan paket supaya AI tidak berhenti di tengah jalan.", "Renew or upgrade your plan so the AI doesn't stop mid-conversation."),
          ];

  // Akun gratis yang AI-nya sudah berhenti: tombol chat CS di WhatsApp dengan kode akun (pengguna yang chat duluan
  // adalah jalur paling aman; kodenya menautkan chat itu ke akun ini dari HP mana pun, lihat followup.ts).
  const habisGratis = hak.sampai === null && (hak.percobaanBerakhir || sisa === 0);
  const chatCs = habisGratis ? await tautanChatCs(user.id).catch(() => null) : null;

  return (
    <Pemberitahuan
      role="alert"
      jenis="merah"
      ikon={<AlertTriangle aria-hidden />}
      judul={judul}
      teks={isi}
      aksi={
        <>
          {chatCs && (
            <a href={chatCs} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-kecil">
              <MessageCircle aria-hidden />
              {t("Chat CS di WhatsApp", "Chat support on WhatsApp")}
            </a>
          )}
          {/* Akun gratis yang AI-nya berhenti: ke halaman hasil trial + pilihan paket, bukan langsung ke tagihan. */}
          <Link href={habisGratis ? "/trial-habis" : "/langganan"} className="btn btn-primary btn-kecil">
            {habisGratis ? t("Nyalakan AI lagi", "Turn the AI back on") : t("Lihat paket", "View plans")}
          </Link>
        </>
      }
    />
  );
}

/**
 * Tagihan paket terakhir berakhir tanpa lunas (≤ 3 hari, belum diganti paket/tagihan lain): ajakan bayar ulang + chat CS
 * (pengguna yang memulai chat, jadi aman untuk nomor CS). Satu query terindeks (sapa-bayar.ts). Dipasang di Ringkasan
 * dan Langganan.
 */
export async function BannerGagalBayar() {
  const user = await requireUser();
  if (staf(user.peran)) return null;
  const gb = await gagalBayarTerakhir(user.id);
  if (!gb) return null;
  const [{ b, t }, chatCs] = await Promise.all([teksHalaman(), tautanChatCs(user.id).catch(() => null)]);
  return (
    <Pemberitahuan
      ikon={<CreditCard aria-hidden />}
      judul={t(
        `Pembayaran paket ${gb.nama_paket} (${uang(gb.jumlah, b)}) belum berhasil`,
        `Your ${gb.nama_paket} plan payment (${uang(gb.jumlah, b)}) didn't go through`,
      )}
      teks={t(
        "Paketnya belum aktif, tapi masih bisa diaktifkan. Coba bayar lagi, atau pilih metode lain bila metode tadi gagal.",
        "The plan isn't active yet, but you can still activate it. Try paying again, or choose another method if the previous one failed.",
      )}
      aksi={
        <>
          {chatCs && (
            <a href={chatCs} target="_blank" rel="noopener noreferrer" data-analitik="Banner gagal bayar: chat CS" className="btn btn-ghost btn-kecil">
              <MessageCircle aria-hidden />
              {t("Chat CS", "Chat support")}
            </a>
          )}
          <Link href={gb.paket_aktif ? `/langganan/bayar/${gb.paket_id}` : "/langganan"} data-analitik="Banner gagal bayar: bayar lagi" className="btn btn-primary btn-kecil">
            {t("Coba bayar lagi", "Try paying again")}
          </Link>
        </>
      }
    />
  );
}
