"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, ApiNetworkError } from "@/lib/api/client";
import { useAuth } from "@/app/providers";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getLoginErrorMessage(error: unknown): string {
  if (error instanceof ApiNetworkError) {
    return "Impossible de contacter le service. Vérifiez votre connexion et réessayez.";
  }

  if (error instanceof ApiError) {
    if (error.status === 401) {
      return "Adresse e-mail ou mot de passe incorrect.";
    }
    if (error.status === 422) {
      return "Vérifiez votre adresse e-mail et votre mot de passe.";
    }
    if (error.status === 429) {
      return "Trop de tentatives. Veuillez patienter avant de réessayer.";
    }
    if (error.status >= 500) {
      return "Le service est momentanément indisponible. Réessayez plus tard.";
    }
  }

  return "La connexion a échoué. Veuillez réessayer.";
}

function AtelierBrand() {
  return (
    <Link
      href="/"
      aria-label="Atelier, accueil"
      className="mx-auto mb-8 flex w-fit items-center gap-3 text-[var(--ink)] no-underline"
    >
      <span className="grid size-11 place-items-center rounded-xl bg-[var(--green)] text-white">
        <svg
          aria-hidden="true"
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m12 3 9 5-9 5-9-5 9-5Z" />
          <path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9" />
        </svg>
      </span>
      <span>
        <span className="block text-xl font-bold tracking-tight">Atelier</span>
        <span className="mt-0.5 block text-[9px] font-bold tracking-[0.15em] text-[var(--muted)]">
          FACTURES DE GROS
        </span>
      </span>
    </Link>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading } = useAuth();
  const submissionInProgress = useRef(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const isBusy = isSubmitting || isLoading;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submissionInProgress.current || isLoading) {
      return;
    }

    setError("");
    const normalizedEmail = email.trim();

    if (!normalizedEmail || !password) {
      setError("Renseignez votre adresse e-mail et votre mot de passe.");
      return;
    }
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError("Saisissez une adresse e-mail valide.");
      return;
    }
    if (normalizedEmail.length > 255 || password.length > 255) {
      setError("L’adresse e-mail et le mot de passe ne peuvent pas dépasser 255 caractères.");
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);

    try {
      await login(normalizedEmail, password);
      router.replace("/");
    } catch (requestError) {
      setError(getLoginErrorMessage(requestError));
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-4 py-10">
      <div className="w-full max-w-md">
        <AtelierBrand />
        <section className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-sm sm:p-8">
          <p className="eyebrow mb-2">ESPACE PROFESSIONNEL</p>
          <h1 className="mb-2 text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Connexion
          </h1>
          <p className="mb-7 text-sm leading-6 text-[var(--muted)]">
            Connectez-vous pour retrouver votre espace de facturation.
          </p>

          <form noValidate onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Adresse e-mail
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={255}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError("");
                }}
                disabled={isBusy}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
                className="mt-2 h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-soft)] disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Mot de passe
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={255}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                disabled={isBusy}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error" : undefined}
                className="mt-2 h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-soft)] disabled:opacity-60"
              />
            </div>

            {error && (
              <p
                id="login-error"
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm leading-5 text-red-800"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isBusy}
              aria-busy={isBusy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--green)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--green-dark)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBusy ? "Connexion en cours…" : "Se connecter"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[var(--muted)]">
            Vous n’avez pas encore de compte ?{" "}
            <Link
              href="/register"
              className="font-semibold text-[var(--green)] underline-offset-4 hover:underline"
            >
              Créer un compte
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
