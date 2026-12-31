import { Button } from '../ui/Button';

/** Instead of the router's English error screen. Also shown when a part of the site cannot be downloaded. */
export const CrashPage = () => (
  <main id="main" className="page-gutter mx-auto max-w-2xl pt-16">
    <h1 className="text-3xl font-bold">משהו השתבש</h1>
    <p className="mt-4 text-lg">העמוד לא נטען כמו שצריך. בדקו את החיבור לאינטרנט וטענו אותו מחדש.</p>
    <Button className="mt-6" onClick={() => window.location.reload()}>
      טעינה מחדש
    </Button>
  </main>
);
