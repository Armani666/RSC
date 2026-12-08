import { z } from "zod";
import { handle, rateLimit, requestMeta } from "@/lib/http";
import { verifyReference } from "@/lib/verification";

export async function GET(request: Request) {
  const trace = requestMeta(request.headers);
  return handle(trace.requestId, async () => {
    await rateLimit("verify", trace.ipHash, 40);
    const reference = z.string().max(500).parse(new URL(request.url).searchParams.get("folio") ?? "");
    return verifyReference(reference);
  });
}
