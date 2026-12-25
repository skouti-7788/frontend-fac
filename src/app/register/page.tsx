"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, ApiNetworkError } from "@/lib/api/client";
import { useAuth } from "@/app/providers";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELD_LABELS: Record<string, string> = {
  name: "Le nom",
  email: "L’adresse e-mail",
  password: "Le mot de passe",
  password_confirmation: "La confirmation du mot de passe",
};

function translateLaravelError(field: string, message: string): string {
  const normalizedMessage = message.toLowerCase();
  const label = FIELD_LABELS[field] ?? "Cette information";

  if (
    field === "email" &&
    /(taken|already|unique)/.test(normalizedMessage)
  ) {
    return "Cette adresse e-mail est déjà utilisée.";
  }
  if (
    (field === "password" || field === "password_confirmation") &&
    /(confirmation|confirmed|match)/.test(normalizedMessage)
  ) {
    return "La confirmation ne correspond pas au mot de passe.";
  }
  if (
    field === "password" &&
    /(at least|minimum|8 characters)/.test(normalizedMessage)
  ) {
    return "Le mot de passe doit contenir au moins 8 caractères.";
  }
  if (/required/.test(normalizedMessage)) {
    return `${label} est obligatoire.`;
  }
  if (field === "email" && /(valid|email address)/.test(normalizedMessage)) {
    return "Saisissez une adresse e-mail valide.";
  }
  if (/(greater than|maximum|max:|255 characters)/.test(normalizedMessage)) {
    return `${label} ne peut pas dépasser 255 caractères.`;
  }

  return `${label} : vérifiez cette valeur et réessayez.`;
}

function getRegistrationErrorMessages(error: unknown): string[] {
  if (error instanceof ApiError) {
    if (error.status === 422) {
      const messages = Object.entries(error.errors ?? {}).flatMap(
        ([field, fieldErrors]) =>
          fieldErrors.map((message) => translateLaravelError(field, message)),
      );

      return messages.length > 0
        ? Array.from(new Set(messages))
        : ["Vérifiez les informations saisies et réessayez."];
    }
    if (error.status === 429) {
      return ["Trop de tentatives. Veuillez patienter avant de réessayer."];
    }
    if (error.status >= 500) {
      return ["Le service est momentanément indisponible. Réessayez plus tard."];
    }
  }

  if (error instanceof ApiNetworkError) {
    return ["Impossible de contacter le service. Vérifiez votre connexion et réessayez."];
  }

  return ["La création du compte a échoué. Veuillez réessayer."];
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

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading } = useAuth();
  const submissionInProgress = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const isBusy = isSubmitting || isLoading;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (submissionInProgress.current || isLoading) {
      return;
    }

    setErrors([]);
    const normalizedName = name.trim();
    const normalizedEmail = email.trim();
    const validationErrors: string[] = [];

    if (!normalizedName) {
      validationErrors.push("Le nom est obligatoire.");
    } else if (normalizedName.length > 255) {
      validationErrors.push("Le nom ne peut pas dépasser 255 caractères.");
    }
    if (!normalizedEmail) {
      validationErrors.push("L’adresse e-mail est obligatoire.");
    } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
      validationErrors.push("Saisissez une adresse e-mail valide.");
    } else if (normalizedEmail.length > 255) {
      validationErrors.push("L’adresse e-mail ne peut pas dépasser 255 caractères.");
    }
    if (!password) {
      validationErrors.push("Le mot de passe est obligatoire.");
    } else if (password.length < 8) {
      validationErrors.push("Le mot de passe doit contenir au moins 8 caractères.");
    } else if (password.length > 255) {
      validationErrors.push("Le mot de passe ne peut pas dépasser 255 caractères.");
    }
    if (!passwordConfirmation) {
      validationErrors.push("La confirmation du mot de passe est obligatoire.");
    } else if (password !== passwordConfirmation) {
      validationErrors.push("La confirmation ne correspond pas au mot de passe.");
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    submissionInProgress.current = true;
    setIsSubmitting(true);

    try {
      await register(
        normalizedName,
        normalizedEmail,
        password,
        passwordConfirmation,
      );
      router.replace("/");
    } catch (requestError) {
      setErrors(getRegistrationErrorMessages(requestError));
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  }

  function clearErrors(): void {
    setErrors([]);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--canvas)] px-4 py-10">
      <div className="w-full max-w-md">
        <AtelierBrand />
        <section className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-sm sm:p-8">
          <p className="eyebrow mb-2">ESPACE PROFESSIONNEL</p>
          <h1 className="mb-2 text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Créer un compte
          </h1>
          <p className="mb-7 text-sm leading-6 text-[var(--muted)]">
            Créez votre compte pour commencer à gérer vos factures.
          </p>

          <form
            noValidate
            onSubmit={handleSubmit}
            className="space-y-4"
            aria-busy={isBusy}
          >
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Nom
              </label>
              <input
                id="name"
                name="name"
                type="text"
                autoComplete="name"
                required
                maxLength={255}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  clearErrors();
                }}
                disabled={isBusy}
                aria-invalid={errors.length > 0}
                aria-describedby={errors.length > 0 ? "register-errors" : undefined}
                className="mt-2 h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-soft)] disabled:opacity-60"
              />
            </div>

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
                  clearErrors();
                }}
                disabled={isBusy}
                aria-invalid={errors.length > 0}
                aria-describedby={errors.length > 0 ? "register-errors" : undefined}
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
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={255}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearErrors();
                }}
                disabled={isBusy}
                aria-invalid={errors.length > 0}
                aria-describedby={errors.length > 0 ? "register-errors" : undefined}
                className="mt-2 h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-soft)] disabled:opacity-60"
              />
              <p className="mt-2 text-xs text-[var(--muted)]">
                8 caractères minimum.
              </p>
            </div>

            <div>
              <label
                htmlFor="password_confirmation"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                Confirmer le mot de passe
              </label>
              <input
                id="password_confirmation"
                name="password_confirmation"
                type="password"
                autoComplete="new-password"
                required
                maxLength={255}
                value={passwordConfirmation}
                onChange={(event) => {
                  setPasswordConfirmation(event.target.value);
                  clearErrors();
                }}
                disabled={isBusy}
                aria-invalid={errors.length > 0}
                aria-describedby={errors.length > 0 ? "register-errors" : undefined}
                className="mt-2 h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green-soft)] disabled:opacity-60"
              />
            </div>

            {errors.length > 0 && (
              <div
                id="register-errors"
                role="alert"
                aria-live="polite"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm leading-5 text-red-800"
              >
                <p className="mb-1 font-medium">Vérifiez les informations saisies :</p>
                <ul className="list-inside list-disc space-y-1">
                  {errors.map((message, index) => (
                    <li key={`${index}-${message}`}>{message}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              aria-busy={isBusy}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--green)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--green-dark)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBusy ? "Création en cours…" : "Créer mon compte"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[var(--muted)]">
            Vous avez déjà un compte ?{" "}
            <Link
              href="/login"
              className="font-semibold text-[var(--green)] underline-offset-4 hover:underline"
            >
              Se connecter
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
