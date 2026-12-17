import type { ReactElement, ReactNode } from "react";
import { createElement, isValidElement, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminBookingManagement from "../app/components/admin-booking-management";
import AdminBookingDetailsDialog from "../app/components/admin-booking-details-dialog";
import {
  type AdminBooking,
  type AdminBookingsResult,
} from "../app/lib/admin-bookings-api";
import type { AdminBookingsGlobalSummary } from "../app/lib/admin-dashboard-api";
import type { ApiCourt } from "../app/types/court";

type EffectSlot = {
  callback: () => void | (() => void);
  cleanup?: () => void;
  dependencies?: unknown[];
  pending: boolean;
};

type HookHarness = {
  cursor: number;
  effectCursor: number;
  refCursor: number;
  slots: unknown[];
  refs: { current: unknown }[];
  effects: EffectSlot[];
};

type ElementProps = {
  children?: ReactNode;
  [key: string]: unknown;
};

const harness = vi.hoisted(() => ({
  activeHooks: null as HookHarness | null,
  authUser: { id: 9, name: "Admin", email: "admin@example.test", role: "admin" },
  authStatus: "authenticated",
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
  getAdminBookings: vi.fn(),
  getAdminDashboardSummary: vi.fn(),
  getAdminCourts: vi.fn(),
  refreshUser: vi.fn(),
  AdminBookingsApiError: class extends Error {
    constructor(message: string, public readonly status: number) {
      super(message);
    }
  },
  AdminCourtsApiError: class extends Error {
    constructor(message: string, public readonly status: number) {
      super(message);
    }
  },
  AdminDashboardApiError: class extends Error {
    constructor(message: string, public readonly status: number) {
      super(message);
    }
  },
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (...args: unknown[]) => harness.useState(...args),
    useEffect: (...args: unknown[]) => harness.useEffect(...args),
    useRef: (...args: unknown[]) => harness.useRef(...args),
  };
});

vi.mock("@/contexts/auth-context", () => ({
  useAuth: () => ({
    user: harness.authUser,
    status: harness.authStatus,
    refreshUser: harness.refreshUser,
  }),
}));

vi.mock("@/app/lib/admin-bookings-api", () => ({
  AdminBookingsApiError: harness.AdminBookingsApiError,
  getAdminBookings: (...args: unknown[]) => harness.getAdminBookings(...args),
}));

vi.mock("@/app/lib/admin-courts-api", () => ({
  AdminCourtsApiError: harness.AdminCourtsApiError,
  getAdminCourts: (...args: unknown[]) => harness.getAdminCourts(...args),
}));

vi.mock("@/app/lib/admin-dashboard-api", () => ({
  AdminDashboardApiError: harness.AdminDashboardApiError,
  getAdminDashboardSummary: (...args: unknown[]) => harness.getAdminDashboardSummary(...args),
}));

vi.mock("@/app/lib/booking-display", () => ({
  formatBookingAmount: (amount: string) => amount,
  formatBookingDuration: () => "1 hour",
  formatBookingListDate: (date: string) => date,
  formatBookingListTime: (time: string) => time,
}));

const booking: AdminBooking = {
  id: 1047,
  reference: "BK-1047",
  booking_date: "2026-12-10",
  start_time: "11:30:00",
  end_time: "12:30:00",
  total_amount: "500.00",
  status: "pending",
  created_at: "2026-12-10T03:30:00.000000Z",
  updated_at: "2026-12-10T04:00:00.000000Z",
  user: { id: 3, name: "Mia Santos", email: "mia@example.test" },
  court: {
    id: 2,
    name: "Court 01",
    type: "Indoor",
    description: null,
    hourly_rate: "500.00",
    status: "available",
    location: "Cebu City",
    amenities: [],
    opening_time: "08:00:00",
    closing_time: "22:00:00",
    operating_days: ["Monday"],
  },
};

const court: ApiCourt = {
  id: 2,
  name: "Court 01",
  type: "Indoor",
  description: null,
  hourly_rate: "500.00",
  status: "available",
  location: "Cebu City",
  amenities: [],
  opening_time: "08:00:00",
  closing_time: "22:00:00",
  operating_days: ["Monday"],
  image: null,
  created_at: null,
  updated_at: null,
};

function makePage(overrides: Partial<AdminBookingsResult> = {}): AdminBookingsResult {
  return {
    bookings: [booking],
    total: 8,
    currentPage: 1,
    lastPage: 2,
    perPage: 6,
    from: 1,
    to: 6,
    ...overrides,
  };
}

function makeSummary(overrides: Partial<AdminBookingsGlobalSummary> = {}): AdminBookingsGlobalSummary {
  return {
    total_bookings: 28,
    pending_bookings: 6,
    confirmed_bookings: 18,
    cancelled_bookings: 4,
    today_bookings: 3,
    total_courts: 12,
    available_courts: 8,
    recent_bookings: [],
    ...overrides,
  };
}

function createHookHarness(): HookHarness {
  return { cursor: 0, effectCursor: 0, refCursor: 0, slots: [], refs: [], effects: [] };
}

function dependenciesChanged(previous: unknown[] | undefined, next: unknown[] | undefined) {
  if (!previous || !next || previous.length !== next.length) return true;
  return next.some((value, index) => !Object.is(value, previous[index]));
}

function runPendingEffects(hooks: HookHarness) {
  for (const effect of hooks.effects) {
    if (!effect.pending) continue;
    effect.pending = false;
    const cleanup = effect.callback();
    effect.cleanup = typeof cleanup === "function" ? cleanup : undefined;
  }
}

function renderManagement(
  hooks: HookHarness,
  Component: () => ReactNode = AdminBookingManagement,
) {
  harness.activeHooks = hooks;
  hooks.cursor = 0;
  hooks.effectCursor = 0;
  hooks.refCursor = 0;
  const tree = Component();
  runPendingEffects(hooks);
  return tree;
}

function replayStrictModeEffects(hooks: HookHarness) {
  const effects = [...hooks.effects];
  effects.forEach((effect) => effect.cleanup?.());
  effects.forEach((effect) => {
    const cleanup = effect.callback();
    effect.cleanup = typeof cleanup === "function" ? cleanup : undefined;
  });
}

function renderManagementInStrictMode(hooks: HookHarness) {
  const strictModeTree = createElement(
    StrictMode,
    null,
    createElement(AdminBookingManagement),
  );
  expect(strictModeTree.type).toBe(StrictMode);
  const componentElement = strictModeTree.props.children as ReactElement;
  expect(componentElement.type).toBe(AdminBookingManagement);
  const Component = componentElement.type as () => ReactNode;
  const tree = renderManagement(hooks, Component);
  replayStrictModeEffects(hooks);
  return tree;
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
  tree: ReactNode,
  predicate: (element: ReactElement<ElementProps>) => boolean,
) {
  return allElements(tree).find(predicate);
}

function hasTableSkeleton(tree: ReactNode) {
  return Boolean(findElement(tree, (element) =>
    typeof element.type === "function" && element.type.name === "TableSkeleton"));
}

function hasBookingCardsSkeleton(tree: ReactNode) {
  return Boolean(findElement(tree, (element) =>
    typeof element.type === "function" && element.type.name === "BookingCardsSkeleton"));
}

function propsOf(element: ReactElement<ElementProps> | undefined) {
  if (!element) throw new Error("Expected to find the requested element.");
  return element.props;
}

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe("Admin Booking Management server-side filters", () => {
  let hooks: HookHarness;

  beforeEach(() => {
    vi.resetAllMocks();
    hooks = createHookHarness();
    harness.authUser = { id: 9, name: "Admin", email: "admin@example.test", role: "admin" };
    harness.authStatus = "authenticated";

    harness.useState.mockImplementation((initial: unknown) => {
      const activeHooks = harness.activeHooks;
      if (!activeHooks) throw new Error("useState called without an active hook harness.");
      const index = activeHooks.cursor++;
      if (!(index in activeHooks.slots)) {
        activeHooks.slots[index] = typeof initial === "function"
          ? (initial as () => unknown)()
          : initial;
      }
      const setState = (next: unknown) => {
        const current = activeHooks.slots[index];
        activeHooks.slots[index] = typeof next === "function"
          ? (next as (value: unknown) => unknown)(current)
          : next;
      };
      return [activeHooks.slots[index], setState];
    });

    harness.useRef.mockImplementation((initial: unknown) => {
      const activeHooks = harness.activeHooks;
      if (!activeHooks) throw new Error("useRef called without an active hook harness.");
      const index = activeHooks.refCursor++;
      if (!activeHooks.refs[index]) activeHooks.refs[index] = { current: initial };
      return activeHooks.refs[index];
    });

    harness.useEffect.mockImplementation((callback: EffectSlot["callback"], dependencies?: unknown[]) => {
      const activeHooks = harness.activeHooks;
      if (!activeHooks) throw new Error("useEffect called without an active hook harness.");
      const index = activeHooks.effectCursor++;
      const previous = activeHooks.effects[index];
      if (!previous || dependenciesChanged(previous.dependencies, dependencies)) {
        previous?.cleanup?.();
        activeHooks.effects[index] = {
          callback,
          dependencies,
          pending: true,
        };
      }
    });

    harness.getAdminBookings.mockResolvedValue(makePage());
    harness.getAdminCourts.mockResolvedValue([court]);
    harness.getAdminDashboardSummary.mockResolvedValue(makeSummary());
    harness.refreshUser.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("requests the initial unfiltered page and displays server paginator metadata", async () => {
    const initialTree = renderManagement(hooks);
    expect(hasTableSkeleton(initialTree)).toBe(true);
    expect(hasBookingCardsSkeleton(initialTree)).toBe(true);
    await flushPromises();

    const loadedTree = renderManagement(hooks);
    expect(harness.getAdminBookings).toHaveBeenCalledWith(6, 1, {
      search: "",
      status: "all",
      courtId: "",
      fromDate: "",
      toDate: "",
    });
    expect(textContent(loadedTree)).toContain("Mia Santos");
    expect(textContent(loadedTree)).toContain("Showing 1–6 of 8 bookings");
    expect(textContent(loadedTree)).toContain("Search and filters apply across all bookings.");
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledWith();
  });

  it("renders complete booking cards below xl and preserves the desktop table columns", async () => {
    const longName = "Mia Santos with a customer name that remains fully readable on narrow screens";
    const longCourtName = "Court 01 with an intentionally long venue name that wraps instead of overflowing";
    const longCourt: NonNullable<AdminBooking["court"]> = {
      id: 2,
      name: longCourtName,
      type: "Indoor",
      description: null,
      hourly_rate: "500.00",
      status: "available",
      location: "Cebu City",
      amenities: [],
      opening_time: "08:00:00",
      closing_time: "22:00:00",
      operating_days: ["Monday"],
    };
    harness.getAdminBookings.mockResolvedValueOnce(makePage({
      bookings: [{
        ...booking,
        user: { id: 3, name: longName, email: "mia.santos@example.test" },
        court: longCourt,
      }],
    }));

    renderManagement(hooks);
    await flushPromises();
    const tree = renderManagement(hooks);
    const cards = findElement(tree, (element) => element.type === "ul" && element.props["aria-label"] === "Booking records");
    const tableContainer = findElement(tree, (element) =>
      element.type === "div" && String(element.props.className).includes("hidden") && String(element.props.className).includes("xl:block"));
    const table = findElement(tree, (element) => element.type === "table");
    const content = textContent(cards?.props.children);

    expect(cards).toBeDefined();
    expect(String(propsOf(cards).className)).toContain("xl:hidden");
    expect(content).toContain("#BK-1047");
    expect(content).toContain(longName);
    expect(content).toContain("mia.santos@example.test");
    expect(content).toContain(longCourtName);
    expect(content).toContain("Booking date");
    expect(content).toContain("2026-12-10");
    expect(content).toContain("11:30:00");
    expect(content).toContain("12:30:00");
    expect(content).toContain("1 hour");
    expect(content).toContain("500.00");
    const statusBadge = findElement(cards?.props.children, (element) =>
      typeof element.type === "function" && element.type.name === "BookingStatusBadge");
    expect(propsOf(statusBadge).status).toBe("pending");
    const statusBadgeOutput = (statusBadge?.type as (props: ElementProps) => ReactNode)(propsOf(statusBadge));
    expect(textContent(statusBadgeOutput)).toBe("Pending");

    expect(tableContainer).toBeDefined();
    expect(String(propsOf(tableContainer).className)).toContain("xl:block");
    expect(allElements(table?.props.children)
      .filter((element) => element.type === "th")
      .map((element) => textContent(element.props.children)))
      .toEqual(["Booking ID", "Customer", "Court", "Date & Time", "Duration", "Amount", "Status"]);
  });

  it("uses customer and court fallback labels when related data is missing", async () => {
    harness.getAdminBookings.mockResolvedValueOnce(makePage({
      bookings: [{ ...booking, user: null, court: null }],
    }));

    renderManagement(hooks);
    await flushPromises();
    const tree = renderManagement(hooks);
    const cards = findElement(tree, (element) => element.type === "ul" && element.props["aria-label"] === "Booking records");

    expect(textContent(cards?.props.children)).toContain("Customer unavailable");
    expect(textContent(cards?.props.children)).toContain("Email unavailable");
    expect(textContent(cards?.props.children)).toContain("Court unavailable");
  });

  it("opens the selected booking from both presentations without another API request", async () => {
    renderManagement(hooks);
    await flushPromises();
    let tree = renderManagement(hooks);
    const detailButtons = allElements(tree).filter((element) =>
      element.type === "button" && element.props["aria-label"] === "View details for booking BK-1047");
    expect(detailButtons).toHaveLength(2);
    const requestCount = harness.getAdminBookings.mock.calls.length;
    const courtRequestCount = harness.getAdminCourts.mock.calls.length;

    for (const button of detailButtons) {
      const trigger = {
        isConnected: true,
        focus: vi.fn(),
        getClientRects: () => [{}],
      };
      (propsOf(button).onClick as (event: { currentTarget: HTMLButtonElement }) => void)({
        currentTarget: trigger as unknown as HTMLButtonElement,
      });
      tree = renderManagement(hooks);
      const dialog = findElement(tree, (element) => element.type === AdminBookingDetailsDialog);
      expect(propsOf(dialog).open).toBe(true);
      expect(propsOf(dialog).booking).toBe(booking);
      expect((propsOf(dialog).returnFocusRef as { current: unknown }).current).toBe(trigger);
      expect(harness.getAdminBookings).toHaveBeenCalledTimes(requestCount);
      expect(harness.getAdminCourts).toHaveBeenCalledTimes(courtRequestCount);

      (propsOf(dialog).onRequestClose as () => void)();
      tree = renderManagement(hooks);
      const closedDialog = findElement(tree, (element) => element.type === AdminBookingDetailsDialog);
      expect(propsOf(closedDialog).open).toBe(false);
      expect(propsOf(closedDialog).booking).toBeNull();
      expect(harness.getAdminBookings).toHaveBeenCalledTimes(requestCount);
      expect(harness.getAdminCourts).toHaveBeenCalledTimes(courtRequestCount);
    }
  });

  it("closes details when a new listing no longer contains the selected booking", async () => {
    renderManagement(hooks);
    await flushPromises();
    let tree = renderManagement(hooks);
    const viewButton = findElement(tree, (element) =>
      element.type === "button" && element.props["aria-label"] === "View details for booking BK-1047");
    const trigger = { isConnected: true, focus: vi.fn(), getClientRects: () => [{}] };
    (propsOf(viewButton).onClick as (event: { currentTarget: HTMLButtonElement }) => void)({
      currentTarget: trigger as unknown as HTMLButtonElement,
    });
    tree = renderManagement(hooks);
    expect(propsOf(findElement(tree, (element) => element.type === AdminBookingDetailsDialog)).open).toBe(true);

    harness.getAdminBookings.mockResolvedValueOnce(makePage({
      bookings: [{ ...booking, id: 2048, reference: "BK-2048" }],
      total: 1,
      lastPage: 1,
      from: 1,
      to: 1,
    }));
    const statusSelect = findElement(tree, (element) => element.type === "select" && element.props.value === "all");
    (propsOf(statusSelect).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "confirmed" },
    });
    renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);

    const dialog = findElement(tree, (element) => element.type === AdminBookingDetailsDialog);
    expect(propsOf(dialog).open).toBe(false);
    expect(propsOf(dialog).booking).toBeNull();
  });

  it("keeps pagination wrapped with touch-sized buttons on narrow layouts", async () => {
    renderManagement(hooks);
    await flushPromises();
    const tree = renderManagement(hooks);
    const nav = findElement(tree, (element) => element.type === "nav" && element.props["aria-label"] === "Booking pagination");
    const buttons = allElements(nav?.props.children).filter((element) => element.type === "button");

    expect(String(propsOf(nav).className)).toContain("flex-wrap");
    expect(buttons.some((button) => button.props["aria-label"] === "Previous page")).toBe(true);
    expect(buttons.some((button) => button.props["aria-label"] === "Next page")).toBe(true);
    expect(buttons.filter((button) => String(button.props.className).includes("size-10"))).toHaveLength(buttons.length);
  });

  it("sends status, court, and date filters and resets a later page to page one", async () => {
    renderManagement(hooks);
    await flushPromises();
    let tree = renderManagement(hooks);

    const nextButton = findElement(tree, (element) => element.props["aria-label"] === "Next page");
    const nextPage = propsOf(nextButton).onClick as () => void;
    nextPage();
    renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);
    expect(harness.getAdminBookings).toHaveBeenLastCalledWith(6, 2, expect.any(Object));

    const statusSelect = findElement(tree, (element) => element.type === "select" && element.props.value === "all");
    (propsOf(statusSelect).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "confirmed" },
    });
    tree = renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);
    expect(harness.getAdminBookings).toHaveBeenLastCalledWith(6, 1, expect.objectContaining({
      status: "confirmed",
    }));

    const courtSelect = findElement(tree, (element) => element.type === "select" && element.props.value === "");
    (propsOf(courtSelect).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "2" },
    });
    tree = renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);

    const dateInputs = allElements(tree).filter((element) =>
      element.type === "input" && element.props.type === "date");
    (propsOf(dateInputs[0]).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "2026-12-01" },
    });
    tree = renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);
    (propsOf(dateInputs[1]).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "2026-12-31" },
    });
    renderManagement(hooks);
    await flushPromises();

    expect(harness.getAdminBookings).toHaveBeenLastCalledWith(6, 1, {
      search: "",
      status: "confirmed",
      courtId: "2",
      fromDate: "2026-12-01",
      toDate: "2026-12-31",
    });
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
  });

  it("debounces search and prevents an older response replacing newer results", async () => {
    vi.useFakeTimers();
    const oldRequest = deferred<AdminBookingsResult>();
    const newRequest = deferred<AdminBookingsResult>();
    harness.getAdminBookings
      .mockReturnValueOnce(oldRequest.promise)
      .mockReturnValueOnce(newRequest.promise);

    let tree = renderManagement(hooks);
    const searchInput = findElement(tree, (element) =>
      element.type === "input" && element.props.type === "search");
    (propsOf(searchInput).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "  Mia  " },
    });

    tree = renderManagement(hooks);
    expect(hasTableSkeleton(tree)).toBe(true);
    await vi.advanceTimersByTimeAsync(300);
    renderManagement(hooks);
    expect(harness.getAdminBookings).toHaveBeenLastCalledWith(6, 1, expect.objectContaining({
      search: "Mia",
    }));

    newRequest.resolve(makePage({
      bookings: [{ ...booking, id: 2001, reference: "BK-2001", user: { id: 3, name: "Newest result", email: null } }],
      total: 1,
      lastPage: 1,
      from: 1,
      to: 1,
    }));
    await flushPromises();
    tree = renderManagement(hooks);
    expect(textContent(tree)).toContain("Newest result");

    oldRequest.resolve(makePage({
      bookings: [{ ...booking, id: 1001, reference: "BK-1001", user: { id: 3, name: "Stale result", email: null } }],
    }));
    await flushPromises();
    tree = renderManagement(hooks);
    expect(textContent(tree)).toContain("Newest result");
    expect(textContent(tree)).not.toContain("Stale result");
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("shows global card counts from the summary instead of the filtered paginator total", async () => {
    harness.getAdminBookings.mockResolvedValueOnce(makePage({ total: 2 }));
    harness.getAdminDashboardSummary.mockResolvedValueOnce(makeSummary());

    renderManagement(hooks);
    await flushPromises();
    const tree = renderManagement(hooks);
    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");

    expect(cards.map((card) => [propsOf(card).label, propsOf(card).value])).toEqual([
      ["All bookings", "28"],
      ["Pending", "6"],
      ["Confirmed", "18"],
      ["Cancelled", "4"],
    ]);
    expect(cards.every((card) => propsOf(card).detail === "Across all bookings")).toBe(true);
  });

  it("keeps booking rows usable while the independent summary request is loading", async () => {
    const pendingSummary = deferred<AdminBookingsGlobalSummary>();
    harness.getAdminDashboardSummary.mockReturnValueOnce(pendingSummary.promise);

    renderManagement(hooks);
    await flushPromises();
    let tree = renderManagement(hooks);
    expect(textContent(tree)).toContain("Mia Santos");
    expect(hasTableSkeleton(tree)).toBe(false);
    expect(findElement(tree, (element) =>
      typeof element.type === "function" && element.type.name === "SummarySkeleton")).toBeDefined();

    pendingSummary.resolve(makeSummary());
    await pendingSummary.promise;
    await flushPromises();
    tree = renderManagement(hooks);
    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");
    expect(cards.map((card) => propsOf(card).value)).toEqual(["28", "6", "18", "4"]);
  });

  it("shows unavailable summary values on failure and retries without reloading bookings", async () => {
    harness.getAdminDashboardSummary
      .mockRejectedValueOnce(new harness.AdminDashboardApiError("Unable to load the dashboard summary.", 500))
      .mockResolvedValueOnce(makeSummary({ total_bookings: 30, confirmed_bookings: 20 }));

    renderManagement(hooks);
    await flushPromises();
    let tree = renderManagement(hooks);
    expect(textContent(tree)).toContain("Mia Santos");
    expect(textContent(tree)).toContain("Retry summary");
    const unavailableCards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");
    expect(unavailableCards.map((card) => propsOf(card).value)).toEqual(["—", "—", "—", "—"]);
    expect(harness.getAdminBookings).toHaveBeenCalledOnce();

    const retry = findElement(tree, (element) =>
      element.type === "button" && textContent(element.props.children).trim() === "Retry summary");
    (propsOf(retry).onClick as () => void)();
    renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);

    expect(harness.getAdminDashboardSummary).toHaveBeenCalledTimes(2);
    expect(harness.getAdminBookings).toHaveBeenCalledOnce();
    expect(textContent(tree)).toContain("30");
    expect(textContent(tree)).toContain("20");
  });

  it("deduplicates Strict Mode effect replay and starts a fresh request after failure on retry", async () => {
    harness.getAdminDashboardSummary
      .mockRejectedValueOnce(new harness.AdminDashboardApiError("Temporary summary failure.", 500))
      .mockResolvedValueOnce(makeSummary({ total_bookings: 31 }));

    let tree = renderManagementInStrictMode(hooks);
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
    await flushPromises();
    tree = renderManagement(hooks);

    expect(findElement(tree, (element) =>
      typeof element.type === "function" && element.type.name === "SummarySkeleton")).toBeUndefined();
    expect(textContent(tree)).toContain("Retry summary");

    const retry = findElement(tree, (element) =>
      element.type === "button" && textContent(element.props.children).trim() === "Retry summary");
    (propsOf(retry).onClick as () => void)();
    tree = renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);

    expect(harness.getAdminDashboardSummary).toHaveBeenCalledTimes(2);
    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");
    expect(cards.map((card) => propsOf(card).value)).toEqual(["31", "6", "18", "4"]);
  });

  it("does not reuse an in-flight summary request after the authenticated user changes", async () => {
    const firstSummary = deferred<AdminBookingsGlobalSummary>();
    const secondSummary = deferred<AdminBookingsGlobalSummary>();
    harness.getAdminDashboardSummary
      .mockReturnValueOnce(firstSummary.promise)
      .mockReturnValueOnce(secondSummary.promise);

    renderManagement(hooks);
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();

    harness.authUser = { id: 10, name: "Another Admin", email: "other@example.test", role: "admin" };
    renderManagement(hooks);
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledTimes(2);

    firstSummary.resolve(makeSummary({ total_bookings: 99 }));
    await flushPromises();
    let tree = renderManagement(hooks);
    expect(findElement(tree, (element) =>
      typeof element.type === "function" && element.type.name === "SummarySkeleton")).toBeDefined();

    secondSummary.resolve(makeSummary({ total_bookings: 32 }));
    await secondSummary.promise;
    await flushPromises();
    tree = renderManagement(hooks);
    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");
    expect(cards.map((card) => propsOf(card).value)).toEqual(["32", "6", "18", "4"]);
  });

  it("does not refetch summary when auth status changes for the same user during refresh", async () => {
    harness.getAdminDashboardSummary.mockRejectedValueOnce(
      new harness.AdminDashboardApiError("Sign in again.", 401),
    );

    renderManagement(hooks);
    await flushPromises();
    expect(harness.refreshUser).toHaveBeenCalledOnce();
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();

    harness.authStatus = "loading";
    renderManagement(hooks);
    harness.authStatus = "authenticated";
    renderManagement(hooks);

    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
  });

  it("preserves loaded global counts when the booking list request fails", async () => {
    harness.getAdminBookings.mockRejectedValueOnce(
      new harness.AdminBookingsApiError("Unable to load bookings.", 500),
    );
    harness.getAdminDashboardSummary.mockResolvedValueOnce(makeSummary());

    renderManagement(hooks);
    await flushPromises();
    const tree = renderManagement(hooks);
    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");

    expect(cards.map((card) => propsOf(card).value)).toEqual(["28", "6", "18", "4"]);
    expect(textContent(tree)).toContain("Unable to load bookings.");
  });

  it("keeps loaded global counts visible while a filtered booking page is loading", async () => {
    renderManagement(hooks);
    await flushPromises();
    let tree = renderManagement(hooks);
    const pendingPage = deferred<AdminBookingsResult>();
    harness.getAdminBookings.mockReturnValueOnce(pendingPage.promise);
    const statusSelect = findElement(tree, (element) => element.type === "select" && element.props.value === "all");
    (propsOf(statusSelect).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "confirmed" },
    });
    tree = renderManagement(hooks);

    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");
    expect(cards.map((card) => propsOf(card).value)).toEqual(["28", "6", "18", "4"]);
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
    expect(hasTableSkeleton(tree)).toBe(true);
  });

  it("shows the global zero-results state from server metadata", async () => {
    renderManagement(hooks);
    await flushPromises();
    const loadedTree = renderManagement(hooks);
    const statusSelect = findElement(loadedTree, (element) =>
      element.type === "select" && element.props.value === "all");
    harness.getAdminBookings.mockResolvedValueOnce(makePage({
      bookings: [],
      total: 0,
      lastPage: 1,
      from: null,
      to: null,
    }));
    (propsOf(statusSelect).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "cancelled" },
    });
    renderManagement(hooks);
    await flushPromises();
    const tree = renderManagement(hooks);
    expect(textContent(tree)).toContain("No bookings match your filters.");
    expect(textContent(tree)).toContain("Showing 0–0 of 0 bookings");
  });

  it("retries a failed request with the current filters", async () => {
    harness.getAdminBookings
      .mockResolvedValueOnce(makePage())
      .mockRejectedValueOnce(new harness.AdminBookingsApiError("Unable to load bookings.", 500))
      .mockResolvedValueOnce(makePage({ total: 1, lastPage: 1, to: 1 }));

    let tree = renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);
    const statusSelect = findElement(tree, (element) =>
      element.type === "select" && element.props.value === "all");
    (propsOf(statusSelect).onChange as (event: { target: { value: string } }) => void)({
      target: { value: "confirmed" },
    });
    renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);
    expect(textContent(tree)).toContain("Unable to load bookings.");

    const retryButton = findElement(tree, (element) => textContent(element.props.children).trim() === "Try again");
    (propsOf(retryButton).onClick as () => void)();
    renderManagement(hooks);
    await flushPromises();
    tree = renderManagement(hooks);

    expect(harness.getAdminBookings).toHaveBeenCalledTimes(3);
    expect(harness.getAdminBookings).toHaveBeenLastCalledWith(6, 1, {
      search: "",
      status: "confirmed",
      courtId: "",
      fromDate: "",
      toDate: "",
    });
    expect(textContent(tree)).toContain("Mia Santos");
    expect(harness.getAdminDashboardSummary).toHaveBeenCalledOnce();
    const cards = allElements(tree).filter((element) =>
      typeof element.type === "function" && element.type.name === "StatCard");
    expect(cards.map((card) => propsOf(card).value)).toEqual(["28", "6", "18", "4"]);
  });

  it("refreshes authentication after an unauthorized booking request", async () => {
    harness.getAdminBookings.mockRejectedValueOnce(
      new harness.AdminBookingsApiError("Sign in again.", 401),
    );

    renderManagement(hooks);
    await flushPromises();

    expect(harness.refreshUser).toHaveBeenCalledOnce();
  });
});
