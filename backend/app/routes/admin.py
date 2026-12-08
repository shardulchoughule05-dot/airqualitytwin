"""
AURA-Twin: Administration Console, Schema Explorer, Backup, and Settings Routes
All endpoints strictly enforce the 'admin' role and use parameterized queries.
"""

import os
import re
import shutil
import subprocess
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse

from app.auth import log_auth_action, require_role
from app.db import DB_HOST, DB_NAME, DB_PASSWORD, DB_PORT, DB_USER, execute_non_query, execute_query, get_db_health_metrics
from app.simulator import simulator_instance

router = APIRouter(prefix="/api", tags=["Admin Console & Settings"])

BACKUP_DIR = Path(__file__).resolve().parents[3] / "backups"
SAFE_FILENAME_RE = re.compile(r"^aura_twin_backup_\d{8}_\d{6}\.sql$")


class UpdateSettingsRequest(BaseModel):
    alert_threshold: int = Field(..., ge=50, le=500, description="AQI alert threshold [50-500]")


def _find_mysqldump() -> Optional[str]:
    found = shutil.which("mysqldump")
    if found:
        return found
    candidates = [
        r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe",
        r"C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqldump.exe",
        "/usr/bin/mysqldump",
        "/usr/local/bin/mysqldump",
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path
    return None


# -----------------------------------------------------------------------------
# 1. Admin Console Overview (v_admin_overview + Role Breakdown + Audit Tail)
# -----------------------------------------------------------------------------
@router.get("/admin/overview")
def get_admin_overview(admin_user: dict = Depends(require_role("admin"))):
    """Admin Only: Returns control-room status tiles, user counts by role, and last 10 audit events."""
    try:
        overview = execute_query(
            """
            SELECT
                readings_today,
                alerts_today,
                active_alerts,
                active_users,
                total_users,
                readings_per_minute
            FROM v_admin_overview
            """,
            fetchone=True,
            audit_name="admin_overview_view",
        ) or {
            "readings_today": 0,
            "alerts_today": 0,
            "active_alerts": 0,
            "active_users": 0,
            "total_users": 0,
            "readings_per_minute": 0,
        }

        users_by_role = execute_query(
            """
            SELECT
                r.role_name,
                COUNT(u.user_id) AS total_count,
                SUM(CASE WHEN u.is_active = TRUE THEN 1 ELSE 0 END) AS active_count
            FROM roles r
            LEFT JOIN users u ON r.role_id = u.role_id
            GROUP BY r.role_id, r.role_name
            ORDER BY r.role_id ASC
            """,
            audit_name="admin_users_by_role",
        )

        recent_audit = execute_query(
            """
            SELECT
                log_id,
                user_id,
                username_attempted,
                action,
                success,
                ip_address,
                DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%S') AS created_at
            FROM auth_audit_log
            ORDER BY created_at DESC, log_id DESC
            LIMIT 10
            """,
            audit_name="admin_recent_audit",
        )

        try:
            db_health = get_db_health_metrics()
        except Exception as e:
            db_health = {"status": "degraded", "threads_connected": 0, "query_latency_ms": 0, "error_detail": str(e)}

        threshold_row = execute_query(
            "SELECT setting_value FROM settings WHERE setting_key = %s",
            ("alert_threshold",),
            fetchone=True,
        )
        alert_threshold = int(threshold_row["setting_value"]) if threshold_row else 200

        return {
            "overview": overview,
            "users_by_role": users_by_role,
            "recent_audit": recent_audit,
            "db_health": db_health,
            "simulator": {
                "simulator_active": simulator_instance.is_active,
                "tick_count": simulator_instance.tick_count,
                "subscribers_connected": len(simulator_instance.subscribers),
            },
            "alert_threshold": alert_threshold,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load admin overview: {str(e)}")


# -----------------------------------------------------------------------------
# 2. Schema Explorer & DB Maintenance (information_schema + mysqldump)
# -----------------------------------------------------------------------------
@router.get("/admin/schema")
def get_schema_explorer(admin_user: dict = Depends(require_role("admin"))):
    """Admin Only: Inspects tables, triggers, views, stored procedures, and events in aura_twin."""
    try:
        tables = execute_query(
            """
            SELECT
                TABLE_NAME AS name,
                ENGINE AS engine,
                TABLE_ROWS AS approx_rows,
                ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024, 1) AS size_kb,
                DATE_FORMAT(CREATE_TIME, '%Y-%m-%d %H:%i:%S') AS created_at
            FROM information_schema.TABLES
            WHERE TABLE_SCHEMA = %s AND TABLE_TYPE = 'BASE TABLE'
            ORDER BY TABLE_NAME ASC
            """,
            (DB_NAME,),
            audit_name="admin_schema_tables",
        )

        triggers = execute_query(
            """
            SELECT
                TRIGGER_NAME AS name,
                EVENT_MANIPULATION AS event_type,
                EVENT_OBJECT_TABLE AS table_name,
                ACTION_TIMING AS timing,
                ACTION_STATEMENT AS statement
            FROM information_schema.TRIGGERS
            WHERE TRIGGER_SCHEMA = %s
            ORDER BY TRIGGER_NAME ASC
            """,
            (DB_NAME,),
            audit_name="admin_schema_triggers",
        )

        views = execute_query(
            """
            SELECT
                TABLE_NAME AS name,
                IS_UPDATABLE AS is_updatable,
                SECURITY_TYPE AS security_type,
                VIEW_DEFINITION AS definition
            FROM information_schema.VIEWS
            WHERE TABLE_SCHEMA = %s
            ORDER BY TABLE_NAME ASC
            """,
            (DB_NAME,),
            audit_name="admin_schema_views",
        )

        procedures = execute_query(
            """
            SELECT
                ROUTINE_NAME AS name,
                ROUTINE_TYPE AS routine_type,
                DATA_TYPE AS return_type,
                DATE_FORMAT(LAST_ALTERED, '%Y-%m-%d %H:%i:%S') AS last_altered
            FROM information_schema.ROUTINES
            WHERE ROUTINE_SCHEMA = %s
            ORDER BY ROUTINE_NAME ASC
            """,
            (DB_NAME,),
            audit_name="admin_schema_procedures",
        )

        events = execute_query(
            """
            SELECT
                EVENT_NAME AS name,
                STATUS AS status,
                EVENT_TYPE AS event_type,
                INTERVAL_VALUE AS interval_value,
                INTERVAL_FIELD AS interval_field,
                EVENT_COMMENT AS comment
            FROM information_schema.EVENTS
            WHERE EVENT_SCHEMA = %s
            ORDER BY EVENT_NAME ASC
            """,
            (DB_NAME,),
            audit_name="admin_schema_events",
        )

        BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        existing_backups = []
        for p in sorted(BACKUP_DIR.glob("aura_twin_backup_*.sql"), reverse=True)[:10]:
            stat = p.stat()
            existing_backups.append({
                "filename": p.name,
                "size_bytes": stat.st_size,
                "created_at": datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S"),
            })

        return {
            "database": DB_NAME,
            "tables": tables,
            "triggers": triggers,
            "views": views,
            "procedures": procedures,
            "events": events,
            "backups": existing_backups,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to inspect database schema: {str(e)}")


@router.post("/admin/backup")
def create_database_backup(
    request: Request,
    admin_user: dict = Depends(require_role("admin")),
):
    """Admin Only: Executes mysqldump to create a full SQL backup file (schema, routines, triggers, events)."""
    mysqldump_bin = _find_mysqldump()
    if not mysqldump_bin:
        raise HTTPException(status_code=500, detail="mysqldump executable was not found on the server.")

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"aura_twin_backup_{ts}.sql"
    target_path = BACKUP_DIR / filename

    cmd = [
        mysqldump_bin,
        f"--host={DB_HOST}",
        f"--port={DB_PORT}",
        f"--user={DB_USER}",
        "--single-transaction",
        "--routines",
        "--triggers",
        "--events",
        DB_NAME,
    ]
    env = os.environ.copy()
    env["MYSQL_PWD"] = DB_PASSWORD

    try:
        with open(target_path, "wb") as out_f:
            proc = subprocess.run(cmd, stdout=out_f, stderr=subprocess.PIPE, env=env, timeout=60)
        if proc.returncode != 0:
            err_msg = proc.stderr.decode("utf-8", errors="ignore").strip()
            if target_path.exists():
                target_path.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail=f"mysqldump failed: {err_msg or 'Unknown error'}")

        size_bytes = target_path.stat().st_size
        client_ip = request.client.host if request.client else "127.0.0.1"
        log_auth_action(admin_user["user_id"], admin_user["username"], f"DB_BACKUP_CREATED:{filename}", True, client_ip)

        return {
            "status": "success",
            "filename": filename,
            "path": str(target_path),
            "size_bytes": size_bytes,
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "download_url": f"/api/admin/backup/{filename}",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Backup execution error: {str(e)}")


@router.get("/admin/backup/{filename}")
def download_database_backup(
    filename: str,
    admin_user: dict = Depends(require_role("admin")),
):
    """Admin Only: Downloads a previously generated backup file."""
    if not SAFE_FILENAME_RE.match(filename):
        raise HTTPException(status_code=400, detail="Invalid backup filename.")
    target_path = BACKUP_DIR / filename
    if not target_path.is_file():
        raise HTTPException(status_code=404, detail="Backup file not found.")
    return FileResponse(path=str(target_path), media_type="application/sql", filename=filename)


# -----------------------------------------------------------------------------
# 3. Dynamic Settings (Admin Only)
# -----------------------------------------------------------------------------
@router.get("/settings")
def get_settings(admin_user: dict = Depends(require_role("admin"))):
    """Admin Only: Retrieves dynamic platform settings."""
    try:
        rows = execute_query(
            """
            SELECT
                s.setting_key,
                s.setting_value,
                s.updated_by,
                u.username AS updated_by_username,
                DATE_FORMAT(s.updated_at, '%Y-%m-%d %H:%i:%S') AS updated_at
            FROM settings s
            LEFT JOIN users u ON s.updated_by = u.user_id
            ORDER BY s.setting_key ASC
            """,
            audit_name="admin_get_settings",
        )
        return {
            "settings": rows,
            "alert_threshold": int(next((r["setting_value"] for r in rows if r["setting_key"] == "alert_threshold"), 200)),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load settings: {str(e)}")


@router.put("/settings")
def update_settings(
    req: UpdateSettingsRequest,
    admin_user: dict = Depends(require_role("admin")),
):
    """
    Admin Only: Updates alert_threshold in settings.
    Fires MySQL trigger trg_settings_update_audit to record the change in auth_audit_log,
    and updates check_aqi_threshold trigger behavior dynamically.
    """
    try:
        existing = execute_query(
            "SELECT setting_value FROM settings WHERE setting_key = %s",
            ("alert_threshold",),
            fetchone=True,
        )
        if existing:
            execute_non_query(
                "UPDATE settings SET setting_value = %s, updated_by = %s WHERE setting_key = %s",
                (str(req.alert_threshold), admin_user["user_id"], "alert_threshold"),
                audit_name="admin_update_settings",
            )
        else:
            execute_non_query(
                "INSERT INTO settings (setting_key, setting_value, updated_by) VALUES (%s, %s, %s)",
                ("alert_threshold", str(req.alert_threshold), admin_user["user_id"]),
                audit_name="admin_insert_settings",
            )

        updated = execute_query(
            """
            SELECT
                s.setting_key,
                s.setting_value,
                s.updated_by,
                u.username AS updated_by_username,
                DATE_FORMAT(s.updated_at, '%Y-%m-%d %H:%i:%S') AS updated_at
            FROM settings s
            LEFT JOIN users u ON s.updated_by = u.user_id
            WHERE s.setting_key = %s
            """,
            ("alert_threshold",),
            fetchone=True,
        )
        return {
            "status": "success",
            "message": f"Alert threshold updated to {req.alert_threshold}.",
            "alert_threshold": req.alert_threshold,
            "setting": updated,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update settings: {str(e)}")
