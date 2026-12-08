// 결정적 난수 (오늘의 시드). 같은 날짜 → 같은 시드 → 같은 투구 순서.

/** 문자열 → 32비트 시드 (FNV-1a) */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: 시드 하나로 [0,1) 수열을 만든다 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededRandomForDate(dateKey: string): () => number {
  return mulberry32(hashSeed(`timing-baseball:${dateKey}`));
}

/**
 * 오늘의 시드 날짜 키 (YYYY-MM-DD). 세계 어디서든 같은 날을 보도록 한국 시간(KST) 기준.
 * 서버를 붙이면 서버가 이 값을 정해서 내려주는 게 원칙.
 */
export function todaySeedKey(now: Date = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 3600_000);
  return kst.toISOString().slice(0, 10);
}
