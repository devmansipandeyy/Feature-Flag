import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getTheme, setTheme } from '@/lib/theme';

export function ThemeToggle() {
  const [theme, setT] = useState(getTheme());
  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setT(next);
  }
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
