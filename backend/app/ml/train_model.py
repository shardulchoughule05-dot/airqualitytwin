"""
AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
Machine Learning Training Pipeline
Model: Scikit-Learn RandomForestRegressor for What-If Policy Scenario Prediction
"""

import os
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score

# Seed for reproducibility
np.random.seed(42)

# Zone configurations matching Pune digital twin nodes
ZONE_CONFIGS = {
    "industrial": {"weight_traffic": 0.18, "weight_industry": 0.55, "base_aqi_mean": 215, "base_aqi_std": 15},
    "commercial": {"weight_traffic": 0.42, "weight_industry": 0.12, "base_aqi_mean": 118, "base_aqi_std": 12},
    "residential": {"weight_traffic": 0.20, "weight_industry": 0.05, "base_aqi_mean": 48, "base_aqi_std": 6},
}

ZONE_TYPE_MAP = {"industrial": 0, "commercial": 1, "residential": 2}

def generate_synthetic_dataset(n_samples=6000):
    """
    Generates realistic atmospheric dataset under varying policy intervention scenarios.
    Target AQI is modeled as a physics-informed function of:
      - Traffic flow reduction (%)
      - Industrial emission capping (%)
      - Zone type sensitivity weights (Industrial vs Commercial vs Residential)
      - Weather variables (Temperature inversions & humidity hygroscopic growth)
      - Stochastic atmospheric turbulence (Gaussian noise)
    """
    records = []
    zone_names = list(ZONE_CONFIGS.keys())

    for _ in range(n_samples):
        zone_type = np.random.choice(zone_names)
        cfg = ZONE_CONFIGS[zone_type]

        traffic_reduction = np.random.uniform(0.0, 100.0)
        industrial_cap = np.random.uniform(0.0, 100.0)
        baseline_aqi = max(20.0, np.random.normal(cfg["base_aqi_mean"], cfg["base_aqi_std"]))
        temp = np.random.uniform(18.0, 36.0)
        humidity = np.random.uniform(30.0, 85.0)

        # Policy drop factor calculation
        w_t = cfg["weight_traffic"]
        w_i = cfg["weight_industry"]
        drop_fraction = (traffic_reduction / 100.0) * w_t + (industrial_cap / 100.0) * w_i

        # Atmospheric weather effect:
        # High humidity promotes aerosol secondary formation; higher temp aids vertical dispersal
        weather_modifier = 1.0 + ((humidity - 50.0) * 0.0015) - ((temp - 25.0) * 0.002)

        # Environmental noise (wind dispersion fluctuations)
        noise = np.random.normal(0, 2.5)

        # Target AQI after policy enforcement
        predicted_aqi = baseline_aqi * (1.0 - (drop_fraction * weather_modifier)) + noise
        predicted_aqi = max(12.0, min(500.0, predicted_aqi))

        records.append({
            "zone_type_encoded": ZONE_TYPE_MAP[zone_type],
            "traffic_reduction_pct": traffic_reduction,
            "industrial_cap_pct": industrial_cap,
            "baseline_aqi": baseline_aqi,
            "temperature": temp,
            "humidity": humidity,
            "target_aqi": predicted_aqi,
        })

    return pd.DataFrame(records)

def train_and_export_model():
    print("[ML] Generating 6,000 synthetic telemetry samples for Pune zones...")
    df = generate_synthetic_dataset(n_samples=6000)

    features = [
        "zone_type_encoded",
        "traffic_reduction_pct",
        "industrial_cap_pct",
        "baseline_aqi",
        "temperature",
        "humidity",
    ]
    target = "target_aqi"

    X = df[features]
    y = df[target]

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    print("[ML] Training RandomForestRegressor (n_estimators=100)...")
    model = RandomForestRegressor(
        n_estimators=100,
        max_depth=12,
        min_samples_split=4,
        random_state=42,
        n_jobs=-1
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)

    r2 = r2_score(y_test, y_pred)
    mae = mean_absolute_error(y_test, y_pred)
    rmse = np.sqrt(mean_squared_error(y_test, y_pred))

    print(f"==================================================")
    print(f" AURA-Twin Model Evaluation Results:")
    print(f" R² Score (Coefficient of Determination): {r2:.4f}")
    print(f" MAE (Mean Absolute Error):              {mae:.4f} AQI points")
    print(f" RMSE (Root Mean Squared Error):          {rmse:.4f} AQI points")
    print(f"==================================================")

    # Export model artifact
    output_dir = os.path.dirname(os.path.abspath(__file__))
    model_path = os.path.join(output_dir, "aura_model.joblib")
    metadata_path = os.path.join(output_dir, "model_metadata.json")

    joblib.dump(model, model_path)
    print(f"[ML] Model exported successfully to: {model_path}")

    import json
    metadata = {
        "model_type": "RandomForestRegressor",
        "r2_score": round(float(r2), 4),
        "mae": round(float(mae), 4),
        "rmse": round(float(rmse), 4),
        "training_samples": len(df),
        "features": features,
    }
    with open(metadata_path, "w") as f:
        json.dump(metadata, f, indent=2)

    return model, metadata

if __name__ == "__main__":
    train_and_export_model()
