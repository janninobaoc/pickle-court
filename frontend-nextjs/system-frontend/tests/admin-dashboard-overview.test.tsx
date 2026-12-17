import type { ReactElement, ReactNode } from "react";
import { isValidElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminDashboardOverview from "../app/components/admin-dashboard-overview";
import RecentBookingsTable from "../app/components/recent-bookings-table";
import StatCard from "../app/components/stat-card";
import {
  AdminDashboardApiError,
  type AdminDashboardSummary,
} from "../app/lib/admin-dashboard-api";

type HookHarness = {
  cursor: number;
  slots: unknown[];
  effects: Array<() => void | (() => void)>;
};

type ElementProps = {
  children?: ReactNode;
  [key: string]: unknown;
};

const harness = vi.hoisted(() => ({
  activeHooks: null as HookHarness | null,
  useState: vi.fn(),
  useEffect: vi.fn(),
  getSummary: vi.fn(),
  refreshUser: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (...args: unknown[]) => harness.useState(...args),
    useEffect: (...args: unknown[]) => harness.useEffect(...args),
  };
});

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({ refreshUser: harness.refreshUser }),
}));

vi.mock("../app/lib/admin-dashboard-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../app/lib/admin-dashboard-api")>();
  return {
    ...actual,
    getAdminDashboardSummary: () => harness.getSummary(),
  };
});

const summary: AdminDashboardSummary = {
  total_bookings: 28,
  pending_bookings: 6,
  today_bookings: 3,
  total_courts: 12,
  available_courts: 8,
  recent_bookings: [{
    id: 1047,
    booking_date: "2026-12-10",
    start_time: "11:30:00",
    status: "pending",
    user: { name: "Mia Santos" },
    court: { name: "Court 01" },
  }],
};

function createHookHarness(): HookHarness {
  return { cursor: 0, slots: [], effects: [] };
}

function renderOverview(hooks: HookHarness) {
  harness.activeHooks = hooks;
  hooks.cursor = 0;
  hooks.effects = [];
  return AdminDashboardOverview();
}

function allElements(node: ReactNode): ReactElement<ElementProps>[] {
  if (Array.isArray(node)) return node.flatMap((child) => allElements(child));
  if (!isValidElement(node)) return [];

  const element = node as ReactElement<ElementProps>;
  return [element, ...allElements(element.props.children)];
}

function textContent(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (isValidElement(node)) return textContent((node.props as ElementProps).children);
  return "";
}

function findElement(
  node: ReactNode,
  predicate: (element: ReactElement<ElementProps>) => boolean,
) {
  return allElements(node).find(predicate);
}

function statCards(tree: ReactNode) {
  return allElements(tree)
    .filter((element) => element.type === StatCard)
    .map((element) => element.props);
}

function recentBookingsProps(tree: ReactNode): ElementProps {
  const element = findElement(tree, (candidate) => candidate.type === RecentBookingsTable);
  if (!element) throw new Error("Expected the recent bookings section.");
  return element.props;
}

async function runSummaryEffect(hooks: HookHarness) {
  const effect = hooks.effects[0];
  if (!effect) throw new Error("Expected the dashboard summary loading effect.");
  effect();
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  harness.useState.mockImplementation((initialValue: unknown) => {
    const hooks = harness.activeHooks;
    if (!hooks) throw new Error("Expected an active dashboard hook harness.");

    const index = hooks.cursor++;
    if (index === hooks.slots.length) hooks.slots.push(initialValue);

    return [hooks.slots[index], (nextValue: unknown) => {
      const currentValue = hooks.slots[index];
      hooks.slots[index] = typeof nextValue === "function"
        ? (nextValue as (current: unknown) => unknown)(currentValue)
        : nextValue;
    }];
  });
  harness.useEffect.mockImplementation((effect: () => void | (() => void)) => {
    const hooks = harness.activeHooks;
    if (!hooks) throw new Error("Expected an active dashboard hook harness.");
    hooks.effects.push(effect);
  });
  harness.getSummary.mockReset();
  harness.refreshUser.mockReset();
});

