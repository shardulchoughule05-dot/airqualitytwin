"""
AURA-Twin: Telemetry & Air Quality Routes
Serves live atmospheric metrics, time series trends, zone cards, and alert incidents from MySQL.
"""

from typing import List, Optional
from fastapi import APIRouter, Query, HTTPException
from app.db import execute_query, execute_procedure

router = APIRouter(prefix="/api", tags=["Telemetry"])

@router.get("/summary")
def get_city_summary():
    """
    Returns city-wide summary KPIs:
      - Active virtual sensor nodes count
      - Average city AQI + qualitative band
      - High-alert zones count (AQI > 200)
    """
    try:
        # Executes stored procedure sp_get_city_summary
        _, results = execute_procedure("sp_get_city_summary", [0, 0, 0, ""])
        if results and len(results) > 0:
            row = results[0]
            avg_aqi = int(row.get("avg_city_aqi", 132))
            cat = row.get("aqi_category", "Moderate")
            return {
                "active_virtual_nodes": int(row.get("active_nodes", 3)),
                "avg_city_aqi": avg_aqi,
                "high_alert_zones": int(row.get("high_alert_zones", 1)),
                "aqi_category": cat,
                "band_color": "#f43f5e" if avg_aqi > 200 else ("#facc15" if avg_aqi > 100 else "#34d399"),
            }
        else:
            # Fallback to direct query on v_latest_node_status view
            row = execute_query("""
                SELECT
                    COUNT(*) as active_nodes,
                    COALESCE(ROUND(AVG(aqi)), 132) as avg_aqi,
                    SUM(CASE WHEN aqi > 200 THEN 1 ELSE 0 END) as high_alert_zones
                FROM v_latest_node_status
            """, fetchone=True, audit_name="get_summary_fallback")

            avg_aqi = int(row.get("avg_aqi", 132))
            cat = "Critical" if avg_aqi > 200 else ("Moderate" if avg_aqi > 100 else "Good")
            return {
                "active_virtual_nodes": int(row.get("active_nodes", 3)),
                "avg_city_aqi": avg_aqi,
                "high_alert_zones": int(row.get("high_alert_zones", 1)),
                "aqi_category": cat,
                "band_color": "#f43f5e" if avg_aqi > 200 else ("#facc15" if avg_aqi > 100 else "#34d399"),
            }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_city_summary: {str(e)}")

@router.get("/zones")
def get_zones_status():
    """
    Returns all zones with their latest telemetry readings, coordinates, and AQI bands from v_latest_node_status.
    """
    try:
        sql = """
        SELECT
            node_id,
            zone_id,
            zone_name,
            zone_type,
            CAST(latitude AS DOUBLE) AS latitude,
            CAST(longitude AS DOUBLE) AS longitude,
            node_status,
            COALESCE(pm25, 0.0) AS pm25,
            COALESCE(pm10, 0.0) AS pm10,
            COALESCE(no2, 0.0) AS no2,
            COALESCE(temperature, 25.0) AS temperature,
            COALESCE(humidity, 50.0) AS humidity,
            COALESCE(aqi, 100) AS aqi,
            COALESCE(aqi_band, 'Moderate') AS aqi_band,
            COALESCE(band_color, '#facc15') AS band_color,
            DATE_FORMAT(recorded_at, '%H:%M:%S') AS last_update
        FROM v_latest_node_status
        ORDER BY zone_id ASC
        """
        rows = execute_query(sql, audit_name="get_zones_status")

        # Map UI coordinate offsets for SVG Spatial Twin visualization
        coord_map = {
            "NODE-IND-01": {"x": 22, "y": 30, "wT": 0.18, "wI": 0.55},
            "NODE-CTR-02": {"x": 55, "y": 58, "wT": 0.42, "wI": 0.12},
            "NODE-GRN-03": {"x": 80, "y": 28, "wT": 0.20, "wI": 0.05},
        }

        enriched = []
        for r in rows:
            cfg = coord_map.get(r["node_id"], {"x": 50, "y": 50, "wT": 0.3, "wI": 0.3})
            enriched.append({
                "id": r["node_id"],
                "node_id": r["node_id"],
                "zone_id": r["zone_id"],
                "name": r["zone_name"],
                "zone_type": r["zone_type"],
                "aqi": int(r["aqi"]),
                "pm25": float(r["pm25"]),
                "pm10": float(r["pm10"]),
                "no2": float(r["no2"]),
                "temperature": float(r["temperature"]),
                "humidity": float(r["humidity"]),
                "aqi_band": r["aqi_band"],
                "band_color": r["band_color"],
                "last_update": r["last_update"],
                "x": cfg["x"],
                "y": cfg["y"],
                "wT": cfg["wT"],
                "wI": cfg["wI"],
            })
        return enriched
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_zones_status: {str(e)}")

@router.get("/readings/latest")
def get_latest_readings(limit: int = Query(10, ge=1, le=100)):
    """
    Returns latest telemetry rows directly from sensor_readings table.
    """
    try:
        sql = """
        SELECT
            sr.reading_id,
            DATE_FORMAT(sr.recorded_at, '%H:%M:%S') AS ts,
            sr.node_id AS node,
            sr.node_id,
            sn.zone_id,
            z.zone_name,
            sr.pm25,
            sr.pm10,
            sr.no2,
            sr.aqi
        FROM sensor_readings sr
        JOIN sensor_nodes sn ON sr.node_id = sn.node_id
        JOIN zones z ON sn.zone_id = z.zone_id
        ORDER BY sr.recorded_at DESC, sr.reading_id DESC
        LIMIT %s
        """
        rows = execute_query(sql, (limit,), audit_name="get_latest_readings")
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_latest_readings: {str(e)}")

@router.get("/trend")
def get_aqi_trend(minutes: int = Query(30, ge=5, le=1440)):
    """
    Returns chronological city average AQI and PM2.5 time series for the Recharts Trend component.
    """
    try:
        # Fetch the most recent 25 time points across the city
        sql = """
        SELECT
            DATE_FORMAT(recorded_at, '%H:%M:%S') AS t,
            ROUND(AVG(aqi)) AS aqi,
            ROUND(AVG(pm25)) AS pm25
        FROM sensor_readings
        WHERE recorded_at >= NOW() - INTERVAL %s MINUTE
        GROUP BY DATE_FORMAT(recorded_at, '%H:%M:%S'), recorded_at
        ORDER BY recorded_at DESC
        LIMIT 25
        """
        rows = execute_query(sql, (minutes,), audit_name="get_aqi_trend")
        # Reverse to chronological order (left-to-right for chart)
        rows.reverse()
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_aqi_trend: {str(e)}")

@router.get("/alerts")
def get_alerts(limit: int = Query(10, ge=1, le=50)):
    """
    Returns threshold breach records generated by the MySQL check_aqi_threshold trigger.
    """
    try:
        sql = """
        SELECT
            a.alert_id,
            a.reading_id,
            DATE_FORMAT(a.created_at, '%H:%M:%S') AS ts,
            a.node_id AS node,
            a.node_id,
            z.zone_name,
            a.aqi,
            a.severity,
            a.acknowledged
        FROM alerts a
        JOIN sensor_nodes sn ON a.node_id = sn.node_id
        JOIN zones z ON sn.zone_id = z.zone_id
        ORDER BY a.created_at DESC, a.alert_id DESC
        LIMIT %s
        """
        rows = execute_query(sql, (limit,), audit_name="get_alerts")
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_alerts: {str(e)}")
