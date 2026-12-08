# TMDB API 연동 — 영화/드라마 목록 수집

> ### 문서 개요
> - 작성 시작: 2026-08-01 14:00
> - 최종 업데이트: 2026-12-09 00:00
> - 핵심 내용 한줄 요약: TMDB API로 MCU 영화/디즈니+ 드라마 목록을 수집하는 로컬 스크립트를 만들고, 이후 에피소드·상세 메타데이터·한국어/영어 병행 수집까지 확장한 과정과 결정 사항 정리
> - 관련 문서: [project-kickoff.md](./project-kickoff.md), [copyright-and-content-sourcing.md](./copyright-and-content-sourcing.md), [database-schema.md](./database-schema.md)

<br/><br/>

## 배경

`copyright-and-content-sourcing.md`에서 영화/드라마 메타데이터와 포스터는 TMDB API로 받아오기로 결정했었다. 이번 작업은 그 결정을 실제로 구현하는 첫 단계로, TMDB에서 MCU 극장판 영화 + 디즈니+ 드라마 목록을 가져오는 작업을 진행했다.

<br/><br/>

## API 키 발급 및 관리

TMDB API 키는 이전에 발급받아둔 게 있어서 재사용하기로 함 — 발급 시점과 무관하게 계속 유효하고 용도(개인/비상업)도 동일해서 문제없음.

TMDB는 두 종류의 키를 제공하는데, 이번엔 **v4 Read Access Token**(`Authorization: Bearer` 헤더 방식)을 사용하기로 함. v3 API Key(쿼리 파라미터 방식)도 기능상 차이는 없지만, URL에 키가 노출되지 않는 v4 쪽이 TMDB가 신규 연동 시 권장하는 방식이라 채택.

`.env` 파일은 Vite 컨벤션에 따라 로컬 전용 값(API 키 등)은 전부 `.env.local`(git 제외)에 두기로 함. dev/staging처럼 환경을 나눌 필요가 없는 프로젝트라 `.env.[mode]`는 도입하지 않음. `.env.example`을 추가해 어떤 키가 필요한지 이름만 커밋해둠(`TMDB_READ_ACCESS_TOKEN=`).

<br/><br/>

## 데이터 수집 방식 결정

### 프론트엔드가 TMDB를 직접 호출하지 않음

TMDB API 키를 브라우저에 노출하지 않기 위해, TMDB 호출은 **로컬에서 한 번(또는 신작 나올 때마다) 실행하는 Node 스크립트**로만 처리하기로 함. 스크립트 결과는 JSON으로 저장해두고, 이후 Supabase `titles` 테이블 seed 데이터로 사용할 예정. 포스터도 이미지 파일을 다운로드하지 않고 `poster_path`만 저장해서, 화면에서는 TMDB 이미지 CDN URL로 그대로 불러온다 (API 키 없이도 접근 가능).

이 구조의 장점:
- API 키가 클라이언트 번들에 포함되지 않아 유출/악용 위험 없음
- TMDB 요청 제한(rate limit)을 방문자 수와 무관하게 회피
- Supabase 조회만으로 페이지가 뜨니 더 빠르고, TMDB 장애와도 무관

Node 22 환경이라 `node --env-file=.env.local`로 dotenv 없이 바로 환경변수 로드.

<br/>

### company_id 기준 discover API 채택

영화 제목을 손으로 나열하는 대신, TMDB `discover/movie`, `discover/tv`를 **Marvel Studios(company_id=420)** 기준으로 조회하는 방식을 채택함. 최신 개봉작/예정작까지 TMDB 쪽 데이터베이스가 자동으로 반영해주기 때문에, 사람이 직접 목록을 관리하는 것보다 최신성이 보장됨.

다만 이 방식은 노이즈가 많이 섞여 들어옴 — 최초 조회 결과가 영화 101개, 드라마 36개로 예상보다 훨씬 많았음.

<br/><br/>

## 필터링 기준

