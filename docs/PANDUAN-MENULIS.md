# Panduan Menulis Artikel di Widiverse

Panduan ini untuk penulis. Isinya cara memakai editor artikel dan **kode siap salin** untuk setiap jenis blok: kotak info, tips, peringatan, bahaya, kode program, tabel, gambar, video, dan lainnya.

Ada tiga cara menulis, dan ketiganya bisa dicampur dalam satu artikel:

| Cara | Kapan dipakai |
|---|---|
| **Tombol toolbar** di atas editor | Paling mudah, cukup klik. Disarankan. |
| **Edit HTML** (ikon `</>` bertanda dokumen, di kanan toolbar) | Untuk menempel kode HTML dari panduan ini. |
| **Impor Markdown** (ikon dokumen dengan panah) | Untuk menempel tulisan dari Notepad, Obsidian, ChatGPT, dan sejenisnya. |

> **Penting tentang mode Edit HTML.** Saat Anda kembali dari mode HTML ke mode visual, editor membaca ulang kodenya. Kode yang **tidak dikenal editor akan dibuang**. Karena itu, pakai hanya kode yang ada di panduan ini (lihat bagian "Yang tidak didukung" di bawah).

---

## 1. Kotak Info, Tips, Peringatan, dan Bahaya (callout)

Ada **4 jenis** kotak:

| Jenis | Warna | Kelas HTML | Judul otomatis | Dipakai untuk |
|---|---|---|---|---|
| Info | Biru | `callout callout-info` | Info | Keterangan tambahan, konteks |
| Tips | Hijau | `callout callout-tip` | Tips | Saran, cara yang lebih cepat |
| Perhatian (*warning*) | Oranye | `callout callout-warning` | Perhatian | Hal yang perlu diwaspadai |
| Penting / bahaya (*danger*) | Merah | `callout callout-danger` | Penting | Risiko kehilangan data, kesalahan fatal |

### Cara A: lewat tombol (disarankan)

1. Taruh kursor di **baris kosong**.
2. Klik tombol **Kotak info / peringatan** (ikon balon percakapan dengan tanda seru) di toolbar.
3. Pilih jenisnya: *Info (biru)*, *Tips (hijau)*, *Perhatian (oranye)*, atau *Penting / bahaya (merah)*.
4. Kotak langsung muncul dengan judul. Kursor sudah berada di baris kedua, jadi Anda bisa langsung mengetik isinya.

Cara lain:
- **Mengubah paragraf yang sudah ada menjadi kotak:** blok (sorot) paragrafnya, lalu klik tombol yang sama dan pilih jenisnya.
- **Mengganti jenis kotak:** taruh kursor di dalam kotak, lalu pilih jenis lain.
- **Menghapus kotak** (teksnya tetap ada): taruh kursor di dalam kotak, klik tombolnya, lalu pilih **Hapus kotak**.
- **Keluar dari kotak** untuk menulis paragraf biasa di bawahnya: tekan `Enter` dua kali di baris kosong terakhir di dalam kotak.

### Cara B: lewat kode (Edit HTML)

Aturannya:
- **Paragraf pertama** di dalam kotak menjadi **judul**: tebal, berwarna, dan berikon.
- Paragraf berikutnya adalah **isi**.
- Kalau kotak hanya berisi **satu paragraf**, paragraf itu tampil sebagai teks biasa dengan ikon, tanpa judul tebal.

**Info**
```html
<div class="callout callout-info">
  <p>Info</p>
  <p>Fitur ini tersedia mulai versi 2.0.</p>
</div>
```

**Tips**
```html
<div class="callout callout-tip">
  <p>Tips</p>
  <p>Tekan <code>Ctrl + S</code> untuk menyimpan lebih cepat.</p>
</div>
```

**Perhatian (warning)**
```html
<div class="callout callout-warning">
  <p>Perhatian</p>
  <p>Tutup semua aplikasi sebelum memulai pembaruan.</p>
</div>
```

