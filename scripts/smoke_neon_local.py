"""Real HTTP API/JWKS/S3 smoke, real PG; local Auth/S3 emulators, NOT hosted Neon."""

import json
import socket
import threading
import time

import httpx
import uvicorn

from ems_backend.app import create_app
from ems_backend.processing import XLS, XLSX


def main():
    from tests.backend.neon_support import database, services
    from tests.backend.test_neon import test_neon_end_to_end

    for extension, mime in [("xlsx", XLSX), ("xls", XLS)]:
        with (
            database() as dsn,
            services(dsn, s3_http=True) as (settings, gateway, users, owner, _issuer),
        ):
            listener = socket.socket()
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            server = uvicorn.Server(
                uvicorn.Config(create_app(settings, gateway), log_level="warning", access_log=False)
            )
            worker = threading.Thread(
                target=server.run, kwargs={"sockets": [listener]}, daemon=True
            )
            worker.start()
            try:
                deadline = time.monotonic() + 15
                while not server.started and time.monotonic() < deadline:
                    time.sleep(0.05)
                assert server.started
                with httpx.Client(
                    base_url=f"http://127.0.0.1:{listener.getsockname()[1]}", timeout=60
                ) as client:
                    test_neon_end_to_end((client, gateway, users, owner), extension, mime)
                    original = owner.execute("select storage_path from imports").fetchone()[0]
                    anonymous = httpx.get(settings.aws_endpoint_url_s3 + "/uploads/" + original)
                    assert anonymous.status_code == 403
                    preflight = client.options(
                        "/events",
                        headers={
                            "Origin": settings.cors_origins[0],
                            "Access-Control-Request-Method": "GET",
                            "Access-Control-Request-Headers": "authorization",
                        },
                    )
                    assert (
                        preflight.headers["access-control-allow-origin"] == settings.cors_origins[0]
                    )
            finally:
                server.should_exit = True
                worker.join(timeout=15)
                listener.close()
    print(
        json.dumps(
            {
                "result": "passed",
                "transport": "real localhost API, JWKS and S3 HTTP",
                "database": "PostgreSQL with Neon migrations and runtime RLS",
                "authentication": "local signed JWT issuer and managed-user-table substitute",
                "storage": "private Moto S3 emulator; anonymous download denied",
                "formats": ["xls", "xlsx"],
                "downloaded_workbooks": 4,
                "source_hash_and_mtime": "unchanged",
                "hosted_neon": "NOT VERIFIED",
            }
        )
    )


if __name__ == "__main__":
    main()
