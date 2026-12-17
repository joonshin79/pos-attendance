import { redirect } from "next/navigation";
import { PosDashboard } from "@/components/PosDashboard";
import { AdminAuthForm } from "@/components/AdminAuthForm";
import { hasAdminSession } from "@/lib/auth";
import { isAdminConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  if (!isAdminConfigured()) redirect("/setup");
  return (await hasAdminSession()) ? <PosDashboard /> : <AdminAuthForm mode="login" />;
}
