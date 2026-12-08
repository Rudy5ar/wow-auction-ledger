import { CraftingWorkbench } from "@/components/CraftingWorkbench";
import { DEFAULT_AH_ID } from "@/lib/blizzard/client";
import { getCraftingDashboard } from "@/lib/profit/engine";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getCraftingDashboard(DEFAULT_AH_ID);
  return <CraftingWorkbench data={data} />;
}
