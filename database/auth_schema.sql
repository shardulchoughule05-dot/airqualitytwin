-- ============================================================================
-- AURA-Twin: Authentication & Role-Based Access Control (RBAC) Schema
-- Database: MySQL 8.0
-- File: auth_schema.sql
-- ============================================================================

USE aura_twin;

-- ----------------------------------------------------------------------------
-- 1. Table: roles
-- Defines user authorization tiers: admin, analyst, viewer
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
    role_id INT AUTO_INCREMENT NOT NULL,
    role_name VARCHAR(50) NOT NULL,
    description VARCHAR(255) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_roles PRIMARY KEY (role_id),
    CONSTRAINT uk_roles_name UNIQUE (role_name)
) ENGINE=InnoDB;

-- Pre-populate default roles
INSERT INTO roles (role_name, description) VALUES
    ('admin', 'Superuser: full access including simulations, spike triggers, user management, and audit logs'),
    ('analyst', 'Technical user: view telemetry, run simulations, access query/index labs, and acknowledge alerts'),
    ('viewer', 'Read-only observer: view real-time telemetry, spatial map, and historical trends')
ON DUPLICATE KEY UPDATE description = VALUES(description);

-- ----------------------------------------------------------------------------
-- 2. Table: users
-- Core credentials with bcrypt hashes, status flags, and lockout timers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT NOT NULL,
    username VARCHAR(50) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role_id INT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    failed_attempts INT NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login DATETIME NULL,
    CONSTRAINT pk_users PRIMARY KEY (user_id),
    CONSTRAINT uk_users_username UNIQUE (username),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id)
        REFERENCES roles(role_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE INDEX idx_users_role ON users (role_id);
CREATE INDEX idx_users_active ON users (is_active);

-- ----------------------------------------------------------------------------
-- 3. Table: auth_audit_log
-- Audit trail of all security actions, authentication events, and role updates
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS auth_audit_log (
    log_id BIGINT AUTO_INCREMENT NOT NULL,
    user_id INT NULL,
    username_attempted VARCHAR(50) NOT NULL,
    action VARCHAR(100) NOT NULL,
    success BOOLEAN NOT NULL,
    ip_address VARCHAR(45) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_auth_audit_log PRIMARY KEY (log_id),
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE INDEX idx_audit_user_time ON auth_audit_log (user_id, created_at DESC);
CREATE INDEX idx_audit_action_time ON auth_audit_log (action, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. View: v_user_roles
-- Relational projection of user identities joined with their assigned roles
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_user_roles AS
SELECT
    u.user_id,
    u.username,
    r.role_name,
    u.is_active,
    u.failed_attempts,
    u.locked_until,
    u.created_at,
    u.last_login
FROM users u
JOIN roles r ON u.role_id = r.role_id;

-- ----------------------------------------------------------------------------
-- 5. Trigger: trg_user_update_audit
-- DBMS Concept: Automated Security Audit Trigger
-- Automatically writes an audit row whenever a user's role or active status changes
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_user_update_audit;

DELIMITER $$

CREATE TRIGGER trg_user_update_audit
AFTER UPDATE ON users
FOR EACH ROW
BEGIN
    -- Audit role modifications
    IF (OLD.role_id <> NEW.role_id) THEN
        INSERT INTO auth_audit_log (
            user_id,
            username_attempted,
            action,
            success,
            ip_address,
            created_at
        )
        VALUES (
            NEW.user_id,
            NEW.username,
            CONCAT('ROLE_CHANGED_FROM_', (SELECT role_name FROM roles WHERE role_id = OLD.role_id), '_TO_', (SELECT role_name FROM roles WHERE role_id = NEW.role_id)),
            TRUE,
            'system_trigger',
            NOW()
        );
    END IF;

    -- Audit account activation / deactivation
    IF (OLD.is_active <> NEW.is_active) THEN
        INSERT INTO auth_audit_log (
            user_id,
            username_attempted,
            action,
            success,
            ip_address,
            created_at
        )
        VALUES (
            NEW.user_id,
            NEW.username,
            IF(NEW.is_active, 'USER_ACTIVATED', 'USER_DEACTIVATED'),
            TRUE,
            'system_trigger',
            NOW()
        );
    END IF;
END$$

DELIMITER ;

-- ----------------------------------------------------------------------------
-- 6. Stored Procedure: sp_register_login_attempt
-- DBMS Concept: ACID Transactional Security Procedure
-- Manages failed login attempts, automatically locking accounts for 15 minutes
-- upon 5 consecutive failures, and resetting on successful authentication.
-- ----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_register_login_attempt;

DELIMITER $$

CREATE PROCEDURE sp_register_login_attempt(
    IN p_username VARCHAR(50),
    IN p_success BOOLEAN,
    OUT p_status VARCHAR(50),
    OUT p_locked_until DATETIME
)
proc: BEGIN
    DECLARE v_user_id INT;
    DECLARE v_failed INT DEFAULT 0;
    DECLARE v_locked DATETIME;

    -- Exception Handler: Rollback on any internal failure
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        SET p_status = 'ERROR';
        SET p_locked_until = NULL;
        RESIGNAL;
    END;

    START TRANSACTION;

    SELECT user_id, failed_attempts, locked_until
    INTO v_user_id, v_failed, v_locked
    FROM users
    WHERE username = p_username
    FOR UPDATE;

    IF v_user_id IS NULL THEN
        ROLLBACK;
        SET p_status = 'USER_NOT_FOUND';
        SET p_locked_until = NULL;
        LEAVE proc;
    END IF;

    IF p_success THEN
        UPDATE users
        SET failed_attempts = 0,
            locked_until = NULL,
            last_login = NOW()
        WHERE user_id = v_user_id;

        SET p_status = 'SUCCESS';
        SET p_locked_until = NULL;
    ELSE
        SET v_failed = v_failed + 1;
        IF v_failed >= 5 THEN
            SET v_locked = DATE_ADD(NOW(), INTERVAL 15 MINUTE);
            UPDATE users
            SET failed_attempts = v_failed,
                locked_until = v_locked
            WHERE user_id = v_user_id;
            SET p_status = 'LOCKED';
            SET p_locked_until = v_locked;
        ELSE
            UPDATE users
            SET failed_attempts = v_failed
            WHERE user_id = v_user_id;
            SET p_status = 'FAILED';
            SET p_locked_until = NULL;
        END IF;
    END IF;

    COMMIT;
END$$

DELIMITER ;
