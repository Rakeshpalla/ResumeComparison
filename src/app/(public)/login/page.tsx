"use client";

import { useState, useEffect } from "react";

type FormState = "login" | "register";

export default function LoginPage() {
  const [mode, setMode] = useState<FormState>("login");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dbUnavailable, setDbUnavailable] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (!data.ok) setDbUnavailable(data.error || "Database unavailable.");
      })
      .catch(() => setDbUnavailable("Could not reach server."));
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    const formData = new FormData(event.currentTarget);
    const payload = {
      email: String(formData.get("email") || "").trim(),
      password: String(formData.get("password") || "")
    };

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "Authentication failed.");
      }

      // Use replace instead of href for faster navigation
      window.location.replace("/upload");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error.");
      setLoading(false);
    }
  }

  const isLogin = mode === "login";
  return (
    <div className="bg-sand py-10 md:py-14">
      <div className="mx-auto w-[min(100%-2.5rem,27.5rem)]">
        <h1 className="title">{isLogin ? "Sign in" : "Create an account"}</h1>
        {dbUnavailable && (
          <div role="alert" className="mt-5 rounded-xl bg-warn-soft px-5 py-4">
            <p className="font-bold text-warn">Sign-in isn&apos;t working right now</p>
            <p>{process.env.NODE_ENV === "production" ? "Please try again in a few minutes." : `${dbUnavailable} In the project folder run: docker compose up -d`}</p>
          </div>
        )}
        <form className="mt-6 space-y-5 rounded-2xl bg-white p-5 md:p-7" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="email" className="mb-1.5 block font-semibold">Email address</label>
            <input id="email" className="input" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
          </div>
          <div>
            <label htmlFor="password" className="mb-1.5 block font-semibold">Password</label>
            <input
              id="password"
              className="input"
              name="password"
              type="password"
              autoComplete={isLogin ? "current-password" : "new-password"}
              placeholder="••••••••"
              required
              minLength={8}
            />
            {!isLogin && <p className="mt-1.5 text-[0.9375rem] text-muted">Use at least 8 characters.</p>}
          </div>
          {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-bad">{error}</p>}
          <button className="btn w-full" disabled={loading} type="submit">
            {isLogin ? (loading ? "Signing in" : "Sign in") : loading ? "Creating your account" : "Create your account"}
          </button>
        </form>
        <button
          className="link mt-5 py-2"
          type="button"
          onClick={() => {
            setMode(isLogin ? "register" : "login");
            setError(null);
          }}
        >
          {isLogin ? "Create an account" : "I already have an account"}
        </button>
      </div>
    </div>
  );
}
