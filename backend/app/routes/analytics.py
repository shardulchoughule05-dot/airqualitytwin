"""
AURA-Twin: Analyst Workspace, Analytics, Saved SQL/Index Labs, and CSV Export Routes
All endpoints enforce analyst or admin role checks and use parameterized/saved queries only.
"""

import csv
import io
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.auth import require_role
from app.db import execute_procedure, execute_query, get_connection, log_query_latency

router = APIRouter(prefix="/api", tags=["Analytics & Labs"])

# -----------------------------------------------------------------------------
# Server-Side Allow-Listed Read-Only Queries for SQL Query Lab
# Never accepts client-supplied SQL.
# -----------------------------------------------------------------------------
SAVED_LAB_QUERIES: Dict[str, Dict[str, str]] = {
    "theta_join_commercial": {
        "title": "Multi-Table Join (Commercial Zones)",
        "dbms_concept": "Relational Algebra: Inner Join & Selection",
        "description": "Joins zones, sensor_nodes, and sensor_readings for active commercial stations.",
        "sql": """SELECT
    z.zone_name,
    z.zone_type,
    sn.node_id,
    DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:%i:%S') AS recorded_at,
    sr.pm25,
    sr.pm10,
    sr.no2,
    sr.aqi
FROM zones z
INNER JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
INNER JOIN sensor_readings sr ON sn.node_id = sr.node_id
WHERE z.zone_type = 'commercial'
  AND sn.status = 'active'
ORDER BY sr.recorded_at DESC
LIMIT 12""",
    },
    "left_join_clean_nodes": {
        "title": "Outer Join Incident Gap Analysis",
        "dbms_concept": "LEFT OUTER JOIN & NULL Semantics",
        "description": "Compares alert frequency across all sensing nodes including zero-alert nodes.",
        "sql": """SELECT
    sn.node_id,
    z.zone_name,
    z.zone_type,
    COUNT(a.alert_id) AS total_alerts,
    DATE_FORMAT(MAX(a.created_at), '%Y-%m-%d %H:%i:%S') AS last_alert_timestamp
FROM sensor_nodes sn
INNER JOIN zones z ON sn.zone_id = z.zone_id
LEFT OUTER JOIN alerts a ON sn.node_id = a.node_id
GROUP BY sn.node_id, z.zone_name, z.zone_type
ORDER BY total_alerts DESC""",
    },
    "zone_agg_having": {
        "title": "Zone 24h Aggregation & Volatility",
        "dbms_concept": "GROUP BY, AVG, MAX, STDDEV & HAVING",
        "description": "Computes 24-hour pollutant statistics and AQI volatility per zone.",
        "sql": """SELECT
    z.zone_name,
    z.zone_type,
    COUNT(sr.reading_id) AS total_readings,
    ROUND(AVG(sr.pm25), 2) AS avg_pm25,
    ROUND(AVG(sr.pm10), 2) AS avg_pm10,
    ROUND(AVG(sr.aqi), 1) AS avg_aqi,
    MAX(sr.aqi) AS peak_aqi,
    ROUND(STDDEV(sr.aqi), 2) AS aqi_volatility
FROM zones z
JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
JOIN sensor_readings sr ON sn.node_id = sr.node_id
WHERE sr.recorded_at >= NOW() - INTERVAL 24 HOUR
GROUP BY z.zone_id, z.zone_name, z.zone_type
HAVING avg_aqi >= 0
ORDER BY avg_aqi DESC""",
    },
    "window_moving_avg": {
        "title": "Rolling 4-Sample Moving Average",
        "dbms_concept": "Window Function: AVG() OVER (ROWS BETWEEN 3 PRECEDING AND CURRENT ROW)",
        "description": "Smooths high-frequency telemetry spikes per node using window frames.",
        "sql": """SELECT
    sr.node_id,
    DATE_FORMAT(sr.recorded_at, '%H:%i:%s') AS ts,
    sr.aqi,
    ROUND(AVG(sr.aqi) OVER (
        PARTITION BY sr.node_id
        ORDER BY sr.recorded_at DESC, sr.reading_id DESC
        ROWS BETWEEN CURRENT ROW AND 3 FOLLOWING
    ), 1) AS rolling_avg_aqi
FROM sensor_readings sr
ORDER BY sr.recorded_at DESC, sr.reading_id DESC
LIMIT 18""",
    },
    "window_lag_spike": {
        "title": "Sudden AQI Spike Detection",
        "dbms_concept": "Window Function: LAG() Delta Analysis",
        "description": "Compares each reading against the previous sample on the same node.",
        "sql": """WITH Lagged AS (
    SELECT
        sr.node_id,
        DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:%i:%S') AS recorded_at,
        sr.aqi,
        LAG(sr.aqi) OVER (PARTITION BY sr.node_id ORDER BY sr.recorded_at, sr.reading_id) AS prev_aqi
    FROM sensor_readings sr
)
SELECT
    node_id,
    recorded_at,
    prev_aqi,
    aqi AS current_aqi,
    (aqi - prev_aqi) AS delta_aqi
FROM Lagged
WHERE prev_aqi IS NOT NULL
ORDER BY ABS(aqi - prev_aqi) DESC
LIMIT 15""",
    },
    "window_zone_rank": {
        "title": "Zone Pollution Dense Ranking",
        "dbms_concept": "Window Function: DENSE_RANK() OVER",
        "description": "Ranks Pune air-shed zones from highest to lowest average AQI.",
        "sql": """SELECT
    DENSE_RANK() OVER (ORDER BY AVG(sr.aqi) DESC) AS pollution_rank,
    z.zone_id,
    z.zone_name,
    z.zone_type,
    ROUND(AVG(sr.aqi), 1) AS avg_aqi,
    MAX(sr.aqi) AS peak_aqi,
    COUNT(sr.reading_id) AS samples
FROM zones z
JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
JOIN sensor_readings sr ON sn.node_id = sr.node_id
GROUP BY z.zone_id, z.zone_name, z.zone_type
ORDER BY pollution_rank ASC""",
    },
}


