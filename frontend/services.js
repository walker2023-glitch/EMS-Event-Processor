import { createAuthClient } from "@neon/auth";
import { BetterAuthVanillaAdapter } from "@neon/auth/vanilla/adapters";

export class ApiError extends Error {
  constructor(status, message, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}
function publicURL(value, optional = false) {
  if (!value && optional) return "";
  if (!value)
    throw new ApiError(
      503,
      "Employee sign-in is not configured. Contact your administrator.",
    );
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
  ) {
    throw new ApiError(503, "The public service configuration is invalid.");
  }
  return url.href.replace(/\/$/, "");
}
let configError;
export const publicConfig = {};
try {
  publicConfig.apiURL = publicURL(__EMS_CONFIG__.apiURL, true);
  publicConfig.authURL = publicURL(__EMS_CONFIG__.authURL);
} catch (error) {
  configError =
    error instanceof ApiError
      ? error
      : new ApiError(503, "The public service configuration is invalid.");
}
const client = !configError
  ? createAuthClient(publicConfig.authURL, {
      adapter: BetterAuthVanillaAdapter({
        fetchOptions: { credentials: "include" },
      }),
      allowAnonymous: false,
    })
  : null;

export const auth = {
  configured() {
    if (configError) throw configError;
  },
  async session(force = false) {
    this.configured();
    try {
      const result = await client.getSession(
        force
          ? { fetchOptions: { headers: { "X-Force-Fetch": "true" } } }
          : undefined,
      );
      if (result.error)
        throw new ApiError(
          result.error.status || 503,
          "Your session could not be verified. Please sign in again.",
        );
      return result.data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, "Employee sign-in is temporarily unavailable.");
    }
  },
  async token(force = false) {
    const data = await this.session(force);
    const token = data?.session?.token;
    if (!token) throw new ApiError(401, "Sign in to your employee account.");
    if (token.split(".").length !== 3)
      throw new ApiError(
        503,
        "The sign-in service did not provide an API access token. Contact your administrator.",
      );
    return token;
  },
  async action(method, body = {}) {
    this.configured();
    const methods = {
      signin: () => client.signIn.email(body),
      signup: () => client.signUp.email(body),
      signout: () => client.signOut(),
      verify: () => client.sendVerificationEmail(body),
      reset: () => client.requestPasswordReset(body),
      newpassword: () => client.resetPassword(body),
    };
    try {
      const result = await methods[method]();
      if (result.error) {
        const code = result.error.code;
        const message =
          code === "EMAIL_NOT_VERIFIED"
            ? "Verify your email before signing in. You can resend the verification email below."
            : method === "signin"
              ? "Sign-in failed. Check your email and password, or verify your email."
              : "The account request could not be completed. Check your details or contact your administrator.";
        throw new ApiError(result.error.status || 400, message, code);
      }
      return result.data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const status = error?.status || error?.statusCode;
      const originalCode =
        error?.error?.code || error?.body?.code || error?.code;
      const code = [
        "EMAIL_NOT_VERIFIED",
        "email_not_confirmed",
        "email_not_verified",
      ].includes(originalCode)
        ? "EMAIL_NOT_VERIFIED"
        : originalCode;
      if (status && status < 500)
        throw new ApiError(
          status,
          code === "EMAIL_NOT_VERIFIED"
            ? "Verify your email before signing in. You can resend the verification email below."
            : method === "signin"
              ? "Sign-in failed. Check your email and password, or verify your email."
              : "The account request could not be completed. Check your details or contact your administrator.",
          code,
        );
      throw new ApiError(503, "Employee sign-in is temporarily unavailable.");
    }
  },
};

let requestScope = new AbortController();
export const api = {
  cancel() {
    requestScope.abort();
    requestScope = new AbortController();
  },
  async request(path, options = {}, retry = true) {
    const scope = requestScope;
    const token = await auth.token(!retry);
    if (scope.signal.aborted)
      throw new ApiError(401, "Your session changed. Sign in again.");
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (options.body && !(options.body instanceof FormData))
      headers.set("Content-Type", "application/json");
    let response;
    try {
      response = await fetch(publicConfig.apiURL + path, {
        ...options,
        headers,
        signal: scope.signal,
        cache: "no-store",
        credentials: "omit",
      });
    } catch {
      throw new ApiError(
        503,
        "The planner service is unavailable. Check your connection and try again.",
      );
    }
    if (scope.signal.aborted)
      throw new ApiError(401, "Your session changed. Sign in again.");
    if (response.status === 401 && retry)
      return this.request(path, options, false);
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      const messages = {
        401: "Your session has expired. Sign in again.",
        403: "Your account does not have permission for this action. Contact an administrator if you need access.",
        404: "This record or private file is unavailable. Refresh and try again.",
        409: "The import changed or is busy. Reload its preview and review it again.",
        413: "The workbook exceeds the processing limit. Choose a smaller EMS report (up to 3 MB).",
        422: "Check the supplied fields or choose a readable .xls or .xlsx EMS workbook.",
      };
      throw new ApiError(
        response.status,
        messages[response.status] ||
          "The planner service could not complete the request. Try again.",
        body.error?.code,
      );
    }
    return response;
  },
  async json(path, options) {
    return (await this.request(path, options)).json();
  },
  async all(path) {
    const items = [];
    for (let offset = 0; offset <= 100000; offset += 100) {
      const page = await this.json(
        `${path}${path.includes("?") ? "&" : "?"}limit=100&offset=${offset}`,
      );
      items.push(...page.items);
      if (offset + page.items.length >= page.total) return items;
      if (!page.items.length)
        throw new ApiError(
          409,
          "Records changed while loading. Refresh and try again.",
        );
    }
    throw new ApiError(
      413,
      "Too many records to display. Contact your administrator.",
    );
  },
  async download(file) {
    const scope = requestScope;
    const response = await this.request(
      `/exports/${encodeURIComponent(file.id)}/download`,
    );
    const blob = await response.blob();
    if (scope.signal.aborted) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    // Strip path separators and control characters from the server filename.
    // eslint-disable-next-line no-control-regex
    link.download = file.filename.replace(/[\\/\u0000-\u001f]/g, "_");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
