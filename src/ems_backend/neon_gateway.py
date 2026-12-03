"""Neon adapter: verified Managed Better Auth JWTs, PostgreSQL and private S3.

No browser credentials or owner-role queries are accepted from API callers.
Every database operation sets its verified identity in a restricted transaction.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any
from urllib.parse import urlparse

import boto3  # type: ignore[import-untyped]
import jwt
import psycopg
from botocore.exceptions import BotoCoreError, ClientError  # type: ignore[import-untyped]
from psycopg import sql
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .config import Settings
from .gateway import JSON, BackendError

TABLES = {
    "profiles",
    "imports",
    "events",
    "resource_requests",
    "issues",
    "calendar_items",
    "export_files",
}
RPCS = {
    "accept_invitation",
    "begin_invitation",
    "revoke_invitation",
    "set_profile_role",
    "register_import",
    "claim_import",
    "fail_import",
    "finish_import",
    "preview_import",
    "approve_import",
    "update_planning",
    "resolve_issue",
    "save_calendar",
    "query_calendar",
}


class NeonIdentity:
    def __init__(self, settings: Settings, jwks: Any = None) -> None:
        self.settings = settings
        self.jwks = jwks or (
            jwt.PyJWKClient(settings.neon_auth_jwks_url, lifespan=300, timeout=10)
            if settings.neon_auth_jwks_url
            else None
        )

    def verify(self, token: str) -> JSON:
        if not self.jwks:
            raise BackendError(503, "not_configured", "Neon authentication is not configured.")
        if len(token) > 16384:
            raise BackendError(401, "unauthorized", "Invalid access token.")
        parsed = urlparse(self.settings.neon_auth_base_url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        try:
            key = self.jwks.get_signing_key_from_jwt(token).key
            claims = jwt.decode(
                token,
                key,
                algorithms=["EdDSA"],
                issuer=origin,
                audience=origin,
                options={"require": ["sub", "exp", "iat", "iss", "aud", "email", "emailVerified"]},
            )
        except jwt.PyJWKClientConnectionError:
            raise BackendError(
                503, "auth_unavailable", "The authentication service is unavailable."
            ) from None
        except jwt.PyJWTError:
            raise BackendError(401, "unauthorized", "Sign in with a valid access token.") from None
        if (
            claims.get("emailVerified") is not True
            or claims.get("banned") is True
            or not isinstance(claims.get("sub"), str)
            or not claims["sub"]
            or not isinstance(claims.get("email"), str)
            or "@" not in claims["email"]
        ):
            raise BackendError(
                401, "unconfirmed_account", "A verified employee account is required."
            )
        return dict(claims)


def database_error(exc: psycopg.Error) -> BackendError:
    code = exc.sqlstate
    if code == "28000":
        return BackendError(401, "unauthorized", "The authenticated account is unavailable.")
    if code == "42501":
        return BackendError(403, "forbidden", "Your account cannot perform this action.")
    if code == "P0002":
        return BackendError(404, "not_found", "The requested record was not found.")
    if code in {"23505", "40001", "P0001"}:
        return BackendError(409, "conflict", "Refresh the preview and review the requested change.")
    if code in {"22023", "23514", "22P02", "22007", "22008", "23503", "22003"}:
        return BackendError(422, "invalid_request", "The supplied values are invalid.")
    if isinstance(exc, psycopg.OperationalError):
        return BackendError(503, "database_unavailable", "The database is unavailable.")
    return BackendError(503, "database_failure", "The database could not complete the request.")


class NeonGateway:
    def __init__(
        self, settings: Settings, identity: NeonIdentity | None = None, storage: Any = None
    ) -> None:
        self.settings = settings
        self.identity = identity or NeonIdentity(settings)
        self.storage = storage

    def close(self) -> None:
        if self.storage is not None:
            self.storage.close()

    @contextmanager
    def connection(self, token: str) -> Iterator[tuple[Any, JSON]]:
        claims = self.identity.verify(token)
        if not self.settings.database_url:
            raise BackendError(503, "not_configured", "Neon database is not configured.")
        try:
            with psycopg.connect(
                self.settings.database_url,
                connect_timeout=10,
                prepare_threshold=None,
                row_factory=dict_row,
            ) as conn:
                conn.execute("SET LOCAL ROLE ems_runtime")
                conn.execute("SELECT set_config('statement_timeout','45000',true)")
                row = conn.execute(
                    "SELECT public.ems_authenticate(%s,%s) AS identity",
                    (claims["sub"], claims["email"]),
                ).fetchone()
                if row is None:
                    raise BackendError(401, "unauthorized", "The account is unavailable.")
                yield conn, dict(row["identity"])
        except psycopg.Error as exc:
            raise database_error(exc) from None

    def user(self, token: str) -> JSON:
        with self.connection(token) as (_, identity):
            return identity

    def rows(
        self,
        token: str,
        table: str,
        filters: list[tuple[str, str]],
        limit: int = 50,
        offset: int = 0,
    ) -> JSON:
        if table not in TABLES or not 1 <= limit <= 100 or not 0 <= offset <= 100000:
            raise BackendError(422, "invalid_request", "Invalid query.")
        predicates, arguments = [], []
        operators = {"eq": "=", "gte": ">=", "lte": "<="}
        for column, value in filters:
            operator, argument = value.split(".", 1)
            if operator not in operators:
                raise BackendError(422, "invalid_request", "Invalid filter.")
            predicates.append(
                sql.SQL("{} {} %s").format(sql.Identifier(column), sql.SQL(operators[operator]))
            )
            arguments.append(argument)
        where = sql.SQL(" AND ").join(predicates) if predicates else sql.SQL("true")
        with self.connection(token) as (conn, _):
            total = conn.execute(
                sql.SQL("SELECT count(*) AS total FROM public.{} WHERE {}").format(
                    sql.Identifier(table), where
                ),
                arguments,
            ).fetchone()["total"]
            result = conn.execute(
                sql.SQL(
                    "SELECT to_jsonb(t) AS row FROM public.{} t WHERE {} "
                    "ORDER BY created_at,id LIMIT %s OFFSET %s"
                ).format(sql.Identifier(table), where),
                [*arguments, limit, offset],
            ).fetchall()
            return {
                "items": [r["row"] for r in result],
                "total": total,
                "limit": limit,
                "offset": offset,
            }

    def rpc(self, token: str, name: str, params: JSON) -> Any:
        if name not in RPCS:
            raise BackendError(403, "forbidden", "This operation is not exposed.")
        args = sql.SQL(",").join(sql.SQL("{} => %s").format(sql.Identifier(k)) for k in params)
        values = [Jsonb(v) if isinstance(v, (dict, list)) else v for v in params.values()]
        with self.connection(token) as (conn, _):
            return conn.execute(
                sql.SQL("SELECT public.{}({}) AS result").format(sql.Identifier(name), args), values
            ).fetchone()["result"]

    def client(self) -> Any:
        if self.storage is None:
            if not all(
                (
                    self.settings.aws_endpoint_url_s3,
                    self.settings.aws_region,
                    self.settings.aws_access_key_id,
                    self.settings.aws_secret_access_key,
                )
            ):
                raise BackendError(503, "not_configured", "Private storage is not configured.")
            from botocore.config import Config  # type: ignore[import-untyped]

            self.storage = boto3.client(
                "s3",
                endpoint_url=self.settings.aws_endpoint_url_s3,
                region_name=self.settings.aws_region,
                aws_access_key_id=self.settings.aws_access_key_id,
                aws_secret_access_key=self.settings.aws_secret_access_key,
                config=Config(
                    s3={"addressing_style": "path"},
                    connect_timeout=10,
                    read_timeout=45,
                    retries={"max_attempts": 2},
                ),
            )
        return self.storage

    def put(self, token: str, path: str, content: bytes, mime: str) -> None:
        with self.connection(token) as (conn, _):
            conn.execute("SELECT public.ems_require(ARRAY['admin'])")
            identifier = path.split("/")[1] if path.startswith(("incoming/", "exports/")) else ""
            row = conn.execute(
                "SELECT id,storage_path FROM public.imports WHERE id::text=%s "
                "AND status='processing'",
                (identifier,),
            ).fetchone()
            allowed_exports = {
                f"exports/{identifier}/cleaned-events.xlsx",
                f"exports/{identifier}/issues.xlsx",
            }
            if not row or path not in {row["storage_path"], *allowed_exports}:
                raise BackendError(403, "forbidden", "This private object cannot be written.")
            try:
                self.client().put_object(
                    Bucket="uploads", Key=path, Body=content, ContentType=mime, IfNoneMatch="*"
                )
            except ClientError as exc:
                if exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode") in {409, 412}:
                    raise BackendError(
                        409, "object_exists", "The private object already exists."
                    ) from None
                raise BackendError(
                    503, "storage_failure", "Private storage is unavailable."
                ) from None
            except BotoCoreError:
                raise BackendError(
                    503, "storage_failure", "Private storage is unavailable."
                ) from None

    def get(self, token: str, path: str) -> bytes:
        with self.connection(token) as (conn, _):
            original = conn.execute(
                "SELECT 1 FROM public.imports WHERE storage_path=%s AND public.ems_role()='admin'",
                (path,),
            ).fetchone()
            export = conn.execute(
                "SELECT 1 FROM public.export_files WHERE storage_path=%s AND expires_at>now()",
                (path,),
            ).fetchone()
            staged = conn.execute(
                "SELECT 1 FROM public.imports WHERE public.ems_role()='admin' "
                "AND status='processing' AND %s IN "
                "('exports/' || id::text || '/cleaned-events.xlsx',"
                "'exports/' || id::text || '/issues.xlsx')",
                (path,),
            ).fetchone()
            if not original and not export and not staged:
                raise BackendError(404, "not_found", "The private object is not accessible.")
            try:
                body = self.client().get_object(Bucket="uploads", Key=path)["Body"]
                try:
                    return bytes(body.read())
                finally:
                    body.close()
            except ClientError:
                raise BackendError(
                    404, "not_found", "The private object is not available."
                ) from None
            except BotoCoreError:
                raise BackendError(
                    503, "storage_failure", "Private storage is unavailable."
                ) from None

    def invite(self, email: str, redirect: str) -> JSON:
        # Auth sign-up/verification is managed by Neon; EMS membership stays invite-only.
        # No unsupported Supabase-style admin invite endpoint is assumed on Better Auth.
        if not redirect:
            raise BackendError(
                503, "invitations_not_configured", "Configure the invitation callback."
            )
        return {"delivery": "admin_link", "accept_url": redirect}