def _parse_dt_param(value: Optional[str], default_dt: datetime, end_of_day: bool = False) -> str:
    if not value:
        return default_dt.strftime("%Y-%m-%d %H:%M:%S")
    cleaned = value.strip().replace("T", " ")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(cleaned, fmt)
            if fmt == "%Y-%m-%d" and end_of_day:
                dt = dt.replace(hour=23, minute=59, second=59)
            return dt.strftime("%Y-%m-%d %H:%M:%S")
        except ValueError:
            continue
    raise HTTPException(status_code=400, detail=f"Invalid datetime format '{value}'. Use YYYY-MM-DD or ISO-8601.")


# -----------------------------------------------------------------------------
# 1. Analyst Workspace Overview (Trends, Rolling Average, Zone Comparison, KPIs)
# -----------------------------------------------------------------------------
@router.get("/analytics/workspace")
def get_analyst_workspace(
    hours: int = Query(24, ge=1, le=168),
    zone_id: Optional[str] = Query(None),
    current_user: dict = Depends(require_role("analyst", "admin")),
):
    """Analyst & Admin: Returns workspace KPIs, trend with rolling average, and zone comparison."""
    try:
        where_zone = ""
        params_trend: List[Any] = [hours]
        if zone_id and zone_id != "ALL":
            where_zone = " AND z.zone_id = %s "
            params_trend.append(zone_id)

        trend_sql = f"""
        WITH Bucketed AS (
            SELECT
                DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:%i') AS bucket,
                MIN(sr.recorded_at) AS sort_ts,
                ROUND(AVG(sr.aqi), 1) AS aqi,
                ROUND(AVG(sr.pm25), 1) AS pm25,
                ROUND(AVG(sr.pm10), 1) AS pm10
            FROM sensor_readings sr
            JOIN sensor_nodes sn ON sr.node_id = sn.node_id
            JOIN zones z ON sn.zone_id = z.zone_id
            WHERE sr.recorded_at >= NOW() - INTERVAL %s HOUR
            {where_zone}
            GROUP BY DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:%i')
            ORDER BY sort_ts DESC
            LIMIT 45
        )
        SELECT
            DATE_FORMAT(sort_ts, '%H:%i') AS t,
            bucket,
            aqi,
            pm25,
            pm10,
            ROUND(AVG(aqi) OVER (
                ORDER BY sort_ts ASC
                ROWS BETWEEN 3 PRECEDING AND CURRENT ROW
            ), 1) AS rolling_avg_aqi
        FROM Bucketed
        ORDER BY sort_ts ASC
        """
        trend = execute_query(trend_sql, tuple(params_trend), audit_name="analyst_workspace_trend")

        comparison_sql = """
        SELECT
            z.zone_id,
            z.zone_name,
            z.zone_type,
            COUNT(sr.reading_id) AS readings_count,
            ROUND(AVG(sr.aqi), 1) AS avg_aqi,
            MIN(sr.aqi) AS min_aqi,
            MAX(sr.aqi) AS max_aqi,
            ROUND(AVG(sr.pm25), 1) AS avg_pm25,
            ROUND(AVG(sr.pm10), 1) AS avg_pm10,
            ROUND(AVG(sr.no2), 1) AS avg_no2
        FROM zones z
        JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
        LEFT JOIN sensor_readings sr
            ON sn.node_id = sr.node_id
            AND sr.recorded_at >= NOW() - INTERVAL %s HOUR
        GROUP BY z.zone_id, z.zone_name, z.zone_type
        ORDER BY avg_aqi DESC
        """
        zone_comparison = execute_query(comparison_sql, (hours,), audit_name="analyst_zone_comparison")

        kpi_sql = """
        SELECT
            COUNT(sr.reading_id) AS total_readings,
            COALESCE(ROUND(AVG(sr.aqi), 1), 0) AS avg_aqi,
            COALESCE(MAX(sr.aqi), 0) AS peak_aqi,
            COALESCE(ROUND(AVG(sr.pm25), 1), 0) AS avg_pm25,
            (SELECT COUNT(*) FROM alerts WHERE created_at >= NOW() - INTERVAL %s HOUR) AS alerts_in_window
        FROM sensor_readings sr
        WHERE sr.recorded_at >= NOW() - INTERVAL %s HOUR
        """
        kpis = execute_query(kpi_sql, (hours, hours), fetchone=True, audit_name="analyst_workspace_kpis") or {}
        worst_zone = zone_comparison[0]["zone_name"] if zone_comparison else "N/A"
        kpis["worst_zone"] = worst_zone

        return {
            "hours": hours,
            "kpis": kpis,
            "trend": trend,
            "zone_comparison": zone_comparison,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load analyst workspace: {str(e)}")


# -----------------------------------------------------------------------------
# 2. Analytics Page (Hourly Heatmap, Worst Hour per Zone, Window-Function Ranking)
# -----------------------------------------------------------------------------
@router.get("/analytics/zones")
def get_zone_analytics(
    current_user: dict = Depends(require_role("analyst", "admin")),
):
    """Analyst & Admin: Hourly heatmap (v_hourly_zone_avg), worst hour per zone, and zone ranking."""
    try:
        heatmap_sql = """
        SELECT
            zone_id,
            zone_name,
            zone_type,
            hour_bucket,
            DATE_FORMAT(hour_bucket, '%m-%d %H:00') AS hour_label,
            avg_pm25,
            avg_pm10,
            avg_no2,
            avg_aqi,
            sample_count
        FROM v_hourly_zone_avg
        ORDER BY hour_bucket ASC, zone_id ASC
        """
        hourly_heatmap = execute_query(heatmap_sql, audit_name="analytics_hourly_heatmap")

        worst_hour_sql = """
        WITH RankedHours AS (
            SELECT
                zone_id,
                zone_name,
                zone_type,
                hour_bucket,
                DATE_FORMAT(hour_bucket, '%Y-%m-%d %H:00') AS hour_label,
                avg_aqi,
                avg_pm25,
                sample_count,
                ROW_NUMBER() OVER (
                    PARTITION BY zone_id
                    ORDER BY avg_aqi DESC, sample_count DESC, hour_bucket DESC
                ) AS rn
            FROM v_hourly_zone_avg
        )
        SELECT
            zone_id,
            zone_name,
            zone_type,
            hour_label AS worst_hour,
            avg_aqi AS worst_avg_aqi,
            avg_pm25 AS worst_avg_pm25,
            sample_count
        FROM RankedHours
        WHERE rn = 1
        ORDER BY worst_avg_aqi DESC
        """
        worst_hours = execute_query(worst_hour_sql, audit_name="analytics_worst_hours")

        ranking_sql = """
        SELECT
            DENSE_RANK() OVER (ORDER BY AVG(sr.aqi) DESC) AS zone_rank,
            z.zone_id,
            z.zone_name,
            z.zone_type,
            ROUND(AVG(sr.aqi), 1) AS avg_aqi,
            MAX(sr.aqi) AS peak_aqi,
            MIN(sr.aqi) AS min_aqi,
            ROUND(STDDEV(sr.aqi), 2) AS aqi_stddev,
            ROUND(AVG(sr.pm25), 1) AS avg_pm25,
            COUNT(sr.reading_id) AS total_samples
        FROM zones z
        JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
        JOIN sensor_readings sr ON sn.node_id = sr.node_id
        GROUP BY z.zone_id, z.zone_name, z.zone_type
        ORDER BY zone_rank ASC
        """
        zone_ranking = execute_query(ranking_sql, audit_name="analytics_zone_ranking")

        return {
            "hourly_heatmap": hourly_heatmap,
            "worst_hours": worst_hours,
            "zone_ranking": zone_ranking,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load zone analytics: {str(e)}")


# -----------------------------------------------------------------------------
# 3. Saved Read-Only SQL Query Lab & Index Comparison Lab
# -----------------------------------------------------------------------------
@router.get("/labs/queries")
def list_saved_queries(current_user: dict = Depends(require_role("analyst", "admin"))):
    """Analyst & Admin: Lists allow-listed saved read-only SQL queries."""
    return [
        {
            "key": key,
            "title": q["title"],
            "dbms_concept": q["dbms_concept"],
            "description": q["description"],
            "sql": q["sql"],
        }
        for key, q in SAVED_LAB_QUERIES.items()
    ]


@router.post("/labs/queries/{query_key}/run")
def run_saved_query(
    query_key: str,
    current_user: dict = Depends(require_role("analyst", "admin")),
):
    """Analyst & Admin: Executes a server-side saved read-only query (never client SQL)."""
    spec = SAVED_LAB_QUERIES.get(query_key)
    if not spec:
        raise HTTPException(status_code=404, detail=f"Saved query '{query_key}' not found.")

    start = time.perf_counter()
    try:
        rows = execute_query(spec["sql"], audit_name=f"lab_query_{query_key}")
        elapsed_ms = round((time.perf_counter() - start) * 1000.0, 2)
        columns = list(rows[0].keys()) if rows else []
        return {
            "key": query_key,
            "title": spec["title"],
            "dbms_concept": spec["dbms_concept"],
            "sql": spec["sql"],
            "columns": columns,
            "rows": rows,
            "row_count": len(rows),
            "exec_time_ms": elapsed_ms,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Saved query execution failed: {str(e)}")


@router.get("/labs/index-compare")
def compare_index_performance(current_user: dict = Depends(require_role("analyst", "admin"))):
    """
    Analyst & Admin: Compares EXPLAIN plan and measured latency with idx_sensor_time
    versus IGNORE INDEX (idx_sensor_time).
    """
    conn = get_connection()
    try:
        cursor = conn.cursor(dictionary=True)

        with_sql = (
            "SELECT reading_id, recorded_at, aqi FROM sensor_readings "
            "WHERE node_id = 'NODE-IND-01' AND recorded_at >= NOW() - INTERVAL 24 HOUR "
            "ORDER BY recorded_at DESC LIMIT 20"
        )
        without_sql = (
            "SELECT reading_id, recorded_at, aqi FROM sensor_readings IGNORE INDEX (idx_sensor_time) "
            "WHERE node_id = 'NODE-IND-01' AND recorded_at >= NOW() - INTERVAL 24 HOUR "
            "ORDER BY recorded_at DESC LIMIT 20"
        )

        cursor.execute(f"EXPLAIN {with_sql}")
        explain_with = cursor.fetchall()

        t1 = time.perf_counter()
        cursor.execute(with_sql)
        rows_with = cursor.fetchall()
        with_ms = round((time.perf_counter() - t1) * 1000.0, 3)

        cursor.execute(f"EXPLAIN {without_sql}")
        explain_without = cursor.fetchall()

        t2 = time.perf_counter()
        cursor.execute(without_sql)
        rows_without = cursor.fetchall()
        without_ms = round((time.perf_counter() - t2) * 1000.0, 3)

        cursor.close()
        log_query_latency("lab_index_compare", with_ms + without_ms)

        return {
            "with_index": {
                "label": "Using Composite Index (idx_sensor_time)",
                "sql": with_sql,
                "exec_time_ms": with_ms,
                "rows_returned": len(rows_with),
                "explain": explain_with,
            },
            "without_index": {
                "label": "Full Table Scan (IGNORE INDEX idx_sensor_time)",
                "sql": without_sql,
                "exec_time_ms": without_ms,
                "rows_returned": len(rows_without),
                "explain": explain_without,
            },
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Index comparison failed: {str(e)}")
    finally:
        conn.close()


# -----------------------------------------------------------------------------
# 4. Data Export (Stored Procedure sp_export_readings -> CSV & Preview)
# -----------------------------------------------------------------------------
@router.get("/export/preview")
def preview_export_readings(
    zone_id: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: dict = Depends(require_role("analyst", "admin")),
):
    """Analyst & Admin: Previews filtered readings via stored procedure sp_export_readings."""
    now_dt = datetime.now()
    v_from = _parse_dt_param(from_date, now_dt - timedelta(days=7), end_of_day=False)
    v_to = _parse_dt_param(to_date, now_dt, end_of_day=True)
    zone_param = zone_id.strip() if zone_id else "ALL"

    try:
        _, rows = execute_procedure("sp_export_readings", [zone_param, v_from, v_to])
        return {
            "zone_id": zone_param,
            "from": v_from,
            "to": v_to,
            "total_rows": len(rows),
            "preview": rows[:25],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to preview export data: {str(e)}")


@router.get("/export/readings.csv")
def export_readings_csv(
    zone_id: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    current_user: dict = Depends(require_role("analyst", "admin")),
):
    """
    Analyst & Admin: Calls stored procedure sp_export_readings(zone_id, from, to)
    and returns a downloadable CSV file.
    """
    now_dt = datetime.now()
    v_from = _parse_dt_param(from_date, now_dt - timedelta(days=7), end_of_day=False)
    v_to = _parse_dt_param(to_date, now_dt, end_of_day=True)
    zone_param = zone_id.strip() if zone_id else "ALL"

    try:
        _, rows = execute_procedure("sp_export_readings", [zone_param, v_from, v_to])
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to export readings: {str(e)}")

    output = io.StringIO()
    fieldnames = [
        "reading_id",
        "recorded_at",
        "zone_id",
        "zone_name",
        "zone_type",
        "node_id",
        "pm25",
        "pm10",
        "no2",
        "temperature",
        "humidity",
        "aqi",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    for r in rows:
        writer.writerow({k: r.get(k, "") for k in fieldnames})

    output.seek(0)
    filename = f"aura_twin_readings_{zone_param.lower()}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
