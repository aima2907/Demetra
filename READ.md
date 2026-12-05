# PRD Website DEMETRA
## Smart Irrigation Sawah AWD (Miniatur)

**PRD final v1.1 · 4 Desember 2026.** Cakupan demonstrasi adalah satu alat fisik miniatur. Bagian 8 dan 14 mencatat kemampuan firmware saat ini. Perilaku produk yang memerlukan perubahan firmware dirinci di bagian 9 dan 16. Dokumen ini disinkronkan dengan firmware pada firmware/awd/awd.ino, firmware/awd/control.h, firmware/awd/control.cpp, Spec Rev 4.0, dan PRD lama.

## 1. Ringkasan dan nilai jual

DEMETRA adalah dashboard lokal untuk alat irigasi sawah AWD miniatur berbasis ESP8266 NodeMCU. Perangkat membaca level air ultrasonik, soil kapasitif, sensor hujan, DHT11, lalu mengendalikan pompa isi dan pompa buang 12 V melalui relay aktif-LOW.

Dashboard menampilkan telemetry, status pompa, prakiraan cuaca, riwayat, log keputusan, kontrol manual, dan kalibrasi lokal. Nilai jualnya adalah bukti yang dapat diaudit bahwa pompa isi ditahan ketika sensor hujan atau prakiraan hujan aktif, walaupun kondisi tanah kering. Bukti terdiri dari telemetry rain atau forecast_rain, status pompa, dan event forecast_hold.

## 2. Tujuan dan ruang lingkup

Petani juga dapat membandingkan tanaman untuk musim berikutnya dan mencatat tanaman aktif. Selama demo, keputusan pompa diterapkan pada pompa miniatur. Sumber setiap pengukuran ditampilkan agar kondisi bak demo tidak dianggap sebagai pengamatan sawah.

### Termasuk

- Backend FastAPI dengan subscriber MQTT asinkron, REST, WebSocket, audit event, dan weather fetcher.
- Mosquitto LAN, SQLite WAL, dan frontend React + Vite.
- Enam halaman: Overview, Kontrol, Riwayat, Log, Kalibrasi, serta Petak & Tanaman.
- Integrasi BMKG dan Open-Meteo dengan cache, status provider, dan kedaluwarsa.
- Ekspor CSV dan log perintah, perubahan pompa, fault, boot, status device, cuaca, serta konfigurasi.

### Tidak termasuk

- Login, multi-user, RBAC, aplikasi mobile native, push/email notification, port forwarding, cloud control, dan simulator device sebagai fitur produk.
- Penambahan perangkat keras dan penyiraman otomatis palawija. Perluasan kontrak software untuk musim tanam serta STOP/GO termasuk dalam versi ini.
- Klaim bahwa nilai kalibrasi sudah diterapkan device sebelum firmware memiliki handlernya.

## 3. Persona dan user story

Operator melihat empat sensor dan dua pompa pada satu layar, mengirim satu perintah manual, dan menunggu telemetry sebagai konfirmasi. Penguji membuktikan pompa ditahan oleh hujan, menguji fault, dan membaca log. Penyusun laporan memilih rentang waktu dan mengunduh CSV.

### Perencanaan sebelum tanam

Petani memilih petak, mengisi desa (kode ADM4 dan koordinat), bulan rencana tanam, ketersediaan irigasi selama musim yang direncanakan, dan kemampuan petak mengalirkan genangan setelah hujan. Jawaban “belum tahu” sah. Web membandingkan **padi, jagung, kacang hijau, dan krai/timun**. Krai/timun menjadi satu pilihan lokal pada versi miniatur.

