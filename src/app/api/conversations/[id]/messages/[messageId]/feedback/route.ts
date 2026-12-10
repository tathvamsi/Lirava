import { getSessionUser } from "@/lib/auth";
import { BACKEND_URL, backendAuthHeaders } from "@/lib/backend-client";

/** The lawyer's thumbs on one answer. The backend only accepts it for an answer in the signed-in user's own chat. */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string; messageId: string }> }) {
  const { id, messageId } = await params;
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });
  try {
    const res = await fetch(`${BACKEND_URL}/api/conversations/${encodeURIComponent(id)}/messages/${encodeURIComponent(messageId)}/feedback`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...(await backendAuthHeaders()) },
      body: JSON.stringify({ rating: body.rating, reason: body.reason, comment: body.comment, shareContext: body.shareContext }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({}));
    return Response.json(data, { status: res.status });
  } catch {
    return Response.json({ error: "Could not save your feedback." }, { status: 503 });
  }
}
