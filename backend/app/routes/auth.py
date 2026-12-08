"""
AURA-Twin: Authentication & Access Control Routes
Handles user login, token refresh/verification, user administration, and audit log inspection.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.db import execute_query, execute_non_query, execute_procedure
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    require_role,
    log_auth_action,
    login_rate_limiter,
)

router = APIRouter(prefix="/api", tags=["Authentication & Administration"])

# -----------------------------------------------------------------------------
# Request & Response Schemas
# -----------------------------------------------------------------------------
class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=50, description="Username")
    password: str = Field(..., min_length=1, description="Account password")

class RegisterUserRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, description="Minimum 6 characters")
    role: str = Field("viewer", description="One of: admin, analyst, viewer")

class UpdateUserRequest(BaseModel):
    role: Optional[str] = Field(None, description="One of: admin, analyst, viewer")
    is_active: Optional[bool] = Field(None, description="Active status toggle")

# -----------------------------------------------------------------------------
# 1. Login Endpoint
# -----------------------------------------------------------------------------
@router.post("/auth/login")
def login(req: LoginRequest, request: Request):
    """
    Authenticates a user and returns an HS256 JWT access token.
    Enforces rate-limiting, bcrypt verification, account lockout checks,
    and calls stored procedure sp_register_login_attempt.
    """
    client_ip = request.client.host if request.client else "127.0.0.1"

    # Enforce basic rate-limiting per client IP
    if login_rate_limiter.is_rate_limited(client_ip):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many login attempts. Please wait a minute before retrying."
        )

    # Parameterized query to fetch user record
    sql = """
    SELECT u.user_id, u.username, u.password_hash, u.role_id, r.role_name,
           u.is_active, u.failed_attempts, u.locked_until
    FROM users u
    JOIN roles r ON u.role_id = r.role_id
    WHERE u.username = %s
    """
    rows = execute_query(sql, (req.username,), audit_name="auth_login_lookup")

    generic_error = "Invalid username or password"

    if not rows:
        # User not found: record failure attempt in audit log
        log_auth_action(None, req.username, "LOGIN_FAILED_UNKNOWN_USER", False, client_ip)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=generic_error)

    user = rows[0]

    # Verify if account is currently deactivated
    if not user.get("is_active"):
        log_auth_action(user["user_id"], req.username, "LOGIN_FAILED_DEACTIVATED", False, client_ip)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account is deactivated. Contact an administrator.")

    # Check lockout timer
    locked_until = user.get("locked_until")
    if locked_until:
        locked_dt = datetime.strptime(locked_until, "%Y-%m-%d %H:%M:%S") if isinstance(locked_until, str) else locked_until
        if locked_dt > datetime.now():
            log_auth_action(user["user_id"], req.username, "LOGIN_FAILED_ACCOUNT_LOCKED", False, client_ip)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account is temporarily locked due to multiple failed attempts. Please try again later."
            )

    # Verify password with bcrypt
    is_valid = verify_password(req.password, user["password_hash"])

    if not is_valid:
        # Register failure in MySQL via stored procedure sp_register_login_attempt
        execute_procedure("sp_register_login_attempt", [req.username, False, "", None])
        log_auth_action(user["user_id"], req.username, "LOGIN_FAILED_BAD_PASSWORD", False, client_ip)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=generic_error)

    # Success: register successful attempt via stored procedure (resets failed attempts)
    execute_procedure("sp_register_login_attempt", [req.username, True, "", None])
    log_auth_action(user["user_id"], req.username, "LOGIN_SUCCESS", True, client_ip)

    # Generate JWT Token
    token = create_access_token(data={
        "sub": user["username"],
        "user_id": user["user_id"],
        "role": user["role_name"],
    })

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "user_id": user["user_id"],
            "username": user["username"],
            "role": user["role_name"],
            "is_active": bool(user["is_active"]),
        }
    }

# -----------------------------------------------------------------------------
# 2. Current User Profile
# -----------------------------------------------------------------------------
@router.get("/auth/me")
def get_me(current_user: dict = Depends(get_current_user)):
    """Returns the authenticated user's profile and active permissions."""
    return current_user

# -----------------------------------------------------------------------------
# 3. Logout Endpoint
# -----------------------------------------------------------------------------
@router.post("/auth/logout")
def logout(request: Request, current_user: dict = Depends(get_current_user)):
    """
    Logs out the user and records the event in auth_audit_log.
    Client drops the JWT token from storage.
    """
    client_ip = request.client.host if request.client else "127.0.0.1"
    log_auth_action(current_user["user_id"], current_user["username"], "USER_LOGOUT", True, client_ip)
    return {"status": "success", "message": "Successfully logged out."}

