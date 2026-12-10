import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabaseClient'
import useSession from '@/features/auth/hooks/useSession'
import { isReleased, type Episode, type Title, type TitleConnection } from '../types'

export type WatchLogEntry = {
  id: string
  watched_at: string
  rating: number | null
  comment: string | null
}

function countBy(rows: { key: string }[]) {
  const counts: Record<string, number> = {}
  for (const row of rows) {
    counts[row.key] = (counts[row.key] ?? 0) + 1
  }
  return counts
}

// "최근 본 작품"(화면 표시용)은 재시청을 포함한 가장 최근 시청 활동 기준.
// "다음 볼 작품 추천"의 기준점은 재시청에 영향받으면 안 된다 — 각 작품을 "처음" 본
// 시점(첫 로그) 중 가장 최근인 작품을 기준으로 삼아야, 오래된 작품을 다시 봐도
// 이미 지나친 추천이 과거로 되돌아가지 않는다.
function computeRecency(
  movieLogRows: { title_id: string; watched_at: string }[],
  episodeLogRows: { episode_id: string; watched_at: string }[],
  episodeIdToTitleId: Record<string, string>,
  mcuTitleIds: Set<string>,
) {
  // "최근 본 작품"/추천 기준점은 MCU 캐논 기준 위젯에서만 쓰여서, 확장 유니버스 작품을
  // 보면 기준점이 거기로 튀어 재시청 기준점을 되돌리는 버그(#34류)가 생긴다 — 미리 걸러낸다.
  const allActivity = [
    ...movieLogRows
      .filter((row) => mcuTitleIds.has(row.title_id))
      .map((row) => ({ titleId: row.title_id, watchedAt: row.watched_at })),
    ...episodeLogRows
      .filter((row) => mcuTitleIds.has(episodeIdToTitleId[row.episode_id]))
      .map((row) => ({
        titleId: episodeIdToTitleId[row.episode_id],
        watchedAt: row.watched_at,
      })),
  ]

  const mostRecentActivity = [...allActivity].sort((a, b) => (a.watchedAt < b.watchedAt ? 1 : -1))
  const lastWatchedTitleId = mostRecentActivity[0]?.titleId ?? null

  const firstWatchByTitle = new Map<string, string>()
  for (const { titleId, watchedAt } of allActivity) {
    const prevFirst = firstWatchByTitle.get(titleId)
    if (!prevFirst || watchedAt < prevFirst) firstWatchByTitle.set(titleId, watchedAt)
  }
  let anchorTitleId: string | null = null
  let anchorFirstWatchedAt: string | null = null
  for (const [titleId, firstWatchedAt] of firstWatchByTitle) {
    if (!anchorFirstWatchedAt || firstWatchedAt > anchorFirstWatchedAt) {
      anchorTitleId = titleId
      anchorFirstWatchedAt = firstWatchedAt
    }
  }

  return { lastWatchedTitleId, anchorTitleId }
}

