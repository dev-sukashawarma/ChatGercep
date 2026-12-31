"use client";

import { UMUR_HISTORI_HARI } from "@/lib/format";
import type { IsiTur } from "./tur";

/** Isi tur panduan. Bahasa sehari-hari, tanpa istilah teknis: ditujukan untuk pemilik usaha yang baru pertama kali. */

export const TUR_DASHBOARD: IsiTur = (t) => [
  {
    judul: t("Selamat datang 👋", "Welcome 👋"),
    isi: (
      <>
        <p>
          {t(
            "Di sini Anda punya asisten AI yang membalas chat WhatsApp pelanggan secara otomatis, 24 jam.",
            "This is your AI assistant that replies to your customers' WhatsApp chats automatically, 24/7."
          )}
        </p>
        <p>
          {t(
            "Cukup 3 langkah: sambungkan nomor WhatsApp, isi Informasi Usaha, lalu biarkan AI bekerja.",
            "Just 3 steps: connect a WhatsApp number, fill in what the AI should know about your business, then let the AI do the work."
          )}
        </p>
      </>
    ),
  },
  {
    sasaran: "tambah-nomor",
    judul: t("1. Tambahkan nomor WhatsApp", "1. Add a WhatsApp number"),
    isi: (
      <p>
        {t(
          'Klik di sini, beri nama (mis. "CS Toko"), lalu scan kode QR yang muncul dari HP Anda, sama seperti membuka WhatsApp Web. Nomor tetap bisa Anda pakai seperti biasa di HP.',
          'Click here, give it a name (e.g. "Store CS"), then scan the QR code that appears with your phone, just like opening WhatsApp Web. You can keep using the number on your phone as usual.'
        )}
      </p>
    ),
  },
  {
    sasaran: "ringkasan",
    judul: t("Pantau dari sini", "Keep an eye on things here"),
    isi: (
      <p>
        {t(
          "Berapa chat yang masuk hari ini, berapa yang sudah dijawab, dan siapa yang siap beli terlihat di sini. Di bawahnya ada chat yang menunggu jawaban Anda.",
          "See how many chats came in today, how many were answered, and who is ready to buy. Chats waiting for your reply are listed below."
        )}
      </p>
    ),
  },
  {
    sasaran: "nav-nomor",
    judul: t("2. Pilih nomor", "2. Choose a number"),
    isi: (
      <p>
        {t(
          "Semua menu mengikuti nomor yang dipilih di sini. Klik untuk berganti nomor atau menambah nomor baru.",
          "Every menu follows the number chosen here. Click to switch numbers or add a new one."
        )}
      </p>
    ),
  },
  {
    sasaran: "nav-langganan",
    judul: t("Paket & kuota", "Plans & quota"),
    isi: (
      <p>
        {t(
          "Lihat sisa kuota balasan AI dan pilih paket bila butuh lebih banyak nomor atau balasan. Pembayaran lewat QRIS, transfer bank, atau e-wallet.",
          "See how many AI replies you have left and pick a plan if you need more numbers or replies. Pay by QRIS, bank transfer, or e-wallet."
        )}
      </p>
    ),
  },
  {
    sasaran: "nav-panduan",
    judul: t("Butuh penjelasan lagi?", "Need a refresher?"),
    isi: <p>{t('Klik "Bantuan" kapan saja untuk melihat penjelasan ini lagi.', 'Click "Help" any time to see this walkthrough again.')}</p>,
  },
];

