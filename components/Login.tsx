"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getBrowserSupabase } from "@/lib/supabase/browser";

function GoogleIcon() {
  return (
    <svg className="login-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#fff"
        opacity="0.85"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#fff"
        opacity="0.6"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#fff"
        opacity="0.7"
        d="M5.84 14.1a6.58 6.58 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#fff"
        opacity="0.45"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52Z"
      />
    </svg>
  );
}

function GithubIcon() {
  return (
    <svg className="login-icon" viewBox="0 0 24 24" fill="#e6e9f0" aria-hidden="true">
      <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85V21c0 .27.18.58.69.48A10 10 0 0 0 22 12 10 10 0 0 0 12 2Z" />
    </svg>
  );
}

export default function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("error") || "");
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // mode=reset: the user came back from a password-reset email and is signed
  // in; ask for the new password.
  const resetting = params.get("mode") === "reset";

  const configured = isSupabaseConfigured();

  function nextPath(): string {
    const n = params.get("next") || "/";
    return n.startsWith("/") && !n.startsWith("//") ? n : "/";
  }

  function fail(e: unknown) {
    setBusy(false);
    setError(e instanceof Error ? e.message : "Sign-in failed");
  }

  async function oauth(provider: "google" | "github") {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setError("");
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`;
    const { error: err } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    // On success the browser leaves this page for the provider.
    if (err) fail(err);
  }

  async function onEmail(e: FormEvent) {
    e.preventDefault();
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setError("");
    setNotice("");
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) {
      fail(
        err.code === "invalid_credentials"
          ? new Error("Wrong email or password. If you used email sign-in before the move to the new server, use \u201cForgot password?\u201d once.")
          : err
      );
      return;
    }
    router.replace(nextPath());
    router.refresh();
  }

  async function onForgot() {
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    if (!email) {
      setError("Enter your email first, then choose \u201cForgot password?\u201d.");
      return;
    }
    setError("");
    setBusy(true);
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent("/login?mode=reset")}`;
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setNotice("If that email has an account, a link to set a new password is on its way.");
  }

  async function onNewPassword(e: FormEvent) {
    e.preventDefault();
    const supabase = getBrowserSupabase();
    if (!supabase) return;
    setError("");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      fail(err);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  if (resetting) {
    return (
      <main className="login-screen">
        <div className="login-card">
          <h1 className="login-title">Set a new password</h1>
          <form onSubmit={onNewPassword}>
            <div className="login-fields">
              <div className="field">
                <label htmlFor="new-password">New password</label>
                <input
                  id="new-password"
                  type="password"
                  value={password}
                  minLength={6}
                  disabled={busy || !configured}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !configured || !password}>
                {busy ? "Saving…" : "Save password"}
              </button>
            </div>
          </form>
          {error && <div className="login-error">{error}</div>}
        </div>
      </main>
    );
  }

  return (
    <main className="login-screen">
      <div className="login-card">
        <div className="brand">
          <div className="logo">W</div>
          <div>
            <div className="title">WebWallpaper Theme Studio</div>
            <div className="sub">create HTML5 and video wallpapers</div>
          </div>
        </div>

        <h1 className="login-title">Sign in</h1>
        <p className="login-sub">Your themes are saved to your account and stay private to you.</p>

        <div className="login-providers">
          <button
            type="button"
            className="btn btn-primary btn-block"
            disabled={busy || !configured}
            onClick={() => oauth("google")}
          >
            <GoogleIcon />
            Continue with Google
          </button>
          <button
            type="button"
            className="btn btn-block"
            disabled={busy || !configured}
            onClick={() => oauth("github")}
          >
            <GithubIcon />
            Continue with GitHub
          </button>
        </div>

        <div className="login-divider">or use email</div>

        <form onSubmit={onEmail}>
          <div className="login-fields">
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                disabled={busy || !configured}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                disabled={busy || !configured}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !configured}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
            <button type="button" className="btn" disabled={busy || !configured} onClick={onForgot}>
              Forgot password?
            </button>
          </div>
        </form>

        {error && <div className="login-error">{error}</div>}
        {notice && <div className="login-note">{notice}</div>}

        {!configured && (
          <div className="login-note warn">
            Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to enable sign-in.
          </div>
        )}
      </div>
    </main>
  );
}