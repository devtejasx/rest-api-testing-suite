import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Boxes, LogIn, UserPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/common";
import { useAuth } from "@/hooks/useAuth";
import { paths } from "@/routes/paths";
import { IS_DEMO } from "@/utils/constants";

const DEMO = [
  // The public demo keeps its admin account private.
  ...(IS_DEMO ? [] : [{ label: "Admin", email: "admin@rats.dev", password: "Admin@12345" }]),
  { label: "Tester", email: "tester@rats.dev", password: "Password@123" },
  { label: "Viewer", email: "viewer@rats.dev", password: "Password@123" },
];

/** Optional state for links to this page. */
export interface LoginState {
  signUp?: boolean;
  returnTo?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const state = useLocation().state as LoginState | null;
  const { login, register } = useAuth();
  const { toast } = useToast();
  const [signUp, setSignUp] = useState(state?.signUp ?? false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const user = signUp ? await register(name, email, password) : await login(email, password);
      toast({
        title: signUp ? `Welcome, ${user.name}` : `Welcome back, ${user.name}`,
        variant: "success",
      });
      navigate(state?.returnTo ?? (signUp ? paths.myApis : paths.dashboard));
    } catch (err) {
      toast({
        title: signUp ? "Could not create the account" : "Sign in failed",
        description: err instanceof Error ? err.message : "Please try again",
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background bg-grid px-4">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-blue-600 text-white shadow-glow-emerald">
            <Boxes className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">REST API Testing Suite</h1>
          <p className="text-sm text-muted-foreground">
            {signUp
              ? "Create an account to check your own API"
              : "Sign in to run collections and check your own APIs"}
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{signUp ? "Create account" : "Sign in"}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              {signUp && (
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    id="name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Your name"
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={signUp ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={signUp ? 6 : undefined}
                  maxLength={signUp ? 72 : undefined}
                  placeholder={signUp ? "At least 6 characters" : "••••••••"}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {signUp ? <UserPlus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
                {signUp
                  ? loading ? "Creating account…" : "Create account"
                  : loading ? "Signing in…" : "Sign in"}
              </Button>
            </form>

            <p className="mt-4 text-center text-sm text-muted-foreground">
              {signUp ? "Already have an account?" : "New here?"}{" "}
              <button
                type="button"
                onClick={() => setSignUp(!signUp)}
                className="font-medium text-primary hover:underline"
              >
                {signUp ? "Sign in" : "Create an account"}
              </button>
            </p>

            {!signUp && (
              <div className="mt-5 space-y-2 border-t border-border/60 pt-4">
                <p className="text-xs font-medium text-muted-foreground">Demo accounts</p>
                <div className="flex flex-wrap gap-2">
                  {DEMO.map((d) => (
                    <button
                      key={d.email}
                      type="button"
                      onClick={() => {
                        setEmail(d.email);
                        setPassword(d.password);
                      }}
                      className="rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs transition-colors hover:bg-secondary"
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => navigate(paths.dashboard)}
              className="mt-4 w-full text-center text-xs text-muted-foreground hover:text-foreground"
            >
              Continue as guest (read-only) →
            </button>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
