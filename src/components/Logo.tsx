export function Logo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#365CF5" />
      <text x="16" y="22" textAnchor="middle" fill="#fff" fontFamily="Inter, Arial, sans-serif" fontSize="18" fontWeight="700">
        S
      </text>
    </svg>
  );
}
