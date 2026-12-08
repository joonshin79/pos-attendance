import { redirect } from "next/navigation";
import { AdminAuthForm } from "@/components/AdminAuthForm";
import { isAdminConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function SetupPage() {
  if (isAdminConfigured()) redirect("/admin/login");
  return <AdminAuthForm mode="setup" />;
}
