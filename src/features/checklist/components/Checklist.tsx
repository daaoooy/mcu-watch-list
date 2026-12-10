import { lazy, Suspense, useState } from 'react'
import { Network, Search, Settings, X } from 'lucide-react'
import useSession from '@/features/auth/hooks/useSession'
import SettingsModal from '@/features/settings/components/SettingsModal'
import useChecklist, { type WatchLogEntry } from '../hooks/useChecklist'
import { getLeastRewatched, getNextUnwatched, getWatchCycle, isReleased, type Title } from '../types'
import ChecklistItem from './ChecklistItem'
import ChecklistSkeleton from './ChecklistSkeleton'
import DetailModal from './DetailModal'
import FilterBar, { type TierFilter, type TypeFilter } from './FilterBar'
import NextUpCard from './NextUpCard'
import ProgressBar from './ProgressBar'
import RatingModal from './RatingModal'
import SortToggle, { type SortOrder } from './SortToggle'
import UniverseToggle, { type UniverseView } from './UniverseToggle'
import WatchHistoryModal from './WatchHistoryModal'

// React Flow가 꽤 무거워서, 실제로 열 때만 불러오도록 지연 로딩한다.
const TimelineMindMap = lazy(() => import('./TimelineMindMap'))

type ActiveLog = { kind: 'movie' | 'episode'; id: string; name: string }
type HistoryTarget = { kind: 'movie' | 'episode'; id: string; name: string; entries: WatchLogEntry[] }

type ChecklistProps = {
  onLogout: () => void
}

