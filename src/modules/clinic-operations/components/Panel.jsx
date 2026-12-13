export default function Panel({ title, subtitle, icon: Icon, children, action }) {
  return <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700"><Icon size={19}/></span><div><h3 className="font-semibold text-slate-900">{title}</h3><p className="text-xs text-slate-500">{subtitle}</p></div></div>{action}
    </div><div className="p-5">{children}</div>
  </section>;
}
