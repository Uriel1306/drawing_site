import type { ReactNode } from 'react';

export const LegalSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-10 max-w-2xl leading-relaxed">
    <h2 className="mb-2 text-xl font-bold">{title}</h2>
    <div className="grid gap-3">{children}</div>
  </section>
);
