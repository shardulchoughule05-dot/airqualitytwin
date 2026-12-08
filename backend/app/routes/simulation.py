"""
AURA-Twin: What-If Simulation Routes
Interacts with the Scikit-Learn Regression Model and executes ACID stored procedure sp_run_what_if_log.
"""

import json
from typing import List, Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, HTTPException, Depends
from app.db import execute_query, execute_procedure
from app.ml.model import predict_scenario
from app.auth import require_role

router = APIRouter(prefix="/api", tags=["Simulation"])

class SimulationRequest(BaseModel):
    traffic_reduction: float = Field(30.0, ge=0.0, le=100.0, description="Traffic flow reduction percentage [0-100]")
    industrial_cap: float = Field(40.0, ge=0.0, le=100.0, description="Industrial emissions cap percentage [0-100]")

@router.post("/simulate")
def run_simulation(
    req: SimulationRequest,
    current_user: dict = Depends(require_role("analyst", "admin"))
):
    """
    Executes an AI-powered What-If environmental policy simulation:
      1. Fetches current baseline AQI per zone from MySQL view v_latest_node_status.
      2. Invokes Scikit-Learn RandomForest regression model.
      3. Persists simulation run and zone breakdowns into MySQL via stored procedure sp_run_what_if_log (ACID transaction).
      4. Returns comparative predictions and improvement deltas.
    """
    try:
        # Step 1: Query current zone baselines from MySQL view
        zones_data = execute_query("""
            SELECT
                node_id,
                zone_id,
                zone_name,
                zone_type,
                COALESCE(aqi, 100) AS aqi,
                COALESCE(temperature, 25.0) AS temperature,
                COALESCE(humidity, 50.0) AS humidity
            FROM v_latest_node_status
        """, audit_name="get_sim_zone_baselines")

        if not zones_data:
            # Fallback if view is empty
            zones_data = [
                {"zone_id": "ZONE-IND-01", "zone_name": "Industrial Sector 1", "zone_type": "industrial", "node_id": "NODE-IND-01", "aqi": 215, "temperature": 24.5, "humidity": 62.0},
                {"zone_id": "ZONE-CTR-02", "zone_name": "Central City Square", "zone_type": "commercial", "node_id": "NODE-CTR-02", "aqi": 118, "temperature": 26.0, "humidity": 55.0},
                {"zone_id": "ZONE-GRN-03", "zone_name": "Green Valley Residency", "zone_type": "residential", "node_id": "NODE-GRN-03", "aqi": 48, "temperature": 23.0, "humidity": 65.0},
            ]

        # Step 2: Compute ML predictions
        sim_result = predict_scenario(
            traffic_reduction_pct=req.traffic_reduction,
            industrial_cap_pct=req.industrial_cap,
            zones=zones_data
        )

        # Step 3: Format zone data payload for MySQL JSON parameter
        zone_payload = [
            {
                "zone_id": zr["zone_id"],
                "baseline_aqi": int(zr["baseline_aqi"]),
                "predicted_aqi": int(zr["predicted_aqi"]),
            }
            for zr in sim_result["zone_results"]
        ]
        zone_json_str = json.dumps(zone_payload)

        # Step 4: Execute Stored Procedure sp_run_what_if_log (ACID Transaction)
        proc_params = [
            float(req.traffic_reduction),
            float(req.industrial_cap),
            int(sim_result["predicted_avg_aqi"]),
            int(sim_result["baseline_avg_aqi"]),
            zone_json_str,
            0  # OUT parameter p_new_run_id
        ]

        out_args, results = execute_procedure("sp_run_what_if_log", proc_params)
        new_run_id = 1
        if isinstance(out_args, dict):
            new_run_id = out_args.get("sp_run_what_if_log_arg6") or list(out_args.values())[-1]
        elif isinstance(out_args, (list, tuple)) and len(out_args) > 5:
            new_run_id = out_args[5]

        if results and len(results) > 0 and isinstance(results[0], dict):
            new_run_id = results[0].get("run_id", new_run_id)

        sim_result["run_id"] = int(new_run_id) if new_run_id is not None else 1
        return sim_result

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Simulation execution failed: {str(e)}")

@router.get("/simulation/history")
def get_simulation_history(
    limit: int = 20,
    current_user: dict = Depends(require_role("analyst", "admin"))
):
    """
    Returns historical simulation runs and per-zone breakdowns from simulation_runs and simulation_zone_results.
    """
    safe_limit = max(1, min(limit, 50))
    try:
        sql = """
        SELECT
            sr.run_id,
            sr.traffic_reduction_pct,
            sr.industrial_cap_pct,
            sr.baseline_avg_aqi,
            sr.predicted_avg_aqi,
            ROUND(((sr.baseline_avg_aqi - sr.predicted_avg_aqi) / NULLIF(sr.baseline_avg_aqi, 0)) * 100, 1) AS improvement_pct,
            DATE_FORMAT(sr.created_at, '%Y-%m-%d %H:%i:%S') AS created_at
        FROM simulation_runs sr
        ORDER BY sr.created_at DESC, sr.run_id DESC
        LIMIT %s
        """
        rows = execute_query(sql, (safe_limit,), audit_name="get_sim_history")
        if rows:
            run_ids = [r["run_id"] for r in rows]
            placeholders = ", ".join(["%s"] * len(run_ids))
            zone_rows = execute_query(
                f"""
                SELECT
                    szr.run_id,
                    szr.zone_id,
                    z.zone_name,
                    szr.baseline_aqi,
                    szr.predicted_aqi
                FROM simulation_zone_results szr
                JOIN zones z ON szr.zone_id = z.zone_id
                WHERE szr.run_id IN ({placeholders})
                ORDER BY szr.run_id DESC, szr.zone_id ASC
                """,
                tuple(run_ids),
            )
            by_run = {}
            for zr in zone_rows:
                by_run.setdefault(zr["run_id"], []).append(zr)
            for r in rows:
                r["zone_results"] = by_run.get(r["run_id"], [])
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_simulation_history: {str(e)}")
