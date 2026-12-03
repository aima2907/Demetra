![alt text](image.png)# SPESIFIKASI LENGKAP — Smart Irrigation Sawah AWD (Miniatur)

**Proyek:** PKJ — Sistem Irigasi Sawah Otomatis berbasis AWD
**NIM:** 3125521033 — Rifqi Aditya
**Dosen:** Bu Amma Liesvarastranta Haz
**Revisi:** 4.3 — keputusan A1 (Rp305.000) + konsistensi lintas bab · dokumen tunggal, menggantikan semua revisi sebelumnya
**Target alat:** miniatur/demo, bukan sawah sungguhan
**Status:** siap dipakai untuk desain skematik & PCB

---

## 0. Cara Pakai Dokumen Ini

Dokumen ini adalah **single source of truth**. Semua angka, pin, nilai komponen, dan aturan
desain sudah final. Kalau ada yang berbeda dengan dokumen lain di folder ini, dokumen ini
yang menang.

Untuk AI/desainer (opencode): langsung menuju §6 (skematik) dan §7 (PCB). Semua net sudah
diberi nama, semua nilai komponen sudah dihitung, semua aturan fabrikasi sudah tercatat.
Jangan mengubah pin assignment tanpa alasan teknis yang jelas.

---

## 1. Ringkasan Proyek

Miniatur petak sawah di dalam bak triplek 60 × 40 × 25 cm, diisi tanah dan tanaman.
Empat sensor membaca kondisi lapangan, ESP8266 mengambil keputusan berdasarkan metode
**AWD (Alternate Wetting and Drying)**, dua pompa DC mengisi dan membuang air, dan semua
data tampil di dashboard web.

**Nilai jual proyek:** pompa **tidak** menyala walaupun tanah kering kalau sensor hujan
mendeteksi sedang hujan. Ini keputusan berbasis kondisi, bukan sekadar timer.

| Parameter | Sensor | Satuan |
|---|---|---|
| Ketinggian genangan | HC-SR04 di atas tabung AWD | cm (bisa negatif) |
| Kelembaban tanah | Capacitive Soil Moisture v1.2 | % |
| Curah hujan | Raindrop sensor (output AO) | hujan / tidak |
| Suhu & RH udara | DHT22 / DHT11 (A1 pakai DHT11) | °C, %RH |

| Aktuator | Kendali |
|---|---|
| Pompa isi | Relay CH1 |
| Pompa buang | Relay CH2 |

---

## 2. Ruang Lingkup

**Termasuk:**
- 4 parameter sensor + 2 pompa + logika AWD
- PCB carrier board custom (wajib dari dosen)
- Firmware ESP8266 + MQTT
- Dashboard web (FastAPI + React)
- **Prakiraan cuaca via API (BMKG + Open-Meteo)** — tanpa hardware tambahan, biaya Rp0
- Miniatur fisik dari triplek

**Tidak termasuk:**
- Sawah sungguhan, pompa AC 220 V, instalasi listrik lapangan
- Sensor pH, turbidity, TDS
- Kontrol irigasi berbasis citra/satelit

---

## 3. Skala Miniatur & Hitungan Air

| Item | Nilai |
|---|---|
| Bak luar | 60 × 40 × 25 cm (triplek 9 mm) |
| Bak dalam (setelah dinding + liner) | ± 56 × 36 cm |
| Luas permukaan | 0,20 m² |
| Genangan target | 5 cm |
| Volume efektif | ± 8–10 L |
| Pompa 12 V 3 W (1,2 L/menit) | isi penuh ± 8–9 menit |
| Berat total saat terisi | ± 25 kg |

---

## 4. Arsitektur Sistem

```
┌────────────────────────────────────────────────────┐
│                   MINIATUR SAWAH                   │
│ HC-SR04 ──── level air (tabung AWD)                │
│ Soil ─────── kelembaban tanah                      │
│ Rain ─────── deteksi hujan                         │
│ DHT11/22 ─── suhu & RH                             │
└────────────────────────┬───────────────────────────┘
                          │
             ┌────────────▼───────────┐
             │  ADS1115 (ADC 16-bit)  │
             └────────────────────────┘
                          │ I²C
             ┌────────────▼───────────┐             ┌──────────────┐
             │    ESP8266 NodeMCU     │─── WiFi ──► │     MQTT     │
             └────────────────────────┘             └──────────────┘
                          │ GPIO                            │
             ┌────────────▼───────────┐             ┌───────▼──────┐
             │       Relay 2ch        │             │   FastAPI    │──► React Dashboard
             └───┬─────────────────┬──┘             └──────────────┘
                 │                 │
           ┌─────▼─────┐     ┌─────▼───────┐
           │ Pompa isi │     │ Pompa buang │
           └───────────┘     └─────────────┘
```

---

## 5. BOM Final

**Angka yang dipakai proyek ini: §5.5 tingkat A1 — ± Rp305.000.**
(PCB Rp77.000 dan media miniatur ± Rp141.000 di luar angka itu.)

Tabel A–F di bawah adalah **harga pasar lengkap sebelum pemangkasan** (Rp580.500 wajib,
Rp626.500 dengan finishing). Fungsinya sebagai acuan harga satuan per komponen, bukan
target belanja. Target belanja ada di §5.4 dan §5.5.

> **Koreksi dari revisi 4.0:** BOM sebelumnya (Rp513.500) **belum memasukkan** komponen
> pasif, header, konektor, selang, dan bahan kayu. Item-item itu sudah ada di §6.2 tapi
> belum masuk daftar belanja. Sekarang sudah lengkap.

### 5.0 Kenapa Ada Dua Daftar Komponen

| Bagian | Isi | Untuk apa |
|---|---|---|
| §5 | Daftar **belanja** | yang harus dibeli |
| §6.2 | Daftar **referensi skematik** | ref des + footprint untuk PCB |

Modul U1, U2, U3, K1 dan dioda D1/D2 serta fuse F1/F2 **muncul di dua tempat karena
barangnya sama** — bukan duplikasi pembelian. Sebaliknya, resistor, kapasitor, header,
terminal block, dan DC jack dulu hanya ada di §6.2 sehingga tidak ikut terbeli.

### A. Elektronik inti — Rp166.500

| Ref | Komponen | Qty | Harga |
|---|---|---|---|
| U1 | ESP8266 NodeMCU (2×15 pin, jarak baris 22,86 mm) | 1 | Rp45.000 |
| U2 | ADS1115 modul 16-bit I²C | 1 | Rp40.000 |
| K1 | Relay module 2 channel 5 V (optocoupler) | 1 | Rp20.000 |
| — | HC-SR04 (kabel bawaan 20 cm) | 1 | Rp15.000 |
| — | Capacitive Soil Moisture v1.2 (kabel bawaan ±20 cm) | 1 | Rp12.500 |
| — | Raindrop sensor module (LM393) | 1 | Rp9.000 |
| — | DHT22 / AM2302 (A1: DHT11 Rp12.000, footprint sama) | 1 | Rp25.000 |

### B. Aktuator & daya — Rp132.000

| Ref | Komponen | Spesifikasi | Qty | Harga |
|---|---|---|---|---|
| M1, M2 | Pompa celup mini 12 V 3 W | outlet selang 8 mm, head ±1 m | 2 | Rp70.000 |
| PS1 | Adaptor 12 V / 2 A | plug DC 5,5 × 2,1 mm, center **positive**, kabel 1,2 m | 1 | Rp35.000 |
| U3 | Buck converter LM2596 | output disetel 5,0 V | 1 | Rp15.000 |
| D1, D2 | Dioda 1N4007 | 1 A / 1000 V | 2 | Rp2.000 |
| F1, F2 | Fuse holder 5×20 mm + fuse 2 A | — | 2 set | Rp10.000 |

### C. Pasif & konektor — Rp32.000

