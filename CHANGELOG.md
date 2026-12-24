# Catatan perubahan

## 1.0.1

Perbaikan setelah pemeriksaan menyeluruh. Tidak ada pengaturan yang perlu diubah di Vercel, dan data lama tetap dipakai.

### Diperbaiki
- **Dasbor di laptop tampak kosong.** Isi halaman jatuh ke bawah menu samping dan hanya selebar menu itu.
- **Tujuan tautan berkata sandi bisa dilihat tanpa kata sandi** lewat pemeriksa tautan di beranda. Kini hanya disebut "dilindungi kata sandi".
- Halaman QR code, Pengaturan, dan Dokumentasi API melebar keluar layar di HP dan tablet.
- Sebagian isian (misalnya Nama dan Nomor WhatsApp) tampil kecil tanpa gaya.
- Pindah menu saat jaringan lambat: halaman lama tidak lagi menimpa halaman yang sedang dibuka.
- Buat massal 100 tautan diproses bersamaan. Sebelumnya satu per satu dan bisa melewati batas waktu server.
- QR Wi-Fi yang kata sandinya memuat garis miring terbalik (`\`) kini terbaca benar.
- Tautan pendek tetap terbuka bila pengunjung membawa `?page=` atau `?s=` di alamatnya, atau bila peramban mengirim cookie yang rusak.

### Keamanan
- Tebakan kode admin dan kata sandi lama dibatasi.
- Paket `zod` yang rentan diganti (0 kerentanan pada `npm audit`).
- `.gitignore` ditambahkan supaya `.env`, `.data/`, dan `node_modules/` tidak ikut terunggah.

### Pengujian
- Uji API menjadi 86 pemeriksaan, dan uji tampilan baru memeriksa 160 tampilan pada empat ukuran layar. Keduanya berjalan otomatis di GitHub Actions.

## 1.0.0

Versi pertama.