export const TUR_NOMOR: IsiTur = (t) => [
  {
    sasaran: "koneksi",
    judul: t("1. Sambungkan WhatsApp", "1. Connect WhatsApp"),
    isi: (
      <>
        <p>
          {t(
            "Buka WhatsApp di HP → titik tiga (Android) atau Pengaturan (iPhone) → Perangkat tertaut → Tautkan perangkat, lalu arahkan kamera ke kode QR di sini.",
            "Open WhatsApp on your phone → three dots (Android) or Settings (iPhone) → Linked devices → Link a device, then point the camera at the QR code here."
          )}
        </p>
        <p>{t('Setelah tersambung, statusnya berubah hijau "Terhubung".', 'Once linked, the status turns green: "Connected".')}</p>
      </>
    ),
  },
  {
    sasaran: "knowledge",
    judul: t("2. Isi Informasi Usaha (paling penting)", "2. Fill in your Business Info (most important)"),
    isi: (
      <>
        <p>
          {t("Bayangkan AI ini ", "Think of this AI as a ")}
          <b className="text-fg">{t("karyawan baru", "new employee")}</b>
          {t(". Informasi Usaha adalah ", ". Business Info is the ")}
          <b className="text-fg">{t("buku catatan", "notebook")}</b>
          {t(
            " yang Anda berikan kepadanya: siapa usaha Anda, apa yang dijual, harganya, jam buka, alamat, dan cara pesan.",
            " you hand them: who your business is, what you sell, prices, opening hours, address, and how to order."
          )}
        </p>
        <p>
          {t(
            "AI hanya menjawab dari catatan ini dan tidak mengarang. Yang tidak tertulis, ia akan bilang belum tahu dan menyerahkannya ke Anda.",
            "The AI only answers from these notes and never makes things up. If something isn't written down, it says it doesn't know yet and hands the chat over to you."
          )}
        </p>
        <p>
          {t(
            'Yang bertanda kuning belum diisi: klik "Isi" dan tulis dengan bahasa sendiri. Sudah punya berkas? Klik "Unggah berkas".',
            'Items marked yellow are still empty: click "Add" and write in your own words. Already have a file? Click "Upload files".'
          )}
        </p>
      </>
    ),
  },
  {
    sasaran: "uji",
    judul: t("3. Coba dulu di sini", "3. Try it out here first"),
    isi: (
      <p>
        {t(
          'Ketik pertanyaan seperti pelanggan, mis. "harga paket berapa?". Jawaban di sini sama persis dengan yang akan dikirim ke WhatsApp, tapi tidak dikirim ke siapa pun.',
          'Type a question like a customer would, e.g. "how much is the package?". The answer here is exactly what would be sent on WhatsApp, but it isn\'t sent to anyone.'
        )}
      </p>
    ),
  },
  {
    sasaran: "saklar-bot",
    judul: t("Nyalakan / matikan AI", "Turn the AI on / off"),
    isi: (
      <p>
        {t(
          "Saklar ini menghidupkan atau mematikan balasan AI di nomor ini. Kalau mati, semua chat Anda balas sendiri.",
          "This switch turns AI replies on or off for this number. When it's off, you reply to every chat yourself."
        )}
      </p>
    ),
  },
  {
    sasaran: "pengaturan",
    judul: t("Anda tetap pegang kendali", "You stay in control"),
    isi: (
      <p>
        {t(
          "AI menunggu beberapa detik dulu sebelum membalas, memberi Anda kesempatan menjawab sendiri. Begitu Anda membalas dari HP, AI otomatis diam di chat itu. Lama waktunya bisa diatur di sini.",
          "The AI waits a few seconds before replying, giving you a chance to answer yourself. As soon as you reply from your phone, the AI goes quiet in that chat. You can set how long it waits here."
        )}
      </p>
    ),
  },
  {
    sasaran: "histori",
    judul: t("Riwayat percakapan", "Conversation history"),
    isi: (
      <p>
        {t(
          `Semua chat ${UMUR_HISTORI_HARI} hari terakhir tercatat di sini: mana yang dibalas AI dan mana yang Anda balas sendiri. Yang lebih lama terhapus otomatis.`,
          `Every chat from the last ${UMUR_HISTORI_HARI} days is recorded here: which ones the AI answered and which you answered yourself. Older chats are deleted automatically.`
        )}
      </p>
    ),
  },
];

