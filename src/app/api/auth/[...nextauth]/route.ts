import { NextRequest } from "next/server";
import { handlers } from "../../../../../auth";

function isLocalHost(val?: string | null): boolean {
  return !!val && (val.includes("localhost") || val.includes("127.0.0.1"));
}

function normalizeAuthRequest(req: NextRequest): NextRequest {
  if (process.env.NODE_ENV === "production") {
    const rawHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
    const host = rawHost?.split(",")[0].trim();

    if (host && !isLocalHost(host)) {
      // Ensure a leftover localhost env var never overrides the real production domain
      if (isLocalHost(process.env.NEXTAUTH_URL)) delete process.env.NEXTAUTH_URL;
      if (isLocalHost(process.env.AUTH_URL)) delete process.env.AUTH_URL;

      const rawProto = req.headers.get("x-forwarded-proto") || "https";
      const proto = rawProto.split(",")[0].trim();
      const realOrigin = `${proto}://${host}`;

      if (req.nextUrl.origin !== realOrigin) {
        const fixedUrl = new URL(req.nextUrl.pathname + req.nextUrl.search, realOrigin);
        return new NextRequest(fixedUrl, req);
      }
    }
  }
  return req;
}

export async function GET(req: NextRequest) {
  return handlers.GET(normalizeAuthRequest(req));
}

export async function POST(req: NextRequest) {
  return handlers.POST(normalizeAuthRequest(req));
}