`scripts/fetch-tmdb-titles.mjs`에서 다음 기준으로 제외:
- 2008년 이전 소니/폭스 시절 작품 (MCU 이전, 별도 라이선스)
- Marvel One-Shot, Team Thor 등 숏폼 프로모 콘텐츠
- Marvel Studios Assembled / Making of 등 비하인드 다큐
- LEGO Marvel, 팟캐스트 등 프로모 콘텐츠
- Spidey and His Amazing Friends 등 유아용 스핀오프
- X-Men '97 등 Sacred Timeline이 아닌 다른 세계관
- 개봉일이 확정되지 않은 프로젝트 (날짜 확정되면 재실행해서 다시 수집)

**애니메이션 앤솔로지/스핀오프 시리즈**(I Am Groot, Eyes of Wakanda, Marvel Zombies, Your Friendly Neighborhood Spider-Man)는 공식 MCU 캐논이지만 러닝타임이 짧아 포함 여부가 애매했음 — 사용자 확인 결과 **포함**하기로 결정.

필터링 후 최종 결과(2026-08 최초 수집 기준): **영화 44개, 드라마 19개** (총 63개), `public/tmdb-titles.json`에 저장. 이후 재수집 결과는 아래 "둠스데이 개봉 대비 재수집" 참고.

<br/><br/>

## 결과 확인용 임시 미리보기 화면

수집된 목록을 눈으로 검토하기 위해 메인 화면에 "TMDB 목록 미리보기" 버튼을 추가하고, 클릭 시 포스터/제목/개봉일을 그리드로 보여주는 화면을 만듦.

- 위치: `src/features/checklist/components/TmdbTitlesPreview.tsx` — titles 데이터를 다루는 화면이라 checklist 도메인 소속으로 분류. 실제 체크리스트 UI가 Supabase 데이터로 완성되면 이 임시 화면은 삭제/교체될 예정
- TMDB 포스터 URL 조립 로직은 재사용을 고려해 `src/lib/tmdb.ts`(`getTmdbPosterUrl`)로 분리

<br/><br/>

## 수집 범위 확장: 에피소드·상세 메타데이터·다국어 (이슈 #13)

`database-schema.md` 설계 과정에서 에피소드 단위 체크, 개봉순/내용순 안내, 진행률·필터 등 부가 기능이 정해지면서, 처음엔 제목/포스터/개봉일만 담던 수집 스크립트로는 부족해져 `scripts/fetch-tmdb-titles.mjs`를 확장함.

<br/>

### 드라마 시즌/에피소드 수집

`titles`(시리즈 자체)만 있던 걸 `/tv/{id}` 상세에서 시즌 목록을 받아온 뒤, 시즌별로 `/tv/{id}/season/{n}`을 호출해 에피소드를 전부 수집하도록 확장. 결과는 `public/tmdb-episodes.json`에 별도 저장 (시리즈와의 연결은 `series_tmdb_id`).

`season_number = 0`(TMDB에서 "Specials"로 분류하는 시즌, 예: WandaVision의 개그 릴/비하인드 영상)은 본편이 아니라서 수집 대상에서 제외.

최종 결과: 드라마 19개에서 에피소드 **167개** 수집.

<br/>

### 상세 메타데이터 추가

기존 `discover` 목록 API에는 없던 필드를 얻기 위해, 각 영화/드라마/에피소드마다 상세 API(`/movie/{id}`, `/tv/{id}`, `/tv/{id}/season/{n}`)를 추가로 호출하도록 변경:
- `overview`(줄거리), `backdrop_path`(와이드 배경 이미지)
- `runtime`(영화·에피소드 러닝타임 분 단위 — 드라마는 작품 단위 러닝타임이 의미 없어서 `null`, 에피소드별 값만 저장)
- `status`(TMDB 진행 상태: `Released`/`Post Production`/`Planned` 등) — 아직 개봉 안 한 작품을 화면에서 "미개봉"으로 구분 표시하는 데 사용 예정

<br/>

### 한국어/영어 병행 수집 (다크모드 토글처럼 언어 전환)

