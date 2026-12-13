export default function Panel({ title, subtitle, icon: Icon, children, action }) {
  return (
    <section className="rounded-xl border border-[var(--border-hairline)] bg-white shadow-2xs overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-[var(--accent-amber-ink)] border border-amber-200/60">
            <Icon size={18} />
          </span>
          <div>
            <h3 className="font-display font-bold text-sm text-[var(--ink-primary)]">{title}</h3>
            <p className="text-xs text-[var(--ink-muted)]">{subtitle}</p>
          </div>
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

