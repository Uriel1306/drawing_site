import { useEffect, useRef, type ReactNode } from 'react';
import { useNavigationType } from 'react-router';

const SITE = 'SHIRA BLACK & WHITE';
let isFirstPage = true;

interface PageProps {
  /** The browser tab title; the home page has none of its own. */
  title?: string;
  heading: ReactNode;
  headingClassName?: string;
  /** Placed under the heading, and beside `aside` on wide screens. */
  intro?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}

/** A page with one `<h1>`, which gets the focus after navigation so screen readers start at the new content. */
export function Page({ title, heading, headingClassName = 'pt-10 pb-6 text-4xl lg:text-5xl', intro, aside, children }: PageProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  const navigation = useNavigationType();
  const isBack = useRef(navigation === 'POP');

  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : SITE;
    if (isFirstPage) {
      isFirstPage = false;
      return;
    }
    // On Back, the browser restores the earlier scroll position by itself.
    if (!isBack.current) window.scrollTo(0, 0);
    ref.current?.focus({ preventScroll: true });
  }, [title]);

  return (
    <main id="main" className="page-gutter mx-auto max-w-6xl">
      <div className={aside ? 'lg:grid lg:grid-cols-2' : undefined}>
        <div>
          <h1 ref={ref} tabIndex={-1} className={`font-bold tracking-tight text-balance ${headingClassName}`}>
            {heading}
          </h1>
          {intro}
        </div>
        {aside}
      </div>
      {children}
    </main>
  );
}
