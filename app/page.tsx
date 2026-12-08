import { redirect } from "next/navigation";
import { PosDashboard } from "@/components/PosDashboard";
import { isAdminConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  if (!isAdminConfigured()) redirect("/setup");
  return <PosDashboard />;
}
