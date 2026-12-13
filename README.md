# TawaiEvent 🎪

Aplikasi web untuk **event organizer** merancang susun atur majlis secara **2D & 3D**.
Pengguna hanya perlu **seret (drag)** barang — khemah, kerusi, meja, pentas, pintu gerbang dan lain-lain —
ke atas pelan tapak, kemudian susun, putar dan ubah saiz.

## Ciri utama

- **Katalog 26 barang 3D terbina** (dimodelkan secara prosedur, tanpa fail luar):
  - Khemah: **Piramid** 20×20 kaki & kanopi 10×10 kaki, **Arabic** 20×20 kaki, **Politent** 40 kaki lebar dengan **1–8 bay** (setiap bay 20 kaki; tiang hanya pada rangka bay: 1 bay = 4 kaki, 2 bay = 6 kaki, 3 bay = 8 kaki) — pilih dalam Sifat atau chat *"letak khemah politent 3 bay"*
  - Perabot: kerusi banquet, kerusi plastik, sofa VIP, meja bulat, **set meja bulat dengan 2–12 kerusi** mengelilingi meja (klik mana-mana meja bulat → "Kerusi mengelilingi meja": Tiada atau 2–12; kerusi berasingan di sekeliling meja boleh digabung jadi set dengan satu klik; atau chat *"letak 5 set meja dengan 6 kerusi"*, *"tukar set meja jadi 8 kerusi"*), meja panjang, meja buffet
  - Pentas & hiasan: pentas 8×4 m dengan tangga, pelamin, **pintu gerbang** "Selamat Datang", backdrop, karpet merah, pasu pokok, rostrum
  - Booth & pameran: **booth pameran 3×3 m** (shell scheme: dinding putih, tiang & fasia berwarna, papan nama, kaunter, 2 kerusi lipat) — cth. *"letak 6 booth pameran sebaris"*
  - Kenderaan: **van kaunter bergerak** (hitam berjalur kuning, rak bumbung) & **lori bomba** (kabin berkembar, pintu gulung, siren, meriam air) — cth. *"letak lori bomba di belakang"*
  - Sukan & permainan: **padang bola sepak mini 36×18 m** (garisan + 2 gol), **gol bola sepak 5×2 m** berjaring, **bola sepak**, **kon latihan**, **lorong boling kelapa** (10 botol + kelapa), figura **peserta** (jersi & songkok / bertudung, warna jersi boleh tukar) dan **bendera bunting 8 m** — cth. *"letak padang bola"*, *"letak 10 kon sebaris"*, *"letak 20 peserta depan pentas"*, *"letak bendera bunting di belakang"*
  - Teknikal & kemudahan: speaker, skrin LED, kipas misting, genset, tandas mudah alih, tiang Q
