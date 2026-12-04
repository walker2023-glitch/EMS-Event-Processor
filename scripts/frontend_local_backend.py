"""Disposable browser-test backend. Fictional cookie Auth + real PG/API/JWKS/S3 HTTP.

Not deployed, imported by api/index.py, or selectable as a production Auth mode.
Requires the local scratch PostgreSQL service. Credentials below are fictional.
"""

import secrets
from dataclasses import replace
from uuid import uuid4

import jwt
import uvicorn
from fastapi import Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from ems_backend.app import create_app
from tests.backend.neon_support import database, services

ORIGIN = "http://127.0.0.1:14173"


def main():
    with (
        database() as dsn,
        services(dsn, s3_http=True) as (settings, gateway, tokens, owner, issuer),
    ):
        settings = replace(settings, cors_origins=(ORIGIN,))
        app = create_app(settings, gateway)
        app.add_middleware(
            CORSMiddleware,
            allow_origins=[ORIGIN],
            allow_credentials=True,
            allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type", "X-Neon-Client-Info", "X-Force-Fetch"],
            expose_headers=["set-auth-jwt", "Content-Disposition"],
        )
        sessions = {}
        invited_subject = str(uuid4())
        owner.execute(
            'insert into neon_auth."user"(id,email,"emailVerified") '
            "values(%s,'invited@example.invalid',true)",
            (invited_subject,),
        )
        tokens["invited"] = issuer.token(invited_subject, "invited@example.invalid")

        @app.post("/local-test/reset")
        def reset():
            # Only the uniquely named scratch DB created above; no shared data.
            owner.execute("truncate public.imports cascade")
            owner.execute("update profiles set is_active=true")
            owner.execute("delete from invitations where email='invited@example.invalid'")
            owner.execute("delete from profiles where external_subject=%s", (invited_subject,))
            owner.execute(
                "insert into invitations(email,role) values('invited@example.invalid','editor')"
            )
            sessions.clear()
            return {"reset": True}

        @app.post("/local-test/duplicate-fixture")
        def duplicate_fixture():
            from pathlib import Path
            from tempfile import TemporaryDirectory

            from fastapi.responses import Response

            from ems_backend.processing import XLSX
            from tests.fixture_factory import setup_rows, write_rows

            rows, breaks = setup_rows()
            for row in rows:
                if len(row) > 22 and isinstance(row[22], int):
                    row[22] = None
                if len(row) > 6 and row[6] == "Second Gathering":
                    row[6] = "Example Gathering"
            with TemporaryDirectory() as folder:
                data = write_rows(Path(folder) / "duplicate.xlsx", rows, breaks).read_bytes()
            return Response(data, media_type=XLSX)

        def user_for(request):
            return sessions.get(request.cookies.get("ems_test_session"))

        @app.post("/local-auth/sign-in/email")
        async def signin(request: Request):
            body = await request.json()
            role = body.get("email", "").split("@")[0]
            if role == "unverified":
                return JSONResponse({"code": "EMAIL_NOT_VERIFIED"}, status_code=403)
            if role not in tokens or body.get("password") != "fictional-browser-password":
                return JSONResponse({"code": "INVALID_EMAIL_OR_PASSWORD"}, status_code=401)
            session = secrets.token_urlsafe(32)
            sessions[session] = role
            response = JSONResponse(
                {
                    "redirect": False,
                    "token": "opaque-local-cookie-token",
                    "user": {"id": role, "email": body["email"], "emailVerified": True},
                }
            )
            response.set_cookie("ems_test_session", session, httponly=True, samesite="lax")
            return response

        @app.post("/local-auth/send-verification-email")
        def send_verification():
            return {"status": True}

        @app.get("/local-auth/get-session")
        def get_session(request: Request):
            role = user_for(request)
            if not role:
                return JSONResponse(None)
            claims = jwt.decode(tokens[role], options={"verify_signature": False})
            token = issuer.token(claims["sub"], claims["email"])
            return JSONResponse(
                {
                    "session": {
                        "id": "fictional-session",
                        "token": "opaque-local-cookie-token",
                        "userId": claims["sub"],
                        "expiresAt": "2099-01-01T00:00:00Z",
                        "createdAt": "2026-12-03T00:00:00Z",
                        "updatedAt": "2026-12-03T00:00:00Z",
                    },
                    "user": {
                        "id": claims["sub"],
                        "email": claims["email"],
                        "name": role,
                        "emailVerified": True,
                        "createdAt": "2026-12-03T00:00:00Z",
                        "updatedAt": "2026-12-03T00:00:00Z",
                    },
                },
                headers={"set-auth-jwt": token},
            )

        @app.post("/local-auth/sign-out")
        def signout(request: Request):
            sessions.pop(request.cookies.get("ems_test_session"), None)
            response = JSONResponse({"success": True})
            response.delete_cookie("ems_test_session")
            return response

        # Only fictional accounts are exposed to this test server; no passwords or
        # DSNs/tokens are written to files or logs. All application routes are real.
        uvicorn.run(app, host="127.0.0.1", port=18100, access_log=False, log_level="warning")


if __name__ == "__main__":
    main()
