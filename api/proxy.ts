import type { IncomingMessage, ServerResponse } from "http";

function isDisallowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local")
  ) {
    return true;
  }
  // プライベートIPv4レンジの簡易ブロック
  const ipv4 = lower.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
  }
  return false;
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[]> },
  res: ServerResponse,
): Promise<void> {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const rawUrl = new URL(req.url ?? "/", "http://localhost").searchParams.get("url");
  if (!rawUrl) {
    res.statusCode = 400;
    res.end("Missing 'url' query parameter");
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    res.statusCode = 400;
    res.end("Invalid URL");
    return;
  }

  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || isDisallowedHost(parsed.hostname)) {
    res.statusCode = 403;
    res.end("Disallowed URL protocol or host");
    return;
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      headers: {
        "User-Agent": "BeReal-Dual-Exporter/1.0",
      },
    });

    if (!upstream.ok) {
      res.statusCode = upstream.status;
      res.end(`Upstream error: ${upstream.status}`);
      return;
    }

    const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
    if (!contentType.startsWith("image/")) {
      res.statusCode = 415;
      res.end("Target URL is not an image");
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.statusCode = 200;
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.end(buf);
  } catch (err) {
    res.statusCode = 502;
    res.end(`Proxy fetch failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}
