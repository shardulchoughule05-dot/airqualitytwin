-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: schema.sql (3NF Normalized Relational Schema)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS aura_twin
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE aura_twin;

-- ----------------------------------------------------------------------------
-- 1. Table: zones
-- Represents geographical air-shed zones in Pune.
-- Normal Form: 3NF (zone_id -> zone_name, zone_type, latitude, longitude)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS zones (
    zone_id VARCHAR(32) NOT NULL,
    zone_name VARCHAR(100) NOT NULL,
    zone_type ENUM('industrial', 'commercial', 'residential') NOT NULL,
    latitude DECIMAL(9, 6) NOT NULL,
    longitude DECIMAL(9, 6) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_zones PRIMARY KEY (zone_id),
    CONSTRAINT uk_zones_name UNIQUE (zone_name)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 2. Table: sensor_nodes
-- Physical or virtual IoT sensing stations deployed in a specific zone.
-- Normal Form: 3NF (node_id -> zone_id, status, installed_at)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sensor_nodes (
    node_id VARCHAR(32) NOT NULL,
    zone_id VARCHAR(32) NOT NULL,
    status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
    installed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_sensor_nodes PRIMARY KEY (node_id),
    CONSTRAINT fk_sensor_nodes_zone FOREIGN KEY (zone_id)
        REFERENCES zones(zone_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 3. Table: sensor_readings
-- High-throughput telemetry stream of atmospheric pollutant readings.
-- Normal Form: 3NF (reading_id -> node_id, recorded_at, pm25, pm10, no2, temp, humidity, aqi)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sensor_readings (
    reading_id BIGINT AUTO_INCREMENT NOT NULL,
    node_id VARCHAR(32) NOT NULL,
    recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pm25 DECIMAL(6, 2) NOT NULL,
    pm10 DECIMAL(6, 2) NOT NULL,
    no2 DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
    temperature DECIMAL(4, 1) NOT NULL DEFAULT 25.0,
    humidity DECIMAL(4, 1) NOT NULL DEFAULT 50.0,
    aqi INT NOT NULL,
    CONSTRAINT pk_sensor_readings PRIMARY KEY (reading_id),
    CONSTRAINT fk_sensor_readings_node FOREIGN KEY (node_id)
        REFERENCES sensor_nodes(node_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- Composite Index for fast range scans and time-series aggregation
CREATE INDEX idx_sensor_time ON sensor_readings (node_id, recorded_at DESC);
CREATE INDEX idx_recorded_at ON sensor_readings (recorded_at);
CREATE INDEX idx_aqi_val ON sensor_readings (aqi);

-- ----------------------------------------------------------------------------
-- 4. Table: alerts
-- Automated incident records triggered when AQI exceeds critical thresholds (> 200).
-- Populated automatically via the 'check_aqi_threshold' AFTER INSERT trigger.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
    alert_id BIGINT AUTO_INCREMENT NOT NULL,
    reading_id BIGINT NULL,
    node_id VARCHAR(32) NOT NULL,
    aqi INT NOT NULL,
    severity ENUM('high', 'critical') NOT NULL DEFAULT 'critical',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_alerts PRIMARY KEY (alert_id),
    CONSTRAINT fk_alerts_reading FOREIGN KEY (reading_id)
        REFERENCES sensor_readings(reading_id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
    CONSTRAINT fk_alerts_node FOREIGN KEY (node_id)
        REFERENCES sensor_nodes(node_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE INDEX idx_alerts_created ON alerts (created_at DESC);
CREATE INDEX idx_alerts_ack ON alerts (acknowledged, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Table: simulation_runs
-- Header audit record for what-if policy intervention scenarios.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS simulation_runs (
    run_id BIGINT AUTO_INCREMENT NOT NULL,
    traffic_reduction_pct DECIMAL(5, 2) NOT NULL,
    industrial_cap_pct DECIMAL(5, 2) NOT NULL,
    predicted_avg_aqi INT NOT NULL,
    baseline_avg_aqi INT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_simulation_runs PRIMARY KEY (run_id)
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 6. Table: simulation_zone_results
-- Detailed per-zone predictions corresponding to a simulation run.
-- Normal Form: 3NF (run_id + zone_id -> baseline_aqi, predicted_aqi)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS simulation_zone_results (
    result_id BIGINT AUTO_INCREMENT NOT NULL,
    run_id BIGINT NOT NULL,
    zone_id VARCHAR(32) NOT NULL,
    baseline_aqi INT NOT NULL,
    predicted_aqi INT NOT NULL,
    CONSTRAINT pk_sim_zone_results PRIMARY KEY (result_id),
    CONSTRAINT uk_sim_run_zone UNIQUE (run_id, zone_id),
    CONSTRAINT fk_sim_results_run FOREIGN KEY (run_id)
        REFERENCES simulation_runs(run_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,
    CONSTRAINT fk_sim_results_zone FOREIGN KEY (zone_id)
        REFERENCES zones(zone_id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------------------
-- 7. Table: query_audit_log
-- Performance telemetry and query latency audit logging for DBMS diagnostics.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS query_audit_log (
    log_id BIGINT AUTO_INCREMENT NOT NULL,
    query_name VARCHAR(100) NOT NULL,
    exec_time_ms DECIMAL(8, 3) NOT NULL,
    logged_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_query_audit_log PRIMARY KEY (log_id)
) ENGINE=InnoDB;

CREATE INDEX idx_audit_time ON query_audit_log (logged_at DESC);