- **Seret & lepas** dari katalog ke pelan; seret barang untuk alih, seret gelang oren untuk putar
- **Pilih banyak & kumpulan** 🔗: Shift/Ctrl + klik, Shift + seret kotak di kawasan kosong, Ctrl+A, atau butang **☑ Pilih banyak** (telefon: ketik satu demi satu). Barang yang dipilih bergerak, berputar (bulatan oren) dan besar/kecil (bucu kotak) bersama. **🔗 Kumpul** (Ctrl+G) menjadikannya kumpulan kekal — klik mana-mana ahli = pilih semua; Alt + klik = satu barang sahaja; Ctrl+Shift+G = leraikan. Chat: *"kumpulkan semua booth"*, *"pilih semua kerusi"*, *"leraikan kumpulan"*
- **Besar / kecil** mana-mana barang: seret pemegang pada barang dipilih (bucu = sama rata, bulatan sisi = regang lebar/panjang), butang **− / +** dan **50%–200%** dalam panel kanan (boleh guna pada semua barang sejenis), atau chat *"besarkan pentas 20%"*, *"kecilkan khemah 2 separuh"*, *"besarkan semua booth 1.5 kali"*, *"jadikan pentas 10 x 5 m"*, *"saiz asal pentas"*
- **Nama barang** 🏷: beri setiap barang nama sendiri (panel kanan → "Nama barang", atau chat *"khemah 1 untuk bomba, khemah 2 untuk askar"*, *"nomborkan semua khemah"*). Nama tertera atas barang dalam 2D/3D, PNG & video (butang **🏷 Nama** / kekunci N untuk sorok), dan boleh dirujuk dalam arahan lain: *"letak 10 kerusi bawah khemah askar"*
- **Pelan 2D** (pandangan atas, berskala meter) dan **paparan 3D** bebas
- Sembunyi bumbung khemah (`B`) untuk susun kerusi/meja di bawahnya
- Ubah saiz sebenar (meter), warna fabrik, label/nota
- **Langsir (scallop) khemah** — gaya swag seperti khemah majlis sebenar: jalur kain rata di atas, kain berkedut diikat di tengah setiap sisi dan melendut ke kedua-dua bucu (satu swag setiap ~10 kaki: 2 pada sisi 20 kaki, 4 pada sisi 40 kaki); tiada / 1 lapis / 2 lapis (lapisan bawah lebih labuh di belakang) + pilihan **kain tutup tiang** (dikumpul di bucu atas, mengembang berkedut hingga ke tanah), warna setiap lapisan dipilih sendiri; boleh guna pada semua khemah sejenis sekali gus atau melalui chat (*"langsir khemah arabic 2 lapis putih emas"*)
- **Susun berulang (grid)** — cth. 10 baris × 20 kerusi dengan satu klik; pilih arah ulangan: lajur ke **Kiri / Tengah / Kanan**, baris ke **Belakang / Tengah / Depan** (lakaran kecil tunjuk kedudukan barang asal)
- Buat asal / buat semula, snap grid 0.5 m & putaran 15°
- **Senarai barang & anggaran kos** (RM/unit) → eksport CSV untuk sebut harga
- Simpan/buka pelan (`.tawai.json`), autosimpan dalam pelayar, eksport **PNG** & **GLB**
- **🎥 Rakam video pelan** — kamera bergerak sendiri (pusing 360°, turun dari atas, pandangan tetamu), 720p/1080p, landskap / potret (Status, Reels) / segi empat. Setiap bingkai di-render lalu dikod terus ke **MP4 30 fps** dalam pelayar (WebCodecs + `mp4-muxer`), jadi video tetap lancar walaupun telefon perlahan; pelayar lama menggunakan rakaman masa nyata (MediaRecorder). Video boleh disimpan atau dikongsi terus (WhatsApp dll.)
- **🎬 Video berbabak (walkthrough)** — alih kamera ke sudut pilihan dan tekan **＋ Babak** (atau taip *"tambah babak"*); ulang untuk setiap sudut. Setiap babak ada tempoh & gerakan (diam, zum masuk, pusing perlahan, naik ke atas); kamera bergerak lancar dari babak ke babak. Boleh pratonton dahulu, susun semula, dan babak disimpan bersama pelan
- **Muat naik model 3D sendiri** (GLB, GLTF, OBJ, STL, JSON spec) ke *Koleksi Saya* untuk digunakan dalam semua pelan akan datang, dengan pengesanan unit (m/cm/mm/inci/kaki)
- **Jana model 3D dengan Codex CLI** — tulis penerangan (cth. *"Khemah kanopi 3×3 warna merah putih"*), **atau ambil/pilih gambar barang** (sehingga 3 gambar, penerangan jadi pilihan); pelayan menjalankan `codex exec` yang menghasilkan model 3D dan menyimpannya ke koleksi

## Mula

Keperluan: Node.js 20+.

```bash
npm install
```

```bash
npm run dev
```

Buka http://localhost:5173 (API berjalan di port 8787).

