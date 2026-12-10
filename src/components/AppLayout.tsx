import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  Bookmark,
  ClipboardList,
  Compass,
  Download,
  FileText,
  LogOut,
  Mail,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Building2,
  Globe,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

/** `also`: other pages that belong to this tab (Explore's Startups and Elsewhere lenses). */
type NavItem = { path: string; label: string; icon: typeof Activity; also?: string[] };

// Explore holds every way to find work: roles, startups to reach out to (Outreach) and other boards (Portals).
const SIGNED_IN_NAV: NavItem[] = [
  { path: "/", label: "Today", icon: Activity },
  { path: "/jobs", label: "Explore", icon: Compass, also: ["/outreach", "/portals"] },
  { path: "/applications", label: "Pipeline", icon: ClipboardList },
  { path: "/people", label: "People", icon: Users },
];

const SIGNED_OUT_NAV: NavItem[] = [
  { path: "/", label: "Home", icon: Activity },
  { path: "/jobs", label: "Explore", icon: Compass, also: ["/portals"] },
];

// The account menu: only things about your account.
const MORE_ITEMS: NavItem[] = [
  { path: "/resumes", label: "Profile & CVs", icon: FileText },
  { path: "/export", label: "Export", icon: Download },
  { path: "/privacy", label: "Privacy", icon: ShieldCheck },
];

// Not tabs or menu items any more, but still a Ctrl K away.
const JUMP_ITEMS_SIGNED_IN: NavItem[] = [
  { path: "/outreach", label: "Startups", icon: Mail },
  { path: "/portals", label: "Other job boards", icon: Globe },
  { path: "/searches", label: "Saved searches", icon: Bookmark },
];
const JUMP_ITEMS_SIGNED_OUT: NavItem[] = [{ path: "/portals", label: "Other job boards", icon: Globe }];

/** Admin is for whoever runs the pipeline: an account given the admin role (app_metadata is set server-side only), or local dev. */
function canSeeAdmin(user: { app_metadata?: Record<string, unknown> } | null): boolean {
  if (import.meta.env.MODE === "development") return true;
  const meta = user?.app_metadata ?? {};
  return meta.role === "admin" || (Array.isArray(meta.roles) && meta.roles.includes("admin"));
}

function isActivePath(pathname: string, path: string, also: string[] = []) {
  if (path === "/") return pathname === "/";
  return [path, ...also].some((prefix) => pathname.startsWith(prefix));
}

function shortcutLabel() {
  if (typeof navigator === "undefined") return "Ctrl K";
  return /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const userEmail = user?.email ?? "";
  const userInitial = userEmail.charAt(0).toUpperCase() || "U";
  const navItems = user ? SIGNED_IN_NAV : SIGNED_OUT_NAV;
  const moreItems = user && canSeeAdmin(user) ? [...MORE_ITEMS, { path: "/admin", label: "Admin", icon: Settings }] : MORE_ITEMS;
  const commandItems = [...navItems, ...(user ? JUMP_ITEMS_SIGNED_IN : JUMP_ITEMS_SIGNED_OUT), ...moreItems];

  // The palette is for getting around your own account; signed out, Ctrl K stays the browser's.
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, [signedIn]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 lg:px-6">
          <div className="flex items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open navigation menu"
                  className="-ml-2 h-9 w-9 text-muted-foreground md:hidden"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-5">
                <SheetHeader className="text-left">
                  <SheetTitle>
                    <Logo />
                  </SheetTitle>
                  <SheetDescription className="sr-only">Navigate between SweJobs pages.</SheetDescription>
                </SheetHeader>
                <nav className="mt-6 flex flex-col gap-0.5">
                  {navItems.map((item) => (
                    <MobileNavLink key={item.path} item={item} active={isActivePath(location.pathname, item.path, item.also)} onNavigate={() => setMobileOpen(false)} />
                  ))}
                  <p className="mb-1 mt-5 px-3 text-2xs font-medium text-muted-foreground">More</p>
                  {moreItems.map((item) => (
                    <MobileNavLink key={item.path} item={item} active={isActivePath(location.pathname, item.path)} onNavigate={() => setMobileOpen(false)} />
                  ))}
                </nav>
              </SheetContent>
            </Sheet>

            <Link to="/" aria-label="SweJobs home" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Logo />
            </Link>
          </div>

          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
            {navItems.map((item) => {
              const active = isActivePath(location.pathname, item.path, item.also);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm transition-colors",
                    active ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            {user ? (
            <>
            <button
              type="button"
              aria-label="Open command palette"
              onClick={() => setCmdOpen(true)}
              className="hidden h-9 w-52 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm text-muted-foreground shadow-sm transition-colors hover:border-ring/40 hover:text-foreground lg:flex"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Jump to…</span>
              <kbd className="pointer-events-none rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {shortcutLabel()}
              </kbd>
            </button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Search"
              onClick={() => setCmdOpen(true)}
              className="h-9 w-9 text-muted-foreground lg:hidden"
            >
              <Search className="h-[18px] w-[18px]" />
            </Button>
            </>
            ) : null}
            <ThemeToggle />
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`Open account menu for ${userEmail}`}
                    className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground ring-offset-background transition-shadow hover:ring-2 hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {userInitial}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="font-normal">
                    <p className="text-xs text-muted-foreground">Signed in as</p>
                    <p className="truncate text-sm">{userEmail}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {moreItems.map((item) => (
                    <DropdownMenuItem key={item.path} onClick={() => navigate(item.path)} className="gap-2">
                      <item.icon className="h-4 w-4 text-muted-foreground" />
                      {item.label}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="gap-2" onClick={() => void signOut()}>
                    <LogOut className="h-4 w-4 text-muted-foreground" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Link
                to="/auth"
                className="ml-1 rounded-md px-2 py-1 text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:py-8 lg:px-6">{children}</main>

      <footer className="border-t border-border/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-sm text-muted-foreground lg:px-6">
          <p>Built by Tejas while job hunting in Stockholm.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/jobs" className="hover:text-foreground">Explore</Link>
            <Link to="/applications" className="hover:text-foreground">Pipeline</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          </div>
        </div>
      </footer>

      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder="Go to…" />
        <CommandList>
          <CommandEmpty>No results.</CommandEmpty>
          <CommandGroup heading="Navigate">
            {commandItems.map((item) => (
              <CommandItem
                key={item.path}
                onSelect={() => {
                  navigate(item.path);
                  setCmdOpen(false);
                }}
              >
                <item.icon className="mr-2 h-4 w-4" />
                {item.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  );
}

function MobileNavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate: () => void }) {
  return (
    <Link
      to={item.path}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
        active ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:bg-accent/70 hover:text-foreground",
      )}
    >
      <item.icon className="h-4 w-4" />
      {item.label}
    </Link>
  );
}
