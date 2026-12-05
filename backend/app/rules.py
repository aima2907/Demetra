"""Motor aturan tanaman, saran tanam, evaluasi cuaca, dan validator keselamatan pompa."""
from datetime import datetime, timedelta

from . import config, db
from .state import WIB, now_wib

CROP_LABELS = {
    "padi": "Padi",
    "jagung": "Jagung",
    "kacang_hijau": "Kacang Hijau",
    "krai_timun": "Krai / Timun",
}

RULE_VERSION = "awd-crop-rules-v1.1"


def build_recommendations(plot_id: str, profile: dict) -> dict:
    """Penilaian 4 tanaman bersumber dari profil petak, bukan telemetri bak demo (PRD §3)."""
    irr = profile.get("irrigation_availability", "belum_tahu")
    drn = profile.get("drainage_capability", "belum_tahu")
    month = profile.get("planned_month") or "Belum dipilih"
    used = [
        f"Desa: {profile.get('village_name', '-')} (ADM4 {profile.get('adm4', '-')})",
        f"Bulan rencana tanam: {month}",
        f"Ketersediaan irigasi: {irr.replace('_', ' ')}",
        f"Drainase pascahujan: {drn.replace('_', ' ')}",
    ]

    items = [
        {
            "crop_id": "padi",
            "crop_name": CROP_LABELS["padi"],
            "verdict": "data belum cukup"
            if irr == "belum_tahu"
            else ("ada syarat" if irr == "tidak_ada" else "layak dipertimbangkan"),
            "plot_data_used": used,
            "reason": (
                "Ketersediaan air irigasi sepanjang musim belum diketahui sehingga kecukupan AWD belum dapat dipastikan."
                if irr == "belum_tahu"
                else (
                    "Tanpa dukungan irigasi, padi bergantung pada curah hujan dan berisiko kekurangan air pada fase kritis."
                    if irr == "tidak_ada"
                    else f"Irigasi {irr} mendukung AWD target 3-5 cm pada bulan {month}."
                )
            ),
            "conditions_or_questions": (
                ["Apakah sumber air irigasi tersedia sepanjang 3-4 bulan musim tanam?"]
                if irr == "belum_tahu"
                else (
                    ["Gunakan AWD ketat (isi saat level < 3 cm dan tanah < 35%)."]
                    if irr == "terbatas"
                    else (
                        ["Pertimbangkan varietas padi gogo atau tunggu awal musim hujan."]
                        if irr == "tidak_ada"
                        else []
                    )
                )
            ),
            "reference_title": "Balitbangtan - Panduan Pengairan Berselang (AWD) Padi Sawah",
            "reference_detail": (
                "AWD menjaga tinggi air 3-5 cm saat pengisian dan membiarkan surut untuk aerasi akar."
            ),
        },
        {
            "crop_id": "jagung",
            "crop_name": CROP_LABELS["jagung"],
            "verdict": "data belum cukup"
            if drn == "belum_tahu"
            else ("ada syarat" if drn == "buruk" else "layak dipertimbangkan"),
            "plot_data_used": used,
            "reason": (
                "Kemampuan petak mengalirkan genangan belum diketahui. Jagung sensitif terhadap genangan."
                if drn == "belum_tahu"
                else (
                    "Drainase buruk berisiko membuat akar tergenang saat hujan lebat."
                    if drn == "buruk"
                    else f"Drainase {drn} memungkinkan pembuangan genangan cepat untuk jagung."
                )
            ),
            "conditions_or_questions": (
                ["Seberapa cepat air hujan surut dari petak setelah hujan deras?"]
                if drn == "belum_tahu"
                else (
                    ["Buat guludan tinggi dan siapkan pompa buang aktif."]
                    if drn == "buruk"
                    else ["Pompa isi tidak otomatis; pompa buang hanya untuk genangan."]
                )
            ),
            "reference_title": "Kementan - Budidaya Jagung pada Lahan Sawah Pasca Padi",
            "reference_detail": "Jagung butuh tanah lembap tanpa tergenang; drainase harus lancar.",
        },
        {
            "crop_id": "kacang_hijau",
            "crop_name": CROP_LABELS["kacang_hijau"],
            "verdict": "data belum cukup"
            if drn == "belum_tahu"
            else ("ada syarat" if drn == "buruk" else "layak dipertimbangkan"),
            "plot_data_used": used,
            "reason": (
                "Drainase petak diperlukan karena kacang hijau rentan busuk akar bila tergenang."
                if drn == "belum_tahu"
                else (
                    "Drainase buruk berisiko merusak perakaran kacang hijau saat hujan."
                    if drn == "buruk"
                    else "Kacang hijau berumur pendek, hemat air, cocok rotasi pasca panen padi."
                )
            ),
            "conditions_or_questions": (
                ["Apakah petak punya saluran pembuangan ke parit tersier?"]
                if drn == "belum_tahu"
                else (
                    ["Buat bedengan dan saluran keliling sebelum tanam."]
                    if drn == "buruk"
                    else ["Manfaatkan kelembapan tanah tersisa tanpa penggenangan."]
                )
            ),
            "reference_title": "Balitkabi - Teknologi Budidaya Kacang Hijau Lahan Sawah",
            "reference_detail": "Kacang hijau cocok setelah padi dengan memanfaatkan lengas tanah tersisa.",
        },
        {
            "crop_id": "krai_timun",
            "crop_name": CROP_LABELS["krai_timun"],
            "is_local_option": True,
            "verdict": "data belum cukup"
            if (drn == "belum_tahu" or irr == "belum_tahu")
            else ("ada syarat" if drn == "buruk" else "layak dipertimbangkan"),
            "plot_data_used": used,
            "reason": (
                "Data irigasi dan drainase belum lengkap untuk menilai risiko kekeringan atau genangan."
                if (drn == "belum_tahu" or irr == "belum_tahu")
                else (
                    "Drainase buruk dapat memicu layu dan busuk buah bila terjadi genangan."
                    if drn == "buruk"
                    else "Komoditas lokal bernilai cepat (45-55 hari) dengan kebutuhan drainase lancar."
                )
            ),
            "conditions_or_questions": (
                ["Lengkapi data ketersediaan air dan kecepatan surut genangan petak."]
                if (drn == "belum_tahu" or irr == "belum_tahu")
                else (
                    ["Gunakan bedengan tinggi/mulsa dan buang genangan saat hujan deras."]
                    if drn == "buruk"
                    else ["Pilihan musim sela; pengairan hanya saat tanah kering."]
                )
            ),
            "reference_title": "Balitsa - Budidaya Timun & Krai Lahan Sawah",
            "reference_detail": "Krai/timun butuh kelembapan terjaga dengan drainase baik.",
        },
    ]
    return {
        "plot_id": plot_id,
        "rule_version": RULE_VERSION,
        "assessed_month": month,
        "assessed_at": now_wib(),
        "data_source_note": (
            "Penilaian bersumber dari profil petak & informasi musim "
            "(bukan dari telemetri bak demo miniatur)."
        ),
        "items": items,
    }


