"""Autentikasi kontrol manual: password env -> token JWT (PRD §2 tidak memakai multi-user)."""
import time

import jwt

from . import config


def issue_token() -> tuple[str, int]:
    ttl = config.TOKEN_TTL_SECONDS
    payload = {"sub": "operator", "exp": int(time.time()) + ttl}
    return jwt.encode(payload, config.JWT_SECRET, algorithm="HS256"), ttl


def verify_password(password: str) -> bool:
    return bool(config.CONTROL_PASSWORD) and password == config.CONTROL_PASSWORD


def decode_token(token: str) -> bool:
    try:
        jwt.decode(token, config.JWT_SECRET, algorithms=["HS256"])
        return True
    except jwt.PyJWTError:
        return False