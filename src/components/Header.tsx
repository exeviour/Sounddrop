import { useState } from 'react';
import { Download, Menu, Moon, Search, Sun, X } from 'lucide-react';
import type { AppTab } from '../types.ts';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onFocusSearch: () => void;
  onOpenInstall: () => void;
  showInstallAction?: boolean;
  savedCount: number;
  downloadsCount: number;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'search', label: 'Search' },
  { id: 'charts', label: 'Charts' },
  { id: 'saved', label: 'Saved' },
  { id: 'downloads', label: 'Downloads' },
];

export function Header({
  activeTab,
  onSelectTab,
  isDark,
  onToggleTheme,
  onFocusSearch,
  onOpenInstall,
  showInstallAction = true,
  savedCount,
  downloadsCount,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const handleNavClick = (tab: AppTab) => {
    onSelectTab(tab);
    setMenuOpen(false);
    if (tab === 'search') {
      setTimeout(onFocusSearch, 40);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-[#1f3445] bg-white/90 dark:bg-[#0f1f2d]/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('search')}
          className="font-display text-2xl font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer flex items-center"
          aria-label="SoundDrop home"
        >
          <span className="text-sky-600 dark:text-sky-400">sound</span>
          <span className="text-slate-900 dark:text-slate-100">drop</span>
        </button>

        {/* Zone 2: Concise single-line nav links (desktop) */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const count =
              item.id === 'saved' ? savedCount : item.id === 'downloads' ? downloadsCount : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
                {count > 0 && (
                  <span className="ml-1.5 text-xs tabular-nums text-slate-400 dark:text-slate-400">
                    {count}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-sky-600 dark:bg-sky-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme toggle + mobile drawer trigger */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onFocusSearch}
            className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1a3042] transition-colors cursor-pointer"
            aria-label="Jump to search"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1a3042] transition-colors cursor-pointer"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Light mode' : 'Dark mode'}
          >
            {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1a3042] transition-colors cursor-pointer"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-200 dark:border-[#1f3445] bg-white dark:bg-[#0f1f2d] px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const count =
              item.id === 'saved' ? savedCount : item.id === 'downloads' ? downloadsCount : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1a3042]'
                }`}
              >
                <span>{item.label}</span>
                {count > 0 && (
                  <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          {showInstallAction && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenInstall();
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-sky-700 dark:text-sky-300 hover:bg-slate-100 dark:hover:bg-[#1a3042] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Install SoundDrop</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
