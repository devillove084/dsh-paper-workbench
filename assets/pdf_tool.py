#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DSH 论文工作台 · Python 侧 PDF 工具（单文件）。
宿主以子进程调用（python assets/pdf_tool.py <command>，参数走 stdin JSON），
stdout 只写一行 JSON；失败也尽量 exit 0。输入 PDF 只读，依赖标准库 + PyMuPDF。"""
import contextlib, difflib, hashlib, json, math, os, queue, re, statistics, sys, tempfile, threading, time, traceback
from collections import OrderedDict
from pathlib import Path
try:
    import pymupdf as fitz  # PyMuPDF
except Exception:
    try:
        import fitz  # PyMuPDF (legacy fallback)
    except Exception:
        fitz = None

BOLD_MARKS = ("bold", "black", "heavy", "semibold")
NUMERIC_PAGE_RE = re.compile(r"^[\W_]*\d{1,4}[\W_]*$")
CHINESE_PAGE_RE = re.compile(r"^第\s*\d+\s*页(?:\s*[/／]\s*共?\s*\d+\s*页)?$")
ROMAN_PAGE_RE = re.compile(r"^[ivxlcdm]{1,7}$", re.IGNORECASE)
SAMPLE_PDF = Path(r"G:\笔记\LLM知识体系论文\高效微调\Prompt Tuning.pdf")
HEURISTIC_RATIO, MAX_TITLE_LEN, SIZE_TOLERANCE, MAX_LEVELS = 1.12, 120, 0.94, 3
# 中日韩文字与全角标点：行尾断行时直接拼接，不插空格（中文没有词间空格）
CJK_RE = re.compile(r"[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]")
FIGURE_MIN_SIDE = 60.0          # 宽或高小于 60pt 的图按 logo/图标丢弃
FIGURE_MIN_AREA_RATIO = 0.015   # 面积小于页面 1.5% 的图同样丢弃
FIGURE_CAPTION_RE = re.compile(
    r"^(?:图|圖|表|figure|fig\.?|table|algorithm|算法)\s*([0-9]+[a-z]?|[ivxlcdm]+)\b",
    re.IGNORECASE)
_ROMAN_VALUES = {"i": 1, "v": 5, "x": 10, "l": 50, "c": 100, "d": 500, "m": 1000}
# 宽度 ≥ 页宽这个比例的块算「全宽块」（标题/摘要/表格），用来把双栏页面切成带
WIDE_BLOCK_RATIO = 0.6


class ArgsError(Exception):
    """输入/参数错误，统一转成 {"ok":false,"error":...}。"""


def fail(message):
    return {"ok": False, "error": message}


def read_args():
    """读 stdin 的 JSON；读不到 / 非法 / 不是对象都报契约里的固定错误。"""
    try:
        raw = sys.stdin.buffer.read()
    except Exception:
        raw = b""
    for encoding in ("utf-8-sig", "gbk"):  # 兼容个别本地终端重定向出来的 GBK
        try:
            args = json.loads(raw.decode(encoding))
        except (UnicodeDecodeError, ValueError):
            continue
        if isinstance(args, dict):
            return args
    raise ArgsError("参数不是合法 JSON")


_DOC_CACHE_MAX = 8
_DOC_CACHE_MAX_BYTES = 64 * 1024 * 1024  # 单文件超过 64MB 不进内存 LRU，避免大扫描书占满内存或锁文件
_DOC_CACHE = OrderedDict()  # (realpath, mtime_ns, size, blake2b_16) -> fitz.Document
_WORKER_MODE = False


def _close_doc_quietly(doc):
    if doc is None:
        return
    try:
        if not getattr(doc, "is_closed", False):
            doc.close()
    except Exception:
        pass


def _close_doc_cache():
    while _DOC_CACHE:
        _, doc = _DOC_CACHE.popitem(last=False)
        _close_doc_quietly(doc)


def _evict_cached_path(path_like):
    if not _DOC_CACHE or not path_like:
        return
    try:
        real = os.path.realpath(str(Path(path_like).expanduser()))
    except Exception:
        return
    stale = [key for key in list(_DOC_CACHE.keys()) if key[0] == real]
    for key in stale:
        _close_doc_quietly(_DOC_CACHE.pop(key, None))


def open_doc(args):
    """只读打开 PDF；需要口令的加密文档按契约报错。"""
    if fitz is None:
        raise ArgsError("缺少 PyMuPDF(fitz)，请先安装：python -m pip install PyMuPDF")
    raw = args.get("path")
    path = Path(raw).expanduser() if isinstance(raw, str) and raw.strip() else None
    if path is None:
        raise ArgsError("缺少 path 参数")
    if not path.is_file():
        raise ArgsError(f"文件不存在：{path}")
    try:
        doc = fitz.open(str(path))
    except Exception as exc:
        raise ArgsError(f"打开 PDF 失败：{exc}") from exc
    if getattr(doc, "needs_pass", False):
        doc.close()
        raise ArgsError("PDF 已加密，无法读取")
    return doc


@contextlib.contextmanager
def use_doc(args, *, writable=False):
    """常驻 worker 模式下按 (realpath, mtime_ns, size) 复用只读 Document（LRU<=8）。

    缓存文档经内存 stream 打开，立即释放 OS 文件句柄，避免 Windows 下删除/替换 PDF 触发 EBUSY。
    """
    if writable or not _WORKER_MODE:
        doc = open_doc(args)
        try:
            yield doc
        finally:
            _close_doc_quietly(doc)
        return
    if fitz is None:
        raise ArgsError("缺少 PyMuPDF(fitz)，请先安装：python -m pip install PyMuPDF")
    raw = args.get("path")
    path = Path(raw).expanduser() if isinstance(raw, str) and raw.strip() else None
    if path is None:
        raise ArgsError("缺少 path 参数")
    if not path.is_file():
        _evict_cached_path(path)
        raise ArgsError(f"文件不存在：{path}")
    try:
        st = path.stat()
        real = os.path.realpath(str(path))
    except OSError as exc:
        raise ArgsError(f"打开 PDF 失败：{exc}") from exc
    if st.st_size > _DOC_CACHE_MAX_BYTES:
        doc = open_doc(args)
        try:
            yield doc
        finally:
            _close_doc_quietly(doc)
        return
    try:
        data = path.read_bytes()
    except OSError as exc:
        raise ArgsError(f"打开 PDF 失败：{exc}") from exc
    digest = hashlib.blake2b(data, digest_size=16).digest()
    key = (real, st.st_mtime_ns, st.st_size, digest)
    doc = _DOC_CACHE.get(key)
    if doc is not None and not getattr(doc, "is_closed", False):
        _DOC_CACHE.move_to_end(key)
    else:
        if doc is not None:
            _DOC_CACHE.pop(key, None)
        _evict_cached_path(real)
        try:
            doc = fitz.open(stream=data, filetype="pdf")
        except Exception as exc:
            raise ArgsError(f"打开 PDF 失败：{exc}") from exc
        if getattr(doc, "needs_pass", False):
            _close_doc_quietly(doc)
            raise ArgsError("PDF 已加密，无法读取")
        while len(_DOC_CACHE) >= _DOC_CACHE_MAX:
            _, evicted = _DOC_CACHE.popitem(last=False)
            _close_doc_quietly(evicted)
        _DOC_CACHE[key] = doc
    try:
        yield doc
    except Exception:
        if getattr(doc, "is_closed", False):
            _DOC_CACHE.pop(key, None)
        raise


def _join_lines(lines):
    """把同一块里的多行拼成一段。

    PDF 在行尾断词，用空格硬拼会得到 `text- only` / `lin- guistic` 这种夹空格的写法。
    行尾是连字符时去掉空格、保留连字符：`text-only` 正好是对的，`lin-guistic` 虽然还
    差一个字母，但一眼还能认出是 linguistic（去掉连字符会得到 `textonly`，更糟）。
    """
    out = ""
    for line in lines:
        if not out:
            out = line
            continue
        if out.endswith("-") and re.match(r"[A-Za-z0-9]", line):
            out = out + line
        elif CJK_RE.match(out[-1]) and CJK_RE.match(line[0]):
            out = out + line           # 中文换行不插空格（"本文\n提出" -> "本文提出"）
        else:
            out = out + " " + line
    return out


_TEX_CONTROL_MAP = {
    0x10: "(", 0x11: ")", 0x12: "(", 0x13: ")",
    0x14: "[", 0x15: "]", 0x16: "⌊", 0x17: "⌋",
    0x18: "⌈", 0x19: "⌉", 0x1A: "{", 0x1B: "}",
}
_TEX_EX_LOW_MAP = {
    0x00: "(", 0x01: ")", 0x02: "[", 0x03: "]",
    0x04: "⌊", 0x05: "⌋", 0x06: "⌈", 0x07: "⌉",
    0x08: "{", 0x09: "}", 0x0C: "|",
}
_TEX_EX_FONTS = ("txexs", "cmex", "euex", "lmex", "mathex")
_CTRL_STRIP_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def _sanitize_span_text(raw, font=""):
    """清理 span 文本中的控制字符：TeX 数学扩展字体的括号槽位还原为对应符号。"""
    text = str(raw or "").replace("\u00a0", " ")
    if not text:
        return ""
    lowered = str(font or "").lower()
    is_tex_ex = any(mark in lowered for mark in _TEX_EX_FONTS)
    is_dingbats = "dingbat" in lowered
    if any(ord(ch) < 32 and ch not in "\t\r\n" for ch in text):
        chars = []
        for ch in text:
            code = ord(ch)
            if code < 32 and ch not in "\t\r\n":
                if is_tex_ex and code in _TEX_EX_LOW_MAP:
                    chars.append(_TEX_EX_LOW_MAP[code])
                elif not is_dingbats and code in _TEX_CONTROL_MAP:
                    chars.append(_TEX_CONTROL_MAP[code])
                else:
                    continue
            else:
                chars.append(ch)
        text = "".join(chars)
    return _CTRL_STRIP_RE.sub("", text)


def _join_spans(spans):
    """按水平坐标间隙拼接一行内的 spans，修掉数学斜体/正文字体切换丢空格。"""
    pieces = []
    char_sizes = []
    bold = False
    prev_x1 = None
    prev_size = 0.0
    prev_tail = ""
    pending_space = False
    for span in spans or []:
        font = str(span.get("font") or "").lower()
        size = float(span.get("size") or 0)
        raw = _sanitize_span_text(span.get("text") or "", font)
        if not raw.strip():
            if raw and pieces:
                pending_space = True
            continue
        bbox = span.get("bbox")
        has_box = isinstance(bbox, (list, tuple)) and len(bbox) == 4
        x0 = float(bbox[0]) if has_box else None
        x1 = float(bbox[2]) if has_box else None
        if pieces:
            lead = raw[0]
            tail = prev_tail
            need_space = pending_space
            if not need_space and not tail.isspace() and not lead.isspace() and not tail.endswith("-"):
                if prev_x1 is not None and x0 is not None:
                    ref_size = max(prev_size, size, 8.0)
                    gap = x0 - prev_x1
                    if gap >= max(1.6, ref_size * 0.16) and not (CJK_RE.match(tail) and CJK_RE.match(lead)):
                        need_space = True
            if need_space and not (pieces[-1] and pieces[-1][-1].isspace()) and not lead.isspace():
                pieces.append(" ")
        pieces.append(raw)
        pending_space = raw[-1].isspace()
        prev_tail = raw.rstrip()[-1:] if raw.strip() else ""
        if x1 is not None:
            prev_x1 = x1
        prev_size = size
        bold = bold or any(mark in font for mark in BOLD_MARKS)
        if size > 0:                    # 按字符数重复字号，中位数才是字符中位数
            char_sizes.extend([size] * len(raw.strip()))
    text = re.sub(r"\s+", " ", "".join(pieces)).strip()
    return text, char_sizes, bold


def _block_record(block):
    """把 get_text("dict") 的一个文本块压成契约行；空块/纯装饰块返回 None。"""
    if block.get("type", 0) != 0:
        return None
    lines, char_sizes, bold = [], [], False
    for line in block.get("lines") or []:
        text, line_sizes, line_bold = _join_spans(line.get("spans") or [])
        bold = bold or line_bold
        char_sizes.extend(line_sizes)
        if text:
            lines.append(text)
    text = _join_lines(lines).strip()       # 行与行之间用空格拼成一段（行尾断词先合上）
    if not text or not any(ch.isalnum() for ch in text):  # 后者：纯线条/符号装饰块
        return None
    x, y, x2, y2 = (round(float(v), 2) for v in block.get("bbox") or (0, 0, 0, 0))
    size = round(statistics.median(char_sizes), 2) if char_sizes else 0.0
    return {"x": x, "y": y, "x2": x2, "y2": y2, "size": size,
            "bold": bold, "text": text}


def _roman_to_int(token):
    """图注里的罗马数字（Figure IV）转阿拉伯数字；非法返回 None。"""
    total, previous = 0, 0
    for char in reversed(str(token).lower()):
        value = _ROMAN_VALUES.get(char)
        if value is None:
            return None
        if value < previous:
            total -= value
        else:
            total += value
            previous = value
    return total or None


def _figure_label(text):
    """'图 3' / 'Figure IV' / 'Fig. 3: …' → 3 / 4 / 3；不是图注行返回 None。"""
    match = FIGURE_CAPTION_RE.match(text)
    if not match:
        return None
    token = match.group(1)
    return int(token) if token.isdigit() else _roman_to_int(token)


def _text_lines(page):
    """取该页所有文本行 [(文本, bbox)]；图注匹配只需要行级数据。"""
    lines = []
    for block in page.get_text("dict").get("blocks") or []:
        if block.get("type", 0) != 0:
            continue
        for line in block.get("lines") or []:
            text = " ".join(str(span.get("text") or "")
                            for span in line.get("spans") or []).strip()
            text = re.sub(r"\s+", " ", text)
            if text:
                lines.append((text, fitz.Rect(line.get("bbox") or (0, 0, 0, 0))))
    return lines


def _rect_gap(first, second):
    """两个矩形的最近距离平方；相交时为 0。"""
    dx = max(0.0, max(first.x0 - second.x1, second.x0 - first.x1))
    dy = max(0.0, max(first.y0 - second.y1, second.y0 - first.y1))
    return dx * dx + dy * dy



# ---------------------------------------------------------------- 版面辅助

CAPTION_START_RE = re.compile(
    r"^(?:图|圖|表|figure|fig\.?|table|algorithm|算法)\s*([0-9]+[a-z]?|[ivxlcdm]+)\b", re.IGNORECASE)
BULLET_RE = re.compile(r"^(?:[•●▪▸►◦‣·\-–—*]\s+|\d{1,2}[.)]\s+|\([a-z0-9]{1,3}\)\s+)", re.IGNORECASE)
SENTENCE_END = (".", "!", "?", ":", "。", "！", "？", "：", ";", "；")


def _clean_inline(text):
    """压掉行内多余空白，全角空格留一个普通空格。"""
    return re.sub(r"\s+", " ", str(text or "").replace("\u00a0", " ")).strip()


def _native_size(page):
    """页面在 PDF 原生（未旋转）坐标系里的宽高。"""
    rect = page.rect
    if getattr(page, "rotation", 0) in (90, 270):
        return float(rect.height), float(rect.width)
    return float(rect.width), float(rect.height)


def _page_matrix(page):
    """旋转页的坐标变换：get_text 给的是未旋转坐标，渲染/裁剪用的是旋转后坐标。"""
    return page.rotation_matrix if getattr(page, "rotation", 0) else None


def _line_records(block):
    """把一个文本块的每一行拆成 {text, rect, size, bold}（PDF 原生坐标，未旋转）。"""
    out = []
    for line in block.get("lines") or []:
        text, char_sizes, bold = _join_spans(line.get("spans") or [])
        text = _clean_inline(text)
        if not text:
            continue
        rect = fitz.Rect(line.get("bbox") or (0, 0, 0, 0))
        record = {
            "text": text,
            "rect": rect,
            "size": round(statistics.median(char_sizes), 2) if char_sizes else 0.0,
            "bold": bold,
            "_sizes": char_sizes,
        }
        if out:
            prev = out[-1]
            min_h = max(1.0, min(prev["rect"].height, rect.height))
            overlap_y = min(prev["rect"].y1, rect.y1) - max(prev["rect"].y0, rect.y0)
            max_size = max(prev["size"], record["size"], 8.0)
            horiz_gap = rect.x0 - prev["rect"].x1
            # 同一视觉基线被 PyMuPDF 拆成多个 line（加粗段首词组、行内下标/大括号片段）：合回一行，
            # 否则 _split_paragraphs 会误把右侧行首 x0 当新段缩进，造成段内倒序。
            if (overlap_y / min_h >= 0.45
                    and horiz_gap >= -6.0
                    and rect.x0 >= prev["rect"].x0 - 2.0
                    and horiz_gap <= max_size * 1.2
                    and not (re.fullmatch(r"[-+]?\d+(?:\.\d+)?%?", prev["text"])
                             and re.fullmatch(r"[-+]?\d+(?:\.\d+)?%?", record["text"]))):
                sep = " " if horiz_gap >= max(1.6, max_size * 0.16) and not prev["text"].endswith("-") else ""
                prev["text"] = _clean_inline(prev["text"] + sep + record["text"])
                prev["rect"] |= rect
                prev["_sizes"].extend(char_sizes)
                prev["size"] = round(statistics.median(prev["_sizes"]), 2) if prev["_sizes"] else 0.0
                prev["bold"] = prev["bold"] and record["bold"]
                continue
        out.append(record)
    for item in out:
        item.pop("_sizes", None)
    return out


def _page_body_size(info, fallback):
    """该页自己的正文字号：附录/参考文献页往往比正文小一档，用全篇字号会把它们全判成脚注。"""
    chars = []
    for line in info["lines"]:
        size = line["size"]
        if 3.0 <= size <= 40.0 and len(line["text"]) >= 20:
            chars.extend([size] * len(line["text"]))
    size = round(statistics.median(chars), 2) if chars else 0.0
    return size or fallback


def _doc_body_size(pages):
    """全篇正文字号：按字符数投票的中位数（跨页统计，避免被某一页的表格带偏）。"""
    chars = []
    for page in pages:
        for line in page["lines"]:
            size = line["size"]
            if 3.0 <= size <= 40.0 and len(line["text"]) >= 20:
                chars.extend([size] * len(line["text"]))
    return round(statistics.median(chars), 2) if chars else 10.0


def _caption_lines(page):
    """行首是「图 N / Figure N / Table N」的图注行。"""
    found = []
    for line in page["lines"]:
        if not _is_caption_line(line["text"]):
            continue
        lowered = line["text"][:8].lower().lstrip()
        kind = "table" if lowered.startswith(("table", "表")) else "figure"
        found.append({"line": line, "label": _figure_label(line["text"]), "kind": kind})
    return found


def _drawing_clusters(page):
    """矢量图区域：PyMuPDF 的 cluster_drawings() 把相邻绘图合成矩形。

    页眉那条分隔横线也会被合成一个又扁又宽的簇，留着它会让裁出来的图上多一条页眉：
    宽度接近整页、高度不到 8pt 的细条直接丢掉。
    """
    try:
        clusters = [fitz.Rect(rect) for rect in page.cluster_drawings()]
    except Exception:
        return []
    width = _native_size(page)[0]
    kept = []
    for rect in clusters:
        if rect.height < 3 or rect.width < 3:
            continue
        if rect.height < 8 and rect.width > width * 0.6:
            continue
        kept.append(rect)
    return kept


def _image_boxes(page):
    """页面上的位图 bbox（PDF 原生未旋转坐标系），已过滤图标。"""
    boxes = []
    try:
        infos = page.get_image_info() or []
    except Exception:
        return boxes
    page_area = max(1.0, float(page.rect.width) * float(page.rect.height))
    native = fitz.Rect(0, 0, _native_size(page)[0], _native_size(page)[1])
    for info in infos:
        try:
            rect = fitz.Rect(info.get("bbox")) & native
        except Exception:
            continue
        if rect.width < FIGURE_MIN_SIDE or rect.height < FIGURE_MIN_SIDE:
            continue
        if rect.width * rect.height / page_area < FIGURE_MIN_AREA_RATIO:
            continue
        boxes.append(rect)
    return boxes


def _merge_rects(rects):
    """把相交/相邻的矩形并成一块（图里常有好几个绘图簇）。"""
    out = []
    for rect in rects:
        merged = fitz.Rect(rect)
        rest = []
        for other in out:
            if (merged & other).get_area() > 0 or _rect_touch(merged, other, 8.0):
                merged |= other
            else:
                rest.append(other)
        rest.append(merged)
        out = rest
    return out


def _rect_touch(first, second, gap):
    dx = max(0.0, max(first.x0 - second.x1, second.x0 - first.x1))
    dy = max(0.0, max(first.y0 - second.y1, second.y0 - first.y1))
    return dx <= gap and dy <= gap


def _page_info(page):
    """把一页压成后面各步都要用的小结构（文本行 + 配图区域）。"""
    rect = page.rect
    rotated = getattr(page, "rotation", 0) in (90, 270)
    native_w, native_h = (float(rect.height), float(rect.width)) if rotated else (float(rect.width), float(rect.height))
    return {
        "page": page,
        "h": float(page.rect.height),
        "wn": native_w,
        "hn": native_h,
        "matrix": _page_matrix(page),
        "lines": [line for block in (page.get_text("dict").get("blocks") or [])
                  if block.get("type", 0) == 0
                  for line in _line_records(block)],
    }


def _figure_regions(info, body_size=0.0, repeated=None):
    """本页的配图区域：图注上/下方那一整条「没有正文」的带子。

    只看绘图簇不够：图里的文字标签（"SRAM: 19 TB/s"、"Outer Loop"…）往往落在簇与簇之间，
    按簇判定会漏掉它们、于是被当成正文段落塞进对照视图（真机上就是这么坏的）。
    这里改为：以图注为界，往上/往下找到最近的正文行，中间那块就是图。
    返回 [{rect, caption, label, kind}]。
    """
    page = info["page"]
    lines = info["lines"]
    height = info.get("hn") or info["h"] or float(page.rect.height)
    width = info.get("wn") or float(page.rect.width)
    captions = _caption_lines(info)
    if not captions:
        return []
    # 找「最近的正文行」时要用真·正文字号：图里的坐标轴标签往往只小一档（8.9 vs 10.8），
    # 用 0.82 会把它们当成正文，于是带子被切得只剩几 pt，整张图落空（RETRO 第 29 页 Figure 7）。
    threshold = (body_size or 10.0) * 0.95
    margin = height * 0.06
    skip = repeated or set()
    clusters = list(_drawing_clusters(page)) + _image_boxes(page)
    # 排掉覆盖几乎整页的装饰背景/边框，避免把整页正文都误判为「图内文字」。
    graphic_clusters = [c for c in clusters if not (c.width > width * 0.92 and c.height > height * 0.85)]

    def _inside_graphic(rect):
        area = max(1.0, rect.get_area())
        for cluster in graphic_clusters:
            inter = rect & cluster
            if not inter.is_empty and inter.get_area() / area >= 0.5:
                return True
        return False

    body_lines = [line for line in lines
                  if (line["size"] or 0) >= threshold and not _is_caption_line(line["text"])
                  and _repeat_key(line["text"]) not in skip
                  and not _inside_graphic(line["rect"])
                  and line["rect"].y0 > margin and line["rect"].y1 < height - margin]
    mid = width * 0.5
    tol = min(8.0, width * 0.015)

    def _on_side(rect, side):
        cx = (rect.x0 + rect.x1) * 0.5
        if side == "left":
            return rect.x1 <= mid + tol and cx < mid
        return rect.x0 >= mid - tol and cx > mid

    has_left_col = (
        any(_on_side(item["rect"], "left") and item["rect"].width >= width * 0.15 for item in body_lines)
        or any(_on_side(item["line"]["rect"], "left") for item in captions)
    )
    has_right_col = (
        any(_on_side(item["rect"], "right") and item["rect"].width >= width * 0.15 for item in body_lines)
        or any(_on_side(item["line"]["rect"], "right") for item in captions)
    )

    def band_ink(y0, y1, exclude_side=None):
        if y1 - y0 < 36:
            return []
        found = [rect for rect in clusters
                 if rect.y0 < y1 and rect.y1 > y0
                 and not (exclude_side and _on_side(rect, exclude_side))]
        # 只算「图里的字」：正文大小的行除非本身落在绘图/图片簇内（如架构图里的省略号/大号标号），
        # 否则多半是页眉/页脚，把它算进 ink 会让裁出来的图顶上多一条页眉。
        found += [item["rect"] for item in lines
                  if item["rect"].y0 < y1 and item["rect"].y1 > y0
                  and not (exclude_side and _on_side(item["rect"], exclude_side))
                  and not _is_caption_line(item["text"])
                  and _repeat_key(item["text"]) not in skip
                  and ((item["size"] or 0) < threshold or _inside_graphic(item["rect"]))]
        return found

    regions = []
    for caption in captions:
        line = caption["line"]
        cap_rect = line["rect"]
        col = None
        if cap_rect.width < width * 0.52:
            if _on_side(cap_rect, "left") and has_right_col:
                col = "left"
            elif _on_side(cap_rect, "right") and has_left_col:
                col = "right"
        other = "right" if col == "left" else "left" if col == "right" else None
        col_body = [item for item in body_lines if not _on_side(item["rect"], other)] if other else body_lines
        above = [item for item in col_body if item["rect"].y1 <= cap_rect.y0 + 1]
        bottom = max((item["rect"].y1 for item in above), default=height * 0.05) + 3
        below = [item for item in col_body if item["rect"].y0 >= cap_rect.y1 - 1]
        top2 = cap_rect.y1 + 3
        bottom2 = min((item["rect"].y0 for item in below), default=height * 0.95) - 3
        # 图注可能在图下方（图在上）、也可能在表格上方（表在下）：两条带都试，取真有东西的那条。
        # 只看「上方带」会让页顶的大表整页丢区域（Table 14 就是把 173 个单元格塞成了 footnote）。
        candidates = []
        for y0, y1 in ((bottom, cap_rect.y0 - 3), (top2, bottom2)):
            inside = band_ink(y0, y1, exclude_side=other)
            if not inside:
                continue
            ink_area = sum(max(1.0, rect.get_area()) for rect in inside)
            candidates.append((ink_area, y1 - y0, y0, y1, inside))
        if not candidates:
            continue
        candidates.sort(key=lambda item: (-item[0], -item[1]))
        _area, _tall, y0, y1, inside = candidates[0]
        ink = fitz.Rect(inside[0])
        for rect in inside[1:]:
            ink |= rect
        ink.y0 = max(y0, ink.y0 - 4)
        ink.y1 = min(y1, ink.y1 + 4)
        left = max(24.0, ink.x0 - 12)
        right = min(width - 24, ink.x1 + 12)
        if col == "left" and ink.x1 <= mid + tol:
            right = min(right, max(ink.x1, mid))
        elif col == "right" and ink.x0 >= mid - tol:
            left = max(left, min(ink.x0, mid))
        rect = fitz.Rect(left, ink.y0, right, ink.y1) & fitz.Rect(0, 0, width, height)
        if rect.width < 60 or rect.height < 24:
            continue
        regions.append({"rect": _to_rendered(info, rect), "caption": line["text"],
                        "label": caption["label"], "kind": caption["kind"]})
    return regions


def _table_regions(info, body_size=0.0, repeated=None):
    """整页/半页的表格：一簇字号明显小于正文、列很多的紧密行。

    这类内容按正文段落输出会变成几百个「单元格就是一段」的垃圾（RETRO 的 Table 14 就是这样：
    173 个 8.5pt 单元格被当成 173 段落）。这里按「小字密簇」整体框出来，交给配图管线裁成一张图。
    """
    page = info["page"]
    height = info.get("hn") or info["h"] or float(page.rect.height)
    width = info.get("wn") or float(page.rect.width)
    threshold = (body_size or 10.0) * 0.95
    margin = height * 0.05
    skip = repeated or set()
    small = [line for line in info["lines"]
             if len(line["text"]) >= 1 and (line["size"] or 0) < threshold
             and not _is_caption_line(line["text"]) and _repeat_key(line["text"]) not in skip
             and line["rect"].y0 > margin and line["rect"].y1 < height - margin]
    small.sort(key=lambda line: (line["rect"].y0, line["rect"].x0))
    groups, current = [], []
    for line in small:
        if current and line["rect"].y0 - current[-1]["rect"].y1 > max(2.0, (line["size"] or 8.0) * 1.1):
            groups.append(current)
            current = []
        current.append(line)
    if current:
        groups.append(current)
    captions = _caption_lines(info)
    regions = []
    for group in groups:
        if len(group) < 8:
            continue
        rect = fitz.Rect(group[0]["rect"])
        for line in group[1:]:
            rect |= line["rect"]
        if rect.height < 40 or rect.width < width * 0.45:
            continue
        columns = len({round(line["rect"].x0 / 6.0) for line in group})
        if columns < 3:
            continue
        caption, label, kind = None, None, "table"
        if captions:
            best = min(captions, key=lambda item: _rect_gap(rect, item["line"]["rect"]))
            if _rect_gap(rect, best["line"]["rect"]) <= 72:
                caption, label, kind = best["line"]["text"], best["label"], best["kind"]
                cap_rect = best["line"]["rect"]
                # 别把图注本身裁进图里：前端会在图下面单独显示图注，裁进去就会出现两遍。
                if cap_rect.y1 <= rect.y0:
                    rect = fitz.Rect(rect.x0, max(rect.y0, cap_rect.y1 + 2), rect.x1, rect.y1)
                elif cap_rect.y0 >= rect.y1:
                    rect = fitz.Rect(rect.x0, rect.y0, rect.x1, min(rect.y1, cap_rect.y0 - 2))
        if caption is None and statistics.median(line["rect"].width for line in group) >= width * 0.30:
            continue
        rect = fitz.Rect(max(24.0, rect.x0 - 10), max(12.0, rect.y0 - 4),
                         min(width - 20, rect.x1 + 10), min(height - 12, rect.y1 + 4)) & fitz.Rect(0, 0, width, height)
        regions.append({"rect": _to_rendered(info, rect), "caption": caption,
                        "label": label, "kind": kind})
    return regions


def _to_rendered(info, rect):
    """未旋转坐标 → 渲染坐标系（旋转页 bbox 必须换过来，render clip 才裁得对）。"""
    matrix = info.get("matrix")
    page = info["page"]
    if matrix is None:
        return fitz.Rect(rect) & page.rect
    return (fitz.Rect(rect) * matrix) & page.rect


def _to_native(page, rect):
    """渲染坐标 → 未旋转坐标（对齐 get_text/get_textbox 的坐标系）。"""
    value = fitz.Rect(rect)
    if getattr(page, "rotation", 0):
        value = value * page.derotation_matrix
    # 收口要用原生页框：page.rect 在旋转页是显示尺寸，会把原生 x 超出显示宽的那条带裁空
    width, height = _native_size(page)
    return value & fitz.Rect(0, 0, width, height)


def _inside(rect, regions, ratio=0.55):
    """rect 是否大部分落在某个配图区域里。"""
    area = max(1.0, rect.get_area())
    for region in regions:
        covered = (rect & region["rect"]).get_area()
        if covered / area >= ratio:
            return True
    return False


CJK_HEAD_RE = re.compile(r"[\u3400-\u9fff\uff00-\uffef]")
CAPTION_SEP_RE = re.compile(r"^\s*(?:[|:：.—–\-)\]}」』]|$)")


def _is_caption_line(text):
    """像图注的行：以 Figure/Fig./Table/图/表/算法 开头，且标签后面接分隔符而不是一句话。

    「Fig. 4 shows the relative improvement …」「Algorithm 1 and in Fig. 2. We next …」这类
    正文句首也会命中前缀，一旦当成图注就会凭空造出一个配图区域、把下面的正文吞掉。
    """
    match = CAPTION_START_RE.match(text)
    if not match:
        return False
    rest = text[match.end():]
    if not rest.strip():
        return True
    if CAPTION_SEP_RE.match(rest):
        return True
    head = rest.lstrip()
    return bool(head) and (head[0].isupper() or head[0].isdigit() or CJK_HEAD_RE.match(head))


DATE_RE = re.compile(r"^(?:[A-Z][a-z]+ \d{1,2}, \d{4}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2} [A-Z][a-z]+ \d{4})$")


def _looks_like_title(text, numbered=False):
    """像标题的短行：不句末标点、不是列表项、不是作者/单位行、不是邮箱/URL、不是日期。"""
    if len(text) > MAX_TITLE_LEN or text.endswith(SENTENCE_END):
        return False
    if DATE_RE.match(text) or "@" in text or "http" in text.lower():
        return False
    if not numbered and BULLET_RE.match(text):
        return False
    if "†" in text or "‡" in text:
        return False
    if text.count(",") >= 3:          # "Tri Dao†, Daniel Y. Fu†, Stefano Ermon†, …"
        return False
    return True


def _paragraph_kind(text, size, body_size, rect, page_h, bold=False):
    if _is_caption_line(text):
        return "caption"
    in_footnote_zone = bool(page_h and rect and rect.y0 >= page_h * 0.68)
    footnote_lead = bool(re.match(r"^(?:\d{1,2}|[*†‡§])\s*[A-Za-z\u4e00-\u9fff]", text))
    if size and body_size and size < body_size * 0.82 and (in_footnote_zone or footnote_lead):
        return "footnote"
    # 小节标题在不少论文里和正文同字号，只是加粗（subsection* 之类）；这种一定带编号，
    # 或者整行就是编号（"2.1"，标题在同一个块的下一段/下一块里）。
    big = bool(size and body_size and size >= body_size * 1.12)
    numbered = bool(re.match(r"^\d+(?:\.\d+)*\.?$", text)) or bool(re.match(r"^\d+(?:\.\d+)*\.?\s+\S", text))
    if _looks_like_title(text, numbered) and (big or (bold and numbered)):
        return "heading"
    if BULLET_RE.match(text):
        return "list"
    return "body"


def _split_paragraphs(lines, body_size):
    """把一个块的行按「段间距 / 缩进 / 字号跳变 / 列表符号」切成真正的段落。"""
    groups, current = [], []
    for line in lines:
        if not current:
            current = [line]
            continue
        prev = current[-1]
        size = max(line["size"], prev["size"], body_size or 10.0, 1.0)
        gap = line["rect"].y0 - prev["rect"].y1
        indent = line["rect"].x0 - prev["rect"].x0
        # 只在字号变大时切段：行内公式/上下标的字号会比正文小，那不是新段落
        size_jump = (line["size"] or 0) > (prev["size"] or 0) * 1.15 + 0.3
        bullet_start = bool(BULLET_RE.match(line["text"])) or _is_caption_line(line["text"])
        # 段间距：正常的行距约 0.1~0.35×字号，超过 0.55×字号基本是新段落
        # 段首缩进是 LaTeX 最可靠的段落信号（行距常常一样）：缩进约 1.5em，
        # 判定阈值取 1.1 倍字号，正文里的两端对齐抖动只有 1pt 左右。
        new_para = (
            gap > size * 0.55
            or size_jump
            or indent > size * 1.1
            or bullet_start
            or (prev["text"].endswith(SENTENCE_END) and gap > size * 0.32)
        )
        if new_para and current:
            groups.append(current)
            current = [line]
        else:
            current.append(line)
    if current:
        groups.append(current)
    return groups


def _repeat_key(text):
    return re.sub(r"\d+", "#", text.lower()).strip()


def _repeated_keys(pages, page_h_default):
    """跨页重复出现的短行（页眉/页脚/期刊名）：返回需要丢弃的规范化文本集合。"""
    counts = {}
    total = max(1, len(pages))
    for page in pages:
        height = page.get("hn") or page["h"] or page_h_default
        seen = set()
        for line in page["lines"]:
            y_center = (line["rect"].y0 + line["rect"].y1) / 2
            if 0.10 * height < y_center < 0.92 * height:
                continue
            key = re.sub(r"\d+", "#", line["text"].lower()).strip()
            if len(key) < 6 or key in seen:
                continue
            seen.add(key)
            counts[key] = counts.get(key, 0) + 1
    threshold = max(3, int(total * 0.25))
    return {key for key, count in counts.items() if count >= threshold}


def _drop_header_footer(line, repeated, height, body_size):
    """页眉/页脚/页码：跨页重复的短行、页面最上/最下且字号小于正文的行、页码样式行。"""
    text = line["text"]
    # arXiv/DOI 水印（首页右上，字号往往比标题还大，不能当标题）
    if re.match(r"^(?:arxiv|doi|https?://|www\.)", text, re.IGNORECASE):
        return True
    y_center = (line["rect"].y0 + line["rect"].y1) / 2
    key = re.sub(r"\d+", "#", text.lower()).strip()
    if key in repeated:
        return True
    numeric = bool(NUMERIC_PAGE_RE.match(text) or CHINESE_PAGE_RE.match(text) or ROMAN_PAGE_RE.match(text))
    small = not body_size or line["size"] < body_size * 0.95
    if numeric and (y_center < 0.12 * height or y_center > 0.88 * height):
        return True
    if small and len(text) <= 120 and (y_center < 0.08 * height or y_center > 0.92 * height):
        return True
    return False


def cmd_figures(args):
    """抽取配图区域：位图 bbox + 图注相邻的矢量绘图簇（Figure 2 这类矢量图也能裁出来）。

    返回的 {x,y,x2,y2} 是 PDF 坐标（渲染坐标系），figurePath 直接用它 render clip。
    caption 取图注首行，label 规范化成阿拉伯数字。
    """
    with use_doc(args) as doc:
        figures = []
        infos = [_page_info(doc.load_page(index)) for index in range(int(doc.page_count))]
        body_size = _doc_body_size(infos)
        repeated = _repeated_keys(infos, 842.0)
        for index, info in enumerate(infos):
            page = info["page"]
            page_h = float(page.rect.height)
            regions = (_figure_regions(info, body_size, repeated)
                       + _table_regions(info, body_size, repeated))
            # 没有图注的位图（照片、示意图、整页扫描）也要算：旧版按 get_image_info 出，
            # 只认图注会让它们从列表里消失。已被现有区域覆盖的就不再加
            for box in _image_boxes(page):
                shown = _to_rendered(info, box)
                if shown.width < 40 or shown.height < 25:
                    continue
                if any((shown & fitz.Rect(region["rect"])).get_area() / max(1.0, shown.get_area()) > 0.6
                       for region in regions):
                    continue
                regions.append({"rect": tuple(shown), "kind": "figure", "label": None, "caption": ""})
            # 同一页上重复/相交的区域合并，避免一张图出好几条
            entries, seen = [], set()
            for region in regions:
                rect = fitz.Rect(region["rect"]) & page.rect
                if rect.width < 40 or rect.height < 25:
                    continue
                key = (round(rect.x0), round(rect.y0), round(rect.x1), round(rect.y1))
                if key in seen:
                    continue
                seen.add(key)
                entries.append((rect, region))
            # 位图套在绘图簇里时只留外框那条
            entries.sort(key=lambda item: (-item[0].get_area(), item[0].y0, item[0].x0))
            kept, kept_rects = [], []
            for rect, region in entries:
                if any((rect & other).get_area() / max(1.0, rect.get_area()) > 0.85 for other in kept_rects):
                    continue
                kept.append((rect, region))
                kept_rects.append(rect)
            kept.sort(key=lambda item: (item[0].y0, item[0].x0))
            for position, (rect, region) in enumerate(kept):
                caption = region.get("caption") or None
                if caption is None:
                    # 位图没配到图注时就近找一行
                    captions = [(item, _to_rendered(info, item["line"]["rect"]))
                                for item in _caption_lines(info)]
                    if captions:
                        best, best_rect = min(captions, key=lambda pair: _rect_gap(rect, pair[1]))
                        if _rect_gap(rect, best_rect) < page_h * 0.25:
                            caption = best["line"]["text"]
                            region = {**region, "label": best["label"], "kind": best["kind"]}
                figures.append({
                    "page": index + 1,
                    "x": round(rect.x0, 2), "y": round(rect.y0, 2),
                    "x2": round(rect.x1, 2), "y2": round(rect.y1, 2),
                    "width": round(rect.width, 2), "height": round(rect.height, 2),
                    "index": position + 1,
                    "caption": caption, "label": region.get("label"),
                    "kind": region.get("kind") or "figure",
                })
        return {"ok": True, "figures": figures}


def cmd_info(args):
    with use_doc(args) as doc:
        pages = int(doc.page_count)
        has_text = False
        for index in range(min(3, pages)):  # 前 3 页至少一页有 >= 50 个非空白字符
            try:
                text = doc.load_page(index).get_text("text") or ""
            except Exception:
                continue
            if len(re.sub(r"\s+", "", text)) >= 50:
                has_text = True
                break
        try:
            entries = doc.get_toc() or []
            toc = [{"level": max(1, int(entry[0])),
                    "title": " ".join(str(entry[1] or "").split()),
                    "page": max(1, int(entry[2]))} for entry in entries]
            toc = [item for item in toc if item["title"]]
        except (TypeError, ValueError, IndexError):
            toc = []
        sizes = []
        for index in range(pages):
            try:
                rect = doc.load_page(index).rect
                sizes.append({"n": index + 1, "w": round(float(rect.width), 2),
                              "h": round(float(rect.height), 2)})
            except Exception:
                sizes.append({"n": index + 1, "w": 0.0, "h": 0.0})
        return {"ok": True, "pages": pages, "hasText": has_text, "toc": toc,
                "sizes": sizes,
                "encrypted": bool(getattr(doc, "is_encrypted", False))}


def _y_span(items):
    return (min(item["y"] for item in items), max(item["y2"] for item in items))


def _row_aligned(left, right):
    """两簇块是否按行成对（同一张表格的左右单元格）。

    真正的双栏正文段落起点很少逐行重合；表格每行左右单元格的垂直中心几乎相同。
    命中时不能按「整列读完再读右列」，否则会得到 A1,A2,A3,B1,B2,B3。
    """
    if len(left) < 3 or abs(len(left) - len(right)) > 1:
        return False
    heights = [item["y2"] - item["y"] for item in left + right]
    tolerance = max(2.0, statistics.median(heights) * 0.35) if heights else 2.0
    right_centers = [(item["y"] + item["y2"]) / 2.0 for item in right]
    matched = 0
    for item in left:
        center = (item["y"] + item["y2"]) / 2.0
        if any(abs(center - other) <= tolerance for other in right_centers):
            matched += 1
    return matched >= max(3, int(len(left) * 0.7))


def _is_two_column(left, right):
    """双栏正文需要栏间空隙、足够的行宽和纵向重叠；短表格单元格保留行序。"""
    if not left or not right:
        return False
    if _row_aligned(left, right):
        return False  # 无表头宽表格：每行左右单元格垂直对齐，必须保留 (y, x)
    if max(item["x2"] for item in left) >= min(item["x"] for item in right):
        return False  # 缩进但水平重叠的段落仍然是单栏
    separation = statistics.median(item["x"] for item in right) - statistics.median(item["x"] for item in left)
    if any(statistics.median(item["x2"] - item["x"] for item in column) < separation * 0.5
           for column in (left, right)):
        return False  # 没有足够正文宽度的两簇短单元格不作为双栏证据
    la, lb = _y_span(left)
    ra, rb = _y_span(right)
    overlap = min(lb, rb) - max(la, ra)
    span = min(lb - la, rb - ra)
    return overlap > 0 and span > 0 and overlap >= 0.5 * span


def order_blocks(blocks, page_width):
    """按阅读顺序排块：全宽块切带，带内先左栏后右栏、各自按 y。

    只按 (y, x) 排会让双栏论文左右交错（左右栏的行基线并不对齐），而 doc.js 的
    段落合并、翻译、搜索都按数组顺序消费，顺序错了整篇都错。
    单栏页面几乎全是全宽块（宽度 ≥ 60% 页宽），行为与原来的 (y, x) 排序一致；
    无全宽锚点的双栏也按栏读；短表格单元格或水平重叠的缩进段落退回 (y, x)。
    """
    if not blocks:
        return blocks
    mid = page_width / 2.0
    wide = [item for item in blocks if (item["x2"] - item["x"]) >= page_width * WIDE_BLOCK_RATIO]
    narrow = [item for item in blocks if (item["x2"] - item["x"]) < page_width * WIDE_BLOCK_RATIO]
    if not narrow:
        return sorted(blocks, key=lambda item: (item["y"], item["x"]))
    wide.sort(key=lambda item: (item["y"], item["x"]))
    bands = [[] for _ in range(len(wide) + 1)]
    for block in narrow:  # 归属到它上方最近的全宽块之后
        index = 0
        for position, anchor in enumerate(wide):
            if anchor["y"] <= block["y"]:
                index = position + 1
            else:
                break
        bands[index].append(block)
    for band in bands:
        left = [item for item in band if (item["x"] + item["x2"]) / 2 < mid]
        right = [item for item in band if (item["x"] + item["x2"]) / 2 >= mid]
        if _is_two_column(left, right):
            band.sort(key=lambda item: (0 if (item["x"] + item["x2"]) / 2 < mid else 1,
                                       item["y"], item["x"]))
        else:
            band.sort(key=lambda item: (item["y"], item["x"]))
    ordered = []
    for position, anchor in enumerate(wide):
        ordered.extend(bands[position])
        ordered.append(anchor)
    ordered.extend(bands[len(wide)])
    return ordered


def cmd_text(args):
    """按页面返回**段落级**文本块（不是「一栏一段」也不是「图里的标签」）。

    做的几件事（对应参考项目里 agent/MinerU 负责的版面工作，这里用 PyMuPDF 规则实现）：
      1. 跨页统计正文字号，丢掉页眉/页脚（重复出现的短行、页码、期刊名）；
      2. 用图注 + 矢量绘图簇认出配图区域，区域内的文字（Figure 2 里的 Encoder/Retrieval 等
         标签）不算正文，避免它们被塞进对照视图；
      3. 把 PDF 的文本块按段间距/缩进/字号/列表符号重新切成段落（LaTeX 单栏常把整节塞进
         一个 block，直接拼会得到几万字一段）；
      4. 给每块标 kind（heading/body/list/caption/footnote），前端据此渲染结构。
    """
    with use_doc(args) as doc:
        page_count = int(doc.page_count)
        raw = args.get("pages", "all")
        if raw is None or (isinstance(raw, str) and raw.strip().lower() == "all"):
            numbers = list(range(1, page_count + 1))
        elif isinstance(raw, list):
            try:  # 去重但保留请求顺序
                numbers = list(dict.fromkeys(int(value) for value in raw))
            except (TypeError, ValueError):
                raise ArgsError("pages 参数不合法") from None
        else:
            raise ArgsError("pages 参数不合法")

        prepared, missing = [], []
        for number in numbers:
            if number < 1 or number > page_count:
                missing.append(number)
                continue
            page = doc.load_page(number - 1)
            rect = page.rect
            info = _page_info(page)
            prepared.append({
                "n": number,
                "w": round(float(rect.width), 2),
                "h": round(float(rect.height), 2),
                # 原生（未旋转）尺寸与变换矩阵：行/区域都在原生坐标里算，
                # 输出前再用 _to_rendered 换成渲染坐标，两套坐标不能混
                "wn": info["wn"],
                "hn": info["hn"],
                "matrix": info["matrix"],
                "page": page,
                "lines": info["lines"],
            })

        body_size = _doc_body_size(prepared)
        repeated = _repeated_keys(prepared, 842.0)
        for item in prepared:
            # 区域几何与文本行都在原生坐标里，这里临时去掉 matrix 再算
            native_item = {**item, "matrix": None, "h": item.get("hn") or item["h"]}
            item["regions"] = (_figure_regions(native_item, body_size, repeated)
                               + _table_regions(native_item, body_size, repeated))

        pages = []
        for item in prepared:
            # 页眉/页脚阈值必须用原生页高：旋转页的 page.rect 是显示尺寸，
            # 拿 0.92×显示高去比原生 y，页脚永远判不掉
            page, height = item["page"], item.get("hn") or item["h"] or 842.0
            regions = item["regions"]
            page_body = _page_body_size(item, body_size)
            blocks = []
            for block in page.get_text("dict").get("blocks") or []:
                if block.get("type", 0) != 0:
                    continue
                lines = _line_records(block)
                if not lines:
                    continue
                lines = [line for line in lines
                         if not _drop_header_footer(line, repeated, height, body_size)]
                if not lines:
                    continue
                for group in _split_paragraphs(lines, body_size):
                    text = _join_lines([line["text"] for line in group]).strip()
                    if not text or not any(ch.isalnum() for ch in text):
                        continue
                    rect = fitz.Rect(group[0]["rect"])
                    for line in group[1:]:
                        rect |= line["rect"]
                    kind = _paragraph_kind(text, group[0]["size"], page_body, rect, height,
                                           bold=any(line["bold"] for line in group))
                    # 图里的文字（标签/刻度）不是正文：图注本身留着
                    if kind != "caption" and _inside(rect, regions, 0.5):
                        continue
                    char_sizes = []
                    for line in group:
                        if line["size"] > 0:
                            char_sizes.extend([line["size"]] * len(line["text"]))
                    shown = _to_rendered(item, rect)
                    blocks.append({
                        "x": round(float(shown.x0), 2), "y": round(float(shown.y0), 2),
                        "x2": round(float(shown.x1), 2), "y2": round(float(shown.y1), 2),
                        "size": round(statistics.median(char_sizes), 2) if char_sizes else round(body_size, 2),
                        "bold": any(line["bold"] for line in group),
                        "kind": kind,
                        "text": text,
                    })
            blocks = order_blocks(blocks, float(item["w"]))
            pages.append({"n": item["n"], "w": item["w"], "h": item["h"], "blocks": blocks})

        result = {"ok": True, "pages": pages, "bodySize": body_size}
        if missing:
            result["missing"] = missing
        return result


def _clustered_body_size(size_chars):
    """取正文字号：size_chars = {字号: 字符数}。

    PDF 里同一视觉字号常因缩放抖动被拆成多个值（样例正文散在 10.8~11.02），
    取单个字号众数会选偏小的值、把正文全判成标题。故按 ±6% 相对容差聚簇，
    取字符总量最大的簇（正文占字符最多），簇内最大字号作 body_size。"""
    clusters = []  # [簇代表字号, 字符数]
    for size in sorted(size_chars, reverse=True):
        if clusters and size >= clusters[-1][0] * SIZE_TOLERANCE:
            clusters[-1][1] += size_chars[size]
        else:
            clusters.append([size, size_chars[size]])
    return max(clusters, key=lambda item: item[1])[0] if clusters else 0.0


def _heuristic_outline(doc):
    """无书签时的字号启发式，返回 (items, True)。

    1. 扫所有页的 span 按字符数统计字号，聚簇后取字符量最大的字号作 body_size；
    2. 字号 >= body_size*1.12、长度 <= 120、非纯数字/页码的行是候选，
       同一行的多个 span（编号常和标题拆开）合并成一条；
    3. 候选字号从大到小聚簇，依次定为 1/2/3 级，最多 3 级；
    4. 同页同标题去重，按页序稳定输出（页内保留抽取顺序，对双栏更接近阅读顺序）。
    """
    size_chars, rows = {}, []
    for index in range(int(doc.page_count)):
        for block in doc.load_page(index).get_text("dict").get("blocks") or []:
            if block.get("type", 0) != 0:
                continue
            for line in block.get("lines") or []:
                text, line_sizes, _bold = _join_spans(line.get("spans") or [])
                if not text or not line_sizes:
                    continue
                size = max(line_sizes)
                for span_size in line_sizes:
                    size_chars[span_size] = size_chars.get(span_size, 0) + 1
                box = fitz.Rect(line.get("bbox") or (0, 0, 0, 0))
                rows.append((index + 1, round(size, 1), text, box))
    if not size_chars:
        return [], True  # 扫描件没有文字层，大纲只能为空
    threshold = _clustered_body_size(size_chars) * HEURISTIC_RATIO
    candidates = [row for row in rows if row[1] >= threshold and len(row[2]) <= MAX_TITLE_LEN
                  and not (NUMERIC_PAGE_RE.match(row[2]) or CHINESE_PAGE_RE.match(row[2])
                           or ROMAN_PAGE_RE.match(row[2])
                           or re.match(r"^(?:arxiv|doi|https?://|www\.)", row[2], re.IGNORECASE))]
    # 自动目录以前逐行造节：仅合并同页、同字号、同列且紧邻的标题续行。
    # 下一行已有独立编号时保持为新节，不能把相邻小节或双栏标题吞掉。
    joined = []
    for row in candidates:
        page, size, title, box = row
        prev = joined[-1] if joined else None
        if prev:
            ppage, psize, ptitle, pbox = prev
            overlap = min(pbox.x1, box.x1) - max(pbox.x0, box.x0)
            numbered = re.match(r"^(?:\d+(?:\.\d+)*\.?|Appendix\s+[A-Z][.:]?)\s+\S", title, re.I)
            if (page == ppage and abs(size - psize) <= 0.6 and not numbered
                    and -2 <= box.y0 - pbox.y1 <= max(size, psize) * 0.9
                    and overlap >= min(pbox.width, box.width) * 0.5
                    and len(ptitle + " " + title) <= MAX_TITLE_LEN):
                joined[-1] = (page, max(size, psize), ptitle + " " + title, pbox | box)
                continue
        joined.append(row)
    candidates = joined
    reps = []
    for size in sorted({row[1] for row in candidates}, reverse=True):
        if not reps or size < reps[-1] * SIZE_TOLERANCE:
            reps.append(size)
    items, seen = [], set()
    for page, size, text, _box in sorted(candidates, key=lambda row: row[0]):
        if (page, text) in seen:            # 同页同标题只留一个
            continue
        seen.add((page, text))
        level = next((i + 1 for i, rep in enumerate(reps)
                      if size >= rep * SIZE_TOLERANCE), MAX_LEVELS)
        items.append({"level": min(level, MAX_LEVELS), "title": text, "page": page})
    return items, True


def cmd_outline(args):
    with use_doc(args) as doc:
        try:
            entries = doc.get_toc() or []
        except Exception:
            entries = []
        if entries:  # 有原生书签就用它，页码从 1 开始
            items = []
            for entry in entries:
                try:
                    level, title, page = (int(entry[0]),
                                          " ".join(str(entry[1] or "").split()),
                                          int(entry[2]))
                except (TypeError, ValueError, IndexError):
                    continue
                if title:
                    items.append({"level": max(1, level), "title": title,
                                  "page": max(1, page)})
            return {"ok": True, "items": items}
        items, heuristic = _heuristic_outline(doc)
        return {"ok": True, "items": items, "heuristic": heuristic}


def _render_page_to_file(page, scale, out_raw, clip_raw=None):
    scale = max(0.5, min(4.0, scale))   # 契约：限制在 [0.5, 4]
    clip_rect = None
    if clip_raw is not None:            # 可选：只渲染页面坐标系里的这块区域
        try:
            x, y, width, height = (float(value) for value in clip_raw)
        except (TypeError, ValueError):
            raise ArgsError("clip 参数不合法（需要 [x, y, w, h]）") from None
        if width <= 0 or height <= 0:
            raise ArgsError("clip 参数不合法（宽高必须大于 0）")
        clip_rect = fitz.Rect(x, y, x + width, y + height) & page.rect
        if clip_rect.width < 1 or clip_rect.height < 1:
            raise ArgsError("clip 区域不在页面范围内")
    if not isinstance(out_raw, str) or not out_raw.strip():
        raise ArgsError("缺少 out 参数")
    out_path = Path(out_raw).expanduser()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False,
                          clip=clip_rect)
    data = pix.tobytes("png")
    tmp_path = out_path.with_name(out_path.name + ".tmp")
    try:
        with open(tmp_path, "wb") as handle:  # 先写 <out>.tmp，再原子替换
            handle.write(data)
            handle.flush()
        os.replace(tmp_path, out_path)
    except OSError as exc:
        raise ArgsError(f"写入 PNG 失败：{exc}") from exc
    return {"ok": True, "path": str(out_path), "bytes": len(data),
            "width": pix.width, "height": pix.height}


def cmd_render(args):
    with use_doc(args) as doc:
        page_count = int(doc.page_count)
        try:
            number, scale = int(args.get("page", 1)), float(args.get("scale", 2.0))
        except (TypeError, ValueError):
            raise ArgsError("page/scale 参数不合法") from None
        if number < 1 or number > page_count:
            raise ArgsError(f"页码超出范围：{number}（共 {page_count} 页）")
        page = doc.load_page(number - 1)
        return _render_page_to_file(page, scale, args.get("out"), clip_raw=args.get("clip"))


def _rect_text(page, rect):
    """一个 bbox 内的文本层文字：按行去空白后用 _join_lines 合回一段。"""
    try:
        raw = page.get_text("text", clip=rect, sort=True) or ""
    except Exception:
        return ""
    lines = [re.sub(r"\s+", " ", line).strip() for line in raw.splitlines()]
    lines = [line for line in lines if line]
    return _join_lines(lines).strip()


def _page_lines_for_page(page, number):
    info = _page_info(page)
    lines = []
    for line in info["lines"]:
        # 与 cmd_text / clip_text 统一成渲染坐标：调用方（lib/layout.js）拿块 bbox
        # 按块页面的 w/h 缩放，两套坐标混用会让旋转页整页错位
        rect = _to_rendered(info, line["rect"])
        lines.append({"x": round(float(rect.x0), 2), "y": round(float(rect.y0), 2),
                      "x2": round(float(rect.x1), 2), "y2": round(float(rect.y1), 2),
                      "size": line["size"], "bold": line["bold"], "text": line["text"]})
    return {"ok": True, "page": number,
            "width": round(float(page.rect.width), 2),
            "height": round(float(page.rect.height), 2),
            "lines": lines}


def cmd_page_lines(args):
    """整页的文本行（带 bbox）：版面模型只给块的框，按行回填文字才不会把词从中间切断。"""
    with use_doc(args) as doc:
        try:
            number = int(args.get("page") or 1)
        except (TypeError, ValueError):
            raise ArgsError("page 必须是整数") from None
        if number < 1 or number > doc.page_count:
            raise ArgsError(f"页码超出范围：{number}（共 {doc.page_count} 页）")
        page = doc.load_page(number - 1)
        return _page_lines_for_page(page, number)


def _norm_rect_to_clip_pt(norm_rect, page_w, page_h):
    """把归一化比例框（{x,y,w,h} 或 {x0,y0,x1,y1}，范围 0..1）换算成页面 pt [x,y,w,h]。"""
    def _num(val, default=0.0):
        try:
            f = float(val)
            return f if f == f else default
        except (TypeError, ValueError):
            return default

    r = norm_rect if isinstance(norm_rect, dict) else {}
    has_box = ("x0" in r and r["x0"] is not None) or ("x1" in r and r["x1"] is not None)
    if has_box:
        x0 = _num(r.get("x0"), 0.0)
        x1 = _num(r.get("x1") if r.get("x1") is not None else r.get("x0"), 0.0)
        y0 = _num(r.get("y0"), 0.0)
        y1 = _num(r.get("y1") if r.get("y1") is not None else r.get("y0"), 0.0)
        raw_x, raw_y = min(x0, x1), min(y0, y1)
        raw_w, raw_h = abs(x1 - x0), abs(y1 - y0)
    else:
        raw_x = _num(r.get("x"), 0.0)
        raw_y = _num(r.get("y"), 0.0)
        raw_w = _num(r.get("w"), 0.1) or 0.1
        raw_h = _num(r.get("h"), 0.1) or 0.1
    nx = min(0.98, max(0.0, raw_x))
    ny = min(0.98, max(0.0, raw_y))
    nw = min(1.0 - nx, max(0.01, raw_w))
    nh = min(1.0 - ny, max(0.01, raw_h))
    px = round(nx * page_w, 2)
    py = round(ny * page_h, 2)
    pw = max(4.0, round(nw * page_w, 2))
    ph = max(4.0, round(nh * page_h, 2))
    return [px, py, pw, ph]


def cmd_crop_region(args):
    """单次调用完成页尺寸查询 + 局部裁剪渲染 + 裁剪区文本提取。"""
    with use_doc(args) as doc:
        page_count = int(doc.page_count)
        try:
            number = max(1, int(args.get("page", 1)))
            scale = float(args.get("scale", 2.2))
        except (TypeError, ValueError):
            raise ArgsError("page/scale 参数不合法") from None
        if number < 1 or number > page_count:
            raise ArgsError(f"页码超出范围：{number}（共 {page_count} 页）")
        page = doc.load_page(number - 1)
        page_w = round(float(page.rect.width), 2) or 595.0
        page_h = round(float(page.rect.height), 2) or 842.0
        clip_raw = args.get("clip")
        if clip_raw is not None:
            try:
                px, py, pw, ph = (float(value) for value in clip_raw)
            except (TypeError, ValueError):
                raise ArgsError("clip 参数不合法（需要 [x, y, w, h]）") from None
            clip_pt = [round(px, 2), round(py, 2), round(pw, 2), round(ph, 2)]
        else:
            clip_pt = _norm_rect_to_clip_pt(args.get("rect"), page_w, page_h)
        px, py, pw, ph = clip_pt
        rendered = _render_page_to_file(page, scale, args.get("out"), clip_raw=clip_pt)
        try:
            rect = fitz.Rect(px, py, px + pw, py + ph)
            text = _rect_text(page, _to_native(page, rect)).strip() if rect.width > 0 and rect.height > 0 else ""
        except Exception:
            text = ""
        return {
            "ok": True,
            "page": number,
            "path": rendered["path"],
            "width": rendered["width"],
            "height": rendered["height"],
            "bytes": rendered["bytes"],
            "text": text,
            "clipPt": clip_pt,
        }


def cmd_page_bundle(args):
    """单次调用同时返回页面渲染 PNG 与行级文本坐标，取代两次冷启动。"""
    with use_doc(args) as doc:
        page_count = int(doc.page_count)
        try:
            number = int(args.get("page", 1))
            scale = float(args.get("scale", 2.0))
        except (TypeError, ValueError):
            raise ArgsError("page/scale 参数不合法") from None
        if number < 1 or number > page_count:
            raise ArgsError(f"页码超出范围：{number}（共 {page_count} 页）")
        page = doc.load_page(number - 1)
        rendered = _render_page_to_file(page, scale, args.get("out"), clip_raw=args.get("clip"))
        lines_res = _page_lines_for_page(page, number)
        return {
            "ok": True,
            "page": number,
            "render": rendered,
            "pageLines": lines_res,
            "path": rendered["path"],
            "bytes": rendered["bytes"],
            "pixelWidth": rendered["width"],
            "pixelHeight": rendered["height"],
            "width": lines_res["width"],
            "height": lines_res["height"],
            "lines": lines_res["lines"],
        }


def cmd_clip_text(args):
    """按 bbox 取文本层（版面模型只给结构，正文文字仍以 PDF 文本层为准）。

    为什么不用服务端 OCR 文本：PP-StructureV3 认字有错（tokns / ReTRo[OF]），
    数字原生 PDF 的文本层是准的，拿它才不把错字带进对照视图和翻译。
    """
    with use_doc(args) as doc:
        try:
            number = int(args.get("page") or 1)
        except (TypeError, ValueError):
            raise ArgsError("page 必须是整数") from None
        if number < 1 or number > doc.page_count:
            raise ArgsError(f"页码超出范围：{number}（共 {doc.page_count} 页）")
        rects = args.get("rects")
        if not isinstance(rects, list) or not rects:
            raise ArgsError("rects 参数不合法（需要 [[x0,y0,x1,y1], …]）")
        page = doc.load_page(number - 1)
        texts = []
        for index, raw in enumerate(rects):
            if not isinstance(raw, (list, tuple)) or len(raw) != 4:
                raise ArgsError(f"第 {index + 1} 个 rect 不合法（需要 4 个数字）")
            try:
                x0, y0, x1, y1 = (float(value) for value in raw)
            except (TypeError, ValueError):
                raise ArgsError(f"第 {index + 1} 个 rect 不是数字") from None
            rect = fitz.Rect(x0, y0, x1, y1)
            if rect.width <= 0 or rect.height <= 0:
                raise ArgsError(f"第 {index + 1} 个 rect 面积为 0")
            texts.append(_rect_text(page, _to_native(page, rect)))
        return {"ok": True, "page": number, "texts": texts}


def cmd_split(args):
    """切出 [from, to] 页写成新 PDF（版面模型分片上传用，页号 1 基、含两端）。"""
    with use_doc(args) as doc:
        total = int(doc.page_count)
        raw_first = args.get("from")
        raw_last = args.get("to")
        # 不能用 `or`：from=0 会被悄悄当成 1，2.9 会被截成 2，切片就会重复/漏页
        for value in (raw_first, raw_last):
            if isinstance(value, float) and not value.is_integer():
                raise ArgsError("from/to 必须是整数")
        try:
            first = total if raw_first is None else int(raw_first)
            last = total if raw_last is None else int(raw_last)
        except (TypeError, ValueError):
            raise ArgsError("from/to 必须是整数") from None
        if first < 1 or last > total or first > last:
            raise ArgsError(f"页范围不合法：{first}-{last}（共 {total} 页）")
        out = str(args.get("out") or "").strip()
        if out == "":
            raise ArgsError("缺少 out 参数")
        target = Path(out)
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_name(target.name + ".tmp")
        part = fitz.open()
        try:
            part.insert_pdf(doc, from_page=first - 1, to_page=last - 1)
            part.save(str(tmp))
        except Exception as exc:  # 写盘失败要带中文原因，别让调用方看见裸 OSError
            raise ArgsError(f"保存切片失败：{exc}") from exc
        finally:
            part.close()
        try:
            os.replace(tmp, target)
            _evict_cached_path(target)
        except OSError as exc:
            raise ArgsError(f"写入切片失败：{exc}") from exc
        return {"ok": True, "path": str(target), "pages": last - first + 1,
                "from": first, "to": last}


def _dual_has_cjk(text):
    return any("\u3400" <= ch <= "\u9fff" for ch in str(text or ""))


def _dual_right_blocks(page, mid):
    """抽取右栏中文块，坐标换算成左半页坐标系，供段落按 y/x 对齐。"""
    blocks = []
    for item in page.get_text("blocks"):
        if len(item) < 7 or item[6] != 0:
            continue
        x0, y0, x1, y1 = float(item[0]), float(item[1]), float(item[2]), float(item[3])
        if x0 < mid - 10 or (x0 + x1) / 2.0 <= mid:
            continue
        text = str(item[4] or "").strip()
        if not text or text.startswith("arXiv:"):
            continue
        if (x1 - x0) < 50 and (y1 - y0) > 120:
            continue
        blocks.append({
            "x0": round(x0 - mid, 2), "y0": round(y0, 2),
            "x1": round(x1 - mid, 2), "y1": round(y1, 2),
            "text": text,
        })
    blocks.sort(key=lambda b: (b["y0"], b["x0"]))
    return blocks


def cmd_dual_split(args):
    """识别「左英右中」双栏 PDF，拆出左半单栏英文 PDF 并返回右栏中文块。"""
    with use_doc(args) as doc:
        if doc.page_count < 1:
            raise ArgsError("PDF 没有页面")
        out = str(args.get("out") or "").strip()
        sample = list(range(min(doc.page_count, 6)))
        landscape = 0
        cjk_pages = 0
        for idx in sample:
            page = doc[idx]
            if page.rect.width > page.rect.height:
                landscape += 1
            mid = page.rect.width / 2.0
            for item in page.get_text("blocks"):
                if len(item) < 7 or item[6] != 0:
                    continue
                if item[0] >= mid - 10 and _dual_has_cjk(item[4]):
                    cjk_pages += 1
                    break
        threshold = max(1, len(sample) // 2)
        if landscape < threshold or cjk_pages < threshold:
            return {"ok": True, "dual": False, "pageCount": doc.page_count, "pages": []}
        pages = []
        if out:
            target = Path(out)
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp = target.with_name(target.name + ".tmp")
            dst = fitz.open()
            try:
                for page in doc:
                    w, h = page.rect.width, page.rect.height
                    mid = w / 2.0
                    np = dst.new_page(width=mid, height=h)
                    np.show_pdf_page(np.rect, doc, page.number, clip=fitz.Rect(0, 0, mid, h))
                    pages.append(_dual_right_blocks(page, mid))
                try:
                    toc = doc.get_toc()
                    if toc:
                        dst.set_toc(toc)
                except Exception:
                    pass
                try:
                    dst.set_metadata(doc.metadata or {})
                except Exception:
                    pass
                dst.save(str(tmp), garbage=3, deflate=True)
            except Exception as exc:
                raise ArgsError(f"拆分双栏 PDF 失败：{exc}") from exc
            finally:
                dst.close()
            try:
                os.replace(tmp, target)
                _evict_cached_path(target)
            except OSError as exc:
                raise ArgsError(f"写入单栏 PDF 失败：{exc}") from exc
        else:
            for page in doc:
                mid = page.rect.width / 2.0
                pages.append(_dual_right_blocks(page, mid))
        return {"ok": True, "dual": True, "pageCount": doc.page_count, "pages": pages,
                "path": out}


def _cell_text(value):
    """单元格文本压成「一行一行」：PDF 抽取的换行是排版换行，保留比抹平好读。"""
    raw = "" if value is None else str(value)
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in raw.split("\n")]
    return "\n".join(line for line in lines if line != "")


def _trim_table_rows(rows, max_rows=400, max_cols=40):
    """去掉空行/空列、补齐每行列数；过大的表截断，避免把整本表结构塞进 doc.json。"""
    cleaned = [[_cell_text(cell) for cell in row] for row in rows or []]
    cleaned = [row for row in cleaned if any(cell != "" for cell in row)]
    if not cleaned:
        return []
    while cleaned and all(cell == "" for cell in cleaned[-1]):
        cleaned.pop()
    width = min(max(len(row) for row in cleaned), max_cols)
    out = []
    for row in cleaned[:max_rows]:
        cells = row[:width]
        out.append(cells + [""] * (width - len(cells)))
    return out


NUMERIC_CELL_RE = re.compile(r"^[-+0-9.,%()\s]*$")


def _looks_like_header(row):
    """表头行：有字、不是纯数字、每格都不长。纯数字第一行通常是表体第一行。"""
    if not row:
        return False
    filled = [cell for cell in row if cell != ""]
    if not filled:
        return False
    if all(NUMERIC_CELL_RE.match(cell) for cell in filled):
        return False
    return all(len(cell) <= 40 for cell in filled)


def _table_plausible(payload, page):
    """按文字对齐切出来的「表」是不是真的像表格。

    网格线策略很可靠，不用管；这里只兜 text/text 的兜底：
    整页正文被切成几十行 × 十几列时，几乎一定是伪表。
    """
    bbox = payload.get("bbox") or [0, 0, 0, 0]
    width = max(1.0, float(bbox[2]) - float(bbox[0]))
    height = max(1.0, float(bbox[3]) - float(bbox[1]))
    page_area = max(1.0, float(page.rect.width) * float(page.rect.height))
    if width * height > page_area * 0.55:
        return False
    rows = int(payload.get("rowCount") or 0)
    cols = int(payload.get("cols") or 0)
    if rows > 40 or cols > 12:
        return False
    cells = [cell for row in payload.get("rows") or [] for cell in row if str(cell or "").strip()]
    if len(cells) < 4:
        return False
    numeric = sum(1 for cell in cells if NUMERIC_CELL_RE.search(str(cell)))
    # 真表格通常有数字/日期；通篇散文的「表格」多半是切错了
    if rows > 12 and numeric / len(cells) < 0.15:
        return False
    return True


def _table_payload(table, info):
    """把 PyMuPDF 的表格对象转成前端能直接画的结构（坐标为渲染坐标，和版面块一致）。"""
    try:
        rows = _trim_table_rows(table.extract() or [])
    except Exception:      # 个别畸形表格抽不出来，跳过它而不是整页失败
        return None
    if len(rows) < 2 or len(rows[0]) < 2:
        return None
    raw = fitz.Rect(table.bbox)
    page = info["page"]
    if getattr(page, "rotation", 0):
        # PyMuPDF 1.26 的 find_tables 在 /Rotate 页已经返回渲染坐标；
        # 再乘一次 rotation_matrix 会被 page.rect 裁掉一半。取「落在页内且面积大」的那个。
        converted = _to_rendered(info, raw) & page.rect
        direct = raw & page.rect
        rect = converted if converted.get_area() >= direct.get_area() else direct
    else:
        rect = _to_rendered(info, raw)
    return {
        "bbox": [round(float(rect.x0), 2), round(float(rect.y0), 2),
                 round(float(rect.x1), 2), round(float(rect.y1), 2)],
        "rows": rows,
        "cols": len(rows[0]),
        "rowCount": len(rows),
        "headerRows": 1 if _looks_like_header(rows[0]) else 0,
    }


def cmd_tables(args):
    """整页表格：按 PDF 里的格线（其次按文字对齐）切成二维文本。

    版面模型只告诉我们「这块是表格、在哪」，格子得从 PDF 自己要——
    模型给的表格 HTML 常常把整列文字塞进一个 <td>，直接渲染会误导。
    """
    with use_doc(args) as doc:
        try:
            number = int(args.get("page") or 1)
        except (TypeError, ValueError):
            raise ArgsError("page 必须是整数") from None
        if number < 1 or number > doc.page_count:
            raise ArgsError(f"页码超出范围：{number}（共 {doc.page_count} 页）")
        page = doc.load_page(number - 1)
        info = _page_info(page)
        tables = []
        # 先按格线找（最准）；一格线都没有的论文再退回按文字对齐（易错，但聊胜于无）
        for strategy in ({"vertical_strategy": "lines", "horizontal_strategy": "lines"},
                         {"vertical_strategy": "text", "horizontal_strategy": "text"}):
            try:
                # PyMuPDF 会在 stdout 打「Consider using pymupdf_layout…」，
                # 而 stdout 只允许一行 JSON（插件那边按行解析），所以把它赶到 stderr。
                with contextlib.redirect_stdout(sys.stderr):
                    found = page.find_tables(**strategy)
            except Exception:
                continue
            text_mode = strategy["vertical_strategy"] == "text"
            for table in getattr(found, "tables", []) or []:
                payload = _table_payload(table, info)
                if payload and text_mode and not _table_plausible(payload, page):
                    # 按文字对齐切表很容易把整页正文切成「45 行 × 8 列」的伪表，
                    # 一旦认错，正文会被当成表格内容从对照视图里拿掉
                    continue
                if payload:
                    tables.append(payload)
            if tables:
                break
        return {"ok": True, "page": number, "tables": tables}


def _build_sample_pdf(path):
    """现场生成一张自检用 PDF：标题 + 正文 + 一张图 + 图注 + 书签。"""
    doc = fitz.open()
    page = doc.new_page(width=400, height=360)
    page.insert_text((72, 80), "Self Test Title", fontsize=20)
    page.insert_text((72, 110), "Abstract", fontsize=11)
    page.insert_text((72, 130), "Generated sample for pdf_tool self test.",
                     fontsize=10)
    pix = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, 200, 120), 0)
    pix.set_rect(pix.irect, (40, 120, 200))
    page.insert_image(fitz.Rect(72, 150, 272, 270), stream=pix.tobytes("png"))
    page.insert_text((72, 290), "Figure 1: sample image", fontsize=10)
    doc.set_toc([[1, "Introduction", 1]])
    tmp = Path(str(path) + ".tmp")
    doc.save(str(tmp))
    doc.close()
    tmp.replace(path)
    return path


def _png_bytes(path):
    try:
        return Path(path).read_bytes()
    except OSError:
        return b""


def self_test():
    started = time.perf_counter()
    if fitz is None:
        return fail("缺少 PyMuPDF(fitz)，请先安装：python -m pip install PyMuPDF")
    with tempfile.TemporaryDirectory(prefix="pb-selftest-") as tmpdir:
        return _run_self_test(Path(tmpdir), started)


def _run_self_test(base, started):
    sample = base / "pb-selftest-sample.pdf"
    try:
        _build_sample_pdf(sample)
    except Exception as exc:
        return fail(f"生成自检样例失败：{exc}")
    info = cmd_info({"path": str(sample)})
    pages = info.get("pages") if info.get("ok") else 0
    if not isinstance(pages, int) or pages <= 0:
        return fail(f"info 检查失败：{info.get('error') or 'pages 不大于 0'}")
    if not info.get("hasText"):
        return fail("info 检查失败：自检样例应当有文字层")
    text = cmd_text({"path": str(sample), "pages": [1]})
    blocks = (text.get("pages") or [{}])[0].get("blocks") or []
    if not text.get("ok") or len(blocks) < 3:
        return fail(f"text 检查失败：{text.get('error') or f'第 1 页只有 {len(blocks)} 个文本块'}")
    joined = " ".join(item.get("text") or "" for item in blocks)
    if "Self Test Title" not in joined:
        return fail("text 检查失败：没有取到样例标题")
    png = base / "pb-selftest-page1.png"
    render = cmd_render({"path": str(sample), "page": 1, "scale": 1.5, "out": str(png)})
    data = _png_bytes(png)
    if not render.get("ok") or not data:
        return fail(f"render 检查失败：{render.get('error') or '没有生成 PNG'}")
    if not data.startswith(b"\x89PNG\r\n\x1a\n") or render["bytes"] != len(data):
        return fail("render 产物不是有效 PNG（magic 或字节数不符）")
    if (render["width"], render["height"]) != (600, 540):
        return fail(f"render 尺寸不对：{render['width']}x{render['height']}（期望 600x540）")
    outline = cmd_outline({"path": str(sample)})
    titles = [item.get("title") for item in (outline.get("items") or [])]
    if not outline.get("ok") or "Introduction" not in titles:
        return fail(f"outline 检查失败：{outline.get('error') or titles}")
    figures = cmd_figures({"path": str(sample)})
    items = figures.get("figures") if figures.get("ok") else None
    if not isinstance(items, list) or len(items) != 1:
        return fail(f"figures 检查失败：{figures.get('error') or f'期望 1 张图，实际 {len(items or [])}'}")
    if items[0].get("label") != 1 or "sample image" not in (items[0].get("caption") or ""):
        return fail(f"figures 检查失败：图注/编号不对 {items[0].get('label')} {items[0].get('caption')!r}")
    clip_png = base / "pb-selftest-clip.png"
    clip = cmd_render({"path": str(sample), "page": 1, "scale": 1.0,
                       "clip": [72, 150, 200, 120], "out": str(clip_png)})
    clip_data = _png_bytes(clip_png)
    if not clip.get("ok") or not clip_data.startswith(b"\x89PNG\r\n\x1a\n"):
        return fail(f"render clip 检查失败：{clip.get('error') or '不是有效 PNG'}")
    if (clip["width"], clip["height"]) != (200, 120):
        return fail(f"render clip 尺寸不对：{clip['width']}x{clip['height']}（期望 200x120）")
    rotated = base / "pb-selftest-rotated.pdf"
    try:
        _build_sample_pdf(rotated)
        rot_doc = fitz.open(str(rotated))
        rot_doc.load_page(0).set_rotation(90)
        rot_doc.save(str(rotated) + ".r")
        rot_doc.close()
        Path(str(rotated) + ".r").replace(rotated)
    except Exception as exc:
        return fail(f"生成旋转页样例失败：{exc}")
    rot_figures = cmd_figures({"path": str(rotated)})
    rot_items = rot_figures.get("figures") if rot_figures.get("ok") else None
    if not isinstance(rot_items, list) or len(rot_items) != 1:
        return fail(f"旋转页 figures 检查失败：{rot_figures.get('error') or '没取到图（坐标没跟着旋转）'}")
    # 旋转后图片的渲染框宽 ≈ 原图高（120）加两侧留白；未转换的话宽会是 200
    rot_w = float(rot_items[0].get("width") or 0)
    if abs(rot_items[0].get("x", 0) - 90) > 8 or abs(rot_items[0].get("x2", 0) - 210) > 8 or rot_w > 140:
        return fail(f"旋转页 figures 检查失败：bbox 还是未旋转坐标（{rot_items[0].get('x')}→{rot_items[0].get('x2')} w={rot_w}）")
    two_column = [
        {"x": 10, "y": 20, "x2": 270, "y2": 32, "text": "header"},
        {"x": 10, "y": 60, "x2": 130, "y2": 72, "text": "L1"},
        {"x": 150, "y": 60, "x2": 270, "y2": 72, "text": "R1"},
        {"x": 10, "y": 100, "x2": 130, "y2": 112, "text": "L2"},
        {"x": 150, "y": 100, "x2": 270, "y2": 112, "text": "R2"},
        {"x": 10, "y": 200, "x2": 270, "y2": 212, "text": "footer"},
    ]
    ordered = [item["text"] for item in order_blocks(two_column, 280)]
    expect = ["header", "L1", "L2", "R1", "R2", "footer"]
    if ordered != expect:
        return fail(f"order_blocks 检查失败：{ordered}（期望先左栏后右栏 {expect}）")
    clip_text = cmd_clip_text({"path": str(sample), "page": 1,
                               "rects": [[70, 58, 320, 88], [70, 278, 320, 300]]})
    clip_texts = clip_text.get("texts") if clip_text.get("ok") else None
    if not isinstance(clip_texts, list) or len(clip_texts) != 2:
        return fail(f"clip_text 检查失败：{clip_text.get('error') or '返回条数不对'}")
    if "Self Test Title" not in (clip_texts[0] or ""):
        return fail(f"clip_text 检查失败：标题框取到 {clip_texts[0]!r}")
    if "sample image" not in (clip_texts[1] or ""):
        return fail(f"clip_text 检查失败：图注框没取到文字 {clip_texts[1]!r}")
    lines = cmd_page_lines({"path": str(sample), "page": 1})
    line_items = lines.get("lines") if lines.get("ok") else None
    if not isinstance(line_items, list) or len(line_items) < 3:
        return fail(f"page_lines 检查失败：{lines.get('error') or '行数不对'}")
    if lines.get("width") != 400 or lines.get("height") != 360:
        return fail(f"page_lines 检查失败：页尺寸 {lines.get('width')}x{lines.get('height')}（期望 400x360）")
    cut = base / "pb-selftest-split.pdf"
    split = cmd_split({"path": str(sample), "from": 1, "to": 1, "out": str(cut)})
    if not split.get("ok") or split.get("pages") != 1 or not cut.is_file():
        return fail(f"split 检查失败：{split.get('error') or '没有生成切片'}")
    # 中文版：把一段英文换成中文，原位置写回，且原来的英文必须消失
    zh_pdf = base / "pb-selftest-zh.pdf"
    zh = cmd_zhpdf({"path": str(sample), "out": str(zh_pdf), "pages": [{
        "n": 1,
        "blocks": [{
            "rect": [72, 270, 328, 302],
            "source": "Figure 1: sample image",
            "text": "图 1：示例图片",
        }],
    }]})
    if not zh.get("ok") or zh.get("blocks") != 1 or not zh_pdf.is_file():
        return fail("zhpdf 检查失败：" + (zh.get("error") or f"替换了 {zh.get('blocks')} 段"))
    zh_doc = fitz.open(str(zh_pdf))
    try:
        zh_text = zh_doc[0].get_text()
    finally:
        zh_doc.close()
    if "sample image" in zh_text:
        return fail("zhpdf 检查失败：原来的英文还在（没擦掉）")
    # 只断言「英文没了」是不够的：放不下时 PyMuPDF 一个字符都不写，会擦完留空白
    if "示例图片" not in zh_text:
        return fail(f"zhpdf 检查失败：中文没写进去（{zh_text[:40]!r}）")

    # 页底放不下的长译文：必须整段跳过（保留英文），不能擦完变成空白
    long_zh = "这是一段故意写得很长的译文，" * 12
    zh_bottom_pdf = base / "pb-selftest-zh-bottom.pdf"
    bottom = cmd_zhpdf({"path": str(sample), "out": str(zh_bottom_pdf), "pages": [{
        "n": 1,
        "blocks": [{
            "rect": [72, 292, 328, 302],
            "source": "Figure 1: sample image",
            "text": long_zh,
        }],
    }]})
    if not bottom.get("ok") or bottom.get("blocks") != 0 or bottom.get("skipped") != 1:
        return fail(f"zhpdf 页底长译文应整段跳过：{bottom.get('blocks')}/{bottom.get('skipped')}")
    bottom_doc = fitz.open(str(zh_bottom_pdf))
    try:
        bottom_text = bottom_doc[0].get_text()
    finally:
        bottom_doc.close()
    if "sample image" not in bottom_text:
        return fail("zhpdf 页底长译文：既没写中文也把英文擦掉了")
    zh_png = base / "pb-selftest-zh.png"
    zh_render = cmd_render({"path": str(zh_pdf), "page": 1, "scale": 1.0, "out": str(zh_png)})
    if not zh_render.get("ok") or not _png_bytes(zh_png).startswith(b"\x89PNG\r\n\x1a\n"):
        return fail(f"zhpdf 渲染检查失败：{zh_render.get('error') or '不是有效 PNG'}")
    # 旋转页：text / page_lines 必须输出同一套（渲染）坐标，zhpdf 也要能把中文写进去
    rot_pdf = base / "pb-selftest-rot.pdf"
    rot_doc = fitz.open(str(sample))
    rot_doc[0].set_rotation(90)
    rot_doc.save(str(rot_pdf))
    rot_doc.close()
    rot_text = cmd_text({"path": str(rot_pdf), "pages": [1]})
    rot_page = (rot_text.get("pages") or [{}])[0]
    if (not rot_text.get("ok") or abs(float(rot_page.get("w", 0)) - 360) > 1
            or abs(float(rot_page.get("h", 0)) - 400) > 1):
        return fail(f"旋转页 text 尺寸不对：{rot_page.get('w')}x{rot_page.get('h')}")
    for item in rot_page.get("blocks") or []:
        if (item["x"] < -1 or item["y"] < -1
                or item["x2"] > float(rot_page["w"]) + 1 or item["y2"] > float(rot_page["h"]) + 1):
            return fail(f"旋转页块坐标超出页面：{item}")
    rot_lines = cmd_page_lines({"path": str(rot_pdf), "page": 1})
    if (not rot_lines.get("ok")
            or abs(float(rot_lines.get("width", 0)) - float(rot_page["w"])) > 1
            or abs(float(rot_lines.get("height", 0)) - float(rot_page["h"])) > 1):
        return fail(f"旋转页 page_lines 与 text 坐标系不一致：{rot_lines.get('width')}x{rot_lines.get('height')}")
    rot_zh_pdf = base / "pb-selftest-rot-zh.pdf"
    rot_zh = cmd_zhpdf({"path": str(rot_pdf), "out": str(rot_zh_pdf), "pages": [{
        "n": 1,
        "blocks": [{
            "rect": [0, 0, float(rot_page["w"]), float(rot_page["h"])],
            "source": "Self Test Title",
            "text": "自检标题",
        }],
    }]})
    if not rot_zh.get("ok") or rot_zh.get("blocks") != 1:
        return fail(f"旋转页 zhpdf 失败：{rot_zh.get('error') or rot_zh.get('skipped')}")
    rot_zh_doc = fitz.open(str(rot_zh_pdf))
    try:
        rot_zh_text = rot_zh_doc[0].get_text()
    finally:
        rot_zh_doc.close()
    if "自检标题" not in rot_zh_text:
        return fail(f"旋转页 zhpdf 中文没写进去（{rot_zh_text[:40]!r}）")

    # 同页重复文本：块 rect 指向第二处时，中文必须落在第二处
    dup_path = base / "pb-selftest-dup.pdf"
    dup_doc = fitz.open()
    dup_page = dup_doc.new_page(width=400, height=500)
    dup_page.insert_text((50, 100), "Duplicate sentence here.", fontsize=12)
    dup_page.insert_text((50, 400), "Duplicate sentence here.", fontsize=12)
    dup_doc.save(str(dup_path))
    dup_doc.close()
    dup_out = base / "pb-selftest-dup-zh.pdf"
    dup = cmd_zhpdf({"path": str(dup_path), "out": str(dup_out), "pages": [{
        "n": 1,
        "blocks": [{
            "rect": [45, 386, 360, 404],
            "source": "Duplicate sentence here.",
            "text": "这里重复出现的一句话。",
        }],
    }]})
    if not dup.get("ok") or dup.get("blocks") != 1:
        return fail(f"重复文本 zhpdf 失败：{dup.get('error') or dup.get('skipped')}")
    dup_result = fitz.open(str(dup_out))
    try:
        top = dup_result[0].get_text(clip=fitz.Rect(20, 80, 380, 120))
        bottom = dup_result[0].get_text(clip=fitz.Rect(20, 380, 380, 420))
    finally:
        dup_result.close()
    if "这里重复出现的一句话" not in bottom or "Duplicate sentence" not in top:
        return fail(f"重复文本写错了位置：top={top!r} bottom={bottom!r}")

    # 组合命令：crop_region（页尺寸 + 裁剪渲染 + 裁剪文本一次完成）
    crop_png = base / "pb-selftest-crop-region.png"
    cropped = cmd_crop_region({
        "path": str(sample),
        "page": 1,
        "rect": {"x": 0.15, "y": 0.15, "w": 0.65, "h": 0.12},
        "out": str(crop_png),
        "scale": 1.5,
    })
    if not cropped.get("ok") or not _png_bytes(crop_png).startswith(b"\x89PNG\r\n\x1a\n"):
        return fail(f"crop_region 检查失败：{cropped.get('error') or '不是有效 PNG'}")
    if "Self Test Title" not in (cropped.get("text") or ""):
        return fail(f"crop_region 文本检查失败：{cropped.get('text')!r}")

    # 组合命令：page_bundle（渲染 + 行坐标一次完成）
    bundle_png = base / "pb-selftest-bundle.png"
    bundled = cmd_page_bundle({"path": str(sample), "page": 1, "scale": 1.0, "out": str(bundle_png)})
    if not bundled.get("ok") or not _png_bytes(bundle_png).startswith(b"\x89PNG\r\n\x1a\n"):
        return fail(f"page_bundle 检查失败：{bundled.get('error') or '不是有效 PNG'}")
    if len(bundled.get("lines") or []) < 3 or (bundled.get("pixelWidth"), bundled.get("pixelHeight")) != (400, 360):
        return fail(f"page_bundle 结果异常：lines={len(bundled.get('lines') or [])} px={bundled.get('pixelWidth')}x{bundled.get('pixelHeight')}")

    # 常驻 worker LRU 缓存：复用、无文件锁可删、超限淘汰关闭旧句柄
    global _WORKER_MODE
    prev_mode = _WORKER_MODE
    _WORKER_MODE = True
    try:
        with use_doc({"path": str(sample)}) as d1:
            with use_doc({"path": str(sample)}) as d2:
                if d1 is not d2:
                    return fail("LRU 缓存检查失败：同文件重复打开未命中缓存")
        if len(_DOC_CACHE) != 1:
            return fail(f"LRU 缓存计数不对：{len(_DOC_CACHE)}")
        # 触发 LRU 上限（8）淘汰，验证最旧句柄被干净关闭且缓存不持有 Windows 文件锁
        oldest_doc = d1
        extra_paths = []
        for idx in range(_DOC_CACHE_MAX):
            p = base / f"pb-selftest-lru-{idx}.pdf"
            p.write_bytes(sample.read_bytes())
            extra_paths.append(p)
            with use_doc({"path": str(p)}) as _:
                pass
        if len(_DOC_CACHE) != _DOC_CACHE_MAX or not getattr(oldest_doc, "is_closed", False):
            return fail(f"LRU 淘汰检查失败：len={len(_DOC_CACHE)} closed={getattr(oldest_doc, 'is_closed', False)}")
        # 同 size + 同 mtime 覆盖内容时，内容摘要必须触发失效并关闭旧句柄
        same_stat = base / "pb-selftest-same-stat.pdf"
        raw_a = sample.read_bytes()
        same_stat.write_bytes(raw_a)
        st_a = same_stat.stat()
        with use_doc({"path": str(same_stat)}) as da:
            pass
        # 构造等长不同内容（替换等长 ASCII 文本）并还原原 mtime
        patched = raw_a.replace(b"Self Test Title", b"Same Stat Title", 1)
        if len(patched) == len(raw_a) and patched != raw_a:
            same_stat.write_bytes(patched)
            os.utime(same_stat, ns=(st_a.st_atime_ns, st_a.st_mtime_ns))
            with use_doc({"path": str(same_stat)}) as db:
                if db is da or not getattr(da, "is_closed", False):
                    return fail("LRU 同 size/mtime 替换未失效旧句柄")
        # 缓存中的文件在 Windows 下仍可立即删除（不锁句柄）
        extra_paths[-1].unlink()
    finally:
        _close_doc_cache()
        _WORKER_MODE = prev_mode

    checks = [f"info: pages={pages} hasText={info['hasText']} toc={len(info['toc'])}",
              f"text: page1 blocks={len(blocks)}",
              f"render: bytes={len(data)} {render['width']}x{render['height']}",
              f"outline: items={len(outline['items'])}",
              f"figures: {len(items)} items label={items[0].get('label')}",
              f"render clip: bytes={len(clip_data)} {clip['width']}x{clip['height']}",
              f"rotated figures: {len(rot_items)} items page={rot_items[0].get('page')}",
              f"clip_text: {len(clip_texts)} rects title={clip_texts[0][:24]!r}",
              f"page_lines: {len(line_items)} lines {lines['width']}x{lines['height']}",
              f"crop_region: bytes={cropped['bytes']} text={cropped['text'][:24]!r}",
              f"page_bundle: bytes={bundled['bytes']} lines={len(bundled['lines'])}",
              f"split: pages={split['pages']} bytes={cut.stat().st_size}",
              f"zhpdf: {zh['blocks']} blocks text={zh['pages']}pp size={zh_pdf.stat().st_size}",
              f"rotated: text={rot_page['w']}x{rot_page['h']} lines={rot_lines['width']}x{rot_lines['height']} zh={rot_zh['blocks']}",
              f"duplicate text: {dup['blocks']} block placed at the given rect",
              f"sample={sample}"]
    return {"ok": True, "checks": checks, "ms": int((time.perf_counter() - started) * 1000)}


def _page_text_lines(page):
    """页面上真实的文本行（PDF 原生坐标，未旋转）：用它们定位/擦除，比信版面模型的 bbox 准。"""
    lines = []
    for block in page.get_text("dict").get("blocks", []):
        for line in block.get("lines", []):
            text, char_sizes, _bold = _join_spans(line.get("spans", []))
            if text == "":
                continue
            lines.append({
                "rect": fitz.Rect(line["bbox"]),
                "text": text,
                "size": (sum(char_sizes) / len(char_sizes)) if char_sizes else 0.0,
            })
    return lines


def _norm_text(value):
    return re.sub(r"\s+", "", str(value or "")).lower()


def _similarity(a, b):
    if not a or not b:
        return 0.0
    return difflib.SequenceMatcher(None, a, b).ratio()


def _line_near(rect, box, pad=8.0):
    """这一行是不是落在块框附近（块框本身有十几 pt 偏移，所以放宽一点）。"""
    centre_y = (rect.y0 + rect.y1) / 2
    centre_x = (rect.x0 + rect.x1) / 2
    if box.y0 - pad <= centre_y <= box.y1 + pad and box.x0 - pad <= centre_x <= box.x1 + pad:
        return True
    overlap = min(box.y1, rect.y1) - max(box.y0, rect.y0)
    return overlap >= max(2.0, (rect.y1 - rect.y0) * 0.7)


def _match_block_lines(source, lines, taken=None, box=None):
    """把块对回 PDF 的真实行。

    块文字是这些行按顺序拼出来的，所以「按内容找一段连续行」比按坐标靠谱；
    但同一页可能有完全相同的句子（页眉、表头、重复图注），所以先按块框收窄候选，
    再按分数 + 到块框中心的距离决胜，避免把中文写到另一处一模一样的文字上。
    """
    target = _norm_text(source)
    if len(target) < 4 or not lines:
        return []
    guard = taken if taken is not None else set()
    centre_y = (box.y0 + box.y1) / 2 if box is not None else 0.0
    starts = []
    for index, line in enumerate(lines):
        if index in guard:
            continue
        if box is not None and not _line_near(line["rect"], box):
            continue
        head = _norm_text(line["text"])
        if len(head) < 4:
            continue
        probe = head[: min(len(head), 24)]
        pos = target.find(probe)
        if pos >= 0:
            # 从这一行开始拼，只接受和块文字前半段对得上的起点
            starts.append((index, pos))
    best = (0.0, None, float("inf"))
    for index, pos in starts:
        acc = ""
        picked = []
        cursor = index
        while cursor < len(lines) and len(acc) < len(target) * 1.2:
            if cursor in guard:
                cursor += 1
                continue
            nxt = _norm_text(lines[cursor]["text"])
            cursor += 1
            if nxt == "":
                continue
            acc += nxt
            picked.append(lines[cursor - 1])
            if len(acc) < len(target) * 0.6:
                continue
            score = _similarity(acc, target)
            if score >= 0.62:
                first = picked[0]["rect"]
                distance = abs(((first.y0 + first.y1) / 2) - centre_y) if box is not None else 0.0
                if score > best[0] + 1e-6 or (abs(score - best[0]) <= 1e-6 and distance < best[2]):
                    best = (score, list(picked), distance)
            if score >= 0.995:
                break
    return best[1] if best[0] >= 0.62 else []


ZH_FONT_CANDIDATES = [
    os.environ.get("DSH_PAPER_ZH_FONT", ""),
    "C:/Windows/Fonts/simhei.ttf",
    "C:/Windows/Fonts/Deng.ttf",
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/simsun.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Supplemental/Songti.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
]
_zh_font_cache = {}


def _zh_font():
    """找一个既有中文、拉丁字母又按比例排版的字体。

    PyMuPDF 内置的 china-s 把拉丁字母也画成全角，英文单词会变成 "G P T - 4"，
    所以优先用系统字体；找不到才退回内置字体。
    """
    if "value" in _zh_font_cache:
        return _zh_font_cache["value"]
    picked = ""
    for item in ZH_FONT_CANDIDATES:
        if not item:
            continue
        try:
            if Path(item).is_file():
                picked = item
                break
        except OSError:
            continue
    _zh_font_cache["value"] = picked
    return picked


PROTECTED_ZH_KINDS = {"formula", "figure", "table", "algorithm", "byline", "author"}


def _fit_text(page, box, text, start_size, lineheight, fontname="china-s", font_file=""):
    """从原字号往下试，返回 (字号, 是否放得下)。"""
    size = max(6.5, min(float(start_size), 13.0))
    probe = fitz.open()
    try:
        probe_page = probe.new_page(width=page.rect.width, height=page.rect.height)
        if font_file:
            try:
                probe_page.insert_font(fontname=fontname, fontfile=font_file)
            except Exception:
                fontname = "china-s"
        while size >= 6.5:
            rc = probe_page.insert_textbox(box, text, fontname=fontname, fontsize=size,
                                           lineheight=lineheight, align=0)
            if rc >= 0:
                return size, True
            size -= 0.5
    finally:
        probe.close()
    return 6.5, False


def _measure_required_height(probe_page, width, text, fontsize, lineheight, fontname="china-s"):
    tall_h = 100000.0
    tall = fitz.Rect(0, 0, max(1.0, float(width)), tall_h)
    rc = probe_page.insert_textbox(tall, text, fontname=fontname, fontsize=fontsize,
                                   lineheight=lineheight, align=0)
    return max(0.0, tall_h - rc)


def _fit_text_adaptive(probe_page, box, text, start_size, lineheight, fontname="china-s",
                       min_font_size=5.5):
    """自适应防溢出重排：二分查找最优字号（下限 min_font_size）+ 行高微调。

    返回 (fontsize, lineheight, fits, was_scaled)。
    """
    min_fs = max(3.0, min(float(min_font_size), 13.0))
    max_fs = max(min_fs, min(float(start_size), 13.0))
    base_lh = max(1.05, float(lineheight))
    min_lh = min(base_lh, 1.05)

    if probe_page.insert_textbox(box, text, fontname=fontname, fontsize=max_fs,
                                 lineheight=base_lh, align=0) >= 0:
        return max_fs, base_lh, True, False

    if probe_page.insert_textbox(box, text, fontname=fontname, fontsize=min_fs,
                                 lineheight=base_lh, align=0) >= 0:
        lo, hi = min_fs, max_fs
        for _ in range(12):
            mid = (lo + hi) / 2.0
            if probe_page.insert_textbox(box, text, fontname=fontname, fontsize=mid,
                                         lineheight=base_lh, align=0) >= 0:
                lo = mid
            else:
                hi = mid
        chosen = max(min_fs, math.floor(lo * 20.0) / 20.0)
        if probe_page.insert_textbox(box, text, fontname=fontname, fontsize=chosen,
                                     lineheight=base_lh, align=0) < 0:
            chosen = min_fs
        return chosen, base_lh, True, chosen < max_fs - 1e-4

    if min_lh < base_lh - 1e-4 and probe_page.insert_textbox(
        box, text, fontname=fontname, fontsize=min_fs, lineheight=min_lh, align=0
    ) >= 0:
        lo_lh, hi_lh = min_lh, base_lh
        for _ in range(10):
            mid_lh = (lo_lh + hi_lh) / 2.0
            if probe_page.insert_textbox(box, text, fontname=fontname, fontsize=min_fs,
                                         lineheight=mid_lh, align=0) >= 0:
                lo_lh = mid_lh
            else:
                hi_lh = mid_lh
        chosen_lh = max(min_lh, math.floor(lo_lh * 100.0) / 100.0)
        if probe_page.insert_textbox(box, text, fontname=fontname, fontsize=min_fs,
                                     lineheight=chosen_lh, align=0) < 0:
            chosen_lh = min_lh
        return min_fs, chosen_lh, True, True

    return min_fs, min_lh, False, False


def _apply_zh_overlay(doc, pages, *, lineheight=1.3, auto_fit=False, min_font_size=5.5):
    """将译文按块匹配回 PDF 行并覆盖写入 doc（原地修改传入的 doc）。"""
    font_file = _zh_font()
    font_name = "zhbody" if font_file else "china-s"
    failures = []
    overflow_blocks = []
    auto_scaled = 0

    def skip(page_number, reason, count=1):
        if len(failures) < 12:
            failures.append({"page": page_number, "reason": reason})
        return count

    written = 0
    skipped = 0
    min_fs = max(3.0, min(float(min_font_size), 13.0))
    base_lh = max(1.05, float(lineheight))
    min_lh = min(base_lh, 1.05)

    probe_doc = fitz.open()
    try:
        for item in pages:
            if not isinstance(item, dict):
                continue
            try:
                page_number = int(item.get("n") or 0)
            except (TypeError, ValueError):
                continue
            if page_number < 1 or page_number > doc.page_count:
                skipped += skip(page_number, "原文页码超出范围")
                continue
            page = doc[page_number - 1]
            blocks = item.get("blocks")
            if not isinstance(blocks, list) or not blocks:
                continue
            prepared = []
            for block in blocks:
                if not isinstance(block, dict):
                    skipped += 1
                    continue
                kind = str(block.get("kind") or "body").strip().lower()
                if kind in PROTECTED_ZH_KINDS:
                    continue
                rect = block.get("rect")
                text = str(block.get("text") or "").strip()
                source = str(block.get("source") or "").strip() or text
                block_id = str(block.get("blockId") or block.get("id") or "")
                if not isinstance(rect, list) or len(rect) != 4 or text == "":
                    skipped += 1
                    continue
                try:
                    values = [float(value) for value in rect]
                except (TypeError, ValueError):
                    skipped += 1
                    continue
                prepared.append({
                    "rect": values,
                    "text": text,
                    "source": source,
                    "blockId": block_id,
                    "kind": kind or "body",
                })
            prepared.sort(key=lambda block: (block["rect"][1], block["rect"][0]))
            if not prepared:
                continue

            native = fitz.Rect(0, 0, *_native_size(page))
            lines = _page_text_lines(page)
            image_rects = []
            try:
                for img_info in page.get_image_info() or []:
                    bbox = img_info.get("bbox")
                    if bbox and len(bbox) == 4:
                        ir = fitz.Rect(*bbox)
                        if not ir.is_empty and ir.width > 1 and ir.height > 1:
                            image_rects.append(ir)
            except Exception:
                pass

            probe_page = probe_doc.new_page(
                width=max(native.width, page.rect.width, 1.0),
                height=max(native.height, page.rect.height, 1.0),
            )
            probe_font_name = font_name
            if font_file:
                try:
                    probe_page.insert_font(fontname="zhbody", fontfile=font_file)
                except Exception:
                    probe_font_name = "china-s"

            claimed = set()
            erases = []
            draws = []
            for block in prepared:
                box = fitz.Rect(*block["rect"]) * page.derotation_matrix
                box = box & native
                if box.is_empty or box.width <= 1 or box.height <= 1:
                    skipped += skip(page_number, "文字框不在有效页内")
                    continue
                cluster = _match_block_lines(block["source"], lines, claimed, box)
                if not cluster:
                    skipped += skip(page_number, "无法定位原文行")
                    continue
                cluster_indices = set()
                for index, line in enumerate(lines):
                    if any(line is picked for picked in cluster):
                        claimed.add(index)
                        cluster_indices.add(index)
                union = fitz.Rect(cluster[0]["rect"])
                for line in cluster[1:]:
                    union |= line["rect"]
                for index, line in enumerate(lines):
                    if index in claimed:
                        continue
                    center_line = (line["rect"].y0 + line["rect"].y1) / 2
                    center_union = (union.y0 + union.y1) / 2
                    if abs(center_line - center_union) <= max(2.5, line["rect"].height * 0.25):
                        if line["rect"].x1 > union.x0 - 2 and line["rect"].x0 < union.x1 + 2:
                            union |= line["rect"]
                            claimed.add(index)
                            cluster_indices.add(index)
                erase = fitz.Rect(union.x0 - 1.2, union.y0 - 1.2, union.x1 + 1.2, union.y1 + 1.2) & native
                for other in prepared:
                    if other is block:
                        continue
                    other_box = (fitz.Rect(*other["rect"]) * page.derotation_matrix) & native
                    if other_box.is_empty:
                        continue
                    if other_box.y1 > erase.y0 + 1 and other_box.y0 < erase.y1 - 1:
                        if other_box.x0 >= union.x1 - 1:
                            erase.x1 = min(erase.x1, other_box.x0 - 1.0)
                        elif other_box.x1 <= union.x0 + 1:
                            erase.x0 = max(erase.x0, other_box.x1 + 1.0)
                if erase.is_empty or erase.width <= 1 or erase.height <= 1:
                    for index in cluster_indices:
                        claimed.discard(index)
                    skipped += skip(page_number, "文字框不在有效页内")
                    continue

                sizes = [line["size"] for line in cluster if line["size"] > 0]
                base = sum(sizes) / len(sizes) if sizes else max(7.5, union.height / len(cluster) * 0.75)

                target = erase
                chosen_lh = lineheight
                was_scaled = False
                if auto_fit:
                    size, chosen_lh, fits, was_scaled = _fit_text_adaptive(
                        probe_page, erase, block["text"], base, lineheight, probe_font_name, min_fs
                    )
                else:
                    size, fits = _fit_text(page, erase, block["text"], base, lineheight, font_name, font_file)

                if not fits:
                    limit = native.y1 - 6.0
                    for other in prepared:
                        other_box = (fitz.Rect(*other["rect"]) * page.derotation_matrix) & native
                        if other_box.is_empty:
                            continue
                        if (other_box.x1 > erase.x0 + 1 and other_box.x0 < erase.x1 - 1
                                and other_box.y0 > erase.y1 + 1):
                            limit = min(limit, other_box.y0 - 2.0)
                    for idx, line in enumerate(lines):
                        if idx in claimed:
                            continue
                        lr = line["rect"]
                        if lr.x1 > erase.x0 + 1 and lr.x0 < erase.x1 - 1 and lr.y0 > erase.y1 - 1:
                            limit = min(limit, lr.y0 - 2.0)
                    for ir in image_rects:
                        if ir.x1 > erase.x0 + 1 and ir.x0 < erase.x1 - 1 and ir.y0 > erase.y1 - 1:
                            limit = min(limit, ir.y0 - 2.0)
                    extra = min(28.0, max(0.0, limit - erase.y1))
                    if extra > 2.0:
                        target = fitz.Rect(erase.x0, erase.y0, erase.x1, erase.y1 + extra)
                        if auto_fit:
                            size, chosen_lh, fits, was_scaled = _fit_text_adaptive(
                                probe_page, target, block["text"], base, lineheight, probe_font_name, min_fs
                            )
                        else:
                            size, fits = _fit_text(page, target, block["text"], base, lineheight, font_name, font_file)

                if not fits:
                    if auto_fit:
                        req_h = _measure_required_height(
                            probe_page, target.width, block["text"], min_fs, min_lh, probe_font_name
                        )
                        overflow_blocks.append({
                            "page": page_number,
                            "blockId": block["blockId"],
                            "kind": block["kind"],
                            "minFontSize": round(min_fs, 2),
                            "requiredHeight": round(req_h, 2),
                            "boxHeight": round(target.height, 2),
                        })
                    skipped += skip(page_number, "译文放不进原版面")
                    for index in cluster_indices:
                        claimed.discard(index)
                    continue

                if auto_fit and was_scaled:
                    auto_scaled += 1
                erases.append(erase)
                draws.append((target, block["text"], size, chosen_lh, block["blockId"], block["kind"]))

            if not draws:
                continue
            for erase in erases:
                page.add_redact_annot(erase, fill=None)
            try:
                page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE, graphics=fitz.PDF_REDACT_LINE_ART_NONE)
            except TypeError:
                page.apply_redactions(images=fitz.PDF_REDACT_IMAGE_NONE)
            for box, _text, _size, _lh, _bid, _kind in draws:
                page.draw_rect(box, color=None, fill=(1, 1, 1), overlay=True)
            page_font_name = font_name
            if font_file:
                try:
                    page.insert_font(fontname="zhbody", fontfile=font_file)
                except Exception:
                    page_font_name = "china-s"
            for box, text, size, lh, bid, kind in draws:
                rc = page.insert_textbox(box, text, fontname=page_font_name, fontsize=size,
                                         lineheight=lh, align=0, color=(0, 0, 0))
                if rc < 0:
                    if auto_fit:
                        req_h = _measure_required_height(
                            probe_page, box.width, text, min_fs, min_lh, probe_font_name
                        )
                        overflow_blocks.append({
                            "page": page_number,
                            "blockId": bid,
                            "kind": kind,
                            "minFontSize": round(min_fs, 2),
                            "requiredHeight": round(req_h, 2),
                            "boxHeight": round(box.height, 2),
                        })
                    skipped += skip(page_number, "实际写入时译文放不进原版面")
                    continue
                written += 1
    finally:
        probe_doc.close()
    return written, skipped, failures, auto_scaled, overflow_blocks


def _save_pdf_atomic(doc, out_path, expected_pages):
    try:
        doc.subset_fonts()
    except Exception:
        pass
    target = Path(out_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + ".tmp")
    try:
        doc.save(str(tmp), garbage=3, deflate=True)
    except Exception as exc:
        raise ArgsError(f"保存中文版失败：{exc}") from exc
    try:
        os.replace(tmp, target)
        _evict_cached_path(target)
    except OSError as exc:
        raise ArgsError(f"写入中文版失败：{exc}") from exc
    with fitz.open(str(target)) as verified:
        if verified.page_count != expected_pages:
            raise ArgsError("中文版 PDF 页数与预期不一致")
    return target


def _apply_toc_safe(out_doc, toc_items):
    if not toc_items:
        return
    try:
        out_doc.set_toc(toc_items)
        return
    except Exception:
        pass
    simple = [[int(item[0]), str(item[1]), int(item[2])] for item in toc_items if len(item) >= 3]
    if simple:
        try:
            out_doc.set_toc(simple)
        except Exception:
            pass


def _remap_interleaved_toc(orig_doc, out_doc, orig_pages):
    raw_toc = orig_doc.get_toc(simple=False) or []
    remapped = []
    for item in raw_toc:
        if len(item) < 3:
            continue
        lvl, title, page_no = item[0], item[1], int(item[2])
        new_page = (2 * page_no - 1) if 1 <= page_no <= orig_pages else page_no
        if len(item) > 3 and isinstance(item[3], dict):
            dest = dict(item[3])
            dest.pop("xref", None)
            if isinstance(dest.get("page"), int) and 0 <= dest["page"] < orig_pages:
                dest["page"] = 2 * dest["page"]
            remapped.append([lvl, title, new_page, dest])
        else:
            remapped.append([lvl, title, new_page])
    _apply_toc_safe(out_doc, remapped)


def _copy_toc(orig_doc, out_doc, orig_pages):
    raw_toc = orig_doc.get_toc(simple=False) or []
    copied = []
    for item in raw_toc:
        if len(item) < 3:
            continue
        lvl, title, page_no = item[0], item[1], int(item[2])
        if len(item) > 3 and isinstance(item[3], dict):
            dest = dict(item[3])
            dest.pop("xref", None)
            copied.append([lvl, title, page_no, dest])
        else:
            copied.append([lvl, title, page_no])
    _apply_toc_safe(out_doc, copied)


def cmd_zhpdf(args):
    """把译文写回原版面，产出中文版 PDF（右栏渲染它就和原文逐页对齐）。

    参数：{path, out, pages:[{n, blocks:[{rect:[x,y,x2,y2], text, source?, blockId?, kind?}]}], lineheight?, autoFit?, minFontSize?}
    """
    doc = open_doc(args)
    try:
        out = str(args.get("out") or "").strip()
        if out == "":
            raise ArgsError("缺少 out 参数")
        pages = args.get("pages")
        if not isinstance(pages, list) or not pages:
            raise ArgsError("缺少 pages 参数")
        lineheight = float(args.get("lineheight") or 1.3)
        auto_fit = bool(args.get("autoFit", False))
        min_font_size = float(args.get("minFontSize") if args.get("minFontSize") is not None else 5.5)
        written, skipped, failures, auto_scaled, overflow_blocks = _apply_zh_overlay(
            doc, pages, lineheight=lineheight, auto_fit=auto_fit, min_font_size=min_font_size
        )
        target = _save_pdf_atomic(doc, out, doc.page_count)
        return {
            "ok": True,
            "mode": "zh-only",
            "path": str(target),
            "blocks": written,
            "writtenBlocks": written,
            "skipped": skipped,
            "pages": int(doc.page_count),
            "origPages": int(doc.page_count),
            "failures": failures,
            "autoScaledBlocks": auto_scaled,
            "overflowBlocks": overflow_blocks,
        }
    finally:
        doc.close()


def cmd_build_bilingual_pdf(args):
    """生成双语 PDF：zh-only / interleaved（2N 逐页交替）/ side-by-side（N 双倍宽并排）。"""
    out = str(args.get("out") or "").strip()
    if out == "":
        raise ArgsError("缺少 out 参数")
    pages = args.get("pages")
    if not isinstance(pages, list) or not pages:
        raise ArgsError("缺少 pages 参数")
    mode = str(args.get("mode") or "zh-only").strip().lower()
    if mode not in ("zh-only", "interleaved", "side-by-side"):
        raise ArgsError(f"不支持的双语导出模式：{mode}")
    lineheight = float(args.get("lineheight") or 1.3)
    auto_fit = True if args.get("autoFit") is None else bool(args.get("autoFit"))
    min_font_size = float(args.get("minFontSize") if args.get("minFontSize") is not None else 5.5)

    if mode == "zh-only":
        return cmd_zhpdf({**args, "autoFit": auto_fit, "minFontSize": min_font_size})

    zh_doc = open_doc(args)
    out_doc = None
    try:
        written, skipped, failures, auto_scaled, overflow_blocks = _apply_zh_overlay(
            zh_doc, pages, lineheight=lineheight, auto_fit=auto_fit, min_font_size=min_font_size
        )
        try:
            zh_doc.subset_fonts()
        except Exception:
            pass
        with use_doc(args) as orig_doc:
            orig_pages = int(orig_doc.page_count)
            out_doc = fitz.open()
            if mode == "interleaved":
                for idx in range(orig_pages):
                    out_doc.insert_pdf(orig_doc, from_page=idx, to_page=idx)
                    out_doc.insert_pdf(zh_doc, from_page=idx, to_page=idx)
                _remap_interleaved_toc(orig_doc, out_doc, orig_pages)
                expected_pages = orig_pages * 2
            else:
                for idx in range(orig_pages):
                    orig_page = orig_doc[idx]
                    orig_w = float(orig_page.rect.width)
                    orig_h = float(orig_page.rect.height)
                    out_page = out_doc.new_page(width=orig_w * 2.0, height=orig_h)
                    out_page.show_pdf_page(fitz.Rect(0, 0, orig_w, orig_h), orig_doc, idx)
                    out_page.show_pdf_page(fitz.Rect(orig_w, 0, orig_w * 2.0, orig_h), zh_doc, idx)
                _copy_toc(orig_doc, out_doc, orig_pages)
                expected_pages = orig_pages
            target = _save_pdf_atomic(out_doc, out, expected_pages)
            return {
                "ok": True,
                "mode": mode,
                "path": str(target),
                "blocks": written,
                "writtenBlocks": written,
                "skipped": skipped,
                "pages": expected_pages,
                "origPages": orig_pages,
                "failures": failures,
                "autoScaledBlocks": auto_scaled,
                "overflowBlocks": overflow_blocks,
            }
    finally:
        if out_doc is not None:
            _close_doc_quietly(out_doc)
        _close_doc_quietly(zh_doc)


HANDLERS = {"info": cmd_info, "text": cmd_text, "outline": cmd_outline,
            "render": cmd_render, "figures": cmd_figures,
            "clip_text": cmd_clip_text, "page_lines": cmd_page_lines, "split": cmd_split,
            "dual_split": cmd_dual_split,
            "tables": cmd_tables, "zhpdf": cmd_zhpdf,
            "build_bilingual_pdf": cmd_build_bilingual_pdf,
            "crop_region": cmd_crop_region, "page_bundle": cmd_page_bundle}


def _parse_idle_sec(argv):
    raw = os.environ.get("PB_PDF_WORKER_IDLE_SEC")
    for idx, token in enumerate(argv[1:], start=1):
        if token == "--idle-sec" and idx + 1 < len(argv):
            raw = argv[idx + 1]
        elif token.startswith("--idle-sec="):
            raw = token.split("=", 1)[1]
    if raw is None or str(raw).strip() == "":
        return 300.0
    try:
        value = float(raw)
        return value if value >= 0 else 300.0
    except (TypeError, ValueError):
        return 300.0


def _write_json_line(stream, payload):
    stream.write(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n"
    )
    stream.flush()


def _handle_worker_request(raw_line):
    req_id = None
    try:
        try:
            text = raw_line.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw_line.decode("gbk", errors="replace")
        req = json.loads(text)
        if not isinstance(req, dict):
            raise ArgsError("参数不是合法 JSON")
        req_id = req.get("reqId")
        command = str(req.get("command") or "").strip().lower()
        payload = req.get("payload")
        if payload is None:
            payload = {}
        elif not isinstance(payload, dict):
            raise ArgsError("参数不是合法 JSON")
        if command == "ping":
            return {"reqId": req_id, "ok": True, "pong": True,
                    "pid": os.getpid(), "cachedDocs": len(_DOC_CACHE)}, False
        if command == "shutdown":
            return {"reqId": req_id, "ok": True, "shutdown": True}, True
        if not command or command not in HANDLERS:
            raise ArgsError(f"未知命令：{command}")
        with contextlib.redirect_stdout(sys.stderr):
            result = HANDLERS[command](payload)
        if not isinstance(result, dict):
            result = fail("处理失败：返回结果不是对象")
        return {"reqId": req_id, **result}, False
    except ArgsError as exc:
        return {"reqId": req_id, "ok": False, "error": str(exc)}, False
    except Exception as exc:
        traceback.print_exc(file=sys.stderr)
        return {"reqId": req_id, "ok": False, "error": f"处理失败：{exc}"}, False


def run_worker(idle_sec=300.0):
    """常驻 JSONL worker：从 stdin 逐行读取请求，stdout 逐行输出 JSON，空闲超时自动退出。"""
    global _WORKER_MODE
    _WORKER_MODE = True
    out_stream = sys.stdout.buffer
    line_queue = queue.Queue()

    def _stdin_reader():
        try:
            while True:
                raw = sys.stdin.buffer.readline()
                line_queue.put(raw)
                if not raw:
                    break
        except Exception:
            line_queue.put(b"")

    reader = threading.Thread(target=_stdin_reader, name="pdf-stdin-reader", daemon=True)
    reader.start()
    timed_out = False
    try:
        while True:
            try:
                raw = line_queue.get(timeout=idle_sec if idle_sec > 0 else None)
            except queue.Empty:
                timed_out = True
                break
            if not raw:
                break
            if not raw.strip():
                continue
            response, should_stop = _handle_worker_request(raw)
            try:
                _write_json_line(out_stream, response)
            except BrokenPipeError:
                break
            if should_stop:
                break
    finally:
        _close_doc_cache()
        _WORKER_MODE = False
        try:
            out_stream.flush()
            sys.stderr.flush()
        except Exception:
            pass
    if timed_out:
        # Windows 下后台 stdin reader 线程可能阻塞在 CRT readline 上，直接退出避免析构卡住
        os._exit(0)
    return 0


def main(argv):
    if "--worker" in argv[1:]:
        return run_worker(_parse_idle_sec(argv))
    command = argv[1].lower() if len(argv) > 1 else ""
    try:
        if "--self-test" in argv[1:]:
            payload = self_test()
        elif not command:
            payload = fail("缺少命令（info | text | outline | render | figures | clip_text | page_lines | split | tables | zhpdf | build_bilingual_pdf | crop_region | page_bundle）")
        elif command not in HANDLERS:
            payload = fail(f"未知命令：{command}")
        else:
            payload = HANDLERS[command](read_args())
    except ArgsError as exc:
        payload = fail(str(exc))
    except Exception as exc:  # 兜底：意外错误也输出一行 JSON，栈写 stderr
        traceback.print_exc(file=sys.stderr)
        payload = fail(f"处理失败：{exc}")
    # stdout 只写一行 UTF-8 JSON；Windows 管道下 print 会用本地编码，不能用
    _write_json_line(sys.stdout.buffer, payload)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
