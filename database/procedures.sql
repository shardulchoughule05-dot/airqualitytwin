-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: procedures.sql
-- ============================================================================

USE aura_twin;

DROP PROCEDURE IF EXISTS sp_get_city_summary;
DROP PROCEDURE IF EXISTS sp_zone_trend;
DROP PROCEDURE IF EXISTS sp_run_what_if_log;
DROP PROCEDURE IF EXISTS sp_demo_acid_transaction;

DELIMITER $$

-- ----------------------------------------------------------------------------
-- 1. Procedure: sp_get_city_summary
-- DBMS Concept: Encapsulated Aggregation & Business Intelligence
-- Computes real-time KPI metrics across all deployed IoT monitoring stations.
-- ----------------------------------------------------------------------------
CREATE PROCEDURE sp_get_city_summary(
    OUT p_active_nodes INT,
    OUT p_avg_aqi INT,
    OUT p_high_alert_zones INT,
    OUT p_aqi_category VARCHAR(20)
)
BEGIN
    -- Active virtual sensing nodes
    SELECT COUNT(*) INTO p_active_nodes
    FROM sensor_nodes
    WHERE status = 'active';

    -- Average city-wide AQI based on latest node readings
    SELECT COALESCE(ROUND(AVG(aqi)), 0) INTO p_avg_aqi
    FROM v_latest_node_status
    WHERE node_status = 'active';

    -- Count of zones currently in Critical state (AQI > 200)
    SELECT COUNT(DISTINCT zone_id) INTO p_high_alert_zones
    FROM v_latest_node_status
    WHERE aqi > 200 AND node_status = 'active';

    -- AQI Category classification
    IF p_avg_aqi > 300 THEN
        SET p_aqi_category = 'Hazardous';
    ELSEIF p_avg_aqi > 200 THEN
        SET p_aqi_category = 'Critical';
    ELSEIF p_avg_aqi > 100 THEN
        SET p_aqi_category = 'Moderate';
    ELSEIF p_avg_aqi > 50 THEN
        SET p_aqi_category = 'Satisfactory';
    ELSE
        SET p_aqi_category = 'Good';
    END IF;

    -- Return result set for direct consumption
    SELECT
        p_active_nodes AS active_nodes,
        p_avg_aqi AS avg_city_aqi,
        p_high_alert_zones AS high_alert_zones,
        p_aqi_category AS aqi_category;
END$$

-- ----------------------------------------------------------------------------
-- 2. Procedure: sp_zone_trend
-- DBMS Concept: Parameterized Window Functions & Moving Averages
-- Retrieves chronological pollutant time series with moving average smoothing.
-- ----------------------------------------------------------------------------
CREATE PROCEDURE sp_zone_trend(
    IN p_zone_id VARCHAR(32),
    IN p_hours INT
)
BEGIN
    DECLARE v_hours INT DEFAULT 24;
    IF p_hours IS NOT NULL AND p_hours > 0 THEN
        SET v_hours = p_hours;
    END IF;

    SELECT
        sr.reading_id,
        sr.node_id,
        z.zone_id,
        z.zone_name,
        sr.recorded_at,
        sr.pm25,
        sr.pm10,
        sr.no2,
        sr.temperature,
        sr.humidity,
        sr.aqi,
        ROUND(AVG(sr.aqi) OVER (
            PARTITION BY sr.node_id
            ORDER BY sr.recorded_at
            ROWS BETWEEN 3 PRECEDING AND CURRENT ROW
        ), 1) AS moving_avg_aqi
    FROM sensor_readings sr
    JOIN sensor_nodes sn ON sr.node_id = sn.node_id
    JOIN zones z ON sn.zone_id = z.zone_id
    WHERE (p_zone_id IS NULL OR z.zone_id = p_zone_id)
      AND sr.recorded_at >= NOW() - INTERVAL v_hours HOUR
    ORDER BY sr.recorded_at ASC;
END$$

