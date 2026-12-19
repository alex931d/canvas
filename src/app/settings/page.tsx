
import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffSidebarLink } from "@/components/admin/staff-sidebar-link";
import { AppSidebar } from "@/components/app-sidebar";
import { MainNavLinks } from "@/components/main-nav";
import { Skeleton } from "@/components/kit";
import { Reveal } from "@/components/motion/reveal";
import { ApiTokensForMembers, ApiTokensSection } from "@/components/settings/api-tokens-section";
import { LtiSection } from "@/components/settings/lti-section";
import { listPlatforms } from "@/app/settings/lti-actions";
import { AppearanceSection } from "@/components/settings/appearance-section";
import { EmailsSection } from "@/components/settings/emails-section";
import { BrowserEffectsSection, EffectsSection } from "@/components/settings/effects-section";
import { ProfileSection } from "@/components/settings/profile-section";
import { SigningInSection } from "@/components/settings/signing-in-section";
import { HeaderUserSlot } from "@/components/header-user-slot";
import { HeaderUserMenu, SidebarUserMenu } from "@/components/user-menu";
import { listApiTokens } from "@/lib/api/tokens";
import { googleEnabled, googleLinkFor, hasPassword } from "@/lib/auth/google";
import { requireUser } from "@/lib/auth/session";
import { getMembership } from "@/lib/billing/membership";
import { pendingSetup, twoFactorAvailable, twoFactorStatus } from "@/lib/auth/two-factor";
import { getPreferences } from "@/lib/profile/server";
import { weeklyEmailOn } from "@/lib/digest/weekly";
import { siteOrigin } from "@/lib/site-url";

export const metadata: Metadata = { title: "Settings" };

async function SidebarUser() {
  const user = await requireUser();
  return <SidebarUserMenu user={user} />;
}

async function HeaderUser() {
  const user = await requireUser();
  return <HeaderUserMenu user={user} className="md:hidden" />;
}