처음엔 `language=ko-KR`로 요청하고 번역이 없으면 영어로 대체하는 방식(한국어 우선 병합)으로 구현했었으나, "다크모드/라이트모드처럼 사용자가 화면에서 언어 자체를 전환할 수 있게 하자"는 방향으로 바뀌면서 설계를 변경함.

- `name`/`overview`를 하나로 합치지 않고, `name_ko`/`name_en`, `overview_ko`/`overview_en`로 **각각 따로** 저장 (영화·드라마·에피소드 전부 동일)
- 모든 상세 API 호출을 ko-KR/en-US 두 번씩 요청(`fetchBilingual`)해서 두 언어를 동시에 수집
- 아직 한국어 번역이 없는 항목(주로 미개봉작)은 `name_ko`/`overview_ko`가 `null`로 저장됨. **화면에서 표시할 때** 값이 없으면 반대 언어로 대체하는 방식으로 처리 (수집 시점이 아니라 렌더링 시점의 폴백) — 번역 유무는 TMDB 쪽 사정이라 재수집마다 바뀜, 2026-12-04 재수집 기준 `overview_ko`가 아직 없는 항목: Avengers: Secret Wars, Black Panther 3, Untitled X-Men Film, Ghost Rider
- 검증 겸, 임시 미리보기 화면(`TmdbTitlesPreview.tsx`)에 한국어/English 토글 버튼을 추가해서 실제 브라우저에서 전환 동작을 확인함 (Playwright로 헤드리스 브라우저 구동 후 스크린샷으로 확인 — 한국어 기본값 → English 전환 → 한국어 복귀까지 정상 동작, 콘솔 에러 없음)

<br/><br/>

## 둠스데이 개봉 대비 재수집 (2026-12-04)

Avengers: Doomsday(2026-12-16) 개봉을 앞두고, 그 사이 공개된 Vision Quest(2026-10-13 종영)·Doomsday 최신 메타데이터(상태, 한국어 번역, 포스터 등)를 반영하기 위해 `pnpm tmdb:fetch`를 재실행함.

- Vision Quest: `status`가 `In Production` → `Ended`로, 에피소드 8개 수집 완료. `name_ko`/`overview_ko`도 번역이 채워짐
- Avengers: Doomsday: `overview_ko` 번역이 채워지고 `runtime`이 165 → 151로 갱신(최신 공개 정보 반영), `status`는 아직 `Post Production`

<br/>

### discover 결과에 새로 섞여 들어온 항목 처리

재수집 시점에 Marvel Studios company_id 기준 `discover` 결과가 바뀌면서 두 종류의 새 항목이 섞여 들어옴:

- **추가 노이즈 → 제외**: `The Origin of the Silver Surfer`(1999년 비MCU 애니메이션 숏), `Countdown to Avengers: Doomsday Official Podcast`/`VisionQuest Official Podcast`(홍보용 팟캐스트), `Spidey and the Avengers: Halloween Team-Up!`(유아용 스핀오프) — 기존 필터링 기준과 동일한 카테고리라 `scripts/fetch-tmdb-titles.mjs`의 `EXCLUDED_TMDB_IDS`에 추가
- **신규 정식 작품 → 포함**: `Untitled X-Men Film`(2028-05-04), `Ghost Rider`(2028-07-27) — 둘 다 Sacred Timeline 소속 MCU Phase 6 신작으로 날짜가 확정되어 새로 수집 대상에 포함됨 ("개봉일 미확정 프로젝트는 제외, 확정되면 재수집" 기준에 해당). `scripts/mcu-timeline.mjs`의 `MCU_TIMELINE_ORDER` 맨 끝(인유니버스 연도 미정)과 `NO_ERA_TMDB_IDS`에 추가

재수집 후 최종 결과: **영화 49개, 드라마 20개** (총 69개).

<br/>

### status 필드에 들어올 수 있는 값 (이슈 #70 작업 중 조사)

