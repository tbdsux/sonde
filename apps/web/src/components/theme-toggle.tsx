import { Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "~/components/ui/button";

// Inlined in <head> so the class is set before first paint: a dark page never flashes light. A saved choice beats the
// system setting; storage can throw when disabled, which just means the system setting.
export const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

// The icon follows the html class through CSS, so the server and client render the same markup.
export function ThemeToggle() {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      onClick={() => {
        const isDark = document.documentElement.classList.toggle("dark");

        try {
          localStorage.setItem("theme", isDark ? "dark" : "light");
        } catch {
          // Storage disabled: the choice lasts until reload.
        }
      }}
    >
      <HugeiconsIcon icon={Sun03Icon} className="hidden dark:block" />
      <HugeiconsIcon icon={Moon02Icon} className="dark:hidden" />
    </Button>
  );
}
