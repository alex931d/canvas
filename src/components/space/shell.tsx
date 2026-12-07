import { Suspense, type ReactNode } from "react";
import { StaffSidebarLink } from "@/components/admin/staff-sidebar-link";
import { AppSidebar } from "@/components/app-sidebar";
import { MainNavLinks, type MainPlace } from "@/components/main-nav";
import { SidebarUserMenu } from "@/components/user-menu";
import { requireMember } from "@/lib/billing/membership";

async function SidebarUser() {
  const user = await requireMember();
  return <SidebarUserMenu user={user} />;
}

/** A members' page: the menu on the left, the page beside it. */
export function SpaceShell({ active, children }: { active: MainPlace; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar
        footer={
          <Suspense fallback={<div className="mx-4 h-14" />}>
            <SidebarUser />
          </Suspense>
        }
      >
        <MainNavLinks active={active} />
        <Suspense fallback={null}>
          <StaffSidebarLink />
        </Suspense>
      </AppSidebar>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
