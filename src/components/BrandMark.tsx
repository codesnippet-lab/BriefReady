interface BrandMarkProps {
  compact?: boolean;
  uppercase?: boolean;
}

export function BrandMark({ compact = false, uppercase = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="28"
          height="28"
          rx="7"
          className="fill-[#0F172A] dark:fill-blue-600"
        />
        <path
          d="M7.5 9.5H20.5M7.5 14H15.5M7.5 18.5H12"
          stroke="white"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M16 18.5L18.2 20.7L22 16.5"
          stroke="#60A5FA"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span
          className={`font-[family-name:var(--font-display)] font-bold text-[#0F172A] dark:text-white whitespace-nowrap ${
            uppercase ? 'text-[14px] tracking-[0.12em]' : 'text-[16px] tracking-tight'
          }`}
        >
          {uppercase ? 'BRIEFREADY' : 'BriefReady'}
        </span>
      )}
    </span>
  );
}
