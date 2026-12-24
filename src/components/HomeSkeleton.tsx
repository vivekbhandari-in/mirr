/**
 * Layout-matched calm skeleton screen shown while IndexedDB hydrates
 * so Home appears with zero layout jump.
 */
export function HomeSkeleton() {
  return (
    <main
      aria-label="Loading MIRR"
      aria-busy="true"
      className="mx-auto flex w-full max-w-[760px] flex-1 flex-col overflow-hidden"
    >
      <span className="sr-only">Loading your journal</span>

      {/* Top curved shade skeleton */}
      <div className="top-shade relative z-10 flex flex-none flex-col gap-4 rounded-b-[32px] px-5 pt-4 pb-3 sm:px-7 md:mx-4 md:px-8 md:pt-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="skeleton-block h-[44px] w-[44px] rounded-[14px]" />
            <div className="flex flex-col gap-1.5">
              <div className="skeleton-block h-4 w-14 rounded-full" />
              <div className="skeleton-block h-2 w-12 rounded-full" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="skeleton-block h-10 w-10 rounded-full" />
            <div className="skeleton-block h-10 w-10 rounded-full" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 py-0.5">
          <div className="skeleton-block h-7 w-36 rounded-full" />
          <div className="skeleton-block h-3.5 w-24 rounded-full" />
        </div>

        <div className="grid grid-cols-7 gap-1 py-0.5 sm:gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="skeleton-block mx-auto h-[60px] w-full max-w-[48px] rounded-[16px]"
            />
          ))}
        </div>

        <div className="skeleton-block mx-auto -mt-1 h-[4px] w-10 rounded-full" />
      </div>

      {/* Lower canvas card skeletons */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pt-5 pb-[116px] sm:px-6 md:px-8">
        <div className="paper-card flex flex-col gap-4 rounded-[24px] p-5 sm:p-6">
          <div
            className="flex items-center justify-between border-b pb-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <div className="skeleton-block h-3.5 w-36 rounded-full" />
            <div className="skeleton-block h-3.5 w-20 rounded-full" />
          </div>
          <div className="flex flex-col gap-2.5 py-2">
            <div className="skeleton-block h-4 w-[86%] rounded-full" />
            <div className="skeleton-block h-4 w-[72%] rounded-full" />
            <div className="skeleton-block h-4 w-[54%] rounded-full" />
          </div>
        </div>

        <div className="paper-card flex flex-col overflow-hidden rounded-[24px]">
          <div
            className="flex items-center justify-between border-b px-5 py-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <div className="skeleton-block h-3.5 w-20 rounded-full" />
            <div className="skeleton-block h-3.5 w-14 rounded-full" />
          </div>
          <div className="flex flex-col gap-2 px-5 py-3.5">
            <div className="skeleton-block h-3 w-28 rounded-full" />
            <div className="skeleton-block h-4 w-[78%] rounded-full" />
          </div>
        </div>
      </div>
    </main>
  );
}