/** Tur sorotan tampilan baru untuk pengguna lama (pengumuman "tampilan-baru"), diputar di Beranda. */
export const TUR_TAMPILAN: IsiTur = (t) => [
  {
    sasaran: "nav-nomor",
    judul: t("1. Pilih nomor sekali saja", "1. Pick your number once"),
    isi: <p>{t("Punya beberapa nomor WhatsApp? Ganti di sini, lalu semua menu ikut menampilkan nomor itu.", "Have several WhatsApp numbers? Switch here and every menu shows that number.")}</p>,
  },
  {
    sasaran: "ringkasan",
    judul: t("2. Kabar hari ini", "2. Today at a glance"),
    isi: <p>{t("Berapa chat yang masuk, berapa yang sudah dijawab, dan siapa yang panas, hangat, atau dingin.", "How many chats came in, how many were answered, and who is hot, warm, or cold.")}</p>,
  },
  {
    sasaran: "menunggu",
    judul: t("3. Yang menunggu Anda", "3. Waiting for you"),
    isi: <p>{t("Chat yang belum dijawab siapa pun terkumpul di sini. Tekan Balas untuk membukanya di WhatsApp.", "Chats nobody has answered yet are collected here. Press Reply to open them in WhatsApp.")}</p>,
  },
  {
    sasaran: "knowledge",
    judul: t("4. Semua soal AI di Ajari AI", "4. Everything about the AI is in Teach the AI"),
    isi: (
      <p>
        {t(
          "Informasi Usaha, katalog, sapaan pertama, dan cara menjawab sekarang jadi satu menu. Isi yang sudah Anda buat tetap ada.",
          "Business Info, catalog, first greeting, and how the AI answers now live in one menu. Everything you already added is still there."
        )}
      </p>
    ),
  },
  {
    sasaran: "saklar-bot",
    judul: t("5. Nyalakan atau matikan AI", "5. Turn the AI on or off"),
    isi: <p>{t("Saklar balasan AI untuk nomor yang dipilih ada di sini.", "The AI reply switch for the chosen number is right here.")}</p>,
  },
];

/** Tur sorotan "AI belajar dari balasan Anda" (pengumuman "belajar-pintar"), diputar di Ajari AI > Belajar dari Anda. */
export const TUR_BELAJAR: IsiTur = (t) => [
  {
    sasaran: "belajar-saklar",
    judul: t("1. Balas seperti biasa", "1. Just reply as usual"),
    isi: <p>{t("Tidak ada yang perlu diatur. Setiap kali Anda membalas pelanggan sendiri, AI memperhatikan dan belajar. Tidak mau? Matikan saklar ini.", "Nothing to set up. Every time you reply to a customer yourself, the AI pays attention and learns. Prefer not to? Turn this switch off.")}</p>,
  },
  {
    sasaran: "belajar-paham",
    judul: t("2. Lihat yang dipahami AI", "2. See what the AI understood"),
    isi: <p>{t("Tiap malam balasan Anda dirangkum menjadi tanya-jawab. Ada yang kurang pas atau sudah berubah? Tekan Ubah, atau Jangan dipakai.", "Every night your replies become Q&As. Something off or out of date? Press Edit, or Don't use.")}</p>,
  },
  {
    sasaran: "belajar-gaya",
    judul: t("3. Terdengar seperti Anda", "3. Sounds like you"),
    isi: <p>{t("AI juga meniru cara Anda mengetik ke pelanggan, setelah ada minimal 5 balasan.", "The AI also picks up how you write to customers, once there are at least 5 replies.")}</p>,
  },
];

/** Tur Ringkasan admin (bahasa Indonesia saja, seperti panel admin). */
export const TUR_ADMIN: IsiTur = () => [
  {
    judul: "Selamat datang di panel admin 👋",
    isi: <p>Menu di kiri dikelompokkan: Pelanggan, Uang, Pemasaran, dan Sistem. Semua angka di sini dihitung langsung dari data asli.</p>,
  },
  {
    sasaran: "admin-kpi",
    judul: "Angka kunci",
    isi: <p>Pendapatan, pelanggan berbayar, dan pendaftar baru untuk periode yang dipilih di atas. Klik kartunya untuk melihat rinciannya.</p>,
  },
  {
    sasaran: "admin-perhatian",
    judul: "Perlu ditindak",
    isi: <p>Yang sebaiknya dibereskan hari ini: pengembalian dana, nomor terputus, paket yang mau habis, dan tagihan yang belum dibayar.</p>,
  },
];

