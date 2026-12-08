"""
AURA-Twin: Password Hashing Utility
Generates bcrypt password hashes and verifies passwords.
"""

import bcrypt

def hash_password(plain_password: str) -> str:
    """Hashes a plaintext password using bcrypt with salt rounds=12."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plaintext password against a bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8")
        )
    except Exception:
        return False

if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        pwd = sys.argv[1]
        print(f"Password: {pwd}")
        print(f"Bcrypt Hash: {hash_password(pwd)}")
    else:
        for user, pwd in [("admin", "Admin@123"), ("analyst", "Analyst@123"), ("viewer", "Viewer@123")]:
            h = hash_password(pwd)
            print(f"'{user}': '{h}' (verified: {verify_password(pwd, h)})")