| Ref | Komponen | Nilai / Tipe | Qty |
|---|---|---|---|
| R1 | Resistor 1/4 W | 1 kΩ | 1 |
| R2 | Resistor 1/4 W | 1,8 kΩ | 1 |
| R3, R7 | Resistor 1/4 W | 10 kΩ | 2 |
| R4 | Resistor 1/4 W | 15 kΩ | 1 |
| R5, R6 | Resistor 1/4 W | 4,7 kΩ | 2 |
| C1 | Elektrolit | 470 µF / 16 V | 1 |
| C2–C4 | Keramik | 100 nF | 3 |
| J1 | DC jack female PCB mount | 5,5 × 2,1 mm | 1 |
| J2, J3 | Terminal block | 2 pin, pitch 5 mm | 2 |
| — | Header female 2×15 P2.54 | untuk NodeMCU | 1 |
| — | Header female 1×6 P2.54 | untuk ADS1115 | 1 |
| — | Header female 1×4 P2.54 | untuk relay | 1 |
| — | Header female 1×4 P2.54 | untuk J4 (HC-SR04) | 1 |
| — | Header female 1×3 P2.54 | untuk J5, J6, J7 | 3 |
| — | Standoff M3 10 mm + sekrup + mur | PCB ke alas | 4 set |

Subtotal: resistor 3.500 · C1 2.000 · C2–C4 1.500 · DC jack 3.000 · terminal 6.000 ·
header 9.750 · standoff 6.000 = **Rp31.750 → dibulatkan Rp32.000**

### D. Kabel & sambungan — Rp58.000

| Komponen | Spesifikasi | Harga |
|---|---|---|
| Kabel jumper Dupont | male–female 20 cm, 40 pcs | Rp15.000 |
| Kabel daya | 2×0,5 mm² (merah + hitam), 2 m | Rp8.000 |
| Selang + klem | ID 8 mm, 2 m, 4 klem | Rp15.000 |
| Heatshrink set + epoxy | diameter 2–10 mm | Rp20.000 |

### E. Mekanik & media — Rp161.000

| Komponen | Spesifikasi | Qty | Harga |
|---|---|---|---|
| Triplek 9 mm | potongan 60×40×25 cm | 1 set | Rp50.000 |
| Plastik cor / liner | 2 × 3 m, tebal 0,5 mm | 1 | Rp12.000 |
| Silikon sanitary | 1 tube 300 ml | 1 | Rp8.000 |
| Pipa PVC 1" | 40 cm + tutup + kasa | 1 set | Rp20.000 |
| Busa 5 mm | 1 × 0,5 m (alas bak) | 1 | Rp8.000 |
| List kayu 1×2 cm | 2 m (penjepit liner) | 1 | Rp10.000 |
| Lem PVAc + sekrup 1" | 1 kaleng kecil + 50 pcs | 1 set | Rp15.000 |
| Kaki karet | 4 pcs | 1 set | Rp8.000 |
| Cat kayu + kuas | 0,5 kg, waterbased | 1 set | Rp20.000 |
| Tanah + bibit | — | — | Rp10.000 |
| Ember 20 L | bekas | 2 | Rp0 |

### F. PCB Elmech — Rp77.000

### Total

| Kelompok | Wajib | Finishing (opsional) |
|---|---|---|
| A. Elektronik inti | Rp166.500 | — |
| B. Aktuator & daya | Rp132.000 | — |
| C. Pasif & konektor | Rp32.000 | — |
| D. Kabel & sambungan | Rp58.000 | — |
| E. Mekanik & media | Rp115.000 | Rp46.000 |
| F. PCB | Rp77.000 | — |
| **TOTAL** | **Rp580.500** | **Rp626.500** |

Finishing opsional = busa 8.000 + list kayu 10.000 + kaki karet 8.000 + cat 20.000.
Bisa dihapus kalau mau menekan biaya; fungsinya hanya kerapian dan estetika.

Belum termasuk ongkir. Harga marketplace, November 2026.

---

### 5.1 Daftar Kabel, Panjang, dan Konektor

| Kabel | Dari → Ke | Panjang | Jenis | Konektor | Arus |
|---|---|---|---|---|---|
| Daya utama | Adaptor → J1 | 1,2 m (bawaan adaptor) | 2×0,5 mm² | DC plug 5,5×2,1 mm | 1 A |
| Pompa isi | J2 → pompa M1 | 1,0 m | 2×0,5 mm², merah (+) / hitam (−) | terminal block ↔ kabel pompa | 0,25 A |
| Pompa buang | J3 → pompa M2 | 1,0 m | 2×0,5 mm² | terminal block ↔ kabel pompa | 0,25 A |
| Selang isi | Pompa M1 → bak | 1,0 m | selang ID 8 mm, OD 10 mm | klem 8 mm | — |
| Selang buang | Pompa M2 → ember | 0,8 m | selang ID 8 mm, OD 10 mm | klem 8 mm | — |
| Ultrasonik | J4 → HC-SR04 | 1,0 m | 4 kawat 24 AWG | Dupont female 4 pin | 15 mA |
| Soil | J5 → sensor | 0,5 m | 3 kawat 24 AWG | Dupont female 3 pin | 5 mA |
| Hujan | J6 → sensor | 0,8 m | 3 kawat 24 AWG | Dupont female 3 pin | 5 mA |
| DHT22 | J7 → sensor | 1,5 m | 3 kawat 24 AWG | Dupont female 3 pin | 1,5 mA |
| Flash firmware | Laptop → NodeMCU | 1,0 m | USB-A ke micro-B | — | — |

Catatan kabel:
- **HC-SR04 hanya punya kabel bawaan 20 cm.** Untuk mencapai tiang di atas bak, sambung
  dengan kabel jumper male–female 4 pin (1 m). Jangan menyambung sembarangan — urutan pin
  harus tetap VCC, Trig, Echo, GND.
- **DHT22 maksimal 1,5 m** dengan pull-up 10 kΩ. Lebih dari itu, sinyal mulai tidak stabil.
- Kabel pompa dan selang **jangan satu jalur** dengan kabel sensor (getaran & percikan air).
- Kabel sensor tanah diberi heatshrink di pangkal, karena bagian itu yang kena lembap.

### 5.2 Alat yang Dipakai (tidak perlu dibeli)

Solder + timah, multimeter, tang potong, tang kupas, bor 3 / 8 / 10 mm, gunting, cutter,
penggaris siku, laptop + kabel USB micro, breadboard (kalau ada), lem tembak.

> Multimeter wajib untuk mengecek output LM2596 **5,0 V sebelum** disambung ke NodeMCU.
> Salah setel sedikit saja bisa merusak ESP.

### 5.3 Catatan Operasional

- Ember 20 L cukup untuk **1 kali pengisian penuh** (±10 L). Sisanya 10 L tidak cukup untuk
  pengisian kedua karena pompa akan mulai menghisap udara. Isi ulang sebelum demo.
- Pompa celup harus selalu terendam. Kalau ember kering, pompa berisik lalu rusak.
- Selang ID 8 mm harus dicek dengan outlet pompa yang dibeli — sebagian pompa memakai 6 mm.
- Tabung AWD diisi air sampai setinggi tanah sebelum kalibrasi, biar pembacaan ultrasonik stabil.

### 5.4 BOM Hemat — Target di Bawah Rp400.000

**Cakupan:** elektronik + aktuator + daya + kabel. **Tidak termasuk** PCB (Rp77.000) dan
media miniatur (triplek, liner, tanah, bibit, ember, pipa AWD ≈ Rp141.000).

**Total: ± Rp330.000 barang + ± Rp20.000 ongkir = ± Rp350.000**
Sisa ruang di bawah batas Rp400.000: ± Rp50.000.

#### Yang dipertahankan dari keranjang Shopee

