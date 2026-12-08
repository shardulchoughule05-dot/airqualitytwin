-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: platform_extensions.sql
-- Init Order: 8 (after schema, triggers, views, procedures, seed, auth_schema, auth_seed)
-- Description: Dynamic settings, dynamic alert trigger, settings audit trigger,
--              admin overview view, and CSV export stored procedure.
-- ============================================================================

USE aura_twin;

-- ----------------------------------------------------------------------------
-- 1. Table: settings
-- Stores dynamic platform configuration such as alert_threshold.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settings (
    setting_key VARCHAR(64) NOT NULL,
    setting_value VARCHAR(255) NOT NULL,
    updated_by INT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_settings PRIMARY KEY (setting_key),
    CONSTRAINT fk_settings_updated_by FOREIGN KEY (updated_by)
        REFERENCES users(user_id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
) ENGINE=InnoDB;

-- Seed default alert_threshold = 200
INSERT INTO settings (setting_key, setting_value, updated_by)
VALUES ('alert_threshold', '200', NULL)
ON DUPLICATE KEY UPDATE setting_key = setting_key;

-- ----------------------------------------------------------------------------
-- 2. Trigger: check_aqi_threshold (Dynamic Threshold from settings)
-- Reads alert_threshold from settings; falls back to 200 if missing or invalid.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS check_aqi_threshold;

DELIMITER $$

CREATE TRIGGER check_aqi_threshold
AFTER INSERT ON sensor_readings
FOR EACH ROW
BEGIN
    DECLARE v_threshold INT DEFAULT 200;

    SELECT COALESCE(MAX(CAST(setting_value AS SIGNED)), 200)
    INTO v_threshold
    FROM settings
    WHERE setting_key = 'alert_threshold';

    IF v_threshold IS NULL OR v_threshold <= 0 THEN
        SET v_threshold = 200;
    END IF;

    IF NEW.aqi > v_threshold THEN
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
            IF(NEW.aqi > GREATEST(v_threshold + 100, 300), 'critical', 'high'),
            NEW.recorded_at,
            FALSE
        );
    END IF;
END$$

-- ----------------------------------------------------------------------------
-- 3. Trigger: trg_settings_update_audit & trg_settings_insert_audit
-- Writes an auth_audit_log row whenever a setting changes.
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_settings_update_audit$$
DROP TRIGGER IF EXISTS trg_settings_insert_audit$$

CREATE TRIGGER trg_settings_update_audit
AFTER UPDATE ON settings
FOR EACH ROW
BEGIN
    IF NOT (OLD.setting_value <=> NEW.setting_value) THEN
        INSERT INTO auth_audit_log (
            user_id,
            username_attempted,
            action,
            success,
            ip_address,
            created_at
        )
        VALUES (
            NEW.updated_by,
            COALESCE((SELECT username FROM users WHERE user_id = NEW.updated_by), 'system'),
            CONCAT('SETTING_CHANGED:', NEW.setting_key, ':', OLD.setting_value, '->', NEW.setting_value),
            TRUE,
            'system_trigger',
            NOW()
        );
    END IF;
END$$

CREATE TRIGGER trg_settings_insert_audit
AFTER INSERT ON settings
FOR EACH ROW
BEGIN
    INSERT INTO auth_audit_log (
        user_id,
        username_attempted,
        action,
        success,
        ip_address,
        created_at
    )
    VALUES (
        NEW.updated_by,
        COALESCE((SELECT username FROM users WHERE user_id = NEW.updated_by), 'system'),
        CONCAT('SETTING_CREATED:', NEW.setting_key, '=', NEW.setting_value),
        TRUE,
        'system_trigger',
        NOW()
    );
END$$

DELIMITER ;

-- ----------------------------------------------------------------------------
-- 4. View: v_admin_overview
-- Counts of readings today, alerts today, and active users for Admin Console.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_admin_overview AS
SELECT
    (SELECT COUNT(*) FROM sensor_readings WHERE DATE(recorded_at) = CURDATE()) AS readings_today,
    (SELECT COUNT(*) FROM alerts WHERE DATE(created_at) = CURDATE()) AS alerts_today,
    (SELECT COUNT(*) FROM alerts WHERE acknowledged = FALSE) AS active_alerts,
    (SELECT COUNT(*) FROM users WHERE is_active = TRUE) AS active_users,
    (SELECT COUNT(*) FROM users) AS total_users,
    (SELECT COUNT(*) FROM sensor_readings WHERE recorded_at >= NOW() - INTERVAL 1 MINUTE) AS readings_per_minute;

-- ----------------------------------------------------------------------------
-- 5. Stored Procedure: sp_export_readings
-- Exports filtered readings for a zone and datetime range (used by Data Export).
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_export_readings;

DELIMITER $$

CREATE PROCEDURE sp_export_readings(
    IN p_zone_id VARCHAR(32),
    IN p_from DATETIME,
    IN p_to DATETIME
)
BEGIN
    DECLARE v_from DATETIME;
    DECLARE v_to DATETIME;

    SET v_from = COALESCE(p_from, NOW() - INTERVAL 7 DAY);
    SET v_to = COALESCE(p_to, NOW());

    SELECT
        sr.reading_id,
        DATE_FORMAT(sr.recorded_at, '%Y-%m-%d %H:%i:%s') AS recorded_at,
        z.zone_id,
        z.zone_name,
        z.zone_type,
        sr.node_id,
        sr.pm25,
        sr.pm10,
        sr.no2,
        sr.temperature,
        sr.humidity,
        sr.aqi
    FROM sensor_readings sr
    JOIN sensor_nodes sn ON sr.node_id = sn.node_id
    JOIN zones z ON sn.zone_id = z.zone_id
    WHERE (p_zone_id IS NULL OR p_zone_id = '' OR p_zone_id = 'ALL' OR z.zone_id = p_zone_id)
      AND sr.recorded_at >= v_from
      AND sr.recorded_at <= v_to
    ORDER BY sr.recorded_at DESC, sr.reading_id DESC;
END$$

DELIMITER ;
