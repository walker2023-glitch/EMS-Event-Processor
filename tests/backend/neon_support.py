"""Disposable local identity/JWKS and S3 emulators, never hosted-service evidence."""

import json
import os
import threading
import time
from contextlib import contextmanager, nullcontext
from dataclasses import replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, urlunparse
from uuid import uuid4

import jwt
import psycopg
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from psycopg import sql

from ems_backend.config import Settings
from ems_backend.neon_gateway import NeonGateway
from scripts.migrate_neon import apply

ROOT = Path(__file__).resolve().parents[2]


@contextmanager
def database():
    dsn = os.getenv("EMS_TEST_DATABASE_URL", "")
    parsed = urlparse(dsn)
    if parsed.hostname not in {"localhost", "127.0.0.1", "postgres"}:
        raise ValueError("A disposable local PostgreSQL instance is required")
    name = "ems_neon_test_" + uuid4().hex
    with psycopg.connect(dsn, autocommit=True) as owner:
        owner.execute(sql.SQL("create database {}").format(sql.Identifier(name)))
    local = urlunparse(parsed._replace(path="/" + name))
    try:
        with psycopg.connect(local, autocommit=True) as conn:
            # Minimal managed Auth shape, explicitly a substitute, not Neon Auth.
            conn.execute("create schema neon_auth")
            conn.execute(
                'create table neon_auth."user" (id text primary key,email text unique,'
                '"emailVerified" boolean not null default false,banned boolean default false)'
            )
        assert len(apply(local)) == 3
        assert apply(local) == []
        yield local
    finally:
        with psycopg.connect(dsn, autocommit=True) as owner:
            owner.execute(sql.SQL("drop database {} with (force)").format(sql.Identifier(name)))


class Issuer:
    def __init__(self, origin):
        self.origin = origin
        self.key = Ed25519PrivateKey.generate()
        self.jwk = json.loads(jwt.algorithms.OKPAlgorithm.to_jwk(self.key.public_key()))
        self.jwk.update(kid="local-test-only", alg="EdDSA", use="sig")

    def token(self, subject, email, **overrides):
        now = int(time.time())
        return jwt.encode(
            {
                "sub": subject,
                "email": email,
                "emailVerified": True,
                "iss": self.origin,
                "aud": self.origin,
                "iat": now,
                "exp": now + 900,
                **overrides,
            },
            self.key,
            algorithm="EdDSA",
            headers={"kid": self.jwk["kid"]},
        )


@contextmanager
def services(dsn, s3_http=False):
    """Real PG and JWT crypto/JWKS HTTP; S3 is Moto (in process or HTTP)."""
    from moto import mock_aws
    from moto.server import ThreadedMotoServer

    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"keys": [issuer.jwk]}).encode())

        def log_message(self, *_args):
            pass

    auth = ThreadingHTTPServer(("127.0.0.1", 0), JWKS)
    issuer = Issuer(f"http://127.0.0.1:{auth.server_port}")
    worker = threading.Thread(target=auth.serve_forever, daemon=True)
    worker.start()
    settings = Settings(
        backend_provider="neon",
        database_url=dsn,
        neon_auth_base_url=issuer.origin + "/neondb/auth",
        neon_auth_jwks_url=issuer.origin + "/neondb/auth/.well-known/jwks.json",
        aws_access_key_id="local-test-only",
        aws_secret_access_key="local-test-only",
        aws_endpoint_url_s3="http://127.0.0.1:19000" if s3_http else "https://s3.amazonaws.com",
        aws_region="us-east-1",
        invite_redirect_url="https://frontend.example.invalid/accept",
        cors_origins=("https://frontend.example.invalid",),
    )
    server = None
    try:
        with nullcontext() if s3_http else mock_aws():
            if s3_http:
                server = ThreadedMotoServer(ip_address="127.0.0.1", port=0, verbose=False)
                server.start()
                host, port = server.get_host_and_port()
                settings = replace(settings, aws_endpoint_url_s3=f"http://{host}:{port}")
                import httpx

                httpx.post(settings.aws_endpoint_url_s3 + "/moto-api/reset").raise_for_status()
            gateway = NeonGateway(settings)
            gateway.client().create_bucket(Bucket="uploads")
            with psycopg.connect(dsn, autocommit=True) as owner:
                users = {}
                for role in ("admin", "editor", "viewer"):
                    subject, email = str(uuid4()), role + "@example.invalid"
                    owner.execute(
                        'insert into neon_auth."user"(id,email,"emailVerified") values(%s,%s,true)',
                        (subject, email),
                    )
                    owner.execute(
                        "insert into public.invitations(email,role) values(%s,%s)", (email, role)
                    )
                    token = issuer.token(subject, email)
                    gateway.rpc(token, "accept_invitation", {})
                    users[role] = token
                yield settings, gateway, users, owner, issuer
            gateway.close()
    finally:
        if server:
            server.stop()
        auth.shutdown()
        auth.server_close()
        worker.join(timeout=5)
