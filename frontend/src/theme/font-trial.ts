// Development only: open the site with ?font=heebo, ?font=assistant or ?font=rubik to compare.
// Delete this file and the two dev dependencies once the owner has chosen.
import '@fontsource-variable/assistant/index.css';
import '@fontsource-variable/rubik/index.css';

const FONTS: Record<string, string> = {
  heebo: '"Heebo Variable"',
  assistant: '"Assistant Variable"',
  rubik: '"Rubik Variable"',
};

const font = FONTS[new URLSearchParams(location.search).get('font') ?? ''];
if (font) document.documentElement.style.setProperty('--site-font', `${font}, Arial, sans-serif`);
