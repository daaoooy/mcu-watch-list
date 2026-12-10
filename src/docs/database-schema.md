# 데이터베이스 스키마

> ### 문서 개요
> - 작성 시작: 2026-08-02 22:02
> - 최종 업데이트: 2026-12-09 00:00
> - 핵심 내용 한줄 요약: Supabase(Postgres) 테이블 구조와 시청 체크·재시청 기록·평가/코멘트 설계 결정 사항 정리
> - 관련 문서: [project-kickoff.md](./project-kickoff.md), [tmdb-integration.md](./tmdb-integration.md), [expanded-universe-support.md](./expanded-universe-support.md)

<br/><br/>

## 배경

TMDB 연동으로 콘텐츠 목록(영화/드라마) 수집은 완료된 상태. 이 데이터를 저장하고, 사용자별 시청 여부를 기록할 Supabase 테이블 구조를 확정하기 위해 논의함.

논의 중 다음 요구사항이 추가로 나옴:
- 드라마는 시리즈 전체가 아니라 **에피소드 단위**로 체크하고 싶음
- 재시청(마블 시리즈 재정주행)을 하는 경우가 있어서, 체크 해제 시 이전 시청 이력이 사라지면 안 됨
- 재시청마다 새로운 평가/코멘트를 남기고 싶음 (필수는 아님)

<br/><br/>

## 테이블 구조

### titles

영화 + 드라마 시리즈 상위 목록. TMDB에서 수집한 seed data (`scripts/fetch-tmdb-titles.mjs` 결과물).

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `id` | uuid, PK | |
| `tmdb_id` | int, unique | TMDB 원본 ID |
| `type` | text (`movie` \| `series`) | |
| `name_ko` | text, nullable | 한국어 제목. 아직 번역이 없는 최신/미개봉 작품은 null (다크모드처럼 사용자가 언어를 전환하는 UI에서, 화면 표시 시 `name_en`으로 대체) |
| `name_en` | text | 영어 제목 |
| `release_date` | date | |
| `poster_path` | text, nullable | |
| `overview_ko` | text, nullable | 한국어 줄거리. 번역 없으면 null |
| `overview_en` | text, nullable | 영어 줄거리 |
| `backdrop_path` | text, nullable | 상세 화면용 와이드 배경 이미지. TMDB에서 수집 |
| `runtime` | int, nullable | 영화 러닝타임(분). 드라마는 `episodes.runtime` 합산으로 계산하므로 여기엔 없음 |
| `status` | text, nullable | TMDB `status` 값. 미개봉 작품 구분 표시용. 가질 수 있는 값 전체는 [tmdb-integration.md](./tmdb-integration.md)의 "status 필드에 들어올 수 있는 값" 참고 |
| `phase` | int, nullable | MCU Phase 1~6. 페이즈별 그룹핑 UI용. TMDB에 없는 데이터라 `timeline_order`와 함께 직접 큐레이션 |

<br/>

### episodes

`type = 'series'`인 title에 속한 에피소드. 영화는 해당 없음.

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `id` | uuid, PK | |
| `title_id` | uuid, FK → `titles.id` | |
| `tmdb_episode_id` | int | |
| `season_number` | int | |
| `episode_number` | int | |
| `name_ko` | text, nullable | 번역 없으면 null → 화면에서 `name_en`으로 대체 |
| `name_en` | text | |
| `air_date` | date, nullable | |
| `overview_ko` | text, nullable | 번역 없으면 null |
| `overview_en` | text, nullable | |
| `still_path` | text, nullable | 에피소드 썸네일 이미지. TMDB에서 수집 |
| `runtime` | int, nullable | 에피소드 러닝타임(분) |

<br/>

### titles (감상 순서 컬럼 추가)

시청 순서 안내(개봉순/내용순, "다음 볼 작품" 추천) 기능을 위해 `titles`에 컬럼 하나 추가.

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `timeline_order` | int, nullable | MCU 인유니버스 타임라인(내용) 순서. TMDB에 없는 데이터라 직접 큐레이션해서 채움 |
| `timeline_era` | text, nullable | 내용순 정렬 화면에서 쓰는 인유니버스 시대 구간 라벨(예: "확장기 (2013~2017)", "멀티버스 사가 전개 (2025~2027)") — 이슈 #40에서 추가. `scripts/mcu-timeline.mjs`의 `MCU_ERA_BOUNDARIES`에서 `timeline_order` 상 각 시대가 시작하는 지점을 기준으로 계산. 앤솔로지/멀티버스물이나 공식 연도 미확정 작품(`NO_ERA_TMDB_IDS`)은 null — 화면에서는 시대 구간 헤더 없이 물음표 아이콘으로 이유만 안내 |

