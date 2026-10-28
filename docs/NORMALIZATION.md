# AURA-Twin: Relational Database Normalization Analysis

## Objective
To prove that the AURA-Twin schema conforms to **Third Normal Form (3NF)**, eliminating data redundancy, preventing insertion/update/deletion anomalies, and guaranteeing relational integrity across continuous telemetry ingest.

---

## 1. Functional Dependency (FD) Analysis

| Relation | Determinant (LHS) | Dependent Attributes (RHS) | Candidate Key |
| :--- | :--- | :--- | :--- |
| **`zones`** | `zone_id` | `zone_name`, `zone_type`, `latitude`, `longitude`, `created_at` | `zone_id`, `zone_name` |
| **`sensor_nodes`** | `node_id` | `zone_id`, `status`, `installed_at` | `node_id` |
| **`sensor_readings`** | `reading_id` | `node_id`, `recorded_at`, `pm25`, `pm10`, `no2`, `temperature`, `humidity`, `aqi` | `reading_id` |
| **`alerts`** | `alert_id` | `reading_id`, `node_id`, `aqi`, `severity`, `created_at`, `acknowledged` | `alert_id` |
| **`simulation_runs`** | `run_id` | `traffic_reduction_pct`, `industrial_cap_pct`, `predicted_avg_aqi`, `baseline_avg_aqi`, `created_at` | `run_id` |
| **`simulation_zone_results`** | `result_id` | `run_id`, `zone_id`, `baseline_aqi`, `predicted_aqi` | `result_id`, `(run_id, zone_id)` |
| **`query_audit_log`** | `log_id` | `query_name`, `exec_time_ms`, `logged_at` | `log_id` |

---

## 2. Normalization Progression

### 0NF (Unnormalized Form)
In an unnormalized telemetry log, an IoT data stream might record:
```
{
  reading_id, node_id, node_status, zone_name, zone_type, latitude, longitude,
  recorded_at, pm25, pm10, aqi, alert_id, alert_severity, simulation_run_id, ...
}
```
*Problems*:
- Massive repeating groups of static zone attributes (latitude, longitude, zone_type) repeated across millions of sensor readings.
- Inability to add a new geographical zone without deploying an active sensor node (Insertion Anomaly).
- Deleting old readings risks deleting the existence of the zone itself (Deletion Anomaly).
- Updating a zone name requires scanning and updating millions of telemetry rows (Update Anomaly).

---

### First Normal Form (1NF)
> **Requirement**: All attributes must be atomic (indivisible values). No repeating groups or multivalued attributes. A primary key must uniquely identify each tuple.

**Application to AURA-Twin**:
1. Flattened all repeating groups into discrete columnar scalar types (`DECIMAL(6,2)`, `INT`, `DATETIME`, `VARCHAR`).
2. Defined explicit scalar primary keys (`zone_id`, `node_id`, `reading_id`, `alert_id`, `run_id`).
3. Ensured no multivalued composite cells exist.

---

### Second Normal Form (2NF)
> **Requirement**: Must be in 1NF, and **every non-prime attribute must be fully functionally dependent on the entire primary key** (No partial dependencies).

**Analysis of Candidate Keys & Decomposition**:
- In `simulation_zone_results`, the composite candidate key is `(run_id, zone_id)`.
  - `baseline_aqi` and `predicted_aqi` depend on BOTH `run_id` AND `zone_id`.
  - Neither depends on `run_id` alone nor `zone_id` alone.
  - Thus, **no partial dependency exists**.
- In all other relations (`zones`, `sensor_nodes`, `sensor_readings`, `alerts`, `simulation_runs`), the primary key is a single atomic attribute. A single-attribute primary key is trivially immune to partial functional dependencies.

**Result**: All tables are in **2NF**.

---

### Third Normal Form (3NF)
> **Requirement**: Must be in 2NF, and **no non-prime attribute may be transitively dependent on the primary key** (X -> Y and Y -> Z where Z is a non-prime attribute is prohibited). Formally, for every non-trivial FD $X \to Y$, either:
> 1. $X$ is a superkey, or
> 2. $Y$ is a prime attribute.

**Verification Across Relations**:

1. **`sensor_readings`**:
   - `reading_id -> node_id`
   - If we had included `zone_name`, `latitude`, `longitude` in `sensor_readings`, we would have:
     `reading_id -> node_id -> zone_id -> (zone_name, latitude)` (Transitive Dependency).
   - **Resolution**: Extracted `sensor_nodes` and `zones` into independent relations. In `sensor_readings`, every attribute (`pm25`, `pm10`, `aqi`, etc.) depends directly and only on `reading_id`.

2. **`sensor_nodes`**:
   - Primary key is `node_id`.
   - `node_id -> zone_id`.
   - `node_id` does not store `zone_name` or `zone_type`; those belong exclusively to `zones`. No transitive chain exists.

3. **`alerts`**:
   - Primary key is `alert_id`.
   - Relies on foreign keys `reading_id` and `node_id`. Non-key fields (`aqi`, `severity`, `acknowledged`) are direct properties of the alert event itself.

4. **`simulation_zone_results`**:
   - Primary key is `result_id` (with alternate key `(run_id, zone_id)`).
   - `baseline_aqi` and `predicted_aqi` depend strictly on `(run_id, zone_id)`.

**Conclusion**: Every non-key attribute across all tables depends on **the key, the whole key, and nothing but the key**. Therefore, the database strictly adheres to **3NF**.

---

## 3. Anomaly Elimination Summary

| Anomaly Type | Unnormalized Risk | 3NF Prevention Mechanism |
| :--- | :--- | :--- |
| **Insertion Anomaly** | Cannot register a planned monitoring zone without immediately generating readings. | `zones` table permits pre-configuring zones without nodes or readings. |
| **Deletion Anomaly** | Purging expired telemetry rows (> 7 days) deletes node configuration and zone history. | `sensor_readings` can be truncated or purged via `evt_purge_old_readings` without impacting `sensor_nodes` or `zones`. |
| **Update Anomaly** | Renaming "Industrial Sector 1" requires updating 500,000 telemetry rows. | Zone name exists in exactly ONE row in `zones`. Foreign key updates cascade seamlessly via `ON UPDATE CASCADE`. |
