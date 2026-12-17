import { getSessionUser } from "@/lib/auth";
import { BACKEND_URL, backendAuthHeaders } from "@/lib/backend-client";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const afterMessageId = new URL(req.url).searchParams.get("after");
  if (!afterMessageId) return Response.json({ messages: [], error: "An after message id is required." }, { status: 400 });

  const user = await getSessionUser();
  if (!user) return Response.json({ messages: [], error: "Unauthorized" }, { status: 401 });

  try {
    const url = new URL(`${BACKEND_URL}/api/conversations/${encodeURIComponent(id)}/messages`);
    url.searchParams.set("after", afterMessageId);
    const res = await fetch(url, {
      headers: await backendAuthHeaders(),
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return Response.json(
        { messages: [], error: data.error || "Failed to load new messages" },
        { status: res.status },
      );
    }
    return Response.json({ messages: data.messages || [] });
  } catch {
    return Response.json({ messages: [], error: "The service is unavailable right now." }, { status: 502 });
  }
}