/** Your name and picture, how you log in, how drawings and to-do boards animate, and API tokens for AI assistants. */
export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <AppSidebar
        footer={
          <Suspense fallback={<div className="mx-4 h-14" />}>
            <SidebarUser />
          </Suspense>
        }
      >
        <MainNavLinks active={null} />
        <Suspense fallback={null}>
          <StaffSidebarLink />
        </Suspense>
      </AppSidebar>

      <main className="min-w-0 flex-1 px-4 pt-6 pb-28 md:px-10 md:py-8">
        <div className="mx-auto w-full max-w-[1080px]">
          <header className="mb-8 flex items-center justify-between gap-4">
            <h1 className="headline text-[40px] leading-[1.05] sm:text-[48px]">Settings</h1>
            <Suspense fallback={<HeaderUserSlot />}>
              <HeaderUser />
            </Suspense>
          </header>
          <Suspense fallback={<SettingsSkeleton />}>
            <SettingsContent searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function SettingsContent({ searchParams }: { searchParams: PageProps<"/settings">["searchParams"] }) {
  const user = await requireUser();
  const [membership, preferences, twoFactor, google, password, { google: googleResult }, weekly] = await Promise.all([
    getMembership(user.id),
    getPreferences(user.id),
    twoFactorStatus(user.id),
    googleEnabled() ? googleLinkFor(user.id) : null,
    hasPassword(user.id),
    searchParams,
    weeklyEmailOn(user.id),
  ]);
  const setup = !twoFactor.enabled && twoFactor.settingUp ? await pendingSetup(user) : null;
  const [tokens, origin, platforms] = await Promise.all([
    membership.isMember ? listApiTokens(user.id) : [],
    siteOrigin(),
    user.emailVerified ? listPlatforms() : [],
  ]);
  return (
    <div className="grid gap-6">
      <Reveal as="section" aria-labelledby="profile-title" className="@container rounded-xl bg-card p-5 md:p-8">
        <h2 id="profile-title" className="mb-6 text-xl font-bold">
          Profile
        </h2>
        <ProfileSection
          user={{ id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl }}
          member={membership.isMember}
        />
      </Reveal>
      <Reveal
        as="section"
        id="signing-in"
        aria-labelledby="signing-in-title"
        className="@container scroll-mt-6 rounded-xl bg-card p-5 md:p-8"
      >
        <h2 id="signing-in-title" className="mb-6 text-xl font-bold">
          Signing in
        </h2>
        <SigningInSection
          email={user.email}
          hasPassword={password}
          twoFactor={{
            available: twoFactorAvailable(),
            enabled: twoFactor.enabled,
            since: twoFactor.enabled ? twoFactor.since.toISOString() : null,
            recoveryCodesLeft: twoFactor.enabled ? twoFactor.recoveryCodesLeft : 0,
            setup,
          }}
          google={{
            enabled: googleEnabled(),
            linkedEmail: google?.email ?? null,
            result: typeof googleResult === "string" ? googleResult : null,
          }}
        />
      </Reveal>
      <Reveal
        as="section"
        id="emails"
        aria-labelledby="emails-title"
        className="@container scroll-mt-6 rounded-xl bg-card p-5 md:p-8"
      >
        <h2 id="emails-title" className="mb-6 text-xl font-bold">
          Emails
        </h2>
        <EmailsSection weekly={weekly} />
      </Reveal>
      <Reveal as="section" aria-labelledby="appearance-title" className="@container rounded-xl bg-card p-5 md:p-8">
        <h2 id="appearance-title" className="mb-2 text-xl font-bold">
          Appearance
        </h2>
        <p className="mb-6 text-sm text-muted-foreground">Light or dark. Kept in this browser; your drawings keep their own paper.</p>
        <AppearanceSection />
      </Reveal>

      <Reveal as="section" aria-labelledby="effects-title" className="@container rounded-xl bg-card p-5 md:p-8">
        <h2 id="effects-title" className="mb-6 text-xl font-bold">
          Effects
        </h2>
        {/* Without a membership, effect choices are kept in this browser. */}
        {membership.isMember ? <EffectsSection initial={preferences} /> : <BrowserEffectsSection initial={preferences} />}
      </Reveal>
      <Reveal
        as="section"
        id="api"
        aria-labelledby="api-title"
        className="@container scroll-mt-6 rounded-xl bg-card p-5 md:p-8"
      >
        <h2 id="api-title" className="mb-6 text-xl font-bold">
          API and assistants
        </h2>
        {membership.isMember ? <ApiTokensSection initial={tokens} origin={origin} /> : <ApiTokensForMembers />}
      </Reveal>
      {user.emailVerified && (
        <Reveal
          as="section"
          id="school-platforms"
          aria-labelledby="lti-title"
          className="@container scroll-mt-6 rounded-xl bg-card p-5 md:p-8"
        >
          <h2 id="lti-title" className="mb-6 text-xl font-bold">
            School platforms (LTI 1.3)
          </h2>
          <LtiSection initial={platforms} origin={origin} />
        </Reveal>
      )}
    </div>
  );
}

function SettingsSkeleton() {
  return (
    // Sized like the Profile, Signing in (with Google set up) and Effects cards at each width (they
    // follow the column's width too).
    <div className="@container grid gap-6" aria-label="Loading">
      <Skeleton className="h-[544px] w-full rounded-xl bg-card @[500px]:h-[474px] @[736px]:h-[346px]" />
      <Skeleton className="h-[716px] w-full rounded-xl bg-card @[500px]:h-[664px] @[736px]:h-[449px]" />
      <Skeleton className="h-[200px] w-full rounded-xl bg-card @[500px]:h-[176px]" />
      <Skeleton className="h-[1165px] w-full rounded-xl bg-card @[500px]:h-[1190px] @[832px]:h-[731px]" />
      <Skeleton className="h-[300px] w-full rounded-xl bg-card" />
    </div>
  );
}
