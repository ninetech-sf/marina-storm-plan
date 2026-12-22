import { NextResponse, type NextRequest } from "next/server";
import { isLang, pickLang } from "@/i18n";

export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  if (isLang(url.pathname.split("/")[1])) return;
  url.pathname = `/${pickLang(request.headers.get("accept-language"))}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.redirect(url);
}

// Pages only: skip the API, Next.js internals and files with an extension.
export const config = { matcher: ["/((?!api/|_next|.*\\..*).*)"] };
