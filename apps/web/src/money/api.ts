import type {
  MoneyBillInput,
  MoneyBillPatch,
  MoneyCycleResponse,
  MoneyEntryInput,
  MoneyEntryPatch,
  MoneyEntryResponse,
  MoneyTargetKey,
  MoneyYearResponse,
} from "@flaremo/contracts";
import { apiRequest } from "@/api/client";

// The money tracker's HTTP client (fork-owned add-on,
// docs/fork-money-tracker.md): a thin typed layer over `apiRequest`. Amounts are
// integer øre; the server owns every rule.

const MONEY_API = "/api/app/money";

const send = <T>(method: string, path: string, body?: unknown) =>
  apiRequest<T>(`${MONEY_API}${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const entryPath = (id: string) => `/entries/${encodeURIComponent(id)}`;
const billPath = (id: string) => `/bills/${encodeURIComponent(id)}`;

export const moneyFetchCycle = (day?: string) =>
  apiRequest<MoneyCycleResponse>(
    `${MONEY_API}/cycle${day ? `?${new URLSearchParams({ day })}` : ""}`,
  );

export const moneyFetchYear = (year: number) =>
  apiRequest<MoneyYearResponse>(`${MONEY_API}/year?year=${year}`);

export const moneyCreateEntryRequest = (input: MoneyEntryInput) =>
  send<MoneyEntryResponse>("POST", "/entries", input);

// `keepalive`: a tab closed right after an answer still saves it (the body is
// far under the browsers' 64 KB cap).
export const moneyUpdateEntryRequest = (id: string, patch: MoneyEntryPatch) =>
  apiRequest<MoneyEntryResponse>(`${MONEY_API}${entryPath(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
    keepalive: true,
  });

export const moneyDeleteEntryRequest = (id: string) =>
  send<MoneyEntryResponse>("DELETE", entryPath(id));

export const moneyRestoreEntryRequest = (id: string) =>
  send<MoneyEntryResponse>("POST", `${entryPath(id)}/restore`);

export const moneySetTargetRequest = (
  key: MoneyTargetKey,
  amount_ore: number,
) => send("PUT", `/targets/${key}`, { amount_ore });

export const moneyCreateBillRequest = (bill: MoneyBillInput) =>
  send("POST", "/bills", bill);

export const moneyUpdateBillRequest = (id: string, patch: MoneyBillPatch) =>
  send("PATCH", billPath(id), patch);

export const moneySetBillPaidRequest = (
  id: string,
  cycle_start: string,
  paid: boolean,
) => send("PUT", `${billPath(id)}/payment`, { cycle_start, paid });

export const moneySaveBankRequest = (day: string, amount_ore: number) =>
  send("PUT", "/bank", { day, amount_ore });

/** Moves the first day of the cycle named `month` of `year`. */
export const moneySetCycleStartRequest = (
  year: number,
  month: number,
  start: string,
) => send("PUT", `/cycles/${year}/${month}/start`, { start });
