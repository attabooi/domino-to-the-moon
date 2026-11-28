// 포털 SDK 어댑터. 지금은 전부 아무것도 안 함(no-op). 게임 코드는 이 객체만 호출한다.
// 포털에 올릴 때 이 파일만 바꾼다.
//  - Poki: PokiSDK.gameplayStart() / gameplayStop() / commercialBreak() / rewardedBreak()
//  - CrazyGames: SDK.game.gameplayStart() / gameplayStop() / happytime(), SDK.ad.requestAd('midgame' | 'rewarded')
// 호출 시점 (main.js):
//  - gameplayStart: 플레이 화면에 들어오거나 일시정지·모달에서 돌아올 때
//  - gameplayStop: 일시정지, 빅 크런치 결과(운동량 상점), 복귀 보상 창, 도감, 타이틀
//  - commercialBreak: 빅 크런치 뒤 새 우주를 시작하기 직전 (자연스러운 쉼)
//  - rewardedBreak: 오프라인 수입 ×2 (hasRewarded 가 true 일 때만 버튼 노출)
//  - happytime: 달·지구·태양·은하·우주를 넘어뜨렸을 때, 빅 크런치
// 외부 링크·자체 광고·"더 많은 게임" 버튼 금지 (포털 규정).
const log = [];
export const Platform = {
  name: 'web',
  hasRewarded: false,
  inGameplay: false,
  log, // 테스트용 호출 기록
  async init() {
    log.push('init');
  },
  loadingFinished() {
    log.push('loadingFinished');
  },
  gameplayStart() {
    if (this.inGameplay) return;
    this.inGameplay = true;
    log.push('gameplayStart');
  },
  gameplayStop() {
    if (!this.inGameplay) return;
    this.inGameplay = false;
    log.push('gameplayStop');
  },
  happytime() {
    log.push('happytime');
  },
  // 전면 광고 자리. 끝나면 resolve
  async commercialBreak() {
    log.push('commercialBreak');
  },
  // 보상형 광고 자리. 시청 완료면 true
  async rewardedBreak() {
    log.push('rewardedBreak');
    return false;
  },
};
