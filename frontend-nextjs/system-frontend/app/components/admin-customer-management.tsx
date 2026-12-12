import StatCard from "./stat-card";

const customerMetrics = [
  {
    label: "Total customers",
    detail: "Unavailable: no admin customer list API",
  },
  {
    label: "Active this month",
    detail: "Unavailable: no customer activity aggregate",
  },
  {
    label: "New registrations",
    detail: "Unavailable: no registration aggregate",
  },
] as const;

export default function AdminCustomerManagement() {
  return (
    <div className="min-w-0 space-y-5">
      <section aria-label="Customer summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {customerMetrics.map((metric) => (
          <StatCard
            key={metric.label}
            label={metric.label}
            value="—"
            detail={metric.detail}
          />
        ))}
      </section>

      <section aria-label="Customer search" className="rounded-xl border border-border bg-white p-3 sm:p-4">
        <div className="relative w-full sm:max-w-[18rem]">
          <label htmlFor="admin-customer-search" className="sr-only">Search name or email</label>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted">
            <circle cx="10.8" cy="10.8" r="6.3" stroke="currentColor" strokeWidth="1.6" />
            <path d="m15.5 15.5 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            id="admin-customer-search"
            type="search"
            disabled
            placeholder="Search name or email..."
            className="min-h-9 w-full cursor-not-allowed rounded-lg border border-border bg-white py-2 pl-10 pr-3 text-sm text-foreground opacity-70 outline-none placeholder:text-muted"
          />
        </div>
        <p className="mt-2 text-xs text-muted">
          Search will be available when the admin customer directory is provided by the API.
        </p>
      </section>

      <section aria-label="Customer table" className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="max-w-full overflow-x-auto p-2.5 sm:p-3">
          <table className="w-full min-w-[50rem] border-collapse text-left text-sm">
            <caption className="sr-only">Customer accounts, booking totals, account status, and details</caption>
            <thead className="bg-[#f0f4f1] text-[10px] uppercase tracking-wide text-[#53645d]">
              <tr>
                <th scope="col" className="rounded-l-lg px-3 py-3 font-semibold">Customer</th>
                <th scope="col" className="px-3 py-3 font-semibold">Email</th>
                <th scope="col" className="px-3 py-3 font-semibold">Joined</th>
                <th scope="col" className="px-3 py-3 font-semibold">Bookings</th>
                <th scope="col" className="px-3 py-3 font-semibold">Account</th>
                <th scope="col" className="rounded-r-lg px-3 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6} className="px-5 py-14 text-center">
                  <h2 className="text-base font-semibold text-foreground">Customer records aren’t available here yet</h2>
                  <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-muted">
                    The current backend has no admin customer-list or customer-details endpoint. It also does not expose customer registration dates, account status, or complete booking totals. No sample customer data is shown.
                  </p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="border-t border-border px-4 py-3 text-xs text-muted sm:px-5">
          Customer pagination is unavailable until the API provides a customer list and pagination metadata.
        </div>
      </section>
    </div>
  );
}