| Item | Harga |
|---|---|
| ADS1115 16-bit | Rp27.116 |
| Relay 2 channel | Rp19.939 |
| Capacitive soil v1.2 | Rp14.114 |
| Female header 1×40 | Rp5.920 |
| Dupont male–female 10 cm | Rp5.877 |
| Fuse 2 A (isi 20) | Rp10.000 |
| Kapasitor 100 nF (isi 10) | Rp10.850 |
| ELCO 470 µF (isi 15) | Rp8.700 |
| Resistor 1K8 (isi 20) | Rp4.520 |
| Terminal 3P ×3 + 4P ×2 | Rp21.655 |
| Heatshrink | Rp15.570 |
| Adaptor 12 V / 3 A | Rp27.115 |
| **Subtotal** | **Rp171.376** |

> Terminal 3P ×3 dan 4P ×2 dari keranjang **tidak dipakai di PCB** kalau layout tetap seperti
> §6.2 (J2/J3 pakai 2P, J4–J7 pakai header). Simpan sebagai cadangan, atau tukar dengan
> 2P ×2 yang memang dibutuhkan.

#### Yang dibuang dari keranjang (7 item, hemat Rp145.000)

| Item | Harga | Diganti |
|---|---|---|
| DHT22 | Rp55.171 | DHT22 toko lain Rp30.000 |
| Raindrop sensor | Rp23.952 | toko lain Rp9.000 |
| HC-SR04 | Rp27.393 | toko lain Rp12.000 |
| Pompa 12 V ×2 | Rp79.440 | 2× Rp22.000 = Rp44.000 |
| Kabel USB | Rp22.777 | sudah punya |
| Resistor 10 Ω ×20 | Rp9.000 | tidak dipakai di desain |
| Jumper male–male 20 cm | Rp7.005 | cukup male–female |

#### Yang ditambahkan

| Item | Harga |
|---|---|
| NodeMCU ESP8266 | Rp38.000 |
| LM2596 buck converter | Rp12.000 |
| DC jack female 5,5×2,1 | Rp3.000 |
| DHT22 (toko murah) | Rp30.000 |
| Raindrop (toko murah) | Rp9.000 |
| HC-SR04 (toko murah) | Rp12.000 |
| Pompa 12 V 3 W ×2 | Rp44.000 |
| Resistor 1k, 10k ×2, 15k, 4k7 ×2 | Rp2.000 |
| Header male 1×40 | Rp3.000 |
| Terminal block 2P ×2 | Rp6.000 |
| **Subtotal** | **Rp159.000** |

#### Rekap

| | |
|---|---|
| Pertahankan | Rp171.376 |
| Tambah | Rp159.000 |
| **Barang** | **Rp330.376** |
| Ongkir + proteksi | ± Rp20.000 |
| **TOTAL** | **± Rp350.000** |

#### Bisa turun lagi kalau mau

| Cara | Hemat | Jadi |
|---|---|---|
| DHT11 sebagai ganti DHT22 | Rp18.000 | ± Rp332.000 |
| Pakai adaptor 12 V yang sudah ada | Rp27.000 | ± Rp305.000 |
| Pakai charger HP 5 V, LM2596 dilepas | Rp12.000 | ± Rp293.000 |

Kalau ketiganya diambil, total elektronik bisa **± Rp293.000** — masih jauh di bawah
Rp400.000 dan tidak satu pun dari 7 poin inti hilang.

> Catatan: melepas LM2596 berarti PCB punya dua input (12 V untuk pompa, 5 V USB untuk
> logika). Itu justru lebih bersih dari sisi noise, tapi menambah satu konektor di board.

#### Total proyek keseluruhan (dengan PCB & media)

| Bagian | Biaya |
|---|---|
| Elektronik hemat (§5.4) | Rp350.000 |
| PCB Elmech | Rp77.000 |
| Media miniatur (triplek, liner, tanah, bibit, ember, pipa) | ± Rp141.000 |
| **Total** | **± Rp568.000** |

### 5.5 Masih Bisa Lebih Hemat — Tiga Tingkat

| Tingkat | Yang diubah | Total elektronik | Yang dikorbankan |
|---|---|---|---|
| **A1. Desain utuh** | DHT11 + pakai adaptor 12 V yang sudah ada | **± Rp305.000** | akurasi RH DHT11 saja |
| **A2. Tambah input 5 V** | A1 + charger HP ganti LM2596 | **± Rp293.000** | PCB dapat konektor 5 V kedua |
| **B. Seimbang** | A2 + pompa Rp18.000 + belanja lokal Surabaya (tanpa ongkir) | **± Rp265.000** | pengisian lebih lambat |
| **C. Ekstrem** | B + ADS1115 dilepas, MOSFET ganti relay, pasif beli satuan | **± Rp160.000** | ADC 10-bit, tanpa isolasi, DHT11 |

> **Koreksi:** di revisi sebelumnya tingkat A ditulis Rp293.000 dengan label "desain tidak
> berubah sama sekali". Itu keliru — melepas LM2596 berarti PCB butuh input 5 V kedua, jadi
> desainnya berubah. Kalau PCB mau tetap persis seperti §7, pakai **A1 (Rp305.000)**.
> Selisih A1 ke A2 hanya Rp12.000, jadi kalau ragu, ambil A1.

> **KEPUTUSAN: A1 (± Rp305.000).** PCB tetap persis seperti §7 — satu input 12 V, LM2596
> di board, ADS1115 tetap, relay tetap, pin tetap. DHT11 tidak mengubah PCB karena
> footprint-nya sama dengan DHT22 (3 pin, pull-up 10 kΩ). Selisih Rp12.000 dari A2 tidak
> sepadan dengan risiko desain board berubah.
>
> Konsekuensi: §6 (skematik), §7 (PCB), §8 (pin), dan §18 (prompt opencode) **tidak perlu
> diubah sama sekali**.

#### Rincian Tingkat C (semua 4 parameter tetap ada)

| Item | Harga | Catatan |
|---|---|---|
| NodeMCU ESP8266 | Rp35.000 | beli lokal |
| **ADS1115 dilepas** | Rp0 | soil → A0, hujan → DO (trimpot) |
| Modul MOSFET 2 channel | Rp9.000 | pengganti relay, lebih awet untuk DC |
| HC-SR04 | Rp12.000 | |
| Capacitive soil v1.2 | Rp12.000 | |
| Raindrop sensor | Rp9.000 | pakai output DO |
| DHT11 | Rp12.000 | RH 20–90 %, ±5 % |
| Pompa 12 V ×2 | Rp36.000 | Rp18.000/biji |
| DC jack 5,5×2,1 | Rp3.000 | |
| Header female + male | Rp8.000 | |
| Dupont male–female | Rp6.000 | |
| Resistor 1k + 1,8k | Rp1.000 | divider Echo tetap perlu |
| Kapasitor 100 nF ×3 + 470 µF | Rp2.500 | |
| Dioda 1N4007 ×2 | Rp1.000 | flyback tetap wajib |
| Fuse 2 A + holder ×2 | Rp4.000 | tetap wajib |
| Heatshrink | Rp5.000 | |
| Terminal block 2P ×2 | Rp6.000 | |
| Adaptor 12 V | Rp0 | pakai yang sudah ada (atau Rp22.000) |
| Charger HP 5 V | Rp0 | pakai yang sudah ada |
| **Total** | **± Rp158.500** | tanpa ongkir, belanja lokal |

#### Yang Berubah Kalau ADS1115 Dilepas

| Aspek | Dengan ADS1115 | Tanpa ADS1115 |
|---|---|---|
| Resolusi soil | 16-bit (±24.000 count) | 10-bit (±1.024 count) |
| Sensor hujan | AO → ADC | DO → pin digital, threshold pakai trimpot |
| Pin terpakai | I²C (D1, D2) | A0 + D0 |
| Jalur PCB | I²C + divider rain | lebih sederhana, board bisa lebih kecil |
| Nilai di laporan | "ADC 16-bit eksternal" | "ADC internal 10-bit + kalibrasi" |

