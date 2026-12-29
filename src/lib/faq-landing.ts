/**
 * Pertanyaan umum landing page. Satu sumber untuk tiga tempat: bagian FAQ di halaman, data terstruktur FAQPage
 * (Google & mesin AI), dan /llms.txt. Jawaban ditulis berdiri sendiri (bisa dikutip tanpa konteks halaman).
 */
import type { T } from "@/lib/bahasa";
import { MEREK } from "@/lib/merek";

export const faqLanding = (t: T) => [
  {
    t: t(`Apa itu ${MEREK}?`, `What is ${MEREK}?`),
    j: t(
      `${MEREK} adalah robot closing WhatsApp: aplikasi WhatsApp marketing dengan AI yang mengarahkan chat sampai jadi pesanan. AI melayani calon pembeli 24 jam, mengirim katalog, follow-up yang sudah tanya lalu diam, dan mengingatkan pelanggan lama untuk order ulang. Nomor WhatsApp yang sudah ada disambungkan lewat scan QR, lalu AI menjawab berdasarkan Informasi Usaha yang Anda isi (produk, harga, jam buka, FAQ) tanpa mengarang.`,
      `${MEREK} is a WhatsApp closing robot: an AI WhatsApp marketing app that steers chats toward an order. The AI serves buyers 24/7, sends your catalog, follows up with people who asked and went quiet, and reminds past customers to reorder. You connect the WhatsApp number you already have with a QR scan, and the AI answers from the Business Info you provide (products, prices, opening hours, FAQs) without making things up.`,
    ),
  },
  {
    t: t(`Usaha apa saja yang cocok memakai ${MEREK}?`, `Which businesses is ${MEREK} for?`),
    j: t(
      "Usaha yang banyak menerima chat pertanyaan berulang di WhatsApp: toko online, laundry, klinik kecantikan, rental mobil, bengkel, catering, travel umrah, kursus dan les, distributor, maupun jasa lain. AI menjawab pertanyaan harga, stok, jadwal, dan cara order, sementara Anda fokus melayani.",
      "Any business that gets lots of repeated questions on WhatsApp: online stores, laundries, beauty clinics, car rentals, repair shops, caterers, Umrah travel agents, courses and tutoring, distributors, and other services. The AI handles questions about prices, stock, schedules, and how to order while you focus on serving customers.",
    ),
  },
  {
    t: t("Robotnya memaksa pelanggan tidak?", "Is the robot pushy with customers?"),
    j: t(
      "Tidak. Robot menawarkan dengan sopan memakai produk dan promo yang Anda tulis sendiri, tanpa stok atau batas waktu palsu. Yang diam disapa lagi paling banyak tiga kali, lalu berhenti.",
      "No. The robot offers politely, using the products and promos you wrote yourself, with no fake stock limits or deadlines. Quiet buyers get at most three follow-ups, then it stops.",
    ),
  },
  {
    t: t("Kalau pelanggan sudah kirim bukti transfer?", "What happens when a customer sends a payment receipt?"),
    j: t(
      "Robot membaca fotonya, merapikan data pesanannya, lalu bilang pembayarannya akan dicek. Kepastian dana masuk tetap di tangan Anda, jadi tidak ada pesanan yang jalan karena bukti palsu.",
      "The robot reads the photo, tidies up the order details, and says the payment will be checked. Confirming the money arrived stays with you, so no order goes out on a fake receipt.",
    ),
  },
  {
    t: t("Apakah nomor WhatsApp saya aman?", "Is my WhatsApp number safe?"),
    j: t(
      "Nomor tersambung sebagai perangkat tertaut, sama seperti WhatsApp Web. Anda bisa memutusnya kapan saja dari dashboard atau dari HP (Perangkat tertaut → Keluar).",
      "Your number connects as a linked device, just like WhatsApp Web. You can disconnect it anytime from the dashboard or from your phone (Linked devices → Log out).",
    ),
  },
  {
    t: t("Bisa dipakai WhatsApp Business?", "Does it work with WhatsApp Business?"),
    j: t(
      "Bisa. WhatsApp biasa maupun WhatsApp Business, selama bisa membuka menu Perangkat tertaut. Matikan dulu balasan otomatis bawaan WhatsApp Business (Pesan salam & Pesan tidak di tempat) dan layanan auto-reply lain di nomor itu, supaya pelanggan tidak menerima balasan ganda.",
      "Yes. Both regular WhatsApp and WhatsApp Business work, as long as you can open the Linked devices menu. Just turn off WhatsApp Business's built-in auto-replies (Greeting message and Away message) and any other auto-reply service on that number first, so customers don't get duplicate replies.",
    ),
  },
  {
    t: t("Bagaimana kalau AI tidak tahu jawabannya?", "What if the AI doesn't know the answer?"),
    j: t(
      "AI dilarang menebak. Bila informasinya tidak ada di Informasi Usaha, AI berkata terus terang dan meneruskan ke Anda.",
      "The AI isn't allowed to guess. If the answer isn't in your Business Info, it says so honestly and hands the chat over to you.",
    ),
  },
  {
    t: t("Berapa nomor yang bisa saya sambungkan?", "How many numbers can I connect?"),
    j: t(
      "Setiap akun bisa menyambungkan 1 nomor untuk setup dan coba tanya AI, bahkan sebelum berlangganan. Butuh lebih banyak nomor untuk tim atau beberapa lini layanan? Pilih paket Bisnis atau Pro di bagian Harga.",
      "Every account can connect 1 number to set up and test the bot, even before subscribing. Need more for your team or several service lines? Choose a larger plan in the Pricing section.",
    ),
  },
  {
    t: t("Apa yang terjadi kalau kuota balasan AI habis?", "What happens when my AI replies run out?"),
    j: t(
      "AI berhenti membalas sementara dan chat tetap masuk ke HP-mu seperti biasa. Perpanjang atau naikkan paket, AI langsung aktif lagi.",
      "The AI pauses and chats keep arriving on your phone as usual. Renew or upgrade your plan and the AI is back on right away.",
    ),
  },
  {
    t: t("Bolehkah untuk broadcast/promo massal?", "Can I use it for broadcasts or bulk promotions?"),
    j: t(
      "Tidak. WhatsApp marketing di sini bekerja pada orang yang sudah menghubungi Anda: dilayani, di-follow-up secukupnya, lalu diajak beli lagi. Kiriman massal ke orang asing mudah membuat nomor diblokir, dan akun yang dipakai untuk spam akan kami tutup.",
      "No. WhatsApp marketing here works on people who already contacted you: they are served, followed up in moderation, and invited to buy again. Mass messages to strangers easily get a number blocked, and we close accounts used for spam.",
    ),
  },
];
