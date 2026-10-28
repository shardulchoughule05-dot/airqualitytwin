# AURA-Twin: 5-Minute Project Defense & Viva Demo Script

This script is structured for college DBMS project viva presentations, project fairs, and academic defenses.

---

## ⏱️ Timeline Overview

| Timestamp | Phase | Action / Demonstration |
| :--- | :--- | :--- |
| **0:00 - 1:00** | Introduction & Architecture | Introduce AURA-Twin, explain the digital twin concept and 3-tier architecture. |
| **1:00 - 2:00** | Relational Database & 3NF | Open ER diagram, explain why MySQL is the core engine, show 3NF normalization. |
| **2:00 - 3:00** | Live Triggers & Events | Click **"Trigger Spike"** in Admin panel; show MySQL trigger firing automatically into `alerts`. |
| **3:00 - 4:00** | AI What-If & ACID Procedure | Adjust traffic and industry sliders, run simulation; show `sp_run_what_if_log` ACID transaction. |
| **4:00 - 5:00** | Advanced SQL & Viva Q&A | Show `demo_queries.sql` (Window functions, CTEs, EXPLAIN index scan) and wrap up. |

---

## 🎙️ Step-by-Step Viva Presentation Script

### Minute 1: Introduction & Architecture (0:00 - 1:00)
> *"Good morning, respected professors. Today we present **AURA-Twin: AI-Powered Air Pollution Digital Twin for Pune**.*
>
> *Urban air quality management is often reactive. AURA-Twin creates a software digital twin where virtual IoT sensing stations continuously stream micro-climate telemetry into a relational database.*
>
> *Our architecture consists of three tiers:*
> 1. *A **MySQL 8.0 Engine** that serves as the star of this project, enforcing business rules via triggers, views, and stored procedures.*
> 2. *A **Python FastAPI Backend** that powers real-time Server-Sent Events (SSE) and an ML regression model.*
> 3. *A **Vite + React Dashboard** visualizing Pune's spatial twin, live telemetry feeds, and policy simulations.*
>
> *Notice our live status badge at the top: 'Database: MySQL Live | Pipeline Active', proving all data is coming live from MySQL."*

---

### Minute 2: Database Schema & 3NF Normalization (1:00 - 2:00)
> *"Let us examine the relational database design. The database is strictly normalized to **Third Normal Form (3NF)**:*
> - *`zones`: Stores geographic air-shed boundaries (latitude, longitude, zone type).*
> - *`sensor_nodes`: Tracks deployed physical or virtual stations.*
> - *`sensor_readings`: High-throughput time-series table indexed on `(node_id, recorded_at DESC)`.*
> - *`alerts`: Automated incident table populated by triggers.*
> - *`simulation_runs` and `simulation_zone_results`: Normalized 1-to-many relationship recording AI scenario experiments.*
>
> *By decoupling zones from telemetry readings, we eliminate update anomalies (e.g., renaming a zone requires updating only one row, not half a million readings) and avoid deletion anomalies."*

---

### Minute 3: Live Demonstration of Triggers (2:00 - 3:00)
> *"Now let us demonstrate the database engine's active rules:*
>
> *We have implemented two MySQL triggers:*
> 1. *`trg_validate_and_calc_aqi`: A BEFORE INSERT trigger that validates atmospheric data, rejects negative values with `SIGNAL SQLSTATE '45000'`, and applies the Central Pollution Control Board (CPCB) breakpoint formula.*
> 2. *`check_aqi_threshold`: An AFTER INSERT trigger that automatically inserts an incident record into `alerts` whenever a reading exceeds AQI 200.*
>
> *(Action: Click **'Trigger Spike'** in the Examiner Demo Panel).*
>
> *Observe the dashboard: Immediately, Industrial Sector 1 spiked above 240. Within milliseconds, the red pulsing ring activated on the map, and an incident entry appeared in the 'DBMS Trigger Alerts' panel. This was written directly by MySQL's engine trigger—not application code!*
>
> *(Action: Click **'Last Trigger SQL'** button).*
> *Here is the exact SQL trigger execution log from MySQL verifying this."*

---

