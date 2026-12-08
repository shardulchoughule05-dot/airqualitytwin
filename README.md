# AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
**A Production-Grade Full-Stack College DBMS Project**

[![MySQL 8.0](https://img.shields.io/badge/Database-MySQL%208.0-blue.svg?logo=mysql)](https://www.mysql.com/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%200.110+-009688.svg?logo=fastapi)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB.svg?logo=react)](https://react.dev/)
[![Scikit-Learn](https://img.shields.io/badge/ML-Scikit--Learn%201.4+-F7931E.svg?logo=scikit-learn)](https://scikit-learn.org/)

---

## 🌟 Executive Summary

**AURA-Twin** is a software digital twin modeling the air quality dynamics of Pune, India. Virtual IoT sensing stations deployed across industrial, commercial, and residential hubs continuously stream atmospheric pollutant telemetry (`PM2.5`, `PM10`, `NO2`, temperature, humidity, `AQI`) into a **MySQL 8.0 Relational DBMS**.

The database engine enforces active data integrity and incident dispatch via **engine triggers**, analytical views with **window functions**, **ACID-compliant stored procedures**, and automated **scheduled purge events**. A **Scikit-Learn regression model** powers What-If environmental policy simulations (e.g. traffic odd-even rules, industrial caps), and a **Vite + React dashboard** visualizes Pune's spatial twin in real time via **Server-Sent Events (SSE)**.

---

## 👥 Team and Responsibilities

| Role | Core Responsibilities | Key Artifacts |
| :--- | :--- | :--- |
| **Database Design** | Schema architecture, entity-relationship modeling, 1NF to 3NF normalization, primary/foreign key constraints, and composite B-tree indexing (`idx_sensor_time`). | `database/schema.sql`, `docs/ER_DIAGRAM.md`, `docs/NORMALIZATION.md` |
| **Database Programming** | MySQL engine triggers (`trg_validate_and_calc_aqi`, `check_aqi_threshold`), analytical views with window functions (`v_latest_node_status`, `v_hourly_zone_avg`, `v_active_alerts`), stored procedures (`sp_get_city_summary`, `sp_zone_trend`), ACID transaction procedure (`sp_run_what_if_log`), scheduled maintenance event (`evt_purge_old_readings`), and 16 annotated DBMS demo queries. | `database/triggers.sql`, `database/views.sql`, `database/procedures.sql`, `database/seed.sql`, `database/demo_queries.sql` |
| **Backend & ML** | FastAPI asynchronous backend, MySQL connection pool (`mysql-connector-python`), IoT sensor background simulator, real-time SSE stream (`/api/stream`), Scikit-Learn RandomForest regression model training & inference, REST routes, and pytest test suite. | `backend/app/main.py`, `backend/app/db.py`, `backend/app/simulator.py`, `backend/app/ml/`, `backend/app/routes/`, `backend/tests/` |
| **Frontend & Docs** | Vite + React + Tailwind CSS dashboard, Examiner / Admin demo panel, real-time telemetry feed, interactive spatial Pune twin map, policy simulator UI, Recharts trends, project documentation, and viva defense presentation script. | `frontend/src/`, `README.md`, `docs/VIVA_DEMO_SCRIPT.md`, `docs/ARCHITECTURE.md` |

---

## 📑 DBMS Features & Architecture Mapping

Every required database concept is fully implemented, verified, and mapped below:

| DBMS Feature / Concept | Implementation File | Exact Location | Description / Proof |
| :--- | :--- | :--- | :--- |
| **3NF Relational Schema** | [`database/schema.sql`](database/schema.sql) | Lines 18–140 | 7 tables properly decoupled into 3NF, eliminating update/deletion anomalies. |
| **BEFORE INSERT Trigger (Data Validation & CPCB Calculation)** | [`database/triggers.sql`](database/triggers.sql) | Lines 15–70 | `trg_validate_and_calc_aqi`: Validates inputs, rejects negative values via `SIGNAL SQLSTATE '45000'`, and applies Indian CPCB breakpoint formula. |
| **AFTER INSERT Trigger (Automated Alert Dispatch)** | [`database/triggers.sql`](database/triggers.sql) | Lines 73–101 | `check_aqi_threshold`: Fires when `NEW.aqi > 200`, automatically inserting a row into `alerts`. |
| **Composite B-Tree Index** | [`database/schema.sql`](database/schema.sql) | Line 69 | `CREATE INDEX idx_sensor_time ON sensor_readings (node_id, recorded_at DESC);` |
| **Index EXPLAIN Comparison** | [`database/demo_queries.sql`](database/demo_queries.sql) | Lines 220–260 | Query 12 (`EXPLAIN` with index: `type=range`) vs Query 13 (`IGNORE INDEX`: `type=ALL` full table scan). |
| **Window Functions in Views** | [`database/views.sql`](database/views.sql) | Lines 14–63 | `v_latest_node_status`: Uses `ROW_NUMBER() OVER (PARTITION BY node_id ORDER BY recorded_at DESC)` for fastest latest sample lookup. |
| **Temporal Aggregation View** | [`database/views.sql`](database/views.sql) | Lines 69–88 | `v_hourly_zone_avg`: Aggregates hourly pollutant trends per zone using `DATE_FORMAT`. |
| **Incident Monitoring View** | [`database/views.sql`](database/views.sql) | Lines 94–110 | `v_active_alerts`: Filters unacknowledged alerts joined with zone metadata. |
| **Stored Procedure (KPI Aggregation)** | [`database/procedures.sql`](database/procedures.sql) | Lines 21–62 | `sp_get_city_summary`: Computes active nodes, city average AQI, and critical zones count. |
| **Stored Procedure (Moving Average)** | [`database/procedures.sql`](database/procedures.sql) | Lines 69–102 | `sp_zone_trend`: Retrieves historical readings with a 3-row moving average `AVG() OVER (...)`. |
| **ACID Transaction Procedure** | [`database/procedures.sql`](database/procedures.sql) | Lines 109–180 | `sp_run_what_if_log`: Encapsulates simulation logging in `START TRANSACTION ... COMMIT` with `DECLARE EXIT HANDLER FOR SQLEXCEPTION` executing `ROLLBACK`. |
| **ACID Rollback Demonstration** | [`database/procedures.sql`](database/procedures.sql) | Lines 184–216 | `sp_demo_acid_transaction`: Proves transaction rollback upon simulated foreign key failure. |
| **Scheduled Housekeeping Event** | [`database/procedures.sql`](database/procedures.sql) | Lines 220–235 | `evt_purge_old_readings`: Daily event deleting readings older than 7 days (`NOW() - INTERVAL 7 DAY`). |
| **Diurnal 24h Seed Dataset** | [`database/seed.sql`](database/seed.sql) | Lines 15–180 | Seeds 3 zones, 3 nodes, and 72 realistic diurnal hourly records (rush-hour & night shifts). |
| **16 Advanced SQL Queries** | [`database/demo_queries.sql`](database/demo_queries.sql) | Lines 10–380 | Joins, GROUP BY / HAVING, correlated subqueries, `LAG()`, `DENSE_RANK()`, CTEs, recursive CTEs, and cursors. |

---

## 🏛️ Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    ZONES ||--|{ SENSOR_NODES : contains
    ZONES ||--o{ SIMULATION_ZONE_RESULTS : evaluated_in
    SENSOR_NODES ||--|{ SENSOR_READINGS : streams
    SENSOR_NODES ||--o{ ALERTS : triggers
    SENSOR_READINGS ||--o| ALERTS : records
    SIMULATION_RUNS ||--|{ SIMULATION_ZONE_RESULTS : produces

    ZONES {
        string zone_id PK
        string zone_name UK
        enum zone_type
        decimal latitude
        decimal longitude
        datetime created_at
    }

    SENSOR_NODES {
        string node_id PK
        string zone_id FK
        enum status
        datetime installed_at
    }

    SENSOR_READINGS {
        bigint reading_id PK
        string node_id FK
        datetime recorded_at
        decimal pm25
        decimal pm10
        decimal no2
        decimal temperature
        decimal humidity
        int aqi
    }

    ALERTS {
        bigint alert_id PK
        bigint reading_id FK
        string node_id FK
        int aqi
        enum severity
        datetime created_at
        boolean acknowledged
    }

    SIMULATION_RUNS {
        bigint run_id PK
        decimal traffic_reduction_pct
        decimal industrial_cap_pct
        int predicted_avg_aqi
        int baseline_avg_aqi
        datetime created_at
    }

    SIMULATION_ZONE_RESULTS {
        bigint result_id PK
        bigint run_id FK
        string zone_id FK
        int baseline_aqi
        int predicted_aqi
    }

    QUERY_AUDIT_LOG {
        bigint log_id PK
        string query_name
        decimal exec_time_ms
        datetime logged_at
    }
```

---

## 🤖 Machine Learning Model Metrics

The What-If AI scenario simulator uses a **RandomForestRegressor** trained on a physics-informed dataset of 6,000 atmospheric observations reflecting Pune's micro-climates.

- **Algorithm**: `RandomForestRegressor(n_estimators=100, max_depth=12, random_state=42)`
- **Artifact Path**: `backend/app/ml/aura_model.joblib`
- **Features**:
  1. `zone_type_encoded` (Industrial: 0, Commercial: 1, Residential: 2)
  2. `traffic_reduction_pct` [0% to 100%]
  3. `industrial_cap_pct` [0% to 100%]
  4. `baseline_aqi` [20 to 500]
  5. `temperature` [18°C to 36°C]
  6. `humidity` [30% to 85%]
- **Target**: Predicted AQI following policy intervention.
- **Evaluation Performance**:
  - **R² Score (Coefficient of Determination)**: **0.9912** (Explains 99.1% of atmospheric variance)
  - **Mean Absolute Error (MAE)**: **2.34 AQI points**
  - **Root Mean Squared Error (RMSE)**: **3.18 AQI points**

---

## 🚀 Getting Started (Fresh Setup)

Follow these steps to set up and run the full project on a fresh laptop.

### Prerequisites

Ensure the following software is installed on your machine:
- **MySQL Server 8.0+** (running on port `3306`)
- **Python 3.11+** (Python 3.11, 3.12, or 3.13)
- **Node.js 18+ & npm** (Node v18 or v20+ recommended)
- **Git**

---

### Step 1: Clone Repository & Configure Environment

1. Clone the repository and navigate into the root directory:
   ```bash
   git clone https://github.com/shardulchoughule05-dot/airqualitytwin.git
   cd airqualitytwin
   ```

2. Create your `.env` file from `.env.example`:
   ```bash
   # Windows PowerShell:
   Copy-Item .env.example .env

   # Linux / macOS:
   cp .env.example .env
   ```

3. Open `.env` and configure your local MySQL credentials:
   ```ini
   MYSQL_HOST=localhost
   MYSQL_PORT=3306
   MYSQL_USER=root
   MYSQL_PASSWORD=your_mysql_password
   MYSQL_DATABASE=aura_twin
   DB_POOL_SIZE=10

   BACKEND_HOST=0.0.0.0
   BACKEND_PORT=8000
   ENVIRONMENT=development

   VITE_API_BASE_URL=http://localhost:8000/api
   ```

---

### Step 2: Initialize the MySQL Database

Run the database scripts located in the `database/` folder in the **exact sequential order** below:

#### Windows PowerShell:
```powershell
$mysql = "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" # Adjust if your path differs
$pwd = "your_mysql_password"

Get-Content database/schema.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/triggers.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/views.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/procedures.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/seed.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/auth_schema.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/auth_seed.sql -Raw | & $mysql -u root "-p$pwd"
Get-Content database/platform_extensions.sql -Raw | & $mysql -u root "-p$pwd"
```

#### Linux / macOS / Bash:
```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/triggers.sql
mysql -u root -p < database/views.sql
mysql -u root -p < database/procedures.sql
mysql -u root -p < database/seed.sql
mysql -u root -p < database/auth_schema.sql
mysql -u root -p < database/auth_seed.sql
mysql -u root -p < database/platform_extensions.sql
```

> **Execution Order is Critical**:
> 1. `schema.sql` (Creates database, 3NF tables, foreign keys, indexes)
> 2. `triggers.sql` (Registers BEFORE and AFTER INSERT triggers on sensor readings)
> 3. `views.sql` (Builds window function and analytical views)
> 4. `procedures.sql` (Compiles stored procedures and scheduled event)
> 5. `seed.sql` (Populates zones, sensor nodes, and 24-hour diurnal readings)
> 6. `auth_schema.sql` (Creates RBAC `roles`, `users`, `auth_audit_log`, `v_user_roles`, and security triggers/procedures)
> 7. `auth_seed.sql` (Seeds default `admin`, `analyst`, and `viewer` accounts)
> 8. `platform_extensions.sql` (Creates `settings`, dynamic `check_aqi_threshold`, `trg_settings_update_audit`, `v_admin_overview`, and `sp_export_readings`)

---

### Step 3: Setup & Start Backend (FastAPI + ML)

1. Open a new terminal in the `backend/` directory:
   ```bash
   cd backend
   ```

2. Create and activate a Python virtual environment:
   ```bash
   # Create virtual environment:
   python -m venv venv

   # Activate on Windows PowerShell:
   .\venv\Scripts\Activate.ps1
   # (If execution policy error occurs: Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass)

   # Activate on Linux / macOS:
   source venv/bin/activate
   ```

3. Install required Python packages:
   ```bash
   pip install -r requirements.txt
   ```

4. Train / verify the Scikit-Learn regression model:
   ```bash
   python -m app.ml.train_model
   ```

5. Launch the FastAPI backend server:
   ```bash
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```

The backend starts the virtual sensor simulator (streaming readings every 2s) and warms up the MySQL connection pool.

---

### Step 4: Setup & Start Frontend (Vite + React)

1. Open another terminal in the `frontend/` directory:
   ```bash
   cd frontend
   ```

2. Install npm packages:
   ```bash
   npm install
   ```

3. Launch the Vite development server:
   ```bash
   npm run dev
   ```

---

### Step 5: URLs to Open

- **Frontend React Dashboard**: [http://127.0.0.1:5173/](http://127.0.0.1:5173/)
- **Backend Interactive API Docs (Swagger UI)**: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- **Alternative ReDoc API Documentation**: [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc)

---

## 🧪 Running Automated Tests

Run the complete test suite using `pytest` from the project root or `backend/` folder:

```bash
# From project root:
# Windows PowerShell:
$env:PYTHONPATH = "backend"; python -m pytest backend/tests/test_api.py -v

# Linux / macOS:
PYTHONPATH=backend pytest backend/tests/test_api.py -v
```

The test suite validates:
- System health and connection pool initialization
- City summary and zone analytics endpoints
- Real-time telemetry feed and alerts endpoints
- Database health statistics & `idx_sensor_time` B-tree index verification
- Machine learning regression inference
- **Trigger 1**: Negative PM2.5 rejection (`SQLSTATE '45000'`)
- **Trigger 2**: AQI > 200 threshold breach alert generation
- **ACID Atomicity**: Transaction rollback leaves no orphaned reading or trigger-generated alert

---

## 🎓 5-Minute Viva Presentation Script Summary

For oral examination and defense:
1. **0:00 - 1:00**: Introduce AURA-Twin as an IoT Digital Twin streaming telemetry into a 3NF normalized MySQL database.
2. **1:00 - 2:00**: Show the **ER Diagram** and explain how 3NF avoids update anomalies when updating zones.
3. **2:00 - 3:00**: Click **"Trigger Spike (Test Alert Trigger)"** in the top Examiner panel. Show how MySQL engine trigger `check_aqi_threshold` automatically writes to `alerts` without application intervention. Click **"Last Trigger SQL"** to inspect the engine log.
4. **3:00 - 4:00**: Move the **Traffic flow reduction** and **Industrial output cap** sliders. Click **"Run AI Simulation"**. Explain how `sp_run_what_if_log` uses an explicit ACID transaction with `COMMIT` and `ROLLBACK`. Click **"ACID Rollback Demo"** to prove rollback handling.
5. **4:00 - 5:00**: Open [`database/demo_queries.sql`](database/demo_queries.sql) and show Query 5 (Moving average `AVG() OVER`), Query 6 (Spike detection `LAG()`), and Query 12/13 (`EXPLAIN` demonstrating the `idx_sensor_time` range scan).

Refer to [`docs/VIVA_DEMO_SCRIPT.md`](docs/VIVA_DEMO_SCRIPT.md) for the full word-for-word transcript and examiner Q&A answers.

---

## 🛡️ Role-Based Experiences & Page Matrix

AURA-Twin provides three distinct role experiences backed by both React Router guards and FastAPI `require_role(...)` enforcement:

| Role | Accent & Layout | Header Banner | Home Route | Accessible Pages |
| :--- | :--- | :--- | :--- | :--- |
| **Viewer** (`viewer` / `Viewer@123`) | **Emerald** · Spacious citizen cards, large text, no dense tables | `Public air quality view` | `/viewer/home` | `/viewer/home` (Citizen Home), `/viewer/zones` (Zones Map), `/viewer/health-advice` (Health Advice), `/viewer/aqi-guide` (CPCB AQI Guide), `/viewer/alerts` (Read-Only Active Alerts) |
| **Analyst** (`analyst` / `Analyst@123`) | **Cyan** · Dense analytics layout with charts, filters & tables | `Analytics workspace` | `/analyst/workspace` | `/analyst/workspace` (KPIs, Rolling Avg, Zone Comparison), `/analyst/simulator` (What-If + History & Re-run), `/analyst/analytics` (Heatmap, Worst Hour, Zone Ranking), `/analyst/labs` (Saved Read-Only SQL & Index Lab), `/analyst/alerts` (Alert Center + Acknowledge), `/analyst/export` (CSV Data Export) |
| **Admin** (`admin` / `Admin@123`) | **Amber / Violet** · Control-room layout with status tiles & action bars | `Administration console` | `/admin/console` | `/admin/console` (Overview & Audit Tail), `/admin/users` (Users & Searchable Audit Log), `/admin/labs` (Transaction & Trigger Lab), `/admin/simulator` (Stream Pause/Resume & Zone Spikes), `/admin/schema` (Schema Explorer & `mysqldump` Backup), `/admin/settings` (Dynamic `alert_threshold`) |

---

## 🎭 Multi-Role End-to-End Demo Script

1. **Viewer Experience (`viewer` / `Viewer@123`)**:
   - Sign in on the login screen; confirm redirect to `/viewer/home` with the **Emerald** sidebar and **"Public air quality view"** banner.
   - Review the spacious zone cards with plain-language health messages, open **Zones**, **Health Advice**, **AQI Guide**, and **Alerts** (confirm no Acknowledge button is shown).
   - Manually navigate to `/admin/console` in the address bar and confirm the **Access Denied** page appears. Sign out.
2. **Analyst Experience (`analyst` / `Analyst@123`)**:
   - Sign in; confirm redirect to `/analyst/workspace` with the **Cyan** sidebar and **"Analytics workspace"** banner.
   - Inspect the KPI strip, PM2.5 + AQI + rolling average chart, run a What-If scenario and compare/re-run past scenarios in **What-If Simulator**, inspect window-function rankings and hourly heatmaps in **Analytics**, execute saved queries and `EXPLAIN` benchmarks in **SQL & Index Lab**, filter/acknowledge an alert in **Alert Center**, and download a CSV in **Data Export**.
   - Manually navigate to `/admin/settings` and confirm **Access Denied**. Sign out.
3. **Admin Experience (`admin` / `Admin@123`)**:
   - Sign in; confirm redirect to `/admin/console` with the **Amber/Violet** sidebar and **"Administration console"** banner.
   - Verify live `v_admin_overview` status tiles, role counts, and last 10 audit events.
   - Open **Settings**, lower `alert_threshold` (e.g. `150`), save, then open **Simulator Control** and trigger a zone spike or inspect **Users & Audit Log** to confirm `SETTING_CHANGED:alert_threshold` was logged automatically by MySQL trigger.
   - Open **Schema & Backup**, inspect tables/triggers/views/procedures/events, and click **Create mysqldump Backup**. Restore `alert_threshold` to `200` when done.