-- ----------------------------------------------------------------------------
-- 3. Procedure: sp_run_what_if_log
-- DBMS Concept: ACID Transaction Management (Atomicity, Isolation, Rollback)
-- Logs simulation run metadata and atomic zone-by-zone prediction breakdowns.
-- ----------------------------------------------------------------------------
CREATE PROCEDURE sp_run_what_if_log(
    IN p_traffic_pct DECIMAL(5, 2),
    IN p_industry_pct DECIMAL(5, 2),
    IN p_pred_city_aqi INT,
    IN p_base_city_aqi INT,
    IN p_zone_data_json JSON,
    OUT p_new_run_id BIGINT
)
proc_label: BEGIN
    DECLARE v_json_len INT DEFAULT 0;
    DECLARE i INT DEFAULT 0;
    DECLARE v_zone_id VARCHAR(32);
    DECLARE v_base_aqi INT;
    DECLARE v_pred_aqi INT;

    -- Exception Handler: Ensures Atomicity (Rollback on any runtime SQL error)
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_new_run_id = -1;
        RESIGNAL;
    END;

    START TRANSACTION;

    -- Step 1: Insert Master Run record
    INSERT INTO simulation_runs (
        traffic_reduction_pct,
        industrial_cap_pct,
        predicted_avg_aqi,
        baseline_avg_aqi,
        created_at
    )
    VALUES (
        p_traffic_pct,
        p_industry_pct,
        p_pred_city_aqi,
        p_base_city_aqi,
        NOW()
    );

    SET p_new_run_id = LAST_INSERT_ID();

    -- Step 2: Unpack JSON Array of Zone Predictions
    IF p_zone_data_json IS NOT NULL THEN
        SET v_json_len = JSON_LENGTH(p_zone_data_json);

        WHILE i < v_json_len DO
            SET v_zone_id  = JSON_UNQUOTE(JSON_EXTRACT(p_zone_data_json, CONCAT('$[', i, '].zone_id')));
            SET v_base_aqi = CAST(JSON_EXTRACT(p_zone_data_json, CONCAT('$[', i, '].baseline_aqi')) AS SIGNED);
            SET v_pred_aqi = CAST(JSON_EXTRACT(p_zone_data_json, CONCAT('$[', i, '].predicted_aqi')) AS SIGNED);

            INSERT INTO simulation_zone_results (
                run_id,
                zone_id,
                baseline_aqi,
                predicted_aqi
            )
            VALUES (
                p_new_run_id,
                v_zone_id,
                v_base_aqi,
                v_pred_aqi
            );

            SET i = i + 1;
        END WHILE;
    END IF;

    -- Commit transaction atomically
    COMMIT;

    -- Return the inserted run id
    SELECT p_new_run_id AS run_id;
END$$

-- ----------------------------------------------------------------------------
-- 4. Procedure: sp_demo_acid_transaction
-- DBMS Concept: Explicit Demonstration of Rollback on Constraint Violation
-- Intentionally attempts an invalid insert to illustrate ACID rollback mechanics.
-- ----------------------------------------------------------------------------
CREATE PROCEDURE sp_demo_acid_transaction(
    IN p_simulate_failure BOOLEAN,
    OUT p_status_message VARCHAR(255)
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_status_message = 'TRANSACTION ROLLED BACK: SQL Exception caught. Database state preserved intact.';
    END;

    START TRANSACTION;

    -- Valid record insert
    INSERT INTO query_audit_log (query_name, exec_time_ms)
    VALUES ('acid_demo_phase_1', 1.25);

    IF p_simulate_failure THEN
        -- Force a foreign key constraint violation (non-existent zone_id)
        INSERT INTO sensor_nodes (node_id, zone_id, status)
        VALUES ('NODE-INVALID', 'NON-EXISTENT-ZONE', 'active');
    END IF;

    COMMIT;
    SET p_status_message = 'TRANSACTION COMMITTED: All operations succeeded atomically.';
END$$

DELIMITER ;

-- ----------------------------------------------------------------------------
-- 5. Scheduled Event: evt_purge_old_readings
-- DBMS Concept: Automated Housekeeping & Retention Policy Management
-- Executes daily at 03:00 AM UTC to purge telemetry older than 7 days.
-- ----------------------------------------------------------------------------
SET GLOBAL event_scheduler = ON;

DROP EVENT IF EXISTS evt_purge_old_readings;

CREATE EVENT evt_purge_old_readings
ON SCHEDULE EVERY 1 DAY
STARTS (TIMESTAMP(CURRENT_DATE) + INTERVAL 1 DAY + INTERVAL 3 HOUR)
COMMENT 'Purges raw sensor readings older than 7 days to maintain index performance.'
DO
    DELETE FROM sensor_readings
    WHERE recorded_at < NOW() - INTERVAL 7 DAY;