Empat parameter tetap lengkap. Yang hilang cuma presisi dan satu poin kebanggaan teknis.

#### Peringatan Teknis di Tingkat B dan C

1. **Pompa Rp18.000 biasanya 0,8 L/menit.** Isi 10 L butuh 12,5 menit — mepet ke batas
   max runtime 15 menit di §9. Naikkan max runtime jadi 20 menit, atau pakai pompa
   1,2 L/menit (Rp22.000).
2. **MOSFET tidak punya isolasi galvanik** seperti optocoupler relay. Untuk pompa DC 12 V
   satu sumber daya ini aman, tapi dioda flyback wajib tetap ada.
3. **DHT11 hanya 20–90 % RH.** Kalau ruangan demo ber-AC dan lembap, pembacaan bisa mentok
   di 90 %. DHT22 lebih baik, tapi Rp18.000 lebih mahal.
4. **Tanpa ADS1115, threshold hujan jadi kasar.** Trimpot di modul harus disetel ulang tiap
   kali demo; kalau tidak, "hujan" bisa tidak terdeteksi.
5. **Beli lokal (Jagir/Pasar Turi)** memotong ongkir Rp15.000–20.000 dan bisa beli satuan,
   tapi stok tidak selalu lengkap. Siapkan daftar cadangan.

#### Batas Bawah yang Masuk Akal

Di bawah ± Rp160.000, yang dipotong sudah bukan biaya tapi kualitas data: sensor makin
tidak presisi, pompa makin lambat, dan risiko demo gagal naik. Untuk proyek yang dinilai,
**Tingkat B (± Rp265.000)** adalah titik seimbang: semua sensor tetap bagus, PCB tetap
layak, dan masih Rp135.000 di bawah batasmu.

---

## 6. SPESIFIKASI SKEMATIK

### 6.1 Blok Rangkaian

| Blok | Isi |
|---|---|
| 1. Input daya | J1 DC jack 12 V, F1 fuse 2 A |
| 2. Regulator | U3 LM2596 12→5 V, F2 fuse 2 A, C1 470 µF |
| 3. MCU | U1 NodeMCU (decoupling sudah ada di modul) |
| 4. ADC | U2 ADS1115 (3,3 V), pull-up I²C 4,7 kΩ |
| 5. Antarmuka sensor | divider Echo, divider Rain, pull-up DHT |
| 6. Driver aktuator | K1 relay 2ch, D1/D2 flyback |
| 7. Konektor | J2–J7 |

### 6.2 Daftar Komponen Skematik

| Ref | Nilai / Tipe | Footprint | Fungsi |
|---|---|---|---|
| U1 | NodeMCU ESP8266 | 2× PinHeader 1×15, pitch 2,54 mm, **jarak antar baris 22,86 mm** | MCU |
| U2 | ADS1115 module | PinHeader 1×06 P2.54 | ADC I²C |
| U3 | LM2596 module | 2× PinHeader 1×02 (IN+/IN− dan OUT+/OUT−) | Buck 12→5 V |
| K1 | Relay module 2ch | PinHeader 1×04 P2.54 (VCC, GND, IN1, IN2) | Driver pompa |
| J1 | DC jack 5,5×2,1 mm | Barrel_Jack | Input 12 V |
| J2 | Terminal block 2 pin 5 mm | TerminalBlock_2_P5.00 | Pompa isi |
| J3 | Terminal block 2 pin 5 mm | TerminalBlock_2_P5.00 | Pompa buang |
| J4 | Header 1×04 P2.54 | PinHeader 1×04 | HC-SR04 |
| J5 | Header 1×03 P2.54 | PinHeader 1×03 | Soil moisture |
| J6 | Header 1×03 P2.54 | PinHeader 1×03 | Raindrop |
| J7 | Header 1×03 P2.54 | PinHeader 1×03 | DHT22 / DHT11 (pin identik) |
| R1 | 1 kΩ 1/4 W | R_Axial_DIN0207 | divider Echo atas |
| R2 | 1,8 kΩ 1/4 W | R_Axial_DIN0207 | divider Echo bawah |
| R3 | 10 kΩ 1/4 W | R_Axial_DIN0207 | divider Rain atas |
| R4 | 15 kΩ 1/4 W | R_Axial_DIN0207 | divider Rain bawah |
| R5 | 4,7 kΩ 1/4 W | R_Axial_DIN0207 | pull-up SDA |
| R6 | 4,7 kΩ 1/4 W | R_Axial_DIN0207 | pull-up SCL |
| R7 | 10 kΩ 1/4 W | R_Axial_DIN0207 | pull-up DHT22 / DHT11 |
| D1 | 1N4007 | D_DO-41_SOD81 | flyback pompa 1 |
| D2 | 1N4007 | D_DO-41_SOD81 | flyback pompa 2 |
| C1 | 470 µF / 16 V | CP_Radial_D8.0mm | bulk 5 V |
| C2 | 100 nF | C_Disc_D5.0mm | decoupling ADS1115 |
| C3 | 100 nF | C_Disc_D5.0mm | decoupling relay |
| C4 | 100 nF | C_Disc_D5.0mm | filter node RAIN_ADC |
| F1 | Fuse 2 A | Fuseholder_5x20mm | proteksi 12 V |
| F2 | Fuse 2 A | Fuseholder_5x20mm | proteksi 5 V |

> **Jangan** menambahkan kapasitor pada jalur ECHO. Pulsa ultrasonik akan membulat dan
> pembacaan jarak jadi tidak akurat.

**Catatan modul & footprint (penting untuk desain PCB):**

1. **NodeMCU** — jarak antar baris header **22,86 mm (0,9 inci)**, bukan 2,54 mm. Footprint
   `PinHeader_2x15_P2.54mm_Vertical` bawaan KiCad **salah** untuk modul ini; harus dibuat
   manual (2 baris × 15 pin, pitch 2,54 mm, jarak baris 22,86 mm). Kalau tidak, modul tidak
   akan masuk ke PCB.
2. **LM2596 module** — pin-nya tidak satu baris 4. Umumnya 2 pin di ujung input dan 2 pin di
   ujung output. Ukur modul yang dibeli lalu buat 2 header 1×2 terpisah.
3. **Relay module** — header 1×4 (VCC, GND, IN1, IN2). Modul 2 channel berat (±40 g) dan
   hanya ditahan header; tambahkan dudukan standoff atau bantalan busa di bawahnya.
4. **ADS1115 module** — banyak modul sudah punya pull-up 10 kΩ di SDA/SCL. Kalau ditambah
   R5/R6 4,7 kΩ, hasil paralelnya ±3,2 kΩ — masih aman untuk I²C 100 kHz. Cek dulu dengan
   multimeter antara SDA–VDD: kalau sudah ada 10 kΩ, R5/R6 boleh tidak dipasang.
5. **Relay JD-VCC** — kalau jumper JD-VCC dilepas, koil relay butuh 5 V terpisah. Untuk
   proyek ini jumper **dibiarkan terpasang** (satu rail 5 V), cukup untuk demo.
6. **DHT22 tipe AM2302** (kaki 3) butuh pull-up 10 kΩ (R7). Kalau yang dibeli modul
   (sudah ada PCB kecil), pull-up biasanya sudah terpasang — R7 jadi cadangan.

### 6.3 Netlist Lengkap

