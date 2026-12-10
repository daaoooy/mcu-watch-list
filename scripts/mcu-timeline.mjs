// MCU Phase와 인유니버스 타임라인(내용) 순서 큐레이션 데이터.
// TMDB에는 없는 정보라 직접 정리함 (src/docs/database-schema.md 참고).
// 새 작품이 추가되면 이 파일에도 추가해야 phase/timeline_order가 채워진다.

// Phase는 공식 발표된 극장판/시리즈 그룹 경계를 release_date 기준으로 나눈 것이라 계산으로 구한다.
// (Phase 4는 WandaVision~Holiday Special, Phase 5는 Quantumania~Thunderbolts*, Phase 6은 그 이후)
const PHASE_END_DATES = [
  '2012-04-25', // Phase 1 종료: The Avengers
  '2015-07-14', // Phase 2 종료: Ant-Man
  '2019-06-28', // Phase 3 종료: Spider-Man: Far From Home
  '2022-11-24', // Phase 4 종료: The Guardians of the Galaxy Holiday Special
  '2025-04-30', // Phase 5 종료: Thunderbolts*
]

export function getPhase(releaseDate) {
  for (let index = 0; index < PHASE_END_DATES.length; index += 1) {
    if (releaseDate <= PHASE_END_DATES[index]) return index + 1
  }
  return 6
}

// 인유니버스 타임라인(내용) 순서 — tmdb_id를 극중 시간순으로 나열, 배열 인덱스+1이 timeline_order가 된다.
// 앤솔로지/멀티버스물(What If...?, Marvel Zombies, Eyes of Wakanda)은 명확한 단일 시점이 없어
// 관련 있는 작품 근처에 임의로 배치함 — 정확도가 떨어질 수 있는 항목이니 필요시 재검토할 것.
export const MCU_TIMELINE_ORDER = [
  1771, // Captain America: The First Avenger
  299537, // Captain Marvel
  1726, // Iron Man
  10138, // Iron Man 2
  1724, // The Incredible Hulk
  10195, // Thor
  24428, // The Avengers
  76338, // Thor: The Dark World
  68721, // Iron Man 3
  100402, // Captain America: The Winter Soldier
  118340, // Guardians of the Galaxy
  283995, // Guardians of the Galaxy Vol. 2
  232125, // I Am Groot — 짧은 에피소드 모음. 공식 확정 연도는 없지만 가디언즈 오브 갤럭시 Vol. 2 직후로 추정
  99861, // Avengers: Age of Ultron
  102899, // Ant-Man
  271110, // Captain America: Civil War
  497698, // Black Widow
  315635, // Spider-Man: Homecoming
  284052, // Doctor Strange
  284054, // Black Panther
  284053, // Thor: Ragnarok
  299536, // Avengers: Infinity War
  363088, // Ant-Man and the Wasp
  299534, // Avengers: Endgame
  429617, // Spider-Man: Far From Home
  85271, // WandaVision
  88396, // The Falcon and the Winter Soldier
  84958, // Loki (시즌 1~2)
  91363, // What If...? — 멀티버스 앤솔로지, 로키 이후로 임의 배치
  88329, // Hawkeye
  566525, // Shang-Chi and the Legend of the Ten Rings
  524434, // Eternals
  634649, // Spider-Man: No Way Home
  92749, // Moon Knight
  453395, // Doctor Strange in the Multiverse of Madness
  92782, // Ms. Marvel
  616037, // Thor: Love and Thunder
  92783, // She-Hulk: Attorney at Law
  894205, // Werewolf by Night
  505642, // Black Panther: Wakanda Forever
  774752, // The Guardians of the Galaxy Holiday Special
  640146, // Ant-Man and the Wasp: Quantumania
  114472, // Secret Invasion
  447365, // Guardians of the Galaxy Vol. 3
  609681, // The Marvels
  122226, // Echo
  533535, // Deadpool & Wolverine
  138501, // Agatha All Along
  138503, // Your Friendly Neighborhood Spider-Man
  202555, // Daredevil: Born Again
  822119, // Captain America: Brave New World
  986056, // Thunderbolts*
  114471, // Ironheart
  617126, // The Fantastic 4: First Steps
  241388, // Eyes of Wakanda — 역사물 앤솔로지, 임의 배치
  138505, // Marvel Zombies — 얼터너티브 리얼리티, 임의 배치
  198178, // Wonder Man
  1439930, // The Punisher: One Last Kill
  969681, // Spider-Man: Brand New Day
  213375, // VisionQuest
  1003596, // Avengers: Doomsday
  1003598, // Avengers: Secret Wars
  1386618, // Black Panther 3
  1293690, // Untitled X-Men Film
  1738010, // Ghost Rider
]

