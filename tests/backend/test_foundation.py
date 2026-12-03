import io
import zipfile

import httpx
import pytest
from fastapi.testclient import TestClient

from ems_backend.app import create_app
from ems_backend.config import Settings
from ems_backend.gateway import BackendError, SupabaseGateway
from ems_backend.processing import XLSX, validate


def test_health_openapi_and_missing_configuration():
    with TestClient(
        create_app(
            Settings(
                backend_provider="supabase",
            )
        )
    ) as client:
        assert client.get("/health").json()["configured"] is False
        schema = client.get("/openapi.json").json()
        assert "/imports/{import_id}/approve" in schema["paths"]
        assert schema["paths"]["/imports"]["post"]["security"]
        assert client.get("/events").status_code == 401
        response = client.get("/events", headers={"Authorization": "Bearer fictional"})
        assert response.status_code == 503


@pytest.mark.parametrize("url", ["http://external.example.invalid", "file:///tmp/data", "*"])
def test_configuration_rejects_unsafe_urls(url):
    with pytest.raises(ValueError):
        Settings(backend_provider="supabase", supabase_url=url)


def test_credentials_are_not_in_configuration_repr():
    assert "fictional-secret" not in repr(
        Settings(backend_provider="supabase", supabase_service_role_key="fictional-secret")
    )


def test_expansion_and_macro_workbooks_are_rejected():
    for name in ["xl/vbaProject.bin", "padding.xml"]:
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as book:
            book.writestr("xl/workbook.xml", "<workbook/>")
            book.writestr("[Content_Types].xml", "<Types/>")
            book.writestr(name, b"X" * 1000)
        with pytest.raises(BackendError):
            validate(
                stream.getvalue(),
                "test.xlsx",
                XLSX,
                Settings(backend_provider="supabase", max_uncompressed_bytes=900),
            )


def test_supabase_transport_uses_user_jwt_for_data_and_service_key_only_for_invites():
    seen = []

    def response(request):
        seen.append(request)
        return httpx.Response(200, json={"id": "fictional"}, headers={"Content-Range": "0-0/1"})

    client = httpx.Client(transport=httpx.MockTransport(response))
    gateway = SupabaseGateway(
        Settings(
            backend_provider="supabase",
            supabase_url="https://fictional.supabase.co",
            supabase_anon_key="fictional-anon",
            supabase_service_role_key="fictional-service",
        ),
        client,
    )
    gateway.user("fictional-user-jwt")
    gateway.rpc("fictional-user-jwt", "preview_import", {"p_id": "fictional"})
    gateway.put(
        "fictional-user-jwt", "fictional/source.xls", b"fictional", "application/octet-stream"
    )
    gateway.invite("test@example.invalid", "https://frontend.example.invalid/invite")
    assert [r.headers["authorization"] for r in seen] == ["Bearer fictional-user-jwt"] * 3 + [
        "Bearer fictional-service"
    ]
    assert all(r.headers["apikey"] == "fictional-anon" for r in seen)


@pytest.mark.parametrize(
    "status,body,expected",
    [
        (403, {}, 403),
        (400, {"code": "42501"}, 403),
        (400, {"code": "40001"}, 409),
        (500, {"message": "private SQL details"}, 503),
    ],
)
def test_upstream_errors_do_not_leak_details(status, body, expected):
    service = SupabaseGateway(
        Settings(
            backend_provider="supabase",
            supabase_url="https://fictional.supabase.co",
            supabase_anon_key="fictional",
        ),
        httpx.Client(
            transport=httpx.MockTransport(lambda request: httpx.Response(status, json=body))
        ),
    )
    with pytest.raises(BackendError) as error:
        service.rpc("fictional-user-jwt", "preview_import", {})
    assert error.value.status == expected
    assert "private SQL" not in str(error.value)


def test_inflated_excel_dimensions_are_bounded():
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w") as book:
        book.writestr("[Content_Types].xml", "<Types/>")
        book.writestr("xl/workbook.xml", "<workbook/>")
        book.writestr(
            "xl/worksheets/sheet1.xml",
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<dimension ref="A1:XFD1048576"/></worksheet>',
        )
    with pytest.raises(BackendError) as error:
        validate(
            stream.getvalue(),
            "large.xlsx",
            XLSX,
            Settings(
                backend_provider="supabase",
            ),
        )
    assert error.value.status == 413


def test_storage_duplicate_errors_are_understood_without_leaking_details():
    service = SupabaseGateway(
        Settings(
            backend_provider="supabase",
            supabase_url="https://fictional.supabase.co",
            supabase_anon_key="fictional",
        ),
        httpx.Client(
            transport=httpx.MockTransport(
                lambda request: httpx.Response(
                    400, json={"statusCode": "409", "message": "private path"}
                )
            )
        ),
    )
    with pytest.raises(BackendError) as error:
        service.put("fictional-token", "private/source.xlsx", b"fictional", XLSX)
    assert error.value.status == 409 and "private path" not in str(error.value)


def test_unexpected_errors_do_not_log_private_values(caplog):
    class BrokenProvider:
        def user(self, token):
            raise RuntimeError("private-source-details-never-log")

    with TestClient(
        create_app(
            Settings(
                backend_provider="supabase",
            ),
            BrokenProvider(),
        )
    ) as client:
        response = client.get("/events", headers={"Authorization": "Bearer fictional"})
        assert response.status_code == 500
        assert "private-source-details" not in response.text
    assert "private-source-details" not in caplog.text


def test_timezone_configuration_works_without_a_system_timezone_database():
    import os
    import subprocess
    import sys

    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "from ems_backend.config import Settings; from zoneinfo import ZoneInfo; "
            "print(ZoneInfo(Settings().calendar_timezone).key)",
        ],
        env={**os.environ, "PYTHONTZPATH": ""},
        check=True,
        capture_output=True,
        text=True,
    )
    assert result.stdout.strip() == "America/Denver"
