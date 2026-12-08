"""ZIP 원본(assets/original/*.png)을 게임용으로 다듬는다: 빈 여백 잘라내기 + WebP 변환.

    python scripts/optimize_assets.py

결과: src/assets/<같은 이름>.webp  (Vite가 해시 붙여 번들)
필요: Pillow
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "original"
OUT = ROOT / "src" / "assets"

# 게임에서 쓰는 것만 (bat·stadium-icon·batter-followthrough 은 지금 안 씀 → 원본만 보관)
USED = [
    "batter-ready", "batter-swing", "batter-run",
    "baseball", "baseball-fast", "home-plate",
    "home-run", "long-hit", "hit", "foul", "miss",
    "crown", "trophy",
]
PAD = 4          # 잘라낸 뒤 남길 여백(px)
MAX_SIDE = 320   # 화면에서 이보다 크게 쓰지 않음


# 같은 상자로 잘라야 하는 묶음: 타자 포즈끼리 겹쳐 바꿔 끼워도 몸이 안 흔들리게
SHARED_BOX = [["batter-ready", "batter-swing", "batter-run"]]


def bbox(name: str) -> tuple[int, int, int, int]:
    im = Image.open(SRC / f"{name}.png").convert("RGBA")
    return im.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    boxes = {}
    for group in SHARED_BOX:
        bs = [bbox(n) for n in group]
        union = (min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs))
        boxes.update({n: union for n in group})
    for name in USED:
        im = Image.open(SRC / f"{name}.png").convert("RGBA")
        l, t, r, b = boxes.get(name) or bbox(name)
        im = im.crop((max(0, l - PAD), max(0, t - PAD), min(im.width, r + PAD), min(im.height, b + PAD)))
        if max(im.size) > MAX_SIDE:
            im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
        dst = OUT / f"{name}.webp"
        im.save(dst, "WEBP", quality=88, method=6)
        print(f"{name:22s} {im.width:4d}x{im.height:<4d} {dst.stat().st_size // 1024:4d} KB")


if __name__ == "__main__":
    main()
