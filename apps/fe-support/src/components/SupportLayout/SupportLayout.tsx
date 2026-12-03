import { authClient } from "@/lib/auth-client";
import { DASHBOARD_URL, ROLES } from "@/lib/contant";
import {
  FOOTER_COPYRIGHT,
  FOOTER_LINKS,
  LOGO_ALT_TEXT,
} from "@dashboard/shared";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@dashboard/ui/components/avatar";
import { Button } from "@dashboard/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@dashboard/ui/components/dropdown-menu";
import { useQueryClient } from "@tanstack/react-query";
import {
  Link,
  useParams,
  useRouteContext,
  useRouter,
} from "@tanstack/react-router";
import type { User as BetterAuthUser } from "better-auth";
import {
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mail,
  Menu,
  User,
} from "lucide-react";
import { toast } from "sonner";

type SupportLayoutProps = {
  children: React.ReactNode;
};

export function SupportLayout({ children }: SupportLayoutProps) {
  const params = useParams({ strict: false });
  const queryClient = useQueryClient();
  const router = useRouter();
  const lang = (params as { lang?: string }).lang ?? "en";
  const accountPath = `/${lang}/account`;
  const requestPath = `/${lang}/request`;

  const { user } = useRouteContext({ from: "__root__" }) as {
    user: BetterAuthUser & { role: string };
  };

  const isSupport = user?.role === ROLES.SUPPORT;
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const dropdownContentClass =
    "w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg";
  const dropdownSideOffset = 4;

  const handleLogout = async () => {
    try {
      await authClient.signOut();
      queryClient.clear();
      router.invalidate();
    } catch {
      toast.error("Sign out failed. Try again.");
    }
  };
  return (
    <div className="min-h-screen flex flex-col bg-muted/30 overflow-x-hidden">
      <header className="shrink-0 bg-brand-rail-horizontal text-brand-rail-foreground">
        <div className="flex items-center justify-between h-14 px-3 sm:px-4 max-w-[1920px] mx-auto gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <Link
              to="/"
              className="block shrink-0 cursor-pointer rounded transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-rail-foreground/50 focus-visible:ring-offset-2 focus-visible:ring-offset-brand-rail-from"
              aria-label="Go to home"
            >
              <img
                src="/branding/Full/refidly-full-white.png"
                alt={LOGO_ALT_TEXT}
                className="h-9 w-auto object-contain"
              />
            </Link>
          </div>
          <nav className="hidden md:flex items-center gap-1 shrink-0">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="cursor-pointer text-brand-rail-foreground hover:bg-brand-rail-foreground/10 hover:text-brand-rail-foreground"
            >
              <Link to="/$lang" params={{ lang }}>
                Contact Us
              </Link>
            </Button>
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="cursor-pointer text-brand-rail-foreground hover:bg-brand-rail-foreground/10 hover:text-brand-rail-foreground gap-1"
                  >
                    <Avatar className="size-6">
                      <AvatarImage src={user.image ?? undefined} alt="" />
                      <AvatarFallback className="text-xs text-foreground">
                        {user.name?.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    {user.name}
                    <ChevronDown className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className={dropdownContentClass}
                  sideOffset={dropdownSideOffset}
                >
                  <DropdownMenuGroup>
                    {isSuperAdmin ? (
                      <DropdownMenuItem asChild>
                        <Link to="/admin" className="cursor-pointer">
                          <LayoutDashboard className="size-4" />
                          Admin Dashboard
                        </Link>
                      </DropdownMenuItem>
                    ) : isSupport ? (
                      <DropdownMenuItem asChild>
                        <Link to="/support" className="cursor-pointer">
                          <LayoutDashboard className="size-4" />
                          Support Dashboard
                        </Link>
                      </DropdownMenuItem>
                    ) : (
                      <>
                        <DropdownMenuItem asChild>
                          <Link to={requestPath} className="cursor-pointer">
                            <ClipboardList className="size-4" />
                            My requests
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link to={accountPath} className="cursor-pointer">
                            <User className="size-4" />
                            Account
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}>
                    <LogOut className="size-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                asChild
                variant="outline"
                className="cursor-pointer border-brand-rail-foreground/40 bg-transparent text-brand-rail-foreground hover:bg-brand-rail-foreground/10 hover:text-brand-rail-foreground"
              >
                <a href={`${DASHBOARD_URL}/login`}>
                  <LogIn className="size-4" />
                  Login
                </a>
              </Button>
            )}
          </nav>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="cursor-pointer md:hidden text-brand-rail-foreground hover:bg-brand-rail-foreground/10 hover:text-brand-rail-foreground shrink-0"
                aria-label="Open menu"
              >
                <Menu className="size-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className={dropdownContentClass}
              sideOffset={dropdownSideOffset}
            >
              <DropdownMenuItem asChild>
                <Link to="/$lang" params={{ lang }} className="cursor-pointer">
                  <Mail className="size-4" />
                  Contact Us
                </Link>
              </DropdownMenuItem>
              {user ? (
                <>
                  <DropdownMenuGroup>
                    {isSuperAdmin ? (
                      <DropdownMenuItem asChild>
                        <Link to="/admin" className="cursor-pointer">
                          <LayoutDashboard className="size-4" />
                          Admin Dashboard
                        </Link>
                      </DropdownMenuItem>
                    ) : isSupport ? (
                      <DropdownMenuItem asChild>
                        <Link to="/support" className="cursor-pointer">
                          <LayoutDashboard className="size-4" />
                          Support Dashboard
                        </Link>
                      </DropdownMenuItem>
                    ) : (
                      <>
                        <DropdownMenuItem asChild>
                          <Link to={requestPath} className="cursor-pointer">
                            <ClipboardList className="size-4" />
                            My requests
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link to={accountPath} className="cursor-pointer">
                            <User className="size-4" />
                            Account
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}>
                    <LogOut className="size-4" />
                    Sign out
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem asChild>
                  <a href={`${DASHBOARD_URL}/login`} className="cursor-pointer">
                    <LogIn className="size-4" />
                    Login
                  </a>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex-1 flex flex-col min-h-0 w-full">{children}</div>

      <footer className="border-t bg-background py-4 px-4 sm:py-5 sm:px-6 shrink-0">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6 max-w-[1920px] mx-auto text-xs sm:text-sm text-muted-foreground text-center sm:text-left">
          <span>{FOOTER_COPYRIGHT}</span>
          <nav className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 sm:gap-x-6 gap-y-2">
            {FOOTER_LINKS.map(({ label, href }) => (
              <Button
                key={label}
                asChild
                variant="link"
                className="cursor-pointer text-muted-foreground h-auto p-0 text-sm font-normal"
              >
                <a href={href} target="_blank" rel="noreferrer">
                  {label}
                </a>
              </Button>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
