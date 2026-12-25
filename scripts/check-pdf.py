"""워드가 만든 PDF에서 눈으로 찾던 문제를 찾는다. check-word.mjs가 부른다.
  python scripts/check-pdf.py <폴더>
폴더의 *.pdf와 expect.json({파일 이름: {texts: [있어야 하는 글], typed: 빈칸에 써 본 글자 수}})을 읽어 {파일 이름: [문제, ...]}를 출력한다.
"""
import json
import os
import sys
import unicodedata
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

try:
    import fitz
except ImportError:
    sys.exit("PyMuPDF가 없습니다. pip install pymupdf 를 먼저 실행하세요.")

THIN = 3.2  # 이보다 얇은 사각형은 선으로 본다(pt)
TYPED = "■"  # 빈칸에 써 본 글자


def squash(s):
    return "".join(c for c in unicodedata.normalize("NFKC", s) if not c.isspace() and c not in "\u200b\u00ad")


def torn(q, pages):
    """두 쪽에 걸친 문단. 다음 쪽 맨 위에 표 머리글이 반복되면 글 사이에 끼어 한 덩어리로는 찾지 못한다"""
    for a, b in zip(pages, pages[1:]):
        k = next((k for k in range(len(q) - 1, 0, -1) if q[:k] in a), 0)
        if k and q[k:] in b[: len(q) + 600]:
            return True
    return False


def chars_of(page):
    out = []
    for b in page.get_text("rawdict")["blocks"]:
        for ln in b.get("lines", []):
            for sp in ln["spans"]:
                for c in sp["chars"]:
                    out.append((c["c"], c["origin"][0], c["origin"][1], c["bbox"][0], c["bbox"][2], sp["size"], sp["font"].split("+")[-1].split("-")[0].split(",")[0]))
    return out


def rules_of(page):
    hs, vs = [], []
    for g in page.get_drawings():
        if g["type"] != "f" or not g.get("fill") or min(g["fill"]) > 0.97:
            continue
        for it in g["items"]:
            if it[0] != "re":
                continue
            r = it[1]
            if r.height <= THIN and r.width > r.height * 1.5:
                hs.append((r.x0, r.y0, r.x1, r.y1))
            elif r.width <= THIN and r.height > r.width * 1.5:
                vs.append((r.x0, r.y0, r.x1, r.y1))
            elif r.width <= THIN and r.height <= THIN:
                hs.append((r.x0, r.y0, r.x1, r.y1))  # 선이 만나는 모서리
    return hs, vs


def clipped(page, chars):
    """써 넣은 네모의 잉크 높이가 글자 크기에 못 미치면 잘린 것이다"""
    marks = [c for c in chars if c[0] == TYPED]
    if not marks:
        return []
    z = 4
    pix = page.get_pixmap(matrix=fitz.Matrix(z, z), colorspace=fitz.csGRAY)
    buf, w, h = pix.samples, pix.width, pix.height
    seen = []
    for _, _, oy, x0, x1, size, _ in marks:
        cx, side = int((x0 + x1) / 2 * z), max(0, int((x0 - 0.6) * z))
        top, bot = max(0, int((oy - size) * z)), min(h - 1, int((oy + size * 0.3) * z))
        run = best = 0
        for y in range(top, bot):
            # 진한 바탕에는 흰 글로 써진다. 글자 왼쪽 바탕과 견준다
            inked = cx < w and abs(buf[y * pix.stride + cx] - buf[y * pix.stride + side]) > 90
            run = run + 1 if inked else 0
            best = max(best, run)
        seen.append((best / (size * z), round(x0 * 0.3528), round(oy * 0.3528)))
    # 네모의 크기는 글꼴마다 달라서(맑은 고딕 0.75배, Arial 0.46배) 같은 쪽의 온전한 네모와 견준다
    full = max(r for r, _, _ in seen)
    return [(x, y) for r, x, y in seen if r < 0.35 or r < full * 0.75]


