export type SafeUser = {
  id: number;
  name: string;
  email: string;
};

export type LaravelApiResource<T> = {
  data: T;
};

export type AuthenticationResponse = LaravelApiResource<SafeUser> & {
  token: string;
};

export type LaravelValidationErrors = {
  message: string;
  errors: Record<string, string[]>;
};

export type ApiErrorResponse = {
  message: string;
  errors?: LaravelValidationErrors["errors"];
};
