-- ============================================================================
-- AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
-- Database: MySQL 8.0
-- File: seed.sql
-- ============================================================================

USE aura_twin;

-- Clean existing data in reverse foreign-key order
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE query_audit_log;
TRUNCATE TABLE simulation_zone_results;
TRUNCATE TABLE simulation_runs;
TRUNCATE TABLE alerts;
TRUNCATE TABLE sensor_readings;
TRUNCATE TABLE sensor_nodes;
TRUNCATE TABLE zones;
SET FOREIGN_KEY_CHECKS = 1;

-- ----------------------------------------------------------------------------
-- 1. Seed: zones
-- Geographical zones across Pune representing industrial, commercial, and residential hubs
-- ----------------------------------------------------------------------------
INSERT INTO zones (zone_id, zone_name, zone_type, latitude, longitude, created_at) VALUES
('ZONE-IND-01', 'Industrial Sector 1', 'industrial', 18.520430, 73.856743, NOW() - INTERVAL 30 DAY),
('ZONE-CTR-02', 'Central City Square', 'commercial', 18.531400, 73.844600, NOW() - INTERVAL 30 DAY),
('ZONE-GRN-03', 'Green Valley Residency', 'residential', 18.508900, 73.805000, NOW() - INTERVAL 30 DAY);

-- ----------------------------------------------------------------------------
-- 2. Seed: sensor_nodes
-- IoT sensory monitoring nodes deployed in the corresponding zones
-- ----------------------------------------------------------------------------
INSERT INTO sensor_nodes (node_id, zone_id, status, installed_at) VALUES
('NODE-IND-01', 'ZONE-IND-01', 'active', NOW() - INTERVAL 30 DAY),
('NODE-CTR-02', 'ZONE-CTR-02', 'active', NOW() - INTERVAL 30 DAY),
('NODE-GRN-03', 'ZONE-GRN-03', 'active', NOW() - INTERVAL 30 DAY);

-- ----------------------------------------------------------------------------
-- 3. Seed: sensor_readings (Past 24 Hours Diurnal Simulation)
-- Industrial Sector 1: Baseline AQI ~215, heavy night shift emission & morning smoke
-- Central City Square: Baseline AQI ~118, morning peak (08-10h) & evening rush (18-21h)
-- Green Valley Residency: Baseline AQI ~48, clean air buffer with minimal vehicular transit
-- ----------------------------------------------------------------------------
INSERT INTO sensor_readings (node_id, recorded_at, pm25, pm10, no2, temperature, humidity, aqi) VALUES
-- NODE-IND-01 (Industrial Sector 1 - Critical Zone)
('NODE-IND-01', NOW() - INTERVAL 24 HOUR, 98.5, 178.2, 48.0, 21.2, 65.0, 218),
('NODE-IND-01', NOW() - INTERVAL 23 HOUR, 102.1, 184.0, 50.2, 20.8, 67.0, 224),
('NODE-IND-01', NOW() - INTERVAL 22 HOUR, 108.4, 192.5, 52.4, 20.4, 69.0, 235),
('NODE-IND-01', NOW() - INTERVAL 21 HOUR, 114.0, 205.1, 55.0, 20.0, 71.0, 242),
('NODE-IND-01', NOW() - INTERVAL 20 HOUR, 112.5, 201.0, 54.2, 19.8, 72.0, 240),
('NODE-IND-01', NOW() - INTERVAL 19 HOUR, 105.0, 189.4, 51.0, 19.5, 73.0, 228),
('NODE-IND-01', NOW() - INTERVAL 18 HOUR, 95.2, 172.0, 46.5, 20.1, 70.0, 212),
('NODE-IND-01', NOW() - INTERVAL 17 HOUR, 92.0, 166.4, 44.0, 21.5, 66.0, 206),
('NODE-IND-01', NOW() - INTERVAL 16 HOUR, 96.8, 175.0, 47.1, 23.4, 60.0, 214),
('NODE-IND-01', NOW() - INTERVAL 15 HOUR, 104.2, 188.0, 51.5, 25.8, 54.0, 226),
('NODE-IND-01', NOW() - INTERVAL 14 HOUR, 99.4, 180.2, 49.0, 27.5, 48.0, 220),
('NODE-IND-01', NOW() - INTERVAL 13 HOUR, 94.0, 170.0, 45.2, 29.0, 44.0, 210),
('NODE-IND-01', NOW() - INTERVAL 12 HOUR, 89.5, 162.0, 42.0, 30.2, 40.0, 198),
('NODE-IND-01', NOW() - INTERVAL 11 HOUR, 88.0, 159.5, 41.5, 30.8, 38.0, 196),
('NODE-IND-01', NOW() - INTERVAL 10 HOUR, 91.2, 165.0, 43.0, 31.0, 37.0, 202),
('NODE-IND-01', NOW() - INTERVAL 9 HOUR,  95.0, 172.5, 45.5, 30.5, 39.0, 211),
('NODE-IND-01', NOW() - INTERVAL 8 HOUR,  99.8, 180.0, 48.0, 29.2, 43.0, 220),
('NODE-IND-01', NOW() - INTERVAL 7 HOUR,  103.5, 186.2, 50.1, 28.0, 47.0, 225),
('NODE-IND-01', NOW() - INTERVAL 6 HOUR,  100.2, 181.0, 49.0, 26.8, 52.0, 221),
('NODE-IND-01', NOW() - INTERVAL 5 HOUR,  96.0, 173.5, 46.2, 25.4, 56.0, 213),
('NODE-IND-01', NOW() - INTERVAL 4 HOUR,  98.4, 178.0, 47.8, 24.5, 59.0, 217),
('NODE-IND-01', NOW() - INTERVAL 3 HOUR,  101.0, 183.0, 49.2, 23.8, 62.0, 222),
('NODE-IND-01', NOW() - INTERVAL 2 HOUR,  99.0, 179.0, 48.0, 23.0, 64.0, 219),
('NODE-IND-01', NOW() - INTERVAL 1 HOUR,  97.5, 176.0, 47.0, 22.4, 66.0, 215),