/** Tur halaman Angka lengkap (/admin/rincian). */
export const TUR_ADMIN_RINCIAN: IsiTur = () => [
  {
    judul: "Halo, saya GerCep 👋",
    isi: (
      <>
        <p>Ini semua angka usaha dalam satu halaman, mengikuti periode yang dipilih di atas.</p>
        <p>Setelah tur, saya tetap berjaga di pojok kanan bawah: ketuk saya kapan saja untuk ringkasan, hal yang perlu ditindak, atau biaya AI.</p>
      </>
    ),
  },
  {
    sasaran: "admin-kpi",
    judul: "Angka kunci",
    isi: <p>Pendapatan, pelanggan berbayar, balasan AI, dan laba kotor, masing-masing dibanding periode sebelumnya.</p>,
  },
  {
    sasaran: "admin-pendukung",
    judul: "Angka pendukung",
    isi: <p>Pendaftar baru, nomor yang tersambung, langganan yang akan berakhir, dan pembayaran yang masih menunggu. Klik kotaknya untuk membuka daftar lengkap.</p>,
  },
  {
    sasaran: "admin-perhatian",
    judul: "Perlu perhatian",
    isi: <p>Daftar yang sebaiknya ditindaklanjuti hari ini: nomor terputus, tagihan tertunda, langganan hampir habis, dan kuota yang menipis.</p>,
  },
  {
    sasaran: "admin-paket",
    judul: "Sebaran paket",
    isi: <p>Berapa pelanggan aktif di tiap paket dan berapa yang masih gratis: bahan untuk menentukan promo atau paket baru.</p>,
  },
];

/** Panduan sorotan Katalog Pintar (katalog-pintar.tsx). Langkah yang bagiannya belum tampil dilewati otomatis. */
export const TUR_KATALOG_PINTAR: IsiTur = (t) => [
  {
    sasaran: "katalog-pintar-materi",
    judul: t("1. Materi jawaban per produk", "1. Answer materials per product"),
    isi: (
      <p>
        {t(
          "Tambahkan brosur (PDF), video ke lokasi, gambar denah, atau teks skema cicilan di tiap produk. Saat pelanggan menanyakan topik itu, AI langsung mengirim materinya.",
          "Add a brochure (PDF), site video, floor plan image, or installment text to each product. When a customer asks about that topic, the AI sends it right away."
        )}
      </p>
    ),
  },
  {
    sasaran: "katalog-pintar-sapaan",
    judul: t("2. Sapaan pertama untuk lead", "2. First greeting for leads"),
    isi: (
      <p>
        {t(
          "Orang yang baru pertama kali chat dari iklan Meta langsung menerima sapaan Anda, pilihan produk, dan brosur. AI lalu fokus ke produk yang dipilih.",
          "People chatting for the first time from a Meta ad instantly get your greeting, product choices, and brochure. The AI then focuses on the chosen product."
        )}
      </p>
    ),
  },
  {
    sasaran: "katalog-pintar-telegram",
    judul: t("3. Laporan prospek ke Telegram", "3. Lead reports on Telegram"),
    isi: (
      <p>
        {t(
          "Sambungkan Telegram sekali tekan. Prospek hangat & panas dilaporkan ke sana supaya bisa Anda follow up manual, tanpa menyentuh nomor WhatsApp Anda.",
          "Connect Telegram in one tap. Warm & hot leads are reported there so you can follow up manually, without touching your WhatsApp number."
        )}
      </p>
    ),
  },
];

