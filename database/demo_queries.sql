-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: demo_queries.sql
-- Description: 16 Advanced DBMS Demonstration Queries with Concept Annotations
-- ============================================================================

USE aura_twin;

-- ============================================================================
-- QUERY 1: INNER JOIN WITH MULTI-TABLE PROJECTION & PREDICATE FILTERING
-- DBMS Concept: Relational Algebra - Theta Join & Selection (Sigma)
-- Description: Joins zones, sensor_nodes, and sensor_readings to retrieve
-- active sensing stations and their atmospheric parameters in commercial zones.
-- ============================================================================
SELECT
    z.zone_name,
    z.zone_type,
    sn.node_id,
    sr.recorded_at,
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
LIMIT 5;


-- ============================================================================
-- QUERY 2: LEFT OUTER JOIN FOR ORPHAN & INCIDENT GAP ANALYSIS
-- DBMS Concept: Outer Joins & NULL-value Semantics
-- Description: Detects nodes that have NEVER triggered a critical alert,
-- identifying clean zones that require no immediate emergency intervention.
-- ============================================================================
SELECT
    sn.node_id,
    z.zone_name,
    z.zone_type,
    COUNT(a.alert_id) AS total_critical_alerts,
    MAX(a.created_at) AS last_alert_timestamp
FROM sensor_nodes sn
INNER JOIN zones z ON sn.zone_id = z.zone_id
LEFT OUTER JOIN alerts a ON sn.node_id = a.node_id
GROUP BY sn.node_id, z.zone_name, z.zone_type
HAVING total_critical_alerts = 0;


-- ============================================================================
-- QUERY 3: GROUP BY WITH AGGREGATION & HAVING CLAUSE FILTERING
-- DBMS Concept: Aggregation Functions (AVG, MAX, STDDEV) & Group Filtration
-- Description: Computes zone-level pollutant statistics over the past 24 hours,
-- filtering only zones whose average AQI violates the national safety threshold (> 100).
-- ============================================================================
SELECT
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
HAVING avg_aqi > 100
ORDER BY avg_aqi DESC;


-- ============================================================================
-- QUERY 4: CORRELATED SUBQUERY IN SELECT & WHERE CLAUSES
-- DBMS Concept: Nested Subqueries & Tuple Evaluation Dependency
-- Description: Retrieves each zone alongside its historical peak AQI,
-- and flags whether the latest reading is within 10% of that historical peak.
-- ============================================================================
SELECT
    z.zone_name,
    sn.node_id,
    latest.latest_aqi,
    (
        SELECT MAX(sub_sr.aqi)
        FROM sensor_readings sub_sr
        WHERE sub_sr.node_id = sn.node_id
    ) AS historical_peak_aqi,
    CASE
        WHEN latest.latest_aqi >= 0.9 * (
            SELECT MAX(sub_sr.aqi)
            FROM sensor_readings sub_sr
            WHERE sub_sr.node_id = sn.node_id
        ) THEN 'ALERT: Near Historical Peak'
        ELSE 'Normal Range'
    END AS peak_proximity_status
FROM zones z
JOIN sensor_nodes sn ON z.zone_id = sn.zone_id
JOIN (
    SELECT node_id, aqi AS latest_aqi
    FROM v_latest_node_status
) latest ON sn.node_id = latest.node_id;


-- ============================================================================
-- QUERY 5: WINDOW FUNCTION - MOVING AVERAGE (AVG OVER PRECEDING ROWS)
-- DBMS Concept: Analytical Window Functions (Physical Framing)
-- Description: Calculates a 3-interval trailing moving average of PM2.5 and AQI
-- to remove high-frequency sensor noise and detect genuine atmospheric trends.
-- ============================================================================
SELECT
    node_id,
    recorded_at,
    pm25,
    aqi,
    ROUND(AVG(pm25) OVER (
        PARTITION BY node_id
        ORDER BY recorded_at
        ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
    ), 2) AS moving_avg_pm25,
    ROUND(AVG(aqi) OVER (
        PARTITION BY node_id
        ORDER BY recorded_at
        ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
    ), 1) AS moving_avg_aqi
FROM sensor_readings
WHERE recorded_at >= NOW() - INTERVAL 12 HOUR
ORDER BY node_id, recorded_at;


-- ============================================================================
-- QUERY 6: WINDOW FUNCTION - LAG() TO DETECT RAPID POLLUTION SURGES
-- DBMS Concept: Inter-Row Navigation via Positional Window Functions (LAG)
-- Description: Computes delta change from previous reading. A spike > 20 points
-- in a single period indicates an acute industrial discharge or traffic buildup.
-- ============================================================================
SELECT
    node_id,
    recorded_at,
    aqi,
    LAG(aqi, 1) OVER (
        PARTITION BY node_id
        ORDER BY recorded_at
    ) AS previous_aqi,
    aqi - LAG(aqi, 1) OVER (
        PARTITION BY node_id
        ORDER BY recorded_at
    ) AS aqi_surge_delta,
    CASE
        WHEN (aqi - LAG(aqi, 1) OVER (PARTITION BY node_id ORDER BY recorded_at)) > 20
        THEN 'POLLUTION SPIKE DETECTED'
        ELSE 'Steady'
    END AS surge_indicator
