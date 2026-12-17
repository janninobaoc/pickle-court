"use client";

import { useEffect, useRef, type MouseEvent, type RefObject, type SyntheticEvent } from "react";
import {
  formatBookingAmount,
  formatBookingDuration,
  formatBookingListDate,
  formatBookingListTime,
} from "@/app/lib/booking-display";
import type { AdminBooking, AdminBookingStatus } from "@/app/lib/admin-bookings-api";

const statusBadgeStyles: Record<AdminBookingStatus, string> = {
  confirmed: "bg-[#e5f5ec] text-[#087443]",
  pending: "bg-[#fff2d6] text-[#9a5b00]",
  cancelled: "bg-[#fde9e8] text-[#b42318]",
};

export function BookingStatusBadge({ status }: { status: AdminBookingStatus }) {
  return (
    <span className={`inline-flex min-h-5 items-center rounded-full px-2.5 py-0.5 text-[9px] font-semibold ${statusBadgeStyles[status]}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

type AdminBookingDetailsDialogProps = {
  open: boolean;
  booking: AdminBooking | null;
  returnFocusRef: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onRequestClose: () => void;
};

function displayValue(value: string | null | undefined): string {
  return value?.trim() ? value : "Not available";
}

function displayTimestamp(value: string | null): string {
  return displayValue(value);
}

function displayLabel(value: string | null | undefined): string {
  if (!value?.trim()) return "Not available";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function displayTime(value: string | null): string {
  if (!value) return "Not available";
  const formatted = formatBookingListTime(value);
  return formatted === "Time unavailable" ? "Not available" : formatted;
}

function displayDate(value: string): string {
  const formatted = formatBookingListDate(value);
  return formatted === "Date unavailable" ? "Not available" : formatted;
}

function displayDuration(booking: AdminBooking): string {
  const formatted = formatBookingDuration(booking.start_time, booking.end_time);
  return formatted === "Duration unavailable" ? "Not available" : formatted;
}

function displayAmount(value: string | number): string {
  const formatted = formatBookingAmount(String(value));
  return formatted === "Amount unavailable" ? "Not available" : formatted;
}

export default function AdminBookingDetailsDialog({
  open,
  booking,
  returnFocusRef,
  fallbackFocusRef,
  onRequestClose,
}: AdminBookingDetailsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogIsOpen = open && booking !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (dialogIsOpen && !dialog.open) {
      dialog.showModal();
      closeButtonRef.current?.focus();
    } else if (!dialogIsOpen && dialog.open) {
      dialog.close();
      const trigger = returnFocusRef.current;
      const triggerIsVisible = trigger?.isConnected && trigger.getClientRects().length > 0;
      if (triggerIsVisible) trigger.focus();
      else if (fallbackFocusRef?.current?.isConnected) fallbackFocusRef.current.focus();
      else if (trigger?.isConnected) trigger.focus();
    }
  }, [dialogIsOpen, fallbackFocusRef, returnFocusRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onRequestClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onRequestClose();
  }

  const court = booking?.court;
  const customerUnavailable = !booking?.user;
  const amenities = court?.amenities?.filter((amenity) => amenity.trim()) ?? [];
  const operatingDays = court?.operating_days?.filter((day) => day.trim()) ?? [];

  return (
    <dialog
      ref={dialogRef}
      id="admin-booking-details-dialog"
      aria-labelledby="admin-booking-details-title"
      aria-describedby="admin-booking-details-description"
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      className="m-auto h-[100dvh] max-h-[100dvh] w-full max-w-none overflow-hidden border-0 bg-white p-0 text-foreground shadow-2xl backdrop:bg-[#1F2937]/50 sm:h-[90dvh] sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-border"
    >
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border bg-white px-5 py-4 sm:px-7 sm:py-5">
          <div className="flex min-w-0 items-start gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Booking details</p>
              <h2 id="admin-booking-details-title" className="mt-1 break-words text-xl font-bold text-foreground">
                {booking ? `#${booking.reference}` : "Booking details"}
              </h2>
              <p id="admin-booking-details-description" className="mt-1 text-sm text-muted">
                Review the booking, customer, and current court information.
              </p>
            </div>
            {booking && <BookingStatusBadge status={booking.status} />}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label="Close booking details"
            onClick={onRequestClose}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-xl text-muted hover:bg-primary/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        {booking && (
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <section aria-labelledby="admin-booking-information-title">
              <h3 id="admin-booking-information-title" className="text-base font-bold text-foreground">Booking information</h3>
              <dl className="mt-4 grid grid-cols-1 gap-4 rounded-xl bg-[#f8faf7] p-4 sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Booking ID</dt><dd className="mt-1 break-words text-sm font-medium">{booking.id}</dd></div>
                <div><dt className="text-xs text-muted">Reference</dt><dd className="mt-1 break-words text-sm font-medium">{booking.reference}</dd></div>
                <div><dt className="text-xs text-muted">Booking date</dt><dd className="mt-1 break-words text-sm font-medium">{displayDate(booking.booking_date)}</dd></div>
                <div><dt className="text-xs text-muted">Start time</dt><dd className="mt-1 break-words text-sm font-medium">{displayTime(booking.start_time)}</dd></div>
                <div><dt className="text-xs text-muted">End time</dt><dd className="mt-1 break-words text-sm font-medium">{displayTime(booking.end_time)}</dd></div>
                <div><dt className="text-xs text-muted">Duration</dt><dd className="mt-1 break-words text-sm font-medium">{displayDuration(booking)}</dd></div>
                <div><dt className="text-xs text-muted">Booking total</dt><dd className="mt-1 break-words text-sm font-semibold text-primary">{displayAmount(booking.total_amount)}</dd></div>
                <div><dt className="text-xs text-muted">Created at (API timestamp)</dt><dd className="mt-1 break-words text-sm font-medium">{displayTimestamp(booking.created_at)}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs text-muted">Last updated (API timestamp)</dt><dd className="mt-1 break-words text-sm font-medium">{displayTimestamp(booking.updated_at)}</dd></div>
              </dl>
            </section>

            <section aria-labelledby="admin-booking-customer-title" className="mt-6 border-t border-border pt-5">
              <h3 id="admin-booking-customer-title" className="text-base font-bold text-foreground">Customer information</h3>
              <dl className="mt-3 grid gap-4 sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Customer name</dt><dd className="mt-1 break-words text-sm font-medium">{customerUnavailable ? "Customer unavailable" : displayValue(booking.user?.name)}</dd></div>
                <div><dt className="text-xs text-muted">Customer email</dt><dd className="mt-1 break-words text-sm font-medium">{customerUnavailable ? "Customer unavailable" : displayValue(booking.user?.email)}</dd></div>
              </dl>
            </section>

            <section aria-labelledby="admin-booking-court-title" className="mt-6 border-t border-border pt-5">
              <div>
                <h3 id="admin-booking-court-title" className="text-base font-bold text-foreground">Court information</h3>
                <p className="mt-1 text-xs leading-5 text-muted">Court details reflect the current court record. The current hourly rate may differ from the amount recorded for this booking.</p>
              </div>
              <dl className="mt-3 grid gap-4 sm:grid-cols-2">
                <div><dt className="text-xs text-muted">Court name</dt><dd className="mt-1 break-words text-sm font-medium">{court ? displayValue(court.name) : "Court unavailable"}</dd></div>
                <div><dt className="text-xs text-muted">Court type</dt><dd className="mt-1 break-words text-sm font-medium">{displayValue(court?.type)}</dd></div>
                <div><dt className="text-xs text-muted">Location</dt><dd className="mt-1 break-words text-sm font-medium">{displayValue(court?.location)}</dd></div>
                <div><dt className="text-xs text-muted">Current availability</dt><dd className="mt-1 break-words text-sm font-medium">{displayLabel(court?.status)}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs text-muted">Description</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium">{displayValue(court?.description)}</dd></div>
                <div><dt className="text-xs text-muted">Current hourly rate</dt><dd className="mt-1 break-words text-sm font-medium">{court ? `${displayAmount(court.hourly_rate)} / hour` : "Not available"}</dd></div>
                <div><dt className="text-xs text-muted">Amenities</dt><dd className="mt-1 break-words text-sm font-medium">{amenities.length ? amenities.join(", ") : "Not available"}</dd></div>
                <div><dt className="text-xs text-muted">Operating days</dt><dd className="mt-1 break-words text-sm font-medium">{operatingDays.length ? operatingDays.join(", ") : "Not available"}</dd></div>
                <div><dt className="text-xs text-muted">Opening time</dt><dd className="mt-1 break-words text-sm font-medium">{displayTime(court?.opening_time ?? null)}</dd></div>
                <div><dt className="text-xs text-muted">Closing time</dt><dd className="mt-1 break-words text-sm font-medium">{displayTime(court?.closing_time ?? null)}</dd></div>
              </dl>
            </section>
          </div>
        )}
      </div>
    </dialog>
  );
}