-- NODE-CTR-02 (Central City Square - Commercial Zone)
('NODE-CTR-02', NOW() - INTERVAL 24 HOUR, 38.2, 68.0, 22.0, 22.0, 64.0, 85),
('NODE-CTR-02', NOW() - INTERVAL 23 HOUR, 35.0, 62.5, 20.5, 21.5, 66.0, 78),
('NODE-CTR-02', NOW() - INTERVAL 22 HOUR, 32.4, 58.0, 19.0, 21.0, 68.0, 72),
('NODE-CTR-02', NOW() - INTERVAL 21 HOUR, 30.0, 54.0, 18.2, 20.5, 70.0, 68),
('NODE-CTR-02', NOW() - INTERVAL 20 HOUR, 33.5, 60.0, 21.0, 20.2, 71.0, 75),
('NODE-CTR-02', NOW() - INTERVAL 19 HOUR, 45.0, 81.0, 28.5, 20.0, 72.0, 102),
('NODE-CTR-02', NOW() - INTERVAL 18 HOUR, 62.5, 112.0, 39.0, 21.0, 69.0, 138),
('NODE-CTR-02', NOW() - INTERVAL 17 HOUR, 68.0, 122.5, 43.5, 22.4, 64.0, 149),
('NODE-CTR-02', NOW() - INTERVAL 16 HOUR, 65.2, 117.0, 41.0, 24.2, 58.0, 143),
('NODE-CTR-02', NOW() - INTERVAL 15 HOUR, 56.0, 101.0, 35.0, 26.5, 52.0, 125),
('NODE-CTR-02', NOW() - INTERVAL 14 HOUR, 52.4, 94.0, 32.4, 28.0, 47.0, 116),
('NODE-CTR-02', NOW() - INTERVAL 13 HOUR, 50.0, 90.0, 31.0, 29.5, 43.0, 112),
('NODE-CTR-02', NOW() - INTERVAL 12 HOUR, 48.5, 87.2, 30.0, 30.8, 39.0, 108),
('NODE-CTR-02', NOW() - INTERVAL 11 HOUR, 51.0, 92.0, 31.8, 31.2, 38.0, 114),
('NODE-CTR-02', NOW() - INTERVAL 10 HOUR, 55.4, 100.0, 34.5, 31.5, 37.0, 123),
('NODE-CTR-02', NOW() - INTERVAL 9 HOUR,  64.0, 115.0, 40.0, 31.0, 39.0, 141),
('NODE-CTR-02', NOW() - INTERVAL 8 HOUR,  70.2, 126.0, 45.0, 29.8, 42.0, 154),
('NODE-CTR-02', NOW() - INTERVAL 7 HOUR,  67.0, 120.5, 42.5, 28.5, 46.0, 147),
('NODE-CTR-02', NOW() - INTERVAL 6 HOUR,  59.0, 106.0, 37.0, 27.2, 51.0, 131),
('NODE-CTR-02', NOW() - INTERVAL 5 HOUR,  53.5, 96.0, 33.0, 26.0, 55.0, 119),
('NODE-CTR-02', NOW() - INTERVAL 4 HOUR,  49.0, 88.0, 30.5, 25.0, 58.0, 110),
('NODE-CTR-02', NOW() - INTERVAL 3 HOUR,  46.2, 83.0, 28.0, 24.2, 61.0, 104),
('NODE-CTR-02', NOW() - INTERVAL 2 HOUR,  44.0, 79.5, 26.8, 23.5, 63.0, 98),
('NODE-CTR-02', NOW() - INTERVAL 1 HOUR,  53.0, 95.0, 33.0, 22.8, 65.0, 118),

