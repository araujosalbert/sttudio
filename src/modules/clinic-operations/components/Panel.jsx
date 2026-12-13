export default function Panel({ title, subtitle, icon: Icon, children, action }) {
  return (
    <section className="rounded-xl border border-[var(--border-hairline)] bg-white shadow-2xs overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 sm:px-5 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f7ebed] text-[var(--accent-wine)] border border-[#e6cdd0]">
            <Icon size={18} />
          </span>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-sm text-[var(--ink-primary)] truncate">{title}</h3>
            <p className="text-xs text-[var(--ink-muted)] truncate">{subtitle}</p>
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}