PHASE_LABELS = {
    "PERSIAPAN_LAHAN": "Persiapan Lahan",
    "VEGETATIF": "Vegetatif Aktif",
    "GENERATIF": "Generatif / Pembungaan",
    "PASCA_PANEN": "Pasca Panen",
}


async def planting_advice(phase: str | None) -> dict:
    since = (datetime.now(WIB) - timedelta(days=14)).isoformat(timespec="seconds")
    rows = await db.telemetry_since(since)
    soils = [r["soil_pct"] for r in rows if r["soil_pct"] is not None]
    levels = [r["level_cm"] for r in rows if r["level_cm"] is not None]
    rain_days = len({(r["ts"] or "")[:10] for r in rows if r["rain"]})

    avg_soil = round(sum(soils) / len(soils), 1) if soils else 0.0
    avg_level = round(sum(levels) / len(levels), 1) if levels else 0.0
    phase = phase or ("PASCA_PANEN" if avg_level < 2.0 else "VEGETATIF")

    if phase == "PASCA_PANEN":
        rotation = (
            "Rotasi palawija (jagung atau kacang hijau) dapat dipertimbangkan pada fase pasca panen ini."
        )
        advice = (
            "Lahan memasuki masa jeda pasca panen. Jadwalkan tanam padi berikutnya saat awal periode hujan konsisten."
        )
        water = "Hentikan penggenangan aktif sementara; biarkan tanah mengalami aerasi ringan."
    else:
        rotation = None
        advice = (
            "Tren 14 hari menunjukkan kelembapan tanah stabil; pertahankan jadwal tanam sesuai siklus AWD."
        )
        water = (
            "Terapkan AWD: isi hingga 5 cm saat level turun di bawah 3 cm dan tanah < 35%, lalu biarkan surut."
        )

    return {
        "label": "Saran",
        "crop": "PADI",
        "phase": phase,
        "phase_label": PHASE_LABELS.get(phase, phase),
        "planting_time_advice": advice,
        "water_strategy": water,
        "palawija_rotation": rotation,
        "short_reason": (
            f"Rata-rata level air 14 hari {avg_level} cm dengan kelembapan tanah {avg_soil}% "
            f"dan {rain_days} hari hujan terukur."
        ),
        "data_source": "Riwayat sensor 14 hari (SQLite) & tren BMKG",
        "trend_days": 14,
        "avg_soil_pct": avg_soil,
        "avg_level_cm": avg_level,
        "rain_days": rain_days,
        "disclaimer": "Saran umum, bukan pengganti penyuluh pertanian.",
    }


