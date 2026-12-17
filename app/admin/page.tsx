import { redirect } from "next/navigation";
import { AdminDashboard } from "@/components/AdminDashboard";
import { hasAdminSession } from "@/lib/auth";
import { isAdminConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!isAdminConfigured()) redirect("/setup");
  if (!(await hasAdminSession())) redirect("/");
  return <AdminDashboard />;
}