function Checklist({ onLogout }: ChecklistProps) {
  const { session } = useSession()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mindMapOpen, setMindMapOpen] = useState(false)
  const {
    titles,
    titleConnections,
    episodesByTitleId,
    watchedMovies,
    watchedEpisodes,
    movieWatchCounts,
    episodeWatchCounts,
    lastWatchedTitleId,
    recommendationAnchorTitleId,
    loading,
    recordMovieWatch,
    recordEpisodeWatch,
    recordEpisodesWatch,
    updateMovieLog,
    updateEpisodeLog,
    fetchMovieLogEntries,
    fetchEpisodeLogEntries,
    deleteMovieLogEntry,
    deleteEpisodeLogEntry,
  } = useChecklist()

  const [activeLog, setActiveLog] = useState<ActiveLog | null>(null)
  const [historyTarget, setHistoryTarget] = useState<HistoryTarget | null>(null)
  const [detailTarget, setDetailTarget] = useState<Title | null>(null)
  const [universeView, setUniverseView] = useState<UniverseView>('mcu')
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [tierFilter, setTierFilter] = useState<TierFilter>('all')
  const [unwatchedOnly, setUnwatchedOnly] = useState(false)
  const [sortOrder, setSortOrder] = useState<SortOrder>('release')

  if (loading) {
    return <ChecklistSkeleton />
  }

  async function handleRecordMovieWatch(titleId: string, name: string) {
    const logId = await recordMovieWatch(titleId)
    if (logId) setActiveLog({ kind: 'movie', id: logId, name })
  }

  async function handleRecordEpisodeWatch(episodeId: string, name: string) {
    const logId = await recordEpisodeWatch(episodeId)
    if (logId) setActiveLog({ kind: 'episode', id: logId, name })
  }

  async function handleRecordEpisodesWatch(episodeIds: string[]) {
    await recordEpisodesWatch(episodeIds)
  }

  function handleSaveLog(rating: number | null, comment: string | null) {
    if (!activeLog) return
    if (activeLog.kind === 'movie') {
      updateMovieLog(activeLog.id, { rating, comment })
    } else {
      updateEpisodeLog(activeLog.id, { rating, comment })
    }
    setActiveLog(null)
  }

  async function handleOpenMovieHistory(titleId: string, name: string) {
    const entries = await fetchMovieLogEntries(titleId)
    setHistoryTarget({ kind: 'movie', id: titleId, name, entries })
  }

  async function handleOpenEpisodeHistory(episodeId: string, name: string) {
    const entries = await fetchEpisodeLogEntries(episodeId)
    setHistoryTarget({ kind: 'episode', id: episodeId, name, entries })
  }

  async function handleDeleteHistoryEntry(logId: string) {
    if (!historyTarget) return
    if (historyTarget.kind === 'movie') {
      await deleteMovieLogEntry(historyTarget.id, logId)
    } else {
      await deleteEpisodeLogEntry(historyTarget.id, logId)
    }
    setHistoryTarget({
      ...historyTarget,
      entries: historyTarget.entries.filter((entry) => entry.id !== logId),
    })
  }

  // 날짜를 바꾸면 목록 정렬(watched_at 내림차순)이 달라질 수 있어서, 로컬에서 끼워 넣지 않고
  // 다시 조회해서 historyTarget.entries를 갈아치운다.
  async function handleUpdateHistoryEntry(
    logId: string,
    entry: { watched_at: string; rating: number | null; comment: string | null },
  ) {
    if (!historyTarget) return
    if (historyTarget.kind === 'movie') {
      await updateMovieLog(logId, entry)
      const entries = await fetchMovieLogEntries(historyTarget.id)
      setHistoryTarget({ ...historyTarget, entries })
    } else {
      await updateEpisodeLog(logId, entry)
      const entries = await fetchEpisodeLogEntries(historyTarget.id)
      setHistoryTarget({ ...historyTarget, entries })
    }
  }

  function isFullyWatched(title: Title) {
    if (title.type === 'movie') return !!watchedMovies[title.id]
    const episodes = episodesByTitleId[title.id] ?? []
    return episodes.length > 0 && episodes.every((episode) => watchedEpisodes[episode.id])
  }

  // 선행 작품 연결 전체 — 사유 자체가 선행 작품의 스포일러일 수 있어서, 이미 봤는지
  // 여부만 같이 내려주고 가리는 건 DetailModal에서 처리한다.
  function getPrerequisites(title: Title) {
    return titleConnections
      .filter((connection) => connection.to_title_id === title.id)
      .map((connection) => {
        const prerequisite = titles.find((candidate) => candidate.id === connection.from_title_id)
        return prerequisite
          ? { title: prerequisite, reason: connection.reason, watched: isFullyWatched(prerequisite) }
          : null
      })
      .filter((entry): entry is { title: Title; reason: string; watched: boolean } => entry !== null)
  }

  // 필터와 무관하게 전체 titles 기준으로 계산 (지금 어떤 필터를 보고 있든 추천은 항상 같아야 함).
  // "최근 본 작품"(화면 표시)과 "추천 기준점"은 다르다 — 기준점은 재시청으로 되돌아가면 안 되고
  // 각 작품을 처음 봤을 때만 갱신된다 (recommendationAnchorTitleId, useChecklist 참고).
  const lastWatchedTitle = titles.find((title) => title.id === lastWatchedTitleId) ?? null
  const recommendationAnchor =
    titles.find((title) => title.id === recommendationAnchorTitleId) ?? null
  // 진행률/추천은 MCU 캐논 기준으로만 계산한다 — 확장 유니버스는 별도 필터로만 노출되는
  // 완전히 다른 체계라 페이즈/시청등급/선행작품/타임라인 로직과 섞이면 안 된다.
  const mcuTitles = titles.filter((title) => title.universe === 'mcu')
  const releasedTitles = mcuTitles.filter((title) => isReleased(title.release_date))

  // 공개된 작품을 전부 한 번씩 다 봤으면("1회독 완주") 더 이상 미체크 작품이 없어서
  // getNextUnwatched는 항상 null만 반환한다 — 이때는 재시청 회차가 가장 뒤처진 작품을 추천한다.
  const hasUnwatchedReleased = releasedTitles.some((title) => !isFullyWatched(title))
  const getCycle = (title: Title) =>
    getWatchCycle(title, episodesByTitleId[title.id] ?? [], movieWatchCounts, episodeWatchCounts)

  const releaseNext = hasUnwatchedReleased
    ? getNextUnwatched(
        mcuTitles,
        (title) => title.release_date,
        recommendationAnchor?.release_date ?? null,
        isFullyWatched,
      )
    : getLeastRewatched(releasedTitles, (title) => title.release_date, getCycle)
  const timelineNext = hasUnwatchedReleased
    ? getNextUnwatched(
        mcuTitles,
        (title) => title.timeline_order,
        recommendationAnchor?.timeline_order ?? null,
        isFullyWatched,
      )
    : getLeastRewatched(releasedTitles, (title) => title.timeline_order, getCycle)

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredTitles = titles.filter((title) => {
    if (title.universe !== universeView) return false
    if (typeFilter !== 'all' && title.type !== typeFilter) return false
    if (universeView === 'mcu' && tierFilter !== 'all' && title.viewing_tier !== tierFilter) return false
    if (unwatchedOnly && isFullyWatched(title)) return false
    if (
      normalizedQuery &&
      !title.name_ko?.toLowerCase().includes(normalizedQuery) &&
      !title.name_en.toLowerCase().includes(normalizedQuery)
    ) {
      return false
    }
    return true
  })

  // titles는 이미 release_date순으로 조회돼있어서, 개봉순일 땐 그대로 두고
  // 내용순일 때만 timeline_order 기준으로 다시 정렬한다 (없는 값은 뒤로).
  const sortedTitles =
    sortOrder === 'timeline'
      ? [...filteredTitles].sort(
          (a, b) => (a.timeline_order ?? Infinity) - (b.timeline_order ?? Infinity),
        )
      : filteredTitles

  // 개봉순일 때만 페이즈로 그룹핑한다. 페이즈는 제작/개봉 기준 구분이라 내용순(시대순)과는
  // 경계가 어긋나기 때문에, 내용순일 땐 그룹 없이 하나의 타임라인으로 쭉 보여준다.
  const titlesByPhase = new Map<number, Title[]>()
  if (sortOrder === 'release') {
    for (const title of sortedTitles) {
      const phase = title.phase ?? 0
      if (!titlesByPhase.has(phase)) titlesByPhase.set(phase, [])
      titlesByPhase.get(phase)?.push(title)
    }
  }
  const phaseKeys = Array.from(titlesByPhase.keys()).sort((a, b) => a - b)

  // 내용순일 때 시대 구간(timeline_era)으로 묶는다. era가 없는 작품(공식 연도 미확정,
  // 앤솔로지/멀티버스물 등)은 새 헤더를 만들지 않고 현재 구간에 그대로 이어붙인다.
  const timelineSegments: { label: string | null; titles: Title[] }[] = []
  if (sortOrder === 'timeline') {
    for (const title of sortedTitles) {
      const currentSegment = timelineSegments[timelineSegments.length - 1]
      if (title.timeline_era && title.timeline_era !== currentSegment?.label) {
        timelineSegments.push({ label: title.timeline_era, titles: [title] })
      } else if (currentSegment) {
        currentSegment.titles.push(title)
      } else {
        timelineSegments.push({ label: null, titles: [title] })
      }
    }
  }

  // 진행률은 아직 공개 안 된 작품/에피소드를 분모에서 제외한다 — 미공개작은 "봤음" 처리 자체가
  // 불가능해서(useChecklist의 recordMovieWatch/recordEpisodeWatch 가드) 포함하면 항상 진행률이 깎인다.
  const totalMovies = releasedTitles.filter((title) => title.type === 'movie').length
  const watchedMovieCount = releasedTitles.filter(
    (title) => title.type === 'movie' && watchedMovies[title.id],
  ).length
  const totalSeries = releasedTitles.filter((title) => title.type === 'series').length
  const watchedSeriesCount = releasedTitles.filter(
    (title) => title.type === 'series' && isFullyWatched(title),
  ).length
  const allEpisodes = Object.values(episodesByTitleId)
    .flat()
    .filter((episode) => isReleased(episode.air_date))
  const watchedEpisodeCount = allEpisodes.filter((episode) => watchedEpisodes[episode.id]).length

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h1>MCU WATCH LIST</h1>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="설정"
          className="mt-2 shrink-0 text-(--text)"
        >
          <Settings size={20} />
        </button>
      </div>
      <UniverseToggle value={universeView} onChange={setUniverseView} />
      {universeView === 'mcu' && (
        <>
          <ProgressBar
            movies={{ watched: watchedMovieCount, total: totalMovies }}
            series={{ watched: watchedSeriesCount, total: totalSeries }}
            overall={{
              watched: watchedMovieCount + watchedEpisodeCount,
              total: totalMovies + allEpisodes.length,
            }}
          />
          <NextUpCard
            lastWatched={lastWatchedTitle}
            releaseNext={releaseNext}
            timelineNext={timelineNext}
            rewatchMode={!hasUnwatchedReleased}
          />
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-3 text-[10px] opacity-70">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-(--accent)" />
                필수
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-(--optional)" />
                선택 관람
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-(--text)" />
                건너뛰기 가능
              </span>
            </div>
            <p className="text-[10px] opacity-50">
              메인 스토리(어벤져스-타노스-캉-둠 라인) 이해에 필요한 정도 기준
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMindMapOpen(true)}
            className="flex items-center justify-center gap-2 rounded-lg border border-(--border) p-3 text-sm shadow-sm"
          >
            <Network size={16} />
            전체 타임라인 보기
          </button>
        </>
      )}
      <div className="relative">
        <Search size={14} className="absolute top-1/2 left-3 -translate-y-1/2 opacity-50" />
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="제목으로 검색"
          className="w-full rounded-full border border-(--border) bg-(--bg) py-2 pr-9 pl-9 text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="검색어 지우기"
            className="absolute top-1/2 right-3 -translate-y-1/2 opacity-50"
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <FilterBar
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          tierFilter={tierFilter}
          onTierFilterChange={setTierFilter}
          unwatchedOnly={unwatchedOnly}
          onUnwatchedOnlyChange={setUnwatchedOnly}
          hideTierFilter={universeView === 'expanded'}
        />
        <span className="h-5 w-px shrink-0 bg-(--border)" />
        <SortToggle sortOrder={sortOrder} onChange={setSortOrder} />
      </div>
      {filteredTitles.length === 0 && <p className="status">조건에 맞는 작품이 없어요</p>}
      {universeView === 'expanded' ? (
        <ul className="flex flex-col">
          {filteredTitles.map((title) => (
            <ChecklistItem
              key={title.id}
              title={title}
              sortOrder="release"
              watched={!!watchedMovies[title.id]}
              movieWatchCount={movieWatchCounts[title.id] ?? 0}
              onRecordMovieWatch={handleRecordMovieWatch}
              onOpenMovieHistory={handleOpenMovieHistory}
              onOpenDetail={setDetailTarget}
              episodes={episodesByTitleId[title.id] ?? []}
              watchedEpisodes={watchedEpisodes}
              episodeWatchCounts={episodeWatchCounts}
              onRecordEpisodeWatch={handleRecordEpisodeWatch}
              onRecordEpisodesWatch={handleRecordEpisodesWatch}
              onOpenEpisodeHistory={handleOpenEpisodeHistory}
            />
          ))}
        </ul>
      ) : sortOrder === 'timeline' ? (
        timelineSegments.map((segment, index) => (
          <section key={segment.label ?? `무라벨-${index}`} className="flex flex-col gap-2">
            {segment.label && <h2 className="text-lg">{segment.label}</h2>}
            <ul className="flex flex-col">
              {segment.titles.map((title) => (
                <ChecklistItem
                  key={title.id}
                  title={title}
                  sortOrder={sortOrder}
                  watched={!!watchedMovies[title.id]}
                  movieWatchCount={movieWatchCounts[title.id] ?? 0}
                  onRecordMovieWatch={handleRecordMovieWatch}
                  onOpenMovieHistory={handleOpenMovieHistory}
                  onOpenDetail={setDetailTarget}
                  episodes={episodesByTitleId[title.id] ?? []}
                  watchedEpisodes={watchedEpisodes}
                  episodeWatchCounts={episodeWatchCounts}
                  onRecordEpisodeWatch={handleRecordEpisodeWatch}
                  onRecordEpisodesWatch={handleRecordEpisodesWatch}
                  onOpenEpisodeHistory={handleOpenEpisodeHistory}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        phaseKeys.map((phase) => (
          <section key={phase} className="flex flex-col gap-2">
            <h2 className="text-lg">{phase === 0 ? '미분류' : `페이즈 ${phase}`}</h2>
            <ul className="flex flex-col">
              {titlesByPhase.get(phase)?.map((title) => (
                <ChecklistItem
                  key={title.id}
                  title={title}
                  sortOrder={sortOrder}
                  watched={!!watchedMovies[title.id]}
                  movieWatchCount={movieWatchCounts[title.id] ?? 0}
                  onRecordMovieWatch={handleRecordMovieWatch}
                  onOpenMovieHistory={handleOpenMovieHistory}
                  onOpenDetail={setDetailTarget}
                  episodes={episodesByTitleId[title.id] ?? []}
                  watchedEpisodes={watchedEpisodes}
                  episodeWatchCounts={episodeWatchCounts}
                  onRecordEpisodeWatch={handleRecordEpisodeWatch}
                  onRecordEpisodesWatch={handleRecordEpisodesWatch}
                  onOpenEpisodeHistory={handleOpenEpisodeHistory}
                />
              ))}
            </ul>
          </section>
        ))
      )}

      {activeLog && (
        <RatingModal
          name={activeLog.name}
          onSave={handleSaveLog}
          onClose={() => setActiveLog(null)}
        />
      )}

      {historyTarget && (
        <WatchHistoryModal
          name={historyTarget.name}
          entries={historyTarget.entries}
          onDelete={handleDeleteHistoryEntry}
          onUpdateEntry={handleUpdateHistoryEntry}
          onClose={() => setHistoryTarget(null)}
        />
      )}

      {settingsOpen && session && (
        <SettingsModal
          session={session}
          onClose={() => setSettingsOpen(false)}
          onLogout={onLogout}
        />
      )}

      {mindMapOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-(--bg)">
              <p className="status">불러오는 중...</p>
            </div>
          }
        >
          <TimelineMindMap
            titles={titles}
            titleConnections={titleConnections}
            isWatched={isFullyWatched}
            onSelectTitle={setDetailTarget}
            onClose={() => setMindMapOpen(false)}
          />
        </Suspense>
      )}

      {detailTarget && (
        <DetailModal
          title={detailTarget}
          watched={isFullyWatched(detailTarget)}
          prerequisites={getPrerequisites(detailTarget)}
          onClose={() => setDetailTarget(null)}
        />
      )}
    </div>
  )
}

export default Checklist