**Penting / bahaya (danger)**
```html
<div class="callout callout-danger">
  <p>Penting</p>
  <p>Perintah ini <strong>menghapus seluruh data</strong> dan tidak bisa dibatalkan. Buat backup terlebih dahulu.</p>
</div>
```

**Judul bebas, isi lebih dari satu paragraf, dan daftar**
```html
<div class="callout callout-warning">
  <p>Sebelum mengedit Registry</p>
  <p>Kesalahan di Registry bisa membuat Windows tidak mau menyala.</p>
  <ul>
    <li>Buat <em>System Restore Point</em> terlebih dahulu.</li>
    <li>Ikuti langkahnya persis, jangan mengubah nilai lain.</li>
  </ul>
</div>
```

**Kotak satu baris (tanpa judul)**
```html
<div class="callout callout-tip">
  <p>Artikel ini diperbarui untuk Windows 11 versi 24H2.</p>
</div>
```

---

## 2. Judul dan subjudul

Pakai **H2** untuk bagian utama dan **H3** untuk sub-bagian. Jangan memakai H1 di isi artikel, karena judul artikel sudah otomatis menjadi H1.

```html
<h2>Cara Pertama: Lewat Pengaturan</h2>
<h3>Langkah 1 – Buka Settings</h3>
```

Plugin **Daftar isi** dibuat otomatis dari H2 dan H3, kalau jumlahnya mencukupi. Jadi subjudul yang rapi sekaligus menghasilkan daftar isi yang rapi.

Di toolbar, pilih lewat menu **Paragraf ▾** di ujung kiri.

---

## 3. Format teks

| Hasil | Tombol / pintasan | Kode HTML | Markdown |
|---|---|---|---|
| **Tebal** | `Ctrl + B` | `<strong>teks</strong>` | `**teks**` |
| *Miring* | `Ctrl + I` | `<em>teks</em>` | `*teks*` |
| <u>Garis bawah</u> | `Ctrl + U` | `<u>teks</u>` | – |
| ~~Coret~~ | tombol **Coret** | `<s>teks</s>` | `~~teks~~` |
| `kode inline` | tombol **Kode inline** | `<code>teks</code>` | `` `teks` `` |
| <mark>Stabilo</mark> | tombol **Stabilo** | `<mark>teks</mark>` | – |
| Pangkat: x<sup>2</sup> | tombol **Pangkat** | `x<sup>2</sup>` | – |
| Indeks: H<sub>2</sub>O | tombol **Indeks** | `H<sub>2</sub>O` | – |
| Rata tengah / kanan | tombol **Perataan teks** | `<p style="text-align: center">teks</p>` | – |
| Tautan | tombol **Tautan** | `<a href="https://contoh.com">teks</a>` | `[teks](https://contoh.com)` |

**Tautan yang dibuka di tab baru:**
```html
<a href="https://contoh.com" target="_blank">Buka situs resmi</a>
```
Kalau plugin **Tautan luar di tab baru** aktif, semua tautan ke situs lain otomatis terbuka di tab baru, jadi `target` tidak perlu ditulis.

**Tombol dan kombinasi keyboard** ditulis sebagai kode inline: `Win + R`, `Ctrl + Shift + Esc`.
```html
Tekan <code>Win + R</code>, ketik <code>regedit</code>, lalu tekan <code>Enter</code>.
```

---

## 4. Daftar (list)

**Daftar poin**
```html
<ul>
  <li>Windows 10</li>
  <li>Windows 11</li>
</ul>
```

**Daftar bernomor (langkah-langkah)**
```html
<ol>
  <li>Buka <strong>Start</strong>.</li>
  <li>Ketik <code>cmd</code>.</li>
  <li>Pilih <strong>Run as administrator</strong>.</li>
</ol>
```

**Daftar bertingkat**
```html
<ul>
  <li>Perangkat keras
    <ul>
      <li>RAM minimal 8 GB</li>
      <li>SSD 256 GB</li>
    </ul>
  </li>
</ul>
```

