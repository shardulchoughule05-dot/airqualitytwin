"""
AURA-Twin: Unit & Integration Test Suite
Validates API endpoints, DB stored queries, trigger expectations, and ML simulation inference.
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.ml.model import predict_scenario

client = TestClient(app)

def get_auth_headers():
    res = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@123"})
    if res.status_code == 200:
        token = res.json()["access_token"]
        return {"Authorization": f"Bearer {token}"}
    return {}

def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "online"
    assert "AURA-Twin" in data["system"]

def test_get_city_summary():
    headers = get_auth_headers()
    response = client.get("/api/summary", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "active_virtual_nodes" in data
    assert "avg_city_aqi" in data
    assert "aqi_category" in data

def test_get_zones():
    headers = get_auth_headers()
    response = client.get("/api/zones", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    if len(data) > 0:
        first = data[0]
        assert "node_id" in first
        assert "zone_id" in first
        assert "aqi" in first
        assert "aqi_band" in first

def test_get_latest_readings():
    headers = get_auth_headers()
    response = client.get("/api/readings/latest?limit=5", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)
    assert len(data) <= 5

def test_get_alerts():
    headers = get_auth_headers()
    response = client.get("/api/alerts?limit=5", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert isinstance(data, list)

def test_get_db_stats():
    headers = get_auth_headers()
    response = client.get("/api/db-stats", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "threads_connected" in data
    assert "query_latency_ms" in data
    assert "index_status" in data
    assert data["index_status"]["index_name"] == "idx_sensor_time"

def test_ml_scenario_prediction_unit():
    mock_zones = [
        {"zone_id": "ZONE-IND-01", "zone_name": "Industrial Sector 1", "zone_type": "industrial", "node_id": "NODE-IND-01", "aqi": 215, "temperature": 24.5, "humidity": 62.0},
        {"zone_id": "ZONE-CTR-02", "zone_name": "Central City Square", "zone_type": "commercial", "node_id": "NODE-CTR-02", "aqi": 118, "temperature": 26.0, "humidity": 55.0},
        {"zone_id": "ZONE-GRN-03", "zone_name": "Green Valley Residency", "zone_type": "residential", "node_id": "NODE-GRN-03", "aqi": 48, "temperature": 23.0, "humidity": 65.0},
    ]

    result = predict_scenario(
        traffic_reduction_pct=30.0,
        industrial_cap_pct=40.0,
        zones=mock_zones
    )

    assert result["traffic_reduction_pct"] == 30.0
    assert result["industrial_cap_pct"] == 40.0
    assert result["predicted_avg_aqi"] <= result["baseline_avg_aqi"]
    assert result["improvement_pct"] >= 0.0
    assert len(result["zone_results"]) == 3

def test_trigger_spike_endpoint():
    headers = get_auth_headers()
    response = client.post("/api/spike/ZONE-IND-01", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert data["data"]["aqi"] > 200

def test_last_trigger_sql_endpoint():
    headers = get_auth_headers()
    response = client.get("/api/demo/last-trigger-sql", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "check_aqi_threshold" in data["trigger_name"]
    assert "sql_executed" in data

def test_trigger_rejects_negative_pm25():
    from app.db import get_connection
    import mysql.connector
    conn = get_connection()
    cursor = conn.cursor()
    with pytest.raises(mysql.connector.Error) as exc_info:
        cursor.execute(
            "INSERT INTO sensor_readings (node_id, pm25, pm10, no2, aqi) VALUES ('NODE-GRN-03', -15.0, 20.0, 10.0, 0)"
        )
    assert "cannot be negative" in str(exc_info.value)
    cursor.close()
    conn.close()

def test_trigger_creates_alert_on_aqi_over_200():
    from app.db import get_connection
    conn = get_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute(
        "INSERT INTO sensor_readings (node_id, pm25, pm10, no2, aqi) VALUES ('NODE-CTR-02', 130.0, 150.0, 45.0, 0)"
    )
    reading_id = cursor.lastrowid
    cursor.execute(
        "SELECT * FROM alerts WHERE reading_id = %s", (reading_id,)
    )
    alert = cursor.fetchone()
    assert alert is not None
    assert alert["aqi"] > 200
    cursor.close()
    conn.close()

def test_transaction_rollback_leaves_no_alert():
    from app.db import get_connection
    conn = get_connection()
    conn.autocommit = False
    conn.start_transaction()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute(
            "INSERT INTO sensor_readings (node_id, pm25, pm10, no2, aqi) VALUES ('NODE-CTR-02', 140.0, 160.0, 40.0, 0)"
        )
        temp_reading_id = cursor.lastrowid
        # Roll back transaction
        conn.rollback()
        
        cursor.execute("SELECT * FROM alerts WHERE reading_id = %s", (temp_reading_id,))
        alert = cursor.fetchone()
        assert alert is None
        
        cursor.execute("SELECT * FROM sensor_readings WHERE reading_id = %s", (temp_reading_id,))
        reading = cursor.fetchone()
        assert reading is None
    finally:
        conn.autocommit = True
        cursor.close()
        conn.close()

