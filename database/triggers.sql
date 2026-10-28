-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: triggers.sql
-- ============================================================================

USE aura_twin;

DROP TRIGGER IF EXISTS trg_validate_and_calc_aqi;
DROP TRIGGER IF EXISTS check_aqi_threshold;

DELIMITER $$

-- ----------------------------------------------------------------------------
-- Trigger 1: trg_validate_and_calc_aqi (BEFORE INSERT ON sensor_readings)
-- DBMS Concept: Data Integrity & Business Rule Enforcement via SIGNAL SQLSTATE
-- 1. Rejects negative pollutant values (PM2.5, PM10, NO2, AQI < 0)
-- 2. Calculates / validates AQI using the official CPCB linear breakpoint formula
--    if AQI is not explicitly supplied or needs auto-calculation.
-- ----------------------------------------------------------------------------
CREATE TRIGGER trg_validate_and_calc_aqi
BEFORE INSERT ON sensor_readings
FOR EACH ROW
BEGIN
    DECLARE calc_aqi INT DEFAULT 0;
    DECLARE p25 DECIMAL(6, 2);

    -- Constraint Check: Reject illegal negative sensor measurements
    IF NEW.pm25 < 0.0 OR NEW.pm10 < 0.0 OR NEW.no2 < 0.0 OR NEW.aqi < 0 THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'DBMS Validation Error: Atmospheric readings (PM2.5, PM10, NO2, AQI) cannot be negative.';
    END IF;

    SET p25 = NEW.pm25;

    -- If AQI is omitted, zero, or requires CPCB calculation
    IF NEW.aqi IS NULL OR NEW.aqi <= 0 THEN
        IF p25 <= 30.0 THEN
            -- Good (0 - 50)
            SET calc_aqi = ROUND(p25 * (50.0 / 30.0));
        ELSEIF p25 <= 60.0 THEN
            -- Satisfactory (51 - 100)
            SET calc_aqi = ROUND(50.0 + (p25 - 30.0) * (50.0 / 30.0));
        ELSEIF p25 <= 90.0 THEN
            -- Moderate (101 - 200)
            SET calc_aqi = ROUND(100.0 + (p25 - 60.0) * (100.0 / 30.0));
        ELSEIF p25 <= 120.0 THEN
            -- Poor (201 - 300)
            SET calc_aqi = ROUND(200.0 + (p25 - 90.0) * (100.0 / 30.0));
        ELSEIF p25 <= 250.0 THEN
            -- Very Poor (301 - 400)
            SET calc_aqi = ROUND(300.0 + (p25 - 120.0) * (100.0 / 130.0));
        ELSE
            -- Severe (401 - 500)
            SET calc_aqi = ROUND(400.0 + (p25 - 250.0) * (100.0 / 130.0));
            IF calc_aqi > 500 THEN
                SET calc_aqi = 500;
            END IF;
        END IF;

        SET NEW.aqi = calc_aqi;
    END IF;

    -- Guarantee AQI remains within physical bounds [0, 500]
    IF NEW.aqi > 500 THEN
        SET NEW.aqi = 500;
    ELSEIF NEW.aqi < 0 THEN
        SET NEW.aqi = 0;
    END IF;
END$$

-- ----------------------------------------------------------------------------
-- Trigger 2: check_aqi_threshold (AFTER INSERT ON sensor_readings)
-- DBMS Concept: Automated Event-Driven Action & Audit Trigger
-- When a telemetry reading records AQI > 200 (Poor / Severe), automatically
-- generates an entry into the 'alerts' table for instant incident dispatch.
-- ----------------------------------------------------------------------------
CREATE TRIGGER check_aqi_threshold
AFTER INSERT ON sensor_readings
FOR EACH ROW
BEGIN
    IF NEW.aqi > 200 THEN
        INSERT INTO alerts (
            reading_id,
            node_id,
            aqi,
            severity,
            created_at,
            acknowledged
        )
        VALUES (
            NEW.reading_id,
            NEW.node_id,
            NEW.aqi,
            IF(NEW.aqi > 300, 'critical', 'high'),
            NEW.recorded_at,
            FALSE
        );
    END IF;
END$$

DELIMITER ;
