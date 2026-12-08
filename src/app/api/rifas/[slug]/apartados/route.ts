import { slugContract } from "@/lib/contracts";
import { handle, rateLimit, readJson, requestMeta } from "@/lib/http";
import { reserve } from "@/lib/reservations";

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const trace = requestMeta(request.headers);
  return handle(trace.requestId, async () => {
    const slug = slugContract.parse((await params).slug);
    await rateLimit("reservation", trace.ipHash, 30);
    const body = await readJson(request);
    return reserve(slug, body, request.headers.get("idempotency-key"), trace);
  }, 201);
}
