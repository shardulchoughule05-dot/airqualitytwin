-- ============================================================================
-- AURA-Twin: Authentication Demo Seed Data
-- Database: MySQL 8.0
-- File: auth_seed.sql
-- Note: Passwords are encrypted with standard bcrypt rounds=12 hashes.
-- Demo credentials are documented only in README.md under 'Demo credentials'.
-- ============================================================================

USE aura_twin;

-- Ensure roles exist
INSERT INTO roles (role_id, role_name, description) VALUES
    (1, 'admin', 'Superuser with full administrative and simulation rights'),
    (2, 'analyst', 'Technical analyst with simulation and query lab access'),
    (3, 'viewer', 'Read-only observer with access to real-time dashboards')
ON DUPLICATE KEY UPDATE role_name = VALUES(role_name), description = VALUES(description);

-- Seed Demo Users (Bcrypt Hashes generated via backend/app/auth_hash.py)
INSERT INTO users (username, password_hash, role_id, is_active, failed_attempts, locked_until)
VALUES
    (
        'admin',
        '$2b$12$/SLTOxupVMq53o363MEWpOge8cdU9Ivu.wtzv8DZupmvnTA9g2iq.',
        1,
        TRUE,
        0,
        NULL
    ),
    (
        'analyst',
        '$2b$12$7BIP877X2IEise8izqqi8.lJqr.9AcxFDBlfm/YPDpBHKrvTorCN2',
        2,
        TRUE,
        0,
        NULL
    ),
    (
        'viewer',
        '$2b$12$ClaoJ1eOcDS2M69r5uGhYONpAOpLROtKkeeUIBa7M1zs9glV67276',
        3,
        TRUE,
        0,
        NULL
    )
ON DUPLICATE KEY UPDATE
    password_hash = VALUES(password_hash),
    role_id = VALUES(role_id),
    is_active = VALUES(is_active);

-- Initial Audit Log entry
INSERT INTO auth_audit_log (user_id, username_attempted, action, success, ip_address)
SELECT user_id, username, 'INITIAL_ACCOUNT_SEEDED', TRUE, '127.0.0.1'
FROM users
WHERE username IN ('admin', 'analyst', 'viewer');
