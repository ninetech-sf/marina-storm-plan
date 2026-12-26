import { NextResponse, type NextRequest } from "next/server";
import { isLang, pickLang } from "./i18n";

const dev = process.env.NODE_ENV === "development";
// A script that got in could still not send data anywhere but our own servers.
const csp = (nonce: string) => [
  "default-src 'self'",
  `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${process.env.AMPLIFY_BACKEND_URL ?? ""}${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (!isLang(url.pathname.split("/")[1])) {
    url.pathname = `/${pickLang(request.headers.get("accept-language"))}${url.pathname === "/" ? "" : url.pathname}`;
    return NextResponse.redirect(url);
  }
  // Next.js reads the nonce from the request and puts it on its own scripts.
  const policy = csp(Buffer.from(crypto.randomUUID()).toString("base64"));
  const headers = new Headers(request.headers);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("content-security-policy", policy);
  return response;
}

// Pages only: skip the API, Next.js internals and files with an extension.
export const config = { matcher: ["/((?!api/|_next|.*\\..*).*)"] };