상세 모달(`DetailModal.tsx`)의 `STATUS_LABEL_KO`에 `Post Production` 한국어 라벨이 빠져있던 버그(이슈 #70)를 고치면서, TMDB `status` 필드가 가질 수 있는 값 전체를 조사함.

**영화 — TMDB 공식 문서에 명시된 값 6개**: `Rumored`(루머/미확정) / `Planned`(제작 계획됨) / `In Production`(제작 중) / `Post Production`(후반 작업 중) / `Released`(개봉함) / `Canceled`(취소됨)

**드라마 — 공식 문서엔 없고 포럼/실제 응답 기준으로 확인된 값**: `Returning Series`(방영 중) / `Planned`(방영 계획됨) / `Pilot`(파일럿 단계) / `In Production`(제작 중) / `Ended`(완결) / `Canceled`(취소됨). TV 쪽은 TMDB가 공식 문서화해두지 않아서 이 목록이 전부라는 보장은 없음.

`Rumored`/`Pilot`은 MCU 확정작 목록 특성상 실제로 뜰 일이 거의 없어서 `STATUS_LABEL_KO`에는 추가하지 않음.

**참고**: TMDB 포럼에서 운영진이 "실제 월드 프리미어보다 최대 8일 전에 status가 `Released`로 먼저 바뀔 수 있다"고 언급함 — 그래서 개봉이 임박해도 `Post Production`에 한동안 머물러 있는 게 정상이고, 실제 후반 작업 완료 여부와는 무관함.

<br/><br/>

## 코드 구조 관련 추가 결정

작업 중 절대경로 import 필요성이 나와서 `@` 별칭을 도입함 — `vite.config.ts`(`resolve.alias`), `tsconfig.app.json`(`paths`)에 `@` → `src/` 매핑 추가. `CLAUDE.md`의 "코드 구조" 섹션에도 규칙으로 반영 (`../../../lib/...` 대신 `@/lib/...` 사용).

<br/><br/>

## 남은 작업

- MCU 내용(타임라인) 순서 및 페이즈 큐레이션 — `timeline_order`, `phase` 값 초안 작성 (TMDB에 없는 데이터라 직접 큐레이션 필요, `database-schema.md` 참고)
- `supabase/schema.sql` 작성 및 이 데이터를 seed로 변환, Supabase 프로젝트에 적용 (이슈 [#14](https://github.com/daaoooy/mcu-watch-list/issues/14)) — 재생성된 `supabase/seed.sql`을 Supabase 대시보드 SQL Editor에서 재실행해야 실제 DB에 반영됨
- 실제 체크리스트 UI에도 언어 토글 반영 (지금은 임시 미리보기 화면에만 있음)
- Avengers: Doomsday 개봉(2026-12-16) 이후 `status`가 `Released`로 바뀌면 한 번 더 재수집 필요

<br/><br/>

## 수정 히스토리

- 2026-12-09 00:00 — 이슈 #70(DetailModal의 Post Production 라벨 누락) 작업 중 TMDB status 필드 전체 값 조사해서 반영
- 2026-12-04 00:00 — Avengers: Doomsday 개봉 대비 재수집: Vision Quest 종영/에피소드 반영, 한국어 번역 갱신. discover 결과에 새로 섞인 팟캐스트·유아용 스핀오프·비MCU 숏을 제외 목록에 추가하고, 신규 확정작(Untitled X-Men Film, Ghost Rider)을 타임라인 큐레이션에 추가. seed.sql 재생성
- 2026-08-02 23:00 — 시즌/에피소드 수집, 상세 메타데이터(overview/backdrop_path/runtime/status), 한국어·영어 병행 수집(다크모드 토글 방식) 반영. 미리보기 화면에 언어 토글 추가 및 브라우저 동작 확인 (이슈 [#13](https://github.com/daaoooy/mcu-watch-list/issues/13))
- 2026-08-01 15:30 — 문서 최초 작성. TMDB API 키 발급/관리, 데이터 수집 방식(로컬 스크립트 + discover API), 필터링 기준, 미리보기 화면, 절대경로 별칭 도입까지 정리
