import type { LaravelValidationErrors } from "./types";

export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type ApiRequestOptions = {
  method?: ApiMethod;
  token?: string;
  body?: unknown;
  signal?: AbortSignal;
};

export type AuthenticatedApiRequest = <T>(
  path: string,
  options?: Omit<ApiRequestOptions, "token">,
) => Promise<T | undefined>;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: LaravelValidationErrors["errors"],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ApiNetworkError extends Error {
  constructor() {
    super(
      "The API could not be reached. Check the backend URL, CORS configuration, and network connection.",
    );
    this.name = "ApiNetworkError";
  }
}

function getApiBaseUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (!configuredUrl) {
    throw new Error(
      "NEXT_PUBLIC_API_BASE_URL must be configured before making API requests.",
    );
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(configuredUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must be a valid absolute URL.");
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_API_BASE_URL must use HTTP or HTTPS.");
  }

  return configuredUrl.replace(/\/+$/, "");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidationErrorMap(
  value: unknown,
): value is LaravelValidationErrors["errors"] {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (messages) =>
        Array.isArray(messages) &&
        messages.every((message) => typeof message === "string"),
    )
  );
}

function defaultErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return "Authentication is required or the token is invalid.";
    case 404:
      return "The requested resource was not found.";
    case 422:
      return "The submitted data is invalid.";
    case 429:
      return "Too many requests. Try again later.";
    case 500:
      return "The server could not complete the request.";
    default:
      return `The API request failed with status ${status}.`;
  }
}

async function createApiError(response: Response): Promise<ApiError> {
  if (response.status !== 422) {
    return new ApiError(response.status, defaultErrorMessage(response.status));
  }

  const body: unknown = await response.json().catch(() => null);
  const message =
    isRecord(body) && typeof body.message === "string"
      ? body.message
      : defaultErrorMessage(response.status);
  const errors =
    isRecord(body) && isValidationErrorMap(body.errors) ? body.errors : undefined;

  return new ApiError(response.status, message, errors);
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T | undefined> {
  const baseUrl = getApiBaseUrl();
  const endpoint = path.replace(/^\/+/, "");
  const headers = new Headers({
    Accept: "application/json",
  });
  const method = options.method ?? "GET";
  const request: RequestInit = {
    method,
    headers,
    signal: options.signal,
    cache: "no-store",
  };

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  if (options.body !== undefined) {
    const jsonBody = JSON.stringify(options.body);

    if (jsonBody === undefined) {
      throw new TypeError("The API request body must be JSON serializable.");
    }

    headers.set("Content-Type", "application/json");
    request.body = jsonBody;
  }

  let response: Response;

  try {
    response = await fetch(`${baseUrl}/${endpoint}`, request);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }

    throw new ApiNetworkError();
  }

  if (!response.ok) {
    throw await createApiError(response);
  }

  if (response.status === 204) {
    return undefined;
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, "The API returned an invalid JSON response.");
  }
}
