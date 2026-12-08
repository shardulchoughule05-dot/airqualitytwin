"""
AURA-Twin: Authentication & Role-Based Access Control (RBAC) Module
Provides password hashing (bcrypt), JWT generation/validation, rate limiting,
security audit logging, and FastAPI authorization dependencies.
"""

import os
import time
import logging
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple, Any
from collections import defaultdict

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordBearer
from app.db import execute_query, execute_non_query, execute_procedure

logger = logging.getLogger("aura_twin.auth")

# Security Configuration from Environment Variables
JWT_SECRET = os.getenv("JWT_SECRET", "aura_twin_super_secret_jwt_key_2026_dbms_auth")
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_MINUTES = int(os.getenv("JWT_EXPIRY_MINUTES", "60"))

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# -----------------------------------------------------------------------------
# 1. In-Memory Rate Limiter for Login Endpoint
# -----------------------------------------------------------------------------
class LoginRateLimiter:
    """Sliding window rate limiter to mitigate brute-force credential stuffing."""
    def __init__(self, max_requests: int = 60, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.attempts: Dict[str, List[float]] = defaultdict(list)

    def is_rate_limited(self, client_key: str) -> bool:
        now = time.time()
        # Filter timestamps within current sliding window
        valid_attempts = [t for t in self.attempts[client_key] if now - t < self.window_seconds]
        self.attempts[client_key] = valid_attempts

        if len(valid_attempts) >= self.max_requests:
            return True

        self.attempts[client_key].append(now)
        return False

    def reset(self):
        """Clears all rate limiter tracking."""
        self.attempts.clear()

login_rate_limiter = LoginRateLimiter(max_requests=60, window_seconds=60)

# -----------------------------------------------------------------------------
# 2. Bcrypt Password Utilities
# -----------------------------------------------------------------------------
def hash_password(plain_password: str) -> str:
    """Hashes a plaintext password using bcrypt with salt rounds=12."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8")
        )
    except Exception as e:
        logger.warning(f"Bcrypt verification failed with error: {e}")
        return False

# -----------------------------------------------------------------------------
# 3. JWT Token Lifecycle
# -----------------------------------------------------------------------------
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """Generates a signed HS256 JWT access token."""
    to_encode = data.copy()
    now_utc = datetime.now(timezone.utc)
    if expires_delta:
        expire = now_utc + expires_delta
    else:
        expire = now_utc + timedelta(minutes=JWT_EXPIRY_MINUTES)

    to_encode.update({
        "exp": expire,
        "iat": now_utc,
    })
    encoded_jwt = jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return encoded_jwt

def decode_access_token(token: str) -> dict:
    """Decodes and validates a JWT token signature and expiry."""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials: invalid token signature.",
            headers={"WWW-Authenticate": "Bearer"},
        )

# -----------------------------------------------------------------------------
# 4. Security Audit Logging Helper
# -----------------------------------------------------------------------------
def log_auth_action(
    user_id: Optional[int],
    username: str,
    action: str,
    success: bool,
    ip_address: Optional[str] = None
) -> None:
    """Inserts a parameterized audit row into the auth_audit_log table."""
    try:
        sql = """
        INSERT INTO auth_audit_log (user_id, username_attempted, action, success, ip_address, created_at)
        VALUES (%s, %s, %s, %s, %s, NOW())
        """
        execute_non_query(
            sql,
            (user_id, username, action, success, ip_address or "127.0.0.1"),
            audit_name="log_auth_action"
        )
    except Exception as e:
        logger.error(f"Failed to record auth audit entry: {e}")

# -----------------------------------------------------------------------------
# 5. FastAPI Security Dependencies
# -----------------------------------------------------------------------------
async def get_current_user(
    request: Request,
    token_header: Optional[str] = Depends(oauth2_scheme),
    token_query: Optional[str] = Query(None, alias="token"),
) -> dict:
    """
    Validates token from either Authorization header (Bearer ...)
    or query parameter '?token=...' (for EventSource SSE connection).
    Fetches real-time status and role from v_user_roles.
    """
    token = token_header or token_query
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(token)
    username: Optional[str] = payload.get("sub")
    if not username:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token claims: username missing.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Query current user state and role from v_user_roles
    user_rows = execute_query(
        """
        SELECT user_id, username, role_name, is_active, locked_until
        FROM v_user_roles
        WHERE username = %s
        """,
        (username,),
        audit_name="get_current_user"
    )

    if not user_rows:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account no longer exists.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = user_rows[0]

    # Verify active account status
    if not user.get("is_active"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is deactivated. Contact an administrator.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Verify lock status
    locked_until = user.get("locked_until")
    if locked_until:
        if isinstance(locked_until, str):
            locked_dt = datetime.strptime(locked_until, "%Y-%m-%d %H:%M:%S")
        else:
            locked_dt = locked_until

        if locked_dt > datetime.now():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account is temporarily locked due to multiple failed login attempts.",
                headers={"WWW-Authenticate": "Bearer"},
            )

    return {
        "user_id": user["user_id"],
        "username": user["username"],
        "role": user["role_name"],
        "is_active": bool(user["is_active"]),
    }

def require_role(*allowed_roles: str):
    """
    Dependency factory that enforces Role-Based Access Control (RBAC).
    Raises 403 Forbidden if current user's role is not in allowed_roles.
    """
    def role_checker(current_user: dict = Depends(get_current_user)) -> dict:
        user_role = current_user.get("role")
        if user_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access forbidden: role '{user_role}' has insufficient privileges. Required: {list(allowed_roles)}.",
            )
        return current_user

    return role_checker
