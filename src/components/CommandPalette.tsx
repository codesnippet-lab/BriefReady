import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  FileCheck2,
  FolderKanban,
  Home,
  LayoutDashboard,
  LayoutTemplate,
  Moon,
  PlusSquare,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import type { BriefRecord } from '../types/brief';
import type { NavSection } from './Sidebar';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  briefs: BriefRecord[];
  theme: 'dark' | 'light';
  onNavigate: (section: NavSection) => void;
  onOpenBrief: (brief: BriefRecord) => void;
  onToggleTheme: () => void;
  onReturnToLanding: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: typeof LayoutDashboard;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  briefs,
  theme,
  onNavigate,
  onOpenBrief,
  onToggleTheme,
  onReturnToLanding,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const commands = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'nav-home',
        group: 'Navigate',
        label: 'Home',
        subtitle: 'Quick actions, recent briefs & workspace summary',
        icon: Home,
        run: () => onNavigate('home'),
      },
      {
        id: 'nav-overview',
        group: 'Navigate',
        label: 'Overview',
        subtitle: 'Command center metrics & decisions',
        icon: LayoutDashboard,
        run: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-new',
        group: 'Navigate',
        label: 'New Analysis',
        subtitle: 'Paste a raw client message',
        icon: PlusSquare,
        run: () => onNavigate('new-brief'),
      },
      {
        id: 'nav-saved',
        group: 'Navigate',
        label: 'All Briefs',
        subtitle: `${briefs.length} saved in SQLite`,
        icon: FolderKanban,
        run: () => onNavigate('saved'),
      },
      {
        id: 'nav-templates',
        group: 'Navigate',
        label: 'Starter Templates',
        subtitle: 'Try Bakery, Hindi-English, or Prompt Injection demos',
        icon: LayoutTemplate,
        run: () => onNavigate('templates'),
      },
      {
        id: 'nav-activity',
        group: 'Navigate',
        label: 'Activity Log',
        subtitle: 'Audit history of brief updates',
        icon: Activity,
        run: () => onNavigate('activity'),
      },
      {
        id: 'nav-settings',
        group: 'Navigate',
        label: 'Settings & About',
        subtitle: 'AI mode disclosure & Round 3 roadmap',
        icon: Settings,
        run: () => onNavigate('settings'),
      },
      {
        id: 'action-theme',
        group: 'Actions',
        label: theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        subtitle: 'Toggle workspace appearance',
        icon: theme === 'dark' ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: 'action-landing',
        group: 'Actions',
        label: 'View Product Showcase',
        subtitle: 'Return to landing page & live demo',
        icon: ArrowRight,
        run: onReturnToLanding,
      },
    ];

    const briefItems: CommandItem[] = briefs.map((b) => ({
      id: `brief-${b.id}`,
      group: 'Saved Briefs',
      label: b.title,
      subtitle: `${b.clientName} · ${b.stats.confirmed}C / ${b.stats.unclear}U / ${b.stats.missing}M`,
      icon: FileCheck2,
      run: () => onOpenBrief(b),
    }));

    return [...base, ...briefItems];
  }, [briefs, theme, onNavigate, onOpenBrief, onToggleTheme, onReturnToLanding]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.subtitle ?? '').toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="specular-frame relative z-10 w-full max-w-xl rounded-2xl bg-white dark:bg-[#0C111E] border border-slate-200 dark:border-[#22304D] shadow-2xl overflow-hidden animate-brief-in"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-[#1A243A]">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a brief, view, or action..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#24324E] text-slate-500 dark:text-slate-400">
            Esc
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto panel-scroll py-2">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching commands or briefs.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    isActive
                      ? 'bg-blue-600/10 text-blue-700 dark:bg-[#17223B] dark:text-white'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.label}</p>
                      {item.subtitle && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
