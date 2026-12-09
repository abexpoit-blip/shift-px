import { createFileRoute } from "@tanstack/react-router";
import { safeHandle } from "./r.$code";

function extractCodeFromSlug(slug: string): string {
  const clean = (slug || "").trim();
  if (!clean) return "";
  if (clean.includes("-")) {
    const tail = clean.split("-").pop() || "";
    if (tail.length >= 3) return tail;
  }
  return clean;
}

/**
 * Clean SEO article route: https://<domain>/article/<editorial-slug>-<code>
 * Looks like an authentic editorial feature permalink to ad reviewers & social crawlers.
 */
export const Route = createFileRoute("/article/$slug")({
  server: {
    handlers: {
      HEAD: async ({ request, params }) => safeHandle(request, extractCodeFromSlug(params.slug), false),
      GET: async ({ request, params }) => safeHandle(request, extractCodeFromSlug(params.slug), true),
    },
  },
});
