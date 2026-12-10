# 확장 유니버스(엑스맨/데드풀/베놈) 지원

> ### 문서 개요
> - 작성 시작: 2026-12-11 00:00
> - 최종 업데이트: 2026-12-11 00:00
> - 핵심 내용 한줄 요약: MCU 캐논 외 폭스/소니 제작 마블 세계관 작품 지원 범위와 설계 결정 정리
> - 관련 문서: [database-schema.md](./database-schema.md), [tmdb-integration.md](./tmdb-integration.md), [project-kickoff.md](./project-kickoff.md)

<br/><br/>

## 배경

이슈 [#42](https://github.com/daaoooy/mcu-watch-list/issues/42)에서 논의 시작. 엑스맨/데드풀/베놈처럼 MCU 캐논은 아니지만 마블 세계관에 속하는(혹은 크로스오버로 실제 연결된) 폭스/소니 제작 작품도 체크리스트에서 지원하고 싶다는 요청.

기존 체크리스트는 전부 "MCU 메인 스토리 완주"를 전제로 진행률/페이즈/시청등급/타임라인/추천 로직이 짜여 있어서, 이 작품들을 그냥 같은 목록에 섞으면 해당 로직이 전부 깨진다 (페이즈가 없음, 메인 스토리와 무관해서 시청등급 분류 기준이 안 맞음, 인유니버스 타임라인 순서 산정 불가 등).

<br/><br/>

## 결정 사항

**MCU와 완전히 분리된 별도 "유니버스"로 취급한다.** 진행률/페이즈/시청등급/타임라인/추천 로직에 섞지 않고, 화면에서 별도 토글로 전환해서 보는 독립된 플랫 목록으로 노출한다.

<br/>

### 스코프

1차 범위는 넓게 잡지 않고 좁게 시작: **MCU와 실제로 연결점이 있는 작품만** 포함한다.

- 엑스맨 실사 1~3부작 (X-Men, X2, X-Men: The Last Stand)
- 데드풀 1·2편
- 베놈 1~3부작

데어데블(2003), 오리지널 판타스틱 4, 블레이드, 엘렉트라 등 MCU와 접점이 없는 나머지 폭스/소니 마블 작품은 1차 범위에서 제외. 데드풀&울버린(MCU 캐논)에서의 크로스오버, 베놈의 MCU 멀티버스 카메오 등 실제 연결고리가 있는 작품 위주로 좁게 시작하고, 반응이 좋으면 범위를 넓히는 방향으로 논의함.

<br/><br/>

## 설계

### 데이터 모델

`titles.universe` (`'mcu' | 'expanded'`) 컬럼 추가. 자세한 스키마는 [database-schema.md](./database-schema.md#titles-universe-컬럼-추가) 참고.

- `expanded` 작품은 `phase`가 null, `viewing_tier`는 `skip`으로 고정 (MCU 메인 스토리와 무관하므로)
- TMDB 수집: Marvel Studios company_id(420) 기준 discover로는 전혀 잡히지 않아서, `scripts/mcu-timeline.mjs`의 `EXPANDED_UNIVERSE_TMDB_IDS`에 TMDB id를 직접 지정해서 수집 (`scripts/fetch-tmdb-titles.mjs`)

<br/>

### 화면

- `UniverseToggle` 컴포넌트로 MCU / 확장 유니버스 전환
- 확장 유니버스 뷰에서는 MCU 전용 UI(진행률 바, "다음 볼 작품" 추천, 시청등급 범례, 전체 타임라인 보기 버튼, 시청등급 필터)를 모두 숨기고, 개봉순 플랫 목록만 보여줌 — 페이즈/타임라인 그룹핑 없음
- `ChecklistItem`의 시청등급 배지도 확장 유니버스 작품에서는 표시하지 않음 (`title.universe === "expanded"` 가드)

<br/>

### 추천 기준점 보호

"최근 본 작품"/"다음 볼 작품 추천" 기준점은 MCU 캐논 전용 위젯에서만 쓰이는데, 가드 없이 두면 확장 유니버스 작품을 봤을 때도 기준점이 갱신돼서 MCU 추천이 엉뚱하게 튀는 문제가 생긴다 (이슈 #34에서 고친 재시청 기준점 버그와 같은 종류). `useChecklist`의 `computeRecency`와 `recordMovieWatch`에서 `title.universe === 'mcu'`일 때만 `lastWatchedTitleId`/`recommendationAnchorTitleId`를 갱신하도록 가드를 추가해서 방지함.

(에피소드 시청 경로에는 같은 가드를 넣지 않음 — 1차 범위의 확장 유니버스 작품 8개가 전부 영화라 시리즈가 없어서 현재는 해당 없는 케이스. 확장 유니버스에 시리즈가 추가되면 그때 같이 가드할 것.)

<br/><br/>

## 수정 히스토리

- 2026-12-11 00:00 — 문서 최초 작성. 이슈 #42 스코프 결정(엑스맨 실사 3부작 + 데드풀 1·2 + 베놈 3부작) 및 설계(universe 컬럼, UniverseToggle, 추천 기준점 가드) 정리
