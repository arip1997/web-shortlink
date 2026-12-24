# Ringkas — pemendek tautan yang aman dan terbuka

Aplikasi short link lengkap: tautan pendek dengan slug yang mudah dibaca, halaman pratinjau tujuan
(tambahkan `+` di akhir tautan), pemeriksaan keamanan tujuan, kode QR yang bisa dihias, halaman bio
(link-in-bio), statistik klik, impor massal, kampanye UTM, API dengan kunci, laporan penyalahgunaan,
dan panel admin. Tampilan responsif untuk HP, tablet dan desktop, dengan mode gelap.

## Memasang di Vercel (paket Hobby gratis cukup)

1. Ekstrak arsip ini, lalu unggah foldernya ke repositori GitHub baru (boleh privat).
2. Di Vercel, pilih **Add New > Project**, lalu impor repositori itu.
   Pengaturan sudah ada di `vercel.json`, jadi tidak perlu diubah.
3. Di proyek itu, buka **Storage > Create > Blob**, pilih akses **Private**, lalu hubungkan ke proyek.
   Ini otomatis menambahkan `BLOB_READ_WRITE_TOKEN`.
4. Di **Settings > Environment Variables**, tambahkan:
   - `SESSION_SECRET`: teks acak minimal 32 karakter.
   - `ADMIN_SETUP_CODE`: kode rahasia buatan Anda. Isi kode ini di kolom "Kode admin" saat mendaftar
     agar akun Anda menjadi admin.
   - `CRON_SECRET` (disarankan): teks acak, untuk merapikan data statistik setiap hari.
   - `SAFE_BROWSING_KEY` (opsional): kunci Google Safe Browsing untuk pemeriksaan tautan tambahan.
5. Jalankan **Redeploy** agar variabel di atas terpakai.
6. Domain sendiri (opsional): **Settings > Domains**, tambahkan domain, lalu ikuti petunjuk DNS-nya.

Cara lain tanpa GitHub: dari folder ini jalankan `npx vercel` lalu `npx vercel --prod`,
kemudian lakukan langkah 3 sampai 5.

## Memeriksa apakah pemasangan sudah benar

Buka `https://NAMA-SITUS-ANDA.vercel.app/api/health`. Hasil yang benar berisi `"ok":true` dan `"store":"blob"`.
Bila tertulis `"store":"missing"`, Blob store belum dihubungkan ke proyek (ulangi langkah 3, lalu Redeploy).
`"sessionSecret":false` berarti `SESSION_SECRET` belum diisi.

## Menjalankan di komputer sendiri

```
npm install
npm run build
SESSION_SECRET=rahasia-lokal-yang-panjang ADMIN_SETUP_CODE=kode-lokal npm run dev
```

Buka http://localhost:3456. Tanpa `BLOB_READ_WRITE_TOKEN`, data disimpan di folder `.data/`.

Uji otomatis bisa dijalankan saat server hidup (86 pemeriksaan API, lalu 160 tampilan di empat ukuran layar):

```
BASE=http://localhost:3456 ADMIN_SETUP_CODE=kode-lokal node test/api.test.mjs
npm i --no-save playwright && npx playwright install chromium
BASE=http://localhost:3456 node test/tampilan.test.mjs
```

Perubahan tiap versi ada di [CHANGELOG.md](CHANGELOG.md).
