"""
AURA-Twin: Role-Based Access Control (RBAC), Dynamic Threshold Trigger, and New Feature Tests
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db import get_connection
from app.auth import login_rate_limiter

client = TestClient(app)


def _login(username: str, password: str) -> dict:
    login_rate_limiter.reset()
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, f"Login failed for {username}: {resp.text}"
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_viewer_allowed_endpoints():
    headers = _login("viewer", "Viewer@123")
    assert client.get("/api/summary", headers=headers).status_code == 200
    assert client.get("/api/zones", headers=headers).status_code == 200
    assert client.get("/api/alerts", headers=headers).status_code == 200
    guide = client.get("/api/aqi-guide", headers=headers)
    assert guide.status_code == 200
    assert len(guide.json()["bands"]) == 6


def test_viewer_gets_403_on_analyst_and_admin_endpoints():
    headers = _login("viewer", "Viewer@123")

    analyst_endpoints = [
        ("GET", "/api/analytics/workspace"),
        ("GET", "/api/analytics/zones"),
        ("GET", "/api/labs/queries"),
        ("POST", "/api/labs/queries/window_zone_rank/run"),
        ("GET", "/api/labs/index-compare"),
        ("GET", "/api/simulation/history"),
        ("GET", "/api/export/preview"),
        ("GET", "/api/export/readings.csv"),
        ("POST", "/api/alerts/1/acknowledge"),
        ("GET", "/api/demo/last-trigger-sql"),
    ]
    for method, url in analyst_endpoints:
        resp = client.request(method, url, headers=headers)
        assert resp.status_code == 403, f"Expected 403 for viewer on {method} {url}, got {resp.status_code}"

    admin_endpoints = [
        ("GET", "/api/admin/overview"),
        ("GET", "/api/admin/schema"),
        ("POST", "/api/admin/backup"),
        ("GET", "/api/settings"),
        ("PUT", "/api/settings"),
        ("POST", "/api/simulator/toggle"),
        ("POST", "/api/demo/acid-test"),
        ("GET", "/api/users"),
        ("GET", "/api/audit-log"),
    ]
    for method, url in admin_endpoints:
        kwargs = {"json": {"alert_threshold": 180}} if method == "PUT" else {}
        resp = client.request(method, url, headers=headers, **kwargs)
        assert resp.status_code == 403, f"Expected 403 for viewer on {method} {url}, got {resp.status_code}"


def test_analyst_allowed_and_403_on_admin_endpoints():
    headers = _login("analyst", "Analyst@123")

    # Allowed analyst endpoints
    assert client.get("/api/analytics/workspace", headers=headers).status_code == 200
    assert client.get("/api/analytics/zones", headers=headers).status_code == 200
    assert client.get("/api/labs/queries", headers=headers).status_code == 200
    lab_run = client.post("/api/labs/queries/window_zone_rank/run", headers=headers)
    assert lab_run.status_code == 200
    assert "rows" in lab_run.json()
    assert client.post("/api/labs/queries/nonexistent_query/run", headers=headers).status_code == 404
    assert client.get("/api/labs/index-compare", headers=headers).status_code == 200
    csv_resp = client.get("/api/export/readings.csv", headers=headers)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]

    # Forbidden admin endpoints
    admin_endpoints = [
        ("GET", "/api/admin/overview"),
        ("GET", "/api/admin/schema"),
        ("POST", "/api/admin/backup"),
        ("GET", "/api/settings"),
        ("PUT", "/api/settings"),
        ("POST", "/api/simulator/toggle"),
        ("POST", "/api/demo/acid-test"),
        ("POST", "/api/spike/ZONE-IND-01"),
        ("GET", "/api/users"),
        ("GET", "/api/audit-log"),
    ]
    for method, url in admin_endpoints:
        kwargs = {"json": {"alert_threshold": 180}} if method == "PUT" else {}
        resp = client.request(method, url, headers=headers, **kwargs)
        assert resp.status_code == 403, f"Expected 403 for analyst on {method} {url}, got {resp.status_code}"


def test_admin_overview_schema_and_settings_audit_and_trigger():
    headers = _login("admin", "Admin@123")

    assert client.get("/api/admin/overview", headers=headers).status_code == 200
    schema_resp = client.get("/api/admin/schema", headers=headers)
    assert schema_resp.status_code == 200
    assert any(t["name"] == "settings" for t in schema_resp.json()["tables"])

    # Ensure baseline threshold starts at 200
    client.put("/api/settings", json={"alert_threshold": 200}, headers=headers)

    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    inserted_reading_ids = []
    try:
        # 1. Insert reading with AQI = 175 while threshold is 200 -> NO alert should be created
        cur.execute(
            "INSERT INTO sensor_readings (node_id, pm25, pm10, no2, aqi) VALUES ('NODE-CTR-02', 75.0, 120.0, 30.0, 175)"
        )
        conn.commit()
        r1 = cur.lastrowid
        inserted_reading_ids.append(r1)

        cur.execute("SELECT * FROM alerts WHERE reading_id = %s", (r1,))
        assert cur.fetchone() is None, "No alert expected when AQI (175) <= threshold (200)"

        # 2. Lower threshold to 150 via PUT /api/settings
        put_resp = client.put("/api/settings", json={"alert_threshold": 150}, headers=headers)
        assert put_resp.status_code == 200
        assert put_resp.json()["alert_threshold"] == 150

        # 3. Verify settings change wrote an audit row in auth_audit_log
        cur.execute(
            """
            SELECT * FROM auth_audit_log
            WHERE action LIKE 'SETTING_CHANGED:alert_threshold:%->150'
            ORDER BY log_id DESC LIMIT 1
            """
        )
        audit_row = cur.fetchone()
        assert audit_row is not None, "Expected auth_audit_log row when settings.alert_threshold changed"
        assert audit_row["username_attempted"] == "admin"

        # 4. Insert reading with AQI = 175 (between new 150 and old 200) -> alert MUST be created
        cur.execute(
            "INSERT INTO sensor_readings (node_id, pm25, pm10, no2, aqi) VALUES ('NODE-CTR-02', 75.0, 120.0, 30.0, 175)"
        )
        conn.commit()
        r2 = cur.lastrowid
        inserted_reading_ids.append(r2)

        cur.execute("SELECT * FROM alerts WHERE reading_id = %s", (r2,))
        alert_row = cur.fetchone()
        assert alert_row is not None, "Alert expected when AQI (175) > lowered threshold (150)"
        assert alert_row["aqi"] == 175
    finally:
        # Restore threshold to 200 and clean up synthetic test rows
        client.put("/api/settings", json={"alert_threshold": 200}, headers=headers)
        for rid in inserted_reading_ids:
            cur.execute("DELETE FROM alerts WHERE reading_id = %s", (rid,))
            cur.execute("DELETE FROM sensor_readings WHERE reading_id = %s", (rid,))
        conn.commit()
        cur.close()
        conn.close()
