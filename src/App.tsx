import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { AppShell, type NavItem } from "@/components/layout/AppShell";
import { BrandMark } from "@/components/BrandMark";
import { LoadingState } from "@/components/states/LoadingState";
import { apiFetch, useCurrentUser } from "@/lib/api";
import { CalendarClock, CalendarDays, DoorOpen, Search as SearchIcon } from "lucide-react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import SignIn from "./pages/SignIn";
import Rooms from "./pages/Rooms";
import DayView from "./pages/DayView";
import Search from "./pages/Search";
import MyBookings from "./pages/MyBookings";

const queryClient = new QueryClient();

// Sends anyone who is not signed in to the sign-in page, which checks the session on the server.
function RequireSignIn({ children }: { children: ReactNode }) {
  const me = useCurrentUser();
  const location = useLocation();
  if (me.isLoading) return <LoadingState variant="list" count={2} />;
  if (!me.data?.user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

function AccountFooter() {
  const me = useCurrentUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const user = me.data?.user;

  const signOut = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    queryClient.setQueryData(["me"], { user: null });
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex flex-col gap-2 px-2 py-2 text-sm">
      <div className="truncate">
        <p className="truncate font-medium">{user?.name}</p>
        <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
      </div>
      <Button variant="outline" size="sm" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );
}

// The side menu. "Manage rooms" is shown only to admins; employees see the day view only.
function SignedInShell({ children }: { children: ReactNode }) {
  const me = useCurrentUser();
  const isAdmin = me.data?.user?.role === "admin";

  const nav: NavItem[] = [
    { label: "Day view", href: "/day", icon: CalendarDays },
    { label: "Find a room", href: "/search", icon: SearchIcon },
    { label: "My bookings", href: "/my-bookings", icon: CalendarClock },
    ...(isAdmin ? [{ label: "Manage rooms", href: "/rooms", icon: DoorOpen }] : []),
  ];

  return (
    <AppShell
      appName="RoomBook"
      logo={<BrandMark className="size-6 text-primary" />}
      nav={nav}
      footer={<AccountFooter />}
    >
      {children}
    </AppShell>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<SignIn />} />
          <Route
            path="/*"
            element={
              <RequireSignIn>
                <SignedInShell>
                  <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/day" element={<DayView />} />
                    <Route path="/rooms" element={<Rooms />} />
                    <Route path="/search" element={<Search />} />
                    <Route path="/my-bookings" element={<MyBookings />} />
                    {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </SignedInShell>
              </RequireSignIn>
            }
          />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
