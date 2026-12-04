export type Kind = "anonymous" | "google";

export interface User {
  id: string;
  kind: Kind;
  email?: string;
  name?: string;
  picture?: string;
  pendingMerge?: boolean;
  lgpdContact?: string;
  termsVersion?: string;
  privacyVersion?: string;
  acceptedTermsVersion?: string;
  acceptedPrivacyVersion?: string;
  consentAt?: string;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  kind: "income" | "expense" | "both";
}

export interface Transaction {
  id: string;
  date: string;
  description: string;
  amountCents: number;
  type: "income" | "expense";
  categoryId?: string;
  paymentMethod: string;
  installments: number;
  installmentIndex: number;
  note?: string;
}

export interface SummaryRow {
  categoryId: string | null;
  name: string;
  color: string;
  expenseCents: number;
}

export interface Summary {
  month: string;
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
  byCategory: SummaryRow[];
}

export interface Goal {
  id: string;
  name: string;
  targetCents: number;
  deadline?: string;
  depositedCents: number;
  depositCount: number;
}

export interface Deposit {
  id: string;
  goalId: string;
  amountCents: number;
  date: string;
  note?: string;
}

export interface Debt {
  id: string;
  name: string;
  kind: "payable" | "receivable";
  totalCents: number;
  dueDate?: string;
  paidCents: number;
  remainingCents: number;
  paymentCount: number;
  settled: boolean;
}

export interface Payment {
  id: string;
  debtId: string;
  amountCents: number;
  date: string;
  note?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let csrfToken = "";
let csrfRequest: Promise<string> | null = null;
let sessionRequest: Promise<User> | null = null;

async function loadCsrf(): Promise<string> {
  const response = await fetch("/api/v1/auth/csrf", { credentials: "same-origin" });
  if (!response.ok) throw await toError(response);
  const data = (await response.json()) as { token: string };
  csrfToken = data.token;
  return csrfToken;
}

function csrf(): Promise<string> {
  if (csrfToken) return Promise.resolve(csrfToken);
  if (!csrfRequest) {
    csrfRequest = loadCsrf().finally(() => {
      csrfRequest = null;
    });
  }
  return csrfRequest;
}

async function toError(response: Response): Promise<ApiError> {
  let code = "unknown";
  let message = "Falha na requisição.";
  try {
    const data = (await response.json()) as { error?: { code?: string; message?: string } };
    if (data.error?.code) code = data.error.code;
    if (data.error?.message) message = data.error.message;
  } catch {
    // resposta sem JSON
  }
  return new ApiError(response.status, code, message);
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  const isForm = init.body instanceof FormData;
  if (method !== "GET" && method !== "HEAD") {
    headers.set("X-CSRF-Token", await csrf());
  }
  if (!isForm && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch("/api/v1" + path, {
    ...init,
    method,
    headers,
    credentials: "same-origin"
  });
  if (response.status === 401) {
    csrfToken = "";
    throw new ApiError(401, "unauthorized", "Sessão expirada.");
  }
  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function bootstrapSession(): Promise<User> {
  // StrictMode monta o efeito duas vezes. Reusar a sessão em andamento e a já
  // resolvida evita criar uma segunda sessão anônima e invalidar o CSRF em cache.
  if (!sessionRequest) sessionRequest = loadSession();
  return sessionRequest;
}

async function loadSession(): Promise<User> {
  try {
    return await api<User>("/auth/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      // Sessão anônima é o único POST sem CSRF: ainda não existe sessão para assinar.
      const response = await fetch("/api/v1/auth/anonymous", {
        method: "POST",
        credentials: "same-origin"
      });
      if (!response.ok) throw await toError(response);
      const user = (await response.json()) as User;
      await csrf();
      return user;
    }
    throw error;
  }
}

export function resetCsrf() {
  csrfToken = "";
  csrfRequest = null;
  sessionRequest = null;
}

export async function fetchBlob(path: string, withCsrf = false): Promise<Blob> {
  const headers = new Headers();
  if (withCsrf) headers.set("X-CSRF-Token", await csrf());
  const response = await fetch("/api/v1" + path, { headers, credentials: "same-origin" });
  if (!response.ok) throw await toError(response);
  return response.blob();
}

export async function downloadFile(path: string, filename: string, withCsrf = false) {
  const blob = await fetchBlob(path, withCsrf);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
