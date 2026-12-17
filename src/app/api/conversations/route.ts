import { proxyToBackend } from "@/lib/backend-proxy";

export async function GET(req: Request) {
  const incoming = new URL(req.url);
  const query = new URLSearchParams();
  for (const key of ["limit", "offset"]) {
    const value = incoming.searchParams.get(key);
    if (value !== null) query.set(key, value);
  }
  return proxyToBackend(`/api/conversations${query.size ? `?${query}` : ""}`, { timeoutMs: 15_000 });
}