describe("Admin Dashboard Overview", () => {
  it("shows loading indicators without presenting zero values as loaded data", async () => {
    let resolveSummary!: (value: AdminDashboardSummary) => void;
    harness.getSummary.mockReturnValueOnce(new Promise<AdminDashboardSummary>((resolve) => {
      resolveSummary = resolve;
    }));
    const hooks = createHookHarness();

    const initialTree = renderOverview(hooks);
    expect(statCards(initialTree).map((card) => card.value)).toEqual(["—", "—", "—", "—"]);
    expect(statCards(initialTree).every((card) => card.detail === "Loading dashboard summary...")).toBe(true);
    expect(recentBookingsProps(initialTree).isLoading).toBe(true);

    await runSummaryEffect(hooks);
    resolveSummary(summary);
    await Promise.resolve();
    await Promise.resolve();
    const loadedTree = renderOverview(hooks);
    expect(statCards(loadedTree).map((card) => card.value)).toEqual([
      "28",
      "6",
      "3",
      "8 / 12 courts",
    ]);
  });

  it("shows all summary metrics, latest booking details, and the existing quick-action routes", async () => {
    harness.getSummary.mockResolvedValueOnce(summary);
    const hooks = createHookHarness();
    renderOverview(hooks);
    await runSummaryEffect(hooks);

    const tree = renderOverview(hooks);
    expect(statCards(tree).map(({ label, value, detail }) => ({ label, value, detail }))).toEqual([
      { label: "Total Bookings", value: "28", detail: "Across the platform" },
      { label: "Pending Bookings", value: "6", detail: "Awaiting scheduled status progression" },
      { label: "Today's Bookings", value: "3", detail: "Scheduled for today" },
      { label: "Court Availability", value: "8 / 12 courts", detail: "Currently available" },
    ]);
    expect(textContent(tree)).not.toContain("Estimated Revenue");

    const recent = recentBookingsProps(tree);
    expect(recent.bookings).toEqual(summary.recent_bookings);
    const table = RecentBookingsTable(recent as never);
    expect(textContent(table)).toContain("Latest bookings");
    expect(textContent(table)).toContain("#BK-1047");
    expect(textContent(table)).toContain("Mia Santos");
    expect(textContent(table)).toContain("Court 01");
    expect(textContent(table)).toContain("Dec 10, 2026");
    expect(textContent(table)).toContain("11:30 AM");
    expect(textContent(table)).toContain("Pending");

    const quickActionLinks = allElements(tree)
      .filter((element) => typeof element.props.href === "string")
      .map((element) => ({ href: element.props.href, description: textContent(element.props.children) }));
    expect(quickActionLinks).toEqual([
      { href: "/admin/bookings", description: "Manage bookingsBrowse reservation records and statuses" },
      { href: "/admin/courts", description: "Manage courtsEdit court details and availability" },
      { href: "/admin/customers", description: "View customersCustomer directory is not available yet" },
    ]);
  });

  it("displays genuine zero values and an empty recent-bookings state", async () => {
    harness.getSummary.mockResolvedValueOnce({
      total_bookings: 0,
      pending_bookings: 0,
      today_bookings: 0,
      total_courts: 0,
      available_courts: 0,
      recent_bookings: [],
    });
    const hooks = createHookHarness();
    renderOverview(hooks);
    await runSummaryEffect(hooks);

    const tree = renderOverview(hooks);
    expect(statCards(tree).map((card) => card.value)).toEqual(["0", "0", "0", "0 / 0 courts"]);
    expect(textContent(RecentBookingsTable(recentBookingsProps(tree) as never))).toContain("No bookings yet.");
  });

  it("shows API errors, refreshes authentication on 401, and retries the summary request", async () => {
    harness.getSummary
      .mockRejectedValueOnce(new AdminDashboardApiError(
        "Your authentication could not be verified. Please sign in again.",
        401,
      ))
      .mockResolvedValueOnce(summary);
    const hooks = createHookHarness();
    renderOverview(hooks);
    await runSummaryEffect(hooks);

    const failedTree = renderOverview(hooks);
    expect(recentBookingsProps(failedTree).error)
      .toBe("Your authentication could not be verified. Please sign in again.");
    expect(statCards(failedTree).map((card) => card.value)).toEqual(["—", "—", "—", "—"]);
    expect(harness.refreshUser).toHaveBeenCalledTimes(1);

    const table = RecentBookingsTable(recentBookingsProps(failedTree) as never);
    const retry = findElement(table, (element) => element.type === "button" && textContent(element).trim() === "Try again");
    const onRetry = retry?.props.onClick;
    if (typeof onRetry !== "function") throw new Error("Expected a retry action.");
    (onRetry as () => void)();

    const retryTree = renderOverview(hooks);
    expect(recentBookingsProps(retryTree).isLoading).toBe(true);
    expect(statCards(retryTree).map((card) => card.value)).toEqual(["—", "—", "—", "—"]);
    await runSummaryEffect(hooks);

    expect(statCards(renderOverview(hooks)).map((card) => card.value)).toEqual([
      "28",
      "6",
      "3",
      "8 / 12 courts",
    ]);
    expect(harness.getSummary).toHaveBeenCalledTimes(2);
  });
});
