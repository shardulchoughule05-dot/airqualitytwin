"""
AURA-Twin: Authentication & RBAC Test Suite
Validates token issuance, password validation, lockout thresholds,
role permissions (Viewer, Analyst, Admin), audit triggers, and bcrypt hashing integrity.
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db import get_connection
from app.auth import login_rate_limiter

client = TestClient(app)
login_rate_limiter.reset()

def get_auth_token(username: str, password: str) -> str:
    """Helper to authenticate and retrieve access token."""
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200, f"Login failed for {username}: {response.text}"
    return response.json()["access_token"]

def test_correct_login_returns_token():
    """Validates that valid credentials return a JWT token and user info."""
    response = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@123"})
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["username"] == "admin"
    assert data["user"]["role"] == "admin"

def test_wrong_password_returns_401():
    """Validates that an invalid password returns 401 Unauthorized with generic message."""
    response = client.post("/api/auth/login", json={"username": "admin", "password": "IncorrectPassword123!"})
    assert response.status_code == 401
    assert "Invalid username or password" in response.json()["detail"]

def test_missing_token_gets_401():
    """Validates that accessing protected routes without token yields 401 Unauthorized."""
    response = client.get("/api/summary")
    assert response.status_code == 401
    assert "Authentication required" in response.json()["detail"]

def test_locked_account_after_5_failures():
    """
    Validates that 5 consecutive failed attempts trigger the database procedure
    sp_register_login_attempt to lock the account.
    """
    conn = get_connection()
    cur = conn.cursor()
    # Reset lock state for test user 'analyst' first
    cur.execute("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE username = 'analyst'")
    conn.commit()
    cur.close()
    conn.close()

    # Perform 5 bad attempts
    for _ in range(5):
        resp = client.post("/api/auth/login", json={"username": "analyst", "password": "BadPassword"})
        assert resp.status_code == 401

    # Verify locked status in database
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT failed_attempts, locked_until FROM users WHERE username = 'analyst'")
    user = cur.fetchone()
    cur.close()
    conn.close()

    assert user["failed_attempts"] >= 5
    assert user["locked_until"] is not None

    # Next attempt should be rejected due to lock
    locked_resp = client.post("/api/auth/login", json={"username": "analyst", "password": "Analyst@123"})
    assert locked_resp.status_code == 401
    assert "locked" in locked_resp.json()["detail"].lower()

    # Reset lock for subsequent tests
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE username = 'analyst'")
    conn.commit()
    cur.close()
    conn.close()

def test_viewer_gets_403_on_simulate_and_spike():
    """Validates that a 'viewer' role is prohibited from running simulations or triggering spikes."""
    viewer_token = get_auth_token("viewer", "Viewer@123")
    headers = {"Authorization": f"Bearer {viewer_token}"}

    # Attempt simulation
    sim_resp = client.post(
        "/api/simulate",
        json={"traffic_reduction": 20.0, "industrial_cap": 25.0},
        headers=headers
    )
    assert sim_resp.status_code == 403
    assert "insufficient privileges" in sim_resp.json()["detail"]

    # Attempt spike trigger
    spike_resp = client.post("/api/spike/ZONE-IND-01", headers=headers)
    assert spike_resp.status_code == 403
    assert "insufficient privileges" in spike_resp.json()["detail"]

def test_analyst_gets_403_on_user_management():
    """Validates that an 'analyst' role is prohibited from administrative user management."""
    analyst_token = get_auth_token("analyst", "Analyst@123")
    headers = {"Authorization": f"Bearer {analyst_token}"}

    users_resp = client.get("/api/users", headers=headers)
    assert users_resp.status_code == 403
    assert "insufficient privileges" in users_resp.json()["detail"]

    register_resp = client.post(
        "/api/auth/register",
        json={"username": "test_intruder", "password": "Password123", "role": "viewer"},
        headers=headers
    )
    assert register_resp.status_code == 403

def test_role_change_trigger_writes_audit():
    """Validates that MySQL trigger trg_user_update_audit records an audit row upon role update."""
    admin_token = get_auth_token("admin", "Admin@123")
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Change viewer's role to analyst
    patch_resp = client.patch("/api/users/3", json={"role": "analyst"}, headers=headers)
    assert patch_resp.status_code == 200

    # Query auth_audit_log for trigger-generated row
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    cur.execute(
        """
        SELECT * FROM auth_audit_log
        WHERE user_id = 3 AND action LIKE '%ROLE_CHANGED_FROM_%'
        ORDER BY log_id DESC LIMIT 1
        """
    )
    audit_row = cur.fetchone()
    assert audit_row is not None
    assert "ROLE_CHANGED_FROM_viewer_TO_analyst" in audit_row["action"]

    # Revert role back to viewer
    client.patch("/api/users/3", json={"role": "viewer"}, headers=headers)
    cur.close()
    conn.close()

def test_passwords_in_db_are_bcrypt_hashes():
    """Validates that no plain-text passwords exist in the database."""
    conn = get_connection()
    cur = conn.cursor(dictionary=True)
    cur.execute("SELECT username, password_hash FROM users")
    users = cur.fetchall()
    cur.close()
    conn.close()

    assert len(users) >= 3
    for u in users:
        phash = u["password_hash"]
        # Standard bcrypt prefix and length (60 chars)
        assert phash.startswith("$2b$") or phash.startswith("$2a$")
        assert len(phash) == 60
        # Ensure plain demo password strings are NEVER stored
        assert phash not in ["Admin@123", "Analyst@123", "Viewer@123", "password", "root"]
