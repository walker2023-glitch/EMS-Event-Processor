// Validate the public allowlist before bundling; never echo invalid values.
export function readPublicConfig(environment) {
  const result = {};
  for (const [key, name] of [
    ["apiURL", "VITE_API_BASE_URL"],
    ["authURL", "VITE_NEON_AUTH_URL"],
  ]) {
    const value = environment[name] || "";
    if (!value) {
      result[key] = "";
      continue;
    }
    try {
      const url = new URL(value);
      const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !(url.protocol === "https:" || (local && url.protocol === "http:"))
      )
        throw new Error();
      result[key] = url.href.replace(/\/$/, "");
    } catch {
      throw new Error(
        `${name} must be a public HTTPS service URL (localhost HTTP is allowed), without credentials, queries or fragments.`,
      );
    }
  }
  return result;
}