/** Panduan sorotan Funnel Lead (panel-funnel.tsx). */
export const TUR_FUNNEL: IsiTur = (t) => [
  {
    sasaran: "funnel-tahap",
    judul: t("1. Jumlah lead per tahap", "1. Leads per stage"),
    isi: (
      <p>
        {t(
          "AI menilai tahap tiap calon pelanggan dari isi chat: baru masuk, konsultasi, sudah booking trial, sampai sudah bayar. Tahap hanya naik. Ketuk satu tahap untuk melihat kontaknya.",
          "The AI judges each lead's stage from the chat: just in, consulting, trial booked, all the way to paid. Stages only move up. Tap a stage to see its contacts."
        )}
      </p>
    ),
  },
  {
    sasaran: "funnel-kontak",
    judul: t("2. Koreksi bila perlu", "2. Correct it if needed"),
    isi: (
      <p>
        {t(
          "Tahap yang kurang pas bisa Anda ubah langsung dari daftar ini. Label minat (panas/hangat/dingin) tetap terpisah.",
          "If a stage isn't right, change it straight from this list. Interest labels (hot/warm/cold) stay separate."
        )}
      </p>
    ),
  },
  {
    sasaran: "funnel-ekspor",
    judul: t("3. Ekspor Excel, PDF, CSV", "3. Export Excel, PDF, CSV"),
    isi: (
      <p>
        {t(
          "Unduh laporan Excel atau PDF berlogo ChatGercep (kontak, semua label, riwayat chat), atau CSV polos untuk dimasukkan ke database Anda.",
          "Download a ChatGercep-branded Excel or PDF report (contacts, all labels, chat history), or a plain CSV to load into your own database."
        )}
      </p>
    ),
  },
];

/** Panduan sorotan filter periode statistik di halaman nomor (stat-periode-nomor.tsx). */
export const TUR_PERIODE: IsiTur = (t) => [
  {
    sasaran: "periode-nomor",
    judul: t("1. Pilih periode", "1. Pick a period"),
    isi: (
      <p>
        {t(
          "Lihat angka hari ini, kemarin, 7 hari, 30 hari, bulan ini, atau pilih tanggal sendiri.",
          "See today, yesterday, 7 days, 30 days, this month, or pick your own dates."
        )}
      </p>
    ),
  },
  {
    sasaran: "stat-periode",
    judul: t("2. Angka ikut berubah", "2. The numbers follow"),
    isi: (
      <p>
        {t(
          "Pesan masuk, balasan AI, pelanggan yang chat, dan prospek Hot/Warm/Cold dihitung untuk periode itu, dibandingkan dengan periode sebelumnya.",
          "Incoming messages, AI replies, customers who chatted, and Hot/Warm/Cold prospects are counted for that period and compared with the one before."
        )}
      </p>
    ),
  },
];

/** Panduan sorotan "Salin ke nomor lain" di tab Katalog (salin-katalog.tsx). */
export const TUR_SALIN_KATALOG: IsiTur = (t) => [
  {
    sasaran: "salin-katalog",
    judul: t("Salin katalog ke nomor lain", "Copy the catalog to another number"),
    isi: (
      <p>
        {t(
          "Punya beberapa nomor WhatsApp? Tekan tombol ini, pilih nomor tujuan dan produknya, lalu semua produk, foto, dan materi jawaban (brosur, video, PDF) tersalin sekaligus. Tidak perlu unggah ulang satu per satu.",
          "Have several WhatsApp numbers? Tap this button, choose the target numbers and products, and every product, photo, and answer material (brochures, videos, PDFs) is copied at once. No need to re-upload one by one."
        )}
      </p>
    ),
  },
  {
    sasaran: "salin-katalog-satu",
    judul: t("Atau salin satu produk saja", "Or copy just one product"),
    isi: (
      <p>
        {t(
          "Ikon salin di tiap produk menyalin produk itu saja ke nomor lain.",
          "The copy icon on each product copies only that product to another number."
        )}
      </p>
    ),
  },
];

/**
 * Panduan sorotan "Jangan balas kontak yang tersimpan di HP" (panel-kontak.tsx). Langkah yang bagiannya belum tampil
 * (mis. fitur masih mati: belum ada daftar kontak) dilewati otomatis oleh tur.tsx.
 */
