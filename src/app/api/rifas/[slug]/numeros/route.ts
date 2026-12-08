import { z } from "zod";
import { availability } from "@/lib/availability";
import { numberInput, slugContract } from "@/lib/contracts";
import { handle, rateLimit, requestMeta } from "@/lib/http";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const trace = requestMeta(request.headers);
  return handle(trace.requestId, async () => {
    const slug = slugContract.parse((await params).slug);
    await rateLimit("availability", trace.ipHash, 150);
    const query = new URL(request.url).searchParams;
    const from = z.string().regex(/^\d{1,9}$/).transform(Number).pipe(numberInput)
      .optional().parse(query.get("desde") ?? undefined);
    return availability(slug, from, query.get("exacto") === "1");
  });
}
