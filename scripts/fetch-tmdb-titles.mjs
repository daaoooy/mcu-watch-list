// TMDB에서 Marvel Studios(company id 420) 제작 영화/드라마 목록과 상세 메타데이터,
// 드라마 시즌/에피소드 목록을 가져와 JSON으로 저장한다. 확장 유니버스(엑스맨/데드풀/베놈 등)는
// company_id discover로 안 잡혀서 EXPANDED_UNIVERSE_TMDB_IDS로 따로 가져온다.
// name/overview는 한국어(ko-KR)·영어(en-US) 둘 다 각각 저장한다 — 화면에서 사용자가 언어를 전환할 수 있게 하기 위함.
// 실행: pnpm tmdb:fetch (내부적으로 node --env-file=.env.local 사용)
import { EXPANDED_UNIVERSE_TMDB_IDS } from './mcu-timeline.mjs';

const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const MARVEL_STUDIOS_COMPANY_ID = 420;

const token = process.env.TMDB_READ_ACCESS_TOKEN;
if (!token) {
  console.error('TMDB_READ_ACCESS_TOKEN이 설정되어 있지 않습니다. .env.local을 확인하세요.');
  process.exit(1);
}

async function tmdbFetch(path, params = {}) {
  const url = new URL(`${TMDB_API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`TMDB 요청 실패 (${res.status}): ${url}`);
  }

  return res.json();
}

// 같은 리소스를 ko-KR/en-US 두 언어로 동시에 요청한다.
async function fetchBilingual(path) {
  const [ko, en] = await Promise.all([
    tmdbFetch(path, { language: 'ko-KR' }),
    tmdbFetch(path, { language: 'en-US' }),
  ]);
  return { ko, en };
}

async function fetchAllPages(path, params) {
  const results = [];
  let page = 1;
  let totalPages = 1;

  do {
    const data = await tmdbFetch(path, { ...params, page: String(page) });
    results.push(...data.results);
    totalPages = data.total_pages;
    page += 1;
  } while (page <= totalPages);

  return results;
}

// MCU 극장판/디즈니+ 오리지널이 아닌 항목(비하인드 다큐, One-Shot, 유아용 스핀오프,
// MCU 이전 소니·폭스 시절 작품, LEGO/팟캐스트 등 프로모 콘텐츠, 다른 세계관 애니메이션).
// company_id=420(Marvel Studios) 기준 discover 결과에는 이런 항목까지 섞여 들어온다.
const EXCLUDED_TMDB_IDS = new Set([
  // MCU 이전 (소니/폭스 등 별도 라이선스 시절, 2008년 이전)
  6332, 1130, 10079, 668, 1449, 14611, 1250, 13647, 559, 244888, 1979, 14830,
  14613, 13056, 6549, 101907, 15257,
  1730724, // The Origin of the Silver Surfer (1999, 비MCU 애니메이션 숏)
  // Marvel One-Shot / Team Thor 등 숏폼 프로모
  76122, 76535, 119569, 211387, 253980, 413279, 441829, 505945, 758025,
  // 비하인드 다큐 / Making of / Assembled / Legends
  259910, 69069, 379040, 647375, 114695, 118924, 877188, 936643, 939356,
  964943, 980017, 1001912, 1015595, 1026208, 1076032, 1127361, 1165487,
  1165500, 1192825, 1220337, 1235525, 1275606, 1386628, 1387507, 979160,
  218437, 717082,
  // Groot 개별 숏("I Am Groot" 시리즈 에피소드가 movie로 중복 집계됨), Magnum Opus
  1010823, 1010821, 1010820, 1010819, 1010818, 1036996,
  // LEGO Marvel 스페셜, 팟캐스트
  1154598, 1359227, 305165, 318417,
  332379, // Countdown to Avengers: Doomsday Official Podcast
  1823245, // VisionQuest Official Podcast
  // 유아용 스핀오프
  127635, 294895, 274388, 297767, 1564058,
  1750432, // Spidey and the Avengers: Halloween Team-Up!
  // 다른 세계관 (Sacred Timeline 아님)
  138502,
]);

function toMovieTitle(ko, en) {
  return {
    tmdb_id: en.id,
    type: 'movie',
    name_ko: ko.title || null,
    name_en: en.title || null,
    overview_ko: ko.overview || null,
    overview_en: en.overview || null,
    release_date: en.release_date || null,
    poster_path: en.poster_path || ko.poster_path || null,
    backdrop_path: en.backdrop_path || ko.backdrop_path || null,
    runtime: en.runtime || null,
    status: en.status || null,
  };
}

function toSeriesTitle(ko, en) {
  return {
    tmdb_id: en.id,
    type: 'series',
    name_ko: ko.name || null,
    name_en: en.name || null,
    overview_ko: ko.overview || null,
    overview_en: en.overview || null,
    release_date: en.first_air_date || null,
    poster_path: en.poster_path || ko.poster_path || null,
    backdrop_path: en.backdrop_path || ko.backdrop_path || null,
    // 드라마는 작품 단위 러닝타임이 의미 없어서 null로 둔다 — 에피소드별 runtime을 합산해서 쓴다.
    runtime: null,
    status: en.status || null,
  };
}

function toEpisode(seriesTmdbId, koEpisode, enEpisode) {
  return {
    tmdb_id: enEpisode.id,
    series_tmdb_id: seriesTmdbId,
    season_number: enEpisode.season_number,
    episode_number: enEpisode.episode_number,
    name_ko: koEpisode?.name || null,
    name_en: enEpisode.name || null,
    overview_ko: koEpisode?.overview || null,
    overview_en: enEpisode.overview || null,
    air_date: enEpisode.air_date || null,
    still_path: enEpisode.still_path,
    runtime: enEpisode.runtime || null,
  };
}

async function fetchSeriesEpisodes(seriesId, seasons) {
  const episodes = [];
  // season_number 0은 TMDB에서 "Specials"(비하인드/개그 릴 등 본편 아닌 특전 영상)로 취급하는 시즌이라 제외한다.
  const realSeasons = seasons.filter((season) => season.season_number !== 0);

  for (const season of realSeasons) {
    const { ko, en } = await fetchBilingual(`/tv/${seriesId}/season/${season.season_number}`);
    const koEpisodesByNumber = new Map(ko.episodes.map((ep) => [ep.episode_number, ep]));
    episodes.push(
      ...en.episodes.map((enEpisode) =>
        toEpisode(seriesId, koEpisodesByNumber.get(enEpisode.episode_number), enEpisode),
      ),
    );
  }

  return episodes;
}

const [movieResults, seriesResults] = await Promise.all([
  fetchAllPages('/discover/movie', {
    with_companies: MARVEL_STUDIOS_COMPANY_ID,
    sort_by: 'primary_release_date.asc',
  }),
  fetchAllPages('/discover/tv', {
    with_companies: MARVEL_STUDIOS_COMPANY_ID,
    sort_by: 'first_air_date.asc',
  }),
]);

const movieIds = movieResults.map((m) => m.id).filter((id) => !EXCLUDED_TMDB_IDS.has(id));
const seriesIds = seriesResults.map((s) => s.id).filter((id) => !EXCLUDED_TMDB_IDS.has(id));

const movies = [];
for (const id of movieIds) {
  const { ko, en } = await fetchBilingual(`/movie/${id}`);
  movies.push(toMovieTitle(ko, en));
}
for (const id of EXPANDED_UNIVERSE_TMDB_IDS) {
  const { ko, en } = await fetchBilingual(`/movie/${id}`);
  movies.push(toMovieTitle(ko, en));
}

const series = [];
const episodes = [];
for (const id of seriesIds) {
  const { ko, en } = await fetchBilingual(`/tv/${id}`);
  series.push(toSeriesTitle(ko, en));
  episodes.push(...(await fetchSeriesEpisodes(id, en.seasons)));
}

const titles = [...movies, ...series]
  .filter((title) => title.release_date !== null)
  .sort((a, b) => a.release_date.localeCompare(b.release_date));

episodes.sort((a, b) => {
  if (a.series_tmdb_id !== b.series_tmdb_id) return a.series_tmdb_id - b.series_tmdb_id;
  if (a.season_number !== b.season_number) return a.season_number - b.season_number;
  return a.episode_number - b.episode_number;
});

const { writeFile } = await import('node:fs/promises');
const titlesPath = new URL('../public/tmdb-titles.json', import.meta.url);
const episodesPath = new URL('../public/tmdb-episodes.json', import.meta.url);

await writeFile(titlesPath, JSON.stringify(titles, null, 2) + '\n', 'utf-8');
await writeFile(episodesPath, JSON.stringify(episodes, null, 2) + '\n', 'utf-8');

console.log(
  `영화 ${movies.length}개, 드라마 ${series.length}개(에피소드 ${episodes.length}개) → ${titlesPath.pathname}, ${episodesPath.pathname} 에 저장 완료`,
);
