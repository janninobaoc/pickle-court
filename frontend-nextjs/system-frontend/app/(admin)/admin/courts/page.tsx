import type { Metadata } from "next";
import AdminCourtManagement from "@/app/components/admin-court-management";
import Container from "@/app/components/container";

export const metadata: Metadata = {
  title: "Court Management | PickleCourt Admin",
  description: "Manage pickleball court listings, pricing, and availability.",
};

export default function AdminCourtsPage() {
  return (
    <Container className="max-w-none px-0">
      <AdminCourtManagement />
    </Container>
  );
}
