"""
AURA-Twin: Telemetry & Air Quality Routes
Serves live atmospheric metrics, time series trends, zone cards, and alert incidents from MySQL.
"""

from datetime import datetime
from typing import Any, List, Optional
from fastapi import APIRouter, Query, HTTPException, Depends
from app.db import execute_query, execute_procedure, execute_non_query
from app.auth import require_role

router = APIRouter(prefix="/api", tags=["Telemetry"])

@router.get("/summary")
def get_city_summary(current_user: dict = Depends(require_role("viewer", "analyst", "admin"))):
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
                "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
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
                "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_city_summary: {str(e)}")

@router.get("/zones")
def get_zones_status(current_user: dict = Depends(require_role("viewer", "analyst", "admin"))):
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
def get_latest_readings(
    limit: int = Query(10, ge=1, le=100),
    current_user: dict = Depends(require_role("viewer", "analyst", "admin"))
):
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
def get_aqi_trend(
    minutes: int = Query(30, ge=5, le=1440),
    current_user: dict = Depends(require_role("viewer", "analyst", "admin"))
):
    """
    Returns chronological city average AQI and PM2.5 time series for the Recharts Trend component.
    """
    try:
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
        rows.reverse()
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_aqi_trend: {str(e)}")

@router.get("/alerts")
def get_alerts(
    limit: int = Query(10, ge=1, le=200),
    severity: Optional[str] = Query(None, description="Filter by severity: high or critical"),
    zone_id: Optional[str] = Query(None, description="Filter by zone_id"),
    date_from: Optional[str] = Query(None, description="Filter created_at >= YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="Filter created_at <= YYYY-MM-DD"),
    acknowledged: Optional[bool] = Query(None, description="Filter by acknowledged status"),
    current_user: dict = Depends(require_role("viewer", "analyst", "admin"))
):
    """
    Returns threshold breach records generated by the MySQL check_aqi_threshold trigger,
    with optional severity, zone, date, and acknowledgement filters.
    """
    try:
        conditions = ["1=1"]
        params: List[Any] = []

        if severity and severity.lower() in ("high", "critical"):
            conditions.append("a.severity = %s")
            params.append(severity.lower())

        if zone_id and zone_id != "ALL":
            conditions.append("sn.zone_id = %s")
            params.append(zone_id)

        if date_from:
            conditions.append("DATE(a.created_at) >= %s")
            params.append(date_from)

        if date_to:
            conditions.append("DATE(a.created_at) <= %s")
            params.append(date_to)

        if acknowledged is not None:
            conditions.append("a.acknowledged = %s")
            params.append(acknowledged)

        params.append(limit)
        sql = f"""
        SELECT
            a.alert_id,
            a.reading_id,
            DATE_FORMAT(a.created_at, '%H:%i:%S') AS ts,
            DATE_FORMAT(a.created_at, '%Y-%m-%d %H:%i:%S') AS created_at,
            a.node_id AS node,
            a.node_id,
            sn.zone_id,
            z.zone_name,
            a.aqi,
            a.severity,
            a.acknowledged
        FROM alerts a
        JOIN sensor_nodes sn ON a.node_id = sn.node_id
        JOIN zones z ON sn.zone_id = z.zone_id
        WHERE {" AND ".join(conditions)}
        ORDER BY a.created_at DESC, a.alert_id DESC
        LIMIT %s
        """
        rows = execute_query(sql, tuple(params), audit_name="get_alerts")
        return rows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error in get_alerts: {str(e)}")


@router.get("/aqi-guide")
def get_aqi_guide(current_user: dict = Depends(require_role("viewer", "analyst", "admin"))):
    """
    Viewer-level & above: Returns CPCB AQI bands, plain-language guidance,
    health advice per sensitive group, and active alert threshold.
    """
    threshold = 200
    try:
        row = execute_query(
            "SELECT setting_value FROM settings WHERE setting_key = %s",
            ("alert_threshold",),
            fetchone=True,
        )
        if row and str(row["setting_value"]).isdigit():
            threshold = int(row["setting_value"])
    except Exception:
        threshold = 200

    bands = [
        {
            "band": "Good",
            "range": "0 - 50",
            "min": 0,
            "max": 50,
            "color": "#34d399",
            "plain_message": "Air is clean and fresh.",
            "meaning": "Minimal health impact. Ideal conditions for outdoor activity across Pune.",
            "advice": {
                "general": "Enjoy normal outdoor activities and open windows for ventilation.",
                "children": "Safe for outdoor play, school sports, and playground activities.",
                "elderly": "Normal outdoor walks and exercise are completely safe.",
                "asthma": "Low trigger risk; keep standard routine medication as usual.",
            },
        },
        {
            "band": "Satisfactory",
            "range": "51 - 100",
            "min": 51,
            "max": 100,
            "color": "#a3e635",
            "plain_message": "Air quality is acceptable.",
            "meaning": "Minor breathing discomfort only for unusually sensitive individuals.",
            "advice": {
                "general": "Outdoor activities are fine for most people.",
                "children": "Safe for outdoor play; take breaks during intense running.",
                "elderly": "Moderate outdoor walks are fine; avoid busy traffic intersections.",
                "asthma": "Carry your rescue inhaler during extended outdoor exercise.",
            },
        },
        {
            "band": "Moderate",
            "range": "101 - 200",
            "min": 101,
            "max": 200,
            "color": "#facc15",
            "plain_message": "Sensitive groups should take it easy outdoors.",
            "meaning": "Breathing discomfort for people with asthma, lung/heart disease, children, and older adults.",
            "advice": {
                "general": "Reduce prolonged or heavy exertion near high-traffic roads.",
                "children": "Limit vigorous outdoor sports during peak traffic hours.",
                "elderly": "Prefer indoor light activity if you feel chest tightness or cough.",
                "asthma": "Avoid roadside exercise; keep windows closed during rush hour.",
            },
        },
        {
            "band": "Poor",
            "range": "201 - 300",
            "min": 201,
            "max": 300,
            "color": "#fb923c",
            "plain_message": "Avoid heavy exercise outdoors.",
            "meaning": "Breathing discomfort to most people on prolonged exposure.",
            "advice": {
                "general": "Move intense workouts indoors and consider wearing an N95 mask outside.",
                "children": "Avoid outdoor athletics; keep play indoors.",
                "elderly": "Stay indoors as much as possible and monitor breathing comfort.",
                "asthma": "Stay indoors with air filtration; follow your asthma action plan.",
            },
        },
        {
            "band": "Very Poor",
            "range": "301 - 400",
            "min": 301,
            "max": 400,
            "color": "#f43f5e",
            "plain_message": "Unhealthy air — stay indoors.",
            "meaning": "Respiratory illness on prolonged exposure; pronounced effect on heart and lung conditions.",
            "advice": {
                "general": "Avoid all outdoor physical exertion; wear an N95/FFP2 mask if stepping out.",
                "children": "Keep children indoors with windows sealed.",
                "elderly": "Strictly avoid outdoor exposure; use indoor air purifiers if available.",
                "asthma": "High flare-up risk; remain indoors and contact a doctor if symptoms worsen.",
            },
        },
        {
            "band": "Severe",
            "range": "401 - 500",
            "min": 401,
            "max": 500,
            "color": "#be123c",
            "plain_message": "Emergency air quality — avoid going outside.",
            "meaning": "Affects healthy people and seriously impacts those with existing respiratory or cardiac conditions.",
            "advice": {
                "general": "Remain indoors, keep doors and windows sealed, and avoid all outdoor travel.",
                "children": "Zero outdoor exposure; schools should suspend outdoor activities.",
                "elderly": "Stay in filtered indoor rooms and seek medical care for any shortness of breath.",
                "asthma": "Severe risk; remain indoors and keep emergency medication immediately accessible.",
            },
        },
    ]

    return {
        "standard": "Indian CPCB National Air Quality Index",
        "alert_threshold": threshold,
        "bands": bands,
    }

@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: int,
    current_user: dict = Depends(require_role("analyst", "admin"))
):
    """
    Acknowledges an alert incident. Permitted for analysts and admins.
    """
    try:
        execute_non_query(
            "UPDATE alerts SET acknowledged = TRUE WHERE alert_id = %s",
            (alert_id,),
            audit_name="acknowledge_alert"
        )
        return {"status": "success", "message": f"Alert {alert_id} acknowledged by {current_user['username']}."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error acknowledging alert: {str(e)}")