function useChecklist() {
  const { session } = useSession()
  const userId = session?.user.id

  const [titles, setTitles] = useState<Title[]>([])
  const [titleConnections, setTitleConnections] = useState<TitleConnection[]>([])
  const [episodesByTitleId, setEpisodesByTitleId] = useState<Record<string, Episode[]>>({})
  const [episodeIdToTitleId, setEpisodeIdToTitleId] = useState<Record<string, string>>({})
  const [episodesById, setEpisodesById] = useState<Record<string, Episode>>({})
  const [watchedMovies, setWatchedMovies] = useState<Record<string, boolean>>({})
  const [watchedEpisodes, setWatchedEpisodes] = useState<Record<string, boolean>>({})
  const [movieWatchCounts, setMovieWatchCounts] = useState<Record<string, number>>({})
  const [episodeWatchCounts, setEpisodeWatchCounts] = useState<Record<string, number>>({})
  const [lastWatchedTitleId, setLastWatchedTitleId] = useState<string | null>(null)
  const [recommendationAnchorTitleId, setRecommendationAnchorTitleId] = useState<string | null>(
    null,
  )
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!userId) return

    async function load() {
      const [
        titlesRes,
        episodesRes,
        movieStatusRes,
        episodeStatusRes,
        movieLogRes,
        episodeLogRes,
        titleConnectionsRes,
      ] = await Promise.all([
          supabase
            .from('titles')
            .select(
              'id, tmdb_id, type, name_ko, name_en, overview_ko, overview_en, release_date, poster_path, backdrop_path, runtime, status, phase, timeline_order, timeline_era, viewing_tier, viewing_tier_reason, universe',
            )
            .order('release_date'),
          supabase
            .from('episodes')
            .select(
              'id, title_id, season_number, episode_number, name_ko, name_en, air_date, still_path',
            )
            .order('season_number')
            .order('episode_number'),
          supabase.from('movie_watch_status').select('title_id, watched').eq('user_id', userId),
          supabase.from('episode_watch_status').select('episode_id, watched').eq('user_id', userId),
          supabase.from('movie_watch_log').select('title_id, watched_at').eq('user_id', userId),
          supabase.from('episode_watch_log').select('episode_id, watched_at').eq('user_id', userId),
          supabase.from('title_connections').select('from_title_id, to_title_id, reason'),
        ])

      setTitles(titlesRes.data ?? [])
      setTitleConnections(titleConnectionsRes.data ?? [])

      const grouped: Record<string, Episode[]> = {}
      const episodeIdToTitleId: Record<string, string> = {}
      const episodesById: Record<string, Episode> = {}
      for (const episode of episodesRes.data ?? []) {
        ;(grouped[episode.title_id] ??= []).push(episode)
        episodeIdToTitleId[episode.id] = episode.title_id
        episodesById[episode.id] = episode
      }
      setEpisodesByTitleId(grouped)
      setEpisodeIdToTitleId(episodeIdToTitleId)
      setEpisodesById(episodesById)

      const mcuTitleIds = new Set(
        (titlesRes.data ?? []).filter((title) => title.universe === 'mcu').map((title) => title.id),
      )
      const { lastWatchedTitleId, anchorTitleId } = computeRecency(
        movieLogRes.data ?? [],
        episodeLogRes.data ?? [],
        episodeIdToTitleId,
        mcuTitleIds,
      )
      setLastWatchedTitleId(lastWatchedTitleId)
      setRecommendationAnchorTitleId(anchorTitleId)

      setWatchedMovies(
        Object.fromEntries((movieStatusRes.data ?? []).map((row) => [row.title_id, row.watched])),
      )
      setWatchedEpisodes(
        Object.fromEntries(
          (episodeStatusRes.data ?? []).map((row) => [row.episode_id, row.watched]),
        ),
      )
      setMovieWatchCounts(
        countBy((movieLogRes.data ?? []).map((row) => ({ key: row.title_id }))),
      )
      setEpisodeWatchCounts(
        countBy((episodeLogRes.data ?? []).map((row) => ({ key: row.episode_id }))),
      )
      setLoading(false)
    }

    load()
  }, [userId])

  // 로그를 수정/삭제하면 최근 시청 순서가 바뀔 수 있어서, 전체를 다시 조회해 재계산한다.
  const recomputeRecency = useCallback(async () => {
    if (!userId) return
    const [movieLogRes, episodeLogRes] = await Promise.all([
      supabase.from('movie_watch_log').select('title_id, watched_at').eq('user_id', userId),
      supabase.from('episode_watch_log').select('episode_id, watched_at').eq('user_id', userId),
    ])
    const mcuTitleIds = new Set(
      titles.filter((title) => title.universe === 'mcu').map((title) => title.id),
    )
    const { lastWatchedTitleId, anchorTitleId } = computeRecency(
      movieLogRes.data ?? [],
      episodeLogRes.data ?? [],
      episodeIdToTitleId,
      mcuTitleIds,
    )
    setLastWatchedTitleId(lastWatchedTitleId)
    setRecommendationAnchorTitleId(anchorTitleId)
  }, [userId, episodeIdToTitleId, titles])

  // 시청 기록(log)이 유일한 원천이다 — "봤음" 여부는 로그가 하나라도 있는지로 결정된다.
  // 처음 기록하는 거면 movie_watch_status도 watched: true로 맞춰준다.
  const recordMovieWatch = useCallback(
    async (titleId: string) => {
      if (!userId) return null
      const title = titles.find((candidate) => candidate.id === titleId)
      if (!title || !isReleased(title.release_date)) return null

      const { data } = await supabase
        .from('movie_watch_log')
        .insert({ user_id: userId, title_id: titleId })
        .select('id')
        .single()
      if (!data) return null

      setMovieWatchCounts((prev) => ({ ...prev, [titleId]: (prev[titleId] ?? 0) + 1 }))
      // computeRecency와 같은 이유로 MCU 작품일 때만 기준점을 갱신한다.
      if (title.universe === 'mcu') {
        setLastWatchedTitleId(titleId)
        if (!watchedMovies[titleId]) setRecommendationAnchorTitleId(titleId)
      }

      if (!watchedMovies[titleId]) {
        setWatchedMovies((prev) => ({ ...prev, [titleId]: true }))
        await supabase.from('movie_watch_status').upsert({
          user_id: userId,
          title_id: titleId,
          watched: true,
          updated_at: new Date().toISOString(),
        })
      }

      return data.id
    },
    [userId, titles, watchedMovies],
  )

  const recordEpisodeWatch = useCallback(
    async (episodeId: string) => {
      if (!userId) return null
      const episode = episodesById[episodeId]
      if (!episode || !isReleased(episode.air_date)) return null

      const { data } = await supabase
        .from('episode_watch_log')
        .insert({ user_id: userId, episode_id: episodeId })
        .select('id')
        .single()
      if (!data) return null

      setEpisodeWatchCounts((prev) => ({ ...prev, [episodeId]: (prev[episodeId] ?? 0) + 1 }))
      const parentTitleId = episodeIdToTitleId[episodeId]
      if (parentTitleId) setLastWatchedTitleId(parentTitleId)

      if (!watchedEpisodes[episodeId]) {
        if (parentTitleId) setRecommendationAnchorTitleId(parentTitleId)
        setWatchedEpisodes((prev) => ({ ...prev, [episodeId]: true }))
        await supabase.from('episode_watch_status').upsert({
          user_id: userId,
          episode_id: episodeId,
          watched: true,
          updated_at: new Date().toISOString(),
        })
      }

      return data.id
    },
    [userId, episodesById, watchedEpisodes, episodeIdToTitleId],
  )

  // 시즌 전체 일괄 체크용 — 평점/코멘트를 받는 RatingModal 흐름 없이 바로 기록만 남긴다.
  // 나중에 특정 회차를 평가하고 싶으면 시청 기록 모달에서 수정하면 된다.
  const recordEpisodesWatch = useCallback(
    async (episodeIds: string[]) => {
      if (!userId) return
      const targetIds = episodeIds.filter((episodeId) => {
        const episode = episodesById[episodeId]
        return episode && isReleased(episode.air_date) && !watchedEpisodes[episodeId]
      })
      if (targetIds.length === 0) return

      await supabase
        .from('episode_watch_log')
        .insert(targetIds.map((episodeId) => ({ user_id: userId, episode_id: episodeId })))

      setEpisodeWatchCounts((prev) => {
        const next = { ...prev }
        for (const episodeId of targetIds) next[episodeId] = (next[episodeId] ?? 0) + 1
        return next
      })
      setWatchedEpisodes((prev) => {
        const next = { ...prev }
        for (const episodeId of targetIds) next[episodeId] = true
        return next
      })

      const parentTitleId = episodeIdToTitleId[targetIds[targetIds.length - 1]]
      if (parentTitleId) {
        setLastWatchedTitleId(parentTitleId)
        setRecommendationAnchorTitleId(parentTitleId)
      }

      await supabase.from('episode_watch_status').upsert(
        targetIds.map((episodeId) => ({
          user_id: userId,
          episode_id: episodeId,
          watched: true,
          updated_at: new Date().toISOString(),
        })),
      )
    },
    [userId, episodesById, watchedEpisodes, episodeIdToTitleId],
  )

  const updateMovieLog = useCallback(
    async (
      logId: string,
      entry: { rating?: number | null; comment?: string | null; watched_at?: string },
    ) => {
      await supabase.from('movie_watch_log').update(entry).eq('id', logId)
      if (entry.watched_at) await recomputeRecency()
    },
    [recomputeRecency],
  )

  const updateEpisodeLog = useCallback(
    async (
      logId: string,
      entry: { rating?: number | null; comment?: string | null; watched_at?: string },
    ) => {
      await supabase.from('episode_watch_log').update(entry).eq('id', logId)
      if (entry.watched_at) await recomputeRecency()
    },
    [recomputeRecency],
  )

  const fetchMovieLogEntries = useCallback(
    async (titleId: string): Promise<WatchLogEntry[]> => {
      if (!userId) return []
      const { data } = await supabase
        .from('movie_watch_log')
        .select('id, watched_at, rating, comment')
        .eq('user_id', userId)
        .eq('title_id', titleId)
        .order('watched_at', { ascending: false })
      return data ?? []
    },
    [userId],
  )

  const fetchEpisodeLogEntries = useCallback(
    async (episodeId: string): Promise<WatchLogEntry[]> => {
      if (!userId) return []
      const { data } = await supabase
        .from('episode_watch_log')
        .select('id, watched_at, rating, comment')
        .eq('user_id', userId)
        .eq('episode_id', episodeId)
        .order('watched_at', { ascending: false })
      return data ?? []
    },
    [userId],
  )

  // 기록을 지우면 카운트가 줄고, 0개가 되면 watch_status도 다시 false로 되돌린다.
  const deleteMovieLogEntry = useCallback(
    async (titleId: string, logId: string) => {
      if (!userId) return
      await supabase.from('movie_watch_log').delete().eq('id', logId)
      const newCount = Math.max((movieWatchCounts[titleId] ?? 1) - 1, 0)
      setMovieWatchCounts((prev) => ({ ...prev, [titleId]: newCount }))
      if (newCount === 0) {
        setWatchedMovies((prev) => ({ ...prev, [titleId]: false }))
        await supabase
          .from('movie_watch_status')
          .update({ watched: false, updated_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('title_id', titleId)
      }
      await recomputeRecency()
    },
    [userId, movieWatchCounts, recomputeRecency],
  )

  const deleteEpisodeLogEntry = useCallback(
    async (episodeId: string, logId: string) => {
      if (!userId) return
      await supabase.from('episode_watch_log').delete().eq('id', logId)
      const newCount = Math.max((episodeWatchCounts[episodeId] ?? 1) - 1, 0)
      setEpisodeWatchCounts((prev) => ({ ...prev, [episodeId]: newCount }))
      if (newCount === 0) {
        setWatchedEpisodes((prev) => ({ ...prev, [episodeId]: false }))
        await supabase
          .from('episode_watch_status')
          .update({ watched: false, updated_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('episode_id', episodeId)
      }
      await recomputeRecency()
    },
    [userId, episodeWatchCounts, recomputeRecency],
  )

  return {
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
  }
}

export default useChecklist
