"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, ApiNetworkError } from "@/lib/api/client";
import { useAuth } from "@/app/providers";
import { LanguageSelector, useLanguage } from "@/lib/i18n";
import PwaInstallButton from "../pwa-install";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function translateLaravelError(
  field: string,
  message: string,
  t: ReturnType<typeof useLanguage>["t"],
): string {
  const normalizedMessage = message.toLowerCase();
  const label =
    field === "name"
      ? t("auth.name")
      : field === "email"
        ? t("auth.email")
        : field === "password"
          ? t("auth.password")
          : field === "password_confirmation"
            ? t("auth.confirmPassword")
            : t("common.application");

  if (
    field === "email" &&
    /(taken|already|unique)/.test(normalizedMessage)
  ) {
    return t("auth.emailTaken");
  }
  if (
    (field === "password" || field === "password_confirmation") &&
    /(confirmation|confirmed|match)/.test(normalizedMessage)
  ) {
    return t("auth.passwordMismatch");
  }
  if (
    field === "password" &&
    /(at least|minimum|8 characters)/.test(normalizedMessage)
  ) {
    return t("auth.passwordMin");
  }
  if (/required/.test(normalizedMessage)) {
    if (field === "name") return t("auth.nameRequired");
    if (field === "email") return t("auth.emailRequired");
    if (field === "password") return t("auth.passwordRequired");
    if (field === "password_confirmation") return t("auth.confirmPasswordRequired");
    return t("auth.fieldRequired");
  }
  if (field === "email" && /(valid|email address)/.test(normalizedMessage)) {
    return t("auth.invalidEmail");
  }
  if (/(greater than|maximum|max:|255 characters)/.test(normalizedMessage)) {
    if (field === "name") return t("auth.nameMax");
    if (field === "email") return t("auth.emailMax");
    if (field === "password") return t("auth.passwordMax");
    return `${label}: ${t("auth.credentialsLength")}`;
  }

  return t("auth.registerCheck");
}

function getRegistrationErrorMessages(
  error: unknown,
  t: ReturnType<typeof useLanguage>["t"],
): string[] {
  if (error instanceof ApiError) {
    if (error.status === 422) {
      const messages = Object.entries(error.errors ?? {}).flatMap(
        ([field, fieldErrors]) =>
          fieldErrors.map((message) => translateLaravelError(field, message, t)),
      );

      return messages.length > 0
        ? Array.from(new Set(messages))
        : [t("auth.registerCheck")];
    }
    if (error.status === 429) {
      return [t("auth.tooManyAttempts")];
    }
    if (error.status >= 500) {
      return [t("auth.serviceUnavailable")];
    }
  }

  if (error instanceof ApiNetworkError) {
    return [t("auth.networkError")];
  }

  return [t("auth.registerFailed")];
}

function AtelierBrand() {
  const { t } = useLanguage();
  return (
    <Link
      href="/"
      aria-label={t("nav.home")}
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
          {t("auth.brandWholesale")}
        </span>
      </span>
    </Link>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const { register, isLoading } = useAuth();
  const { t } = useLanguage();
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
      validationErrors.push(t("auth.nameRequired"));
    } else if (normalizedName.length > 255) {
      validationErrors.push(t("auth.nameMax"));
    }
    if (!normalizedEmail) {
      validationErrors.push(t("auth.emailRequired"));
    } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
      validationErrors.push(t("auth.invalidEmail"));
    } else if (normalizedEmail.length > 255) {
      validationErrors.push(t("auth.emailMax"));
    }
    if (!password) {
      validationErrors.push(t("auth.passwordRequired"));
    } else if (password.length < 8) {
      validationErrors.push(t("auth.passwordMin"));
    } else if (password.length > 255) {
      validationErrors.push(t("auth.passwordMax"));
    }
    if (!passwordConfirmation) {
      validationErrors.push(t("auth.confirmPasswordRequired"));
    } else if (password !== passwordConfirmation) {
      validationErrors.push(t("auth.passwordMismatch"));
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
      setErrors(getRegistrationErrorMessages(requestError, t));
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
        <div className="mb-4 flex justify-end gap-2">
          <PwaInstallButton />
          <LanguageSelector />
        </div>
        <AtelierBrand />
        <section className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-sm sm:p-8">
          <p className="eyebrow mb-2">{t("auth.professionalSpace")}</p>
          <h1 className="mb-2 text-2xl font-semibold tracking-tight text-[var(--ink)]">
            {t("auth.registerTitle")}
          </h1>
          <p className="mb-7 text-sm leading-6 text-[var(--muted)]">
            {t("auth.registerSubtitle")}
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
                {t("auth.name")}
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
                {t("auth.email")}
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
                {t("auth.password")}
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
                {t("auth.minimumCharacters")}
              </p>
            </div>

            <div>
              <label
                htmlFor="password_confirmation"
                className="block text-sm font-medium text-[var(--ink)]"
              >
                {t("auth.confirmPassword")}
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
                <p className="mb-1 font-medium">{t("auth.checkInformation")}</p>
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
              {isBusy ? t("auth.creating") : t("auth.createMyAccount")}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[var(--muted)]">
            {t("auth.hasAccount")}{" "}
            <Link
              href="/login"
              className="font-semibold text-[var(--green)] underline-offset-4 hover:underline"
            >
              {t("auth.loginLink")}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
