import React from 'react';

export default function Card({ title, icon: Icon, right, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-slate-700/60 bg-slate-900/70 shadow-lg shadow-black/20 ${className}`}>
      <header className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          {Icon && <Icon className="h-4 w-4 text-cyan-400" />}
          {title}
        </h2>
        {right}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
