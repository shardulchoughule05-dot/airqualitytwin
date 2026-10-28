# AURA-Twin: Entity-Relationship (ER) Diagram

## Conceptual Model & Cardinality Overview

AURA-Twin is designed in strict Third Normal Form (3NF) to optimize for high-throughput write performance, zero update anomalies, and sub-second analytical querying.

```mermaid
erDiagram
    ZONES ||--|{ SENSOR_NODES : contains
    ZONES ||--o{ SIMULATION_ZONE_RESULTS : evaluated_in
    SENSOR_NODES ||--|{ SENSOR_READINGS : streams
    SENSOR_NODES ||--o{ ALERTS : triggers
    SENSOR_READINGS ||--o| ALERTS : records
    SIMULATION_RUNS ||--|{ SIMULATION_ZONE_RESULTS : produces

    ZONES {
        string zone_id PK "e.g. ZONE-IND-01"
        string zone_name UK "e.g. Industrial Sector 1"
        enum zone_type "industrial | commercial | residential"
        decimal latitude "18.520430"
        decimal longitude "73.856743"
        datetime created_at
    }

    SENSOR_NODES {
        string node_id PK "e.g. NODE-IND-01"
        string zone_id FK "References ZONES(zone_id)"
        enum status "active | inactive"
        datetime installed_at
    }

    SENSOR_READINGS {
        bigint reading_id PK "Auto Increment"
        string node_id FK "References SENSOR_NODES(node_id)"
        datetime recorded_at "Indexed for time series"
        decimal pm25 "Fine particulate matter"
        decimal pm10 "Coarse particulate matter"
        decimal no2 "Nitrogen dioxide"
        decimal temperature
        decimal humidity
        int aqi "CPCB Air Quality Index"
    }

    ALERTS {
        bigint alert_id PK "Auto Increment"
        bigint reading_id FK "References SENSOR_READINGS(reading_id)"
        string node_id FK "References SENSOR_NODES(node_id)"
        int aqi "Threshold breach value"
        enum severity "high | critical"
        datetime created_at
        boolean acknowledged
    }

    SIMULATION_RUNS {
        bigint run_id PK "Auto Increment"
        decimal traffic_reduction_pct "0 to 100%"
        decimal industrial_cap_pct "0 to 100%"
        int predicted_avg_aqi
        int baseline_avg_aqi
        datetime created_at
    }

    SIMULATION_ZONE_RESULTS {
        bigint result_id PK "Auto Increment"
        bigint run_id FK "References SIMULATION_RUNS(run_id)"
        string zone_id FK "References ZONES(zone_id)"
        int baseline_aqi
        int predicted_aqi
    }

    QUERY_AUDIT_LOG {
        bigint log_id PK "Auto Increment"
        string query_name "Procedure or view identifier"
        decimal exec_time_ms "Execution latency"
        datetime logged_at
    }
```

---

## Detailed Entity & Relationship Catalog

### 1. `zones`
- **Purpose**: Defines distinct geographic and administrative air-shed zones within Pune.
- **Primary Key**: `zone_id` (`VARCHAR(32)`)
- **Cardinality**: One zone contains multiple `sensor_nodes` (1 : N).

### 2. `sensor_nodes`
- **Purpose**: Physical or virtual IoT monitoring stations deployed in a designated zone.
- **Primary Key**: `node_id` (`VARCHAR(32)`)
- **Foreign Key**: `zone_id` references `zones(zone_id)`.
- **Cardinality**: One sensor node streams many `sensor_readings` (1 : N).

### 3. `sensor_readings`
- **Purpose**: Append-only telemetry log capturing high-frequency atmospheric measurements.
- **Primary Key**: `reading_id` (`BIGINT AUTO_INCREMENT`)
- **Foreign Key**: `node_id` references `sensor_nodes(node_id)`.
- **Indexes**: Composite Index `idx_sensor_time (node_id, recorded_at DESC)`.

### 4. `alerts`
- **Purpose**: Incident log automatically populated by the MySQL `check_aqi_threshold` AFTER INSERT trigger.
- **Primary Key**: `alert_id` (`BIGINT AUTO_INCREMENT`)
- **Foreign Keys**:
  - `reading_id` references `sensor_readings(reading_id)` (ON DELETE SET NULL).
  - `node_id` references `sensor_nodes(node_id)` (ON DELETE CASCADE).

### 5. `simulation_runs`
- **Purpose**: Header record capturing parameters and city-wide impacts of What-If policy simulations.
- **Primary Key**: `run_id` (`BIGINT AUTO_INCREMENT`)
- **Cardinality**: One simulation run produces multiple zone results (1 : N).

### 6. `simulation_zone_results`
- **Purpose**: Granular breakdown of predicted AQI for each zone under a simulation run.
- **Composite Unique Key**: `(run_id, zone_id)`.

### 7. `query_audit_log`
- **Purpose**: Standalone performance telemetry table tracking query execution latency and diagnostic telemetry.
- **Primary Key**: `log_id` (`BIGINT AUTO_INCREMENT`).
