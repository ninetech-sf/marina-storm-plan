import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "./proxy";

const open = (path: string) => proxy(new NextRequest(`https://holdfast.test${path}`));
const policy = (path: string) => open(path)?.headers.get("content-security-policy") ?? "";
const scripts = (csp: string) => csp.split("; ").find((d) => d.startsWith("script-src"));

it("runs only the scripts that carry this visit's nonce", () => {
  const [one, two] = [policy("/en"), policy("/en/p/abc")];
  expect(scripts(one)).toMatch(/^script-src 'self' 'nonce-[A-Za-z0-9+/=]{20,}'$/);
  expect(scripts(one)).not.toBe(scripts(two));
});

it("tells Next.js the same nonce, so its own scripts run", () => {
  expect(open("/en")?.headers.get("x-middleware-request-content-security-policy")).toBeTruthy();
  const page = open("/en")!;
  expect(page.headers.get("x-middleware-request-content-security-policy")).toBe(page.headers.get("content-security-policy"));
});

it("still sends a page without a language to the visitor's", () => {
  const page = proxy(new NextRequest("https://holdfast.test/marina", { headers: { "accept-language": "es" } }));
  expect(page.headers.get("location")).toBe("https://holdfast.test/es/marina");
});
