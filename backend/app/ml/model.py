"""
AURA-Twin: Model Inference Service
Exposes predict_scenario(traffic_reduction, industrial_cap, zones) for What-If scenario simulations.
"""

import os
import joblib
import numpy as np
import pandas as pd

MODEL_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_FILE = os.path.join(MODEL_DIR, "aura_model.joblib")

ZONE_TYPE_MAP = {"industrial": 0, "commercial": 1, "residential": 2}

_model = None

def get_or_load_model():
    """Lazy loader for trained joblib model. Automatically trains if missing."""
    global _model
    if _model is not None:
        return _model

    if not os.path.exists(MODEL_FILE):
        from app.ml.train_model import train_and_export_model
        _model, _ = train_and_export_model()
    else:
        _model = joblib.load(MODEL_FILE)

    return _model

def predict_scenario(traffic_reduction_pct: float, industrial_cap_pct: float, zones: list) -> dict:
    """
    Runs multi-zone what-if simulation against the ML regression model.

    :param traffic_reduction_pct: 0 to 100 percentage drop in vehicular flow
    :param industrial_cap_pct: 0 to 100 percentage emission cap on industrial units
    :param zones: List of dicts with keys: zone_id, zone_name, zone_type, aqi (current baseline)
    :return: dict with baseline_avg_aqi, predicted_avg_aqi, improvement_pct, zone_results
    """
    model = get_or_load_model()
    zone_results = []

    rows = []
    zone_baselines = []

    for z in zones:
        z_type = z.get("zone_type", "commercial").lower()
        base_aqi = float(z.get("aqi", 100))
        temp = float(z.get("temperature", 25.0))
        hum = float(z.get("humidity", 50.0))

        rows.append({
            "zone_type_encoded": ZONE_TYPE_MAP.get(z_type, 1),
            "traffic_reduction_pct": float(traffic_reduction_pct),
            "industrial_cap_pct": float(industrial_cap_pct),
            "baseline_aqi": base_aqi,
            "temperature": temp,
            "humidity": hum,
        })
        zone_baselines.append(base_aqi)

    features = [
        "zone_type_encoded",
        "traffic_reduction_pct",
        "industrial_cap_pct",
        "baseline_aqi",
        "temperature",
        "humidity",
    ]

    input_df = pd.DataFrame(rows)[features]
    predictions = model.predict(input_df)

    total_base = 0.0
    total_pred = 0.0

    for i, z in enumerate(zones):
        base_val = round(zone_baselines[i])
        pred_val = int(round(predictions[i]))

        # Safeguard: Intervention should not increase AQI beyond baseline + slight drift
        pred_val = min(base_val, max(15, pred_val))

        drop_pts = base_val - pred_val
        drop_pct = round((drop_pts / base_val) * 100.0, 1) if base_val > 0 else 0.0

        zone_results.append({
            "zone_id": z.get("zone_id", f"ZONE-{i+1}"),
            "zone_name": z.get("zone_name", "Unknown Zone"),
            "zone_type": z.get("zone_type", "commercial"),
            "node_id": z.get("node_id", f"NODE-{i+1}"),
            "baseline_aqi": base_val,
            "predicted_aqi": pred_val,
            "drop_points": drop_pts,
            "drop_pct": drop_pct,
        })

        total_base += base_val
        total_pred += pred_val

    n_zones = max(1, len(zones))
    city_baseline = round(total_base / n_zones)
    city_predicted = round(total_pred / n_zones)
    overall_improvement_pct = round(((city_baseline - city_predicted) / city_baseline) * 100.0, 1) if city_baseline > 0 else 0.0

    return {
        "traffic_reduction_pct": traffic_reduction_pct,
        "industrial_cap_pct": industrial_cap_pct,
        "baseline_avg_aqi": city_baseline,
        "predicted_avg_aqi": city_predicted,
        "improvement_pct": overall_improvement_pct,
        "zone_results": zone_results,
    }
