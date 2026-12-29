import { ArrowRight } from 'lucide-react';
import { EXAMPLE_REQUESTS } from '../types/brief';

interface TemplatesViewProps {
  onUseTemplate: (template: { title: string; clientName: string; message: string }) => void;
}

const EXTRA_TEMPLATES = [
  {
    id: 'saas-mvp',
    label: 'SaaS Landing + Waitlist',
    category: 'Product Launch',
    title: 'SaaS Pre-Launch Website',
    clientName: 'LaunchGrid Labs',
    message:
      'We are launching a new B2B analytics tool next month and need a sleek landing page with a waitlist signup form, pricing section, and FAQ page. Should feel clean and modern. We can send the final logo and copy next week.',
  },
  {
    id: 'ecommerce',
    label: 'Boutique Online Store',
    category: 'E-Commerce',
    title: 'Handmade Ceramics Storefront',
    clientName: 'Kiln & Clay Studio',
    message:
      'I want to sell handmade ceramics online. Need a product catalogue, shopping cart, and checkout page with mobile support. Launch before the holiday season. Product photos will be shared soon.',
  },
];

export function TemplatesView({ onUseTemplate }: TemplatesViewProps) {
  const allTemplates = [
    ...EXAMPLE_REQUESTS.map((ex, idx) => ({
      id: ex.id,
      label: ex.label,
      category:
        idx === 0
          ? 'Local Business'
          : idx === 1
            ? 'Corporate Website'
            : idx === 2
              ? 'Stress Test'
              : idx === 3
                ? 'Multilingual'
                : 'Security Test',
      title: ex.title,
      clientName: ex.clientName,
      message: ex.message,
    })),
    ...EXTRA_TEMPLATES,
  ];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Starter Templates
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Pick a realistic client inquiry to test quote verification, vague-term detection, and gap analysis right away.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {allTemplates.map((tpl) => (
          <div
            key={tpl.id}
            className="p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-5 hover:border-blue-400 dark:hover:border-blue-500/60 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <div className="space-y-2">
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                {tpl.category}
              </p>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {tpl.label}
              </h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-4 font-mono">
                “{tpl.message}”
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                onUseTemplate({
                  title: tpl.title,
                  clientName: tpl.clientName,
                  message: tpl.message,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-[#0F172A] hover:text-white dark:hover:bg-blue-600 transition-colors"
            >
              Open in New Analysis
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