### Minute 4: What-If Simulation & ACID Stored Procedure (3:00 - 4:00)
> *"Next is our What-If AI Scenario Simulator:*
>
> *Urban planners can evaluate policy interventions before enforcing them in the real world. Let us test a **40% traffic reduction** (odd-even rule) and a **50% industrial output cap**.*
>
> *(Action: Move sliders and click **'Run AI Simulation'**).*
>
> *Our Scikit-Learn regression model computes the predicted impact across different zone types—industrial zones benefit most from industrial caps, while commercial zones benefit most from traffic reduction.*
>
> *Crucially, this result is committed to the database through the stored procedure `sp_run_what_if_log` inside an **ACID transaction**. If any zone insert fails, `DECLARE EXIT HANDLER FOR SQLEXCEPTION` triggers a complete `ROLLBACK`, guaranteeing atomicity.*
>
> *(Action: Click **'ACID Rollback Demo'** to demonstrate rollback handling on simulated failure)."*

---

### Minute 5: Advanced DBMS Features & Defense (4:00 - 5:00)
> *"Finally, let us review our advanced SQL implementations in `demo_queries.sql`:*
> 1. *`v_latest_node_status`: A MySQL view using window functions (`ROW_NUMBER() OVER PARTITION BY node_id ORDER BY recorded_at DESC`) to fetch the latest reading per node without slow correlated table scans.*
> 2. *Moving average smoothing using `AVG() OVER (PARTITION BY node_id ORDER BY recorded_at ROWS BETWEEN 3 PRECEDING AND CURRENT ROW)`.*
> 3. *Sudden spike detection using the `LAG()` positional window function.*
> 4. *Query optimization: In our DB Health panel, our composite index `idx_sensor_time` transforms a costly full table scan into an instantaneous range scan (`type: range`), reducing latency to under 4 milliseconds.*
> 5. *Scheduled Event: `evt_purge_old_readings` runs automatically every day to enforce our 7-day data retention policy.*
>
> *Thank you. We are now open for questions."*

---

## 🎯 Frequently Asked Viva Questions & High-Scoring Answers

### Q1: Why did you use an AFTER INSERT trigger for alerts instead of handling it in Python?
> **Answer**: *"Handling alerts at the DBMS level guarantees that ANY application writing to `sensor_readings`—whether it is our FastAPI simulator, an external IoT gateway, or a direct batch import—will reliably enforce the critical safety alert policy. It also eliminates application network round-trips and ensures transactional consistency."*

### Q2: Explain the CPCB breakpoint formula used in your BEFORE INSERT trigger.
> **Answer**: *"The CPCB Air Quality Index calculates sub-indices for pollutants using piecewise linear interpolation:*
> $$I = I_{low} + \frac{I_{high} - I_{low}}{B_{high} - B_{low}} \times (C - B_{low})$$
> *Our `trg_validate_and_calc_aqi` trigger tests pollutant boundaries (e.g., 0-30 µg/m³ maps to AQI 0-50; 91-120 µg/m³ maps to AQI 201-300). If illegal negative numbers are passed, it raises `SIGNAL SQLSTATE '45000'` to reject the transaction."*

### Q3: What is the difference between 2NF and 3NF in your schema?
> **Answer**: *"2NF requires 1NF and no partial dependencies on composite keys. For example, in `simulation_zone_results`, the candidate key is `(run_id, zone_id)`. `predicted_aqi` depends on both attributes, satisfying 2NF.*
> *3NF requires 2NF and NO transitive dependencies (no non-key attribute determining another non-key attribute). By keeping `zones` in a separate table rather than storing `zone_name` and `latitude` directly inside `sensor_readings`, we eliminated the transitive dependency `reading_id -> node_id -> zone_id -> zone_name`."*

### Q4: How does the composite index `idx_sensor_time (node_id, recorded_at DESC)` improve performance?
> **Answer**: *"Time-series queries almost always filter by node and a recent time window: `WHERE node_id = ? AND recorded_at > ?`. A B-Tree composite index allows MySQL to seek directly to the `node_id` slice and then perform a contiguous range scan along the sorted `recorded_at` index leaf nodes, avoiding an expensive disk scan (`type: range` instead of `type: ALL`)."*