Di editor visual, tekan `Tab` untuk masuk satu tingkat dan `Shift + Tab` untuk keluar.

---

## 5. Blok kode program

Pakai tombol **Blok kode**, atau kode berikut. Tulis nama bahasanya di `class="language-…"`.

```html
<pre><code class="language-bash">sudo apt update
sudo apt upgrade -y</code></pre>
```

```html
<pre><code class="language-powershell">Get-Process | Sort-Object CPU -Descending | Select-Object -First 5</code></pre>
```

Nama bahasa yang umum: `bash`, `powershell`, `cmd`, `javascript`, `typescript`, `python`, `php`, `html`, `css`, `json`, `sql`, `yaml`.

Catatan:
- Kalau plugin **Salin kode** aktif, setiap blok kode otomatis mendapat tombol **Salin**.
- Di dalam blok kode, karakter `<`, `>`, dan `&` harus ditulis `&lt;`, `&gt;`, dan `&amp;` (hanya di mode Edit HTML). Lewat tombol **Blok kode** atau Impor Markdown, cukup ketik biasa.

Dalam Markdown:
````markdown
```bash
sudo apt update
```
````

---

## 6. Kutipan

```html
<blockquote>
  <p>Tulisan yang baik adalah tulisan yang mudah dipahami.</p>
</blockquote>
```
Markdown: `> Tulisan yang baik adalah tulisan yang mudah dipahami.`

Gunakan **kutipan** untuk mengutip ucapan atau tulisan orang lain. Untuk peringatan atau catatan, pakai **kotak callout** (bagian 1).

---

## 7. Gambar

Cara termudah: tombol **Gambar** di toolbar (upload atau pilih dari Media). Untuk menambah keterangan di bawah gambar, klik gambarnya lalu tombol **Keterangan gambar (caption)**.

Kodenya:
```html
<figure>
  <img src="/uploads/2026/12/contoh.webp" alt="Menu klik kanan klasik di Windows 11">
  <figcaption>Menu klik kanan setelah dikembalikan ke versi klasik.</figcaption>
</figure>
```

- **Selalu isi `alt`** dengan deskripsi singkat gambar. Ini penting untuk SEO dan pembaca tunanetra.
- Kalau plugin **Zoom gambar** aktif, gambar di artikel bisa diklik untuk diperbesar.

---

## 8. Video YouTube

Pakai tombol **Embed YouTube** lalu tempel tautan videonya. Kodenya:

```html
<div data-youtube-video>
  <iframe src="https://www.youtube-nocookie.com/embed/ID_VIDEO" width="640" height="360" allowfullscreen></iframe>
</div>
```

Ganti `ID_VIDEO` dengan kode video, yaitu bagian setelah `v=` pada tautan YouTube. Demi keamanan, **hanya YouTube** yang diizinkan; iframe dari situs lain akan dihapus otomatis.

---

## 9. Tabel

Pakai tombol **Tabel**, atau kode berikut:

```html
<table>
  <thead>
    <tr><th>Versi</th><th>Rilis</th><th>Status</th></tr>
  </thead>
  <tbody>
    <tr><td>Windows 10</td><td>2015</td><td>Dukungan berakhir 2025</td></tr>
    <tr><td>Windows 11</td><td>2021</td><td>Didukung</td></tr>
  </tbody>
</table>
```

Markdown (lewat **Impor Markdown**):
```markdown
| Versi | Rilis | Status |
|---|---|---|
| Windows 10 | 2015 | Dukungan berakhir 2025 |
| Windows 11 | 2021 | Didukung |
```

---

## 10. Garis pemisah

Tombol **Garis pemisah**, atau kode `<hr>`. Di Markdown: `---` pada baris tersendiri.

---

## 11. Blok pakai ulang (`[blok:kode]`)

