import "server-only";

import { NextResponse } from "next/server";

import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { ingestMarketAh } from "@/lib/blizzard/ingestAh";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request): Promise<NextResponse> {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const ahParam = url.searchParams.get("ah");
    const force = url.searchParams.get("force") === "1";
    const ahId = ahParam && Number.isFinite(Number(ahParam)) ? Number(ahParam) : DEFAULT_AH_ID;

    const result = await ingestMarketAh(ahId, { force });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return handle(request);
}

export async function GET(request: Request) {
  return handle(request);
}
