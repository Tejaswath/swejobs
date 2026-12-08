import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function Auth() {
  const { user, loading, signIn, signUp, signInWithGoogle, resetPassword } = useAuth();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<"login" | "register">(searchParams.get("mode") === "signup" ? "register" : "login");
  const googleAuthEnabled = import.meta.env.VITE_GOOGLE_AUTH_ENABLED === "true";

  const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

  useEffect(() => {
    document.title = "Sign in | SweJobs";
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  if (user) return <Navigate to="/jobs" replace />;

  const handleSubmit = async (mode: "login" | "register") => {
    if (!isValidEmail(email)) {
      toast({ title: "Invalid email", description: "Enter a valid email address.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const fn = mode === "login" ? signIn : signUp;
    const { error } = await fn(email, password);
    setSubmitting(false);

    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else if (mode === "register") {
      toast({ title: "Check your email", description: "We sent a confirmation link." });
    }
  };

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    const { error } = await signInWithGoogle();
    setSubmitting(false);
    if (error) {
      toast({ title: "Google sign-in error", description: error.message, variant: "destructive" });
    }
  };

  const handleResetPassword = async () => {
    if (!isValidEmail(email)) {
      toast({ title: "Enter your email first", description: "Provide a valid email to receive a reset link.", variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const { error } = await resetPassword(email);
    setSubmitting(false);
    if (error) {
      toast({ title: "Reset failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Reset email sent", description: "Check your inbox for the password reset link." });
  };

  const isRegister = mode === "register";

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="SweJobs home">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-semibold tracking-tight">{isRegister ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {isRegister ? "Track every application in one calm place. Free." : "Sign in to pick up where you left off."}
          </p>

          {googleAuthEnabled && (
            <div className="mt-8 space-y-6">
              <Button type="button" variant="outline" className="h-11 w-full gap-2" onClick={handleGoogleSignIn} disabled={submitting}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3 .8 3.7 1.5l2.5-2.4C16.6 3.6 14.5 2.7 12 2.7 6.9 2.7 2.7 6.9 2.7 12S6.9 21.3 12 21.3c6.9 0 8.6-4.8 8.6-7.3 0-.5-.1-.9-.1-1.3H12z" />
                </svg>
                Continue with Google
              </Button>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-border" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-background px-2 text-muted-foreground">or with email</span>
                </div>
              </div>
            </div>
          )}

          <form
            className={googleAuthEnabled ? "mt-6 space-y-4" : "mt-8 space-y-4"}
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit(mode);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="auth-email">Email</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="auth-password">Password</Label>
                {!isRegister ? (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
                    onClick={handleResetPassword}
                    disabled={submitting}
                  >
                    Forgot password?
                  </button>
                ) : null}
              </div>
              <Input
                id="auth-password"
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                className="h-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {isRegister ? <p className="text-xs text-muted-foreground">At least 6 characters.</p> : null}
            </div>
            <Button type="submit" className="h-11 w-full" disabled={submitting || !isValidEmail(email) || !password}>
              {submitting ? "One moment…" : isRegister ? "Create account" : "Sign in"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {isRegister ? "Already have an account? " : "New to SweJobs? "}
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => setMode(isRegister ? "login" : "register")}
            >
              {isRegister ? "Sign in" : "Create an account"}
            </button>
          </p>
        </div>

        <p className="text-xs text-muted-foreground">
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link> · Your data stays in your account.
        </p>
      </div>

      <aside className="relative hidden overflow-hidden border-l border-border bg-brand-soft lg:flex lg:flex-col lg:justify-center lg:px-16">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 left-10 h-72 w-72 rounded-full bg-sun/20 blur-3xl" />
        <div className="relative max-w-md">
          <p className="text-sm font-medium text-primary">For tech job seekers in Sweden</p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-tight">
            Fewer tabs. Fresher roles. Every application in one place.
          </h2>
          <ul className="mt-8 space-y-4 text-sm">
            {[
              "New roles every few hours from company career pages and JobTech",
              "Deadlines up front, so nothing closes on you",
              "A pipeline that asks if you applied, so it stays current",
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-3 w-3" />
                </span>
                <span className="text-foreground/80">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