Untuk konten yang sama di banyak artikel, misalnya ajakan berlangganan, promo, atau disclaimer:

1. Buat bloknya di admin → **Blok**, lalu beri **kode**, misalnya `promo-kopi`.
2. Di artikel, klik tombol **Sisipkan blok** dan pilih bloknya. Bisa juga ketik langsung di baris tersendiri:
   ```
   [blok:promo-kopi]
   ```
3. Kalau isi blok diubah di menu **Blok**, semua artikel yang memakainya ikut berubah.

Blok boleh berisi kotak callout. Misalnya blok `disclaimer-registry` berisi kotak **Penting** yang dipakai di semua tutorial Registry.

---

## 12. Menulis dengan Markdown (Impor Markdown)

Klik **Impor Markdown**, tempel teks, lalu klik **Terapkan**. Contoh lengkap:

````markdown
## Cara Mengaktifkan Fitur X

Fitur ini **tersembunyi** secara bawaan. Ikuti langkah berikut:

1. Buka *Settings*.
2. Pilih **System → About**.
3. Jalankan perintah di bawah.

```powershell
reg add "HKCU\Software\Contoh" /v Aktif /t REG_DWORD /d 1 /f
```

> Sumber: dokumentasi resmi Microsoft.

<div class="callout callout-warning">
  <p>Perhatian</p>
  <p>Restart komputer setelah menjalankan perintah.</p>
</div>
````

Kotak callout **tidak punya sintaks Markdown**. Tulis memakai kode HTML seperti contoh di atas; kode HTML di dalam Markdown tetap dibaca.

---

## 13. Akordeon dan tanya jawab (FAQ)

Klik tombol **Akordeon / FAQ** di toolbar:

- **Akordeon (buka-tutup)**: untuk isi panjang yang tidak semua pembaca perlukan.
- **Tanya jawab (FAQ)**: satu pertanyaan per kotak. Judulnya pertanyaan, isinya jawaban. Pertanyaan dan jawaban ini juga dikirim ke mesin pencari sebagai data terstruktur FAQ.

Di editor isinya selalu terbuka; di situs pembaca mengkliknya untuk membuka.

```html
<details>
  <summary>Judul akordeon</summary>
  <div data-type="detailsContent"><p>Isi yang bisa dibuka dan ditutup.</p></div>
</details>

<details class="faq">
  <summary>Apakah aman menghapus folder Temp?</summary>
  <div data-type="detailsContent"><p>Aman, selama semua program sudah ditutup.</p></div>
</details>
```

---

## 14. Seri artikel dan "Baca juga"

**Seri** dipakai untuk tutorial bersambung. Di panel samping editor, buka **Seri**, ketik nama seri (atau pilih yang sudah ada), lalu isi **Bagian ke-**. Kotak daftar bagian muncul di awal artikel setelah ada minimal dua artikel terbit dalam seri itu.

**Baca juga** muncul sendiri di akhir artikel, berisi artikel terbaru dari **kategori yang sama**. Tidak perlu ditulis manual, cukup pastikan kategorinya benar. Judul dan jumlahnya diatur di **Plugin → Baca juga**.

---

## 15. Menempel dari aplikasi lain

- **Dari Word / Google Docs**: tebal, miring, heading, daftar, dan tabel ikut terbawa. Warna dan font dari dokumen asal dibuang supaya tampilan seragam dengan tema.
- **Teks Markdown** yang ditempel langsung diubah menjadi format, misalnya `## Judul` menjadi heading.

---

## 16. Pintasan keyboard

| Aksi | Pintasan |
|---|---|
| Tebal / miring / garis bawah | `Ctrl+B` / `Ctrl+I` / `Ctrl+U` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Simpan (draf tetap draf, artikel terbit diperbarui) | `Ctrl+S` |
| Baris baru dalam paragraf yang sama | `Shift+Enter` |
| Masuk / keluar sub-daftar | `Tab` / `Shift+Tab` |
| Keluar dari kotak atau kutipan | `Enter` di baris kosong terakhir |
| Keluar dari blok kode | `Enter` tiga kali di akhir blok kode |