Untuk setiap pilihan, tampilkan penilaian “layak dipertimbangkan”, “ada syarat”, atau “data belum cukup”, berikut data petak yang dipakai, alasan, syarat atau pertanyaan lanjutan, dan rujukan budidaya yang dapat dibuka. Tampilkan semua pilihan yang layak. Aturan yang akan dirilis harus memiliki versi, sumber pertanian yang relevan dengan tanaman dan kondisi setempat, serta contoh kasus yang telah diperiksa. Jika belum ada dasar penilaian untuk suatu kondisi, tampilkan “data belum cukup”. Prakiraan tiga hari hanya membantu penjadwalan kegiatan dekat; penilaian satu musim menggunakan profil petak dan informasi ketersediaan air sepanjang musim.

Perangkat demo berlabel **Miniatur**. Telemetri bak demo hanya masuk dashboard alat. Untuk pemakaian lapangan kelak, operator harus secara eksplisit mencatat pemasangan perangkat pada petak tertentu; hanya pembacaan setelah waktu pemasangan dan dari petak yang sama yang boleh ikut dipertimbangkan. Memilih desa untuk cuaca tidak mengubah asal data sensor.

## 4. Arsitektur dan tech stack

ESP8266 mempublikasikan sawah/<DEVICE_ID>/telemetry dan /status, lalu subscribe /cmd dan /forecast. Mosquitto menjadi broker. FastAPI memakai aiomqtt untuk ingest, REST, WebSocket, event recorder, dan weather fetcher. SQLite memakai WAL. React + Vite memakai Tailwind CSS, shadcn/ui, Recharts, dan Lucide.

Jangan menambah Redux, Zustand, Redis, Docker, atau database server untuk scope ini. Satu snapshot dan koleksi riwayat cukup dikelola dengan fetch dan state React.

## 5. Model data SQLite

Semua timestamp ISO 8601 dengan offset +07:00. Boolean disimpan sebagai 0 atau 1.

    CREATE TABLE telemetry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deployment_id TEXT,
      ts TEXT NOT NULL,
      level_cm REAL NOT NULL,
      soil_pct REAL NOT NULL,
      rain INTEGER NOT NULL,
      forecast_rain INTEGER NOT NULL,
      temp_c REAL,
      rh_pct REAL,
      pump_in INTEGER NOT NULL,
      pump_out INTEGER NOT NULL,
      mode TEXT NOT NULL,
      fault TEXT
    );
    CREATE INDEX idx_telemetry_ts ON telemetry(ts);

    CREATE TABLE events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      kind TEXT NOT NULL,
      message TEXT NOT NULL,
      telemetry_id INTEGER REFERENCES telemetry(id),
      metadata_json TEXT
    );
    CREATE INDEX idx_events_ts ON events(ts);

    CREATE TABLE commands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      action TEXT NOT NULL,
      value INTEGER,
      source TEXT NOT NULL,
      command_id TEXT UNIQUE,
      device_id TEXT,
      season_version INTEGER,
      published_at TEXT,
      acknowledged_at TEXT,
      result TEXT
    );

    CREATE TABLE config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      source TEXT NOT NULL
    );

    CREATE TABLE weather_forecast (
      adm4 TEXT NOT NULL,
      issued_at TEXT,
      valid_until TEXT NOT NULL,
      provider TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      temp_c REAL,
      tp_mm REAL,
      prob_pct REAL,
      desc_id TEXT,
      fetched_at TEXT NOT NULL,
      PRIMARY KEY (adm4, provider, slot_time)
    );

    CREATE TABLE weather_state (
      adm4 TEXT NOT NULL,
      provider TEXT NOT NULL,
      last_ok TEXT,
      last_error TEXT,
      is_active INTEGER NOT NULL,
      PRIMARY KEY (adm4, provider)
    );

Entitas tambahan untuk implementasi:

| Entitas | Data dan perilaku yang wajib disimpan |
|---|---|
| Petak dan rencana | ID petak, nama, ADM4, koordinat, bulan rencana, jawaban irigasi dan drainase beserta waktu pembaruan. |
| Penempatan alat | Device, konteks miniatur/lapangan, petak bila terpasang di lapangan, waktu mulai/akhir. Telemetri lama tanpa asal yang terbukti tidak masuk rekomendasi. |
| Penilaian tanaman | ID petak, snapshot input, empat hasil beserta alasan, ID/versi aturan, rujukan dan waktu penilaian. |
| Musim dan status kontrol | Musim mulai/selesai, tanaman terkonfirmasi atau kosong, versi musim, perangkat tujuan, STOP/GO yang diminta serta status terakhir yang dikonfirmasi perangkat. Hanya satu musim aktif per petak. Catat perubahan dan ID perintah di log. |

Konfigurasi yang ditampilkan adalah target_cm 5.0, fill_on_cm 3.0, fill_off_cm 5.0, drain_on_cm 8.0, drain_off_cm 3.0, soil_dry_pct 35.0, min_on_ms 10000, min_off_ms 30000, max_runtime_ms 900000, offset_dasar_cm 20.0, soil_dry_adc, soil_wet_adc, rain_threshold_adc, dan pump_flow_lpm. Nilai yang belum didukung runtime firmware hanya disimpan lokal sebagai pending.

## 6. REST API

Semua response JSON dan error berbentuk {"detail":"..."}.

| Method | Path | Fungsi |
|---|---|---|
| GET | /api/latest | Snapshot terakhir, umur data, status device |
| GET | /api/history?from=&to=&fields= | Data telemetry terurut waktu |
| GET | /api/health | Status backend, broker, device, dan umur snapshot |
| POST | /api/command | Validasi kapabilitas dan kebijakan, catat ID perintah lalu kirim ke perangkat |
| GET | /api/events?from=&to=&kind= | Event terfilter |
| GET | /api/config | Config lokal dan waktu ubah |
| PUT | /api/config | Validasi dan simpan config |
| GET | /api/export.csv?from=&to= | CSV telemetry |
| GET | /api/weather | Forecast 24 jam dan ringkasan |
| GET | /api/weather/status | Provider aktif, last_ok, error, umur |
| POST | /api/weather/refresh | Paksa fetch forecast |

Tambahan kontrak REST: profil lewat GET/PUT /api/plots/{id}; perbandingan empat tanaman lewat POST /api/plots/{id}/recommendations; mulai/akhiri musim lewat POST /api/plots/{id}/season dengan aksi dan versi sebelumnya. Pembacaan rekomendasi bebas efek pada musim dan pompa. Perubahan musim mengirim versi kebijakan ke perangkat tujuan. UI menampilkan terpisah tanaman yang dicatat petani dan kebijakan terakhir yang dikonfirmasi alat. Permintaan yang bertabrakan dengan musim atau perintah lain ditolak; STOP selalu diprioritaskan.

Pada firmware lama, body yang dikenali adalah {"action":"pump_in","value":true}, {"action":"pump_out","value":false}, dan {"action":"reset"}. Backend menolak permintaan yang akan menyalakan kedua pompa dengan 409. Status UI selalu berasal dari telemetry. HTTP 202 hanya berarti publish ke broker berhasil.

PUT /api/config menyimpan perubahan lokal dan menandai pending karena firmware saat ini tidak menangani action set_config.

## 7. WebSocket

Endpoint WS /ws mengirim pesan berikut ketika ada perubahan:

    {"type":"telemetry","data":{...}}
    {"type":"device","data":{"online":true}}
    {"type":"weather","data":{"rain_3h":true,"prob":null,"tp_mm":null,"desc_id":"Hujan ringan","provider":"bmkg","age_min":12}}

Saat reconnect, client mengambil /api/latest, /api/weather, dan /api/health. Telemetry lebih tua dari 30 detik diberi badge device hilang.

### Cuaca per desa