def check(args):
    path, expect = args
    doc = fitz.open(path)
    out, pages, every = [], [], []
    for no, page in enumerate(doc, 1):
        W, H = page.rect.width, page.rect.height
        chars = chars_of(page)
        # 쪽 번호가 두 쪽에 걸친 문단 사이에 끼지 않게 뺀다
        pages.append(squash("".join(c[0] for c in chars if c[2] < H - 48)))
        every += chars
        ink = [c for c in chars if not c[0].isspace() and c[0] not in "_\u00a0"]
        at = lambda c: f"{no}쪽 위에서 {round(c[2] * 0.3528)}mm '{c[0]}'"
        if len(ink) < 8:
            out.append(f"{no}쪽이 비어 있음")
        edge = next((c for c in ink if c[3] < 14 or c[4] > W - 14 or c[2] > H - 14 or c[2] - c[5] < 8), None)
        if edge:
            out.append(f"글이 종이 끝에 붙거나 나감: {at(edge)}")
        if any(g[1] == 0 and g[0] > 32 for s in page.get_texttrace() for g in s["chars"]):
            out.append(f"{no}쪽에 네모로 깨진 글자")

        # 글자끼리 겹침
        grid, hit = {}, None
        for c in ink:
            x0, x1, y1 = c[3], c[4], c[2]
            y0 = y1 - c[5] * 0.7
            for o in {id(o): o for gx in range(int(x0) // 20 - 1, int(x1) // 20 + 2) for gy in range(int(y0) // 20 - 1, int(y1) // 20 + 2) for o in grid.get((gx, gy), [])}.values():
                ox0, ox1, oy1 = o[3], o[4], o[2]
                oy0 = oy1 - o[5] * 0.7
                a = max(0, min(x1, ox1) - max(x0, ox0)) * max(0, min(y1, oy1) - max(y0, oy0))
                if a > 0.3 * min((x1 - x0) * (y1 - y0), (ox1 - ox0) * (oy1 - oy0)) and not (o[0] == c[0] and abs(o[1] - c[1]) < 0.6 and abs(oy1 - y1) < 0.6):
                    hit = hit or (o, c)
            grid.setdefault((int(x0) // 20, int(y1) // 20), []).append(c)
        if hit:
            out.append(f"글자가 겹침: {at(hit[0])}와 '{hit[1][0]}'")

        # 선에 걸린 글자
        hs, vs = rules_of(page)
        for c in ink:
            x0, x1, y1, size = c[3], c[4], c[2], c[5]
            m = (x1 - x0) * 0.25
            if any(x0 + m < (v[0] + v[2]) / 2 < x1 - m and v[1] < y1 - size * 0.35 < v[3] for v in vs):
                out.append(f"글이 세로선에 걸림: {at(c)}")
                break
        for c in ink:
            x0, x1, y1, size = c[3], c[4], c[2], c[5]
            if c[0] not in "-–—=~·.,、。" and any(y1 - size * 0.62 < (r[1] + r[3]) / 2 < y1 - size * 0.06 and r[0] < (x0 + x1) / 2 < r[2] for r in hs):
                out.append(f"글이 가로선에 걸림: {at(c)}")
                break

        # 세로선이 칸 중간에서 끊기면 인쇄할 때 칸마다 굵기가 달라 보인다. 같은 높이에 가로선이 있으면 행이 바뀌는 자리다
        cols = {}
        for v in vs:
            cols.setdefault(round(v[0] * 2), []).append(v)
        broken = thick = None
        for seg in cols.values():
            seg.sort(key=lambda v: v[1])
            for a, b in zip(seg, seg[1:]):
                gap = b[1] - a[3]
                if gap > 4:
                    continue
                # 제목 옆 장식 막대는 가로선과 닿지 않는다. 표의 선만 본다
                if gap > -0.5 and any(r[0] - 1 <= a[0] and r[2] + 1 >= a[2] for r in hs) and not any(r[1] - 0.8 <= a[3] <= r[3] + 0.8 for r in hs):
                    broken = broken or a
                if abs((a[2] - a[0]) - (b[2] - b[0])) > 0.3:
                    thick = thick or a
        if broken:
            out.append(f"세로선이 칸 중간에서 끊김: {no}쪽 위에서 {round(broken[3] * 0.3528)}mm")
        if thick:
            out.append(f"한 세로선의 굵기가 칸마다 다름: {no}쪽 위에서 {round(thick[3] * 0.3528)}mm")

        cut = clipped(page, chars) if expect.get("typed") else []
        if cut:
            out.append(f"빈칸에 쓴 글이 잘리거나 가려짐: {no}쪽 {len(cut)}칸, 첫 칸 왼쪽 {cut[0][0]}mm 위 {cut[0][1]}mm")

    # 빈칸에 써 본 글: 모두 보이고 본문과 글꼴, 크기가 같아야 한다
    marks = [c for c in every if c[0] == TYPED] if expect.get("typed") else []
    if len(marks) < expect.get("typed", 0):
        out.append(f"빈칸에 쓴 글이 잘리거나 가려짐: {expect['typed']}칸 중 {len(marks)}칸만 보임")
    if marks:
        body = Counter((c[6], round(c[5] * 2) / 2) for c in every if c[0] != TYPED and not c[0].isspace())
        fonts = {f for (f, _), n in body.items() if n > 0.1 * sum(body.values())}
        size = body.most_common(1)[0][0][1]
        used = {z for (_, z), n in body.items() if n > 0.05 * sum(body.values())}
        odd = next((m for m in marks if m[6] not in fonts or min(abs(m[5] - u) for u in used) > 1.1), None)
        if odd:
            out.append(f"빈칸에 쓴 글이 문서와 다른 글꼴로 나옴: {odd[6]} {odd[5]:.1f}pt (본문 {size}pt)")

    flat = "".join(pages)
    lost = [e for e in expect.get("texts", []) if squash(e) and squash(e) not in flat and not torn(squash(e), pages)]
    if lost:
        out.append(f"PDF에 없는 글 {len(lost)}개: " + ", ".join(f"'{e[:30]}'" for e in lost[:3]))
    return os.path.basename(path)[:-4], out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    folder = sys.argv[1]
    with open(os.path.join(folder, "expect.json"), encoding="utf-8") as f:
        want = json.load(f)
    jobs = [(os.path.join(folder, n), want.get(n[:-4], {})) for n in sorted(os.listdir(folder)) if n.endswith(".pdf")]
    with ProcessPoolExecutor(max_workers=min(4, max(1, len(jobs)))) as ex:
        print(json.dumps(dict(ex.map(check, jobs)), ensure_ascii=False))
