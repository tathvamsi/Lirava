import { proxyToBackend } from "@/lib/backend-proxy";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(`/api/documents/${encodeURIComponent(id)}/text`, { timeoutMs: 20_000 });
}
