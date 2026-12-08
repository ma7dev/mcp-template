import ipaddr from "ipaddr.js";
export function serverUrl(value: unknown): string {
  if (typeof value !== "string" || value.length > 500)
    throw Error("Enter your HTTPS MCP URL.");
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(u.pathname)
  )
    throw Error(
      "Use a public HTTPS MCP endpoint path without credentials, query parameters or a custom port.",
    );
  if (
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname) ||
    /\.(localhost|local|internal|test|invalid)$/.test(u.hostname)
  )
    throw Error("Use a public DNS hostname.");
  return u.href;
}
export async function publicEndpoint(endpoint: string, request: typeof fetch) {
  const hostname = new URL(serverUrl(endpoint)).hostname;
  const results = await Promise.all(
    ["A", "AAAA"].map(async (type) => {
      const response = await request(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=${type}`,
        {
          headers: { Accept: "application/dns-json" },
          redirect: "manual",
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) throw Error("DNS lookup failed.");
      const data = (await response.json()) as {
        Status?: number;
        Answer?: { type: number; data: string }[];
      };
      if (data.Status !== 0) throw Error("DNS lookup failed.");
      return (data.Answer ?? [])
        .filter((a) => a.type === 1 || a.type === 28)
        .map((a) => a.data);
    }),
  );
  const addresses = results.flat();
  if (
    !addresses.length ||
    addresses.some(
      (a) => !ipaddr.isValid(a) || ipaddr.process(a).range() !== "unicast",
    )
  )
    throw Error("The server must resolve only to public addresses.");
}