-- NODE-GRN-03 (Green Valley Residency - Residential / Clean Zone)
('NODE-GRN-03', NOW() - INTERVAL 24 HOUR, 21.0, 38.0, 12.0, 21.0, 68.0, 46),
('NODE-GRN-03', NOW() - INTERVAL 23 HOUR, 19.5, 35.0, 11.2, 20.5, 70.0, 43),
('NODE-GRN-03', NOW() - INTERVAL 22 HOUR, 18.0, 32.5, 10.5, 20.0, 72.0, 40),
('NODE-GRN-03', NOW() - INTERVAL 21 HOUR, 17.2, 31.0, 10.0, 19.6, 74.0, 38),
('NODE-GRN-03', NOW() - INTERVAL 20 HOUR, 19.0, 34.0, 11.0, 19.2, 75.0, 42),
('NODE-GRN-03', NOW() - INTERVAL 19 HOUR, 23.5, 42.0, 13.5, 19.0, 76.0, 52),
('NODE-GRN-03', NOW() - INTERVAL 18 HOUR, 28.0, 50.0, 16.0, 20.2, 73.0, 61),
('NODE-GRN-03', NOW() - INTERVAL 17 HOUR, 26.4, 47.5, 15.2, 21.8, 68.0, 58),
('NODE-GRN-03', NOW() - INTERVAL 16 HOUR, 24.0, 43.0, 14.0, 23.5, 62.0, 53),
('NODE-GRN-03', NOW() - INTERVAL 15 HOUR, 22.0, 39.5, 12.8, 25.8, 56.0, 48),
('NODE-GRN-03', NOW() - INTERVAL 14 HOUR, 20.5, 37.0, 12.0, 27.2, 51.0, 45),
('NODE-GRN-03', NOW() - INTERVAL 13 HOUR, 19.0, 34.0, 11.0, 28.8, 46.0, 42),
('NODE-GRN-03', NOW() - INTERVAL 12 HOUR, 18.2, 33.0, 10.5, 29.9, 42.0, 40),
('NODE-GRN-03', NOW() - INTERVAL 11 HOUR, 19.8, 35.5, 11.5, 30.4, 40.0, 44),
('NODE-GRN-03', NOW() - INTERVAL 10 HOUR, 22.0, 39.0, 12.5, 30.8, 39.0, 48),
('NODE-GRN-03', NOW() - INTERVAL 9 HOUR,  25.5, 46.0, 14.8, 30.2, 41.0, 56),
('NODE-GRN-03', NOW() - INTERVAL 8 HOUR,  27.0, 48.5, 15.5, 29.0, 44.0, 59),
('NODE-GRN-03', NOW() - INTERVAL 7 HOUR,  25.0, 45.0, 14.2, 27.6, 49.0, 55),
('NODE-GRN-03', NOW() - INTERVAL 6 HOUR,  22.4, 40.0, 13.0, 26.4, 54.0, 49),
('NODE-GRN-03', NOW() - INTERVAL 5 HOUR,  20.0, 36.0, 11.5, 25.1, 58.0, 44),
('NODE-GRN-03', NOW() - INTERVAL 4 HOUR,  19.2, 34.5, 11.0, 24.2, 61.0, 42),
('NODE-GRN-03', NOW() - INTERVAL 3 HOUR,  18.5, 33.0, 10.6, 23.4, 64.0, 41),
('NODE-GRN-03', NOW() - INTERVAL 2 HOUR,  20.0, 36.0, 11.5, 22.6, 66.0, 44),
('NODE-GRN-03', NOW() - INTERVAL 1 HOUR,  21.8, 39.2, 12.6, 22.0, 68.0, 48);

-- ----------------------------------------------------------------------------
-- 4. Initial Trigger Verification
-- Note: Sensor readings inserted above with AQI > 200 automatically populated
-- the 'alerts' table via the 'check_aqi_threshold' AFTER INSERT trigger!
-- We ensure the alerts have clean timestamps aligned with the seed readings.
-- ----------------------------------------------------------------------------
UPDATE alerts a
JOIN sensor_readings sr ON a.reading_id = sr.reading_id
SET a.created_at = sr.recorded_at;

-- Insert an initial baseline what-if simulation run for demonstration
INSERT INTO simulation_runs (traffic_reduction_pct, industrial_cap_pct, predicted_avg_aqi, baseline_avg_aqi, created_at)
VALUES (30.00, 40.00, 93, 127, NOW() - INTERVAL 2 HOUR);

SET @run1 = LAST_INSERT_ID();

INSERT INTO simulation_zone_results (run_id, zone_id, baseline_aqi, predicted_aqi) VALUES
(@run1, 'ZONE-IND-01', 215, 148),
(@run1, 'ZONE-CTR-02', 118, 97),
(@run1, 'ZONE-GRN-03', 48, 44);

-- Log initial diagnostic queries in audit log
INSERT INTO query_audit_log (query_name, exec_time_ms, logged_at) VALUES
('v_latest_node_status', 3.240, NOW() - INTERVAL 10 MINUTE),
('sp_get_city_summary', 1.850, NOW() - INTERVAL 5 MINUTE),
('check_aqi_threshold_trigger', 0.420, NOW() - INTERVAL 1 MINUTE);
