// 내 최고 기록 (MY RANK 탭용). 서버 랭킹을 붙여도 '내 것'은 기기에 따로 들고 있는다.
import type { RunRecord } from '../game/gameEngine';
import { boardFor, type BoardId } from './rankingService';

const KEY = 'tb.my.v1';
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface MyBests {
  [board: string]: number;
}

export function readMyBests(storage: StorageLike = localStorage): MyBests {
  try {
    const data = JSON.parse(storage.getItem(KEY) ?? '{}');
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

/** 기록 반영. 새 최고면 true */
export function recordMyRun(run: RunRecord, storage: StorageLike = localStorage): boolean {
  const bests = readMyBests(storage);
  const board: BoardId = boardFor(run);
  const isBest = run.score > (bests[board] ?? -1);
  if (isBest) {
    bests[board] = run.score;
    try {
      storage.setItem(KEY, JSON.stringify(bests));
    } catch {
      /* 저장 못 해도 게임은 계속 */
    }
  }
  return isBest;
}