RANGE_HOURS = {"1h": 1, "6h": 6, "24h": 24, "7d": 24 * 7}
RANGE_LABELS = {
    "1h": "1 jam terakhir",
    "6h": "6 jam terakhir",
    "24h": "24 jam terakhir",
    "7d": "7 hari terakhir",
}


async def forecast_evaluation(range_id: str) -> dict:
    hours = RANGE_HOURS.get(range_id, 168)
    since = (datetime.now(WIB) - timedelta(hours=hours)).isoformat(timespec="seconds")
    telemetry = await db.telemetry_since(since)
    sensor_by_slot: dict[str, bool] = {}
    for row in telemetry:
        sensor_by_slot.setdefault(row["ts"][:13], bool(row["rain"]))

    rows = []
    tp = fp = tn = fn = 0
    for provider in ("bmkg", "open-meteo"):
        for slot in await db.weather_slots(provider):
            key = slot["slot_time"][:13]
            if key not in sensor_by_slot:
                continue
            forecast_rain = (slot["tp_mm"] or 0) >= 1.0 or (
                slot["prob_pct"] is not None and slot["prob_pct"] >= 60
            )
            sensor_rain = sensor_by_slot[key]
            outcome = (
                "TP"
                if forecast_rain and sensor_rain
                else "FP"
                if forecast_rain
                else "TN"
                if not sensor_rain
                else "FN"
            )
            if outcome == "TP":
                tp += 1
            elif outcome == "FP":
                fp += 1
            elif outcome == "TN":
                tn += 1
            else:
                fn += 1
            rows.append(
                {
                    "id": f"eval-{len(rows)}",
                    "slot_time": slot["slot_time"],
                    "provider": "BMKG" if provider == "bmkg" else "Open-Meteo",
                    "forecast_rain": forecast_rain,
                    "prob_pct": slot["prob_pct"],
                    "tp_mm": slot["tp_mm"],
                    "sensor_rain": sensor_rain,
                    "outcome": outcome,
                }
            )

    total = tp + fp + tn + fn
    return {
        "window_label": RANGE_LABELS.get(range_id, "7 hari terakhir"),
        "from": since,
        "to": now_wib(),
        "total_samples": total,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": round(tp / (tp + fp) * 100, 1) if tp + fp else None,
        "recall": round(tp / (tp + fn) * 100, 1) if tp + fn else None,
        "note": "Sampel kecil, bukan klaim akurasi statistik jangka panjang.",
        "rows": rows,
    }


class Rejected(Exception):
    """Perintah ditolak validator keselamatan (HTTP 409)."""


def validate_command(action: str, value: bool) -> None:
    """Interlock pompa, lockout FAULT, dan batas aman level (PRD §9, NFR-7)."""
    t = state_snapshot()
    if action in ("stop", "emergency_stop"):
        return  # STOP selalu diprioritaskan, boleh saat offline
    if action in ("reset", "reset_fault", "go"):
        return
    if t["state"] == "FAULT":
        raise Rejected("ditolak: sistem dalam FAULT - reset fault terlebih dahulu")
    if t["device_status"] == "OFFLINE":
        raise Rejected("ditolak: perangkat ESP8266 sedang OFFLINE")
    crop = current_crop()
    if value and action == "pump_in":
        if not crop:
            raise Rejected("ditolak: petak kosong atau belum dicatat")
        if crop != "padi":
            raise Rejected(f"ditolak: kebijakan tanaman {crop} hanya mengizinkan buang manual")
        if t["pump_out"]:
            raise Rejected("ditolak (409): interlock aktif, pompa buang sedang menyala")
        if (t["level_cm"] or 0) >= config.MAX_SAFE_LEVEL_CM:
            raise Rejected("ditolak: level sudah maksimum")
    if value and action == "pump_out":
        if t["pump_in"]:
            raise Rejected("ditolak (409): interlock aktif, pompa isi sedang menyala")
        if (t["level_cm"] or 0) <= config.MIN_SAFE_LEVEL_CM:
            raise Rejected("ditolak: level sudah minimum")


def state_snapshot() -> dict:
    from .state import state

    return state.snapshot()


def current_crop() -> str | None:
    from .state import state

    return state.season.get("confirmed_crop_policy")