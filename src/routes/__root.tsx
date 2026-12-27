import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { useState } from "react";
import type { User } from "@supabase/supabase-js";
import { CalendarDays, LogIn, LogOut, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Lovable App" },
      { name: "description", content: "Find and book great local sports turfs with TurfBook." },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "TurfBook · Find your game" },
      { property: "og:description", content: "Find and book great local sports turfs with TurfBook." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUser(data.user);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setUser(session?.user ?? null);
        if (event === "SIGNED_OUT") {
          void queryClient.cancelQueries().then(() => queryClient.clear());
        } else {
          void queryClient.invalidateQueries();
        }
        void router.invalidate();
      }
    });
    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [queryClient, router]);

  const handleSignOut = async () => {
    setSigningOut(true);
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    setSigningOut(false);
    await router.navigate({ to: "/" });
  };

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-background font-sans text-foreground">
        <header className="sticky top-0 z-30 border-b border-border/80 bg-background/95 backdrop-blur">
          <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-10">
            <Link to="/" aria-label="TurfBook home" className="flex shrink-0 items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
                <MapPin aria-hidden="true" className="size-5" strokeWidth={2.2} />
              </span>
              <span className="font-display text-[22px] font-bold tracking-tight">Turf<span className="text-primary">Book</span></span>
            </Link>
            <nav aria-label="Main navigation" className="hidden items-center gap-7 md:flex">
              <Link to="/" className="text-sm font-semibold text-foreground">Find turfs</Link>
              <Link to="/bookings" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                <CalendarDays aria-hidden="true" className="size-4" /> My bookings
              </Link>
              <Link to="/admin" className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                <ShieldCheck aria-hidden="true" className="size-4" /> Manage venues
              </Link>
            </nav>
            <div className="flex shrink-0 items-center gap-2">
              {user ? (
                <>
                  <Link to="/bookings" className="hidden max-w-36 truncate text-sm font-semibold sm:block">
                    {user.user_metadata["display_name"] ?? user.email?.split("@")[0] ?? "My account"}
                  </Link>
                  <Button variant="outline" size="sm" disabled={signingOut} onClick={handleSignOut}>
                    <LogOut aria-hidden="true" className="size-4" />
                    <span className="hidden sm:inline">{signingOut ? "Signing out…" : "Sign out"}</span>
                    <span className="sm:hidden"><UserRound aria-hidden="true" className="size-4" /></span>
                  </Button>
                </>
              ) : (
                <Button asChild size="sm">
                  <Link to="/auth"><LogIn aria-hidden="true" className="size-4" /> Sign in</Link>
                </Button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-center gap-5 border-t border-border/60 px-4 py-2 md:hidden">
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold"><MapPin aria-hidden="true" className="size-3.5" />Find turfs</Link>
            <Link to="/bookings" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><CalendarDays aria-hidden="true" className="size-3.5" />My bookings</Link>
            <Link to="/admin" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><ShieldCheck aria-hidden="true" className="size-3.5" />Admin</Link>
          </div>
        </header>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </div>
    </QueryClientProvider>
  );
}