// 인유니버스 시대 구간 — Marvel 공식 타임라인북(Phase 1~4)과 극중 자막/대사(Phase 5) 기준으로 조사해 나눔.
// MCU_TIMELINE_ORDER 상에서 각 시대가 "시작하는" tmdb_id를 기준점으로 삼는다(그 지점부터 다음 경계 전까지 같은 시대).
const MCU_ERA_BOUNDARIES = [
  { label: '2차대전 시대', startTmdbId: 1771 }, // Captain America: The First Avenger (1943~45)
  { label: '현대 MCU 여명기 (1995~2012)', startTmdbId: 299537 }, // Captain Marvel (1995)
  { label: '확장기 (2013~2017)', startTmdbId: 76338 }, // Thor: The Dark World (2013)
  { label: '타노스의 위협 (2018)', startTmdbId: 299536 }, // Avengers: Infinity War
  { label: '블립과 그 여파 (2018~2024)', startTmdbId: 299534 }, // Avengers: Endgame
  { label: '멀티버스 사가 개막 (2024~2025)', startTmdbId: 566525 }, // Shang-Chi and the Legend of the Ten Rings
  { label: '멀티버스 사가 전개 (2025~2027)', startTmdbId: 640146 }, // Ant-Man and the Wasp: Quantumania
]

// 공식 인유니버스 연도가 없거나(미개봉·미확정) 단일 시대로 묶기 부적절한(앤솔로지·멀티버스·다른 지구 배경) 작품.
// 화면에서 시대 구간 헤더 없이 원래 위치 그대로 표시된다.
const NO_ERA_TMDB_IDS = new Set([
  91363, // What If...? — 멀티버스 앤솔로지, 단일 시점 없음
  241388, // Eyes of Wakanda — 역사 앤솔로지, 여러 시대에 걸침
  138505, // Marvel Zombies — 얼터너티브 리얼리티
  617126, // The Fantastic 4: First Steps — 다른 지구(Earth-828) 배경, 연도 자체가 무의미
  // 아래는 조사 시점(2026-08) 기준 공식 인유니버스 연도가 확정 발표되지 않음
  114471, // Ironheart
  198178, // Wonder Man
  1439930, // The Punisher: One Last Kill
  969681, // Spider-Man: Brand New Day
  213375, // VisionQuest
  1003596, // Avengers: Doomsday
  1003598, // Avengers: Secret Wars
  1386618, // Black Panther 3
  1293690, // Untitled X-Men Film — Plot TBA, 인유니버스 연도 미확정
  1738010, // Ghost Rider — Plot TBA, 인유니버스 연도 미확정
])

// 메인 스토리(어벤져스/타노스-캉-둠 라인) 정주행 시 완전히 스킵해도 지장 없는 작품.
// 앤솔로지/멀티버스물과 메인 라인과 접점이 거의 없는 독립 서사가 해당.
const SKIP_TMDB_REASONS = new Map([
  [91363, '평행세계 가상 이야기 앤솔로지, 메인 사건과 무관'], // What If...?
  [232125, '그루트의 짧은 일상 에피소드, 본편과 무관'], // I Am Groot
  [138505, '별도 좀비 멀티버스 세계관, 메인 연속성 아님'], // Marvel Zombies
  [241388, '와칸다 과거사 앤솔로지, 메인 사건 필수 정보 아님'], // Eyes of Wakanda
  [92749, '독립 히어로 서사, 어벤져스 사건과 연결 거의 없음'], // Moon Knight
  [92783, '법정 코미디 중심, 메인 사건에 큰 영향 없음'], // She-Hulk: Attorney at Law
  [138503, 'MCU와 다른 독자 애니메이션 세계관'], // Your Friendly Neighborhood Spider-Man
  [774752, '사이드 스페셜, 코미디 중심'], // The Guardians of the Galaxy Holiday Special
  [1439930, '스트리트 레벨 독립 서사'], // The Punisher: One Last Kill
  [114471, '독립 서사, 메인 어벤져스 라인 영향 없음'], // Ironheart
  [198178, '할리우드 배경 독립 코미디'], // Wonder Man
  [202555, '스트리트 레벨(킹핀/뉴욕시장) 독립 서사'], // Daredevil: Born Again
])

