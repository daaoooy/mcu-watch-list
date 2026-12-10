import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

type TypeFilter = "all" | "movie" | "series";
type TierFilter = "all" | "required" | "optional" | "skip";

type FilterBarProps = {
  typeFilter: TypeFilter;
  onTypeFilterChange: (value: TypeFilter) => void;
  tierFilter: TierFilter;
  onTierFilterChange: (value: TierFilter) => void;
  unwatchedOnly: boolean;
  onUnwatchedOnlyChange: (value: boolean) => void;
  hideTierFilter?: boolean;
};

const TYPE_OPTIONS: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "movie", label: "영화" },
  { value: "series", label: "드라마" },
];

const TIER_OPTIONS: { value: TierFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "required", label: "필수" },
  { value: "optional", label: "선택 관람" },
  { value: "skip", label: "건너뛰기 가능" },
];

function FilterBar({
  typeFilter,
  onTypeFilterChange,
  tierFilter,
  onTierFilterChange,
  unwatchedOnly,
  onUnwatchedOnlyChange,
  hideTierFilter = false,
}: FilterBarProps) {
  const tierTriggerRef = useRef<HTMLButtonElement>(null);
  const [tierMenuOpen, setTierMenuOpen] = useState(false);
  const [tierMenuPosition, setTierMenuPosition] = useState({ top: 0, left: 0 });
  const selectedTierOption =
    TIER_OPTIONS.find((option) => option.value === tierFilter) ??
    TIER_OPTIONS[0];

  function openTierMenu() {
    const rect = tierTriggerRef.current?.getBoundingClientRect();
    if (rect) setTierMenuPosition({ top: rect.bottom + 4, left: rect.left });
    setTierMenuOpen(true);
  }

  // 메뉴 위치는 열 때 한 번만 계산해서 고정하기 때문에, 스크롤하면 트리거 버튼과
  // 어긋나 보인다. 위치를 매번 다시 계산하는 대신 스크롤 시 메뉴를 닫는다.
  useEffect(() => {
    if (!tierMenuOpen) return;
    function handleScroll() {
      setTierMenuOpen(false);
    }
    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, [tierMenuOpen]);

  return (
    <div className="flex shrink-0 items-center gap-3 text-xs whitespace-nowrap">
      <div className="flex shrink-0 gap-1">
        {TYPE_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onTypeFilterChange(option.value)}
            className={
              typeFilter === option.value
                ? "shrink-0 rounded-full border border-(--accent) bg-(--accent) px-2.5 py-1 text-white transition-colors"
                : "shrink-0 rounded-full border border-(--border) px-2.5 py-1 transition-colors"
            }
          >
            {option.label}
          </button>
        ))}
      </div>
      {!hideTierFilter && (
        <>
          <span className="h-5 w-px shrink-0 bg-(--border)" />
          <button
            ref={tierTriggerRef}
            type="button"
            onClick={() => (tierMenuOpen ? setTierMenuOpen(false) : openTierMenu())}
            onBlur={() => setTierMenuOpen(false)}
            className="flex shrink-0 items-center gap-1 rounded-full border border-(--border) px-2.5 py-1"
          >
            {selectedTierOption.label}
            <ChevronDown size={11} className="opacity-60" />
          </button>
          {tierMenuOpen &&
            createPortal(
              <ul
                style={{ top: tierMenuPosition.top, left: tierMenuPosition.left }}
                className="fixed z-50 overflow-hidden rounded-lg border border-(--border) bg-(--bg) shadow-(--shadow)"
              >
                {TIER_OPTIONS.map((option) => (
                  <li key={option.value}>
                    <button
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        onTierFilterChange(option.value);
                        setTierMenuOpen(false);
                      }}
                      className={`block w-full px-3 py-1.5 text-left text-xs whitespace-nowrap ${
                        tierFilter === option.value ? "bg-(--accent-bg) text-(--accent)" : ""
                      }`}
                    >
                      {option.label}
                    </button>
                  </li>
                ))}
              </ul>,
              document.body,
            )}
        </>
      )}
      <span className="h-5 w-px shrink-0 bg-(--border)" />
      <button
        type="button"
        onClick={() => onUnwatchedOnlyChange(!unwatchedOnly)}
        className={
          unwatchedOnly
            ? "shrink-0 rounded-full border border-(--accent) bg-(--accent) px-2.5 py-1 text-white transition-colors"
            : "shrink-0 rounded-full border border-(--border) px-2.5 py-1 transition-colors"
        }
      >
        안 본 거
      </button>
    </div>
  );
}

export type { TierFilter, TypeFilter };
export default FilterBar;