# -----------------------------------------------------------------------------
# 4. User Registration (Admin Only)
# -----------------------------------------------------------------------------
@router.post("/auth/register")
def register_user(
    req: RegisterUserRequest,
    request: Request,
    admin_user: dict = Depends(require_role("admin"))
):
    """
    Admin-only: Registers a new user with an encrypted bcrypt hash.
    """
    client_ip = request.client.host if request.client else "127.0.0.1"
    role_rows = execute_query("SELECT role_id FROM roles WHERE role_name = %s", (req.role.lower(),))
    if not role_rows:
        raise HTTPException(status_code=400, detail=f"Invalid role '{req.role}'. Must be admin, analyst, or viewer.")

    role_id = role_rows[0]["role_id"]

    # Check username collision
    existing = execute_query("SELECT user_id FROM users WHERE username = %s", (req.username,))
    if existing:
        raise HTTPException(status_code=400, detail=f"Username '{req.username}' is already taken.")

    # Encrypt with bcrypt
    hashed = hash_password(req.password)

    new_user_id = execute_non_query(
        """
        INSERT INTO users (username, password_hash, role_id, is_active, failed_attempts)
        VALUES (%s, %s, %s, TRUE, 0)
        """,
        (req.username, hashed, role_id),
        audit_name="admin_register_user"
    )

    log_auth_action(
        admin_user["user_id"],
        admin_user["username"],
        f"USER_CREATED:{req.username}:{req.role}",
        True,
        client_ip
    )

    return {
        "status": "success",
        "message": f"User '{req.username}' created successfully.",
        "user": {
            "user_id": new_user_id,
            "username": req.username,
            "role": req.role.lower(),
            "is_active": True,
        }
    }

# -----------------------------------------------------------------------------
# 5. User List & Management (Admin Only)
# -----------------------------------------------------------------------------
@router.get("/users")
def list_users(admin_user: dict = Depends(require_role("admin"))):
    """Admin-only: Lists all users joined with roles from v_user_roles."""
    sql = """
    SELECT user_id, username, role_name, is_active, failed_attempts,
           locked_until, created_at, last_login
    FROM v_user_roles
    ORDER BY user_id ASC
    """
    users = execute_query(sql, audit_name="admin_list_users")
    return users

@router.patch("/users/{target_user_id}")
def update_user(
    target_user_id: int,
    req: UpdateUserRequest,
    request: Request,
    admin_user: dict = Depends(require_role("admin"))
):
    """
    Admin-only: Updates a user's role or active status.
    The database trigger trg_user_update_audit automatically records role changes
    and activations into auth_audit_log.
    """
    client_ip = request.client.host if request.client else "127.0.0.1"

    # Fetch existing user
    user_rows = execute_query("SELECT user_id, username, role_id, is_active FROM users WHERE user_id = %s", (target_user_id,))
    if not user_rows:
        raise HTTPException(status_code=404, detail="User not found.")

    curr_user = user_rows[0]

    if req.role is not None:
        role_rows = execute_query("SELECT role_id FROM roles WHERE role_name = %s", (req.role.lower(),))
        if not role_rows:
            raise HTTPException(status_code=400, detail=f"Invalid role '{req.role}'.")
        new_role_id = role_rows[0]["role_id"]
        execute_non_query(
            "UPDATE users SET role_id = %s WHERE user_id = %s",
            (new_role_id, target_user_id),
            audit_name="admin_update_user_role"
        )

    if req.is_active is not None:
        execute_non_query(
            "UPDATE users SET is_active = %s WHERE user_id = %s",
            (req.is_active, target_user_id),
            audit_name="admin_update_user_active"
        )

    log_auth_action(
        admin_user["user_id"],
        admin_user["username"],
        f"ADMIN_UPDATED_USER:{curr_user['username']}",
        True,
        client_ip
    )

    # Return updated user from view
    updated = execute_query("SELECT * FROM v_user_roles WHERE user_id = %s", (target_user_id,))
    return {"status": "success", "user": updated[0] if updated else None}

# -----------------------------------------------------------------------------
# 6. Audit Log Inspection (Admin Only)
# -----------------------------------------------------------------------------
@router.get("/audit-log")
def get_audit_log(
    username: Optional[str] = Query(None, description="Filter by attempted username"),
    action: Optional[str] = Query(None, description="Filter by action substring"),
    search: Optional[str] = Query(None, description="Search username, action, or IP"),
    success: Optional[bool] = Query(None, description="Filter by success boolean"),
    limit: int = Query(50, ge=1, le=500),
    admin_user: dict = Depends(require_role("admin"))
):
    """
    Admin-only: Retrieves security audit entries from auth_audit_log with optional filters.
    """
    conditions = ["1=1"]
    params: List[Any] = []

    if username:
        conditions.append("username_attempted LIKE %s")
        params.append(f"%{username}%")

    if action:
        conditions.append("action LIKE %s")
        params.append(f"%{action}%")

    if search:
        conditions.append("(username_attempted LIKE %s OR action LIKE %s OR ip_address LIKE %s)")
        like = f"%{search}%"
        params.extend([like, like, like])

    if success is not None:
        conditions.append("success = %s")
        params.append(success)

    sql = f"""
    SELECT log_id, user_id, username_attempted, action, success, ip_address,
           DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%S') AS created_at
    FROM auth_audit_log
    WHERE {" AND ".join(conditions)}
    ORDER BY created_at DESC, log_id DESC
    LIMIT %s
    """
    params.append(limit)

    logs = execute_query(sql, tuple(params), audit_name="admin_get_audit_log")
    return logs