| Net | Terhubung ke | Lebar |
|---|---|---|
| `+12V_IN` | J1.1 → F1.1 | 1,0 mm |
| `+12V` | F1.2, K1.COM1, K1.COM2, U3.IN+, D1.K, D2.K, J2.2, J3.2 | 1,0 mm |
| `GND` | J1.2, U3.IN−, U3.OUT−, C1.2, C2.2, C3.2, C4.2, U1.GND (2 pin), U2.GND, K1.GND, J4.4, J5.3, J6.3, J7.3, R2.2, R4.2 | polygon |
| `+5V_RAW` | U3.OUT+ → F2.1 | 0,8 mm |
| `+5V` | F2.2, U1.VIN, K1.VCC, J4.1, C1.1, C3.1 | 0,8 mm |
| `+3V3` | U1.3V3, U2.VDD, C2.1, J5.1, J6.1, J7.1, R5.2, R6.2, R7.2 | 0,5 mm |
| `SDA` | U1.D2, U2.SDA, R5.1 | 0,5 mm |
| `SCL` | U1.D1, U2.SCL, R6.1 | 0,5 mm |
| `TRIG` | U1.D7 → J4.2 | 0,5 mm |
| `ECHO_RAW` | J4.3 → R1.1 | 0,5 mm |
| `ECHO_MCU` | R1.2, R2.1, U1.D6 | 0,5 mm |
| `DHT_DATA` | U1.D5, J7.2, R7.1 | 0,5 mm |
| `SOIL_AO` | J5.2 → U2.A0 | 0,5 mm |
| `RAIN_RAW` | J6.2 → R3.1 | 0,5 mm |
| `RAIN_ADC` | R3.2, R4.1, C4.1, U2.A2 | 0,5 mm |
| `RLY_IN1` | U1.D4 → K1.IN1 | 0,5 mm |
| `RLY_IN2` | U1.D3 → K1.IN2 | 0,5 mm |
| `PUMP1_N` | K1.NO1, D1.A, J2.1 | 1,0 mm |
| `PUMP2_N` | K1.NO2, D2.A, J3.1 | 1,0 mm |

Catatan net:
- `U2.ADDR` → GND (alamat I²C 0x48). `U2.ALRT` → NC flag.
- Pin NodeMCU yang tidak dipakai (A0, D0, D8, RX, TX) diberi **NC flag**.
- D1/D2 dipasang **paralel terbalik** dengan pompa: katoda ke `+12V`, anoda ke sisi `PUMPx_N`.
- Relay K1 aktif **LOW**: IN = LOW → kontak COM–NO menutup → pompa menyala.

### 6.4 Perhitungan & Verifikasi

**Divider Echo (5 V → 3,3 V):**
```
Vout = 5 × 1,8 / (1 + 1,8) = 3,214 V   ✓ (margin 86 mV di bawah 3,3 V)
Rth  = 1k × 1,8k / 2,8k   = 643 Ω
```

**Divider Rain (5 V → 3,0 V):**
```
Vout = 5 × 15 / (10 + 15) = 3,000 V    ✓
Rth  = 10k × 15k / 25k    = 6 kΩ
```

**Resolusi ADC:**
```
ADS1115 16-bit, PGA ±4,096 V → 125 µV per LSB
Rentang 0–3 V → ±24.000 count
```

**Anggaran arus:**

| Rail | Beban | Total |
|---|---|---|
| 12 V | 2 pompa × 0,25 A | 0,5 A (surge ±1,2 A) |
| 5 V | ESP 300 mA + relay 140 mA + HC-SR04 15 mA | ±0,46 A |
| 3V3 | ADS 0,15 mA + soil 5 mA + rain 5 mA + DHT 1,5 mA | ±13 mA |

Adaptor 12 V/2 A dan buck LM2596 (2 A) punya headroom cukup. Disipasi AMS1117 di NodeMCU:
(5 − 3,3) × 0,013 = 22 mW — aman.

### 6.5 Aturan Pengkabelan Skematik

1. Ground: satu titik bintang di dekat J1, bukan rantai.
2. Jalur analog (`SOIL_AO`, `RAIN_ADC`) tidak boleh sejajar dengan jalur relay.
3. Semua net diberi label, tidak ada koneksi tersembunyi lewat "wire name" acak.
4. Power flag wajib di `+12V`, `+5V`, `+3V3`, `GND`.
5. Title block: nama proyek, NIM, revisi 4.0, tanggal.

### 6.6 Checklist ERC

- [ ] 0 error
- [ ] Tidak ada pin input menggantung (semua diberi NC flag)
- [ ] Semua net sesuai tabel §6.3
- [ ] Power flag lengkap
- [ ] Tidak ada dua output bertabrakan

---

## 7. SPESIFIKASI PCB

### 7.1 Aturan Fabrikasi Elmech (wajib)

| Parameter | Nilai |
|---|---|
| Material | FR4, single layer |
| Ukuran | 100 × 90 mm (ditagih minimum 100 cm²; boleh sampai 100 × 100 mm tanpa tambahan biaya) |
| Lebar jalur minimum | 0,5 mm |
| Jarak antar jalur minimum | 0,35 mm |
| Diameter lubang minimum | 0,6 mm |
| Jarak ke polygon | 0,8 mm |
| PTH / via | **tidak tersedia** |
| Format kirim | PDF per layer, hitam-putih, **tidak mirror**, 1:1 |

**Konsekuensi PTH tidak tersedia:** tidak ada via, jadi PCB double layer tidak berguna.
Semua jalur di sisi bawah (copper bottom), komponen di sisi atas. Kalau ada jalur menyilang,
pakai kawat jumper 0 Ω di sisi atas — maksimal 2 titik.

### 7.2 Biaya

| Konfigurasi | Hitungan | Total |
|---|---|---|
| **FR4 1 layer + masking 2 sisi** | (400 + 300) × 100 + 7.000 | **Rp77.000** |
| FR4 1 layer + masking 1 sisi | (400 + 150) × 100 + 7.000 | Rp62.000 |
| Pertinax 1 layer + masking 2 sisi | (350 + 300) × 100 + 7.000 | Rp72.000 |

Masking 2 sisi dipakai karena board akan dilihat dosen dan sering dipegang.

### 7.3 Zona Layout

```
 ┌──────────────────────────────────────────┐  100 mm
 │  ZONA B: DAYA          ZONA C: MCU       │
 │  [J1 12V] [F1]         [ NodeMCU ]       │
 │  [ LM2596 ]            [ 2×15 header ]   │
 │                                          │
 │  ZONA A: RELAY         ZONA D: ANALOG    │
 │  [ Relay 2ch ]         [ ADS1115 ]       │
 │  [J2 pompa] [J3 pompa] [R3 R4 C4]        │
 └──────────────────────────────────────────┘  90 mm
        GND pour di seluruh sisi bawah
```

Aturan:
- Zona A kiri bawah: relay + terminal pompa, dekat tepi supaya kabel pendek.
- Zona B kiri atas: DC jack, fuse, buck. Jalur 12 V tidak menyeberang ke area analog.
- Zona C kanan atas: NodeMCU, area antena menghadap keluar board, tanpa copper di bawahnya.
- Zona D kanan bawah: ADS1115 + divider, jalur analog < 3 cm.
- Ground pour sisi bawah, satu titik sambung ke GND dekat J1.

### 7.4 Urutan Routing

1. `+12V` → relay → terminal pompa (paling lebar, paling pendek).
2. Ground pour, cek tidak ada pulau terputus.
3. `SDA`/`SCL` dari NodeMCU ke ADS1115, sejajar, < 3 cm.
4. `SOIL_AO` dan `RAIN_ADC`, jauh dari jalur relay.
5. `TRIG`, `ECHO_MCU`, `DHT_DATA`.
6. `RLY_IN1`, `RLY_IN2`.
7. Verifikasi: tidak ada jalur < 0,5 mm, jarak < 0,35 mm, tidak ada via.

### 7.5 Silkscreen

Label wajib: `J1`–`J7`, `R1`–`R7`, `D1`, `D2`, `C1`–`C4`, `F1`, `F2`, `U1`, `U2`, `U3`, `K1`,
serta `+12V`, `+5V`, `3V3`, `GND`, dan nama proyek + NIM.

### 7.6 Checklist Sebelum Order

