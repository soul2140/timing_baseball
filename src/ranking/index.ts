import { LocalRankingService } from './localRankingService';
import type { RankingService } from './rankingService';

export * from './rankingService';

/**
 * 지금은 localStorage mock만 있다.
 * 서버를 붙일 때: RankingService를 구현한 클래스를 만들고 (submitScore는 서버에서 validateRun 실행)
 * 여기서 환경변수(예: VITE_RANKING_API_URL)를 보고 골라 돌려주면 된다.
 */
export function createRankingService(): RankingService {
  return new LocalRankingService(window.localStorage);
}