Backend mengambil prakiraan BMKG dengan parameter ADM4 desa petak. BMKG menyediakan tiga hari dalam slot tiga jam; Overview menampilkan 24 jam terdekat. Tampilkan nama desa, waktu lokal slot, sumber aktif, waktu pemutakhiran sumber jika tersedia, dan umur cache. Cantumkan atribusi “Badan Meteorologi, Klimatologi, dan Geofisika (BMKG)”. [Dokumentasi resmi BMKG](https://data.bmkg.go.id/prakiraan-cuaca/)

Gunakan slot yang relevan untuk tiga jam ke depan. Untuk BMKG, tetapkan sinyal hujan dari kode/deskripsi hujan yang dikenali atau nilai curah hujan yang memang disediakan dan memenuhi ambang. Pertahankan nilai yang hilang sebagai null. Jika BMKG gagal atau datanya sudah tidak berlaku, coba Open-Meteo untuk koordinat petak yang sama. Gunakan peluang hujan ≥60% atau akumulasi ≥1 mm dalam jendela tiga jam bila datanya tersedia. Simpan sumber, waktu slot dan dasar keputusan; hindari mencampur angka antarprovider. Jika keduanya gagal, tampilkan cache yang masih berlaku beserta umurnya; setelah habis, tampilkan “prakiraan belum tersedia” dan jalankan aturan lokal berbasis sensor. Nilai tidak diketahui tidak boleh tampil sebagai “cerah” atau “peluang 0%”. Uji dengan respons rekaman dan panggilan langsung dari lingkungan demo.

## 8. MQTT dan payload aktual

Base topic adalah sawah/<DEVICE_ID>. Firmware saat ini mendefinisikan DEVICE_ID sebagai sawah01.

| Topic | Arah | QoS | Retain |
|---|---|---:|---|
| sawah/<id>/telemetry | device ke server | 0 | false |
| sawah/<id>/status | device ke server | 0 (online dan LWT) | true |
| sawah/<id>/cmd | server ke device | 1 | false |
| sawah/<id>/forecast | server ke device | 1 | true |

Status adalah string online atau LWT offline. Payload telemetry dari publishTelemetry() persis memiliki field berikut:

    {"level_cm":4.2,"soil_pct":38,"rain":false,"forecast_rain":true,
     "temp_c":29.4,"rh_pct":71,"pump_in":false,"pump_out":false,
     "mode":"IDLE","fault":null}

Payload forecast yang dibaca onMqtt() adalah:

    {"rain_3h":true,"prob":78,"tp_mm":3.4,
     "valid_until":"2026-11-17T17:00:00+07:00"}

Firmware menganggap hujan efektif jika rain_3h true, prob minimal 60, atau tp_mm minimal 1.0. Forecast stale setelah dua jam dari penerimaan MQTT. Firmware belum memakai valid_until sebagai pembanding waktu.

### Kontrak target untuk firmware baru

Tambahkan versi kemampuan, ID perintah unik, versi musim dan aksi stop, go, set_season, pump_in, pump_out, reset. Kirim perintah tanpa retain. Balasan pada sawah/<id>/ack memuat ID yang sama, hasil applied/rejected, alasan, versi musim, status jeda, mode dan kedua keluaran. Kirim snapshot keadaan aktual saat tersambung kembali. Backend menyimpan requested/pending, applied atau rejected. Retry dengan ID yang sama tidak boleh mengulang aksi fisik. Perintah GO/manual lama, kedaluwarsa atau mendahului STOP terbaru harus ditolak. Firmware lama tetap dapat menampilkan telemetri; UI menandai kontrol baru “memerlukan pembaruan firmware”.

## 9. State dan fault

### Kebijakan operasi yang disepakati

| Tanaman aktif pada perangkat | GO / operasi diizinkan | Manual yang tersedia |
|---|---|---|
| Padi | Evaluasi ulang kondisi air, tanah, hujan dan fault untuk AWD | Isi sekarang atau Buang sekarang |
| Jagung, kacang hijau, krai/timun | Pemantauan; kedua pompa diam sampai ada permintaan buang | Buang sekarang untuk genangan |
| Petak kosong atau belum dicatat | Kedua pompa mati | Tidak ada |

- **STOP** membatalkan permintaan aktif dan segera mematikan kedua keluaran setelah diterima NodeMCU, termasuk selama minimum ON. Sensor, cuaca, dan riwayat terus berjalan. Status jeda disimpan lokal dan bertahan melewati reboot. Saat boot, keluaran dimulai OFF; jika status persisten tidak valid, tetap jeda.
- **GO** melepas jeda setelah pemeriksaan sensor, kebijakan tanaman dan fault. Perintah manual sebelumnya dibuang. GO saat fault ditolak dengan alasan. Reset fault tidak menghapus STOP. Saat offline, tampilkan “STOP belum terkonfirmasi” jika diminta; ulangi STOP tertunda saat tersambung, tanpa mengantre GO atau perintah menyalakan pompa. Perangkat tetap mengikuti keadaan terakhir yang benar-benar diterimanya.
- Isi manual berhenti pada batas atas isi, buang manual berhenti pada batas rendah, sensor level gagal, STOP atau batas durasi. Jalankan penghentian untuk masing-masing aksi di NodeMCU, termasuk saat Wi-Fi putus. Maksimum runtime 15 menit. Kedua keluaran tidak boleh aktif bersamaan; matikan kanal lama dan beri waktu kontak lepas sebelum menyalakan kanal baru.
- Akhiri musim atau ganti tanaman membatalkan permintaan lama dan mematikan keluaran sebelum kebijakan baru berlaku. Memulai musim tidak menghapus jeda STOP. Menyimpan rekomendasi musim depan tidak mengirim perintah ke alat.

### Mode dasar firmware saat ini

| Mode | Arti aktual | UI |
|---|---|---|
| IDLE | Tidak ada pompa diminta | Badge Siaga |
| FILLING | Pompa isi aktif menurut FSM | Badge Mengisi, pump_in ON |
| DRAINING | Pompa buang aktif menurut FSM | Badge Membuang, pump_out ON |
| MANUAL | manual_fill atau manual_drain aktif | Badge Manual |
| FAULT | Fault ter-latch, semua pompa OFF sampai reset | Badge merah, kontrol disabled |

| Fault | Kondisi | UI |
|---|---|---|
| NONE | Tidak ada fault | Tidak ada alarm |
| ULTRASONIC_RANGE | Timeout atau jarak di luar 2 sampai 200 cm | Alarm merah |
| SENSOR_FAIL | DHT gagal tiga kali berturut-turut | Alarm merah |
| RUNTIME_LIMIT | Runtime melewati 15 menit | Alarm merah, reset diperlukan |

FSM memakai fill_on 3 cm, fill_off 5 cm, drain_on 8 cm, drain_off 3 cm, soil_dry 35 persen, minimum ON 10 detik, minimum OFF 30 detik, dan maximum runtime 900 detik. Hujan sensor atau forecast menghentikan permintaan isi. Drain diprioritaskan saat dua permintaan bertabrakan.

## 10. Halaman UI

### Overview

Kartu level air, soil, hujan, dan DHT harus menampilkan angka, unit, umur, ambang, mode, fault, dua status pompa, dan badge forecast. Saat rain atau forecast_rain aktif, tampilkan alasan pompa isi ditahan jika pump_in OFF karena rule tersebut. Tampilkan sumber cuaca dan umur cache.

### Kontrol

Tampilkan STOP, GO, Isi sekarang, Buang sekarang, dan Reset fault sesuai kebijakan bagian 9. Bedakan permintaan terkirim, ACK perangkat, dan telemetri terakhir beserta waktunya. Telemetri relay menyatakan keluaran yang diperintahkan; aliran air fisik dinilai saat demo. Saat offline atau FAULT, blokir perintah menyalakan. STOP dapat diminta meskipun koneksi terputus.

### Petak & Tanaman

Form profil petak dan empat kartu perbandingan dengan alasan, rujukan, pertanyaan yang belum terjawab, serta bulan penilaian. Pisahkan tindakan “Bandingkan pilihan musim depan”, “Akhiri musim” dan “Mulai tanam”. Tampilkan tanaman aktif, konteks Miniatur/Lapangan dan status konfirmasi perangkat.

### Riwayat

Grafik level_cm, soil_pct, temp_c, dan rh_pct dengan unit, WIB, rentang 1 jam, 6 jam, 24 jam, 7 hari, serta garis referensi 3, 5, dan 8 cm. Sediakan tabel alternatif dan ekspor CSV.

### Log

Tabel waktu, jenis, pesan, mode, dan referensi telemetry. Jenis minimum pump_on, pump_off, rain, forecast_hold, fault, boot, config, dan device_status. Sediakan filter jenis serta rentang waktu.

### Kalibrasi

Input soil_dry_adc, soil_wet_adc, offset_dasar_cm, rain_threshold_adc, dan pump_flow_lpm. Validasi angka dan rentang. Setelah simpan, tampilkan “tersimpan di dashboard, belum diterapkan device” sampai handler firmware tersedia.

## 11. Design system dan aksesibilitas

Gunakan layout sidebar terang untuk proyektor, off-white #fafaf8, permukaan putih, teks gelap, hijau tua untuk normal, amber untuk hujan atau cache stale, merah untuk fault, dan abu-abu untuk offline. Gunakan Inter atau system-ui, angka tabular, radius 6 px, grid 4 px, dan grafik garis tanpa gradient.

Setiap status memiliki teks selain warna. Semua kontrol bisa dicapai dengan keyboard dan memiliki focus ring. Kontras teks minimal 4.5:1. Sediakan tabel data alternatif untuk grafik. Jangan memakai animasi angka, 3D, atau splash screen.

## 12. Non-functional requirements

| ID | Target |
|---|---|
| NFR-1 | Telemetry ke layar maksimal 2 detik |
| NFR-2 | /api/latest kurang dari 100 ms pada database lokal |
| NFR-3 | Riwayat 24 jam kurang dari 500 ms |
| NFR-4 | WebSocket pulih maksimal 5 detik setelah broker hidup |
| NFR-5 | Backend tetap berjalan saat device offline |
| NFR-6 | Internet putus menghasilkan mode sensor dan status cuaca |
| NFR-7 | Tidak ada command UI yang meminta dua pompa ON |
| NFR-8 | Responsif pada 360 sampai 1920 px |
| NFR-9 | Timestamp umur data selalu terlihat |
| NFR-10 | Command dan perubahan state dapat ditelusuri ke timestamp |

## 13. Kriteria penerimaan

A1–A5 dan A9–A10 diuji pada musim padi terkonfirmasi, GO, sensor valid dan timer yang mengizinkan operasi. Skenario ini adalah target uji produk.

| ID | Skenario | Harapan |
|---|---|---|
| A1 | Level <3 cm, soil <35%, tidak hujan | FILLING, pump_in true, event pump_on |
| A2 | Kondisi A1 ditambah sensor hujan basah | pump_in false, rain true, alasan ditahan |
| A3 | Forecast rain_3h true | forecast retained diterima, forecast_rain true, forecast_hold |
| A4 | Level >=8 cm | DRAINING, pump_out true, interlock pump_in |
| A5 | Level turun <=3 cm | pump_out false dan IDLE |
| A6 | Ultrasonik timeout atau di luar rentang | FAULT ULTRASONIC_RANGE, pompa OFF |
| A7 | DHT gagal tiga kali | FAULT SENSOR_FAIL dan alarm |
| A8 | Pompa berjalan 15 menit | FAULT RUNTIME_LIMIT dan pompa OFF |
| A9 | Command manual pump in | MANUAL dan telemetry mengonfirmasi |
| A10 | Command lawan saat pompa aktif | HTTP 409 dan tidak publish konflik |
| A11 | Broker atau Wi-Fi mati | device hilang terlihat, backend tidak crash |
| A12 | Dua provider cuaca gagal | Cache/status error tampil, sensor tetap tersedia |

| ID | Skenario tambahan | Hasil yang harus diamati |
|---|---|---|
| A13 | Bak demo digenangi saat petani membandingkan petak asli | Dashboard alat berubah; empat hasil petak tetap bersumber dari profil petak. Asal sensor terlihat. |
| A14 | Data drainase penentu belum diketahui | Hasil terkait menyatakan data belum cukup dan mengajukan pertanyaan spesifik. Dengan profil lengkap, setiap penilaian punya alasan dan rujukan. |
| A15 | Saat musim padi aktif, petani menyimpan rekomendasi jagung | Versi musim dan keluaran tidak berubah. Setelah musim diakhiri dan dikonfirmasi, kedua pompa mati. |
| A16 | Ulangi pada tiap palawija lalu pada petak kosong | Palawija menolak isi dan mengizinkan buang manual saja; buang berhenti di batas rendah. Petak kosong menolak kedua aksi manual. |
| A17 | STOP saat pompa berjalan, lalu reboot dan putus Wi-Fi | Setelah STOP diterima, kedua keluaran OFF, tetap OFF setelah reboot, telemetri sensor berlanjut saat koneksi tersedia. |
| A18 | STOP saat offline, lalu hubungkan kembali | UI menandai belum terkonfirmasi. Setelah alat menerima STOP, ACK dan snapshot menunjukkan jeda dan kedua keluaran OFF. Retry tetap idempoten. |
| A19 | GO pada padi yang cukup air, GO pada palawija, GO saat fault | Padi dinilai ulang; palawija menunggu buang manual; fault menolak GO. Tidak ada perintah manual lama yang dijalankan. |
| A20 | Uji manual isi dan buang, kehilangan level, jaringan putus, serta timeout | Batas level/durasi dan fault menghentikan pompa secara lokal. Log mencatat alasan; pergantian kanal diuji tanpa tumpang tindih. |
| A21 | BMKG tersedia tanpa probabilitas, lalu BMKG gagal, lalu cache cadangan habis | Desa/waktu/atribusi benar; persentase yang hilang tetap kosong; fallback memakai lokasi sama; akhirnya muncul “prakiraan belum tersedia”. |
| A22 | Sambungkan firmware lama, lalu uji perintah basi setelah pembaruan | UI menyatakan perlu pembaruan; firmware baru menolak perintah GO/manual lama setelah STOP atau perubahan musim. |

## 14. Sinkronisasi hardware

| Fakta | Symbol firmware | File |
|---|---|---|
| SDA GPIO4 D2 | PIN_SDA | firmware/awd/awd.ino |
| SCL GPIO5 D1 | PIN_SCL | firmware/awd/awd.ino |
| Ultrasonik trigger GPIO13 D7 | PIN_TRIG | firmware/awd/awd.ino |
| Ultrasonik echo GPIO12 D6 | PIN_ECHO | firmware/awd/awd.ino |
| DHT11 GPIO14 D5 | PIN_DHT dan DHT_TYPE | firmware/awd/awd.ino |
| Relay isi GPIO2 D4 | PIN_IN1 | firmware/awd/awd.ino |
| Relay buang GPIO0 D3 | PIN_IN2 | firmware/awd/awd.ino |
| Relay aktif LOW | digitalWrite pada loop | firmware/awd/awd.ino |
| Mode | enum class Mode, mode_name | firmware/awd/control.h dan control.cpp |
| Fault | enum class Fault, fault_name | firmware/awd/control.h dan control.cpp |
| Threshold dan timer | struct Config | firmware/awd/control.h |
| FSM | Controller::update | firmware/awd/control.cpp |
| Commands | onMqtt, Command | firmware/awd/awd.ino dan control.h |
| Telemetry | publishTelemetry | firmware/awd/awd.ino |
| Forecast | onMqtt, fc_rain3h, fc_valid | firmware/awd/awd.ino |
| Topic | DEVICE_ID dan topic* | firmware/awd/awd.ino |

## 15. Mismatch PRD lama dan koreksi

1. PRD lama memakai mode AUTO, MANUAL, FAULT. Firmware memakai IDLE, FILLING, DRAINING, FAULT, MANUAL.
2. PRD lama tidak memiliki fill_off_cm. Firmware memakai hysteresis fill_on_cm 3 dan fill_off_cm 5.
3. PRD lama menganggap set_config tersedia. onMqtt hanya menangani pump_in, pump_out, reset, dan forecast.
4. PRD lama menyebut mode_auto. Firmware tidak mengenal action itu. Reset memakai {"action":"reset"}.
5. PRD lama tidak konsisten mencantumkan forecast_rain. Firmware selalu mengirimnya.
6. PRD lama memodelkan status sebagai JSON. Firmware mengirim string online dan offline.
7. PRD lama menetapkan auto-return manual 30 detik. Firmware tidak memiliki timer itu atau command AUTO. Backend hanya boleh mengimplementasikan perilaku tersebut sebagai fitur yang jelas dan terpisah.
8. PRD lama mengklaim buffer telemetry device ketika broker restart. Firmware yang dibaca tidak memiliki antrean persistensi, sehingga klaim itu dihapus.
9. PRD lama memakai nama level_target_cm dan level_fill_on_cm. Kontrak ini memakai nama field Config firmware target_cm, fill_on_cm, fill_off_cm, drain_on_cm, dan drain_off_cm.

## 16. Gap firmware dan TODO

- Tambahkan action set_config di onMqtt(), validasi key dan rentang, lalu terapkan ke Config dan offset_dasar_cm. Gunakan EEPROM atau LittleFS bila harus persisten setelah reboot.
- Implementasikan kontrak ACK, kemampuan, deduplikasi, urutan perintah, versi musim, serta jeda persisten pada bagian 8–9. Firmware saat ini belum menerapkannya. Telemetri berikutnya saja tidak membuktikan bahwa perintah tertentu diterima.
- Tambahkan timestamp device bila pengukuran latensi harus memakai waktu publish, bukan waktu terima.
- Perbaiki timer MANUAL agar melacak keluaran fisik per kanal dan auto-cut tetap berjalan; hitung kegagalan DHT per pembacaan baru. Uji batas level manual, interlock saat transisi, dan cek hasil inisialisasi ADS sebelum mengizinkan pompa.
- Terapkan valid_until di firmware bila batas waktu forecast harus ditegakkan device.
- Isi kredensial Wi-Fi dan MQTT yang masih TODO tanpa memasukkannya ke PRD atau repository publik.
- Pindahkan SOIL_DRY_ADC, SOIL_WET_ADC, dan RAIN_THRESH dari konstanta compile-time ke konfigurasi runtime jika halaman Kalibrasi harus benar-benar mengubah device.

## 17. Definition of Done

Lampirkan hasil A1–A22, versi firmware, aturan tanaman beserta rujukan, dan bukti sumber cuaca. Untuk kontrol, verifikasi ACK dan keluaran relay pada miniatur fisik, termasuk STOP saat operasi, reboot, putus jaringan, serta batas manual. Untuk rekomendasi, demonstrasikan petak dengan data lengkap dan petak dengan data kurang. Catat kapabilitas yang belum lulus uji sebagai belum tersedia. PRD ini menetapkan persyaratan rilis; status implementasi dibuktikan melalui pengujian tersebut.


