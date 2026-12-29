import {
  Activity,
  FileCheck2,
  FolderKanban,
  Home,
  LayoutDashboard,
  LayoutTemplate,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  PlusSquare,
  Settings,
  ArrowUpRight,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';

export type NavSection =
  | 'home'
  | 'dashboard'
  | 'new-brief'
  | 'analysis'
  | 'saved'
  | 'templates'
  | 'activity'
  | 'settings';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onReturnToLanding: () => void;
  savedCount: number;
  hasActiveBrief: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'new-brief', label: 'New Analysis', icon: PlusSquare },
  { id: 'analysis', label: 'Brief Analysis', icon: FileCheck2 },
  { id: 'saved', label: 'All Briefs', icon: FolderKanban },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeSection,
  onNavigate,
  onReturnToLanding,
  savedCount,
  hasActiveBrief,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (section: NavSection) => {
    onNavigate(section);
    onCloseMobile();
  };

  const renderContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col bg-white dark:bg-[#0E1422] border-r border-slate-200 dark:border-slate-800">
      {/* Brand + Collapse Control */}
      <div
        className={`flex h-16 items-center border-b border-slate-200 dark:border-slate-800 ${
          isCompact ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          title="BriefReady Overview"
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
        >
          <BrandMark compact={isCompact} />
        </button>

        {!isCompact && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {/* Expand Button when collapsed */}
      {isCompact && (
        <div className="hidden lg:flex justify-center pt-3">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Primary Action Button */}
      <div className={isCompact ? 'px-2.5 pt-3' : 'px-3 pt-4'}>
        <button
          type="button"
          onClick={() => handleSelect('new-brief')}
          title="Create New Brief"
          className={`w-full inline-flex items-center justify-center gap-2 rounded-lg font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-500 hover:to-emerald-500 shadow-sm transition-all whitespace-nowrap ${
            isCompact ? 'h-10 px-0' : 'py-2.5 px-3 text-xs'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" />
          {!isCompact && <span>New Brief</span>}
        </button>
      </div>

      {/* Navigation Links */}
      <nav className={`flex-1 py-4 space-y-1 overflow-y-auto panel-scroll ${isCompact ? 'px-2.5' : 'px-3'}`} aria-label="Workspace navigation">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const isAnalysisDisabled = item.id === 'analysis' && !hasActiveBrief;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              disabled={isAnalysisDisabled}
              title={item.label}
              className={`w-full flex items-center rounded-lg text-sm font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                isCompact ? 'justify-center h-10 px-0' : 'justify-between gap-2 px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-sky-500/12 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border border-sky-500/20'
                  : isAnalysisDisabled
                    ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className={`flex items-center min-w-0 ${isCompact ? '' : 'gap-2.5'}`}>
                <Icon className="h-4 w-4 shrink-0" />
                {!isCompact && <span className="truncate">{item.label}</span>}
              </span>
              {!isCompact && item.id === 'saved' && (
                <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                  {savedCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Workspace Identity Footer */}
      <div className={`border-t border-slate-200 dark:border-slate-800 ${isCompact ? 'p-2.5' : 'p-4 space-y-3'}`}>
        {!isCompact ? (
          <>
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                DH
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  DoomHackers
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  HackTheFuture 2026
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onReturnToLanding}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              <span>Product website</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onReturnToLanding}
            title="Product website"
            aria-label="Product website"
            className="w-full h-9 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70"
          >
            <ArrowUpRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[68px]' : 'w-[256px]'
        }`}
      >
        {renderContent(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[268px] max-w-[82vw] h-full shadow-2xl">
            {renderContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
