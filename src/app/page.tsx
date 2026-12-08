import { Suspense } from "react";
import { StaffSidebarLink } from "@/components/admin/staff-sidebar-link";
import { AppSidebar } from "@/components/app-sidebar";
import { MainNavLinks } from "@/components/main-nav";
import { NewDrawingButton } from "@/components/gallery/new-drawing-button";
import { FreeOverview } from "@/components/gallery/overview";
import { Skeleton } from "@/components/kit";
import { Dashboard } from "@/components/space/dashboard";
import { CoverBanner, PageTitle } from "@/components/space/page-header";
import { ThemePicker } from "@/components/theme-picker";
import { HeaderUserMenu, SidebarUserMenu } from "@/components/user-menu";
import { StudyBuddies } from "@/components/buddy/study-buddies";
import { requireUser } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { DEFAULT_QUOTE, coverUrl } from "@/lib/space/shared";
import { firstName } from "@/lib/space/data";

/** Reads the session, so each use sits in its own Suspense boundary. */
async function SidebarUser() {
  const user = await requireUser();
  const { isMember } = await getMembership(user.id);
  return (
    <>
      <SidebarUserMenu user={user} />
      {/* Floats over the page (through a portal); members only. */}
      {isMember ? <StudyBuddies /> : null}
    </>
  );
}

/**
 * Home: the study space for members (src/components/space/dashboard.tsx),
 * and for everyone else the drawings in this browser under the same cover.
 */
async function HomeContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireUser();
  const membership = await getMembership(user.id);
  const course = (await searchParams).course;
  if (membership.isMember)
    return <Dashboard course={typeof course === "string" ? course : null} />;
  return (
    <div className="pb-28 md:pb-12">
      <div className="mx-auto flex w-full max-w-[1200px] justify-end px-4 pt-5 md:px-10">
        <ThemePicker size="sm" />
      </div>
      <div className="mx-auto w-full max-w-[1200px] px-4 pt-4 md:px-10">
        <CoverBanner src={coverUrl("dusk")} className="h-[130px] rounded-xl border sm:h-[170px]" />
      </div>
      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-10">
        <header>
        <PageTitle
          icon="📚"
          title={`${firstName(user.name)}'s study space`}
          titleTestId="space-title"
          quote={DEFAULT_QUOTE}
          actions={
            <>
              <NewDrawingButton />
              <HeaderUserMenu user={user} className="md:hidden" />
            </>
          }
        />
        </header>
        <div className="mt-10">
          <FreeOverview ended={membership.subscription !== null} />
        </div>
      </div>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div>
      <Skeleton className="h-[160px] rounded-none sm:h-[210px] lg:h-[240px]" />
      <div className="mx-auto w-full max-w-[1200px] px-4 md:px-10">
        <Skeleton className="-mt-11 size-[84px] rounded-2xl bg-card sm:-mt-12 sm:size-24" />
        <Skeleton className="mt-4 h-10 w-80 max-w-full" />
        <Skeleton className="mt-8 h-16" />
        <div className="mt-10 grid gap-10 lg:grid-cols-[272px_1fr]">
          <Skeleton className="h-72 rounded-2xl bg-card" />
          <Skeleton className="h-96 rounded-2xl bg-card" />
        </div>
      </div>
    </div>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar
        footer={
          <Suspense fallback={<div className="mx-4 h-14" />}>
            <SidebarUser />
          </Suspense>
        }
      >
        <MainNavLinks active="home" />
        <Suspense fallback={null}>
          <StaffSidebarLink />
        </Suspense>
      </AppSidebar>

      <main className="min-w-0 flex-1">
        <Suspense fallback={<HomeSkeleton />}>
          <HomeContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