개봉순은 기존 `release_date`로 바로 정렬 가능해서 별도 컬럼 불필요.

"다음 볼 작품" 추천은 개봉순/내용순 두 기준을 동시에 계산해서 보여줌 (둘이 다를 수 있음 — MCU 특성상 개봉순과 내용순이 자주 어긋남). 기준점은 "체크된 것 중 가장 앞선 값"이 아니라 **가장 최근에 실제로 본(watch_log상 watched_at이 가장 늦은) 작품**으로 함 — 사람들이 순서 뒤죽박죽으로 보는 경우가 많아서, 넷플릭스 "계속 보기"처럼 마지막으로 본 것 기준으로 다음을 추천하는 게 더 자연스러움:
- 개봉순 다음 = 최근 본 작품의 `release_date`를 기준점으로, 그 이후(같은 값 포함) `release_date`를 가진 미체크 작품 중 가장 빠른 것
- 내용순 다음 = 최근 본 작품의 `timeline_order`를 기준점으로, 그 이후(같은 값 포함) `timeline_order`를 가진 미체크 작품 중 가장 빠른 것
- 기준점 작품 자체가 아직 다 안 끝났으면(예: 드라마 시청 중) 기준값과 "같은 값"도 포함(`>=`)하기 때문에 그 작품 자체가 그대로 추천됨 — 보던 거 마저 보라는 의미
- 아직 아무것도 안 봤으면 정렬 기준 맨 앞 작품을 추천

<br/>

### titles (시청 등급 컬럼 추가)

