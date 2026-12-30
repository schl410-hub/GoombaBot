#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
GoombaBot API 미러 (2026-12-30-s3-v2.3)
---------------------------------------
GitHub Actions 에서 20분마다 실행되어 mabimobi.life 의 11개 엔드포인트를
`data/live/` 에 JSON 으로 저장한다. 봇은 raw.githubusercontent.com 의 이 파일들을
1순위로 읽어, 폰/중계 Worker 에서 403 이 나도 데이터를 받는다.

규칙
- 브라우저(Android Chrome) UA + Accept/Referer/Origin 헤더로 요청한다(원본 Cloudflare 는 비브라우저 UA 를 403 차단).
- 응답이 유효한 JSON 이고 비어 있지 않을 때만 해당 파일을 덮어쓴다. 실패한 엔드포인트는 기존 파일을 그대로 유지한다.
- 내용이 바뀐 파일만 쓴다(같으면 mtime/내용 그대로). meta.json 도 바뀐 게 있을 때만 갱신된다.
- 시세(/market/prices)는 500개씩 페이지를 끝까지 받아 전 품목(약 3,500여 건)을 하나의 파일로 합친다.
  봇의 !시세 는 전체 품목 목록을 검색하므로 100건 기본 응답만으로는 부족하다.
- 환경변수: MIRROR_BASE_URL, MIRROR_OUT_DIR, MIRROR_TIMEOUT, MIRROR_NOW(테스트용 ISO 시각), MIRROR_SKIP_SLEEP=1
"""
import datetime
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE = os.environ.get("MIRROR_BASE_URL", "https://mabimobi.life/d/api/v1").rstrip("/")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("MIRROR_OUT_DIR") or os.path.normpath(os.path.join(HERE, "..", "data", "live"))
TIMEOUT = float(os.environ.get("MIRROR_TIMEOUT", "45"))
NOW_OVERRIDE = os.environ.get("MIRROR_NOW")
SKIP_SLEEP = os.environ.get("MIRROR_SKIP_SLEEP") == "1"

UA = ("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36")
HEADERS = {
    "User-Agent": UA,
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cache-Control": "no-cache",
    "Pragma": "no-cache",
    "Referer": "https://mabimobi.life/",
    "Origin": "https://mabimobi.life",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "cross-site",
}

# 봇 config.endpoints 와 1:1 대응 (11개 진단 대상)
ENDPOINTS = [
    {"name": "runes", "path": "/runes", "file": "runes.json"},
    {"name": "runeWords", "path": "/rune-words/catalog", "file": "rune-words.json"},
    {"name": "enchants", "path": "/enchants", "file": "enchants.json"},
    {"name": "artifacts", "path": "/artifacts", "file": "artifacts.json"},
    {"name": "titles", "path": "/titles/catalog", "file": "titles.json"},
    {"name": "items", "path": "/items", "file": "items.json"},
    {"name": "notices", "path": "/notices", "file": "notices.json"},
    {"name": "maintenanceStatus", "path": "/maintenance-status", "file": "maintenance-status.json"},
    {"name": "deepHoleConfig", "path": "/deep-hole-config", "file": "deep-hole-config.json"},
    {"name": "mainArticles", "path": "/main/articles", "file": "main-articles.json"},
    {"name": "marketPrices", "path": "/market/prices", "file": "market-prices.json", "special": "market"},
]

# 시세 미러는 봇이 실제로 쓰는 필드만 남긴다 (전체 응답 1.67MB → 약 0.77MB, 저장소/다운로드 절약).
# !시세 는 name/min_price/kind_id/total_count 만 쓰고, 향후 !시세알림 용으로 등락률·희귀도를 남겨 둔다.
MARKET_SORT = "pct_change_24h_desc"
MARKET_PAGE_LIMIT = 500
MARKET_MAX_PAGES = 30
MARKET_KEEP_FIELDS = [
    "id", "kind_id", "rarity", "name", "parent_category",
    "min_price", "total_count", "is_sold_out", "pct_change_24h", "pct_change_7d",
]


def now_iso():
    if NOW_OVERRIDE:
        return NOW_OVERRIDE
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def http_get(url):
    """(status_code or None, body_bytes, error_message)"""
    req = urllib.request.Request(url, headers=HEADERS, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:
            body = res.read()
            if (res.headers.get("Content-Encoding") or "").lower() == "gzip":
                body = gzip.decompress(body)
            return res.status, body, None
    except urllib.error.HTTPError as e:
        try:
            body = e.read()
        except Exception:
            body = b""
        return e.code, body, "HTTP %d" % e.code
    except Exception as e:  # timeout, DNS, connection reset ...
        return None, b"", "%s: %s" % (type(e).__name__, e)


def is_valid_payload(data):
    """유효한 JSON 이고 비어 있지 않은지. 배열이 있으면 그중 하나라도 비어 있지 않아야 한다."""
    if isinstance(data, list):
        return len(data) > 0
    if isinstance(data, dict):
        arrays = [v for v in data.values() if isinstance(v, list)]
        if arrays:
            return any(len(a) > 0 for a in arrays)
        return len(data) > 0
    return False


def count_of(data):
    if isinstance(data, list):
        return len(data)
    if isinstance(data, dict):
        for key in ("total", "items", "titles", "words", "count"):
            v = data.get(key)
            if isinstance(v, list):
                return len(v)
            if isinstance(v, int):
                return v
        arrays = [v for v in data.values() if isinstance(v, list)]
        if arrays:
            return len(arrays[0])
    return 0


def fetch_simple(path):
    url = BASE + path
    code, body, err = http_get(url)
    if code != 200:
        return None, code, err or ("HTTP %s" % code)
    try:
        data = json.loads(body.decode("utf-8-sig"))
    except Exception as e:
        return None, code, "JSON 파싱 실패: %s" % e
    if not is_valid_payload(data):
        return None, code, "응답이 비어 있음"
    return data, code, None


def fetch_market():
    """전체 품목을 500개씩 끝까지 받아 합친다. 한 페이지라도 실패하면 실패로 처리(기존 파일 유지)."""
    items = []
    seen = set()
    total = None
    extra = {}
    pages = 0
    offset = 0
    last_code = 200
    while pages < MARKET_MAX_PAGES:
        url = "%s/market/prices?sort=%s&limit=%d&offset=%d" % (BASE, MARKET_SORT, MARKET_PAGE_LIMIT, offset)
        code, body, err = http_get(url)
        last_code = code
        if code != 200:
            return None, code, "시세 %d페이지 실패: %s" % (pages + 1, err or ("HTTP %s" % code))
        try:
            data = json.loads(body.decode("utf-8-sig"))
        except Exception as e:
            return None, code, "시세 %d페이지 JSON 파싱 실패: %s" % (pages + 1, e)
        page_items = data.get("items") if isinstance(data, dict) else None
        if not isinstance(page_items, list):
            return None, code, "시세 응답에 items 배열이 없음"
        if pages == 0:
            total = data.get("total")
            for key in ("categories", "series", "rune_tiers"):
                if data.get(key) is not None:
                    extra[key] = data[key]
        for it in page_items:
            if not isinstance(it, dict):
                continue
            iid = it.get("id")
            if iid is not None:
                if iid in seen:
                    continue
                seen.add(iid)
            compact = {}
            for key in MARKET_KEEP_FIELDS:
                if key in it:
                    compact[key] = it[key]
            items.append(compact)
        pages += 1
        offset += len(page_items)
        if len(page_items) < MARKET_PAGE_LIMIT:
            break
        if isinstance(total, int) and offset >= total:
            break
        if not SKIP_SLEEP:
            time.sleep(0.3)
    if not items:
        return None, last_code, "시세 품목이 비어 있음"
    out = {"items": items, "total": len(items), "mirroredPages": pages, "sort": MARKET_SORT}
    for key, value in extra.items():
        out[key] = value
    return out, 200, None


def read_text(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return None


def read_json(path):
    text = read_text(path)
    if text is None:
        return None
    try:
        return json.loads(text)
    except Exception:
        return None


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    stamp = now_iso()
    meta_path = os.path.join(OUT_DIR, "meta.json")
    old_meta = read_json(meta_path) or {}
    old_endpoints = old_meta.get("endpoints") or {}
    new_endpoints = {}
    results = []
    changed_any = False
    failed = []

    for ep in ENDPOINTS:
        if ep.get("special") == "market":
            data, code, err = fetch_market()
        else:
            data, code, err = fetch_simple(ep["path"])
        prev = old_endpoints.get(ep["name"]) or {}
        out_path = os.path.join(OUT_DIR, ep["file"])

        if data is None:
            failed.append(ep["name"])
            entry = {
                "file": ep["file"],
                "path": ep["path"],
                "status": "error",
                "httpStatus": code,
                "error": str(err)[:300],
                "bytes": prev.get("bytes", 0),
                "updatedAt": prev.get("updatedAt"),
            }
            results.append("[FAIL] %-18s %s (%s)" % (ep["name"], ep["path"], err))
        else:
            text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
            old_text = read_text(out_path)
            if old_text != text:
                with open(out_path, "w", encoding="utf-8") as f:
                    f.write(text)
                updated_at = stamp
                changed_any = True
                status_line = "updated"
            else:
                updated_at = prev.get("updatedAt") or stamp
                status_line = "unchanged"
            entry = {
                "file": ep["file"],
                "path": ep["path"],
                "status": "ok",
                "httpStatus": code,
                "bytes": len(text.encode("utf-8")),
                "updatedAt": updated_at,
                "count": count_of(data),
            }
            results.append("[OK]   %-18s %s %7d bytes (%s, count=%s)" % (
                ep["name"], ep["path"], entry["bytes"], status_line, entry["count"]))
        new_endpoints[ep["name"]] = entry
        if not SKIP_SLEEP:
            time.sleep(0.2)

    new_meta = {
        "schema": "goombabot-api-mirror-v1",
        "source": BASE,
        "updatedAt": stamp if changed_any else (old_meta.get("updatedAt") or stamp),
        "endpoints": new_endpoints,
    }
    new_meta_text = json.dumps(new_meta, ensure_ascii=False, indent=2, sort_keys=False) + "\n"
    old_meta_text = read_text(meta_path)
    meta_changed = old_meta_text != new_meta_text
    if meta_changed:
        with open(meta_path, "w", encoding="utf-8") as f:
            f.write(new_meta_text)

    for line in results:
        print(line)
    print("data/live: %s, meta.json: %s, failed: %s" % (
        "changed" if changed_any else "no changes",
        "written" if meta_changed else "unchanged",
        ", ".join(failed) if failed else "none"))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
