import type { ReactElement, ReactNode, RefObject } from "react";
import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminBookingDetailsDialog, { BookingStatusBadge } from "../app/components/admin-booking-details-dialog";
import type { AdminBooking } from "../app/lib/admin-bookings-api";

type ElementProps = {
  children?: ReactNode;
  [key: string]: unknown;
};

type RefSlot = { current: unknown };

const hooks = vi.hoisted(() => ({
  refs: [] as RefSlot[],
  refCursor: 0,
  effects: [] as Array<() => void | (() => void)>,
  useRef: vi.fn(),
  useEffect: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useRef: (...args: unknown[]) => hooks.useRef(...args),
    useEffect: (...args: unknown[]) => hooks.useEffect(...args),
  };
});

vi.mock("@/app/lib/booking-display", () => ({
  formatBookingAmount: (value: string) => `₱${value}`,
  formatBookingDuration: () => "1 hr",
  formatBookingListDate: (value: string) => `date:${value}`,
  formatBookingListTime: (value: string) => `time:${value}`,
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
    description: "Air-conditioned court",
    hourly_rate: "450.00",
    status: "available",
    location: "Cebu City",
    amenities: ["Lighting", "Restrooms"],
    opening_time: "08:00:00",
    closing_time: "22:00:00",
    operating_days: ["Monday", "Tuesday"],
  },
};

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

function findElement(tree: ReactNode, predicate: (element: ReactElement<ElementProps>) => boolean) {
  return allElements(tree).find(predicate);
}

function propsOf(element: ReactElement<ElementProps> | undefined) {
  if (!element) throw new Error("Expected to find the requested element.");
  return element.props;
}

function renderDialog(
  bookingValue: AdminBooking | null,
  onRequestClose = vi.fn(),
  returnFocusRef: RefObject<HTMLElement | null> = { current: null },
  fallbackFocusRef: RefObject<HTMLElement | null> = { current: null },
) {
  hooks.refCursor = 0;
  hooks.effects = [];
  const tree = AdminBookingDetailsDialog({
    open: bookingValue !== null,
    booking: bookingValue,
    returnFocusRef,
    fallbackFocusRef,
    onRequestClose,
  });
  return { tree, onRequestClose, effects: hooks.effects };
}

function runOpenEffect(effects: Array<() => void | (() => void)>) {
  effects[0]?.();
}

describe("AdminBookingDetailsDialog", () => {
  beforeEach(() => {
    hooks.refs = [];
    hooks.refCursor = 0;
    hooks.effects = [];
    hooks.useRef.mockImplementation((initial: unknown) => {
      const index = hooks.refCursor++;
      if (!hooks.refs[index]) hooks.refs[index] = { current: initial };
      return hooks.refs[index];
    });
    hooks.useEffect.mockImplementation((callback: () => void | (() => void)) => {
      hooks.effects.push(callback);
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("shows booking, customer, and current court details with shared formatting", () => {
    const { tree } = renderDialog(booking);
    const content = textContent(tree);
    const status = findElement(tree, (element) => element.type === BookingStatusBadge);
    const statusOutput = (status?.type as (props: ElementProps) => ReactNode)(propsOf(status));

    expect(content).toContain("#BK-1047");
    expect(content).toContain("1047");
    expect(content).toContain("date:2026-12-10");
    expect(content).toContain("time:11:30:00");
    expect(content).toContain("time:12:30:00");
    expect(content).toContain("1 hr");
    expect(content).toContain("₱500.00");
    expect(content).toContain("2026-12-10T03:30:00.000000Z");
    expect(content).toContain("2026-12-10T04:00:00.000000Z");
    expect(content).toContain("Mia Santos");
    expect(content).toContain("mia@example.test");
    expect(content).toContain("Court 01");
    expect(content).toContain("Indoor");
    expect(content).toContain("Cebu City");
    expect(content).toContain("Air-conditioned court");
    expect(content).toContain("₱450.00 / hour");
    expect(content).toContain("Available");
    expect(content).toContain("Lighting, Restrooms");
    expect(content).toContain("Monday, Tuesday");
    expect(content).toContain("time:08:00:00");
    expect(content).toContain("time:22:00:00");
    expect(content).toContain("current court record");
    expect(textContent(statusOutput)).toBe("Pending");
  });

  it("uses existing relationship fallbacks and handles nullable court fields", () => {
    const nullableBooking: AdminBooking = {
      ...booking,
      created_at: null,
      updated_at: null,
      user: null,
      court: {
        id: 2,
        name: "Court 01",
        type: "Indoor",
        hourly_rate: "450.00",
        status: "available",
        description: null,
        location: null,
        amenities: null,
        opening_time: null,
        closing_time: null,
        operating_days: null,
      },
    };
    const { tree } = renderDialog(nullableBooking);
    const content = textContent(tree);

    expect(content).toContain("Customer unavailable");
    expect(content).toContain("Court 01");
    expect(content).toContain("Not available");
    expect(content).not.toContain("undefined");
    expect(content).not.toContain("null");
  });

  it("shows an unavailable court relationship without inventing court values", () => {
    const { tree } = renderDialog({ ...booking, court: null });
    const content = textContent(tree);
    expect(content).toContain("Court unavailable");
    expect(content).toContain("Not available");
  });

  it("provides an accessible title and description and requests close from the button", () => {
    const onRequestClose = vi.fn();
    const { tree } = renderDialog(booking, onRequestClose);
    const dialog = findElement(tree, (element) => element.type === "dialog");
    const title = findElement(tree, (element) => element.type === "h2" && element.props.id === "admin-booking-details-title");
    const description = findElement(tree, (element) => element.type === "p" && element.props.id === "admin-booking-details-description");
    const closeButton = findElement(tree, (element) => element.type === "button" && element.props["aria-label"] === "Close booking details");

    expect(propsOf(dialog)["aria-labelledby"]).toBe("admin-booking-details-title");
    expect(propsOf(dialog)["aria-describedby"]).toBe("admin-booking-details-description");
    expect(title).toBeDefined();
    expect(description).toBeDefined();
    (propsOf(closeButton).onClick as () => void)();
    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it("handles Escape and restores focus to the opener when closed", () => {
    const opener = { isConnected: true, getClientRects: () => [{}], focus: vi.fn() } as unknown as HTMLElement;
    const returnFocusRef = { current: opener } as RefObject<HTMLElement | null>;
    const closeButton = { focus: vi.fn() };
    const onRequestClose = vi.fn();
    const nativeDialog = {
      open: false,
      showModal: vi.fn(function (this: { open: boolean }) { this.open = true; }),
      close: vi.fn(function (this: { open: boolean }) { this.open = false; }),
    };
    const opened = renderDialog(booking, onRequestClose, returnFocusRef);
    hooks.refs[0].current = nativeDialog;
    hooks.refs[1].current = closeButton;
    runOpenEffect(opened.effects);

    expect(nativeDialog.showModal).toHaveBeenCalledOnce();
    expect(closeButton.focus).toHaveBeenCalledOnce();

    const dialog = findElement(opened.tree, (element) => element.type === "dialog");
    const preventDefault = vi.fn();
    (propsOf(dialog).onCancel as (event: { preventDefault: () => void }) => void)({ preventDefault });
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(onRequestClose).toHaveBeenCalledOnce();

    const closing = renderDialog(null, onRequestClose, returnFocusRef);
    hooks.refs[0].current = nativeDialog;
    runOpenEffect(closing.effects);
    expect(nativeDialog.close).toHaveBeenCalledOnce();
    expect(opener.focus).toHaveBeenCalledOnce();
  });

  it("closes from a backdrop click", () => {
    const onRequestClose = vi.fn();
    const { tree } = renderDialog(booking, onRequestClose);
    const dialog = findElement(tree, (element) => element.type === "dialog");
    const click = propsOf(dialog).onClick as (event: { target: unknown; currentTarget: unknown }) => void;

    click({ target: dialog, currentTarget: dialog });
    expect(onRequestClose).toHaveBeenCalledOnce();
  });
});
