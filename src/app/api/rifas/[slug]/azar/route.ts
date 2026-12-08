import { z } from "zod";
import { randomAvailable } from "@/lib/availability";
import { maxSelection, numberInput, slugContract } from "@/lib/contracts";
import { handle, rateLimit, requestMeta } from "@/lib/http";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const trace = requestMeta(request.headers);
  return handle(trace.requestId, async () => {
    const slug = slugContract.parse((await params).slug);
    await rateLimit("random", trace.ipHash, 50);
    const query = new URL(request.url).searchParams;
    const quantity = z.coerce.number().int().min(1).max(maxSelection).parse(query.get("cantidad") ?? "1");
    const excluded = z.array(numberInput).max(maxSelection).parse(
      (query.get("excluir") ?? "").split(",").filter(Boolean).map(Number),
    );
    return { numbers: await randomAvailable(slug, quantity, excluded) };
  });
}