- [ ] Board 100 × 90 mm, 4 lubang M3 di sudut, radius sudut 3 mm
- [ ] Semua jalur ≥ 0,5 mm, jarak ≥ 0,35 mm
- [ ] Tidak ada via / PTH
- [ ] Silkscreen lengkap
- [ ] Export PDF: copper bottom, silk top, mask top, mask bottom
- [ ] Hitam-putih, tidak mirror, skala 1:1
- [ ] Cetak dan ukur 100 mm di kertas
- [ ] Kirim ke pcb.elmechtechnology.com + film A4 Rp7.000

---

## 8. Pin Mapping & Tabel Kebenaran

| Fungsi | NodeMCU | GPIO | Arah |
|---|---|---|---|
| SDA | D2 | GPIO4 | I/O |
| SCL | D1 | GPIO5 | I/O |
| TRIG | D7 | GPIO13 | OUT |
| ECHO | D6 | GPIO12 | IN |
| DHT_DATA | D5 | GPIO14 | I/O |
| RLY_IN1 | D4 | GPIO2 | OUT |
| RLY_IN2 | D3 | GPIO0 | OUT |
| A0, D0, D8, RX, TX | — | — | tidak dipakai |

Konektor:

| Konektor | Pin 1 | Pin 2 | Pin 3 | Pin 4 |
|---|---|---|---|---|
| J1 | +12V | GND | — | — |
| J2 (pompa isi) | PUMP1_N | +12V | — | — |
| J3 (pompa buang) | PUMP2_N | +12V | — | — |
| J4 (HC-SR04) | +5V | TRIG | ECHO | GND |
| J5 (soil) | +3V3 | SOIL_AO | GND | — |
| J6 (rain) | +3V3 | RAIN_RAW | GND | — |
| J7 (DHT22) | +3V3 | DHT_DATA | GND | — |

Tabel kebenaran relay (aktif LOW):

| IN1 | IN2 | Pompa isi | Pompa buang |
|---|---|---|---|
| HIGH | HIGH | OFF | OFF |
| LOW | HIGH | ON | OFF |
| HIGH | LOW | OFF | ON |
| LOW | LOW | ON | ON (**dilarang firmware**) |

---

## 9. Logika Kontrol

| Parameter | Nilai |
|---|---|
| Target genangan | 5 cm |
| Pompa isi ON | level < 3 cm |
| Pompa isi OFF | level ≥ 5 cm |
| Pompa buang ON | level ≥ 8 cm |
| Pompa buang OFF | level ≤ 3 cm |
| Tanah kering | < 35 % |
| Hujan | AO > 40 % skala |
| Prakiraan hujan | prob ≥ 60 % **atau** tp ≥ 1 mm dalam 3 jam ke depan |
| Minimum ON | 10 detik |
| Minimum OFF | 30 detik |
| Max runtime | 15 menit |

```
hujan_efektif = sensor_hujan OR prakiraan_hujan_3jam
ISI   = (level < 3) AND (tanah < 35) AND (NOT hujan_efektif)
BUANG = (level >= 8) OR (manual_buang)
```

`prakiraan_hujan_3jam` dikirim backend lewat MQTT retained ke `sawah/<id>/forecast`, jadi
keputusan tetap jalan walau WiFi sempat putus. Kalau data prakiraan lebih tua dari 2 jam,
nilainya diabaikan (dianggap `false`) dan dashboard menandai "prakiraan kedaluwarsa".

State machine: `IDLE → FILLING → IDLE`, `IDLE → DRAINING → IDLE`, `→ FAULT`, `→ MANUAL`.

Fail-safe:

| Kondisi | Aksi |
|---|---|
| Ultrasonik timeout / di luar 2–200 cm | semua OFF + status FAULT |
| Sensor gagal 3× berturut | semua OFF + status FAULT |
| Runtime > 15 menit | auto-cut + FAULT |
| Kedua pompa ON bersamaan | paksa salah satu OFF (software interlock) |
| WiFi/MQTT putus | logika lokal tetap jalan, data di-buffer |
| Reboot | semua relay OFF (D3 & D4 HIGH saat boot) |

---

## 10. Skenario Demo

| # | Aksi | Hasil yang Diharapkan |
|---|---|---|
| 1 | Tanah kering, level 2 cm, tidak hujan | pompa isi ON sampai 5 cm lalu OFF |
| 2 | Tanah kering + sensor hujan disemprot | pompa isi tetap OFF, status "ditunda: hujan" |
| 3 | Isi air manual sampai 8 cm | pompa buang ON sampai 3 cm lalu OFF |
| 4 | Tutup sensor ultrasonik | semua pompa OFF ≤ 5 detik, status FAULT |
| 5 | Matikan WiFi | logika lokal jalan, data terkirim setelah reconnect |
| 6 | Tanah kering, sensor hujan kering, tapi dashboard bilang hujan 3 jam lagi | pompa isi **tetap OFF**, log "ditunda — prakiraan hujan" |

---

## 11. Kalibrasi

| Sensor | Prosedur | Nilai disimpan |
|---|---|---|
| Soil | ADC di udara kering & tanah jenuh | `soil_dry`, `soil_wet` |
| Ultrasonik | ukur jarak sensor ke dasar bak | `offset_dasar` |
| Hujan | AO saat basah & saat kering | `rain_threshold` |
| Pompa | waktu isi 1 L | `flow_lpm` |

```
level_cm = offset_dasar - jarak_terukur
soil_pct = (soil_dry - adc) / (soil_dry - soil_wet) × 100
```

---

## 12. Firmware

Library: `ESP8266WiFi`, `PubSubClient`, `Adafruit_ADS1X15`, `DHT sensor library`,
`Adafruit Unified Sensor`, `ArduinoJson`.

Struktur loop:
```
setiap 2 s   : baca 4 sensor (median 5 sampel untuk ultrasonik)
setiap 1 s   : jalankan state machine + fail-safe
setiap 5 s   : publish MQTT
selalu       : ESP.wdtFeed(), cek koneksi, cek perintah masuk
```

Payload:
```json
{"level_cm":4.2,"soil_pct":38,"rain":false,"forecast_rain":true,
 "temp_c":29.4,"rh_pct":71,"pump_in":false,"pump_out":false,
 "mode":"AUTO","fault":null}
```

Topik:
- `sawah/<id>/telemetry` — publish, QoS 0, retain false
- `sawah/<id>/status` — LWT `offline`, retain true
- `sawah/<id>/cmd` — subscribe, JSON `{"action":"pump_in","value":true}`
- `sawah/<id>/forecast` — **subscribe, retain true**, dikirim backend
  `{"rain_3h":true,"prob":78,"tp_mm":3.4,"valid_until":"2026-11-05T17:00:00+07:00"}`

---

## 13. Website / Dashboard

Stack: **FastAPI + SQLite + paho-mqtt**, frontend **React (Vite)**.

| Endpoint | Fungsi |
|---|---|
| `GET /api/latest` | snapshot terakhir |
| `GET /api/history?from=&to=` | data grafik |
| `POST /api/command` | kirim perintah ke `sawah/<id>/cmd` |
| `GET /api/events` | log kejadian |
| `WS /ws` | stream realtime |

Halaman:
1. **Overview** — 4 kartu sensor + status 2 pompa + mode
2. **Kontrol** — tombol pompa isi/buang, auto-timeout 30 detik
3. **Riwayat** — grafik level & soil, filter waktu
4. **Log** — kejadian: hujan terdeteksi, auto-cut, sensor error

Aturan: perintah manual selalu kembali ke AUTO setelah 30 detik atau setelah satu siklus.

### 13.1 Integrasi Prakiraan Cuaca (Weather API)

Ini fitur tambahan dari dosen: dashboard menampilkan prakiraan cuaca, dan prakiraan ikut
menentukan keputusan pompa. **Biaya: Rp0** — dua penyedia di bawah gratis dan tanpa API key.

