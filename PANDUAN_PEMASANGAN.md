# Panduan Pemasangan · KMB Scheme of Work & Lesson Plan Generator

Akaun Google: **admin@kmb-digital-unit.net** · GitHub: **kmb-digital** · Repo dicadangkan: **kmb-sow-lp**

## A. Google Sheet dan Apps Script

1. Log masuk sebagai admin@kmb-digital-unit.net. Cipta Google Sheet baharu bernama **KMB SOW & LP Data**.
2. Dalam Sheet: **Extensions → Apps Script**. Padam kod asal, tampal keseluruhan fail **Code.gs**, kemudian simpan.
3. Pilih fungsi **setup** dan tekan **Run**. Benarkan akses bila diminta. Tab berikut akan dicipta: Staff, Subjects, Syllabus, SOW, Timetables, Plans, Settings.
4. Buka tab **Staff** dan isi senarai pensyarah. Masukkan diri Yani dahulu dengan role `admin`:
   - staffNo (no gaji), name (nama penuh), post (contoh: DS Teacher), department, unit, role (`admin` atau `user`)
   - **Biarkan lajur pinHash dan salt kosong.** Pensyarah akan cipta PIN sendiri semasa log masuk kali pertama.
   - Gunakan nama jabatan yang sama untuk semua: LANGUAGE DEPARTMENT, MATHEMATICS, SCIENCE, SOCIAL SCIENCES. Business Management diletakkan di bawah SOCIAL SCIENCES.
   - Untuk Ketua Jabatan, tulis **HOD** dalam lajur post. Namanya keluar sendiri dalam scheme of work dan lesson plan jabatan itu.
   - Isi lajur **unit** bagi setiap pensyarah. Nama unit dalam sistem diambil dari sini.
   - Buka tab **Classes** dan isi class (contoh: S25AB) dan students. Lajur year boleh dibiarkan kosong; sistem kira sendiri daripada kod kelas.
5. Tab **Settings** sudah ada link KMB Calendar (CALENDAR_API). Tukar hanya jika link /exec KMB Calendar berubah.
6. **Deploy → New deployment → Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Salin URL yang berakhir dengan **/exec**.

## B. Sambungkan frontend

7. Buka **index.html**. Di bahagian atas skrip, cari baris ini:
   `const API_URL = '';`
   Tampal URL /exec di antara tanda petik.
   Selagi API_URL kosong, app berjalan dalam mod pratonton dengan data contoh.

## C. GitHub Pages

8. Dalam akaun **kmb-digital**, cipta repo **kmb-sow-lp**. Muat naik semua fail dalam folder **site**, termasuk folder **icons** dan fail og-image.png, manifest.json dan sw.js.
9. **Settings → Pages → Deploy from a branch → main / root.** Link app ialah: https://kmb-digital.github.io/kmb-sow-lp/

## D. Uji

10. Kongsi link di WhatsApp dan pastikan thumbnail keluar. Kalau thumbnail lama masih keluar, kongsi dengan `?v=2` di hujung link.
11. Buka app di telefon dan pasang di skrin utama. Semak ikon dan label **SOW & LP**.
12. Log masuk dengan no gaji Yani. Cipta PIN, buat satu skim kerja, kemudian jana satu lesson plan.

## Kemas kini pada masa hadapan

- Selepas mengubah Code.gs: **Deploy → Manage deployments → Edit → Version: New version → Deploy**, supaya URL tidak berubah.
- Pensyarah lupa PIN: admin pergi ke menu **Admin** dalam app, kemudian **Reset PIN**.

## Perkara yang Yani perlu isi sendiri

- Senarai pensyarah dalam tab Staff
- URL /exec dalam index.html
- CLO dan Ketua Jabatan untuk setiap subjek. Ini diisi oleh Subject Coordinator dalam langkah 1 Scheme of Work Generator.

## Belum ada lagi

- **Templat lesson plan FET.** Skim kerja FET sudah boleh dijana. Lesson plan FET akan ditambah bila Yani hantar templatnya.
- **Pembacaan terus PDF aSc.** Buat masa ini jadual dibaca melalui AI (prompt sudah disediakan) atau diisi sendiri. Hantar satu PDF jadual aSc kalau mahu app membacanya terus.

Developed by Digitalization in Teaching & Learning Unit
