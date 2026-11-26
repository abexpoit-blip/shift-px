import { createFileRoute } from "@tanstack/react-router";
import { handleShortenGet, handleShortenPost } from "@/lib/api-shorten.server";

export const Route = createFileRoute("/api/v1/links/shorten")({
  server: {
    handlers: {
      GET: handleShortenGet,
      POST: ({ request }) => handleShortenPost(request),
    },
  },
});