> **Tidak ada perubahan hardware.** Sensor tetap 4 (level, soil, hujan, DHT22), PCB tetap
> sama, BOM tetap sama, pin assignment tetap sama. Prakiraan cuaca bukan sensor fisik — tidak
> ada pin, tidak ada kabel, tidak ada komponen tambahan. Yang berubah hanya backend dan
> dashboard, plus satu istilah baru di logika keputusan (§9).

#### Penyedia (sudah diuji, 5 November 2026)

| Penyedia | Endpoint | Hasil uji | Isi |
|---|---|---|---|
| **BMKG** (utama) | `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=35.24.10.2001` | HTTP 200, 8,3 KB | 3 hari, slot per 3 jam |
| **Open-Meteo** (cadangan) | `https://api.open-meteo.com/v1/forecast?latitude=-7.112&longitude=112.415&hourly=precipitation_probability,precipitation&timezone=Asia/Jakarta` | HTTP 200 | per jam, ada probabilitas |

Kode wilayah: **Lamongan = 35.24.xx.xxxx**. Jangan tertukar — `35.25` itu Gresik.
Contoh yang valid: `35.24.10.2001` (Maduran, Duriwetan).

Struktur balasan BMKG (terverifikasi):

```
lokasi: { provinsi, kotkab, kecamatan, desa, lat, lon, timezone }
data[0].cuaca: [ [slot, slot, ...], [hari-2], [hari-3] ]
slot: { local_datetime, utc_datetime, t, hu, tp, weather_desc, ws, wd, ... }
```

`tp` = curah hujan (mm) per slot 3 jam. `t` = suhu. Tidak ada probabilitas di BMKG, jadi
ambangnya pakai `tp`. Open-Meteo sebaliknya memberi probabilitas, jadi ambangnya pakai
`precipitation_probability`.

#### Arsitektur

```
BMKG ──┐
       ├──► backend (fetch tiap 30 menit) ──► SQLite ──► REST /api/weather
Open-Meteo ┘        │                                        │
                    └──► MQTT sawah/<id>/forecast (retained) ─┘
                                     │
                              ESP8266: hujan_efektif
```

**ESP8266 tidak memanggil API langsung.** HTTPS + JSON terlalu berat untuk RAM 40 KB dan
sertifikat TLS-nya. Semua pengambilan data dilakukan backend.

#### Aturan fusi

| Sumber | Ambang "akan hujan" |
|---|---|
| Sensor lokal (raindrop) | AO > 40 % skala |
| BMKG | `tp ≥ 1 mm` pada slot dalam 3 jam ke depan |
| Open-Meteo | `precipitation_probability ≥ 60 %` dalam 3 jam |
| **Keputusan** | `hujan_efektif = lokal OR prakiraan` |

Kalau sensor lokal dan prakiraan berbeda, **sensor lokal menang** untuk kondisi sekarang,
prakiraan menang untuk pencegahan (jangan mengisi kalau 3 jam lagi hujan).

#### Tabel SQLite

```sql
CREATE TABLE weather_forecast (
  provider     TEXT,      -- 'bmkg' | 'open-meteo'
  slot_time    TEXT,      -- ISO, waktu lokal
  temp_c       REAL,
  tp_mm        REAL,
  prob_pct     REAL,      -- null untuk BMKG
  desc_id      TEXT,
  fetched_at   TEXT,
  PRIMARY KEY (provider, slot_time)
);

CREATE TABLE weather_state (
  provider   TEXT PRIMARY KEY,
  last_ok    TEXT,
  last_error TEXT,
  is_active  INTEGER
);
```

#### Endpoint backend

| Endpoint | Fungsi |
|---|---|
| `GET /api/weather` | prakiraan 24 jam ke depan + `rain_3h`, `prob`, `tp_mm`, `provider`, `age_min` |
| `GET /api/weather/status` | penyedia aktif, waktu ambil terakhir, status kedaluwarsa |
| `POST /api/weather/refresh` | paksa ambil ulang (buat demo di depan dosen) |

#### Kebijakan kegagalan (ini yang bikin nilainya beda)

1. Fetch gagal → pakai cache terakhir, jangan kirim apa pun ke ESP.
2. Cache lebih tua dari **2 jam** → `rain_3h` dianggap `false`, dashboard menandai
   **"prakiraan kedaluwarsa"** dengan warna kuning.
3. Dua penyedia gagal → sistem tetap jalan dengan sensor lokal saja, status **"mode sensor"**.
4. Kontrol pompa **tidak pernah** menunggu API. Timeout fetch 5 detik.

#### Tampilan dashboard

- Strip 6 jam ke depan: jam, ikon cuaca, suhu, `tp` atau probabilitas
- Badge besar: **"Hujan diperkirakan 3 jam lagi"** (kuning) / **"Cerah 3 jam ke depan"** (hijau)
- Keterangan kecil: `Sumber: BMKG · diperbarui 12 menit lalu`
- Di log kejadian: `pompa ditunda — prakiraan hujan 78% pukul 15:00`

#### Nilai akademik (buat bab evaluasi)

Bandingkan prakiraan vs sensor lokal selama 5–7 hari, lalu hitung:

| Metrik | Arti |
|---|---|
| True positive | prakiraan bilang hujan, sensor mendeteksi hujan |
| False positive | prakiraan bilang hujan, ternyata kering → air tidak terbuang percuma, tapi tanaman telat disiram |
| False negative | prakiraan bilang cerah, ternyata hujan → pompa menyala sia-sia |
| Precision / recall | angka yang bisa masuk tabel hasil pengujian |

Ini yang membuat proyeknya bukan sekadar "memanggil API lalu menampilkan", tapi
**membandingkan dua sumber data dan mengukur akurasinya**.

#### Perkiraan waktu pengerjaan

| Bagian | Estimasi |
|---|---|
| Fetcher + normalisasi + cache SQLite | 4–6 jam |
| Endpoint + fusi + kirim MQTT | 2–3 jam |
| Komponen dashboard | 3–4 jam |
| Evaluasi prakiraan vs sensor | 2 jam |

Total ± 1 hari kerja. Tidak ada tambahan biaya hardware.

---

## 14. Miniatur Triplek

1. Rangka 60×40×25 cm, triplek 9 mm, lem PVAc + sekrup 1".
2. Balok 2×3 cm di sudut dalam sebagai penguat.
3. Alas dilapisi busa 5 mm.
4. **Liner plastik cor** menutupi seluruh dinding dalam, dilipat ke bibir atas.
5. Bibir dijepit list kayu 1×2 cm.
6. Sudut lipatan diberi silikon sanitary.
7. Lubang selang 2× 8 mm dan kabel 1× 10 mm, disilikon dalam & luar.
8. Cat luar 2 lapis (estetika).
9. Tabung AWD: pipa PVC 1" tinggi 15 cm, dilubangi sekeliling, mulut rata tanah.
10. HC-SR04 di atas tabung, menghadap ke bawah, jarak 20–35 cm dari dasar.
11. Pompa buang di sudut bak yang diganjal 1–2 cm lebih rendah.
12. DHT22 di tiang 15–20 cm, tempat teduh. Raindrop miring 30–45°.

---

## 15. Rencana Kerja

| Minggu | Target |
|---|---|
| 1 | Skematik + layout PCB selesai, order ke Elmech, belanja komponen |
| 2 | Rakit breadboard, firmware, kalibrasi sensor |
| 3 | Miniatur triplek + liner, rakit PCB, integrasi |
| 4 | Uji 5 skenario, dashboard, video, laporan |

> PCB dipesan di minggu 1, bukan minggu 3.

---

## 16. Asumsi & Hal yang Belum Dikonfirmasi

