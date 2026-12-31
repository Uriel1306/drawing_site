import { useSiteConfig } from '../config/SiteConfigProvider';
import { BidiText } from '../ui/BidiText';
import type { FaqEntry } from './faq';

export function FaqList({ entries }: { entries: FaqEntry[] }) {
  const { config } = useSiteConfig();
  return (
    <div className="max-w-2xl border-t border-hairline">
      {entries.map(({ question, answer }) => (
        <details key={question} className="group border-b border-hairline">
          <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden">
            {question}
            <span aria-hidden="true" className="text-2xl font-normal transition-transform group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="pb-5 leading-relaxed">
            <BidiText>{answer(config)}</BidiText>
          </p>
        </details>
      ))}
    </div>
  );
}
