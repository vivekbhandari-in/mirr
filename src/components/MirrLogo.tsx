interface MirrLogoProps {
  size?: number;
  className?: string;
}

/**
 * Adaptive MIRR mascot logo cut cleanly from the supplied light/dark pair.
 * Swaps instantly via pure CSS media/data-theme rules with zero JS flash.
 */
export function MirrLogo({ size = 38, className = '' }: MirrLogoProps) {
  return (
    <span
      className={`inline-flex flex-none items-center justify-center select-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <img
        src="/icons/mirr-logo-light.png"
        alt="MIRR"
        width={size}
        height={size}
        draggable={false}
        className="mirr-logo-light h-full w-full object-contain"
      />
      <img
        src="/icons/mirr-logo-dark.png"
        alt="MIRR"
        width={size}
        height={size}
        draggable={false}
        className="mirr-logo-dark h-full w-full object-contain"
      />
    </span>
  );
}