1. Modul yang dipakai adalah **modul siap pakai** (ADS1115, LM2596, relay), bukan chip SMD.
2. Harga komponen = kisaran marketplace, belum termasuk ongkir.
3. 1 file desain Elmech = 1 pcs PCB (perlu konfirmasi admin).
4. Rubrik web: dashboard realtime + histori + kontrol manual (perlu konfirmasi dosen).
5. Pompa 12 V 3 W dianggap 0,25 A saat jalan.
6. Tidak ada kebutuhan IP65 karena dipakai di dalam ruangan.
7. Footprint NodeMCU harus dibuat manual (jarak baris 22,86 mm), tidak ada di library KiCad.
8. Pull-up I²C mungkin sudah ada di modul ADS1115 — R5/R6 disiapkan sebagai cadangan.
9. Ukuran pin modul LM2596 dan relay mengikuti modul yang dibeli; ukur dulu sebelum layout.
10. Harga belum termasuk ongkir dan bisa berbeda antar toko.

---

## 17. Riwayat Revisi

| Rev | Isi |
|---|---|
| 1.0 | AquaCare — tandon air, ESP8266 + ADS1115 + turbidity + pH |
| 2.0 | Ganti use case ke Smart Irrigation AWD (persetujuan dosen) |
| 3.0 | Alat esensial saja, harga beli semua, perhitungan PCB Elmech |
| 4.0 | Master: skematik lengkap, netlist, PCB, firmware, web, enclosure |
| 4.1 | Audit: BOM dilengkapi (pasif, konektor, selang, bahan kayu), daftar kabel + panjang, catatan footprint modul, total Rp580.500 / Rp626.500 |
| 4.2 | + BOM hemat 3 tingkat (Rp293.000 / Rp265.000 / Rp158.500) dan integrasi prakiraan cuaca BMKG + Open-Meteo (§13.1) |
| 4.3 | Keputusan A1 (Rp305.000), DHT11 diselaraskan di §1/§4/§5/§6.2, skenario demo cuaca ditambah, catatan terminal 3P/4P |

---

## 18. Prompt Siap Pakai untuk opencode

```
Baca file SPESIFIKASI-AWD-LENGKAP.md di folder ini. Itu spesifikasi final proyek
Smart Irrigation Sawah AWD (miniatur). Tugasmu:

1. Buat proyek KiCad baru di folder pcb/ dengan nama "awd_carrier".
2. Gambar skematik sesuai §6: blok daya, regulator, MCU, ADC, antarmuka sensor,
   driver relay, dan 7 konektor. Pakai netlist §6.3 sebagai acuan nama net.
   Semua modul (NodeMCU, ADS1115, LM2596, relay) direpresentasikan sebagai
   header 2.54 mm, bukan komponen SMD.
3. Nilai komponen mengikuti tabel §6.2. Jangan mengubah nilai tanpa alasan.
4. Jalankan ERC, pastikan 0 error. Pin yang tidak dipakai diberi NC flag.
5. SEBELUM layout, buat footprint manual:
   - NodeMCU: 2 baris x 15 pin, pitch 2,54 mm, jarak antar baris 22,86 mm.
     JANGAN pakai PinHeader_2x15_P2.54mm_Vertical bawaan KiCad — jarak barisnya
     salah dan modul tidak akan masuk.
   - LM2596: 2 header 1x2 terpisah (IN+/IN- dan OUT+/OUT-).
6. Lanjut ke layout PCB: board 100 x 90 mm (boleh sampai 100 x 100 mm tanpa
   biaya tambahan), SINGLE LAYER, semua jalur di copper bottom, tidak ada via
   (fabrikasi tidak mendukung PTH).
7. Patuhi aturan Elmech: jalur minimum 0,5 mm, jarak minimum 0,35 mm,
   lubang minimum 0,6 mm, polygon clearance 0,8 mm.
8. Ikuti pembagian zona §7.3 dan urutan routing §7.4.
9. Tambahkan ground pour di sisi bawah dan silkscreen label §7.5.
10. Jalankan DRC, pastikan 0 error.
11. Export PDF per layer (copper bottom, silk top, mask top, mask bottom),
    hitam-putih, tidak mirror, skala 1:1. Simpan di pcb/export/.
12. Buat juga file BOM CSV dari skematik.
13. Laporkan: ukuran board, jumlah jalur, hasil ERC/DRC, dan daftar file output.

Jangan menambah komponen di luar §6.2. Jangan mengubah pin assignment §8.
```

---

## 19. DAFTAR BELANJA FINAL — Rp284.000

**Ini angka terakhir. Tidak ada perubahan setelah ini.**

NodeMCU yang dipakai: **LoLin v3 / Amica** — 2 baris × 15 pin, jarak baris **22,86 mm**.
Jangan beli Wemos D1 Mini (2×8 pin): footprint PCB-nya berbeda.

### Beli baru (Rp141.000)

| ✓ | Item | Harga |
|---|---|---|
| ☐ | NodeMCU ESP8266 LoLin v3 | Rp38.000 |
| ☐ | LM2596 buck converter | Rp12.000 |
| ☐ | DC jack female 5,5×2,1 | Rp3.000 |
| ☐ | DHT11 (bukan DHT22 — hemat Rp18.000) | Rp12.000 |
| ☐ | Raindrop sensor (toko murah) | Rp9.000 |
| ☐ | HC-SR04 (toko murah) | Rp12.000 |
| ☐ | Pompa celup 12 V ×2 | Rp44.000 |
| ☐ | Resistor 1k, 10k ×2, 15k, 4k7 ×2 | Rp2.000 |
| ☐ | Header male 1×40 | Rp3.000 |
| ☐ | Terminal block 2P ×2 | Rp6.000 |

### Sudah ada di keranjang Shopee (Rp122.606)

| ✓ | Item | Harga |
|---|---|---|
| ☐ | ADS1115 16-bit | Rp27.116 |
| ☐ | Relay 2 channel | Rp19.939 |
| ☐ | Capacitive soil v1.2 | Rp14.114 |
| ☐ | Female header 1×40 | Rp5.920 |
| ☐ | Dupont male–female 10 cm | Rp5.877 |
| ☐ | Fuse 2 A (isi 20) | Rp10.000 |
| ☐ | Kapasitor 100 nF (isi 10) | Rp10.850 |
| ☐ | ELCO 470 µF (isi 15) | Rp8.700 |
| ☐ | Resistor 1K8 (isi 20) | Rp4.520 |
| ☐ | Heatshrink | Rp15.570 |

Adaptor 12 V, kabel USB, jumper male–male tidak perlu dibeli.

### Batalkan dari keranjang

| Item | Alasan |
|---|---|
| DHT22 Rp55.171 | diganti DHT11 Rp12.000 |
| Raindrop Rp23.952 | toko lain Rp9.000 |
| HC-SR04 Rp27.393 | toko lain Rp12.000 |
| Pompa ×2 Rp79.440 | cukup Rp22.000/biji |
| Kabel USB Rp22.777 | sudah punya |
| Resistor 10 Ω Rp9.000 | tidak dipakai |
| Jumper M-M Rp7.005 | tidak dipakai |
| Terminal 3P/4P Rp21.655 | PCB pakai 2P, bukan 3P/4P |

### Rekap

| | |
|---|---|
| Beli baru | Rp141.000 |
| Keranjang yang dipertahankan | Rp122.606 |
| Ongkir + proteksi | ± Rp20.000 |
| **TOTAL** | **± Rp284.000** |

Sisa di bawah batas Rp400.000: **Rp116.000**.

Di luar angka ini (sesuai permintaan): PCB Elmech Rp77.000 dan media miniatur ± Rp141.000.

### Yang Tetap Tidak Berubah

| Bagian | Status |
|---|---|
| §6 skematik | tetap |
| §7 PCB (100×90, single layer, tanpa via) | tetap |
| §8 pin mapping | tetap |
| §18 prompt opencode | tetap |

Setelah belanja beres, langkah berikutnya langsung ke §18.