Mod produksi (satu pelayan menghidangkan app + API di http://localhost:8787):

```bash
npm run preview
```

## Sambungan Codex CLI

1. Pasang Codex CLI:

   ```bash
   npm i -g @openai/codex
   ```

2. Log masuk (akaun ChatGPT) atau tetapkan `OPENAI_API_KEY`:

   ```bash
   codex login
   ```

3. Jalankan semula `npm run dev`. Dialog **✨ Jana 3D dengan Codex** akan menunjukkan versi Codex yang dikesan.

### Cara ia berfungsi

1. Pelayan mencipta folder kerja terasing `data/jobs/<id>/` berisi `SCHEMA.md` (format model) dan `TASK.md`.
2. Ia menjalankan:
   `codex exec --skip-git-repo-check --sandbox workspace-write --output-last-message … [--image rujukan-1.jpg …] -- "<arahan>"`
   Codex hanya boleh menulis dalam folder itu. Jika pengguna memasukkan gambar, gambar itu (dikecilkan ke ±1600 px di telefon/pelayar) dihantar dengan `--image` dan Codex diminta meniru bentuk, bahagian dan warnanya. Gambar pertama disimpan bersama model (`data/models/<id>-rujukan.jpg`).
3. Codex menulis `model.json` — model 3D yang dibina daripada bentuk asas (box, cylinder, cone, sphere, torus, pyramid, plane, lathe, capsule) dalam unit meter.
4. Pelayan mengesahkan & membersihkan JSON (`shared/spec.js`), menyimpannya ke `data/models/`, dan menambahnya ke *Koleksi Saya*.
5. App memaparkan model itu dalam 3D; ia boleh diseret ke mana-mana pelan.

Anda juga boleh menjana `model.json` di luar app (contohnya terus dengan Codex) dan memuat naiknya melalui **Muat Naik Model 3D**.

### Pemboleh ubah persekitaran

| Pemboleh ubah | Lalai | Keterangan |
| --- | --- | --- |
| `PORT` | `8787` | Port pelayan API |
| `HOST` | `127.0.0.1` | Alamat dengar (guna `0.0.0.0` untuk rangkaian) |
| `DATA_DIR` | `./data` | Lokasi koleksi model & `library.json` |
| `MAX_UPLOAD_MB` | `80` | Had saiz fail muat naik |
| `CODEX_BIN` | `codex` | Laluan binari Codex CLI |
| `CODEX_MODEL` | – | Model untuk Codex (`--model`) |
| `CODEX_EXTRA_ARGS` | – | Argumen tambahan untuk `codex exec` |
| `CODEX_TIMEOUT_MS` | `600000` | Had masa setiap penjanaan |
| `CODEX_MAX_JOBS` | `2` | Bilangan penjanaan serentak |
| `CODEX_KEEP_JOBS` | – | `1` = simpan folder kerja selepas siap (untuk nyahpepijat) |
| `CODEX_MOCK` | – | `1` = mod demo tanpa Codex (model contoh ringkas, bukan AI) |

## Pintasan papan kekunci

| Kekunci | Tindakan |
| --- | --- |
| `V` | Tukar 2D / 3D |
| `B` | Tunjuk / sembunyi bumbung khemah |
| `R` / `Shift+R` | Putar barang dipilih ±15° |
| Anak panah (`Shift` = 1 m) | Alih barang 0.1 m |
| `Ctrl+D` | Salin barang |
| `Delete` | Padam barang |
| `Ctrl+Z` / `Ctrl+Y` | Buat asal / buat semula |
| `Alt` semasa seret | Tanpa snap |

## Struktur projek

```
server/            Pelayan Express: koleksi model + integrasi Codex CLI
  index.js         Laluan API (/api/library, /api/codex/…)
  codex.js         Menjalankan `codex exec` & memantau tugasan
  library.js       Penyimpanan data/library.json & fail model
shared/spec.js     Format model JSON (pengesahan + dokumentasi untuk Codex)
src/
  catalog/         Model 3D terbina, pemuat GLB/OBJ/STL/spec, thumbnail
  components/      Toolbar, katalog (Sidebar), Scene 3D, Inspector, dialog
  store.js         Keadaan pelan (zustand), sejarah buat asal
```