FROM sensor_readings
WHERE recorded_at >= NOW() - INTERVAL 8 HOUR
ORDER BY node_id, recorded_at DESC;


-- ============================================================================
-- QUERY 7: WINDOW FUNCTION - DENSE_RANK() & PERCENT_RANK()
-- DBMS Concept: Analytical Ranking Functions
-- Description: Ranks all recorded pollution episodes across Pune to identify
-- the top 5 most severe environmental incidents.
-- ============================================================================
SELECT
    sr.reading_id,
    z.zone_name,
    sr.node_id,
    sr.recorded_at,
    sr.aqi,
    sr.pm25,
    DENSE_RANK() OVER (ORDER BY sr.aqi DESC) AS severity_rank,
    ROUND(PERCENT_RANK() OVER (ORDER BY sr.aqi), 3) AS pollution_percentile
FROM sensor_readings sr
JOIN sensor_nodes sn ON sr.node_id = sn.node_id
JOIN zones z ON sn.zone_id = z.zone_id
ORDER BY severity_rank ASC
LIMIT 5;


-- ============================================================================
-- QUERY 8: COMMON TABLE EXPRESSION (CTE) - MULTI-TIER RISK EVALUATION
-- DBMS Concept: Common Table Expressions (WITH clause) & Modular Query Design
-- Description: Step 1 classifies readings into risk bands; Step 2 aggregates
-- high-risk duration per zone over the monitoring horizon.
-- ============================================================================
WITH ClassifiedReadings AS (
    SELECT
        sr.reading_id,
        sn.zone_id,
        sr.recorded_at,
        sr.aqi,
        CASE
            WHEN sr.aqi > 200 THEN 'Critical'
            WHEN sr.aqi > 100 THEN 'Moderate'
            ELSE 'Healthy'
        END AS health_risk_tier
    FROM sensor_readings sr
    JOIN sensor_nodes sn ON sr.node_id = sn.node_id
),
ZoneTierAggregates AS (
    SELECT
        z.zone_name,
        cr.health_risk_tier,
        COUNT(*) AS total_samples,
        ROUND(AVG(cr.aqi), 1) AS avg_tier_aqi
    FROM ClassifiedReadings cr
    JOIN zones z ON cr.zone_id = z.zone_id
    GROUP BY z.zone_name, cr.health_risk_tier
)
SELECT
    zone_name,
    health_risk_tier,
    total_samples,
    avg_tier_aqi
FROM ZoneTierAggregates
ORDER BY zone_name, FIELD(health_risk_tier, 'Critical', 'Moderate', 'Healthy');


-- ============================================================================
-- QUERY 9: RECURSIVE CTE - TEMPORAL TIME-BUCKET SYNCHRONIZATION
-- DBMS Concept: Hierarchical & Recursive Queries (WITH RECURSIVE)
-- Description: Generates continuous 4-hour temporal buckets to identify any
-- data dropouts or sensor offline outages in the telemetry pipeline.
-- ============================================================================
WITH RECURSIVE TimeBuckets AS (
    SELECT NOW() - INTERVAL 24 HOUR AS bucket_start
    UNION ALL
    SELECT bucket_start + INTERVAL 4 HOUR
    FROM TimeBuckets
    WHERE bucket_start < NOW() - INTERVAL 4 HOUR
)
SELECT
    tb.bucket_start,
    tb.bucket_start + INTERVAL 4 HOUR AS bucket_end,
    COUNT(sr.reading_id) AS total_readings_captured,
    COALESCE(ROUND(AVG(sr.aqi)), 0) AS bucket_avg_aqi
FROM TimeBuckets tb
LEFT JOIN sensor_readings sr
    ON sr.recorded_at >= tb.bucket_start
   AND sr.recorded_at < tb.bucket_start + INTERVAL 4 HOUR
GROUP BY tb.bucket_start
ORDER BY tb.bucket_start ASC;


-- ============================================================================
-- QUERY 10: SET OPERATIONS (UNION ALL) - UNIFIED THRESHOLD INCIDENTS AUDIT
-- DBMS Concept: Relational Set Theory (Bag Union)
-- Description: Merges live trigger-generated alerts with historical
-- threshold violations into a consolidated audit report.
-- ============================================================================
SELECT
    'LIVE_TRIGGER_ALERT' AS incident_source,
    a.alert_id AS ref_id,
    a.node_id,
    a.created_at AS incident_time,
    a.aqi,
    a.severity
FROM alerts a
WHERE a.created_at >= NOW() - INTERVAL 24 HOUR

UNION ALL