// 완전히 스킵하기엔 아깝지만 메인 라인 이해에 필수는 아닌 작품.
const OPTIONAL_TMDB_REASONS = new Map([
  [122226, '킹핀 재등장, 데어데블: 본 어게인과 연결되지만 메인 라인엔 필수 아님'], // Echo
  [524434, '둠스데이 직접 등장 미확정, She-Hulk·브레이브 뉴 월드에서 타이아무트만 언급'], // Eternals
  [894205, '미드나이트 선즈 떡밥이지만 해당 프로젝트 자체가 미확정'], // Werewolf by Night
])

export function getViewingTier(tmdbId) {
  if (SKIP_TMDB_REASONS.has(tmdbId)) return 'skip'
  if (OPTIONAL_TMDB_REASONS.has(tmdbId)) return 'optional'
  return 'required'
}

export function getViewingTierReason(tmdbId) {
  return SKIP_TMDB_REASONS.get(tmdbId) ?? OPTIONAL_TMDB_REASONS.get(tmdbId) ?? null
}

// company_id=420(Marvel Studios) 기준 discover로는 안 잡혀서 TMDB id를 직접 지정해 수집한다.
// 범위 선정 기준은 src/docs/expanded-universe-support.md 참고.
export const EXPANDED_UNIVERSE_TMDB_IDS = new Set([
  36657, // X-Men (2000)
  36658, // X2 (2003)
  36668, // X-Men: The Last Stand (2006)
  293660, // Deadpool (2016)
  383498, // Deadpool 2 (2018)
  335983, // Venom (2018)
  580489, // Venom: Let There Be Carnage (2021)
  912649, // Venom: The Last Dance (2024)
])

export function getUniverse(tmdbId) {
  return EXPANDED_UNIVERSE_TMDB_IDS.has(tmdbId) ? 'expanded' : 'mcu'
}

export function getEra(tmdbId) {
  if (NO_ERA_TMDB_IDS.has(tmdbId)) return null
  const index = MCU_TIMELINE_ORDER.indexOf(tmdbId)
  if (index === -1) return null

  let currentLabel = null
  for (const { label, startTmdbId } of MCU_ERA_BOUNDARIES) {
    const boundaryIndex = MCU_TIMELINE_ORDER.indexOf(startTmdbId)
    if (boundaryIndex > index) break
    currentLabel = label
  }
  return currentLabel
}

