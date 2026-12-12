import type { Metadata } from "next";
import AdminBookingManagement from "@/app/components/admin-booking-management";
import Container from "@/app/components/container";

export const metadata: Metadata = {
  title: "Booking Management | PickleCourt Admin",
  description: "Track reservations and review booking details.",
};

export default function AdminBookingsPage() {
  return (
    <Container className="max-w-none px-0">
      <header className="mb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">Booking operations</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Booking Management</h1>
        <p className="mt-2 text-sm leading-6 text-muted sm:text-base">
          Track reservations, review booking details, and manage court schedules.
        </p>
      </header>
      <AdminBookingManagement />
    </Container>
  );
}