"정주행할 때 안 봐도 되는 사이드 작품을 알려줬으면 좋겠다"는 요청으로 이슈 [#51](https://github.com/daaoooy/mcu-watch-list/issues/51)에서 추가.

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `viewing_tier` | text, not null, default `'required'` | `required`(메인 스토리 필수) / `optional`(선택 관람) / `skip`(건너뛰기 가능) |
| `viewing_tier_reason` | text, nullable | `optional`/`skip`일 때만 채움 — 왜 그렇게 분류했는지 한 줄 사유. 화면에서 등급 태그 옆 물음표 아이콘으로 안내 |

`phase`/`timeline_order`와 동일하게 TMDB에 없는 데이터라 `scripts/mcu-timeline.mjs`에 직접 큐레이션(`SKIP_TMDB_REASONS`/`OPTIONAL_TMDB_REASONS`)해서 채운다. 분류 기준은 "메인 스토리(어벤져스/타노스-캉-둠 라인)에 직접 연결되는지" — 앤솔로지/멀티버스물과 메인 라인과 접점이 거의 없는 독립 서사는 `skip`, 완전히 스킵하기엔 아깝지만(세계관 떡밥·조연 재등장 등) 필수는 아닌 작품은 `optional`로 분류. 블랙 위도우처럼 언뜻 사이드 스토리 같아도 후속작(발렌티나 서사 → 썬더볼츠* → 둠스데이)에 실제로 이어지는 작품은 `required`로 유지.

<br/>

### titles (universe 컬럼 추가)

MCU 캐논 외 폭스/소니 제작 마블 세계관 작품(엑스맨, 데드풀, 베놈 등) 지원을 위해 이슈 [#42](https://github.com/daaoooy/mcu-watch-list/issues/42)에서 추가. 스코프/설계 논의는 [expanded-universe-support.md](./expanded-universe-support.md) 참고.

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `universe` | text, not null, default `'mcu'` | `mcu`(MCU 캐논) / `expanded`(확장 유니버스 — 폭스/소니 제작 작품) |

`expanded`인 작품은 `phase`가 null, `viewing_tier`는 `skip`으로 고정된다 — MCU 진행률/페이즈/추천/시청등급 로직과 완전히 분리된 별도 체계라서, 화면에서는 `UniverseToggle`로 전환하는 별도 플랫 목록으로만 노출하고 MCU 쪽 계산(진행률, "다음 볼 작품" 추천, 타임라인 마인드맵)에는 전혀 섞지 않는다.

**기존 DB에는 SQL Editor에서 직접 반영 필요** — `schema.sql`의 `create table`은 이미 존재하는 테이블에는 적용되지 않으므로, 아래 쿼리를 직접 실행해야 한다:

```sql
alter table public.titles
  add column universe text not null default 'mcu' check (universe in ('mcu', 'expanded'));
```

<br/><br/>

### movie_watch_status / episode_watch_status

체크박스 on/off 상태만 담당하는 테이블. 시청 이력(로그)과는 완전히 분리되어 있고, 체크 해제해도 로그 테이블에는 영향을 주지 않음.

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `user_id` | uuid, FK → `auth.users.id` | |
| `title_id` / `episode_id` | uuid, FK | movie는 `titles.id`, episode는 `episodes.id` |
| `watched` | boolean, default false | |
| `updated_at` | timestamptz | |

PK: `(user_id, title_id)` / `(user_id, episode_id)` 복합키

<br/>

### movie_watch_log / episode_watch_log

시청 이력 로그. 이 로그가 "봤는지 여부"의 실질적인 원천이다 — `*_watch_status.watched`는 "로그가 1개 이상 있는지"를 그대로 반영하는 캐시 성격.

- **처음 시청 체크**("시청 체크" 버튼) 또는 **"다시 봤어요" 버튼**을 누를 때마다 새 row 생성. 두 액션 다 결과적으로 동일(로그 추가) — "시청 체크"는 그 작품의 로그가 하나도 없을 때, "다시 봤어요"는 이미 로그가 있을 때 화면에 노출되는 버튼일 뿐
- 로그가 처음 생기면 `*_watch_status.watched`를 `true`로 갱신
- **시청 기록(개별 log row) 삭제 가능** — "N회 시청" 배지를 누르면 시청 기록 목록(날짜/평점/코멘트)을 보여주고, 각 기록을 개별 삭제할 수 있음. 마지막 남은 기록까지 삭제되면(count가 0이 되면) `*_watch_status.watched`도 다시 `false`로 되돌아감 — 이게 이 데이터 모델에서 유일한 "안 본 걸로 되돌리기" 경로
- `rating`/`comment`는 각 로그마다 선택적으로 남길 수 있어서, 재시청 때마다 다른 평가/감상을 기록할 수 있음
- **기록 수정 가능** — 이슈 [#47](https://github.com/daaoooy/mcu-watch-list/issues/47)에서 "N회 시청" 기록 목록에 수정 모드를 추가해서, `watched_at`/`rating`/`comment`를 저장 후에도 한꺼번에 고칠 수 있음 (날짜를 바꾸면 목록 정렬이 바뀔 수 있어서 저장 후 다시 조회해서 갈아치움)

(참고: 처음엔 "체크박스 토글 = watch_status만 갱신, 로그는 별개"로 설계했었으나, 체크 해제 후 재체크 시 의도치 않게 로그가 중복 생성되는 문제와 UX 혼란이 발견되어, 로그를 유일한 원천으로 삼는 지금 구조로 변경함.)

| 컬럼 | 타입 | 설명 |
| --- | --- | --- |
| `id` | uuid, PK | |
| `user_id` | uuid, FK → `auth.users.id` | |
| `title_id` / `episode_id` | uuid, FK | |
| `watched_at` | timestamptz, default now() | |
| `rating` | numeric(2,1), nullable | 필수 아님. 0.1 단위로 세밀하게 남길 수 있음 (별 5개 UI를 클릭 또는 드래그) — 원래 `smallint`(정수)였다가 이슈 #34에서 변경 |
| `comment` | text, nullable | 필수 아님 |

시청 횟수는 별도 컬럼 없이 `COUNT(*) WHERE user_id = ? AND title_id = ?`로 계산.

<br/><br/>

## 부가 기능 (승인됨)

체크리스트 기본 기능 위에 추가하기로 한 기능들. 대부분 기존 테이블 데이터로 계산 가능하고, 스키마 변경은 `titles.phase` 컬럼 하나뿐.

| 기능 | 데이터 소스 | 비고 |
| --- | --- | --- |
| 진행률 표시 | `*_watch_status`에서 `watched = true` count / 전체 count | 전체 기준, 페이즈 기준 둘 다 같은 방식으로 계산. 이슈 #46에서 미개봉 작품/에피소드는 분모에서 제외하도록 수정(그전까지는 미개봉작도 분모에 포함돼서 진행률이 실제보다 낮게 나오는 버그가 있었음) |
| 페이즈별 그룹핑 | `titles.phase` | 목록을 Phase 1~6 섹션으로 렌더링 |
| 필터 (안 본 것만/영화만/드라마만) | `*_watch_status.watched`, `titles.type` | 프론트 상태값, 스키마 변경 없음 |
| 재시청 배지 ("N회 시청") | `*_watch_log` count | 이미 계획된 로그 테이블 그대로 활용 |
| 감상 모아보기 | `*_watch_log`의 `rating`/`comment`를 `watched_at` 기준 정렬 | 별도 화면에서 시간순 리스트로 표시 |
| 제목 다국어 표시 | `titles`/`episodes`의 `name_ko`/`name_en` | 이슈 #34에서 토글 방식을 폐지하고, 한글 제목을 메인으로 + 영어 제목을 작고 연하게 항상 같이 표시하는 방식으로 변경 (`getNames`, `src/features/checklist/types.ts`). 한글 번역이 없으면 영어만 표시 |
| 영화/드라마 상세 정보 | `titles`의 `overview_ko`/`overview_en`, `backdrop_path`, `runtime`, `status` | 이슈 #34에서 추가. 목록에서 항목 클릭 시 배경 이미지 + 포스터 + 줄거리/러닝타임/상태를 보여주는 모달(`DetailModal`) |
| 설정 페이지 | `auth.users` (이름은 `user_metadata.name`) | 이슈 #34에서 추가. 톱니바퀴 아이콘 → 모달로 진입. 라이트/다크/시스템 테마 수동 전환, 이름 변경, 로그아웃, 데이터 초기화(`*_watch_log`/`*_watch_status` 삭제), 회원 탈퇴(`delete_user_account()` RPC) 지원 |
| 드라마 시즌 일괄 체크 | `episodes.season_number` | 이슈 #49에서 추가. 시즌별로 묶어서 "이 시즌 전체 봤음" 버튼 제공, 평점/코멘트 입력 없이 바로 기록만 남김 |
| D-day 카운트다운 | `titles.release_date`/`status` | 이슈 #50에서 추가. `status`가 `Planned`가 아닌 미개봉 작품은 "공개 예정" 대신 "D-N" 표시 |
| 시청 등급 태그/필터 | `titles.viewing_tier`/`viewing_tier_reason` | 이슈 #51에서 추가. 위 "titles (시청 등급 컬럼 추가)" 참고 |

<br/><br/>

## RLS 정책 방향

- `titles`, `episodes`: 전체 공개 읽기 허용, 쓰기는 막음 (seed data는 서비스 롤로만 적재)
- `*_watch_status`, `*_watch_log`: 본인 행만 select/insert/update/delete 가능 (`auth.uid() = user_id`)

<br/>

### delete_user_account() 함수 (회원 탈퇴)

설정 페이지의 "회원 탈퇴"가 호출하는 Postgres 함수. Supabase Auth의 사용자 삭제(Admin API)는 서비스 롤 키가 있어야 호출 가능해서 클라이언트에서 직접 부를 수 없다 — 별도 백엔드 없이(BaaS만 사용) 처리하기 위해, `security definer`로 `auth.users`에서 본인 행을 직접 삭제하는 함수를 만들어 `authenticated` 롤에 실행 권한만 부여했다. `movie_watch_log`/`episode_watch_log`/`movie_watch_status`/`episode_watch_status`는 전부 `auth.users`를 `on delete cascade`로 참조하고 있어서, 이 함수 하나로 사용자 데이터까지 전부 같이 삭제된다.

<br/><br/>

## 남은 작업

- 체크리스트 화면 디자인 다듬기 — 기능 위주 1차 구현이라 스타일은 아직 손 안 댐 (별도 이슈에서 진행)
- `phase`/`timeline_order`를 활용하는 후속 기능(페이즈별 그룹핑, 개봉순/내용순 정렬, "다음 볼 작품" 추천) 구현 — 큐레이션 데이터 자체는 이슈 #26에서 완료

이슈 [#14](https://github.com/daaoooy/mcu-watch-list/issues/14)는 완료: `supabase/schema.sql`(테이블 + RLS) 작성, `supabase/seed.sql`(seed 데이터, `pnpm db:generate-seed`로 생성) 작성, Supabase SQL Editor에서 둘 다 실행, `src/lib/supabaseClient.ts` 작성. `titles` 63개·`episodes` 167개 삽입 및 RLS 동작(anon 쓰기 차단)까지 anon key로 조회해서 확인함.

이슈 [#18](https://github.com/daaoooy/mcu-watch-list/issues/18)도 완료: `useChecklist` 훅으로 titles/episodes/watch_status 조회, 체크박스 토글로 `movie_watch_status`/`episode_watch_status` upsert, 전체 진행률 표시까지 구현하고 실제 회원가입 계정으로 브라우저에서 동작 확인함 (211개 항목 정상 표시, 시리즈 펼쳐서 에피소드 체크 확인).

이슈 [#20](https://github.com/daaoooy/mcu-watch-list/issues/20)(재시청 기록 + 평점/코멘트)도 완료: "시청 체크"/"다시 봤어요" 버튼으로 `*_watch_log`에 기록 추가, "N회 시청" 배지 클릭 시 시청 기록(날짜/평점/코멘트) 목록 + 개별 삭제 기능까지 구현. 구현 중 체크박스 토글 방식이 재체크 시 로그가 중복 생성되는 문제가 발견되어, 로그를 유일한 원천으로 삼는 구조로 변경함 (위 "movie_watch_log / episode_watch_log" 섹션 참고).

이슈 [#22](https://github.com/daaoooy/mcu-watch-list/issues/22)(필터: 안 본 것만/영화만/드라마만)도 완료: 프론트 상태값만으로 구현, 스키마 변경 없음. 드라마의 "안 본 것만"은 전체 에피소드 시청 완료 여부 기준으로 판단.

이슈 [#24](https://github.com/daaoooy/mcu-watch-list/issues/24)(언어 전환)도 완료: `getDisplayName` 헬퍼로 `name_ko`/`name_en` 중 선택한 언어 표시(번역 없으면 반대 언어로 대체), 선택 상태는 localStorage에 저장.

이슈 [#26](https://github.com/daaoooy/mcu-watch-list/issues/26)(Phase/타임라인 큐레이션)도 완료: `scripts/mcu-timeline.mjs`에 큐레이션 데이터 정리 — `phase`는 공식 발표된 Phase 1~6 경계(release_date 기준)로 계산해서 구하고, `timeline_order`는 63개 작품 전체를 인유니버스 시간순으로 수동 정렬함. `pnpm db:generate-seed`가 이 데이터를 `seed.sql`에 자동 반영하도록 `generate-seed-sql.mjs`를 확장했고, 실행할 때마다 `MCU_TIMELINE_ORDER`에 없는 tmdb_id가 있으면 경고를 띄우도록 안전장치를 넣음. What If...?/I Am Groot/Eyes of Wakanda/Marvel Zombies처럼 단일 시점이 없는 앤솔로지/멀티버스물은 관련 작품 근처에 임의로 배치했다는 한계가 있음 (스크립트 주석에 명시).

이슈 [#28](https://github.com/daaoooy/mcu-watch-list/issues/28)(페이즈별 그룹핑)도 완료: `titles.phase` 기준으로 목록을 섹션으로 나눠서 표시. phase가 아직 없는 작품은 "미분류" 섹션으로 묶임(안전장치). 기존 필터(타입/안 본 것만)와 함께 정상 동작.

이슈 [#30](https://github.com/daaoooy/mcu-watch-list/issues/30)(개봉순/내용순 정렬)도 완료: 정렬은 각 페이즈 섹션 내부에서 적용됨(개봉순 기본, `release_date` 그대로 / 내용순은 `timeline_order` 기준 재정렬). 예: Phase 1에서 개봉순은 아이언맨이 먼저지만 내용순은 인유니버스 시간상 가장 앞인 퍼스트 어벤져가 먼저 나옴 — 브라우저에서 확인함.

이슈 [#32](https://github.com/daaoooy/mcu-watch-list/issues/32)(다음 볼 작품 추천)도 완료: `useChecklist`가 `movie_watch_log`/`episode_watch_log`의 `watched_at`을 기준으로 가장 최근에 실제로 본 작품(`lastWatchedTitleId`)을 계산하고, 이를 기준점 삼아 개봉순/내용순 다음 작품을 각각 추천함(`getNextUnwatched`, `src/features/checklist/types.ts`). 화면에 "최근 본 작품"도 같이 표시해서 왜 그 추천이 나왔는지 알 수 있게 함. 순서를 건너뛰고 체크해도(예: 아이언맨2를 먼저 체크) 개봉순/내용순 추천이 각각 다르게 나오는 것까지 브라우저에서 확인함.

이슈 [#34](https://github.com/daaoooy/mcu-watch-list/issues/34)(디자인 다듬기 + 반응형)는 원래 스코프보다 훨씬 커져서, 결과적으로 다음을 전부 포함해 완료했다:

- **디자인/반응형**: 헤더·툴바·목록·모달 레이아웃 정리, 모바일 뷰포트 대응 (자세한 스타일 변경은 커밋 메시지 참고)
- **버그 수정**: "다음 볼 작품 추천"의 기준점 버그 — 재시청 버튼도 기준점(`lastWatchedTitleId`)을 갱신해버려서, 오래된 작품을 다시 보면 추천이 과거로 되돌아가는 문제가 있었음. 화면 표시용 "최근 본 작품"(`lastWatchedTitleId`, 재시청 포함 가장 최근 활동)과 추천 기준점(`recommendationAnchorTitleId`, 각 작품을 처음 본 시점이 가장 최근인 작품 — 재시청은 무시)을 분리해서 해결. 자세한 배경은 [known-issues.md](./known-issues.md) 참고
- **진행률 표시 개선**: 영화/드라마 개수를 분리해서 보여주고(`영화 X/44 · 드라마 Y/19`), 에피소드까지 합산한 전체 진행률(`211`개 기준)은 보조 텍스트로 따로 표시 (`ProgressBar`)
- **제목 다국어 표시 변경**: 한국어/영어 토글을 없애고, 한글 제목 메인 + 영어 제목 보조 표시로 변경 (`getNames`)
- **다크모드 수동 전환**: 기존 `prefers-color-scheme` 자동 감지에 더해, 설정 페이지에서 라이트/다크/시스템을 직접 선택할 수 있도록 `[data-theme]` 속성 기반 오버라이드 추가 (`src/lib/theme.ts`)
- **설정 페이지**: 헤더의 로그아웃 버튼을 톱니바퀴 아이콘으로 교체하고, 모달에서 테마 전환/이름 변경/로그아웃/데이터 초기화/회원 탈퇴를 지원 (`src/features/settings/`, `delete_user_account()` 함수는 위 "RLS 정책 방향" 참고)
- **영화/드라마 상세 정보**: 목록 항목 클릭 시 배경 이미지+포스터+줄거리 등을 보여주는 `DetailModal` 추가
- **평점 UI 정밀화**: 별 5개 클릭/드래그로 0.1 단위까지 평점을 남길 수 있도록 `StarRating` 컴포넌트 추가, `rating` 컬럼을 `smallint`에서 `numeric(2,1)`로 변경
- 그 외 스크롤바 커스텀 스타일, 모달 바깥 클릭 시 닫기, 인풋 포커스 색상, 버튼 커서 등 자잘한 UI 폴리싱

이슈 [#46](https://github.com/daaoooy/mcu-watch-list/issues/46)~[#51](https://github.com/daaoooy/mcu-watch-list/issues/51)은 둠스데이 개봉을 앞두고 발견한 자잘한 버그/기능 요청을 한 브랜치에 모아 작업, 전부 완료:

- **#46**: 미개봉 작품을 "봤음"으로 체크할 수 있던 버그 수정(`recordMovieWatch`/`recordEpisodeWatch`에 release 가드 추가) + 진행률 계산에서 미개봉 제외
- **#47**: 시청 기록에 날짜/평점/코멘트 수정 기능 추가 (위 "movie_watch_log / episode_watch_log" 참고)
- **#48**: 시청한 영화/에피소드/완결 드라마를 흐리게 표시
- **#49**: 드라마 시즌 단위 일괄 체크
- **#50**: D-day 카운트다운 — 겸사겸사 "오늘" 날짜 기준을 UTC에서 로컬 달력 날짜로 수정 (UTC보다 앞선 시간대에서 자정 직후 하루 어긋나던 버그)
- **#51**: 시청 등급(`viewing_tier`) 태그/필터 — 위 "titles (시청 등급 컬럼 추가)" 참고

<br/><br/>

## 수정 히스토리

- 2026-12-11 — 이슈 #42(확장 유니버스 지원) 반영. `titles`에 `universe` 컬럼 추가 — 기존 DB에는 SQL Editor에서 직접 반영 필요
- 2026-12-09 — `status` 컬럼 설명을 부정확한 예시값(`Upcoming`은 실제 TMDB 값이 아님)에서 [tmdb-integration.md](./tmdb-integration.md) 링크로 정정 (이슈 #70)
- 2026-12-04 — 이슈 #46~#51 완료 반영. `titles`에 `viewing_tier`/`viewing_tier_reason` 컬럼 추가 — 기존 DB에는 SQL Editor에서 직접 반영 필요
- 2026-08-03 22:30 — 이슈 #34 완료 반영 (디자인/반응형, 재시청 버그 수정, 진행률 표시 개선, 제목 다국어 표시 변경, 다크모드 수동 전환, 설정 페이지, 상세 정보, 평점 0.1 단위화). `rating` 컬럼 타입 변경(`smallint` → `numeric(2,1)`)과 `delete_user_account()` 함수 추가 — 기존 DB에는 SQL Editor에서 직접 반영 필요
- 2026-08-03 02:40 — 이슈 #32(다음 볼 작품 추천) 완료 반영. 추천 기준점을 "체크된 것 중 가장 앞선 값"에서 "가장 최근에 실제로 본 작품"으로 변경 — 순서 뒤죽박죽으로 보는 사용자를 고려한 설계 변경
- 2026-08-03 02:30 — 이슈 #30(개봉순/내용순 정렬) 완료 반영
- 2026-08-03 02:20 — 이슈 #28(페이즈별 그룹핑) 완료 반영
- 2026-08-03 02:10 — 이슈 #26(Phase/타임라인 큐레이션) 완료 반영. `scripts/mcu-timeline.mjs` 추가, "남은 작업"에서 완료된 항목 정리(오래전 완료된 watch_log 기록 항목이 미완료로 잘못 남아있던 것도 같이 정정)
- 2026-08-03 02:00 — 이슈 #24(체크리스트 언어 전환) 완료 반영
- 2026-08-03 01:50 — 이슈 #22(필터: 안 본 것만/영화만/드라마만) 완료 반영
- 2026-08-03 01:40 — 이슈 #20(재시청 기록 + 평점/코멘트) 완료 반영. watch_log 상호작용 모델을 "체크박스 토글 + 별개 로그"에서 "로그가 유일한 원천, watch_status는 캐시"로 변경 — 체크 해제/재체크 시 로그가 의도치 않게 중복 생성되는 문제를 겪은 뒤 정리함. 시청 기록 개별 삭제(마지막 기록 삭제 시 watched도 false로 복귀) 기능 추가
- 2026-08-03 01:20 — 이슈 #18(체크리스트 목록 표시 + 체크 토글) 완료 반영. watch_log 기록과 화면 디자인은 의도적으로 범위에서 제외하고 별도 이슈로 남겨둠
- 2026-08-02 23:20 — 이슈 #14(schema.sql/seed.sql 작성, Supabase 적용, supabaseClient.ts) 완료. 실제 프로젝트에 삽입된 데이터와 RLS 정책을 anon key로 조회해서 검증
- 2026-08-02 22:40 — `titles`/`episodes`의 `name`/`overview`를 `name_ko`/`name_en`, `overview_ko`/`overview_en`으로 분리. 다크모드 토글처럼 화면에서 한국어/영어를 전환할 수 있게 하기 위함 (이슈 [#13](https://github.com/daaoooy/mcu-watch-list/issues/13))
- 2026-08-02 22:36 — TMDB 추가 메타데이터 필드(`overview`, `backdrop_path`, `runtime`, `status`, 에피소드 `still_path`) 반영. 수집 작업은 이슈 [#13](https://github.com/daaoooy/mcu-watch-list/issues/13)에서 진행
- 2026-08-02 22:35 — 부가 기능(진행률 표시, 페이즈별 그룹핑, 필터, 재시청 배지, 감상 모아보기) 승인 및 반영. `titles.phase` 컬럼 추가
- 2026-08-02 22:20 — `titles.timeline_order` 컬럼 추가 (개봉순/내용순 정렬 및 "다음 볼 작품" 이중 추천 기능 지원)
- 2026-08-02 22:02 — 문서 최초 작성. titles/episodes/watch_status/watch_log 테이블 구조와 재시청·평가 기록 설계 결정 정리
