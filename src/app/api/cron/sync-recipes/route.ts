import "server-only";

import { NextResponse } from "next/server";

import { CRAFTING_PROFESSIONS } from "@/lib/blizzard/client";
import { syncItemUseConversions, syncProfessionCatalog } from "@/lib/blizzard/syncRecipes";
import { syncRecipeSkillLevels } from "@/lib/blizzard/syncRecipeSkills";
import { isAuthorizedCronRequest } from "@/lib/cronAuth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse> {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    if (url.searchParams.get("skills") === "1") {
      const skills = await syncRecipeSkillLevels();
      return NextResponse.json({ ok: true, skills });
    }
    if (url.searchParams.get("itemUse") === "1") {
      const itemUse = await syncItemUseConversions();
      return NextResponse.json({ ok: true, results: [itemUse] });
    }
    const profParam = url.searchParams.get("profession");

    if (profParam) {
      const profId = Number.parseInt(profParam, 10);
      const res = await syncProfessionCatalog(profId);
      return NextResponse.json({ ok: true, results: [res] });
    }

    // Default: sync consumable professions + Mining (smelting) + DB2 item-use conversions.
    const defaultIds = [171, 185, 333, 202, 129, 186];
    const results = [];
    for (const id of defaultIds) {
      if (CRAFTING_PROFESSIONS.some((p) => p.id === id)) {
        results.push(await syncProfessionCatalog(id));
      }
    }
    results.push(await syncItemUseConversions());
    return NextResponse.json({ ok: true, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
