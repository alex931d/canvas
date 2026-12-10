import { Suspense, type ReactNode } from "react";
import { StaffSidebarLink } from "@/components/admin/staff-sidebar-link";
import { AppSidebar } from "@/components/app-sidebar";
import { MainNavLinks } from "@/components/main-nav";
import { SidebarUserMenu } from "@/components/user-menu";
import { requireUser } from "@/lib/auth/session";

async function SidebarUser() {
  const user = await requireUser();
  return <SidebarUserMenu user={user} />;
}

/** Learn's pages: the menu on the left, for anyone signed in (courses don't need a membership). */
export function LearnShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar
        footer={
          <Suspense fallback={<div className="mx-4 h-14" />}>
            <SidebarUser />
          </Suspense>
        }
      >
        <MainNavLinks active="learn" />
        <Suspense fallback={null}>
          <StaffSidebarLink />
        </Suspense>
      </AppSidebar>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