SELECT
    'RETROSPECTIVE_SCAN' AS incident_source,
    sr.reading_id AS ref_id,
    sr.node_id,
    sr.recorded_at AS incident_time,
    sr.aqi,
    IF(sr.aqi > 300, 'critical', 'high') AS severity
FROM sensor_readings sr
WHERE sr.aqi > 200
  AND sr.recorded_at < NOW() - INTERVAL 24 HOUR
ORDER BY incident_time DESC
LIMIT 10;


-- ============================================================================
-- QUERY 11: SELF JOIN - RAPID POLARITY CHANGE ANALYSIS
-- DBMS Concept: Self Joins (Binary Relation over Identical Relation)
-- Description: Compares sequential readings from the same node within an hour
-- to identify sudden air pollution inversions or sensor anomalies.
-- ============================================================================
SELECT
    r1.node_id,
    r1.recorded_at AS initial_time,
    r1.aqi AS initial_aqi,
    r2.recorded_at AS subsequent_time,
    r2.aqi AS subsequent_aqi,
    (r2.aqi - r1.aqi) AS aqi_diff
FROM sensor_readings r1
JOIN sensor_readings r2
  ON r1.node_id = r2.node_id
 AND r2.recorded_at > r1.recorded_at
 AND r2.recorded_at <= r1.recorded_at + INTERVAL 1 HOUR
WHERE ABS(r2.aqi - r1.aqi) >= 15
ORDER BY r1.recorded_at DESC
LIMIT 5;


-- ============================================================================
-- QUERY 12: PERFORMANCE COMPARISON - EXPLAIN WITH INDEX (idx_sensor_time)
-- DBMS Concept: Query Optimization, Index B-Tree Lookup & Range Scans
-- Description: Demonstrates how the composite index (node_id, recorded_at DESC)
-- allows MySQL to perform an efficient 'range' scan instead of a full table scan.
-- ============================================================================
EXPLAIN
SELECT
    node_id,
    recorded_at,
    pm25,
    aqi
FROM sensor_readings
WHERE node_id = 'NODE-IND-01'
  AND recorded_at >= NOW() - INTERVAL 6 HOUR;


-- ============================================================================
-- QUERY 13: PERFORMANCE COMPARISON - EXPLAIN WITHOUT INDEX (IGNORE INDEX)
-- DBMS Concept: Cost-Based Optimizer Behavior & Full Table Scan Penalties
-- Description: Forces the query engine to ignore idx_sensor_time. Notice type='ALL',
-- rows evaluated increases, demonstrating the vital necessity of the index.
-- ============================================================================
EXPLAIN
SELECT
    node_id,
    recorded_at,
    pm25,
    aqi
FROM sensor_readings IGNORE INDEX (idx_sensor_time, idx_recorded_at)
WHERE node_id = 'NODE-IND-01'
  AND recorded_at >= NOW() - INTERVAL 6 HOUR;


-- ============================================================================
-- QUERY 14: ACID TRANSACTION INTEGRITY - COMMIT VS ROLLBACK DEMO
-- DBMS Concept: Transaction Processing (Atomicity, Consistency, Isolation, Durability)
-- Description: Demonstrates execution of sp_demo_acid_transaction showing that
-- constraint failure cleanly rolls back partial modifications.
-- ============================================================================
-- Step A: Execute with failure simulation (ROLLBACK occurs)
CALL sp_demo_acid_transaction(TRUE, @status_msg);
SELECT @status_msg AS acid_rollback_result;

-- Step B: Execute successful transaction (COMMIT occurs)
CALL sp_demo_acid_transaction(FALSE, @status_msg);
SELECT @status_msg AS acid_commit_result;


-- ============================================================================
-- QUERY 15: INFORMATION_SCHEMA METADATA AUDIT
-- DBMS Concept: Data Dictionary Inspection & Storage Engine Internals
-- Description: Inspects table cardinality, index sizes, and engine stats for aura_twin.
-- ============================================================================
SELECT
    table_name,
    engine,
    table_rows,
    ROUND((data_length + index_length) / 1024, 2) AS total_size_kb,
    ROUND(index_length / 1024, 2) AS index_size_kb
FROM information_schema.tables
WHERE table_schema = 'aura_twin'
ORDER BY total_size_kb DESC;


-- ============================================================================
-- QUERY 16: STORED PROCEDURE EXECUTION & OUT PARAMETER RETRIEVAL
-- DBMS Concept: Encapsulated Procedural Logic & Server-Side Output Binding
-- Description: Invokes sp_get_city_summary to fetch atomic city-wide KPI metrics.
-- ============================================================================
CALL sp_get_city_summary(@active_nodes, @avg_aqi, @high_alert_zones, @aqi_category);
SELECT
    @active_nodes AS active_virtual_nodes,
    @avg_aqi AS city_average_aqi,
    @high_alert_zones AS zones_in_critical_state,
    @aqi_category AS aggregate_health_category;
