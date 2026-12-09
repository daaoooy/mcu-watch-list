import { useState } from "react";
import { Eye, X } from "lucide-react";
import { getTmdbBackdropUrl, getTmdbPosterUrl } from "@/lib/tmdb";
import { getNames, getOverview, type Title } from "../types";

const STATUS_LABEL_KO: Record<string, string> = {
  Released: "개봉/방영 완료",
  Ended: "완결",
  "Returning Series": "방영 중",
  "In Production": "제작 중",
  "Post Production": "후반 작업 중",
  Planned: "공개 예정",
  Canceled: "취소됨",
};

// 페이즈를 더 큰 단위로 묶은 공식 사가 구분 — Phase 1~3은 인피니티 사가, Phase 4~6은 멀티버스 사가.
function getSagaLabel(phase: number): string {
  return phase <= 3 ? "인피니티 사가" : "멀티버스 사가";
}

function DetailModal({
  title,
  watched,
  prerequisites,
  onClose,
}: {
  title: Title;
  watched: boolean;
  prerequisites: { title: Title; reason: string; watched: boolean }[];
  onClose: () => void;
}) {
  const { primary: name, secondary: nameEn } = getNames(title);
  const overview = getOverview(title);
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [overviewRevealed, setOverviewRevealed] = useState(false);
  const overviewVisible = watched || overviewRevealed;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-sm flex-col overflow-hidden rounded-lg bg-(--bg) shadow-sm"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative shrink-0">
          {title.backdrop_path ? (
            <img
              src={getTmdbBackdropUrl(title.backdrop_path)}
              alt=""
              className="h-40 w-full object-cover"
            />
          ) : (
            <div className="h-40 w-full bg-(--border)" />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute top-3 right-3 rounded-full bg-black/50 p-1 text-white"
          >
            <X size={18} />
          </button>
          {title.poster_path && (
            <img
              src={getTmdbPosterUrl(title.poster_path, "w500")}
              alt={name}
              className="absolute -bottom-8 left-6 h-24 w-16 rounded object-cover shadow-[var(--shadow)]"
            />
          )}
        </div>

        <div
          className={`flex flex-col gap-3 overflow-y-auto p-6 ${title.poster_path ? "pt-11" : ""}`}
        >
          <div>
            <h2 className="text-lg">{name}</h2>
            {nameEn && <p className="text-sm opacity-50">{nameEn}</p>}
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-70">
            <span>{title.type === "movie" ? "영화" : "드라마"}</span>
            <span>{title.release_date}</span>
            {title.runtime && <span>{title.runtime}분</span>}
            {title.status && (
              <span>{STATUS_LABEL_KO[title.status] ?? title.status}</span>
            )}
            {title.phase && (
              <span>
                {getSagaLabel(title.phase)} · 페이즈 {title.phase}
              </span>
            )}
          </div>

          {overview &&
            (overviewVisible ? (
              <p className="text-sm leading-relaxed">{overview}</p>
            ) : (
              <div className="relative">
                <p className="text-sm leading-relaxed blur-sm select-none">{overview}</p>
                <button
                  type="button"
                  onClick={() => setOverviewRevealed(true)}
                  className="absolute inset-0 flex items-center justify-center gap-1 rounded bg-(--bg)/70 text-xs"
                >
                  <Eye size={14} />
                  스포일러 보기
                </button>
              </div>
            ))}

          {prerequisites.length > 0 && (
            <div className="flex flex-col gap-2 rounded border border-(--accent-border) bg-(--accent-bg) p-3">
              <p className="text-xs text-(--accent)">먼저 보면 좋은 작품</p>
              <div className="flex flex-col divide-y divide-(--accent-border)">
                {prerequisites.map(({ title: prerequisite, reason, watched }) => {
                  const revealed = watched || revealedIds.has(prerequisite.id);
                  return (
                    <div
                      key={prerequisite.id}
                      className="flex flex-col gap-1.5 py-2 text-xs first:pt-0 last:pb-0"
                    >
                      <p className="font-medium">{getNames(prerequisite).primary}</p>
                      {revealed ? (
                        <p className="opacity-70">{reason}</p>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedIds((prev) => new Set(prev).add(prerequisite.id))
                          }
                          className="flex w-fit items-center gap-1 rounded-full bg-(--accent) px-2.5 py-1 text-white"
                        >
                          <Eye size={12} />
                          스포일러 보기
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DetailModal;
