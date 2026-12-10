// 한글 제목을 메인으로, 영어 제목은 (다르면) 작고 연하게 보조로 보여준다 — 언어 전환 토글 없이 항상 같이 표시.
export function getNames(item: { name_ko: string | null; name_en: string }) {
  const primary = item.name_ko ?? item.name_en
  const secondary = item.name_ko && item.name_ko !== item.name_en ? item.name_en : null
  return { primary, secondary }
}

export function getOverview(item: { overview_ko: string | null; overview_en: string | null }) {
  return item.overview_ko ?? item.overview_en
}

// 사용자의 로컬 달력 기준 "오늘" 날짜(YYYY-MM-DD). toISOString()은 UTC 기준이라
// 한국처럼 UTC보다 앞선 시간대에서는 자정 지난 직후 하루 전으로 잘못 나오는 문제가 있어 피한다.
function todayDateString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 날짜가 없거나(미정) 아직 안 지났으면 미개봉/미공개로 취급한다. movie는 release_date,
// episode는 air_date를 넘겨서 쓴다 — "봤음" 처리 가능 여부와 진행률 집계 기준으로 공유된다.
export function isReleased(dateString: string | null): boolean {
  if (!dateString) return false
  return dateString <= todayDateString()
}

// 오늘부터 releaseDate까지 남은 일수. "T00:00:00"(타임존 없음)으로 파싱하면 로컬 자정으로
// 해석되므로, 로컬 달력 날짜 기준으로만 차이가 계산된다(시간대 오차 없음).
export function daysUntil(releaseDate: string): number {
  const release = new Date(`${releaseDate}T00:00:00`).getTime()
  const today = new Date(`${todayDateString()}T00:00:00`).getTime()
  return Math.round((release - today) / 86_400_000)
}

export type Title = {
  id: string
  tmdb_id: number
  type: 'movie' | 'series'
  name_ko: string | null
  name_en: string
  overview_ko: string | null
  overview_en: string | null
  release_date: string
  poster_path: string | null
  backdrop_path: string | null
  runtime: number | null
  status: string | null
  phase: number | null
  timeline_order: number | null
  timeline_era: string | null
  viewing_tier: 'required' | 'optional' | 'skip'
  viewing_tier_reason: string | null
  universe: 'mcu' | 'expanded'
}

// "먼저 보면 이해에 도움되는 작품" 선행 관계 — from_title_id를 먼저 보면 to_title_id를 이해하는 데 도움이 됨.
export type TitleConnection = {
  from_title_id: string
  to_title_id: string
  reason: string
}

// "다음 볼 작품" 추천 — 가장 최근에 실제로 본 작품(anchorValue, 정렬 기준값)을 기준점으로 삼아
// 그다음에 오는 미체크 작품을 반환한다. 기준점 작품 자체가 아직 다 안 끝났으면(예: 드라마 시청 중)
// 그 작품을 그대로 추천한다(>=). 아직 아무것도 안 봤으면(anchorValue: null) 정렬 기준 맨 앞을 추천한다.
export function getNextUnwatched(
  titles: Title[],
  getValue: (title: Title) => string | number | null,
  anchorValue: string | number | null,
  isWatched: (title: Title) => boolean,
): Title | null {
  const ordered = titles
    .filter((title) => getValue(title) !== null)
    .sort((a, b) => {
      const valueA = getValue(a) as string | number
      const valueB = getValue(b) as string | number
      if (valueA < valueB) return -1
      if (valueA > valueB) return 1
      return 0
    })

  if (anchorValue === null) return ordered[0] ?? null

  return (
    ordered.find(
      (title) => !isWatched(title) && (getValue(title) as string | number) >= anchorValue,
    ) ?? null
  )
}

// 작품이 지금 몇 번째 재시청 회차에 있는지. 영화는 시청 횟수 그대로, 드라마는 에피소드 중
// 가장 적게 본 에피소드의 횟수를 기준으로 삼는다 (전체 에피소드가 N회독을 마쳐야 그 작품도 N회독).
export function getWatchCycle(
  title: Title,
  episodes: Episode[],
  movieWatchCounts: Record<string, number>,
  episodeWatchCounts: Record<string, number>,
): number {
  if (title.type === 'movie') return movieWatchCounts[title.id] ?? 0
  if (episodes.length === 0) return 0
  return Math.min(...episodes.map((episode) => episodeWatchCounts[episode.id] ?? 0))
}

// 전체 카탈로그를 한 번 다 보고 난 뒤("1회독 완주")의 재시청 추천 — 가장 재시청 회차가
// 뒤처진(덜 다시 본) 작품을, 같은 회차끼리는 정렬 기준값(개봉순/내용순) 앞쪽부터 추천한다.
export function getLeastRewatched(
  titles: Title[],
  getValue: (title: Title) => string | number | null,
  getCycle: (title: Title) => number,
): Title | null {
  const candidates = titles.filter((title) => getValue(title) !== null)
  if (candidates.length === 0) return null

  const minCycle = Math.min(...candidates.map(getCycle))
  return (
    candidates
      .filter((title) => getCycle(title) === minCycle)
      .sort((a, b) => {
        const valueA = getValue(a) as string | number
        const valueB = getValue(b) as string | number
        if (valueA < valueB) return -1
        if (valueA > valueB) return 1
        return 0
      })[0] ?? null
  )
}

export type Episode = {
  id: string
  title_id: string
  season_number: number
  episode_number: number
  name_ko: string | null
  name_en: string
  air_date: string | null
  still_path: string | null
}
