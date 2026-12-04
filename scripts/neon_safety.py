"""Shared non-sensitive error type for the manual setup runner and hosted smoke."""


class SetupFailure(Exception):
    """A static author-written diagnostic, never raw provider or SQL error text."""


# Only these static diagnostics may reach Actions logs or summaries.
SAFE_DIAGNOSTICS = frozenset(
    {
        "anonymous-bucket-list-not-denied",
        "anonymous-object-download-not-denied",
        "branch-list-pagination-incomplete",
        "branch-object-storage-unavailable",
        "bucket-list-unavailable",
        "connection-uri-does-not-match-development",
        "development-branch-missing-or-ambiguous",
        "development-database-missing",
        "development-write-endpoint-missing-or-ambiguous",
        "disable-actions-debug-logging",
        "existing-smoke-invitation-needs-owner-review",
        "existing-smoke-membership-needs-owner-review",
        "hosted-api-workflow-failed",
        "hosted-approval-count-mismatch",
        "hosted-auth-account-mismatch",
        "hosted-auth-jwt-missing",
        "hosted-auth-session-failed",
        "hosted-auth-sign-in-failed",
        "hosted-cross-user-planning-not-persisted",
        "hosted-duplicate-preview-not-ambiguous",
        "hosted-duplicate-review-lost-notes",
        "hosted-duplicate-target-not-ci-owned",
        "hosted-duplicate-target-not-unique",
        "hosted-events-not-persisted",
        "hosted-import-not-idempotent",
        "hosted-import-not-ready",
        "hosted-jwks-unavailable",
        "hosted-preview-counts-mismatch",
        "hosted-source-bytes-changed",
        "hosted-workbook-format-mismatch",
        "hosted-workbooks-missing",
        "managed-auth-jwks-mismatch",
        "managed-auth-target-mismatch",
        "managed-better-auth-not-ready",
        "management-mutation-not-allowlisted",
        "manual-development-context-required",
        "missing-actions-neon-api-key-secret",
        "missing-verified-smoke-account-secrets",
        "neon-branch-resource-read-failed",
        "neon-declaration-does-not-match-reviewed-services",
        "neon-management-request-failed",
        "runner-api-did-not-start",
        "source-fixture-changed",
        "storage-credential-branch-mismatch",
        "target-not-explicitly-unprotected-nondefault-development",
        "target-not-verified",
        "unexpected-neon-service-endpoint",
        "unexpected-private-source-denial",
        "uploads-bucket-is-not-private",
        "viewer-read-private-original",
        "viewer-saw-preapproval-exports",
        "wrong-project",
    }
)