export const TUR_MEDIA_CHAT: IsiTur = (t) => [
  {
    sasaran: "chat-media",
    judul: t("Foto, video, dan suara tampil di chat", "Photos, videos, and voice notes in the chat"),
    isi: (
      <p>
        {t(
          "Semua media di chat ini bisa dilihat, diputar, atau diunduh tanpa membuka HP: kiriman pelanggan, balasan Anda, juga yang dikirim AI. Berlaku untuk chat mulai sekarang; media lama tetap ada di HP Anda. Media tersimpan 30 hari, sama seperti chatnya. Foto sekali lihat tidak disimpan.",
          "View, play, or download any media in this chat without opening your phone: what customers send, your own replies, and what the AI sends. This applies to chats from now on; older media stays on your phone. Media is kept for 30 days, same as the chat. View-once photos are never saved."
        )}
      </p>
    ),
  },
];

export const TUR_KONTAK: IsiTur = (t) => [
  {
    sasaran: "kontak-saklar",
    judul: t("1. Nyalakan di sini", "1. Turn it on here"),
    isi: (
      <p>
        {t(
          "Sekali tekan, AI berhenti membalas chat dari nomor yang Anda simpan di buku telepon HP: keluarga, teman, supplier. Nomor baru tetap dilayani AI seperti biasa.",
          "One tap and the AI stops replying to numbers saved in your phone's address book: family, friends, suppliers. New numbers are still served by the AI as usual."
        )}
      </p>
    ),
  },
  {
    sasaran: "kontak-cara",
    judul: t("2. Siapa yang dibalas AI?", "2. Who does the AI reply to?"),
    isi: (
      <p>
        {t(
          "Nomor baru dibalas AI. Kontak tersimpan Anda balas sendiri. Kontak tersimpan yang Anda pilih tetap dibalas AI.",
          "New numbers get AI replies. Saved contacts are yours to answer. Saved contacts you pick still get AI replies."
        )}
      </p>
    ),
  },
  {
    sasaran: "kontak-status",
    judul: t("3. Daftar kontak terbaca otomatis", "3. Contacts are read automatically"),
    isi: (
      <>
        <p>
          {t(
            "Daftar kontak diambil langsung dari WhatsApp di HP Anda, tanpa perlu mengunggah apa pun. Kontak baru yang Anda simpan ikut terbaca dalam beberapa detik.",
            "The contact list comes straight from WhatsApp on your phone, nothing to upload. New contacts you save are picked up within seconds."
          )}
        </p>
        <p>{t("Belum muncul? Tekan “Perbarui daftar”.", "Not showing yet? Tap “Refresh list”.")}</p>
      </>
    ),
  },
  {
    sasaran: "kontak-cari",
    judul: t("4. Cari kontak", "4. Find a contact"),
    isi: (
      <p>
        {t(
          "Ketik nama atau nomor HP (boleh diawali 08) untuk menemukan kontak dengan cepat.",
          "Type a name or phone number (starting with 08 is fine) to find a contact quickly."
        )}
      </p>
    ),
  },
  {
    sasaran: "kontak-tetap-balas",
    judul: t("5. Pilih yang tetap dibalas AI", "5. Pick who the AI still replies to"),
    isi: (
      <p>
        {t(
          "Punya pelanggan langganan yang nomornya Anda simpan tapi tetap ingin dilayani AI? Tekan “Tetap balas” di samping namanya.",
          "Have a regular customer whose number you saved but still want the AI to serve? Tap “Keep replying” next to their name."
        )}
      </p>
    ),
  },
  {
    sasaran: "kontak-tetap",
    judul: t("6. Daftar pengecualian Anda", "6. Your exceptions"),
    isi: (
      <p>
        {t(
          "Kontak pilihan Anda terkumpul di sini. Tekan ✕ bila AI tidak perlu membalasnya lagi.",
          "Contacts you picked are collected here. Tap ✕ when the AI no longer needs to reply to them."
        )}
      </p>
    ),
  },
  {
    sasaran: "kontak-panduan",
    judul: t("Masih bingung?", "Still unsure?"),
    isi: (
      <p>
        {t(
          "Buka “Panduan & pertanyaan umum” untuk jawaban lengkap, atau tekan tombol “Panduan” di pojok kartu ini untuk mengulang panduan ini kapan saja.",
          "Open “Guide & FAQ” for full answers, or tap the “Guide” button in the corner of this card to replay this guide anytime."
        )}
      </p>
    ),
  },
];
