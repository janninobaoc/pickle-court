import type { Metadata } from "next";
import AdminCustomerManagement from "@/app/components/admin-customer-management";
import Container from "@/app/components/container";

export const metadata: Metadata = {
  title: "Customer Management | PickleCourt Admin",
  description: "View customer accounts and understand their booking activity.",
};

export default function AdminCustomersPage() {
  return (
    <Container className="max-w-none px-0">
      <header className="mb-6">
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Customer Management</h1>
        <p className="mt-1.5 text-sm leading-6 text-muted sm:text-base">
          View customer accounts and understand their booking activity.
        </p>
      </header>
      <AdminCustomerManagement />
    </Container>
  );
}
