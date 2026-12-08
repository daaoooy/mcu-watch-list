// public/tmdb-titles.json, public/tmdb-episodes.json을 supabase/seed.sql(INSERT문)로 변환한다.
// tmdb:fetch로 데이터를 새로 받을 때마다 다시 실행해서 seed.sql을 갱신한다.
// 실행: pnpm db:generate-seed
import { readFile, writeFile } from 'node:fs/promises';
import {
  getEra,
  getPhase,
  getViewingTier,
  getViewingTierReason,
  MCU_TIMELINE_ORDER,
  TITLE_CONNECTIONS,
} from './mcu-timeline.mjs';

function sqlValue(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlDate(value) {
  if (value === null || value === undefined) return 'null';
  return `'${value}'::date`;
}

function buildTitlesInsert(titles) {
  const columns = [
    'tmdb_id',
    'type',
    'name_ko',
    'name_en',
    'overview_ko',
    'overview_en',
    'release_date',
    'poster_path',
    'backdrop_path',
    'runtime',
    'status',
    'phase',
    'timeline_order',
    'timeline_era',
    'viewing_tier',
    'viewing_tier_reason',
  ];

  const missingFromTimeline = titles
    .map((title) => title.tmdb_id)
    .filter((tmdbId) => !MCU_TIMELINE_ORDER.includes(tmdbId));
  if (missingFromTimeline.length > 0) {
    console.warn(
      `경고: scripts/mcu-timeline.mjs의 MCU_TIMELINE_ORDER에 없는 tmdb_id ${missingFromTimeline.join(', ')} — timeline_order가 null로 저장됨`,
    );
  }

  const rows = titles.map((title) => {
    const timelineIndex = MCU_TIMELINE_ORDER.indexOf(title.tmdb_id);
    const computed = {
      ...title,
      phase: getPhase(title.release_date),
      timeline_order: timelineIndex === -1 ? null : timelineIndex + 1,
      timeline_era: getEra(title.tmdb_id),
      viewing_tier: getViewingTier(title.tmdb_id),
      viewing_tier_reason: getViewingTierReason(title.tmdb_id),
    };
    const values = columns.map((column) =>
      column === 'release_date' ? sqlDate(computed[column]) : sqlValue(computed[column]),
    );
    return `  (${values.join(', ')})`;
  });

  const updateSet = columns
    .filter((column) => column !== 'tmdb_id')
    .map((column) => `  ${column} = excluded.${column}`)
    .join(',\n');

  return `insert into public.titles (${columns.join(', ')})
values
${rows.join(',\n')}
on conflict (tmdb_id) do update set
${updateSet};
`;
}

function buildEpisodesInsert(episodes) {
  // [scripts/fetch-tmdb-titles.mjs가 쓰는 JSON 필드명, VALUES()에서 쓸 별칭]
  // 에피소드 자체의 TMDB id는 JSON에서 tmdb_id로 저장되지만(titles.tmdb_id와 동일한 이름 규칙),
  // DB 컬럼명은 titles.tmdb_id와 헷갈리지 않도록 tmdb_episode_id로 둔다.
  const fields = [
    ['tmdb_id', 'tmdb_episode_id'],
    ['series_tmdb_id', 'series_tmdb_id'],
    ['season_number', 'season_number'],
    ['episode_number', 'episode_number'],
    ['name_ko', 'name_ko'],
    ['name_en', 'name_en'],
    ['overview_ko', 'overview_ko'],
    ['overview_en', 'overview_en'],
    ['air_date', 'air_date'],
    ['still_path', 'still_path'],
    ['runtime', 'runtime'],
  ];
  const valueColumns = fields.map(([, sqlAlias]) => sqlAlias);

  const rows = episodes.map((episode) => {
    const values = fields.map(([jsonKey, sqlAlias]) =>
      sqlAlias === 'air_date' ? sqlDate(episode[jsonKey]) : sqlValue(episode[jsonKey]),
    );
    return `  (${values.join(', ')})`;
  });

  const targetColumns = [
    'title_id',
    'tmdb_episode_id',
    'season_number',
    'episode_number',
    'name_ko',
    'name_en',
    'overview_ko',
    'overview_en',
    'air_date',
    'still_path',
    'runtime',
  ];

  const updateSet = targetColumns
    .filter((column) => column !== 'tmdb_episode_id')
    .map((column) => `  ${column} = excluded.${column}`)
    .join(',\n');

  return `insert into public.episodes (${targetColumns.join(', ')})
select
  t.id,
  v.tmdb_episode_id,
  v.season_number,
  v.episode_number,
  v.name_ko,
  v.name_en,
  v.overview_ko,
  v.overview_en,
  v.air_date,
  v.still_path,
  v.runtime
from (values
${rows.join(',\n')}
) as v(${valueColumns.join(', ')})
join public.titles t on t.tmdb_id = v.series_tmdb_id
on conflict (tmdb_episode_id) do update set
${updateSet};
`;
}

function buildTitleConnectionsInsert(connections) {
  const rows = connections.map(
    ({ from, to, reason }) => `  (${sqlValue(from)}, ${sqlValue(to)}, ${sqlValue(reason)})`,
  );

  return `insert into public.title_connections (from_title_id, to_title_id, reason)
select
  f.id,
  t.id,
  v.reason
from (values
${rows.join(',\n')}
) as v(from_tmdb_id, to_tmdb_id, reason)
join public.titles f on f.tmdb_id = v.from_tmdb_id
join public.titles t on t.tmdb_id = v.to_tmdb_id
on conflict (from_title_id, to_title_id) do update set
  reason = excluded.reason;
`;
}

const titles = JSON.parse(await readFile(new URL('../public/tmdb-titles.json', import.meta.url)));
const episodes = JSON.parse(
  await readFile(new URL('../public/tmdb-episodes.json', import.meta.url)),
);

const sql = `-- TMDB 수집 데이터(public/tmdb-titles.json, public/tmdb-episodes.json)로부터 자동 생성됨.
-- 직접 수정하지 말고, TMDB 데이터를 다시 받은 뒤 \`pnpm db:generate-seed\`로 재생성할 것.
-- 실행 순서: supabase/schema.sql을 먼저 실행한 뒤, 이 파일을 실행해야 함 (titles가 있어야 episodes를 연결 가능).

${buildTitlesInsert(titles)}
${buildEpisodesInsert(episodes)}
${buildTitleConnectionsInsert(TITLE_CONNECTIONS)}`;

const outputPath = new URL('../supabase/seed.sql', import.meta.url);
await writeFile(outputPath, sql, 'utf-8');

console.log(
  `titles ${titles.length}개, episodes ${episodes.length}개, title_connections ${TITLE_CONNECTIONS.length}개 → ${outputPath.pathname} 에 저장 완료`,
);