(Di Mac, `Ctrl` diganti `Cmd`.)

---

## 17. Yang tidak didukung

Format berikut **dibuang** saat Anda kembali dari mode Edit HTML atau saat menyimpan. **Teksnya tetap ada**, hanya formatnya yang hilang:

| Tidak bisa | Gantinya |
|---|---|
| Warna teks, ukuran huruf, `style="…"` (selain `text-align`) | Subjudul (H2/H3) atau kotak callout |
| `<kbd>` untuk tombol keyboard | `<code>` (bagian 3) |
| Kelas callout lain (`callout-note`, `callout-success`, dll.) | Hanya `info`, `tip`, `warning`, `danger`; kelas lain berubah menjadi **info** |
| Iframe selain YouTube (Google Maps, Spotify, dll.) | Tautan biasa |
| Script, form, tombol HTML | Tidak diizinkan demi keamanan |

---

## 18. Contoh artikel lengkap (tempel di Edit HTML)

```html
<p>Windows 11 menyembunyikan menu klik kanan lama di balik <strong>Show more options</strong>. Panduan ini mengembalikannya dalam 2 menit.</p>

<div class="callout callout-info">
  <p>Info</p>
  <p>Cara ini hanya berlaku untuk akun Anda sendiri, bukan seluruh pengguna komputer.</p>
</div>

<h2>Cara 1 – Lewat Command Prompt</h2>
<ol>
  <li>Tekan <code>Win + R</code>, ketik <code>cmd</code>, lalu tekan <code>Enter</code>.</li>
  <li>Tempel perintah berikut, lalu tekan <code>Enter</code>:</li>
</ol>
<pre><code class="language-cmd">reg add "HKCU\Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}\InprocServer32" /f /ve</code></pre>

<div class="callout callout-warning">
  <p>Perhatian</p>
  <p>Restart Windows Explorer atau komputer agar perubahan terlihat.</p>
</div>

<h2>Cara Mengembalikan ke Menu Baru</h2>
<pre><code class="language-cmd">reg delete "HKCU\Software\Classes\CLSID\{86ca1aa0-34aa-4e8b-a509-50c905bae2a2}" /f</code></pre>

<div class="callout callout-danger">
  <p>Penting</p>
  <p>Jangan menghapus kunci Registry lain selain yang tertulis di sini.</p>
</div>

<div class="callout callout-tip">
  <p>Tips</p>
  <p>Simpan kedua perintah di file <code>.bat</code> agar bisa berganti menu dengan sekali klik.</p>
</div>
```

---

## 19. Kebiasaan menulis yang baik

- Paragraf pendek, 2–4 kalimat. Pembaca di HP lebih nyaman.
- Satu ide per bagian H2. Pakai H3 kalau satu bagian terlalu panjang.
- Langkah berurutan → daftar bernomor. Pilihan atau ciri-ciri → daftar poin.
- Pakai kotak **Perhatian** atau **Penting** secukupnya, maksimal 2–3 per artikel, supaya tetap menarik perhatian.
- Isi **Ringkasan** (excerpt) dan **SEO** di panel samping editor sebelum terbit.

---

## 20. Daftar periksa sebelum menerbitkan

- [ ] Judul jelas, dan **slug** (permalink) pendek tanpa kata tidak penting.
- [ ] Isi memakai subjudul **H2/H3** berurutan.
- [ ] Semua gambar punya **alt** dan, bila perlu, keterangan.
- [ ] Peringatan penting memakai kotak **Perhatian** atau **Penting**, bukan sekadar huruf tebal.
- [ ] **Ringkasan (excerpt)** dan bagian **SEO** sudah diisi.
- [ ] Ada **kategori**, **tag**, dan **gambar unggulan**.
- [ ] Sudah dicek lewat **Pratinjau**.
