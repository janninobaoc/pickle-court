type StatCardProps = {
  label: string;
  value: string;
  detail?: string;
  indicator?: { label: string; tone: "neutral" | "pending" | "confirmed" | "cancelled" };
};

const indicatorStyles = {
  neutral: "bg-[#e6f0e9] text-primary",
  pending: "bg-[#fff2d6] text-[#9a5b00]",
  confirmed: "bg-[#e5f5ec] text-[#087443]",
  cancelled: "bg-[#fde9e8] text-[#b42318]",
} as const;

export default function StatCard({ label, value, detail, indicator }: StatCardProps) {
  return (
    <article className="flex min-h-24 min-w-0 flex-col rounded-xl border border-border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted">{label}</p>
        {indicator && (
          <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full text-[9px] font-semibold ${indicatorStyles[indicator.tone]}`}>
            {indicator.label}
          </span>
        )}
      </div>
      <p className="mt-2 break-words text-2xl font-bold leading-none tracking-tight text-foreground">{value}</p>
      {detail && <p className="mt-2 text-[10px] leading-tight text-primary">{detail}</p>}
    </article>
  );
}
