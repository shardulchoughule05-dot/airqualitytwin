-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: views.sql
-- ============================================================================

USE aura_twin;

-- ----------------------------------------------------------------------------
-- 1. View: v_latest_node_status
-- DBMS Concept: Window Functions in Views (ROW_NUMBER) & Relational Projection
-- Provides real-time snapshot of the most recent telemetry sample for each node.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_latest_node_status AS
WITH RankedReadings AS (
    SELECT
        sr.reading_id,
        sr.node_id,
        sr.recorded_at,
        sr.pm25,
        sr.pm10,
        sr.no2,
        sr.temperature,
        sr.humidity,
        sr.aqi,
        ROW_NUMBER() OVER (
            PARTITION BY sr.node_id
            ORDER BY sr.recorded_at DESC, sr.reading_id DESC
        ) AS rn
    FROM sensor_readings sr
)
SELECT
    n.node_id,
    z.zone_id,
    z.zone_name,
    z.zone_type,
    z.latitude,
    z.longitude,
    n.status AS node_status,
    rr.reading_id,
    rr.recorded_at,
    rr.pm25,
    rr.pm10,
    rr.no2,
    rr.temperature,
    rr.humidity,
    rr.aqi,
    CASE
        WHEN rr.aqi > 300 THEN 'Hazardous'
        WHEN rr.aqi > 200 THEN 'Critical'
        WHEN rr.aqi > 100 THEN 'Moderate'
        WHEN rr.aqi > 50  THEN 'Satisfactory'
        ELSE 'Good'
    END AS aqi_band,
    CASE
        WHEN rr.aqi > 200 THEN '#f43f5e'  -- rose-500
        WHEN rr.aqi > 100 THEN '#facc15'  -- yellow-400
        ELSE '#34d399'                    -- emerald-400
    END AS band_color
FROM sensor_nodes n
JOIN zones z ON n.zone_id = z.zone_id
LEFT JOIN RankedReadings rr ON n.node_id = rr.node_id AND rr.rn = 1;

-- ----------------------------------------------------------------------------
-- 2. View: v_hourly_zone_avg
-- DBMS Concept: Multi-table Aggregation, Temporal Bucketing (DATE_FORMAT)
-- Aggregates hourly pollutant levels per geographical zone for trend reporting.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_hourly_zone_avg AS
SELECT
    z.zone_id,
    z.zone_name,
    z.zone_type,
    DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:00:00') AS hour_bucket,
    ROUND(AVG(sr.pm25), 1) AS avg_pm25,
    ROUND(AVG(sr.pm10), 1) AS avg_pm10,
    ROUND(AVG(sr.no2), 1) AS avg_no2,
    ROUND(AVG(sr.aqi)) AS avg_aqi,
    COUNT(sr.reading_id) AS sample_count
FROM zones z
JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
JOIN sensor_readings sr ON sn.node_id = sr.node_id
GROUP BY
    z.zone_id,
    z.zone_name,
    z.zone_type,
    DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:00:00');

-- ----------------------------------------------------------------------------
-- 3. View: v_active_alerts
-- DBMS Concept: Relational Filtering & Incident Monitoring View
-- Lists all unacknowledged threshold breach incidents ordered by recency.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_active_alerts AS
SELECT
    a.alert_id,
    a.reading_id,
    a.node_id,
    z.zone_name,
    z.zone_type,
    a.aqi,
    a.severity,
    a.created_at,
    a.acknowledged
FROM alerts a
JOIN sensor_nodes sn ON a.node_id = sn.node_id
JOIN zones z ON sn.zone_id = z.zone_id
WHERE a.acknowledged = FALSE
ORDER BY a.created_at DESC;
