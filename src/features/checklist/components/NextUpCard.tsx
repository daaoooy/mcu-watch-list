import { getTmdbPosterUrl } from "@/lib/tmdb";
import { getNames, type Title } from "../types";

type NextUpCardProps = {
  lastWatched: Title | null;
  releaseNext: Title | null;
  timelineNext: Title | null;
  rewatchMode: boolean;
};

function NextUpEntry({ label, title }: { label: string; title: Title }) {
  const { primary: name, secondary: nameEn } = getNames(title);
  return (
    <div className="flex items-center gap-3">
      {title.poster_path ? (
        <img
          src={getTmdbPosterUrl(title.poster_path)}
          alt={name}
          className="h-16 w-11 shrink-0 rounded object-cover"
        />
      ) : (
        <div className="h-16 w-11 shrink-0 rounded bg-black/10" />
      )}
      <div className="min-w-0">
        <p className="text-xs opacity-70">{label}</p>
        <p className="truncate font-medium">{name}</p>
        {nameEn && <p className="truncate text-xs opacity-50">{nameEn}</p>}
      </div>
    </div>
  );
}

function NextUpCard({
  lastWatched,
  releaseNext,
  timelineNext,
  rewatchMode,
}: NextUpCardProps) {
  if (!releaseNext && !timelineNext) {
    return (
      <div className="rounded-lg border border-(--border) p-4 text-sm">
        <p className="status">다 봤어요!</p>
      </div>
    );
  }

  const releaseLabel = rewatchMode ? "다음 재시청 추천 (개봉순)" : "다음 볼 작품 (개봉순)";
  const timelineLabel = rewatchMode ? "다음 재시청 추천 (내용순)" : "다음 볼 작품 (내용순)";

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-(--border) p-4 shadow-sm">
      {lastWatched && (
        <p className="truncate text-xs opacity-70">
          최근 본 작품:{" "}
          <span className="font-medium">{getNames(lastWatched).primary}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-4 sm:gap-6">
        {releaseNext && <NextUpEntry label={releaseLabel} title={releaseNext} />}
        {timelineNext && <NextUpEntry label={timelineLabel} title={timelineNext} />}
      </div>
    </div>
  );
}

export default NextUpCard;
