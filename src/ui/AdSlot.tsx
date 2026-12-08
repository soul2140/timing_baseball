// 광고 자리. 게임 화면(스윙 영역)·PLAY·PLAY AGAIN 버튼 위에는 절대 두지 않는다.
// VITE_ADS_ENABLED=true  → 애드센스 단위
// false + 개발 서버      → 회색 자리 표시
// false + 운영 빌드      → 아무것도 안 그림

import { useEffect, useRef } from 'react';

const ADS_ENABLED = import.meta.env.VITE_ADS_ENABLED === 'true';
const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT ?? '';

interface Props {
  /** 'start' | 'result' : 어느 화면의 광고인지 (슬롯 ID 선택) */
  placement: 'start' | 'result';
}

const SLOT: Record<Props['placement'], string | undefined> = {
  start: import.meta.env.VITE_ADSENSE_SLOT_START,
  result: import.meta.env.VITE_ADSENSE_SLOT_RESULT,
};

export function AdSlot({ placement }: Props) {
  if (!ADS_ENABLED || !CLIENT) {
    return import.meta.env.DEV ? (
      <div className="ad ad-placeholder" data-testid="ad">AD · {placement}</div>
    ) : null;
  }
  return <AdsenseUnit slot={SLOT[placement] ?? ''} />;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

function loadAdsenseScript() {
  if (document.querySelector('script[data-adsense]')) return;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.dataset.adsense = '1';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
  document.head.appendChild(s);
}

function AdsenseUnit({ slot }: { slot: string }) {
  const pushed = useRef(false);
  useEffect(() => {
    loadAdsenseScript();
    if (pushed.current) return;
    pushed.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      /* 광고 차단기 등 — 게임에는 영향 없음 */
    }
  }, []);
  return (
    <div className="ad">
      <span className="ad-label">광고</span>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={CLIENT}
        data-ad-slot={slot}
        data-ad-format="horizontal"
        data-full-width-responsive="true"
      />
    </div>
  );
}
