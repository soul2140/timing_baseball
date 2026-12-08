// 옆에서 본 단순한 타석: 땅, 홈플레이트, 타자(포즈 3장 겹쳐 두고 data-pose로만 바꿈), 공.
// 공 위치는 GameScreen이 매 프레임 ref로 직접 옮긴다 (React 렌더 없음).

import { forwardRef, type ReactNode } from 'react';
import { IMG } from './assets';

/**
 * 장면 좌표(장면 폭·높이에 대한 비율). 공이 목표 시간에 정확히 CONTACT에 닿는다.
 * CONTACT = 스윙 그림의 배트 끝 부근 (batter-swing 실측: 가로 0.88, 세로 0.46 지점)
 */
export const SCENE = {
  batter: { left: 0.04, bottom: 0.16, width: 0.46, aspect: 229 / 269 },
  ballSize: 0.085,
  start: { x: 1.08, y: 0.5 },
  contact: { x: 0.04 + 0.46 * 0.88, y: 0 },
};
// 타자 높이 = 폭 × 비율 × (장면 가로/세로 = 4/3)
const batterH = SCENE.batter.width * SCENE.batter.aspect * (4 / 3);
SCENE.contact.y = 1 - SCENE.batter.bottom - batterH + batterH * 0.46;

export const Scene = forwardRef<HTMLDivElement, { children?: ReactNode }>(function Scene(
  { children },
  ref,
) {
  return (
    <div className="scene" ref={ref}>
      <div className="ground" />
      <div className="dirt" />
      <img className="plate" src={IMG.homePlate} alt="" draggable={false} />
      <div className="batter" data-pose="ready">
        <img className="pose pose-ready" src={IMG.batterReady} alt="" draggable={false} />
        <img className="pose pose-swing" src={IMG.batterSwing} alt="" draggable={false} />
        <img className="pose pose-follow" src={IMG.batterFollow} alt="" draggable={false} />
      </div>
      {children}
    </div>
  );
});
