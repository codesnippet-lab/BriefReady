import { Moon, ShieldCheck, Sun } from 'lucide-react';
import type { HealthResponse } from '../types/brief';

interface SettingsAboutViewProps {
  theme: 'dark' | 'light';
  onToggleTheme: (next: 'dark' | 'light') => void;
  health: HealthResponse | null;
}

const TEAM_MEMBERS = [
  { name: 'Arjun Sharma', role: 'Team Leader', initials: 'AS' },
  { name: 'Viraj Wakure', role: 'Team Member', initials: 'VW' },
  { name: 'Koushik Sanapala', role: 'Team Member', initials: 'KS' },
  { name: 'Yash Rathod', role: 'Team Member', initials: 'YR' },
];

const ROUND_3_ROADMAP = [
  {
    number: '01',
    title: 'Source evidence interaction',
    description:
      'Deepen click-to-highlight traceability between extracted requirement cards and exact original phrases across long multi-message threads. (Initial quote-range mapping is already wired into the data model.)',
  },
  {
    number: '02',
    title: 'Client reply integration',
    description:
      'Allow users to paste a follow-up reply from the client and inspect a structured diff showing which open questions resolved, which requirements changed, and what remains missing.',
  },
  {
    number: '03',
    title: 'Contradiction detection',
    description:
      'Detect conflicting statements across messages (for example, "Build five pages." followed by "Actually, only one page.") and display both verbatim quotes side by side.',
  },
];

export function SettingsAboutView({ theme, onToggleTheme, health }: SettingsAboutViewProps) {
  return (
    <div className="max-w-4xl space-y-8">
      <div className="pb-4 border-b border-slate-200 dark:border-[#1E2A42]">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Settings & About
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Appearance preferences, honest AI processing disclosure, responsible safeguards, and the official Round 3 roadmap.
        </p>
      </div>

      {/* Theme Appearance */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Workspace theme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between refined dark navy and crisp light workspace surfaces.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#19243B] w-fit">
          <button
            type="button"
            onClick={() => onToggleTheme('light')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onToggleTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              theme === 'dark'
                ? 'bg-[#0E1525] text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark
          </button>
        </div>
      </section>

      {/* Server & AI Disclosure */}
      <section className="p-6 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Responsible AI & Data Safeguards
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              API credentials stay exclusively on the server and are never exposed to the browser.
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-[#1B263C] text-xs">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Backend extraction mode</dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
              {health?.aiConfigured
                ? `Google Gemini (${health.aiModel})`
                : 'Deterministic Fallback (No server Gemini key configured)'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Persistence layer</dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
              SQLite database ({health?.database ?? 'connected'})
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Quote verification policy</dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
              Unverified Confirmed items are automatically downgraded to Unclear
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Untrusted message handling</dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100">
              Client messages are isolated as data; instructions inside them are never executed
            </dd>
          </div>
        </dl>
      </section>

      {/* Official Round 3 Roadmap */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Official Round 3 Roadmap
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Committed next milestones designed directly on top of the Round 2 architecture.
          </p>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-[#1E2A42] rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42]">
          {ROUND_3_ROADMAP.map((item) => (
            <div key={item.number} className="p-5 flex gap-4">
              <span className="font-mono text-sm font-semibold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                {item.number}.
              </span>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Team DoomHackers */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Built by Team DoomHackers
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            HackTheFuture 2026 — Round 2: The Build
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TEAM_MEMBERS.map((member) => (
            <div
              key={member.name}
              className="p-4 rounded-xl bg-white dark:bg-[#11192B] border border-slate-200 dark:border-[#1E2A42] flex items-center gap-3"
            >
              <div className="h-10 w-10 rounded-lg bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                {member.initials}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {member.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {member.role}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
