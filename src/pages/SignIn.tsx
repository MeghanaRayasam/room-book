import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, apiFetch, useCurrentUser, type User } from "@/lib/api";

// Sample sign-ins are listed only in the preview (development), never in the built app.
const SAMPLE_ACCOUNTS = [
  { label: "Employee: Asha Verma", email: "asha.verma@roombook.app" },
  { label: "Employee: Ravi Kumar", email: "ravi.kumar@roombook.app" },
  { label: "Employee: Meera Nair", email: "meera.nair@roombook.app" },
  { label: "Admin: Dev Shah", email: "dev.shah@roombook.app" },
];
const SAMPLE_PASSWORD = "Welcome123";

export default function SignIn() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const me = useCurrentUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const signIn = useMutation({
    mutationFn: () =>
      apiFetch<{ user: User }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    onSuccess: ({ user }) => {
      queryClient.setQueryData(["me"], { user });
      navigate((location.state as { from?: string } | null)?.from ?? "/", { replace: true });
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not sign in. Try again.");
    },
  });

  if (me.data?.user) return <Navigate to="/" replace />;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password");
      return;
    }
    signIn.mutate();
  };

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <Card className="rounded-xl border shadow-none">
          <CardHeader className="space-y-1">
            <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <LogIn className="size-5" />
            </div>
            <CardTitle className="text-2xl">Sign in</CardTitle>
            <CardDescription>Use your office email and password to book rooms.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4" noValidate>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {error ? (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {error}
                </p>
              ) : null}
              <Button type="submit" className="w-full" disabled={signIn.isPending}>
                {signIn.isPending ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {import.meta.env.DEV ? (
          <Card className="rounded-xl border shadow-none">
            <CardHeader className="space-y-1 pb-3">
              <CardTitle className="text-base">Sample sign-ins</CardTitle>
              <CardDescription>
                Password for every sample account: {SAMPLE_PASSWORD}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {SAMPLE_ACCOUNTS.map((account) => (
                <Button
                  key={account.email}
                  type="button"
                  variant="outline"
                  className="justify-between"
                  onClick={() => {
                    setEmail(account.email);
                    setPassword(SAMPLE_PASSWORD);
                    setError(null);
                  }}
                >
                  <span>{account.label}</span>
                  <span className="text-xs text-muted-foreground">{account.email}</span>
                </Button>
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </main>
  );
}
