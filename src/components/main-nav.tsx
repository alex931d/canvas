import { Flag, GalleryVerticalEnd, GraduationCap, House, PawPrint, Search, UsersRound } from "lucide-react";
import { SidebarLink } from "@/components/app-sidebar";

/** The menu's main places, in the same order on every page. */
export type MainPlace = "home" | "search" | "goals" | "study" | "learn" | "workspaces" | "buddies" | null;

export function MainNavLinks({ active }: { active: MainPlace }) {
  return (
    <>
      <SidebarLink href="/" icon={<House />} label="Home" active={active === "home"} />
      <SidebarLink href="/search" icon={<Search />} label="Search" active={active === "search"} />
      <SidebarLink href="/goals" icon={<Flag />} label="Goals" active={active === "goals"} />
      <SidebarLink href="/study" icon={<GalleryVerticalEnd />} label="Study" active={active === "study"} />
      <SidebarLink href="/learn" icon={<GraduationCap />} label="Learn" active={active === "learn"} />
      <SidebarLink href="/workspaces" icon={<UsersRound />} label="Workspaces" active={active === "workspaces"} />
      <SidebarLink href="/buddies" icon={<PawPrint />} label="Buddies" active={active === "buddies"} />
    </>
  );
}
