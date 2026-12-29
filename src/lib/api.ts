import { useQuery } from "@tanstack/react-query";

export type User = {
  id: number;
  name: string;
  email: string;
  role: "employee" | "admin";
};

export class ApiError extends Error {}

// Calls the app's own API. A refused request throws an ApiError with the server's plain-words message.
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    throw new ApiError(data.error ?? "Something went wrong. Try again.");
  }
  return data as T;
}

/** The signed-in user from the server, or null when nobody is signed in. */
export function useCurrentUser() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<{ user: User | null }>("/api/auth/me"),
    retry: false,
  });
}
