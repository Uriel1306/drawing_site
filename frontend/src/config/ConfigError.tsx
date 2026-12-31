import { Button } from '../ui/Button';
import { Banner } from '../ui/feedback';
import { useSiteConfig } from './SiteConfigProvider';

/** Shown instead of guessed prices. */
export function ConfigError() {
  const { refresh } = useSiteConfig();
  return (
    <Banner>
      <p>לא הצלחנו לטעון את המחירים. בדקו את החיבור לאינטרנט ונסו שוב.</p>
      <Button variant="secondary" className="mt-3" onClick={refresh}>
        טעינה מחדש
      </Button>
    </Banner>
  );
}