// "먼저 보면 이해에 도움되는 작품" 선행 관계 — from을 먼저 보면 to를 이해하는 데 도움이 됨.
// 전부 다 연결하는 게 아니라, 겉보기엔 사이드 스토리 같아도 실제로 후속작에 이어지는
// 비교적 덜 알려진 연결 위주로 큐레이션함 (이슈 #51/#65에서 조사한 내용).
export const TITLE_CONNECTIONS = [
  { from: 497698, to: 986056, reason: '발렌티나가 옐레나를 포섭하는 장면이 그대로 이어짐' }, // Black Widow → Thunderbolts*
  { from: 524434, to: 822119, reason: '엔딩에서 멈춘 셀레스티어스의 몸이 캡틴 아메리카: 브레이브 뉴 월드에서 셀레스티얼 아일랜드로 등장' }, // Eternals → Captain America: Brave New World
  { from: 85271, to: 213375, reason: '화이트 비전이 기억을 되찾아가는 서사가 그대로 이어짐' }, // WandaVision → VisionQuest
  { from: 88329, to: 122226, reason: '마야 로페즈(에코)와 킹핀이 처음 등장하는 작품' }, // Hawkeye → Echo
  { from: 986056, to: 1003596, reason: '썬더볼츠 팀이 뉴 어벤져스로 재편되는 과정이 그대로 이어짐' }, // Thunderbolts* → Avengers: Doomsday

  // 직접 속편/바로 이어지는 필수 라인 연결. 캉(Kang) 관련 설정은 배우 교체로 둠(Doom)으로
  // 바뀌면서 불확실해져서 제외함 (로키 시즌2→둠스데이, 퀀텀매니아→둠스데이 등).
  { from: 1726, to: 10138, reason: '토니 스타크의 아이언맨 활동이 그대로 이어짐' }, // Iron Man → Iron Man 2
  { from: 10138, to: 68721, reason: '토니 스타크의 아이언맨 활동이 그대로 이어짐' }, // Iron Man 2 → Iron Man 3
  { from: 10195, to: 76338, reason: '토르와 아스가르드의 이야기가 그대로 이어짐' }, // Thor → Thor: The Dark World
  { from: 76338, to: 284053, reason: '토르와 아스가르드의 이야기가 그대로 이어짐' }, // Thor: The Dark World → Thor: Ragnarok
  { from: 284053, to: 299536, reason: '라그나로크 엔딩에서 토르 일행의 배가 공격받는 장면으로 바로 이어짐' }, // Thor: Ragnarok → Avengers: Infinity War
  { from: 284053, to: 616037, reason: '토르와 발키리의 이야기가 그대로 이어짐' }, // Thor: Ragnarok → Thor: Love and Thunder
  { from: 284054, to: 505642, reason: '와칸다와 블랙 팬서의 이야기가 그대로 이어짐' }, // Black Panther → Black Panther: Wakanda Forever
  { from: 1771, to: 24428, reason: '냉동됐던 스티브 로저스가 깨어나 어벤져스에 합류' }, // Captain America: The First Avenger → The Avengers
  { from: 1726, to: 24428, reason: '토니 스타크가 어벤져스 결성을 주도하는 작품' }, // Iron Man → The Avengers
  { from: 10195, to: 24428, reason: '토르와 로키, 치타우리 침공의 배경이 되는 작품' }, // Thor → The Avengers
  { from: 1724, to: 24428, reason: '브루스 배너가 처음 등장해 어벤져스에 합류하는 작품' }, // The Incredible Hulk → The Avengers
  { from: 1771, to: 100402, reason: '스티브 로저스와 버키의 이야기가 그대로 이어짐' }, // Captain America: The First Avenger → Captain America: The Winter Soldier
  { from: 100402, to: 271110, reason: '버키(윈터 솔져)와 지모 서사가 그대로 이어짐' }, // Captain America: The Winter Soldier → Captain America: Civil War
  { from: 271110, to: 284054, reason: "티찰라(블랙 팬서)의 서사가 그대로 이어짐" }, // Captain America: Civil War → Black Panther
  { from: 271110, to: 315635, reason: '피터 파커(스파이더맨)가 처음 어벤져스에 합류하는 작품' }, // Captain America: Civil War → Spider-Man: Homecoming
  { from: 24428, to: 99861, reason: '어벤져스 팀의 이야기가 그대로 이어짐' }, // The Avengers → Avengers: Age of Ultron
  { from: 99861, to: 271110, reason: '소코비아 협정 갈등의 원인이 되는 사건' }, // Avengers: Age of Ultron → Captain America: Civil War
  { from: 118340, to: 283995, reason: '가디언즈 팀의 이야기가 그대로 이어짐' }, // Guardians of the Galaxy → Guardians of the Galaxy Vol. 2
  { from: 283995, to: 299536, reason: '가디언즈 팀이 어벤져스와 합류하는 작품' }, // Guardians of the Galaxy Vol. 2 → Avengers: Infinity War
  { from: 283995, to: 447365, reason: '가디언즈 팀의 이야기가 그대로 이어짐' }, // Guardians of the Galaxy Vol. 2 → Guardians of the Galaxy Vol. 3
  { from: 99861, to: 299536, reason: '울트론 사건 이후 흩어진 어벤져스 팀의 이야기가 이어짐' }, // Avengers: Age of Ultron → Avengers: Infinity War
  { from: 271110, to: 299536, reason: '소코비아 협정으로 갈라진 어벤져스가 다시 모이는 배경' }, // Captain America: Civil War → Avengers: Infinity War
  { from: 284052, to: 299536, reason: '닥터 스트레인지가 처음 어벤져스와 합류해 타임 스톤을 지키는 작품' }, // Doctor Strange → Avengers: Infinity War
  { from: 284054, to: 299536, reason: '와칸다가 타노스와의 최종 전투 배경이 되는 작품' }, // Black Panther → Avengers: Infinity War
  { from: 315635, to: 299536, reason: '피터 파커가 어벤져스 멤버로 타이탄 전투에 참전하는 작품' }, // Spider-Man: Homecoming → Avengers: Infinity War
  { from: 299537, to: 299534, reason: '캐럴 댄버스가 최종 전투에 합류하는 작품' }, // Captain Marvel → Avengers: Endgame
  { from: 102899, to: 363088, reason: '스콧 랭과 핌 가족의 이야기가 그대로 이어짐' }, // Ant-Man → Ant-Man and the Wasp
  { from: 363088, to: 299534, reason: '퀀텀 렐름 설정이 엔드게임의 시간여행으로 바로 쓰임' }, // Ant-Man and the Wasp → Avengers: Endgame
  { from: 363088, to: 640146, reason: '스콧 랭과 핌 가족의 이야기가 그대로 이어짐' }, // Ant-Man and the Wasp → Ant-Man and the Wasp: Quantumania
  { from: 299537, to: 114472, reason: '탈로스와 스크럴 설정이 처음 등장하는 작품' }, // Captain Marvel → Secret Invasion
  { from: 85271, to: 138501, reason: '아가사 하크니스 캐릭터가 처음 등장하는 작품' }, // WandaVision → Agatha All Along
  { from: 299536, to: 299534, reason: '인피니티 워 바로 다음 이야기 (실질적으로 하나의 이야기)' }, // Avengers: Infinity War → Avengers: Endgame
  { from: 299534, to: 429617, reason: '블립 이후 피터 파커의 이야기가 그대로 이어짐' }, // Avengers: Endgame → Spider-Man: Far From Home
  { from: 315635, to: 429617, reason: '피터 파커의 이야기가 그대로 이어짐' }, // Spider-Man: Homecoming → Spider-Man: Far From Home
  { from: 429617, to: 634649, reason: '정체가 드러난 피터 파커의 이야기가 그대로 이어짐' }, // Spider-Man: Far From Home → Spider-Man: No Way Home
  { from: 634649, to: 969681, reason: '모두의 기억에서 사라진 피터 파커의 이야기가 그대로 이어짐' }, // Spider-Man: No Way Home → Spider-Man: Brand New Day
  { from: 634649, to: 453395, reason: '스트레인지의 멀티버스 스펠이 불러온 균열이 그대로 이어짐' }, // Spider-Man: No Way Home → Doctor Strange in the Multiverse of Madness
  { from: 85271, to: 453395, reason: '완다의 다크홀드·스칼렛 위치 각성이 그대로 이어짐' }, // WandaVision → Doctor Strange in the Multiverse of Madness
  { from: 84958, to: 533535, reason: '모비우스와 TVA가 그대로 등장' }, // Loki → Deadpool & Wolverine
  { from: 88396, to: 822119, reason: '샘 윌슨이 캡틴 아메리카가 되는 서사가 그대로 이어짐' }, // The Falcon and the Winter Soldier → Captain America: Brave New World
  { from: 284052, to: 634649, reason: '스트레인지가 멀티버스 스펠을 거는 작품' }, // Doctor Strange → Spider-Man: No Way Home
  { from: 92782, to: 609681, reason: '카말라 칸이 캡틴 마블·모니카 팀에 합류하는 작품' }, // Ms. Marvel → The Marvels
  { from: 299537, to: 609681, reason: '캐럴 댄버스의 이야기가 그대로 이어짐' }, // Captain Marvel → The Marvels
  { from: 533535, to: 1293690, reason: '울버린이 세이크리드 타임라인에 합류하면서 엑스맨이 MCU에 본격 등장' }, // Deadpool & Wolverine → Untitled X-Men Film
  { from: 617126, to: 1003596, reason: '판타스틱4가 사는 지구(Earth-828)가 메인 타임라인과 충돌하는 설정' }, // The Fantastic 4: First Steps → Avengers: Doomsday
  { from: 1003596, to: 1003598, reason: '둠스데이 바로 다음 이야기 (실질적으로 하나의 이야기)' }, // Avengers: Doomsday → Avengers: Secret Wars
]
