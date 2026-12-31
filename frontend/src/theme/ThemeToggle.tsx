import { IconButton } from '../ui/Button';
import { MoonIcon, SunIcon } from '../ui/icons';
import { toggleTheme, useTheme } from './theme';

export function ThemeToggle() {
  const dark = useTheme() === 'dark';
  return (
    <IconButton label={dark ? 'מעבר לתצוגה בהירה' : 'מעבר לתצוגה כהה'} onClick={toggleTheme}>
      {dark ? <SunIcon /> : <MoonIcon />}
    </IconButton>
  );
}
