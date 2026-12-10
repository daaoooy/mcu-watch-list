import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  CircleHelp,
  RotateCcw,
  Square,
  SquareCheck,
} from "lucide-react";
import { getTmdbPosterUrl } from "@/lib/tmdb";
import { daysUntil, getNames, isReleased, type Episode, type Title } from "../types";
import type { SortOrder } from "./SortToggle";

const VIEWING_TIER_DOT: Record<Title["viewing_tier"], string> = {
  required: "bg-(--accent)",
  optional: "bg-(--optional)",
  skip: "bg-(--text)",
};

type ChecklistItemProps = {
  title: Title;
  sortOrder: SortOrder;
  watched: boolean;
  movieWatchCount: number;
  onRecordMovieWatch: (titleId: string, name: string) => void;
  onOpenMovieHistory: (titleId: string, name: string) => void;
  onOpenDetail: (title: Title) => void;
  episodes: Episode[];
  watchedEpisodes: Record<string, boolean>;
  episodeWatchCounts: Record<string, number>;
  onRecordEpisodeWatch: (episodeId: string, name: string) => void;
  onRecordEpisodesWatch: (episodeIds: string[]) => void;
  onOpenEpisodeHistory: (episodeId: string, name: string) => void;
};

function ChecklistItem({
  title,
  sortOrder,
  watched,
  movieWatchCount,
  onRecordMovieWatch,
  onOpenMovieHistory,
  onOpenDetail,
  episodes,
  watchedEpisodes,
  episodeWatchCounts,
  onRecordEpisodeWatch,
  onRecordEpisodesWatch,
  onOpenEpisodeHistory,
}: ChecklistItemProps) {
  const [expanded, setExpanded] = useState(false);
  const [eraNoticeOpen, setEraNoticeOpen] = useState(false);
  const [tierReasonOpen, setTierReasonOpen] = useState(false);
  const { primary: name, secondary: nameEn } = getNames(title);

  // 내용순 정렬일 때, 인유니버스 시점을 공식적으로 확정할 수 없는 작품(앤솔로지·멀티버스·미개봉 등)에는
  // 시대 구간 헤더 대신 이 작은 배지로 이유를 안내한다. 데스크톱은 hover(title 속성)로,
  // 모바일은 탭 시 토글되는 말풍선으로 같은 안내를 보여준다.
  const showTimelineEraNotice =
    sortOrder === "timeline" && title.timeline_order !== null && !title.timeline_era;
  const timelineEraNotice = showTimelineEraNotice ? (
    <span className="relative inline-flex shrink-0">
      <span
        role="button"
        tabIndex={0}
        onClick={(event) => {
          event.stopPropagation();
          setEraNoticeOpen((value) => !value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            setEraNoticeOpen((value) => !value);
          }
        }}
        onBlur={() => setEraNoticeOpen(false)}
        className="flex items-center opacity-50"
      >
        <CircleHelp size={13}>
          <title>공식 인유니버스 시점 정보 없음 (앤솔로지/멀티버스물이거나 아직 공개되지 않은 작품)</title>
        </CircleHelp>
      </span>
      {eraNoticeOpen && (
        <span className="absolute top-full left-0 z-10 mt-1 w-48 rounded bg-(--code-bg) p-2 text-xs leading-snug whitespace-normal shadow-md">
          공식 인유니버스 시점 정보 없음
          (앤솔로지/멀티버스물이거나 아직 공개되지 않은 작품)
        </span>
      )}
    </span>
  ) : null;

  // release_date가 아직 안 지났으면 미개봉/미공개 작품 — 정렬 방식과 무관하게 항상 표시.
  // status가 "Planned"면 날짜가 아직 안 굳어서 밀릴 수 있으니 "공개 예정"으로 두고,
  // 그보다 진행된 상태(Post Production 등)면 날짜가 확정됐다고 보고 D-day를 보여준다.
  const isUpcoming = !isReleased(title.release_date);
  const hasConfirmedDate = isUpcoming && title.status !== null && title.status !== "Planned";
  const upcomingBadge = isUpcoming ? (
    <span className="shrink-0 rounded-full bg-(--code-bg) px-1.5 py-1 text-[10px] leading-none whitespace-nowrap opacity-70">
      {hasConfirmedDate ? `D-${daysUntil(title.release_date)}` : "공개 예정"}
    </span>
  ) : null;

  // 확장 유니버스 작품은 MCU 시청 등급 체계 밖이라 이 배지를 보여주지 않는다.
  const viewingTierBadge = title.universe === "expanded" ? null : (
    <span className="relative inline-flex shrink-0 items-center gap-1">
      <span className={`h-2 w-2 rounded-full ${VIEWING_TIER_DOT[title.viewing_tier]}`} />
      {title.viewing_tier_reason && (
        <>
          <span
            role="button"
            tabIndex={0}
            onClick={(event) => {
              event.stopPropagation();
              setTierReasonOpen((value) => !value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                event.stopPropagation();
                setTierReasonOpen((value) => !value);
              }
            }}
            onBlur={() => setTierReasonOpen(false)}
            className="flex items-center opacity-50"
          >
            <CircleHelp size={13}>
              <title>{title.viewing_tier_reason}</title>
            </CircleHelp>
          </span>
          {tierReasonOpen && (
            <span className="absolute top-full left-0 z-10 mt-1 w-48 rounded bg-(--code-bg) p-2 text-xs leading-snug whitespace-normal shadow-md">
              {title.viewing_tier_reason}
            </span>
          )}
        </>
      )}
    </span>
  );

  const poster = title.poster_path ? (
    <img
      src={getTmdbPosterUrl(title.poster_path)}
      alt={name}
      className="h-16 w-11 shrink-0 rounded object-cover"
    />
  ) : (
    <div className="h-16 w-11 shrink-0 rounded bg-black/10" />
  );

  if (title.type === "movie") {
    const releaseYear = title.release_date.slice(0, 4);
    return (
      <li className="flex items-center gap-3 border-b border-(--border) py-3">
        <button
          type="button"
          onClick={() => onOpenDetail(title)}
          className={`flex min-w-0 flex-1 items-center gap-3 text-left ${
            watched ? "opacity-60" : ""
          }`}
        >
          {poster}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <p className="min-w-0 truncate">{name}</p>
              {upcomingBadge}
              {viewingTierBadge}
              {timelineEraNotice}
            </div>
            <p className="truncate text-xs opacity-50">
              {[nameEn, releaseYear].filter(Boolean).join(" · ")}
            </p>
          </div>
        </button>
        {watched ? (
          <>
            <button
              type="button"
              onClick={() => onOpenMovieHistory(title.id, name)}
              className="shrink-0 rounded-full bg-(--code-bg) px-2 py-1 text-xs whitespace-nowrap opacity-70"
            >
              {movieWatchCount}회 시청
            </button>
            <button
              type="button"
              onClick={() => onRecordMovieWatch(title.id, name)}
              className="flex shrink-0 items-center gap-1 rounded-full bg-(--accent) px-2 py-1 text-xs whitespace-nowrap text-white"
            >
              <RotateCcw size={12} />
              <span className="hidden sm:inline">재감상</span>
            </button>
          </>
        ) : isUpcoming ? (
          <span className="flex shrink-0 items-center gap-1 text-sm whitespace-nowrap opacity-30">
            <Square size={16} />
            봤음
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onRecordMovieWatch(title.id, name)}
            className="flex shrink-0 items-center gap-1 text-sm whitespace-nowrap opacity-70"
          >
            <Square size={16} />
            봤음
          </button>
        )}
      </li>
    );
  }

  const watchedCount = episodes.filter(
    (episode) => watchedEpisodes[episode.id],
  ).length;
  const seriesFullyWatched = episodes.length > 0 && watchedCount === episodes.length;

  // 시즌별로 묶어서 "이 시즌 전체 봤음" 일괄 체크 버튼을 보여준다.
  const episodesBySeason = new Map<number, Episode[]>();
  for (const episode of episodes) {
    const seasonEpisodes = episodesBySeason.get(episode.season_number) ?? [];
    seasonEpisodes.push(episode);
    episodesBySeason.set(episode.season_number, seasonEpisodes);
  }

  return (
    <li className="border-b border-(--border) py-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onOpenDetail(title)}
          className={`flex min-w-0 flex-1 items-center gap-3 text-left ${
            seriesFullyWatched ? "opacity-60" : ""
          }`}
        >
          {poster}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <p className="min-w-0 truncate">{name}</p>
              {upcomingBadge}
              {viewingTierBadge}
              {timelineEraNotice}
            </div>
            {nameEn && <p className="truncate text-xs opacity-50">{nameEn}</p>}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="flex shrink-0 items-center gap-1 text-xs whitespace-nowrap opacity-60"
        >
          {watchedCount} / {episodes.length}화
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </button>
      </div>

      {expanded && (
        <ul className="mt-2 flex flex-col gap-3 pl-10 sm:pl-14">
          {Array.from(episodesBySeason.entries()).map(([seasonNumber, seasonEpisodes]) => {
            const seasonUnwatchedReleasedIds = seasonEpisodes
              .filter(
                (episode) => isReleased(episode.air_date) && !watchedEpisodes[episode.id],
              )
              .map((episode) => episode.id);

            return (
              <li key={seasonNumber} className="flex flex-col">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-xs opacity-60">시즌 {seasonNumber}</p>
                  {seasonUnwatchedReleasedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onRecordEpisodesWatch(seasonUnwatchedReleasedIds)}
                      className="shrink-0 rounded-full bg-(--code-bg) px-2 py-1 text-xs whitespace-nowrap opacity-70"
                    >
                      이 시즌 전체 봤음
                    </button>
                  )}
                </div>
                <ul className="flex flex-col">
                  {seasonEpisodes.map((episode) => {
                    const episodeName = getNames(episode).primary;
                    const episodeWatched = !!watchedEpisodes[episode.id];
                    const episodeWatchCount = episodeWatchCounts[episode.id] ?? 0;
                    const episodeUpcoming = !isReleased(episode.air_date);

                    return (
                      <li
                        key={episode.id}
                        className="flex items-center gap-3 border-b border-(--border) py-2 text-sm last:border-none"
                      >
                        <div
                          className={`flex min-w-0 flex-1 items-center gap-3 ${
                            episodeWatched ? "opacity-60" : ""
                          }`}
                        >
                          {episode.still_path ? (
                            <img
                              src={getTmdbPosterUrl(episode.still_path, "w200")}
                              alt={episodeName}
                              className="h-10 w-16 shrink-0 rounded object-cover"
                            />
                          ) : (
                            <div className="h-10 w-16 shrink-0 rounded bg-black/10" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs opacity-60">에피소드 {episode.episode_number}</p>
                            <p className="flex items-center gap-1 truncate">
                              {episodeWatched && (
                                <SquareCheck size={13} className="shrink-0 text-(--accent)" />
                              )}
                              <span className="truncate">{episodeName}</span>
                            </p>
                          </div>
                        </div>
                        {episodeWatched ? (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenEpisodeHistory(episode.id, episodeName)
                              }
                              className="shrink-0 rounded-full bg-(--code-bg) px-2 py-1 text-xs whitespace-nowrap opacity-70"
                            >
                              {episodeWatchCount}회 시청
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRecordEpisodeWatch(episode.id, episodeName)
                              }
                              className="flex shrink-0 items-center gap-1 rounded-full bg-(--accent) px-2 py-1 text-xs whitespace-nowrap text-white"
                            >
                              <RotateCcw size={12} />
                              <span className="hidden sm:inline">재감상</span>
                            </button>
                          </>
                        ) : episodeUpcoming ? (
                          <span className="flex shrink-0 items-center gap-1 text-xs whitespace-nowrap opacity-30">
                            <Square size={14} />
                            봤음
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onRecordEpisodeWatch(episode.id, episodeName)
                            }
                            className="flex shrink-0 items-center gap-1 text-xs whitespace-nowrap opacity-70"
                          >
                            <Square size={14} />
                            봤음
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export default ChecklistItem;
