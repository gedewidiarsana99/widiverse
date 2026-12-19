# Panduan Menulis & Format Teks

Panduan ini menjelaskan semua format yang bisa dipakai di editor artikel dan halaman, lengkap dengan contoh. Ada tiga cara untuk memberi format:

1. **Tombol toolbar** di atas editor.
2. **Pintasan Markdown**: ketik simbolnya langsung di editor, lalu formatnya berubah otomatis.
3. **Tempel atau impor Markdown/HTML**: tempel teks Markdown (misalnya dari Notion, Obsidian, atau ChatGPT), atau pakai tombol **Impor Markdown** dan **Edit HTML**.

---

## 1. Judul bagian (heading)

Judul artikel sudah otomatis menjadi **H1**, jadi di dalam isi artikel mulailah dari **H2**.

| Tingkat | Dipakai untuk | Ketik di awal baris |
|---|---|---|
| H2 | Bagian utama artikel | `## ` lalu spasi |
| H3 | Sub-bagian | `### ` lalu spasi |
| H4 | Sub-sub-bagian (jarang) | `#### ` lalu spasi |

Contoh susunan:

```
## Cara Login ke Mikrotik          ← H2
### Lewat Winbox                    ← H3
### Lewat Browser (WebFig)          ← H3
## Mengganti Password Admin         ← H2
```

> Tema Tekno membuat **daftar isi otomatis** dari H2 dan H3. Susunan heading yang rapi juga membantu SEO.

Bisa juga lewat tombol **Paragraf ▾** di kiri toolbar.

---

## 2. Gaya teks

| Format | Tombol / pintasan | Ketik Markdown | Hasil |
|---|---|---|---|
| Tebal | **B** / `Ctrl+B` | `**teks**` | **teks** |
| Miring | *I* / `Ctrl+I` | `*teks*` | *teks* |
| Garis bawah | U / `Ctrl+U` | — | <u>teks</u> |
| Coret | S | `~~teks~~` | ~~teks~~ |
| Kode inline | `</>` | `` `teks` `` | `teks` |

Tips:
- Pakai **tebal** untuk istilah penting atau nama menu, misalnya: klik **System → Users**.
- Pakai `kode inline` untuk perintah, nama file, alamat IP, atau tombol keyboard, misalnya: buka `192.168.88.1`.
- Hindari garis bawah untuk penekanan, karena pembaca sering mengira itu tautan.

---

## 3. Daftar (list)

| Format | Ketik di awal baris |
|---|---|
| Daftar poin | `- ` atau `* ` lalu spasi |
| Daftar bernomor | `1. ` lalu spasi |
| Sub-daftar | tekan `Tab` di dalam daftar (`Shift+Tab` untuk kembali) |

Contoh:

```
1. Buka Winbox
2. Klik tab Neighbors
   - pilih MAC address router
   - kosongkan kolom password
3. Klik Connect
```

---

## 4. Kutipan

Ketik `> ` lalu spasi di awal baris, atau pakai tombol **Kutipan** (ikon tanda kutip).

```
> Keamanan jaringan dimulai dari password yang kuat.
```

Di tema Tekno, kutipan tampil sebagai kotak dengan latar lembut.

---

## 5. Kotak info / peringatan (callout)

Kotak berwarna untuk menyorot hal penting, seperti contoh berikut:

> ⚠️ **Ganti password sesudah masuk**
> Password kosong berarti siapa pun yang terhubung ke jaringan Anda bisa mengambil alih router. Perbaiki ini pada menit-menit pertama.

### Cara membuat

1. Taruh kursor di **baris kosong**.
2. Klik tombol **Kotak info / peringatan** (ikon balon dengan tanda seru) di toolbar.
3. Pilih jenisnya:

   | Jenis | Warna | Ikon | Cocok untuk |
   |---|---|---|---|
   | Info | biru | ⓘ | penjelasan tambahan |
   | Tips | hijau | 💡 | saran atau trik |
   | Perhatian | oranye | ⚠️ | hal yang perlu diwaspadai |
   | Penting / bahaya | merah | 🛡️ | risiko data hilang atau keamanan |

4. Kotak muncul dengan judul bawaan, misalnya "Perhatian". Ganti judulnya, lalu tekan `Enter` dan tulis isinya.

Aturannya:
- **Baris pertama** di dalam kotak otomatis menjadi **judul** (tebal, berwarna, dengan ikon).
- Kalau kotak hanya berisi satu baris, baris itu tampil sebagai teks biasa dengan ikon, tanpa judul.
- Di dalam kotak boleh ada daftar, kode, atau tautan.
- Untuk mengganti jenis kotak, taruh kursor di dalamnya lalu pilih jenis lain. Untuk membuang kotak, pilih **Hapus kotak**.
- Untuk menjadikan paragraf yang sudah ada sebagai kotak, pilih (blok) paragrafnya dulu, lalu klik jenis kotak.

### Lewat HTML / Markdown

Di mode **Edit HTML**, atau saat menempel Markdown, tulis seperti ini:

```html
<div class="callout callout-warning">
  <p>Ganti password sesudah masuk</p>
  <p>Password kosong berarti siapa pun yang terhubung ke jaringan Anda bisa mengambil alih router.</p>
</div>
```

Ganti `callout-warning` dengan `callout-info`, `callout-tip`, atau `callout-danger`.

---

## 6. Blok kode

