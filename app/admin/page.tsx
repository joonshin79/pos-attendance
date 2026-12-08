import { redirect } from "next/navigation";
import { AdminGate } from "@/components/AdminGate";
import { isAdminConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function AdminPage() {
  if (!isAdminConfigured()) redirect("/setup");
  return <AdminGate />;
}
