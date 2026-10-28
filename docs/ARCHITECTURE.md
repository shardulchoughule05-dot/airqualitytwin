# AURA-Twin: Software Architecture & System Blueprint

## High-Level Architecture Diagram

```mermaid
graph TD
    subgraph "Edge / Simulation Tier"
        V1["Virtual Node: NODE-IND-01<br/>(Industrial Sector 1)"]
        V2["Virtual Node: NODE-CTR-02<br/>(Central City Square)"]
        V3["Virtual Node: NODE-GRN-03<br/>(Green Valley Residency)"]
        SIM["Asyncio Telemetry Simulator<br/>(2s interval, diurnal drift & noise)"]
        V1 --> SIM
        V2 --> SIM
        V3 --> SIM
    end

    subgraph "Database Tier (MySQL 8.0 Engine)"
        POOL["MySQL Connection Pool<br/>(Thread-safe, 10 connections)"]
        TBL_READINGS[("sensor_readings<br/>(idx_sensor_time)")]
        TBL_ALERTS[("alerts<br/>(Incident Log)")]
        TBL_SIM_RUNS[("simulation_runs")]
        TBL_SIM_ZONES[("simulation_zone_results")]
        
        TRG_VAL["TRIGGER: trg_validate_and_calc_aqi<br/>(BEFORE INSERT: CPCB formula & SIGNAL SQLSTATE)"]
        TRG_ALERT["TRIGGER: check_aqi_threshold<br/>(AFTER INSERT: AQI > 200 => alerts)"]
        
        VIEW_LATEST["VIEW: v_latest_node_status"]
        VIEW_HOURLY["VIEW: v_hourly_zone_avg"]
        SP_SUMMARY["PROCEDURE: sp_get_city_summary"]
        SP_SIM["PROCEDURE: sp_run_what_if_log<br/>(ACID Transaction: COMMIT / ROLLBACK)"]
        EVT_PURGE["EVENT: evt_purge_old_readings<br/>(Daily retention prune)"]
        
        SIM -->|INSERT| POOL
        POOL --> TRG_VAL
        TRG_VAL --> TBL_READINGS
        TBL_READINGS --> TRG_ALERT
        TRG_ALERT -->|Automated Insert| TBL_ALERTS
        
        TBL_READINGS -.-> VIEW_LATEST
        TBL_READINGS -.-> VIEW_HOURLY
        TBL_READINGS -.-> SP_SUMMARY
    end

    subgraph "Application Backend Tier (FastAPI & ML)"
        FASTAPI["FastAPI 0.110+ ASGI Engine"]
        SSE_PUB["Server-Sent Events (SSE) Bus<br/>/api/stream"]
        ROUTER_TEL["/api/summary, /api/zones, /api/readings, /api/trend, /api/alerts"]
        ROUTER_SIM["/api/simulate, /api/simulation/history"]
        ROUTER_SYS["/api/db-stats, /api/spike, /api/simulator/toggle"]
        
        ML_MODEL["Scikit-Learn RandomForest<br/>(aura_model.joblib)"]
        
        FASTAPI --> ROUTER_TEL
        FASTAPI --> ROUTER_SIM
        FASTAPI --> ROUTER_SYS
        FASTAPI --> SSE_PUB
        
        ROUTER_SIM --> ML_MODEL
        ROUTER_SIM -->|CALL| SP_SIM
        SP_SIM --> TBL_SIM_RUNS
        SP_SIM --> TBL_SIM_ZONES
        
        ROUTER_TEL --> VIEW_LATEST
        ROUTER_TEL --> SP_SUMMARY
    end

    subgraph "Frontend Client Tier (React & Vite)"
        DASH["AURA-Twin React Dashboard<br/>(Tailwind CSS + Lucide + Recharts)"]
        HEADER["Header & Live MySQL Status Badge"]
        MAP["Spatial Twin (Pune SVG Map)"]
        TREND["Real-time Recharts ComposedChart"]
        SIM_UI["What-If AI Policy Sliders"]
        FEED["Live Telemetry Table"]
        ALERTS_UI["Trigger Alerts Display"]
        HEALTH["DB Health & EXPLAIN Card"]
        ADMIN["Examiner Viva Demo Bar"]
        
        DASH --> HEADER
        DASH --> MAP
        DASH --> TREND
        DASH --> SIM_UI
        DASH --> FEED
        DASH --> ALERTS_UI
        DASH --> HEALTH
        DASH --> ADMIN
        
        SSE_PUB ==>|Real-time Push (2s)| FEED
        SSE_PUB ==>|Push Alerts| ALERTS_UI
        SSE_PUB ==>|Push Series| TREND
        ROUTER_TEL -.->|HTTP GET| DASH
        SIM_UI -->|POST /api/simulate| ROUTER_SIM
        ADMIN -->|POST /api/spike| ROUTER_SYS
    end
```

---

## Component Deep Dive

### 1. Database Tier (MySQL 8)
- **High-Performance Ingestion**: Uses InnoDB with explicit composite index `idx_sensor_time (node_id, recorded_at DESC)`.
- **Database Engine Intelligence**:
  - `trg_validate_and_calc_aqi`: Validates input values, rejects negative numbers with `SIGNAL SQLSTATE '45000'`, and applies CPCB linear breakpoint formula.
  - `check_aqi_threshold`: Automates alert creation at the engine level with zero application layer latency.
  - `sp_run_what_if_log`: Encapsulates atomic policy logging inside `START TRANSACTION ... COMMIT` with `DECLARE EXIT HANDLER FOR SQLEXCEPTION` executing `ROLLBACK`.

### 2. Backend Tier (FastAPI & Uvicorn)
- **Thread-Safe MySQL Connection Pooling**: Manages connection lifecycle with automatic recycling and error recovery.
- **Asynchronous Telemetry Stream**: Uses `sse-starlette` / FastAPI `StreamingResponse` to broadcast readings and alerts to web clients without polling overhead.
- **Machine Learning Inference**: Pre-trained Scikit-Learn `RandomForestRegressor` predicts non-linear policy feedback across heterogeneous zone types.

### 3. Frontend Tier (Vite + React)
- **Modular Component Architecture**: Decomposed from monolithic template into maintainable, single-responsibility modules.
- **Resilient Connection Handling**: The live status badge continuously audits database connectivity, shifting from green to red if the MySQL engine or API becomes unreachable.
- **Examiner Demo Panel**: Integrated buttons allow live demonstration of triggers, stream toggles, and ACID rollback during presentations.