Untuk perintah terminal atau script yang panjang. Ketik tiga backtick (` ``` `) lalu `Enter`, atau pakai tombol **Blok kode**.

````
```
/ip address add address=192.168.10.1/24 interface=ether2
/ip dhcp-server setup
```
````

Teks di blok kode tidak diubah sama sekali, jadi aman untuk disalin pembaca.

---

## 7. Tautan

1. Blok teksnya, lalu klik tombol **Tautan** (ikon rantai).
2. Isi alamatnya:
   - halaman lain di situs ini: `/judul-artikel` atau `/category/mikrotik`,
   - situs lain: `https://...`,
   - email: `mailto:nama@domain.com`,
   - telepon/WhatsApp: `tel:+62812...`.
3. Centang **Buka di tab baru** untuk tautan ke situs lain.

Mengetik alamat `https://...` lalu spasi juga otomatis menjadi tautan. Panel SEO di samping editor memberi saran **internal link** ke artikel lain yang relevan.

---

## 8. Gambar

- Klik tombol **Gambar** → **Dari Media Library** (unggah atau pilih) atau **Dari URL**.
- Isi **teks alternatif (alt)** di Media Library. Ini penting untuk SEO dan pembaca tunanetra.
- Untuk menambah **keterangan (caption)** di bawah gambar, klik gambarnya lalu tombol **Keterangan gambar**.
- Di situs, pembaca bisa mengklik gambar untuk memperbesar ke layar penuh (zoom).
- Gambar otomatis dikonversi ke WebP dan dibuat beberapa ukuran supaya cepat dimuat.

---

## 9. Video YouTube

Klik tombol **Embed YouTube**, lalu tempel alamat video (`https://www.youtube.com/watch?v=...` atau `https://youtu.be/...`). Video tampil responsif 16:9. Hanya YouTube yang diizinkan, demi keamanan.

---

## 10. Tabel

Klik tombol **Tabel** → **Sisipkan tabel 3×3**. Dari menu yang sama bisa menambah atau menghapus baris dan kolom. Baris pertama menjadi judul kolom.

Contoh hasil:

| Port | Fungsi |
|---|---|
| 8291 | Winbox |
| 80 | WebFig |
| 22 | SSH |

Tabel bisa juga dibuat dengan menempel Markdown seperti di atas.

---

## 11. Garis pemisah

Ketik `---` di baris kosong, atau klik tombol **Garis pemisah**. Pakai garis pemisah untuk memisahkan bagian yang sangat berbeda.

---

## 12. Menempel & mengimpor

- **Tempel dari Word / Google Docs**: tebal, miring, heading, daftar, dan tabel ikut terbawa. Warna dan font dari dokumen asal dibuang, supaya tampilan seragam dengan tema.
- **Tempel Markdown**: langsung diubah menjadi format, misalnya `## Judul` menjadi heading.
- **Impor Markdown** (ikon dokumen): untuk menempel satu artikel Markdown utuh.
- **Edit HTML** (ikon `</>` di kanan toolbar): menyunting HTML langsung. Tag yang tidak aman, seperti `<script>`, `onclick`, atau iframe selain YouTube, otomatis dibuang saat disimpan.

---

## 13. Pintasan keyboard

| Aksi | Pintasan |
|---|---|
| Tebal / miring / garis bawah | `Ctrl+B` / `Ctrl+I` / `Ctrl+U` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Baris baru dalam paragraf yang sama | `Shift+Enter` |
| Masuk / keluar sub-daftar | `Tab` / `Shift+Tab` |
| Keluar dari kotak atau kutipan | `Enter` di baris kosong terakhir |
| Keluar dari blok kode | `Enter` tiga kali di akhir blok kode |

(Di Mac, `Ctrl` diganti `Cmd`.)

---

## 14. Contoh artikel lengkap (Markdown)

Tempel contoh ini lewat **Impor Markdown** untuk melihat semua format sekaligus:

````markdown
Router Mikrotik baru belum punya password. Di artikel ini kita amankan dalam 5 menit.

## Login pertama kali

1. Buka **Winbox**, lalu klik tab **Neighbors**.
2. Pilih router, isi user `admin`, kosongkan password.
3. Klik **Connect**.

<div class="callout callout-warning">
<p>Ganti password sesudah masuk</p>
<p>Password kosong berarti siapa pun yang terhubung ke jaringan Anda bisa mengambil alih router.</p>
</div>

## Mengganti password

Buka menu **System → Users**, atau jalankan perintah ini di Terminal:

```
/user set admin password=PasswordKuatAnda
```

<div class="callout callout-tip">
<p>Tips</p>
<p>Pakai minimal 12 karakter campuran huruf, angka, dan simbol.</p>
</div>

## Port yang perlu diketahui

| Port | Fungsi |
|---|---|
| 8291 | Winbox |
| 80 | WebFig |

> Keamanan jaringan dimulai dari password yang kuat.
````

---

## 15. Kebiasaan menulis yang baik

- Paragraf pendek, 2–4 kalimat. Pembaca di HP lebih nyaman.
- Satu ide per bagian H2. Pakai H3 kalau satu bagian terlalu panjang.
- Langkah berurutan → daftar bernomor. Pilihan atau ciri-ciri → daftar poin.
- Pakai kotak **Perhatian** atau **Penting** secukupnya, maksimal 2–3 per artikel, supaya tetap menarik perhatian.
- Isi **Ringkasan** (excerpt) dan **SEO** di panel samping editor sebelum terbit.
