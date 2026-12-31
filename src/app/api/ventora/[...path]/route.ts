import { NextResponse, type NextRequest } from "next/server";

/**
 * Same-origin BFF proxy (5.8): browser -> /api/ventora/* -> FastAPI /api/v1/*.
 * Keeps the HttpOnly session cookie + CSRF cookie on the web origin.
 * Backend base URL comes from VENTORA_API_URL (server-only env).
 * API failures surface as errors — never a silent demo fallback.
 */
export const dynamic = "force-dynamic";

function backendBase(): string {
  return (process.env.VENTORA_API_URL ?? "http://localhost:8000").replace(/\/$/, "");
}

async function proxy(request: NextRequest, path: string[]): Promise<NextResponse> {
  const target = `${backendBase()}/api/v1/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;
  const headers = new Headers();
  for (const name of ["cookie", "content-type", "x-csrf-token", "idempotency-key", "authorization", "accept"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const method = request.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return NextResponse.json(
      {
        code: "API_UNAVAILABLE",
        message: "VENTORA API could not be reached. API mode never falls back to demo data.",
        details: {},
      },
      { status: 502 },
    );
  }
  const responseHeaders = new Headers();
  for (const name of ["content-type", "content-disposition", "cache-control", "x-request-id"]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  const setCookies =
    typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
  for (const cookie of setCookies) responseHeaders.append("set-cookie", cookie);
  const payload = await upstream.arrayBuffer();
  return new NextResponse(payload.byteLength > 0 ? payload : null, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, context: Context) {
  return proxy(request, (await context.params).path);
}
export async function POST(request: NextRequest, context: Context) {
  return proxy(request, (await context.params).path);
}
export async function PUT(request: NextRequest, context: Context) {
  return proxy(request, (await context.params).path);
}
export async function PATCH(request: NextRequest, context: Context) {
  return proxy(request, (await context.params).path);
}
export async function DELETE(request: NextRequest, context: Context) {
  return proxy(request, (await context.params).path);
}
