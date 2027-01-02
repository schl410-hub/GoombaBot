(function(){function r(e,n,t){function o(i,f){if(!n[i]){if(!e[i]){var c="function"==typeof require&&require;if(!f&&c)return c(i,!0);if(u)return u(i,!0);var a=new Error("Cannot find module '"+i+"'");throw a.code="MODULE_NOT_FOUND",a}var p=n[i]={exports:{}};e[i][0].call(p.exports,function(r){var n=e[i][1][r];return o(n||r)},p,p.exports,r,e,n,t)}return n[i].exports}for(var u="function"==typeof require&&require,i=0;i<t.length;i++)o(t[i]);return o}return r})()({1:[function(require,module,exports){

/**
 * commands/admin.js
 * --------------------
 * 운영진 전용 진단 명령어(!진단)를 담당한다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

(function () {
  var F = GoombaBot.format;

// Inserted inside the existing admin module; ES5 / MessengerBotR API2.
// Diagnostic only: never changes the transport used by normal commands.
GoombaBot.registerCommand("HTTP진단", {
  category: "관리자", adminOnly: true,
  summary: "미러(1순위)·원본(2순위)·중계(3순위) 응답 본문과 헤더 확인",
  usage: ["!HTTP진단", "!HTTP진단 헤더비교", "!HTTP진단 원본", "!HTTP진단 미러"],
  execute: function (chat) {
    var releaseTag = "2026-12-30-s3-v2.3";
    var mode = String((chat.args || [])[0] || "");
    var origin = mode === "원본";
    var mirrorOnly = mode === "미러";
    var runesPath = String(GoombaBotConfig.endpoints.runes);
    // ⚠️ 2026-12-30-s3-v2.3 - 1순위 미러(raw.githubusercontent.com) → 2순위 원본 직접 → 3순위 중계 Worker
    var originBase = String(GoombaBotConfig.apiBase);
    var relayBase = (GoombaBotConfig.apiFallbackBases && GoombaBotConfig.apiFallbackBases.length)
      ? String(GoombaBotConfig.apiFallbackBases[0]) : String(GoombaBotConfig.apiBase);
    var mirrorBase = String(GoombaBotConfig.apiMirrorBase || "");
    var mirrorFile = (GoombaBotConfig.apiMirrorMap && GoombaBotConfig.apiMirrorMap[runesPath]) ? String(GoombaBotConfig.apiMirrorMap[runesPath]) : "runes.json";
    var mirrorUrl = mirrorBase ? (mirrorBase.replace(/\/+$/, "") + "/" + mirrorFile) : originBase + runesPath;
    var originUrl = originBase + runesPath;
    var relayUrl = relayBase + runesPath;
    function render(label, p, probeUrl) {
      var lines = ["HTTP 진단 " + releaseTag + " / " + label, "URL: " + (probeUrl || originUrl)];
      var status = (p.status !== null && p.status !== undefined) ? p.status : "(없음)";
      lines.push("HTTP: " + status + (p.via ? " · 경로: " + p.via : ""));
      var keys = ["content-type", "server", "cf-ray", "cf-mitigated", "x-relay-upstream-status", "x-relay-duration-ms"];
      for (var i = 0; i < keys.length; i++) {
        if (p.headers && p.headers[keys[i]]) lines.push(keys[i] + ": " + String(p.headers[keys[i]]).substring(0, 200));
      }
      if (p.attempts && p.attempts.length) {
        var at = [];
        for (var j = 0; j < p.attempts.length; j++) {
          var st = (p.attempts[j].status !== null && p.attempts[j].status !== undefined) ? p.attempts[j].status : "ERR";
          at.push(p.attempts[j].via + "=" + st);
        }
        lines.push("시도 경로: " + at.join(" → "));
      }
      if (!p.ok && p.error) lines.push("에러: " + String(p.error).substring(0, 200));
      var body = String(p.body || "");
      if (body) lines.push("본문 앞부분:", body.substring(0, 500));
      chat.reply(lines.join("\n"));
    }
    var fullHeaders = {};
    for (var k in GoombaBotConfig.httpHeaders) {
      if (GoombaBotConfig.httpHeaders.hasOwnProperty(k)) fullHeaders[k] = GoombaBotConfig.httpHeaders[k];
    }
    if (mode === "헤더비교") {
      // 실기기 403 재현: Cloudflare가 Java 기본 UA(Java/1.8.0_292)를 error code 1010으로 막는다
      render("중계 / 브라우저(Android Chrome) 헤더", GoombaBot.http.probe(relayUrl, { headers: fullHeaders }), relayUrl);
      render("중계 / Java 기본 UA (Java/1.8.0_292)", GoombaBot.http.probe(relayUrl, { headers: { "User-Agent": "Java/1.8.0_292" } }), relayUrl);
      render("중계 / 최소 헤더(Android Chrome UA + Accept)", GoombaBot.http.probe(relayUrl, { headers: GoombaBotConfig.httpMinimalHeaders }), relayUrl);
    } else if (origin) {
      render("원본(2순위) / 브라우저(Android Chrome) 헤더", GoombaBot.http.probe(originUrl, { headers: fullHeaders }), originUrl);
    } else if (mirrorOnly) {
      render("미러(1순위) / 브라우저(Android Chrome) 헤더", GoombaBot.http.probe(mirrorUrl, { headers: fullHeaders, timeout: 20000 }), mirrorUrl);
    } else {
      // 기본: 실제 봇이 쓰는 순서 그대로 - 1순위 미러 → 2순위 원본 직접 → 3순위 중계 Worker
      render("미러(1순위) / 브라우저(Android Chrome) 헤더", GoombaBot.http.probe(mirrorUrl, { headers: fullHeaders, timeout: 20000 }), mirrorUrl);
      render("원본(2순위) / 브라우저(Android Chrome) 헤더", GoombaBot.http.probe(originUrl, { headers: fullHeaders }), originUrl);
      render("중계(3순위) / 브라우저(Android Chrome) 헤더", GoombaBot.http.probe(relayUrl, { headers: fullHeaders }), relayUrl);
    }
  }
});


  GoombaBot.registerCommand("진단", {
    category: "관리자", adminOnly: true, summary: "API 연결 상태 확인 (🟢/🔴)", usage: ["!진단", "!진단 [1~9]"],
    detail: { title: F.emoji.admin + " API 진단", examples: ["!진단", "!진단 1"], features: ["요약: 각 API의 🟢성공/🔴실패를 한눈에", "!진단 [번호]: 최상위 형태/키, 배열 추출 개수, 첫 항목의 실제 필드명까지 노출"] },
    execute: function (chat) {
      var targets = [
        { label: "룬", path: GoombaBotConfig.endpoints.runes, timeout: 20000 },
        { label: "룬워드", path: GoombaBotConfig.endpoints.runeWords },
        { label: "인챈트", path: GoombaBotConfig.endpoints.enchants },
        { label: "아티팩트", path: GoombaBotConfig.endpoints.artifacts },
        { label: "칭호", path: GoombaBotConfig.endpoints.titles },
        { label: "아이템", path: GoombaBotConfig.endpoints.items },
        { label: "공지", path: GoombaBotConfig.endpoints.notices },
        { label: "점검상태", path: GoombaBotConfig.endpoints.maintenanceStatus },
        { label: "검은구멍", path: GoombaBotConfig.endpoints.deepHoleConfig },
        { label: "시세", path: GoombaBotConfig.endpoints.marketPrices + "?sort=pct_change_24h_desc&limit=100&offset=0" },
        // 2026-12-30-s3-v2: 공식 공지/이벤트/업데이트는 relay /main/articles 하나로 통일됐다
        // (예전 /nexon-official-* 3경로는 Worker 파싱 셀렉터가 깨져 항상 0건이었음)
        { label: "공식소식", path: GoombaBotConfig.endpoints.mainArticles }
      ];

      var indexArg = parseInt(chat.args[0], 10);
      var singleIndex = !isNaN(indexArg) && indexArg >= 1 && indexArg <= targets.length ? indexArg - 1 : -1;

      if (singleIndex !== -1) {
        var t = targets[singleIndex];
        // ⚠️ 공식공지/이벤트/업데이트는 Worker가 base64로 감싸서 보내므로(jsoup이
        // 순수 텍스트를 오염시키는 문제 우회용) 전용 진단 함수로 풀어서 봐야 한다.
        var r2 = t.base64Wrapped ? GoombaBot.http.inspectBase64Wrapped(t.path, t.timeout) : GoombaBot.http.inspect(t.path, t.timeout);
        var lines = [F.field("URL", r2.url)];
        if (!r2.ok) {
          lines.push(F.field("상태", F.emoji.red + " 실패 (" + r2.stage + ")"));
          if (r2.mirror) lines.push(F.field("시도 순서", "미러(1순위) → 원본(2순위) → 중계(3순위)"));
          if (r2.fallback) {
            lines.push(F.field("원본/중계 폴백", r2.fallback.stage + (r2.fallback.statusCode ? " " + r2.fallback.statusCode : "") + (r2.fallback.via ? " · " + r2.fallback.via : "")));
            if (r2.fallback.error) lines.push(F.field("폴백 에러", String(r2.fallback.error).substring(0, 160)));
          }
          if (r2.statusCode !== undefined && r2.statusCode !== null) lines.push(F.field("HTTP 상태코드", r2.statusCode));
          if (r2.via) lines.push(F.field("요청 경로", r2.via));
          if (r2.responseHeaders) {
            var hk = ["x-relay-upstream-status", "cf-ray", "cf-mitigated", "server", "content-type"];
            var hbits = [];
            for (var hi = 0; hi < hk.length; hi++) {
              if (r2.responseHeaders[hk[hi]]) hbits.push(hk[hi] + "=" + r2.responseHeaders[hk[hi]]);
            }
            if (hbits.length) lines.push(F.field("응답 헤더", hbits.join(" · ").substring(0, 300)));
          }
          if (r2.error) lines.push(F.field("에러", r2.error));
          if (r2.bodyLength !== undefined) lines.push(F.field("응답 전체 길이", r2.bodyLength + "자"));
          if (r2.bodyHead) lines.push("", F.field("응답 앞부분", r2.bodyHead));
          if (r2.bodyTail) lines.push("", F.field("응답 끝부분", r2.bodyTail));
        } else {
          lines.push(F.field("상태", F.emoji.green + " 성공" + (r2.mirror ? " · 미러(1순위)" : (r2.mirrorFailed ? " · 원본/중계 폴백(미러 " + r2.mirrorFailed + ")" : ""))));
          if (r2.via) lines.push(F.field("요청 경로", r2.via));
          lines.push(F.field("최상위 형태", r2.topType));
          if (r2.topKeys) lines.push(F.field("최상위 키", r2.topKeys.join(", ")));
          lines.push(F.field("배열 추출 개수", r2.arrayCount + "건"));
          if (r2.firstItemKeys) lines.push(F.field("첫 항목 실제 필드명", r2.firstItemKeys.join(", ")));
          if (r2.firstItemTitle) lines.push(F.field("첫 항목 제목", r2.firstItemTitle));
          // ⚠️ 공식 공지/이벤트/업데이트처럼 Worker가 HTML을 파싱하는 경우, 0건일 때
          // 원인을 바로 알 수 있도록 Worker가 실어준 디버그 정보를 그대로 보여준다.
          if (r2.debugInfo) {
            lines.push("", F.field("(디버그) 받아온 HTML 길이", r2.debugInfo.htmlLength + "자"));
            if (r2.debugInfo.newsAnchorCount !== undefined) lines.push(F.field("(디버그) News 링크 패턴 발견 개수", r2.debugInfo.newsAnchorCount));
          }
        }
        chat.reply(F.box(F.emoji.admin + " API 진단 - " + t.label, lines));
        return;
      }

      var out = [F.emoji.admin + " API 진단 (요약 - 상세: !진단 1~" + targets.length + ")", "※ 1순위 GitHub 미러(raw) → 2순위 원본 → 3순위 중계", ""];
      for (var i = 0; i < targets.length; i++) {
        var rr = targets[i].base64Wrapped
          ? GoombaBot.http.inspectBase64Wrapped(targets[i].path, targets[i].timeout)
          : GoombaBot.http.inspect(targets[i].path, targets[i].timeout);
        var icon = rr.ok ? F.emoji.green : F.emoji.red;
        var route = rr.ok ? (rr.mirror ? "·미러" : (rr.mirrorFailed ? "·폴백" : (rr.via === "jsoup" || rr.via === "URLConnection" ? "·원본" : ""))) : "";
        var extra = rr.ok ? ("(" + rr.arrayCount + "건" + route + ")") : ("(" + rr.stage + (rr.statusCode ? " " + rr.statusCode : "") + ")");
        out.push("[" + (i + 1) + "] " + icon + " " + targets[i].label + " " + extra);
      }
      // ⚠️ 2027-01-02-s3-v2.3.3 - 자체 백그라운드 타이머 상태 한 줄 추가(위 [1]~[11] 상태 라인은 그대로).
      out.push(GoombaBot._bgTimerStatusLine ? GoombaBot._bgTimerStatusLine() : "배경타이머: 정보 없음");
      chat.reply(out.join("\n"));
    }
  });

  /**
   * ⚠️ 성능 분석 전용 - 기존 검색 명령어(!룬 등)는 전혀 건드리지 않는다. 룬 데이터를
   * 기준으로 "API 호출 → 배열 추출 → 메모리 캐시 적중 → 정확일치 검색"의 각 단계가
   * 실제 기기에서 몇 ms인지 그대로 보여준다. 결과를 보고 어디가 병목인지 판단하는 용도.
   */
  GoombaBot.registerCommand("속도진단", {
    category: "관리자", adminOnly: true, summary: "검색 성능(API호출/배열추출/캐시적중/검색) 단계별 소요시간 측정", usage: ["!속도진단"],
    detail: {
      title: F.emoji.admin + " 속도 진단", examples: ["!속도진단"],
      features: ["룬 데이터를 기준으로 API호출/배열추출/캐시적중/검색 각 단계 소요시간(ms)을 그대로 보여줍니다", "실제 병목이 어디인지 판단하는 용도(코드 수정 없음)"]
    },
    execute: function (chat) {
      var lines = [F.emoji.admin + " 속도 진단 (룬 기준)", ""];

      // ⚠️ 지금까지(봇이 켜진 뒤부터) 각 API가 실제로 몇 번 호출됐는지 - 이 숫자는
      // !속도진단을 실행하기 전부터 누적된 값이다. 이 명령어를 여러 번 실행해도
      // "이전 실행 전"과 "이후" 값을 비교하면 몇 번 늘었는지 알 수 있다.
      var before = {
        runes: GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runes] || 0,
        runeWords: GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runeWords] || 0,
        items: GoombaBot.http.callCounts[GoombaBotConfig.endpoints.items] || 0
      };
      lines.push("\uD83D\uDCCA 지금까지 누적 API 호출 횟수 (이 명령어 실행 전 기준)");
      lines.push("• 룬 API: " + before.runes + "회");
      lines.push("• 룬워드 API: " + before.runeWords + "회");
      lines.push("• 아이템 API: " + before.items + "회");
      lines.push("");

      // ① API 호출 - 캐시를 거치지 않고 getJson()을 직접 호출해서 "지금 이 순간" 실제
      // 네트워크(+JSON파싱)가 얼마나 걸리는지 그대로 잰다.
      // ⚠️ 이 단계는 측정 목적으로 캐시를 일부러 건너뛰는 강제 호출이라, 아래 호출
      // 횟수에 +1이 무조건 반영된다(실제 검색에서는 발생하지 않는 추가 호출).
      var t0 = Date.now();
      var coldJson = null, coldError = null;
      try {
        coldJson = GoombaBot.http.getJson(GoombaBotConfig.endpoints.runes, { timeout: 20000 });
      } catch (e) { coldError = e; }
      var t1 = Date.now();
      lines.push("① API 호출(캐시 안 거침, 지금 직접 요청 - 측정용 강제 호출): " + (t1 - t0) + "ms" + (coldError ? " (실패: " + coldError + ")" : ""));

      // ② 배열 추출 - toArray()가 JSON 구조에서 배열을 뽑아내는 시간(파싱 자체는 이미
      // ①에 포함되어 있어 완전히 분리는 안 되지만, 추가 처리 비용은 이걸로 확인 가능).
      var t2a = Date.now();
      var arr = coldJson ? GoombaBot.http.toArray(coldJson) : [];
      var t2 = Date.now();
      lines.push("② 배열 추출: " + (t2 - t2a) + "ms (" + arr.length + "건)");

      // ③④ 실제 사용 중인 getRunes()(memoize 적용됨)를 연달아 두 번 호출 - 1차는 이번
      // 요청에서 처음이라 디스크캐시나 네트워크를 탈 수 있고, 2차는 메모리캐시 적중을
      // 기대한다. 두 값의 차이가 "메모리 캐시가 실제로 효과가 있는지"를 그대로 보여준다.
      var t3a = Date.now();
      var runes1 = GoombaBot.provider.getRunes();
      var t3b = Date.now();
      var runes2 = GoombaBot.provider.getRunes();
      var t3c = Date.now();
      var runesCallsDuringThis = (GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runes] || 0) - before.runes - 1; // -1은 위 ①의 강제호출분 제외
      lines.push("③ getRunes() 1차 호출(디스크캐시/네트워크 예상): " + (t3b - t3a) + "ms (" + runes1.length + "건)");
      lines.push("④ getRunes() 2차 호출(메모리캐시 적중 예상): " + (t3c - t3b) + "ms");
      lines.push("  → ③④ 두 번 호출하는 동안 룬 API가 실제로 늘어난 횟수: " + runesCallsDuringThis + "회 " + (runesCallsDuringThis <= 1 ? "(정상 - 0이면 이미 캐시돼있던 것, 1이면 ③에서 최초 1회 부르고 ④는 캐시 사용)" : "(⚠️ 2회 이상 - ④도 다시 API를 부르고 있어 캐시가 안 먹힘)"));

      // ⑤ 정확일치 검색 - 실제 !룬이 쓰는 것과 동일한 방식(전체 순회 후 이름 직접비교)의
      // 소요시간. 1756건 같은 큰 배열을 순회하는 게 실제로 느린지 여기서 확인 가능.
      var sampleKeyword = runes1.length ? String(GoombaBot.http.extractField(runes1[0], ["name", "title"])) : "";
      var t4a = Date.now();
      var exactCount = 0;
      for (var i = 0; i < runes1.length; i++) {
        if (String(GoombaBot.http.extractField(runes1[i], ["name", "title"])).replace(/\s+/g, "") === sampleKeyword.replace(/\s+/g, "")) exactCount++;
      }
      var t4b = Date.now();
      lines.push("⑤ 정확일치 검색(전체 " + runes1.length + "건 순회): " + (t4b - t4a) + "ms");

      // ⑥⑦ !룬 검색 시 룬워드도 매번 API를 다시 부르는지 확인 - getRuneWords()를
      // 연달아 두 번 호출해서 룬과 똑같은 방식으로 검증한다.
      var t5a = Date.now();
      var words1 = GoombaBot.provider.getRuneWords();
      var t5b = Date.now();
      var words2 = GoombaBot.provider.getRuneWords();
      var t5c = Date.now();
      var wordsCallsDuringThis = (GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runeWords] || 0) - before.runeWords;
      lines.push("⑥ getRuneWords() 1차 호출: " + (t5b - t5a) + "ms (" + words1.length + "건)");
      lines.push("⑦ getRuneWords() 2차 호출(메모리캐시 적중 예상): " + (t5c - t5b) + "ms");
      lines.push("  → ⑥⑦ 두 번 호출하는 동안 룬워드 API가 실제로 늘어난 횟수: " + wordsCallsDuringThis + "회 " + (wordsCallsDuringThis <= 1 ? "(정상 - 최초 1회만 호출되고 그 다음은 메모리)" : "(⚠️ 매번 다시 호출되고 있음)"));

      lines.push("", "콜드 fetch~검색까지 총: " + (t4b - t0) + "ms");
      lines.push("④+⑤ 캐시 적중 상태일 때(2번째 검색부터) 체감 총합: " + ((t3c - t3b) + (t4b - t4a)) + "ms");

      lines.push("", "📊 이 명령어 실행 후 누적 API 호출 횟수");
      lines.push("• 룬 API: " + (GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runes] || 0) + "회 (이번 실행에서 +" + ((GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runes] || 0) - before.runes) + ", 그 중 1회는 ①의 측정용 강제호출)");
      lines.push("• 룬워드 API: " + (GoombaBot.http.callCounts[GoombaBotConfig.endpoints.runeWords] || 0) + "회 (이번 실행에서 +" + wordsCallsDuringThis + ")");
      lines.push("• 아이템 API: " + (GoombaBot.http.callCounts[GoombaBotConfig.endpoints.items] || 0) + "회 (이번 실행에서 +" + ((GoombaBot.http.callCounts[GoombaBotConfig.endpoints.items] || 0) - before.items) + ")");

      chat.reply(lines.join("\n"));
    }
  });

  /**
   * ⚠️ !속도진단은 별도 명령어라 "정말 !룬이 같은 코드를 타는지" 의심이 남을 수 있다.
   * 이 토글을 켜면 !룬 등 실제 검색 명령어 뒤에 "이번 이 호출 자체의" 타이밍이
   * 별도 메시지로 덧붙는다(평소엔 안 보임 - 껐을 때는 기존 출력과 완전히 동일).
   */
  GoombaBot.isDebugTimingEnabled = function () {
    return GoombaBot.storage.readStale("debug_timing_enabled") === true;
  };

  GoombaBot.registerCommand("디버그모드", {
    category: "관리자", adminOnly: true, summary: "!룬 등 실제 검색 명령어에 타이밍 로그를 붙였다 뗐다 함", usage: ["!디버그모드 켜기", "!디버그모드 끄기"],
    detail: {
      title: F.emoji.admin + " 디버그 모드", examples: ["!디버그모드 켜기", "!디버그모드 끄기"],
      features: ["켜면 !룬 검색 결과 뒤에 실제 이번 호출의 데이터로딩/검색 소요시간이 별도 메시지로 따라붙습니다", "!속도진단이 아니라 실제 명령어 자체를 실측하기 위한 용도"]
    },
    execute: function (chat) {
      var sub = String(chat.args[0] || "");
      if (sub === "켜기") { GoombaBot.storage.write("debug_timing_enabled", true); chat.reply(F.emoji.admin + " 디버그 모드 켜짐 - 이제 !룬 검색 뒤에 타이밍이 따라붙습니다."); return; }
      if (sub === "끄기") { GoombaBot.storage.write("debug_timing_enabled", false); chat.reply(F.emoji.admin + " 디버그 모드 꺼짐."); return; }
      chat.reply(F.usageBlock(["!디버그모드 켜기", "!디버그모드 끄기"]));
    }
  });
  GoombaBot.registerCommand("버전", {
    category: "기본", summary: "지금 실행 중인 코드 버전 확인", usage: ["!버전"],
    detail: { title: F.emoji.admin + " 버전", examples: ["!버전"], features: ["GitHub에 올린 코드가 실제로 반영됐는지 확인할 때 사용"] },
    execute: function (chat) {
      chat.reply(F.emoji.admin + " 코드 버전: " + GoombaBotConfig.buildVersion +
        "\n" + (GoombaBot._bgTimerStatusLine ? GoombaBot._bgTimerStatusLine() : "배경타이머: 정보 없음"));
    }
  });

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function formatDT(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  // ⚠️ "어구 알림이 몇 주째 하나도 안 온다"는 문의 진단용 - 어구감시/어구개인알림/
  // 공식공지/점검알림 전부 Event.TICK(모니터 타이머)에 의존하는데, 그동안 TICK
  // 자체가 실기기에서 실제로 도는지 확인할 방법이 없었다. maintenance.js의
  // "틱카운터모니터"가 매초 세는 값을 여기서 그대로 보여준다 - 마지막 틱이 5초
  // 이상 전이면 TICK이 아예 안 도는 것으로 판단 가능. 어구 관련 저장값도 같이
  // 보여줘서 "설정 자체가 안 됐는지" vs "설정은 됐는데 타이머가 안 도는지"를 구분한다.
  GoombaBot.registerCommand("틱진단", {
    category: "관리자", adminOnly: true, summary: "Event.TICK(모니터 타이머)이 실제로 도는지 + 어구 알림 저장 상태 확인", usage: ["!틱진단"],
    detail: {
      title: F.emoji.admin + " 틱 진단",
      examples: ["!틱진단"],
      features: [
        "모니터 타이머(Event.TICK)가 실제로 실행되고 있는지 확인합니다 - 어구/공지/점검 자동알림이 전부 이 타이머에 의존합니다",
        "어구감시 켜짐 여부, 기준 시각, 개인 알림 대기 건수 등 저장된 상태도 같이 보여줍니다"
      ]
    },
    execute: function (chat) {
      var now = Date.now();
      var td = GoombaBot._tickDebug || { count: 0, lastAt: 0 };
      var sinceLastTick = td.lastAt ? Math.round((now - td.lastAt) / 1000) : null;

      var lines = [];
      var bgStatusLine = GoombaBot._bgTimerStatusLine ? GoombaBot._bgTimerStatusLine() : "배경타이머: 정보 없음";
      var bgOn = bgStatusLine.indexOf("배경타이머: ON") === 0;
      lines.push(F.field("등록된 모니터 수", GoombaBot.monitors.length + "개"));
      lines.push(F.field("배경 타이머", bgStatusLine));
      lines.push(F.field("틱 누적 횟수(이번 실행 기준)", td.count + "회"));
      if (td.lastAt) {
        // ⚠️ 2027-01-02-s3-v2.3.3 - 자체 배경 타이머가 60초마다 dispatchTick 을 부르므로
        // 배경 타이머 ON 일 때는 다음 틱까지 최대 60초+여유를 정상으로 본다.
        var tickHealthyLimit = bgOn ? 75 : 5;
        lines.push(F.field("마지막 틱", sinceLastTick + "초 전 (" + formatDT(td.lastAt) + ")"));
        lines.push(F.field("판정", sinceLastTick <= tickHealthyLimit
          ? (F.emoji.green + " 정상 작동중" + (bgOn ? " (배경타이머 60초 주기)" : ""))
          : (F.emoji.red + " " + sinceLastTick + "초째 멈춤 - Event.TICK이 안 도는 것으로 보임(기기 배터리 최적화/백그라운드 제한 확인 필요)")));
      } else {
        lines.push(F.field("판정", F.emoji.red + " 틱이 이번 실행에서 한 번도 기록되지 않음" + (bgOn ? " - 배경 타이머 첫 틱(로드 20초 뒤)을 기다리는 중일 수 있음" : " - Event.TICK이 전혀 안 도는 것으로 보임")));
      }

      lines.push("", "🕳 어구 저장 상태");
      var monitorEnabled = GoombaBot.storage.readStale("abyss_monitor_enabled");
      lines.push(F.field("어구감시(자동알림) 켜짐 여부", monitorEnabled === true ? "켜짐" : (monitorEnabled === false ? "꺼짐" : "설정된 적 없음")));
      var baseTime = GoombaBot.storage.readStale("abyss_base_time_v2");
      lines.push(F.field("기준 시각", baseTime ? formatDT(baseTime) : "기본값 2026-12-31 04:41 (에린넷 확인값)"));
      var alerted = GoombaBot.storage.readStale("abyss_alerted_stages");
      lines.push(F.field("이번 회차 발송된 단계", (alerted && alerted.sentStages) ? (alerted.sentStages.length ? alerted.sentStages.join(", ") : "없음(아직 하나도 안 보냄)") : "기록 없음"));

      var custom = GoombaBot.storage.readStale("abyss_custom_alerts") || [];
      var overdue = 0;
      for (var i = 0; i < custom.length; i++) { if (now >= custom[i].alertAt) overdue++; }
      lines.push(F.field("개인 알림(!어구 알림) 대기 중", custom.length + "건"));
      lines.push(F.field("그중 발송 시각이 이미 지났는데 안 지워진 것", overdue + "건" + (overdue > 0 ? " (틱이 안 돌아서 못 지워진 것 - 정상이면 0이어야 함)" : "")));

      chat.reply(F.box(F.emoji.admin + " 틱/어구 진단", lines));
    }
  });
})();

module.exports = { GoombaBot: GoombaBot };




},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],2:[function(require,module,exports){/**
 * commands/bossguide.js
 * ----------------------
 * 보스/콘텐츠 공략(!보스, !어비스, !레이드, 각 콘텐츠 공식명+별칭)을 담당한다.
 *
 * 시즌3 빌드(2026-12-30-s3-v2): databases 시즌3 신규 5종(크라테야 · 해저에 버려진 신전 ·
 * 환영의 닻 · 진홍의 요람 · 아에라칸)을 dungeons_s3.json(2026-12-30 조사) 기준으로 반영했다.
 * - 시즌3 신규 5종이 메뉴 상단에 🆕 로, 시즌2 4종은 기존 그대로 유지된다.
 * - 미확인 정보(전멸 패턴 등)는 지어내지 않고 "확인 중"으로 표기한다.
 * - 상세 응답이 길면 900자 기준으로 나눠 보내고, 모든 통에 제목 줄을 붙인다.
 * - 시즌2 기존 4종 데이터(모듈 20~23)는 바꾸지 않았고, 렌더링 결과도 그대로다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
require("../core/format.js");
require("../core/router.js");

var ANCHORAGE = require("../data/bosses/abyss/anchorage.json");
var CAVE_OF_MADNESS = require("../data/bosses/abyss/cave-of-madness.json");
var SCATTERED_WATERWAY = require("../data/bosses/abyss/scattered-waterway.json");
var KARBRAK = require("../data/bosses/raid/karbrak.json");

// ---- 시즌3 신규 5종 (dungeons_s3.json · asOf 2026-12-30) ----
var S3_CONTENTS = [{"id": "crateya", "season": 3, "seasonTag": "시즌3", "seasonOrder": 1, "category": "raid", "categoryLabel": "레이드", "icon": "🔥", "name": "크라테야", "fullName": "적염의 군주: 크라테야", "aliases": ["적염의군주크라테야", "적염의군주", "적염", "크라테야레이드"], "subtitle": "시즌3 4인 레이드 · 12/21 개방 · 입문/어려움 (매우 어려움 2027-01 예정)", "unlockedAt": "2026-12-21 06:00", "categoryBubble": "🔥 크라테야 · 입문/어려움", "requirements": {"level": 100, "party": "1~4인 (혼자하기 가능)", "timeLimit": "7분 30초", "revives": {"party": {"입문": 6, "어려움": 4}, "solo": {"입문": 3, "어려움": 2}}, "difficulties": [{"name": "입문", "needPower": 85500, "recPower": 90000, "overwhelmPower": 103500, "needMagicResist": 2000, "magicPressure": 3000}, {"name": "어려움", "needPower": 112000, "recPower": 118000, "overwhelmPower": 135500, "needMagicResist": 2900, "magicPressure": 3900}], "veryHard": "매우 어려움은 2027년 1월 추가 예정(함께하기만)"}, "intro": ["⚔️ 필요 전투력 85,500 · 마도저항 2,000 (입문)", "⚔️ 필요 전투력 112,000 · 마도저항 2,900 (어려움)", "💡 입장 필요 저항이 아니라 마도 압력(3,000 / 3,900)을 목표로!", "⏱️ 제한 7분 30초 · 부활 6회(입문) / 4회(어려움)"], "sections": [{"numLabel": "①", "icon": "💥", "title": "천지를 베어가르는 왕의 기세 (파란 원 패링)", "lines": ["• 전장이 붉어지면 공격을 멈추고 파란 원으로!", "• 내 원은 더 진한 파란색, 파티원 원은 연한 파란색", "• 원은 파티원 수만큼 생김 — 한 원에 한 명씩", "• 성공하면 쳐내기 → 보스 브레이크 게이지 감소", "• 실패하면 큰 피해(체력 90% 감소) — '동작 사이 빈틈이 보인다' 문구가 신호"], "warning": "파란 원은 움직인 뒤 마지막 위치가 안전지점! 먼저 찾고 들어가요."}, {"numLabel": "②", "icon": "🔥", "title": "적염 소광: 밤을 불사르는 태양 (HP 60%)", "lines": ["• 크라테야가 중앙으로 이동 → 침묵 + 가장자리로 밀려남", "• 불길 고리 미로: 고리가 도는 방향의 반대로 돌며 틈으로 한 겹씩 안으로", "• 벽에 부딪히면 기절 — 중앙에 가까워지면 침묵 해제", "• 무적 상태 크라테야에게 브레이크를 걸어야 함", "• 못 걸면 태양을 떨어뜨려 전멸"], "warning": "미로 진입 후 아껴 둔 브레이크 스킬을 몰아 쓰세요."}, {"numLabel": "③", "icon": "🌋", "title": "주요 공격 패턴", "lines": ["• 광염 → 낙화: 모서리에서 긴 직선 장판, 지나간 자리로 들어가기 / 중앙 점프 뒤 부채꼴 밖으로", "• 줄불 태우기: 1명 추적 직선 장판 → 5연속 직선. 바닥에 불꽃 상처를 남김", "• 유성락: 대상 지정 원형 장판 → 전범위 폭발. 장판에서 멀수록 피해 감소", "• 엇갈리는 불꽃: 대상 1명에게 6개 화염구 직선", "• 쥐불놀이: 한 변 중앙으로 이동해 대각선 직선+원형 4회 → 중앙 원형", "• 요원의 불길: 바닥의 불꽃 상처를 터뜨려 띄움", "• 마음의 불씨: 근접 범위 공격 + 살짝 밀침"]}, {"numLabel": "④", "icon": "🏆", "title": "보상 · 교환", "lines": ["• 금빛 영광의 휘장 조각: 입문 10개 / 어려움 20개", "• ★7~★10 고대 룬(무기·방어구·장신구·엠블럼) 2개 / 3개", "• 아티팩트 ★9~★10 1개 (입문: 무색·황금 / 어려움: 무색·적색·황금)", "• 빛의 흔적 80 / 100 · ★8~★10++ 엘리트~전설 인챈트 스크롤 1 · 초월의 정수 1 / 2", "• 미스틱 던전 차원 열쇠 조각 50(입문) / 열쇠 1(어려움)", "• 확률: ★10 신화 각인 장비, 서리 장비(어려움) 등", "• 교환: 황금색 아티팩트 상자 60 · 적색 아티팩트 상자 80 · 적색 선택 상자 90(누적 180) · 어스름불 인챈트(★10) 90(누적 300)"]}], "core": {"icon": "⭐", "title": "이것만 기억하세요!", "lines": ["파란 원 찾기 → 쳐내기(브레이크)", "→ 불길 미로는 반대 방향으로 돌며 중앙으로", "→ 중앙 복귀 후 브레이크 스킬 몰아 쓰기", "→ 전멸기 전에 처치! (어려움은 왕의 기세 3회 뒤 마무리 패턴)", "→ 마도 저항은 마도 압력 3,000 / 3,900 맞추기"]}, "hidden": ["불꽃보다 뜨거운 (타이틀): 클리어 후 캠프파이어에서 크라테야가 주는 마실 것 → 엘리트 요리 '허브 크러스트 생선구이'를 함께 먹기"], "source": ["나무위키 마비노기 모바일/레이드/크라테야 (2026-12-29 판)", "공식 12/17 업데이트 노트(3605161) · 12/21 개방", "oslink.io / g-knowledge.com / travous.tistory.com 크라테야 공략(2026-12-21~23)"], "pending": false}, {"id": "sea_temple", "season": 3, "seasonTag": "시즌3", "seasonOrder": 1, "category": "abyss", "categoryLabel": "어비스", "icon": "🏛️", "name": "해저에 버려진 신전", "aliases": ["신전", "해저신전", "해저에버려진신전", "에릴라크"], "subtitle": "마력석 탐닉 · 추천직업 마법사·도적 · 보스 에릴라크", "unlockedAt": "2026-12-21 06:00", "categoryBubble": "🏛️ 해저에 버려진 신전 · 입문/어려움", "requirements": {"level": 100, "quest": "깊은 바다의 심연으로 (시즌2 룬다 어비스 경험자는 별도 퀘스트 없음)", "party": "1~4인 (혼자하기 가능)", "difficulties": [{"name": "입문", "needPower": 88000, "recPower": 93000, "overwhelmPower": 106500, "needMagicResist": 1500, "magicPressure": 2500}, {"name": "어려움", "needPower": 105000, "recPower": 111000, "overwhelmPower": 127000, "needMagicResist": 2200, "magicPressure": 3200}], "weekly": "기존 구역과 주간 클리어 전리품 3회 공유 — 신규 구역 먼저! 첫 정산 12/28 06:00"}, "boss": "룬술사 에릴라크", "magicStone": {"name": "탐닉", "recommendedJobs": "마법사 · 도적"}, "intro": ["🌊 신규 3구역 공통: 필요 전투력 88,000 · 마도저항 1,500 (입문)", "🌊 어려움: 필요 전투력 105,000 · 마도저항 2,200", "💡 마도 압력은 입문 2,500 / 어려움 3,200", "🔮 마력석 탐닉 — 무기 룬 15개, 반지 룬 8개 (목걸이 룬은 망집 5 + 복종 5)", "🎯 먼저 돌 직업: 마법사 · 도적"], "sections": [{"numLabel": "①", "icon": "🗿", "title": "1번방 - 골렘", "lines": ["• 골렘은 중앙의 룬 4개가 보호 중 — 공격이 안 들어감", "• 연결선이 걸린 파티원이 룬 근처로 유도", "• 골렘의 회전 공격이 룬에 닿게 해서 4개 모두 부수기", "• 룬 다 부순 뒤 스킬 집중 (보호 중 주력기 낭비 금지)"], "warning": "연결선 걸린 사람이 유도 — 다른 사람은 몹 정리."}, {"numLabel": "②", "icon": "🛡️", "title": "2번방 - 숭배자 (신앙의 방패 3겹)", "lines": ["• 사슬에 묶인 파티원을 향해 구체가 날아옴", "• '날아오는 구체 → 숭배자 → 사슬 대상자' 일직선으로 서기", "• 구체가 숭배자에 맞을 때마다 방패 1겹 제거", "• 3겹 벗기면 브레이크 — 그때 집중 공격"]}, {"numLabel": "③", "icon": "📜", "title": "보스 - 룬술사 에릴라크", "lines": ["• 룬 낙인: 머리 위 문양과 같은 바닥 문양(5개 중 1개)을 밟기", "• 밟으면 룬 저항력 획득", "• 저항력이 생기면 석판을 절벽 쪽으로 밀어내기", "• 석판이 쌓이면 룬 폭주 — 보이는 대로 밀기"], "warning": "체력만 보고 공격하면 룬 폭주로 파티 피해 — 석판 처리를 우선!"}], "core": {"icon": "⭐", "title": "이것만 기억하세요!", "lines": ["낙인 문양 = 바닥 문양 밟기", "→ 룬 저항력 → 석판 밀기", "→ 석판 쌓이기 전에 처리", "→ 골렘 룬 4개는 골렘 공격으로", "→ 숭배자 방패 사이에 서서 구체 맞히기"]}, "source": ["공식 12/17 업데이트 노트(3605161)", "g-knowledge.com 룬다 어비스 신규 3구역(2026-12-27)", "travous.tistory.com 2877(2026-12-22)", "wiki.kanotype.net 룬다 어비스(갱신 12-28)"], "pending": false}, {"id": "phantom_anchor", "season": 3, "seasonTag": "시즌3", "seasonOrder": 1, "category": "abyss", "categoryLabel": "어비스", "icon": "⚓", "name": "환영의 닻", "aliases": ["닻", "환영의닻", "루피나"], "subtitle": "마력석 망집 · 추천직업 궁수·힐러 · 보스 루피나", "unlockedAt": "2026-12-21 06:00", "categoryBubble": "⚓ 환영의 닻 · 입문/어려움", "requirements": {"level": 100, "quest": "깊은 바다의 심연으로 (시즌2 룬다 어비스 경험자는 별도 퀘스트 없음)", "party": "1~4인 (혼자하기 가능)", "difficulties": [{"name": "입문", "needPower": 88000, "recPower": 93000, "overwhelmPower": 106500, "needMagicResist": 1500, "magicPressure": 2500}, {"name": "어려움", "needPower": 105000, "recPower": 111000, "overwhelmPower": 127000, "needMagicResist": 2200, "magicPressure": 3200}], "weekly": "기존 구역과 주간 클리어 전리품 3회 공유 — 신규 구역 먼저! 첫 정산 12/28 06:00"}, "boss": "루피나", "magicStone": {"name": "망집", "recommendedJobs": "궁수 · 힐러"}, "intro": ["🌊 신규 3구역 공통: 필요 전투력 88,000 · 마도저항 1,500 (입문)", "🌊 어려움: 필요 전투력 105,000 · 마도저항 2,200", "💡 마도 압력은 입문 2,500 / 어려움 3,200", "🔮 마력석 망집 — 무기 룬 15개, 반지 룬 8개 (목걸이 룬은 망집 5 + 복종 5)", "🎯 먼저 돌 직업: 궁수 · 힐러"], "sections": [{"numLabel": "①", "icon": "🔴", "title": "1번방 - 붉은 구슬", "lines": ["• 몬스터를 공격하면 붉은 구슬이 떨어짐", "• 구슬을 먹으면 이동속도·공격력 증가", "• 최대 3개까지만 — 4개째 먹으면 기절!", "• 3개 채웠으면 남은 구슬은 지나가기"], "warning": "욕심내면 움직이지 못해요."}, {"numLabel": "②", "icon": "🍽️", "title": "2번방 - 지저의 폭식자", "lines": ["• 일반 장판은 피하면서 공격", "• 황금색 원형 장판이 뜨면 파티원끼리 모여서 나눠 맞기"]}, {"numLabel": "③", "icon": "🎭", "title": "보스 - 루피나", "lines": ["• 글자 색을 먼저 확인! 흰 글씨 = 적힌 대로 / 붉은 글씨 = 반대로 행동", "• '환영이 동료를 쫓는다' 안내 시: 추적 대상이 아닌 파티원이 몸으로 막아 제거", "• 혼자라면 환영은 그냥 피하기", "• 그림자 공격 장판은 별도로 피하기"], "warning": "붉은 글씨 지시를 그대로 따르면 역효과!"}], "core": {"icon": "⭐", "title": "이것만 기억하세요!", "lines": ["글씨 색 확인: 흰색=그대로 · 붉은색=반대로", "→ 붉은 구슬은 3개까지", "→ 황금 장판은 모여서 나눠 맞기", "→ 환영은 대상 아닌 파티원이 몸으로 막기"]}, "source": ["공식 12/17 업데이트 노트(3605161)", "g-knowledge.com 룬다 어비스 신규 3구역(2026-12-27)", "travous.tistory.com 2877(2026-12-22)", "wiki.kanotype.net 룬다 어비스(갱신 12-28)"], "pending": false}, {"id": "crimson_cradle", "season": 3, "seasonTag": "시즌3", "seasonOrder": 1, "category": "abyss", "categoryLabel": "어비스", "icon": "🩸", "name": "진홍의 요람", "aliases": ["요람", "진홍의요람", "진홍", "샤일리스"], "subtitle": "마력석 복종 · 추천직업 전사·음유시인 · 보스 샤일리스", "unlockedAt": "2026-12-21 06:00", "categoryBubble": "🩸 진홍의 요람 · 입문/어려움", "requirements": {"level": 100, "quest": "깊은 바다의 심연으로 (시즌2 룬다 어비스 경험자는 별도 퀘스트 없음)", "party": "1~4인 (혼자하기 가능)", "difficulties": [{"name": "입문", "needPower": 88000, "recPower": 93000, "overwhelmPower": 106500, "needMagicResist": 1500, "magicPressure": 2500}, {"name": "어려움", "needPower": 105000, "recPower": 111000, "overwhelmPower": 127000, "needMagicResist": 2200, "magicPressure": 3200}], "weekly": "기존 구역과 주간 클리어 전리품 3회 공유 — 신규 구역 먼저! 첫 정산 12/28 06:00"}, "boss": "샤일리스", "magicStone": {"name": "복종", "recommendedJobs": "전사 · 음유시인"}, "intro": ["🌊 신규 3구역 공통: 필요 전투력 88,000 · 마도저항 1,500 (입문)", "🌊 어려움: 필요 전투력 105,000 · 마도저항 2,200", "💡 마도 압력은 입문 2,500 / 어려움 3,200", "🔮 마력석 복종 — 무기 룬 15개, 반지 룬 8개 (목걸이 룬은 망집 5 + 복종 5)", "🎯 먼저 돌 직업: 전사 · 음유시인"], "sections": [{"numLabel": "①", "icon": "🏹", "title": "1번방 - 궁수", "lines": ["• 궁수가 깐 덫에 전사를 유도해 묶기", "• 또는 궁수 옆에 붙어 전사와 겹치게 한 뒤 광역기로 함께 잡기"]}, {"numLabel": "②", "icon": "❄️", "title": "2번방 - 서리발 기사", "lines": ["• 체력바 아래 스택이 가득 차기 전에 브레이크", "• 스택이 차면 강력한 공격 — 브레이크로 막으며 처치 시간 줄이기"]}, {"numLabel": "③", "icon": "🌸", "title": "보스 - 샤일리스 (문양별 대처)", "lines": ["• 꽃: 내 발밑에 깔림 → 바로 이동", "• 태양: 보스 주변에서 벗어나기", "• 잎: 보스 앞 부채꼴에서 벗어나기", "• 별: 직선에서 옆으로 비키기"]}, {"numLabel": "④", "icon": "🚪", "title": "내면의 문 (심상세계)", "lines": ["• 문이 열리면 최대 2명 입장 → 환영 처치", "• 모서리 석상 4개 중 하나 조사해 복귀", "• 같은 석상 누적 2회 조사 → 얼어붙고 보스 스킬 강화", "• 이전과 다른 석상 선택 (하단 문양 아이콘 확인)", "• 여유 있으면 얼음 결정 획득 — 장판 대응에 도움"], "warning": "내부 2명 / 외부 2명 역할 분담."}], "core": {"icon": "⭐", "title": "이것만 기억하세요!", "lines": ["1번방: 덫 유도 또는 겹쳐서 광역", "→ 2번방: 스택 차기 전 브레이크", "→ 샤일리스: 문양(꽃·태양·잎·별) 보고 피하기", "→ 내면의 문: 2명 입장, 다른 석상 조사"]}, "source": ["공식 12/17 업데이트 노트(3605161)", "g-knowledge.com 룬다 어비스 신규 3구역(2026-12-27)", "travous.tistory.com 2877(2026-12-22)", "wiki.kanotype.net 룬다 어비스(갱신 12-28)"], "pending": false}, {"id": "aerakan", "season": 3, "seasonTag": "시즌3", "seasonOrder": 1, "category": "field", "categoryLabel": "필드 보스", "icon": "🦅", "name": "아에라칸", "aliases": ["거인의무덤보스"], "subtitle": "시즌3 필드 보스 · 거인의 무덤 8구역 · 12/21 06:00 개방", "unlockedAt": "2026-12-21 06:00", "categoryBubble": "🦅 아에라칸 (거인의 무덤)", "requirements": {"level": "일반 90레벨 이상 / 어려움 95레벨 이상", "prerequisite": "거인의 무덤 지역 보스 '혹한의 감시자' 처치", "schedule": "매일 12:00 · 18:00 · 20:00 · 22:00 출현 (10분 전 입장, 30분 후 소멸)", "weekly": "토벌 전리품은 모든 필드 보스 합산 주 1회 — 그 주 첫 처치 보스 기준! 아에라칸을 먼저 잡기", "magicResist": "공지에 필요 마도 저항 없음"}, "intro": ["🕛 매일 12 · 18 · 20 · 22시 (10분 전 입장, 30분 뒤 사라짐)", "🏔️ 거인의 무덤 8구역 '얼음 폭포' — 먼저 혹한의 감시자 처치", "💡 주간 토벌 전리품은 그 주 첫 필드 보스 기준 → 아에라칸 먼저!"], "sections": [{"numLabel": "①", "icon": "🎁", "title": "토벌 전리품 (주 1회)", "lines": ["• 룬의 파편 100 · 강화 재연소 촉매 1 · 엘리트 연금술 재연소 촉매 1 · 미스틱 다이스 열쇠 상자 6", "• 골드 200,000(일반) / 210,000(어려움) · 시즌2 방어구 인챈트(엘리트) 1", "• 특별: 별의 인장S · 시즌2 엠블럼 인챈트(엘리트~전설) · 시즌2 장신구 인챈트(엘리트)", "• 어려움 추가: 시즌3 엠블럼 인챈트(전설) — 소네트++ · 클로버++", "• 일반 확률: 커다란 고기 / 별의 인장S(모든 능력치 +60, 중복 +5 최대 80)"]}, {"numLabel": "②", "icon": "🗡️", "title": "반복 처치·막타", "lines": ["• 반복 처치 기본 보상: 마물 퇴치 증표 2 + 골드 100 (횟수 제한 없음)", "• 막타 타이틀: 아에라칸의 천적 (치명타 +60 · 추가타 +60 · 연타 강화 +60)", "• 실패 시 하트 토큰 3"]}, {"numLabel": "③", "icon": "⚠️", "title": "전멸 패턴 (확인 중)", "lines": ["• 공개된 전멸 패턴·기믹 정리는 아직 없어요 — 확인 중 (위키DB 12/25 '제보 못 찾음')", "• 거인의 무덤 지역 보스 혹한의 감시자가 재등장해 강화된 수준"], "warning": "전멸 패턴 제보가 확인되면 이 항목을 채울게요."}], "core": {"icon": "⭐", "title": "이것만 기억하세요!", "lines": ["혹한의 감시자 먼저 처치 → 아에라칸 입장", "→ 매일 12·18·20·22시, 10분 전 입장", "→ 주간 토벌 전리품은 첫 처치 보스 기준이니 아에라칸부터!"]}, "source": ["공식 12/17 업데이트 노트(3605161)", "nipponhashi 위키DB 던전/필드 보스(12/25) · 가이드 '필드 보스 토벌은 주 1회'(12/25)", "나무위키 사냥터 필드 보스 아에라칸(12/28)"], "pending": false}];
var S3_MENUS = {"boss": "🐉 보스 공략\n\n🌊 어비스\n🆕 🏛️ 해저에 버려진 신전 · 입문/어려움\n🆕 ⚓ 환영의 닻 · 입문/어려움\n🆕 🩸 진홍의 요람 · 입문/어려움\n⚓ 허상의 정박지 (시즌2)\n🕳️ 광기의 동굴 (시즌2)\n🌊 흩어진 물길 (시즌2)\n\n⚔️ 레이드\n🆕 🔥 크라테야 · 입문/어려움\n🐉 카브락 (시즌2) · 입문/어려움/매우 어려움\n\n🐉 필드 보스\n🆕 🦅 아에라칸 (거인의 무덤)\n\n사용법: !어비스 · !레이드 · 콘텐츠 이름(예: !크라테야)", "abyss": "🌊 어비스 공략\n\n🆕 시즌3 (12/21 개방 · 입문/어려움)\n① 🏛️ 해저에 버려진 신전 · 에릴라크 (탐닉)\n② ⚓ 환영의 닻 · 루피나 (망집)\n③ 🩸 진홍의 요람 · 샤일리스 (복종)\n\n📜 시즌2 (입문~매우 어려움2 유지)\n④ ⚓ 허상의 정박지\n⑤ 🕳️ 광기의 동굴\n⑥ 🌊 흩어진 물길\n\n💡 신규 3구역 조건\n• 입문: 전투력 88,000 · 마도저항 1,500 / 압력 2,500\n• 어려움: 전투력 105,000 · 마도저항 2,200 / 압력 3,200\n• 주간 클리어 전리품 3회는 기존 구역과 공유 — 신규 먼저!\n\n!해저에버려진신전 · !환영의닻 · !진홍의요람 로 상세 공략", "raid": "⚔️ 레이드 공략\n\n🆕 시즌3\n① 🔥 크라테야 · 입문/어려움\n   (매우 어려움 2027-01 예정)\n\n📜 시즌2 (유지 · 전리품은 시즌2 기준)\n② 🐉 카브락 · 입문/어려움/매우 어려움\n\n💡 크라테야 조건\n• 입문: 전투력 85,500 · 마도저항 2,000 / 압력 3,000\n• 어려움: 전투력 112,000 · 마도저항 2,900 / 압력 3,900\n• 제한 7분 30초 · 부활 6회(입문)/4회(어려움)\n\n!크라테야 로 상세 공략 · !카브락 도 같은 형식"};

var BOSSES = [];
(function () {
  for (var i = 0; i < S3_CONTENTS.length; i++) BOSSES.push({ data: S3_CONTENTS[i] });
  BOSSES.push({ data: ANCHORAGE });
  BOSSES.push({ data: CAVE_OF_MADNESS });
  BOSSES.push({ data: SCATTERED_WATERWAY });
  BOSSES.push({ data: KARBRAK });
})();

var CATEGORY_ORDER = ["abyss", "raid", "field"];
var CATEGORY_ICON = { abyss: "🌊", raid: "⚔️", field: "🐲" };
var CATEGORY_LABEL = { abyss: "어비스", raid: "레이드", field: "필드 보스" };
var BUBBLE_LIMIT = 900;

(function () {
  var F = GoombaBot.format;
  var SECTION_LINE = "━━━━━━━━━━━━━━";

  /** 공식명에서 공백 제거한 기본(대표) 명령어 + aliases 배열 = 이 콘텐츠로 연결되는
   * 모든 명령어 목록(중복 제거, 첫 번째[0]가 대표 명령어로 usage 등에 쓰인다). */
  function bossCommands(boss) {
    var list = [String(boss.name).replace(/\s+/g, "")];
    if (boss.aliases) {
      for (var i = 0; i < boss.aliases.length; i++) {
        if (list.indexOf(boss.aliases[i]) === -1) list.push(boss.aliases[i]);
      }
    }
    return list;
  }

  /** 화면에 내보내면 안 되는 내부 메모(_note/source/미제공 안내) 줄은 걸러낸다 */
  function filterInternalLines(list) {
    var out = [];
    if (!list) return out;
    for (var i = 0; i < list.length; i++) {
      var t = String(list[i] || "");
      if (/^\s*"?(_note|source)"?\s*:/.test(t)) continue;
      if (t.indexOf("임의 데이터 생성 안 함") !== -1) continue;
      if (t.indexOf("인포그래픽 등) 미제공") !== -1) continue;
      out.push(list[i]);
    }
    return out;
  }

  /** 시즌2 기존 4종: 기존 화면 그대로 (변경 없음) */
  function buildLegacyLines(boss) {
    var lines = [boss.icon + " " + boss.name, "[" + boss.categoryLabel + "]"];
    if (boss.subtitle) lines.push(boss.subtitle);
    if (boss.intro && boss.intro.length) {
      lines.push("");
      lines.push.apply(lines, boss.intro);
    }
    lines.push("");
    for (var i = 0; i < boss.sections.length; i++) {
      var s = boss.sections[i];
      lines.push(SECTION_LINE);
      lines.push(s.icon + " " + s.numLabel + " " + s.title);
      lines.push(SECTION_LINE);
      lines.push.apply(lines, filterInternalLines(s.lines));
      if (s.warning) {
        lines.push("");
        lines.push("⚠️ " + s.warning);
      }
      lines.push("");
    }
    lines.push(SECTION_LINE);
    lines.push(boss.core.icon + " " + boss.core.title);
    lines.push(SECTION_LINE);
    lines.push.apply(lines, boss.core.lines);
    if (boss.footer && boss.footer.length) {
      lines.push("");
      lines.push(SECTION_LINE);
      lines.push.apply(lines, boss.footer);
    }
    return lines;
  }

  /** 시즌3 신규 5종: 제목 줄에 [분류 · 시즌3] 표시 */
  function buildSeason3Lines(boss) {
    var lines = [boss.icon + " " + boss.name + " [" + boss.categoryLabel + (boss.seasonTag ? " · " + boss.seasonTag : "") + "]"];
    if (boss.subtitle) lines.push(boss.subtitle);
    if (boss.intro && boss.intro.length) {
      lines.push("");
      lines.push.apply(lines, boss.intro);
    }
    lines.push("");
    var sections = boss.sections || [];
    for (var i = 0; i < sections.length; i++) {
      var s = sections[i];
      lines.push(SECTION_LINE);
      lines.push(s.icon + " " + s.numLabel + " " + s.title);
      lines.push(SECTION_LINE);
      lines.push.apply(lines, filterInternalLines(s.lines));
      if (s.warning) {
        lines.push("");
        lines.push("⚠️ " + s.warning);
      }
      lines.push("");
    }
    if (boss.core) {
      lines.push(SECTION_LINE);
      lines.push(boss.core.icon + " " + boss.core.title);
      lines.push(SECTION_LINE);
      lines.push.apply(lines, boss.core.lines);
    }
    if (boss.hidden && boss.hidden.length) {
      lines.push("");
      for (var h = 0; h < boss.hidden.length; h++) lines.push("🏆 숨겨진 요소: " + boss.hidden[h]);
    }
    if (boss.footer && boss.footer.length) {
      lines.push("");
      lines.push(SECTION_LINE);
      lines.push.apply(lines, boss.footer);
    }
    return lines;
  }

  /** 900자 이내로 나눠 보내기 - 모든 통에 제목 줄을 붙인다 */
  function sendBossLines(chat, lines) {
    var head = String(lines[0]);
    var rest = lines.slice(1);
    var text = lines.join("\n");
    if (text.length <= BUBBLE_LIMIT) { chat.reply(text); return; }
    var budget = BUBBLE_LIMIT - head.length - 16;
    if (budget < 200) budget = 200;
    var chunks = F.chunkLines(rest, budget);
    if (!chunks.length) { chat.reply(head); return; }
    if (chunks.length === 1) { chat.reply(head + "\n" + chunks[0].join("\n")); return; }
    for (var i = 0; i < chunks.length; i++) {
      chat.reply(head + " (" + (i + 1) + "/" + chunks.length + ")\n" + chunks[i].join("\n"));
    }
  }

  /** 공략 자료가 아직 없는 콘텐츠(pending:true) */
  function renderPending(boss) {
    return [
      boss.icon + " " + boss.name,
      "[" + boss.categoryLabel + "]",
      "",
      "🚧 아직 정리 중이에요",
      "공략 자료가 정리되면 여기에서 보여줄게요"
    ].join("\n");
  }

  function renderBoss(chat, boss) {
    if (boss.pending) { chat.reply(renderPending(boss)); return; }
    var lines = boss.seasonTag ? buildSeason3Lines(boss) : buildLegacyLines(boss);
    sendBossLines(chat, lines);
  }

  GoombaBot.registerCommand("보스", {
    category: "보스", summary: "보스/콘텐츠 공략 목록(어비스/레이드/필드 보스)", usage: ["!보스"],
    detail: { title: "🐉 보스 공략", examples: ["!보스", "!어비스", "!레이드"], features: ["!보스로 전체 목록, !어비스·!레이드로 카테고리별 목록, 콘텐츠명(또는 별칭)으로 바로 상세 공략을 볼 수 있습니다"] },
    execute: function (chat) { chat.reply(S3_MENUS.boss); }
  });

  GoombaBot.registerCommand("어비스", {
    category: "보스", summary: "어비스 콘텐츠 목록(공식명)", usage: ["!어비스"],
    detail: { title: "🌊 어비스 공략", examples: ["!어비스"], features: ["어비스 콘텐츠를 공식 명칭으로 번호 매겨 보여줍니다"] },
    execute: function (chat) { chat.reply(S3_MENUS.abyss); }
  });

  GoombaBot.registerCommand("레이드", {
    category: "보스", summary: "레이드 콘텐츠 목록(공식명)", usage: ["!레이드"],
    detail: { title: "⚔️ 레이드 공략", examples: ["!레이드"], features: ["레이드 콘텐츠를 공식 명칭으로 번호 매겨 보여줍니다"] },
    execute: function (chat) { chat.reply(S3_MENUS.raid); }
  });

  for (var i = 0; i < BOSSES.length; i++) {
    (function (boss) {
      var commands = bossCommands(boss.data);
      var allCommandsText = "";
      for (var k = 0; k < commands.length; k++) allCommandsText += (k ? ", " : "") + "!" + commands[k];

      for (var c = 0; c < commands.length; c++) {
        (function (cmdName, isCanonical) {
          GoombaBot.registerCommand(cmdName, {
            category: "보스",
            summary: boss.data.categoryLabel + " " + boss.data.name + " 공략",
            usage: ["!" + commands[0]],
            hidden: !isCanonical,
            detail: {
              title: boss.data.icon + " " + boss.data.name,
              examples: ["!" + commands[0]],
              features: commands.length > 1
                ? ["패턴별 대응법과 핵심 요약을 한 번에 보여줍니다", "다음 명령어들은 모두 같은 공략으로 연결됩니다: " + allCommandsText]
                : ["패턴별 대응법과 핵심 요약을 한 번에 보여줍니다"]
            },
            execute: function (chat) { renderBoss(chat, boss.data); }
          });
        })(commands[c], c === 0);
      }
    })(BOSSES[i]);
  }
})();

module.exports = { GoombaBot: GoombaBot };
},{"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/bosses/abyss/anchorage.json":20,"../data/bosses/abyss/cave-of-madness.json":21,"../data/bosses/abyss/scattered-waterway.json":22,"../data/bosses/raid/karbrak.json":23}],3:[function(require,module,exports){

/**
 * commands/botcontrol.js
 * ------------------------
 * 관리자 전용 봇 제어 명령어(!굼바봇 상태/켜기/끄기/재시작/업데이트)를 담당한다.
 * 마리오 굼바 세계관 테마 적용: 👑 대왕굼바(신수아) / 🍄 굼바봇(길드 지원병) /
 * ❄️ 빙결굼바(굼바굼바_빙결). 관리자에게는 "관리자님"이 아니라 "대왕굼바님"으로 응답한다.
 *
 * ⚠️ "!굼바봇 업데이트"는 GitHub 자동 반영을 하지 않는다 - 개발 지식(로더/base64/eval)
 * 없이도 누구나 따라할 수 있도록, "새 main.js를 받아서 메신저봇R에 직접 붙여넣기"
 * 방식으로 갱신하는 게 최종 방침이다. 이 명령어는 그 안내만 해준다.
 */

var configModule = require("../core/config.js");
var GoombaBot = configModule.GoombaBot;
var GoombaBotConfig = configModule.GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

(function () {
  var F = GoombaBot.format;

  // !굼바봇 재시작 때 비울 캐시 키 목록 (search.js/market.js/maintenance.js/homework.js가
  // 실제로 쓰는 캐시 키와 반드시 맞춰서 유지보수해야 한다)
  var KNOWN_CACHE_KEYS = [
    // 2026-12-30-s3-v2.1 - 룬 캐시 키를 "runes_v3"로 교체(옛날 1,764건 "runes" 캐시는 무시).
    // 예전 키 "runes"도 재시작 때 함께 지워 잔여 캐시가 남지 않게 한다.
    "runes_v3", "runes", "rune_usage", "rune_words_v2", "enchants", "artifacts", "titles", "items",
    "market_catalog", "notices_5", "deep_hole_config"
  ];

  function statusReport(chat) {
    var enabled = GoombaBot.isBotEnabled();
    chat.reply([
      "\uD83C\uDF44 굼바봇 상태 보고",
      "",
      "\uD83D\uDC51 대왕굼바님 확인 완료!",
      "현재 상태 : " + (enabled ? "\uD83D\uDFE2 정상 활동 중" : "\uD83D\uDD34 휴식 중"),
      "버섯 왕국 통신 : " + (enabled ? "정상" : "휴식중"),
      "룬 탐색 시스템 : " + (enabled ? "정상" : "휴식중"),
      "",
      "오늘도 대왕굼바님의 명령을 기다리고 있습니다 \uD83D\uDEB6"
    ].join("\n"));
  }

  function turnOn(chat) {
    GoombaBot.storage.write("bot_enabled", true);
    chat.reply([
      "\uD83C\uDF44 굼바봇 부활 완료!",
      "",
      "\uD83D\uDC51 대왕굼바님의 호출을 확인했습니다.",
      "버섯 왕국 출근 완료 \uD83C\uDF44",
      "",
      "현재 상태 : \uD83D\uDFE2 ONLINE"
    ].join("\n"));
  }

  function turnOff(chat) {
    GoombaBot.storage.write("bot_enabled", false);
    chat.reply([
      "\uD83C\uDF44 굼바봇 휴식 모드 진입...",
      "",
      "\uD83D\uDC51 대왕굼바님의 명령 확인!",
      "잠시 버섯 왕국으로 돌아갑니다 \uD83D\uDCA4"
    ].join("\n"));
  }

  function restart(chat) {
    // ⚠️ "설정을 다시 읽는다"는 게, GoombaBotConfig 자체는 코드에 값이 박혀있어 런타임에
    // 다시 읽을 대상이 없다 (정직하게 밝힘). 대신 캐시된 API 응답을 전부 비워서, 다음
    // 명령어부터는 무조건 새로 API를 호출하게 만든다 - 사실상 "새로고침"에 가장 가까운
    // 실질적 효과를 낸다.
    for (var i = 0; i < KNOWN_CACHE_KEYS.length; i++) GoombaBot.storage.remove(KNOWN_CACHE_KEYS[i]);
    chat.reply([
      "\uD83C\uDF44 굼바봇 재탄생 중...",
      "",
      "\uD83D\uDD27 설정 확인",
      "\uD83D\uDCE6 데이터 확인",
      "\u2728 굼바봇 재배치 완료",
      "",
      "현재 상태 : \uD83D\uDFE2 ONLINE"
    ].join("\n"));
  }

  function update(chat) {
    var hasLoader = (typeof GoombaBotRuntime !== "undefined");
    if (!hasLoader) {
      chat.reply([
        "\u26A0\uFE0F 자동 업데이트를 쓰려면 loader.js(설정 파일)를 메신저봇R에 붙여넣어야 합니다.",
        "지금은 이전 방식(코드 전체 붙여넣기)으로 실행 중입니다."
      ].join("\n"));
      return;
    }

    try {
      var url = String(GoombaBotConfig.githubMainJsRawUrl);
      var b64Text = GoombaBot.http.getRawText(url, 20000);
      if (!b64Text || b64Text.length < 100) throw new Error("코드를 받아오지 못했습니다");

      var newCode = GoombaBot.http.base64Decode(b64Text);
      if (!newCode || newCode.length < 200) throw new Error("받아온 코드가 정상이 아닙니다");

      var indirectEval = eval;
      indirectEval(newCode);

      chat.reply([
        "\uD83C\uDF44 굼바봇 진화 완료!",
        "",
        "\uD83D\uDC51 대왕굼바님께서 내려주신 새로운 힘을 받았습니다.",
        "",
        "\uD83D\uDCE6 최신 코드 확인",
        "\uD83D\uDD27 능력치 업데이트",
        "\u2728 신규 기능 확인",
        "",
        "완료!",
        "굼바봇 Lv.UP \uD83C\uDF89"
      ].join("\n"));
    } catch (e) {
      chat.reply(F.emoji.warn + " 업데이트 실패했어요. 기존 코드는 그대로예요\n(" + e + ")");
    }
  }

  GoombaBot.registerCommand("굼바봇", {
    category: "관리자", adminOnly: true,
    summary: "굼바봇 상태 확인/제어 (대왕굼바 전용)",
    usage: ["!굼바봇 상태", "!굼바봇 켜기", "!굼바봇 끄기", "!굼바봇 재시작", "!굼바봇 업데이트"],
    detail: {
      title: "\uD83C\uDF44 굼바봇 제어",
      examples: ["!굼바봇 상태", "!굼바봇 켜기", "!굼바봇 끄기", "!굼바봇 재시작", "!굼바봇 업데이트"],
      features: [
        "끄기 상태에서는 이 명령어 말고는 전부 무시됩니다 (다시 켜기 전까지)",
        "업데이트는 새 main.js를 받아서 메신저봇R에 직접 붙여넣는 방법을 안내합니다"
      ]
    },
    execute: function (chat) {
      var sub = String(chat.args[0] || "");
      if (sub === "상태") { statusReport(chat); return; }
      if (sub === "켜기") { turnOn(chat); return; }
      if (sub === "끄기") { turnOff(chat); return; }
      if (sub === "재시작") { restart(chat); return; }
      if (sub === "업데이트") { update(chat); return; }
      chat.reply(F.usageBlock(["!굼바봇 상태", "!굼바봇 켜기", "!굼바봇 끄기", "!굼바봇 재시작", "!굼바봇 업데이트"]));
    }
  });
})();

module.exports = { GoombaBot: GoombaBot };




},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],4:[function(require,module,exports){

/**
 * commands/fun.js
 * ------------------
 * 검색 기능과 완전히 독립적인 "숨겨진" 재미 명령어들을 담당한다.
 * 대사를 배열로 관리해서 나중에 자유롭게 추가/삭제할 수 있다.
 * !도움/!명령어 목록에 안 나오도록 handler에 hidden:true를 붙인다.
 *
 * !굼은 v1(길드용 굼바봇)에 있던 대표 명령어로, 숨김이 아니라 !도움에 보인다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
require("../core/cache.js");
require("../core/format.js");
require("../core/router.js");

var funCommands = {
  "뚠": [
    "공주",
    "개미는 뚠뚠 오늘도 뚠뚠~",
    "3메다72 (계속 자라는 중)"
  ],
  "공구": [
    "공주",
    "신육공",
    "신씨 실세"
  ],
  "진배": [
    "재수탱이"
  ],
  "몽": [
    "검술을 했다~ 석궁을 했다~ 추억이 됐다~ 다시 직변했다.",
    "내 사랑은 검술이었지만 다시 석궁.",
    "비틱으로는 세계 최강.",
    "비틱으로는 세계 최강.",
    "비틱으로는 세계 최강."
  ],
  "자몽": [
    "검술을 했다~ 석궁을 했다~ 추억이 됐다~ 다시 직변했다.",
    "내 사랑은 검술이었지만 다시 석궁.",
    "비틱으로는 세계 최강.",
    "비틱으로는 세계 최강.",
    "비틱으로는 세계 최강."
  ],
  "라마다": [
    "반포자이 자가에 롤스로이스 타는 부잣집 도련님"
  ],
  "버거": [
    "어이 숨씨"
  ],
  "찌": [
    "신씨",
    "바보",
    "멍충이",
    "딸깍좌"
  ],
  // ⚠️ 2026-08-27 사용자 요청 - "딸깍좌"가 더 자주 나오게 해달라는 요청으로,
  // 이 배열에서만 "딸깍좌"를 3번 넣어서 6개 중 3개(50%) 확률로 만듦(기존엔 4개 중
  // 1개=25%). 다른 원리 없이 그냥 배열에 같은 문구를 더 넣는 방식(!찌는 그대로 둠).
  "찌릿": [
    "신씨",
    "바보",
    "멍충이",
    "딸깍좌",
    "딸깍좌",
    "딸깍좌"
  ],
  "오오": [
    "바보",
    "멍충이"
  ],
  "레오": [
    "바보",
    "멍충이"
  ],
  "하늘": [
    "오늘이라구!? 인계동이야!?"
  ],
  "랑님": [
    "내칭구"
  ],
  "이랑": [
    "내칭구"
  ],
  "쌀": [
    "전격의 왕"
  ],
  "둥누": [
    "월드클래스 비주얼 스타"
  ],
  "존": [
    "교슷님"
  ],
  "존광": [
    "교슷님"
  ],
  "루이": [
    "루버지 짐덩이들 어비스 버스 태우다 바지적삼 다 적시셨네...",
    "루멘🙏"
  ],
  "굼바": [
    "충성 ^^7"
  ],
  "호두": [
    "(제가 보이시나요?)"
  ]
};

(function () {
  function makeFunCommand(name, lines) {
    GoombaBot.registerCommand(name, {
      hidden: true, // !도움/!명령어에 표시 안 함
      execute: function (chat) {
        var pick = lines[Math.floor(Math.random() * lines.length)];
        chat.reply(pick);
      }
    });
  }

  for (var name in funCommands) {
    if (funCommands.hasOwnProperty(name)) makeFunCommand(name, funCommands[name]);
  }
})();

// ---- !굼 (v1에서 이관 - 숨김 아님, 도움말에 보임) ----
/**
 * v1(길드용 굼바봇)에 있던 대표 명령어. 랜덤 응답(기본/희귀/전설)에 더해,
 * 사용자별 누적 호출 횟수를 Database에 저장해뒀다가 100/500/1000회 달성 시
 * 업적 문구를 함께 보여준다.
 *
 * ⚠️ 메신저봇R(API2)은 아직 고유 ID가 아니라 표시 닉네임으로만 사람을 구분하므로,
 * 닉네임이 같은 사람이 있으면 카운트가 섞일 수 있다 (플랫폼 자체의 한계, v1과 동일).
 */
(function () {
  var NORMAL_RESPONSES = [
    "바! \uD83D\uDE0E", "바! \uD83D\uDC4B", "바! 오늘도 출근 완료!", "바! 룬 찾으러 갑니다!",
    "바! 굼바봇 대기 중!", "바! 길드원 호출 확인! \uD83E\uDEE1", "바! 오늘도 행운의 룬을 기원합니다! \uD83C\uDF40"
  ];
  var RARE_RESPONSE = "\u2728 전설 응답 등장!\n\n바!!!!!!!!!!";
  var LEGENDARY_RESPONSE = "\uD83D\uDC51 운영자도 보기 힘든 전설의 굼바입니다.";
  var RARE_RATE = 2, LEGENDARY_RATE = 0.1;
  var ACHIEVEMENTS = [
    { threshold: 1000, label: "\uD83D\uDC51 굼바의 화신" },
    { threshold: 500, label: "\uD83C\uDFC5 굼바 마스터" },
    { threshold: 100, label: "\uD83C\uDFC6 굼바 중독자" }
  ];

  function pickBaseText() {
    var roll = Math.random() * 100;
    if (roll < LEGENDARY_RATE) return LEGENDARY_RESPONSE;
    if (roll < LEGENDARY_RATE + RARE_RATE) return RARE_RESPONSE;
    return NORMAL_RESPONSES[Math.floor(Math.random() * NORMAL_RESPONSES.length)];
  }
  function findNewAchievement(prev, next) {
    for (var i = 0; i < ACHIEVEMENTS.length; i++) {
      if (prev < ACHIEVEMENTS[i].threshold && next >= ACHIEVEMENTS[i].threshold) return ACHIEVEMENTS[i].label;
    }
    return null;
  }

  GoombaBot.registerCommand("굼", {
    category: "기본", summary: "굼바봇 불러요", usage: ["!굼"],
    execute: function (chat) {
      var key = "user_stats_" + chat.author.name;
      var stats = GoombaBot.storage.readStale(key) || { goomCallCount: 0 };
      var prev = stats.goomCallCount || 0, next = prev + 1;
      stats.goomCallCount = next; stats.lastUsedAt = Date.now();
      GoombaBot.storage.write(key, stats);

      var baseText = pickBaseText();
      var newAchievement = findNewAchievement(prev, next);
      chat.reply(newAchievement ? baseText + "\n\n\uD83C\uDF89 업적 달성! " + newAchievement + " (누적 " + next + "회)" : baseText);
    }
  });
})();

module.exports = { GoombaBot: GoombaBot };




},{"../core/cache.js":16,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],5:[function(require,module,exports){/**
 * commands/gathering.js
 * -----------------------
 * 데코 제작대 채집 루트(!채집) + 시즌3 신규 채집물(글란·거인의 무덤) 안내.
 * src/data/gathering/deco-materials.json을 읽어서 서비스를 만들고 그 위에 명령어를 붙인다.
 *
 * 시즌3 빌드(2026-12-30-s3-v2):
 *   - 생활 스킬 최대 레벨 37→40, 글란·거인의 무덤 신규 채집물 11종(공식 12/17 노트) 섹션 추가
 *   - !채집 시즌3 (별칭: 신규) 로 신규 채집물 목록, !채집 <이름/스킬/지역> 검색에 신규 채집물 포함
 *   - 오류 문구를 해요체로 정리
 */

var GoombaBot = require("../core/config.js").GoombaBot;
require("../core/format.js");
require("../core/router.js");

var DECO = require("../data/gathering/deco-materials.json");

GoombaBot.provider = GoombaBot.provider || {};

(function () {
  var CATEGORY_ICON = { "나무류": "🌲", "광석류": "⛏️", "기타": "🧺" };
  function categoryIcon(cat) { return CATEGORY_ICON[cat] || "📦"; }

  function getCategories() { return DECO.categories; }
  function findCategory(name) {
    for (var i = 0; i < DECO.categories.length; i++) {
      if (DECO.categories[i].category === name) return DECO.categories[i];
    }
    return null;
  }

  // ---- 재료 검색용 - material이 확인된(null이 아닌) 항목만 검색 대상에 올린다 ----
  var SEARCH_POOL = [];
  (function buildSearchPool() {
    for (var c = 0; c < DECO.categories.length; c++) {
      var cat = DECO.categories[c].category;
      var boxes = DECO.categories[c].boxes;
      for (var b = 0; b < boxes.length; b++) {
        if (boxes[b].material) SEARCH_POOL.push({ category: cat, entry: boxes[b] });
      }
    }
  })();

  function searchMaterial(keyword) {
    return GoombaBot.search.fuzzyFilter(SEARCH_POOL, keyword, function (item) { return item.entry.material; });
  }

  function getS3() { return DECO.s3 || { items: [], areas: [], processing: [] }; }

  /** 시즌3 신규 채집물 검색 - 이름/생산물/지역/생활스킬 어디에 걸려도 찾는다 */
  function searchS3(keyword) {
    var kw = String(keyword || "").replace(/\s+/g, "");
    if (!kw) return [];
    var items = getS3().items || [];
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var hay = String(it.name + it.skill + it.place + it.products + it.golden).replace(/\s+/g, "");
      if (hay.indexOf(kw) !== -1) out.push(it);
    }
    if (out.length) return out;
    return GoombaBot.search.fuzzyFilter(items, keyword, function (it) { return it.name; });
  }

  GoombaBot.provider.getGatheringCategories = getCategories;
  GoombaBot.provider.findGatheringCategory = findCategory;
  GoombaBot.provider.searchGatheringMaterial = searchMaterial;
  GoombaBot.provider.getGatheringS3 = getS3;
  GoombaBot.provider.searchGatheringS3 = searchS3;
})();

(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;
  var SECTION_LINE = "━━━━━━━━━━━━━━";
  var CATEGORY_ICON = { "나무류": "🌲", "광석류": "⛏️", "기타": "🧺" };
  function categoryIcon(cat) { return CATEGORY_ICON[cat] || "📦"; }

  /** 900자 기준 분할 - 모든 통에 제목을 붙인다 */
  function sendChunks(chat, header, lines, limit) {
    limit = limit || 900;
    var budget = limit - String(header).length - 14;
    if (budget < 200) budget = 200;
    var chunks = F.chunkLines(lines, budget);
    if (!chunks.length) { chat.reply(header); return; }
    if (chunks.length === 1) { chat.reply(header + "\n" + chunks[0].join("\n")); return; }
    for (var i = 0; i < chunks.length; i++) {
      chat.reply(header + " (" + (i + 1) + "/" + chunks.length + ")\n" + chunks[i].join("\n"));
    }
  }

  /** 박스 하나를 "이름 → 재료 x수량" 한 덩어리로 렌더링. material이 확인 안 된
   * 항목은 이름 대신 아이콘 생김새 힌트를 보여주고 "(확인 필요)"를 붙인다. */
  function formatBoxEntry(entry) {
    var lines = [entry.box];
    if (entry.material) {
      var tag = entry.confidence === "confirmed" ? "" : " (확인 필요 – 이름 확신도 낮음)";
      lines.push("→ " + entry.material + " × " + entry.qtyPer10 + tag);
    } else {
      lines.push("→ [확인 필요] " + (entry.materialHint || "이미지 글자가 흐려 재료명 확인 불가") + " × " + entry.qtyPer10);
    }
    if (entry.tip) lines.push("💡 " + entry.tip);
    return lines.join("\n");
  }

  function formatS3Item(it) {
    return it.icon + " " + it.skill + " Lv" + it.level + " · " + it.name + " (" + it.place + ") → " + it.products + " · 🏅 " + it.golden;
  }

  // ---- 화면 1: 메뉴 ----
  function replyMenu(chat) {
    var lines = [];
    var cats = P.getGatheringCategories();
    for (var i = 0; i < cats.length; i++) {
      lines.push(categoryIcon(cats[i].category) + " " + cats[i].category + " (" + cats[i].boxes.length + "개 상자)");
    }
    var s3 = P.getGatheringS3();
    lines.push("", "🆕 시즌3 신규 채집물 " + s3.items.length + "종 (글란·거인의 무덤) → !채집 시즌3");
    lines.push("", "사용법", "!채집 나무류", "!채집 통나무", "!채집 시즌3");
    lines.push("", "⚠️ " + DECO.note);
    chat.reply(F.box("🌿 데코 제작대 채집 루트", lines));
  }

  // ---- 화면 2: 카테고리별 목록 ----
  function replyCategory(chat, categoryName) {
    var cat = P.findGatheringCategory(categoryName);
    if (!cat) { chat.reply(F.emoji.error + " '" + categoryName + "' 분류가 없어요. (나무류/광석류/기타 · 시즌3)"); return; }
    var lines = [];
    for (var i = 0; i < cat.boxes.length; i++) {
      if (i > 0) lines.push("");
      lines.push(F.circled(i + 1) + " " + formatBoxEntry(cat.boxes[i]));
    }
    lines.push("", SECTION_LINE, "⚠️ " + DECO.note);
    chat.reply(F.box(categoryIcon(cat.category) + " " + cat.category, lines));
  }

  // ---- 화면 2-b: 시즌3 신규 채집물 ----
  function replyS3(chat) {
    var s3 = P.getGatheringS3();
    var header = "🎉 시즌3 신규 채집물 " + s3.items.length + "종 (글란·거인의 무덤)";
    var lines = ["기준 " + s3.asOf + " · 공식 12/17 노트 · " + s3.levelNote, ""];
    for (var i = 0; i < s3.items.length; i++) lines.push(formatS3Item(s3.items[i]));
    lines.push("", SECTION_LINE, "🗺️ 거인의 무덤 구역별");
    for (var a = 0; a < s3.areas.length; a++) lines.push("• " + s3.areas[a].area + ": " + s3.areas[a].items);
    if (s3.processing && s3.processing.length) {
      lines.push("", "⚙️ 신규 가공(Lv7 가공 시설): " + s3.processing.join(" · "));
    }
    lines.push("", "※ " + s3.areaNote);
    sendChunks(chat, header, lines, 900);
  }

  // ---- 화면 3: 재료 검색 결과 (시즌3 신규 채집물 포함) ----
  function replySearch(chat, keyword) {
    var results = P.searchGatheringMaterial(keyword);
    var s3Hits = P.searchGatheringS3(keyword);
    if (results.length === 0 && s3Hits.length === 0) {
      chat.reply(F.emoji.error + " '" + keyword + "' 검색 결과가 없어요.\n(아직 이름이 확인되지 않은 재료는 검색이 안 돼요 - !채집 나무류 · !채집 시즌3 으로 목록을 확인해 주세요)");
      return;
    }
    var lines = [];
    if (s3Hits.length) {
      lines.push("🆕 시즌3 신규 채집물");
      for (var s = 0; s < s3Hits.length; s++) lines.push("• " + formatS3Item(s3Hits[s]));
      if (results.length) lines.push("");
    }
    for (var i = 0; i < results.length; i++) {
      if (i > 0) lines.push("");
      var r = results[i];
      lines.push(categoryIcon(r.category) + " " + r.category);
      lines.push(formatBoxEntry(r.entry));
    }
    lines.push("", SECTION_LINE, "⚠️ " + DECO.note);
    sendChunks(chat, "🔍 재료 검색 결과 (" + (results.length + s3Hits.length) + "개)", lines, 900);
  }

  // ---- !채집 ----
  GoombaBot.registerCommand("채집", {
    category: "채집", summary: "데코 제작대 채집 루트(나무류/광석류/기타) · 시즌3 신규 채집물 조회", usage: ["!채집", "!채집 나무류", "!채집 통나무", "!채집 시즌3"], 
    detail: {
      title: "🌿 데코 제작대 채집 루트",
      examples: ["!채집", "!채집 나무류", "!채집 통나무", "!채집 시즌3"],
      features: [
        "!채집만 치면 나무류/광석류/기타 분류 목록이 나와요",
        "!채집 나무류처럼 분류명을 넣으면 그 분류의 데코 상자별 필요 재료/수량이 나와요",
        "!채집 통나무처럼 재료명(부분검색 가능)을 검색하면 그 재료가 필요한 데코 상자를 보여줘요",
        "!채집 시즌3(또는 !채집 신규)으로 글란·거인의 무덤 시즌3 신규 채집물 11종·구역별 채집물을 봐요",
        "수량은 전부 데코 상자 10회 제작 기준이에요(1회 필요량은 표시 수량 ÷ 10)",
        "이미지 글자가 흐려 정확히 확인 안 된 재료는 \"확인 필요\"로 표시해요(임의 추측 없음)"
      ]
    },
    execute: function (chat) {
      var args = chat.args;
      if (args.length === 0) { replyMenu(chat); return; }

      var first = String(args[0]);
      if (first === "나무류" || first === "광석류" || first === "기타") {
        replyCategory(chat, first);
        return;
      }
      if (first === "시즌3" || first === "신규" || first === "s3") {
        replyS3(chat);
        return;
      }

      var keyword = args.join(" ").trim();
      replySearch(chat, keyword);
    }
  });
})();

module.exports = { GoombaBot: GoombaBot };
},{"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/gathering/deco-materials.json":27}],6:[function(require,module,exports){

/**
 * commands/homework.js
 * -----------------------
 * 검은 구멍/어비스 구멍/심층 구멍/숙제 - 조회 서비스 + 명령어를 담당한다.
 * (!검구, !어구, !심구, !숙제)
 *
 * ⚠️ 어구/심구/숙제는 API를 못 찾으셨다고 하셔서 지어내지 않고 TODO로 남깁니다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

GoombaBot.provider = GoombaBot.provider || {};

(function () {
  var E = GoombaBotConfig.endpoints;

  // ---- 검은 구멍 설정 ----
  function getDeepHoleConfig() {
    var cacheKey = "deep_hole_config";
    var cached = GoombaBot.storage.read(cacheKey, GoombaBotConfig.cacheTtlMs.default);
    if (cached) return cached;
    try {
      var json = GoombaBot.http.getJson(E.deepHoleConfig);
      GoombaBot.storage.write(cacheKey, json);
      return json;
    } catch (e) {
      GoombaBot.log("검은 구멍 설정 조회 실패: " + e);
      return GoombaBot.storage.readStale(cacheKey) || null;
    }
  }

  // ---- 에린넷(erinn.kr) 공개 데이터 (시즌3, 2026-12-30) ----
  // 에린넷은 SvelteKit __data.json (devalue 평탄화 배열) 형식으로 내려온다:
  //   {type:"data", nodes:[{type:"data", data:[...]}, ...]}
  // data[]에는 원시값이 들어 있고, 객체 값·배열 원소는 data[]의 정수 인덱스를 가리킨다.
  // 여기서는 그 인덱스를 그대로 풀어서 평범한 객체로 만든다.
  var DUNCAN_SERVER = "\uB358\uCEE8"; // 수아 님이 지정한 서버(에린넷 응답은 8서버 전체라 클라이언트에서 거름)

  function resolveDevalueNode(data) {
    var memo = {};
    function get(i) {
      if (typeof i !== "number") return i;
      if (i < 0) return null;
      if (memo.hasOwnProperty("$" + i)) return memo["$" + i];
      var v = data[i];
      if (v === null || typeof v !== "object") { memo["$" + i] = v; return v; }
      if (Object.prototype.toString.call(v) === "[object Array]") {
        var arr = [];
        memo["$" + i] = arr;
        for (var a = 0; a < v.length; a++) arr.push(get(v[a]));
        return arr;
      }
      var obj = {};
      memo["$" + i] = obj;
      for (var k in v) { if (v.hasOwnProperty(k)) obj[k] = get(v[k]); }
      return obj;
    }
    return get(0);
  }

  function parseErinnData(text) {
    var doc = JSON.parse(String(text));
    var nodes = (doc && doc.nodes) || [];
    var found = null;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!node || !node.data) continue;
      var val = resolveDevalueNode(node.data);
      if (val && typeof val === "object" && (val.cells || val.schedule || val.servers)) found = val;
    }
    return found;
  }

  /** 에린넷 조회 - 캐시 허용(TTL). 실패하면 stale 캐시, 그것도 없으면 null */
  function fetchErinn(url, cacheKey, ttlMs) {
    var cached = GoombaBot.storage.read(cacheKey, ttlMs);
    if (cached) return cached;
    try {
      var data = parseErinnData(GoombaBot.http.getRawText(url, 12000));
      if (data) { GoombaBot.storage.write(cacheKey, data); return data; }
    } catch (e) {
      GoombaBot.log("에린넷 조회 실패(" + url + "): " + e);
    }
    return GoombaBot.storage.readStale(cacheKey) || null;
  }

  /** 모니터 전용 - 항상 새로(실패시 null, stale로 새 출현을 오인하지 않게) */
  function fetchErinnFresh(url, cacheKey) {
    try {
      var data = parseErinnData(GoombaBot.http.getRawText(url, 12000));
      if (data) { GoombaBot.storage.write(cacheKey, data); return data; }
    } catch (e) {
      GoombaBot.log("에린넷 조회 실패(모니터, " + url + "): " + e);
    }
    return null;
  }

  /** 심층 구멍(에린넷 제목 "심층 검은 구멍") - 던컨 서버만 걸러서 돌려준다 */
  function filterDuncanDeepHoles(data) {
    if (!data) return null;
    var now = Date.now();
    var cells = data.cells || {};
    var areaList = [];
    var areas = data.areas || [];
    for (var a = 0; a < areas.length; a++) {
      var area = areas[a];
      var cell = cells[DUNCAN_SERVER + "|" + area];
      if (!cell || !cell.holes || !cell.holes.length) continue;
      var holes = [];
      for (var h = 0; h < cell.holes.length; h++) {
        holes.push({ level: cell.holes[h].level, expiresAtMs: cell.holes[h].expiresAtMs });
      }
      areaList.push({ area: area, holes: holes });
    }
    var occ = data.occurrences || [];
    var duncanOcc = [];
    for (var o = 0; o < occ.length; o++) {
      if (occ[o] && String(occ[o].server) === DUNCAN_SERVER) duncanOcc.push(occ[o]);
    }
    return { ok: true, updatedAtMs: data.updatedAtMs || 0, areas: areaList, occurrences: duncanOcc, now: now };
  }

  function getAbyssHoleStatus() {
    var data = fetchErinn(E.erinnHolesAbyss, "erinn_holes_abyss", 5 * 60 * 1000);
    if (!data || !data.schedule) return null;
    var sched = data.schedule;
    var timeline = sched.timeline || [];
    var nextAt = null, upcoming = [];
    for (var i = 0; i < timeline.length; i++) {
      if (timeline[i] && timeline[i].at) {
        if (nextAt === null) nextAt = timeline[i].at;
        upcoming.push(timeline[i].at);
      }
    }
    if (nextAt === null) return null;
    return { ok: true, nextAt: nextAt, upcoming: upcoming, updatedAtMs: sched.updatedAtMs || data.updatedAtMs || 0, isMaintenance: !!(sched.maintenance && sched.maintenance.isMaintenance) };
  }

  function getDeepDungeonStatus() {
    var data = fetchErinn(E.erinnHoles, "erinn_holes_deep", 60 * 1000);
    return filterDuncanDeepHoles(data);
  }

  function getDeepDungeonStatusFresh() {
    var data = fetchErinnFresh(E.erinnHoles, "erinn_holes_deep");
    return filterDuncanDeepHoles(data);
  }

  function getHomeworkStatus() { return null; } // TODO: 숙제 API 확인되면 구현

  GoombaBot.provider.getDeepHoleConfig = getDeepHoleConfig;
  GoombaBot.provider.getAbyssHoleStatus = getAbyssHoleStatus;
  GoombaBot.provider.getDeepDungeonStatus = getDeepDungeonStatus;
  GoombaBot.provider.getDeepDungeonStatusFresh = getDeepDungeonStatusFresh;
  GoombaBot.provider.getHomeworkStatus = getHomeworkStatus;
  GoombaBot.provider.DUNCAN_SERVER = DUNCAN_SERVER;
})();

(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;
  var extractField = GoombaBot.http.extractField;


  // ---- !검구 (검은 구멍) ----
  // ⚠️ 추측 필드명(recommendedAreas 등)이 실제와 다르면 전부 "정보 없음"으로 보이던 문제가
  // 있었음 - 추측 대신 응답에 실제로 들어있는 필드를 F.renderDetail로 전부 자동 나열한다.
  // (필드명이 완전히 다르게 와도 정상 표시됨 - !진단 9번(검은구멍)으로 실제 필드명 확인 가능)
  GoombaBot.registerCommand("검구", {
    category: "던전", summary: "검은 구멍 추천/추적 지역", usage: ["!검구"],
    detail: { title: "\uD83D\uDD73 검은 구멍", examples: ["!검구"], features: ["응답에 실제로 들어있는 필드를 전부 자동으로 보여줍니다(필드명이 달라도 안전)"] },
    execute: function (chat) {
      var config = P.getDeepHoleConfig();
      if (!config) { GoombaBot.log("검은 구멍 정보 조회 실패"); chat.reply(F.emoji.warn + " 검은 구멍 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var isArray = Object.prototype.toString.call(config) === "[object Array]";
      var out = [];
      if (isArray) {
        for (var i = 0; i < config.length; i++) {
          var entry = config[i];
          var entryName = extractField(entry, ["name", "area", "areaName", "title"]);
          var entryLines = F.renderDetailAll(entry, {});
          out.push((entryName ? "▸ " + entryName : "▸ " + (i + 1) + "번째 지역") + (entryLines.length ? "\n" + entryLines.join("\n") : ""));
        }
      } else {
        out = F.renderDetailAll(config, {});
      }
      if (out.length === 0) { GoombaBot.log("검은 구멍 응답 구조 확인 필요(표시할 필드 없음)"); chat.reply(F.emoji.warn + " 검은 구멍 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }
      out.push("");
      out.push(buildDuncanSummaryLine(P.getDeepDungeonStatus ? P.getDeepDungeonStatus() : null));
      chat.reply(F.box("\uD83D\uDD73 검은 구멍", out));
    }
  });

  /** 에린넷 던컨 서버 현재 출현 한 줄 요약 (실패/없음도 안내) */
  function buildDuncanSummaryLine(status) {
    if (!status) return "🕳️ 던컨 서버 현재 출현: 지금은 에린넷 정보를 못 불러왔어요";
    if (!status.areas || !status.areas.length) return "🕳️ 던컨 서버 현재 출현: 없음";
    var parts = [];
    for (var i = 0; i < status.areas.length; i++) {
      var a = status.areas[i];
      var lv = (a.holes && a.holes.length) ? a.holes[0].level : null;
      parts.push(a.area + (lv ? " Lv" + lv : "") + (a.holes.length > 1 ? " ×" + a.holes.length : ""));
    }
    return "🕳️ 던컨 서버 현재 출현: " + parts.join(" · ");
  }

  // ---- 어비스 구멍(!어구) - API 없이 "기준시각 + 36시간15분 간격"으로 계산 ----
  // ⚠️ 심층 구멍/숙제는 여전히 API 미확인이라 TODO로 남긴다(어구만 계산식으로 구현).
  var ABYSS_INTERVAL_MS = 36 * 3600 * 1000 + 15 * 60 * 1000; // 36시간 15분
  var ABYSS_DURATION_MS = 15 * 60 * 1000; // 출현 지속 15분
  // ⚠️ 2026-12-30-s3-v2 - 에린넷 확인값으로 기준 시각 보정(기존 저장값과 334분 어긋나 있던 문제):
  //   다음 어비스 구멍 2026-12-31 04:41 KST (에린넷 /holes/abyss timeline[0]) · 36시간 15분 간격
  //   기기 로컬 시간대(Asia/Seoul) 기준으로 생성해 Date.parse 환경차를 피한다.
  var ABYSS_DEFAULT_BASE_MS = new Date(2026, 11, 31, 4, 41, 0, 0).getTime();
  var ABYSS_BASE_KEY = "abyss_base_time_v2"; // 예전 키(abyss_base_time, 7월 설정값)는 무시하고 새 키로 시작

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function formatDateTime(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  /** 받침 판별 조사: 받침 없음/ㄹ이면 "로", 그 외에는 "으로" (예: 20:00로, 14시로, 15시 30분으로) */
  function josaRo(text) {
    var txt = String(text || "");
    var ch = txt.charAt(txt.length - 1);
    if (!ch) return "로";
    var code = ch.charCodeAt(0);
    if (code < 0xAC00 || code > 0xD7A3) return "로";
    var jong = (code - 0xAC00) % 28;
    return (jong === 0 || jong === 8) ? "로" : "으로";
  }
  function formatTimeOnly(ms) {
    var d = new Date(ms);
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function formatRemaining(ms) {
    if (ms < 0) ms = 0;
    var totalMin = Math.floor(ms / 60000);
    var h = Math.floor(totalMin / 60);
    var m = totalMin % 60;
    return h + "시간 " + m + "분";
  }
  function getAbyssBaseTime() {
    var stored = GoombaBot.storage.readStale(ABYSS_BASE_KEY);
    return (typeof stored === "number" && stored > 0) ? stored : ABYSS_DEFAULT_BASE_MS;
  }
  /** 다음 어구 시각 - 에린넷 실시간 timeline 1순위, 실패/지난 값이면 기준시각 + 36시간15분 */
  function getNextAbyssInfo(now) {
    var live = null;
    try { live = P.getAbyssHoleStatus ? P.getAbyssHoleStatus() : null; } catch (eLive) { live = null; }
    if (live && live.nextAt && live.nextAt > now) {
      var up = [];
      if (live.upcoming && live.upcoming.length) {
        for (var u = 0; u < live.upcoming.length && up.length < 5; u++) { if (live.upcoming[u] > now) up.push(live.upcoming[u]); }
      }
      if (!up.length) up.push(live.nextAt);
      while (up.length < 5) up.push(up[up.length - 1] + ABYSS_INTERVAL_MS);
      return { next: live.nextAt, upcoming: up, source: "에린넷 실시간" };
    }
    var base = getAbyssBaseTime();
    var next = computeNextAbyssOccurrence(base, now);
    var list = [];
    for (var i = 0; i < 5; i++) list.push(next + i * ABYSS_INTERVAL_MS);
    return { next: next, upcoming: list, source: "기준 시각 + 36시간 15분" };
  }
  function computeNextAbyssOccurrence(baseTime, now) {
    if (now <= baseTime) return baseTime;
    var n = Math.ceil((now - baseTime) / ABYSS_INTERVAL_MS);
    return baseTime + n * ABYSS_INTERVAL_MS;
  }
  /** ⚠️ 2026-12-31-s3-v2.3.2 - now보다 '엄격히 미래'인 유효 회차만 돌려준다(이미 지난 회차는 절대 돌려주지 않는다).
   *  · 지금(first-run/기준시각 변경)이면 after=null, · 회차를 하나 소비한 뒤 다음 회차로 넘길 때는 after=직전 회차.
   *  기존에는 record.forOccurrence가 과거에 머문 채 sentStages가 덜 차 있으면 그 과거 회차로
   *  '생성 30분 전'이 21시간 뒤에 발송됐다 → 미래 회차만 다루도록 바꿨다. */
  function computeNextFutureOccurrence(baseTime, now, after) {
    var next = computeNextAbyssOccurrence(baseTime, now);
    if (next <= now) next += ABYSS_INTERVAL_MS; // base와 정확히 같은 순간(msUntil=0)도 이번 회차는 끝난 것으로 본다
    if (after && next <= after) {
      next += (Math.floor((after - next) / ABYSS_INTERVAL_MS) + 1) * ABYSS_INTERVAL_MS;
    }
    return next;
  }

  /**
   * ⚠️ 알림 단계 정의 - 시간이 큰 순서대로. 각 단계의 ms는 "이 시간 이하로 남으면
   * 이 단계"라는 뜻(예: 30분=1800000ms 이하 남았을 때). 순서대로 하나씩만 보낸다.
   * 예전 코드는 "정확히 29~30분 남았을 때"처럼 폭이 좁은 시간창으로 체크해서,
   * 타이밍이 살짝만 어긋나도 알림을 통째로 놓칠 위험이 있었다 - 이번에는
   * "이 시간 이하로 남았고 + 아직 이 단계를 안 보냈으면" 방식으로 바꿔서 그런
   * 위험을 없앴다(모니터가 늦게 돌아도 다음 체크 때 확실히 잡힘).
   */
  // ⚠️ 요청 반영 - 기존엔 30/15/5분전+시작시각 4단계였는데, "30분전/15분전 2번만,
  // 스팸 방지를 위해 같은 회차엔 각 1회씩만" 요청받아서 2단계로 축소하고 메시지도
  // 요청하신 박스 스타일(🍄 굼바 알림 + 생성예정 날짜/시간 + 남은시간)로 바꿨다.
  // 중복방지는 기존 sentStages 기록 방식 그대로라 추가 작업 불필요(이미 회차당 1회만 감).
  function buildAbyssStageMessage(next, minutesLabel) {
    return F.box("\uD83C\uDF44 굼바 알림", [
      "\uD83D\uDC41 어비스 구멍 생성 " + minutesLabel + "분 전입니다.",
      "\uD83D\uDD52 생성 예정",
      formatDateTime(next),
      "남은 시간 : " + minutesLabel + "분"
    ]);
  }

  var ABYSS_STAGES = [
    { key: "30min", ms: 30 * 60000, message: function (next) { return buildAbyssStageMessage(next, 30); } },
    { key: "15min", ms: 15 * 60000, message: function (next) { return buildAbyssStageMessage(next, 15); } }
  ];

  /** ⚠️ 2026-12-31-s3-v2.3.2 - 지금 남은 시간(msUntil > 0)에 맞는 '가장 타이트한' 단계 하나를 고른다.
   *  예) 29분 남음 → 30분 단계 / 14분 남음 → 15분 단계 / 15분 넘게 남음 → -1(발송 안 함).
   *  (ABYSS_STAGES는 ms가 큰 순서대로 들어있으므로 뒤에서부터 찾는다) */
  function pickAbyssStageIndex(msUntil) {
    for (var i = ABYSS_STAGES.length - 1; i >= 0; i--) {
      if (msUntil <= ABYSS_STAGES[i].ms) return i;
    }
    return -1;
  }

  /** 지금 이 순간(now) 기준으로, next 발생시각까지 이미 지나버린 단계들은 "보낸 것"으로
   * 선반영해서 나중에 뒤늦게 쏟아지지 않게 한다(예: 8분 전에 등록하면 30/15분 단계는
   * 조용히 건너뛰고 5분/시작만 남긴다). */
  function buildAlreadyPassedStages(next, now) {
    var msUntil = next - now;
    var passed = [];
    for (var i = 0; i < ABYSS_STAGES.length; i++) {
      if (msUntil <= ABYSS_STAGES[i].ms) passed.push(ABYSS_STAGES[i].key);
    }
    return passed;
  }

  GoombaBot.registerMonitor("어구감시모니터", {
    intervalMs: 30000, // 30초마다 체크(1분 단위 시간창을 없앴으니 더 자주 봐도 안전)
    check: function () {
      if (GoombaBot.storage.readStale("abyss_monitor_enabled") !== true) return null;
      var baseTime = getAbyssBaseTime();
      if (!baseTime) return null;

      var now = Date.now();
      var record = GoombaBot.storage.readStale("abyss_alerted_stages");

      // ⚠️ 핵심 - "지금 이 순간 기준으로 다음 회차"를 매번 새로 계산하면, 정확한
      // 발생시각을 살짝이라도 지나는 순간 computeNextAbyssOccurrence가 36시간 15분
      // 뒤의 "그 다음 회차"로 넘어가버려서 "시작 시각" 알림을 사실상 절대 못 잡는다
      // (체크 주기가 그 찰나의 순간과 정확히 겹칠 확률이 거의 없기 때문). 그래서
      // "지금 추적 중인 회차"를 그대로 유지하다가, 그 회차의 단계를 다 보낸
      // 뒤에만 다음 회차로 넘어간다.
      // ⚠️ 2026-12-31-s3-v2.3.2 - 단, 추적 중인 회차가 '이미 지나갔으면(msUntil <= 0)'
      // 단계가 덜 찼어도 그 회차는 버리고 다음 '미래' 회차만 계산한다. 기존 코드는
      // record.forOccurrence가 과거(예: 2026-12-31 04:41)에 머문 채 sentStages가 비어 있으면
      // msUntil(약 -21시간) <= 30분 이 항상 참이 돼서 "어비스 구멍 생성 30분 전입니다"를
      // 21시간 늦게 발송했다(뒷북 알림).
      var target;
      if (!record || !record.forOccurrence) {
        target = computeNextFutureOccurrence(baseTime, now, null);
        record = { forOccurrence: target, sentStages: [] };
      } else {
        target = record.forOccurrence;
        if (!record.sentStages || typeof record.sentStages.length !== "number") record.sentStages = [];
        if (record.sentStages.length >= ABYSS_STAGES.length || target - now <= 0) {
          target = computeNextFutureOccurrence(baseTime, now, target);
          // 이미 시점이 지난 단계는 선반영해두는 기존 방식 그대로(뒤늦게 몰아서 나가지 않게)
          record = { forOccurrence: target, sentStages: buildAlreadyPassedStages(target, now) };
        }
      }

      var msUntil = target - now;
      // 미래 시각이라도 정상 범위(0 < msUntil <= 30분)일 때만 발송한다.
      var stageIndex = (msUntil > 0) ? pickAbyssStageIndex(msUntil) : -1;
      if (stageIndex === -1) {
        GoombaBot.storage.write("abyss_alerted_stages", record);
        return null;
      }

      var stage = ABYSS_STAGES[stageIndex];
      if (record.sentStages.indexOf(stage.key) !== -1) {
        GoombaBot.storage.write("abyss_alerted_stages", record);
        return null;
      }

      // 이 단계보다 여유 있는(ms가 큰) 단계들은 시점이 이미 지났으므로 함께 '보냄' 처리한다.
      // (예: 14분 남은 상태에서 처음 체크 → 30분 단계는 건너뛰고 15분 단계만 보낸다)
      for (var p = 0; p < stageIndex; p++) {
        if (record.sentStages.indexOf(ABYSS_STAGES[p].key) === -1) record.sentStages.push(ABYSS_STAGES[p].key);
      }
      record.sentStages.push(stage.key);
      GoombaBot.storage.write("abyss_alerted_stages", record);
      return stage.message(target);
    },
    rooms: function () { return GoombaBotConfig.alertRooms || []; }
  });

  /** "30분뒤"/"30분전"/"30분" 어디에 있든 숫자만 뽑아낸다. 못 찾으면 null. */
  function parseMinutesArg(text) {
    var m = String(text).match(/(\d+)\s*분/);
    if (!m) return null;
    var n = parseInt(m[1], 10);
    return isNaN(n) ? null : n;
  }

  GoombaBot.registerCommand("어구", {
    category: "던전", summary: "다음 어비스 구멍 시간/남은시간/이후 일정, 개인 알림 등록", usage: ["!어구", "!어구 알림 30분뒤", "!어구 알림확인"],
    detail: {
      title: "\uD83D\uDD73 어비스 구멍", examples: ["!어구", "!어구 알림 30분뒤", "!어구 알림확인"],
      features: [
        "에린넷(/holes/abyss) 실시간 일정을 우선 사용하고, 실패하면 기준 시각(2026-12-31 04:41) + 36시간 15분 간격으로 계산해요(출현 지속 15분)",
        "!어구 알림 [N]분뒤(또는 분전)로 다음 생성 N분 전에 이 방으로 알림을 한 번 받을 수 있어요(누구나 사용 가능)",
        "!어구 알림확인으로 이 방에 등록된 알림이 실제로 저장돼 있는지, 발송 시각이 언제인지 확인할 수 있어요",
        "관리자는 !어구기준으로 기준시각을 조정하고 !어구감시로 방 전체 자동알림을 켤 수 있어요"
      ]
    },
    execute: function (chat) {
      // ⚠️ "!어구 알림 30분뒤" - 개인이 원하는 리드타임으로 일회성 알림을 등록한다.
      // 기존 "!어구감시"(관리자 전용, 방 전체, 30/15/5분+시작 고정 4단계)와는 별개의
      // 기능 - 이건 누구나 쓸 수 있고, 원하는 분 단위를 직접 지정할 수 있다.
      // ⚠️ 트러블슈팅용 - 등록한 알림이 실제로 저장돼 있는지, 언제 발송 예정인지
      // 직접 확인할 수 있게. "알림이 안 온다"는 문의가 들어와서 추가함(실기기에서
      // Event.TICK 자체가 안 도는 건지, 등록이 잘못된 건지 구분하기 위함).
      if (String(chat.args[0]) === "알림확인") {
        var myPending = GoombaBot.storage.readStale("abyss_custom_alerts") || [];
        var myRoomPending = [];
        for (var pi = 0; pi < myPending.length; pi++) { if (myPending[pi].room === chat.room.name) myRoomPending.push(myPending[pi]); }
        if (myRoomPending.length === 0) {
          chat.reply(F.emoji.warn + " 이 방에 등록된 어구 알림이 없어요.");
          return;
        }
        var confirmLines = [];
        var nowCheck = Date.now();
        for (var ci = 0; ci < myRoomPending.length; ci++) {
          var p = myRoomPending[ci];
          confirmLines.push("생성 " + p.minutesBefore + "분 전 알림");
          confirmLines.push("발송 예정 " + formatDateTime(p.alertAt) + (p.alertAt <= nowCheck ? " (지금쯤 발송됐어야 함 - 안 왔다면 !버전 확인 필요)" : " (아직 안 됨)"));
        }
        chat.reply(F.box("\uD83D\uDD14 등록된 어구 알림", confirmLines));
        return;
      }

      if (String(chat.args[0]) === "알림") {
        var minutes = parseMinutesArg(chat.args.slice(1).join(" "));
        if (minutes === null || minutes <= 0) {
          chat.reply(F.usageBlock(["!어구 알림 30분뒤", "!어구 알림 10분전"]));
          return;
        }

        var nowForAlert = Date.now();
        var nextForAlert = getNextAbyssInfo(nowForAlert).next;
        var alertAt = nextForAlert - minutes * 60000;

        if (alertAt <= nowForAlert) {
          chat.reply(F.emoji.warn + " 이미 그 시점이 지났어요. 다음 생성까지 " + formatRemaining(nextForAlert - nowForAlert) + " 남았어요.");
          return;
        }

        var pendingAlerts = GoombaBot.storage.readStale("abyss_custom_alerts") || [];
        pendingAlerts.push({
          room: chat.room.name,
          minutesBefore: minutes,
          forOccurrence: nextForAlert,
          alertAt: alertAt
        });
        GoombaBot.storage.write("abyss_custom_alerts", pendingAlerts);

        chat.reply(F.box("\uD83D\uDD14 알림 등록 완료", [
          F.field("기준", "생성 " + minutes + "분 전"),
          F.field("다음 생성", formatDateTime(nextForAlert)),
          F.field("알림 예정", formatDateTime(alertAt))
        ]));
        return;
      }

      var now = Date.now();
      var info = getNextAbyssInfo(now);
      var next = info.next;

      var lines = [
        F.field("다음 생성", formatDateTime(next)),
        F.field("남은 시간", formatRemaining(next - now)),
        F.field("출현 지속", "15분"),
        F.field("출처", info.source),
        "",
        "\uD83D\uDCC5 이후 일정"
      ];
      for (var i = 0; i < 5; i++) lines.push("• " + formatDateTime(info.upcoming[i]));

      chat.reply(F.box("\uD83D\uDD73 어비스 구멍", lines));
    }
  });

  // ⚠️ "!어구 알림"으로 등록된 개인 알림 - 각자 다른 방/다른 리드타임일 수 있어서
  // 기존 모니터 방식(메시지 하나를 rooms() 목록에 그대로 뿌리는 방식)으로는 표현이
  // 안 된다. 그래서 이 모니터는 return으로 메시지를 넘기는 대신, 알림마다 직접
  // GoombaBot.bot.send(그 방, 메시지)를 호출한다.
  GoombaBot.registerMonitor("어구커스텀알림모니터", {
    intervalMs: 30000,
    check: function () {
      var pending = GoombaBot.storage.readStale("abyss_custom_alerts") || [];
      if (!pending.length) return null;

      var now = Date.now();
      var remaining = [];
      for (var i = 0; i < pending.length; i++) {
        var p = pending[i];
        if (now >= p.alertAt) {
          // ⚠️ 2026-12-31-s3-v2.3.2 - 해당 회차 시각이 이미 지났으면 뒷북 알림을 보내지 않고 조용히 버린다.
          if (p.forOccurrence && now >= p.forOccurrence) continue;
          try {
            GoombaBot.bot.send(p.room, "\uD83E\uDE9D 어구 알림!\n요청하신 대로 다음 생성 " + p.minutesBefore + "분 전입니다.\n\uD83D\uDD52 예정 시간 : " + formatTimeOnly(p.forOccurrence));
          } catch (sendError) {
            GoombaBot.log("어구 커스텀 알림 전송 실패: " + sendError);
          }
        } else if (now < p.forOccurrence) {
          remaining.push(p); // 아직 시점이 안 된 것만 유지
        }
        // 이미 발송했거나(now>=alertAt) 회차 자체가 지나버린 건 자동으로 정리(remaining에서 빠짐)
      }
      GoombaBot.storage.write("abyss_custom_alerts", remaining);
      return null; // 직접 send했으니 반환 메시지 없음
    },
    rooms: function () { return []; }
  });

  /** 기준시각을 반영한다 - !어구기준과 대화형 입력 둘 다 재사용. 등록 시점에 이미
   * 지나버린 알림 단계는 조용히 건너뛰도록(뒤늦게 몰아서 오지 않도록) 미리 "보낸 것"으로
   * 기록해둔다(예: 8분 전에 등록하면 30분/15분 단계는 건너뛰고 5분/시작만 남음). */
  function applyAbyssBaseTime(ms) {
    GoombaBot.storage.write(ABYSS_BASE_KEY, ms);
    var now = Date.now();
    var next = computeNextFutureOccurrence(ms, now, null);
    GoombaBot.storage.write("abyss_alerted_stages", { forOccurrence: next, sentStages: buildAlreadyPassedStages(next, now) });
  }

  /** "yyyy-mm-dd hh:mm" 형태를 파싱한다(공백 하나로 구분된 하나의 문자열). 실패하면 null. */
  /**
   * 붙여넣은 텍스트(모비라이프 복사 내용 등) 어디에 있든, 맨 처음 나오는
   * 날짜/시간을 찾아 기준시각으로 쓴다. 두 형태를 지원:
   *   1) "yyyy-mm-dd hh:mm" (기존 그대로, 연/월/일/시/분 전부 명시)
   *   2) "N일 H시 M분" (연/월 없음 - 지금 기준으로 가장 가까운 미래로 추정.
   *      이미 지난 날짜면 다음 달로 넘긴다)
   * 어느 쪽도 못 찾으면 null.
   */
  function parseAbyssDateTime(text) {
    var s = String(text);

    var full = s.match(/(\d{4})-(\d{2})-(\d{2})[^\d]+(\d{1,2}):(\d{2})/);
    if (full) {
      var d1 = new Date(Number(full[1]), Number(full[2]) - 1, Number(full[3]), Number(full[4]), Number(full[5]), 0, 0);
      if (!isNaN(d1.getTime())) return d1.getTime();
    }

    var short = s.match(/(\d{1,2})\s*일\s*(\d{1,2})\s*시\s*(\d{1,2})\s*분/);
    if (short) {
      var day = Number(short[1]), hour = Number(short[2]), minute = Number(short[3]);
      var now = new Date();
      var candidate = new Date(now.getFullYear(), now.getMonth(), day, hour, minute, 0, 0);
      // 계산한 날짜가 이미 24시간 넘게 지난 과거면, 이번 달이 아니라 다음 달 얘기라고 보고 넘긴다.
      if (candidate.getTime() < now.getTime() - 24 * 3600 * 1000) {
        candidate = new Date(now.getFullYear(), now.getMonth() + 1, day, hour, minute, 0, 0);
      }
      if (!isNaN(candidate.getTime())) return candidate.getTime();
    }

    return null;
  }

  GoombaBot.registerCommand("어구기준", {
    category: "던전", adminOnly: true, summary: "어비스 구멍 기준 시각 설정(점검 등으로 시간 변경 시)", usage: ["!어구기준 2026-12-31 04:41"],
    detail: { title: "\uD83D\uDD73 어구 기준시각 설정", examples: ["!어구기준 2026-12-31 04:41"], features: ["이 시각을 기준으로 이후 모든 일정이 36시간 15분 간격으로 다시 계산돼요", "평소에는 에린넷 실시간 일정을 먼저 쓰고, 에린넷을 못 불러올 때만 이 기준 시각을 사용해요"] },
    execute: function (chat) {
      var dateStr = String(chat.args[0] || "");
      var timeStr = String(chat.args[1] || "");
      var ms = parseAbyssDateTime(dateStr + " " + timeStr);

      if (ms === null) {
        chat.reply(F.usageBlock(["!어구기준 2026-12-31 04:41"]));
        return;
      }

      applyAbyssBaseTime(ms);
      chat.reply(F.emoji.ok + " 어구 기준 시각을 " + formatDateTime(ms) + josaRo(formatDateTime(ms)) + " 설정했어요. 이후 일정은 이 시각 기준으로 다시 계산돼요.");
    }
  });

  var ABYSS_AWAIT_TTL_MS = 10 * 60 * 1000; // 10분 안에 답을 안 주면 대기 취소

  GoombaBot.registerCommand("어구감시", {
    category: "던전", adminOnly: true, summary: "어비스 구멍 자동 알림 시작/켜기/끄기", usage: ["!어구감시 시작 2026-12-31 04:41", "!어구감시 켜기", "!어구감시 끄기"],
    detail: {
      title: "\uD83D\uDD73 어구 감시", examples: ["!어구감시 시작 2026-12-31 04:41", "!어구감시 켜기", "!어구감시 끄기"],
      features: [
        "시작: 날짜/시간을 붙이면 바로 설정하고 알림을 시작해요(!어구감시 2026-12-31 04:41). \"시작\"만 치면 봇이 시간을 물어봐요",
        "켜기/끄기: 이미 기준시각이 설정된 상태에서 알림만 껐다 켰다 할 때"
      ]
    },
    execute: function (chat) {
      var sub = String(chat.args[0] || "");

      if (sub === "시작") {
        // ⚠️ 대화형(다음 메시지로 날짜 받기)이 일부 메신저봇R 환경에서 Event.MESSAGE가
        // 안 걸려서 동작 안 하는 게 실기기로 확인됨 - "!어구감시 시작 2026-07-30 14:00"
        // 처럼 날짜를 바로 붙여서 쓰면 대화형 단계 없이 즉시 설정+알림켜기까지 끝나도록
        // 만든다(기존 대화형 방식은 인자 없이 "시작"만 쳤을 때는 그대로 남겨둔다).
        var dateArg = String(chat.args[1] || "");
        var timeArg = String(chat.args[2] || "");
        if (dateArg) {
          var msStart = parseAbyssDateTime(dateArg + " " + timeArg);
          if (msStart === null) {
            chat.reply(F.usageBlock(["!어구감시 시작", "!어구감시 2026-12-31 04:41"]));
            return;
          }
          applyAbyssBaseTime(msStart);
          GoombaBot.storage.write("abyss_monitor_enabled", true);
          var nextStart = computeNextAbyssOccurrence(msStart, Date.now());
          chat.reply(F.emoji.ok + " 어구 기준 시각을 " + formatDateTime(msStart) + josaRo(formatDateTime(msStart)) + " 설정하고 자동 알림을 시작했어요.\n다음 생성: " + formatDateTime(nextStart));
          return;
        }

        GoombaBot.storage.write("abyss_awaiting_input", { name: chat.author.name, room: chat.room.name, at: Date.now() });
        chat.reply(F.emoji.calc + " 다음 어구 시간을 입력해 주세요.\n예) 2026-12-31 04:41\n(또는 !어구감시 2026-12-31 04:41 처럼 바로 붙여도 돼요)");
        return;
      }
      if (sub === "켜기") { GoombaBot.storage.write("abyss_monitor_enabled", true); chat.reply(F.emoji.ok + " 어구 자동 알림을 켰어요."); return; }
      if (sub === "끄기") { GoombaBot.storage.write("abyss_monitor_enabled", false); chat.reply(F.emoji.ok + " 어구 자동 알림을 껐어요."); return; }
      if (sub) {
        var msDirect = parseAbyssDateTime(sub + " " + String(chat.args[1] || ""));
        if (msDirect !== null) {
          applyAbyssBaseTime(msDirect);
          GoombaBot.storage.write("abyss_monitor_enabled", true);
          var nextDirect = computeNextAbyssOccurrence(msDirect, Date.now());
          chat.reply(F.emoji.ok + " 어구 기준 시각을 " + formatDateTime(msDirect) + josaRo(formatDateTime(msDirect)) + " 설정하고 자동 알림을 시작했어요.\n다음 생성: " + formatDateTime(nextDirect));
          return;
        }
      }
      chat.reply(F.usageBlock(["!어구감시 시작", "!어구감시 2026-12-31 04:41", "!어구감시 켜기", "!어구감시 끄기"]));
    }
  });

  // ⚠️ "!어구감시 시작"으로 물어본 직후, "!"로 시작하지 않는 일반 메시지로 시간이
  // 오면 그 값을 기준시각으로 잡고 알림도 자동으로 켠다. 대기 상태가 아니거나,
  // 다른 사람이 보낸 메시지거나, 10분이 지났으면 완전히 무시한다(평소 잡담과 안 섞임).
  GoombaBot.registerMessageHandler(function (chat) {
    var awaiting = GoombaBot.storage.readStale("abyss_awaiting_input");
    if (!awaiting) return false;
    if (Date.now() - awaiting.at > ABYSS_AWAIT_TTL_MS) { GoombaBot.storage.write("abyss_awaiting_input", null); return false; }
    if (String(chat.author.name) !== String(awaiting.name) || String(chat.room.name) !== String(awaiting.room)) return false;

    var raw = null;
    try { raw = chat.message; } catch (e1) {}
    if (raw === null || raw === undefined) { try { raw = chat.content; } catch (e2) {} }
    if (raw === null || raw === undefined) { try { raw = chat.msg; } catch (e3) {} }
    if (raw === null || raw === undefined) { try { raw = chat.text; } catch (e4) {} }
    if (raw === null || raw === undefined) return false;
    if (String(raw).indexOf(String(GoombaBotConfig.commandPrefix)) === 0) return false; // "!"명령어는 이 핸들러 몫이 아님

    var ms = parseAbyssDateTime(raw);
    if (ms === null) {
      chat.reply(F.emoji.warn + " 형식을 확인할 수 없어요. 예) 2026-12-31 04:41");
      return true; // 형식오류여도 이 메시지는 "어구시간 입력 시도"로 처리(잡담과 안 섞이게)
    }

    GoombaBot.storage.write("abyss_awaiting_input", null);
    applyAbyssBaseTime(ms);
    GoombaBot.storage.write("abyss_monitor_enabled", true);

    var next = computeNextAbyssOccurrence(ms, Date.now());
    chat.reply(F.emoji.ok + " 어구 기준 시각을 " + formatDateTime(ms) + josaRo(formatDateTime(ms)) + " 설정하고 자동 알림을 시작했어요.\n다음 생성: " + formatDateTime(next));
    return true;
  });

  // ---- !심구 (심층 구멍 · 던컨 서버) + 새 출현 자동 알림 ----
  var DEEP_ALERT_ROOMS_KEY = "deep_hole_alert_rooms";
  function getDeepAlertRooms() { return GoombaBot.storage.readStale(DEEP_ALERT_ROOMS_KEY) || {}; }
  function sendDirect(room, message) { try { GoombaBot.bot.send(room, message); } catch (e) { GoombaBot.log("심구 알림 전송 실패(" + room + "): " + e); } }
  function countDeepHoles(areas) {
    var n = 0;
    for (var i = 0; i < areas.length; i++) n += (areas[i].holes ? areas[i].holes.length : 0);
    return n;
  }

  GoombaBot.registerCommand("심구", {
    category: "던전", summary: "심층 구멍(던컨 서버) 현재 출현 / 새 출현 자동알림 켜기·끄기·상태", usage: ["!심구", "!심구 켜기", "!심구 끄기", "!심구 상태"],
    detail: {
      title: "🕳️ 심층 구멍 (던컨 서버)",
      examples: ["!심구", "!심구 켜기", "!심구 상태"],
      features: [
        "에린넷(/holes) 실시간 데이터에서 던컨 서버만 걸러서 보여줘요",
        "지역별 출현 수·레벨·남은 시간을 보여줘요",
        "!심구 켜기/끄기/상태로 이 방에서 새 출현 자동알림을 받을지 정할 수 있어요"
      ]
    },
    execute: function (chat) {
      var sub = String(chat.args[0] || "");
      var rooms = getDeepAlertRooms();
      if (sub === "켜기") {
        rooms[chat.room.name] = true;
        GoombaBot.storage.write(DEEP_ALERT_ROOMS_KEY, rooms);
        chat.reply(F.emoji.ok + " 이 방에서 던컨 서버 심층 구멍 새 출현 알림을 켰어요.");
        return;
      }
      if (sub === "끄기") {
        rooms[chat.room.name] = false;
        GoombaBot.storage.write(DEEP_ALERT_ROOMS_KEY, rooms);
        chat.reply(F.emoji.ok + " 이 방에서 던컨 서버 심층 구멍 새 출현 알림을 껐어요.");
        return;
      }
      if (sub === "상태") {
        var on = rooms[chat.room.name] === true;
        chat.reply((on ? "🟢" : "⚪") + " 이 방의 심층 구멍 자동알림: " + (on ? "켜짐" : "꺼짐") + "\n켜기: !심구 켜기 · 끄기: !심구 끄기");
        return;
      }

      var status = P.getDeepDungeonStatus ? P.getDeepDungeonStatus() : null;
      if (!status) {
        chat.reply(F.emoji.warn + " 지금은 에린넷에서 심층 구멍 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요.");
        return;
      }
      var lines = [];
      if (!status.areas.length) {
        lines.push("지금 던컨 서버에 떠 있는 심층 구멍이 없어요.");
      } else {
        lines.push("🏢 " + P.DUNCAN_SERVER + " 서버 출현 " + countDeepHoles(status.areas) + "곳");
        for (var i = 0; i < status.areas.length; i++) {
          var a = status.areas[i];
          var lv = (a.holes && a.holes.length) ? a.holes[0].level : null;
          var expMs = (a.holes && a.holes.length) ? a.holes[0].expiresAtMs : 0;
          lines.push("• " + a.area + (lv ? " Lv" + lv : "") + (a.holes.length > 1 ? " ×" + a.holes.length : "") + (expMs ? " · 남은 " + formatRemaining(expMs - status.now) : ""));
        }
      }
      if (status.updatedAtMs) lines.push("", "🔄 에린넷 갱신 " + formatTimeOnly(status.updatedAtMs));
      lines.push("", "새 출현 알림: !심구 켜기 · 상태");
      chat.reply(F.box("🕳️ 심층 구멍 · 던컨 서버", lines));
    }
  });

  /** 심층 구멍 새 출현 모니터(60초) - seen 키(지역|openedAtMs) 비교로 중복 방지,
   * 최초 실행에서는 기준점만 기록하고 알림을 보내지 않는다. */
  GoombaBot.registerMonitor("심구알림모니터", {
    intervalMs: 60 * 1000,
    check: function () {
      var roomsMap = getDeepAlertRooms();
      var targets = [];
      for (var rn in roomsMap) { if (roomsMap.hasOwnProperty(rn) && roomsMap[rn] === true) targets.push(rn); }
      if (!targets.length) return null;

      var status = P.getDeepDungeonStatusFresh ? P.getDeepDungeonStatusFresh() : null;
      if (!status) return null;
      var now = Date.now();
      var seen = GoombaBot.storage.readStale("deep_hole_seen_v1") || {};
      var isFirst = GoombaBot.storage.readStale("deep_hole_seen_init_v1") !== true;

      var keys = {};
      var fresh = [];
      for (var i = 0; i < status.occurrences.length; i++) {
        var o = status.occurrences[i];
        var key = String(o.area) + "|" + String(o.openedAtMs);
        keys[key] = true;
        if (isFirst) continue;
        if (seen[key]) continue;
        if (o.expiresAtMs && o.expiresAtMs <= now) continue; // 이미 만료된 기록은 알리지 않음
        fresh.push(o);
      }

      if (isFirst) {
        GoombaBot.storage.write("deep_hole_seen_v1", keys);
        GoombaBot.storage.write("deep_hole_seen_init_v1", true);
        return null;
      }

      var nextSeen = {};
      var seenCount = 0;
      for (var sk in seen) { if (seen.hasOwnProperty(sk)) { nextSeen[sk] = true; seenCount++; } }
      for (var kk in keys) { if (keys.hasOwnProperty(kk)) nextSeen[kk] = true; }
      if (seenCount > 400) nextSeen = keys;
      GoombaBot.storage.write("deep_hole_seen_v1", nextSeen);

      if (!fresh.length) return null;
      var lines = ["🕳️ 던컨 서버에 새 심층 구멍이 떴어요!", ""];
      for (var f = 0; f < fresh.length; f++) {
        var o2 = fresh[f];
        lines.push("• " + o2.area + (o2.level ? " Lv" + o2.level : "") + " ×" + (o2.count || 1) + " · 만료 " + formatDateTime(o2.expiresAtMs));
      }
      lines.push("", "!심구 로 현재 출현 확인");
      var msg = lines.join("\n");
      for (var t = 0; t < targets.length; t++) sendDirect(targets[t], msg);
      return null;
    },
    rooms: function () { return []; }
  });

  // ---- !숙제 (API 미확인 - TODO) ----
  function makeTodoCommand(name, label) {
    GoombaBot.registerCommand(name, {
      category: "던전", summary: label + " (API 확인 전)", usage: ["!" + name],
      detail: { title: F.emoji.warn + " " + label, examples: ["!" + name], features: ["API가 아직 확인되지 않아 추측으로 정보를 만들지 않아요"] },
      execute: function (chat) {
        chat.reply(F.box(F.emoji.warn + " " + label, [
          "아직 실제 데이터를 연동하지 못했어요.",
          "API가 확인되는 대로 채워 넣을게요.",
          "(추측으로 만들지 않아요.)"
        ]));
      }
    });
  }
  makeTodoCommand("숙제", "오늘의 숙제");
})();

module.exports = { GoombaBot: GoombaBot };




},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],7:[function(require,module,exports){
/**
 * commands/jobguide.js
 * --------------------
 * 직업별 시즌3 추천 룬·세팅 조회(!직업명 + 서브명령) / 스킬 개조 / 세공작 검색.
 * 전부 JSON(data/rune-tier.json = 시즌3 21직업 데이터, goombabot-s3-jobs-v2) 기반이라
 * 데이터가 바뀌면 JSON만 고치면 된다.
 *
 * 시즌3 개편(2026-12-30):
 *   - 종합 카드는 1통 1,000자 이내(실측 643~796자), 상세는 서브명령으로 분리
 *   - 룬 %는 에린넷 12/30 채용률(동명 룬 합산), 세팅은 위키DB 12/24 + 컨닝 10.05
 *   - 상세 응답은 900자 넘으면 F.chunkLines로 자동 분할
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

var JOB_DOC = require("../data/rune-tier.json");
var JOBS = JOB_DOC["직업"] || JOB_DOC;
var JOB_ALIASES = require("../data/job-aliases.json");
var JOB_SKILLCARDS = require("../data/job-skillcards.json");

(function () {
  var F = GoombaBot.format;
  var JOB_NAMES = Object.keys(JOBS);
  var AS_OF = JOB_DOC.asOf || "2026-12-30";
  var DETAIL_LIMIT = 900;

  // ==========================================================================
  // 2026-12-30-s3-v2.3 - 마법사 시즌3 임시 가이드 (작성자 pandaispanda · 2026-12-30 · 자료 4장)
  //   에린넷 채용률(%)·위키DB 데이터(rune-tier.json)는 그대로 두고,
  //   !법사 메인 카드의 개조/스탯 줄과 서브명령(!마법사 룬/개조/세공/스탯/펫/사이클)만
  //   이 가이드로 보여준다. 이미지 원문 오타는 교정해 반영: 계시, 볼록 거울, 타오르는 영광, 죄어오는 한기, 쉽독, 펭귄, 가능하지만, 아케인파워.
  // ==========================================================================
  var MAGE_GUIDE = {
    author: "pandaispanda",
    asOf: "2026-12-30",
    // 메인 카드 한 줄 요약(기존 16줄 카드 양식 유지)
    cardRemodelLine: "\u2699\uFE0F 개조 123 / 계약 사용시 1236 \u00B7 세공 원방강 3줄+원방 2줄",
    cardStatsLine: "\uD83D\uDCCA 주력(스위/브)\u00B7연+강\u00B7빠스 5,000 \u00B7 추 3,000 \u00B7 치 8,000",
    runeGuide: [
      "\uD83D\uDCCC 추천 룬 (임시 가이드)",
      "\uD83D\uDC8D 장신구: 우레 + 종말 + 빙창(추천) / 우레 + 종말 + 서리가시",
      "\u2694\uFE0F 무기 기존: 죽음(신화) 추천 \u00B7 계시(추천) \u00B7 타오르는 영광",
      "   고대: 망령 군마(추천) \u00B7 환영 까마귀 \u00B7 유령 용 \u00B7 대지를 뒤덮는 날개(신화)",
      "\uD83D\uDEE1\uFE0F 방어구 기존: 금 간 봉인(추천) \u00B7 무너진 경계(추천) \u00B7 바다뱀(추천) \u00B7 첫 번째 서약(추천) \u00B7 봉인술사(추천) \u00B7 용 사냥꾼(신화) \u00B7 무한한 탐욕 \u00B7 오팔 성배",
      "   고대 겨울룬: 순은 거울(추천) \u00B7 오목 거울 \u00B7 볼록 거울",
      "   고대 계절룬: 여름(추천) \u00B7 사라진 봄 \u00B7 스치는 가을 \u00B7 마지막 겨울",
      "   고대 침식룬: 죄어오는 한기(추천) \u00B7 금지된 계약(추천) \u00B7 어둠이 내린 바다(신화) 추천 \u00B7 그림자 \u00B7 검호 \u00B7 이면",
      "\uD83D\uDD37 엠블럼 기존: 영원한 밤(추천) \u00B7 빛바랜 별(추천) \u00B7 위대함(추천)",
      "   고대: 다섯 번째 계절(추천) \u00B7 과격함 \u00B7 변덕스러움 \u00B7 간교함",
      "",
      "\uD83D\uDCC8 원형룬 업글 우선순위 (어비스 재화)",
      "\u2022 장신구: 딜스탯 2종류 강화 / 다른 부위와 달리 대체할 고대룬이 없음",
      "\u2022 무기: 딜스탯 2종류 + 공격력까지 강화 / 겨울룬 등 조합을 준비 중이면 원형룬으로 바꿀 이유 없음",
      "\u2022 선택: 죽음룬을 계속 쓸 예정 \u2192 무기부터 / 고대룬 채용 \u2192 장신구부터",
      "",
      "\uD83D\uDEAB 공성전차 비추천: 스택 2회\u00B7확률 20%로 발동률이 낮아 봉인술사\u00B7한기보다 메리트가 떨어짐",
      "\u203B 테스트가 끝나지 않아 추천 룬이 추가\u00B7제외될 수 있어요 (추천은 절대적 기준 아님)"
    ],
    remodelLines: [
      "\u203B 현재 다양한 개조가 테스트 중\uC774\uC5D0\uC694",
      "",
      "\uD83D\uDCCC 금지된 계약 사용 시",
      "\u2022 (\u3131) 1 30 / 2 30 / 3 30 / 6 30 (자동 레벨업)",
      "\u2022 (\u3134) 1 20 / 2 30 / 3 30 / 5 20 / 6 30 (자동 레벨업)",
      "",
      "\uD83D\uDCCC 금지된 계약 미사용 시",
      "\u2022 (\u3131) 1 30 / 2 30 / 3 30",
      "\u2022 (\u3134) 1 20 / 2 30 / 3 30 / 5 20",
      "\u2022 (\u3137) 1 20 / 2 30 / 3 30 / 6 20",
      "\u2022 (\uB77C) 2 30 / 3 30 / 5 20 / 6 20 (우사다님 추천)",
      "",
      "\u203B 개조\u00B7스탯\u00B7빠스에 따라 5스 후 2스 2연속이 안 되면 1스를 섞어 진행 (6413 5 212 등) \u2014 !마법사 사이클"
    ],
    engraveLines: [
      "",
      "\uD83D\uDC8E 원방강 대미지 3줄",
      "   우레 원방 / 종말 원방강 / 빙창 원방강 / 4스 기본 연방",
      "\uD83D\uDC8E 이외 두 줄은 원방 2줄",
      "   원방 대미지 + 기타 쿨감 (원강도 가능하지만 원방보다는 약함)",
      "",
      "\u203B 위키DB: 원소\u00B7방해\u00B7강타 (원소강 논쟁)",
      "\u203B 시즌2 태그: 원소 \u00B7 방해 \u00B7 연타/강타/소환"
    ],
    statsLines: [
      "\uD83D\uDCCA 스탯별 최저선",
      "\u2022 주력스탯(브레이크 또는 스위): 5,000 이상",
      "\u2022 연타 + 강타 합산: 5,000 이상",
      "\u2022 빠스(빠른 스킬): 5,000 이상",
      "\u2022 추가타: 3,000 전후",
      "\u2022 치명타: 8,000 전후 (치명타확률 8,000대 \u00B7 치명타피해 9,000대 구간이 효율 최고)",
      "",
      "\uD83C\uDFAF 주력스탯 선택 (목적 우선)",
      "\u2022 일반 컨텐츠: 스위 \u2192 이후 연타/강타 중 부스탯 설정",
      "\u2022 기갱: 브레이크 \u2192 이후 연타/강타/스위 중 부스탯 설정",
      "",
      "\uD83D\uDCDD 참고",
      "\u2022 빠스: 캐속\u00B7스사속을 모두 포함. 캐속 패시브와 주력기 채널링 변경으로 시즌3 필수 스탯",
      "\u2022 추가타: 추추가타로 필요성은 높아졌지만 치명타 비약 너프로 치확룬 비중이 높아져 간접 영향. 효율 자체는 높아 비율을 신중히 결정",
      "\u2022 치명: 치확 8,000대 / 치피 9,000대 구간이 효율 최고, 세팅에 따라 추가 투자 가능",
      "",
      "\uD83D\uDCCB 4인 예시 스탯 (지력 \u00B7 치명타 \u00B7 빠른 스킬 \u00B7 추가타 \u00B7 브레이크)",
      "\u2022 즐겜마법사: 9,006 \u00B7 8,677 \u00B7 7,716 \u00B7 3,097 \u00B7 3,505",
      "\u2022 RUI: 8,650 \u00B7 8,668 \u00B7 5,335 \u00B7 4,525 \u00B7 6,262",
      "\u2022 pandaispanda: 8,464 \u00B7 8,101 \u00B7 6,172 \u00B7 4,785 \u00B7 6,943",
      "\u2022 우사다/법사다: 8,347 \u00B7 9,162 \u00B7 6,211 \u00B7 4,540 \u00B7 5,407"
    ],
    petLines: [
      "\u203B 일반 컨텐츠와 기갱, 두 가지 목표에 따라 갈림",
      "",
      "\uD83D\uDC3E 일반: 햄찌 \u00B7 쉽독 \u00B7 담비 (모두 에픽)",
      "\u2022 각 펫의 스탯은 다르지만 모두 법사에게 유효",
      "\u2022 이중 신신신 효율은 쉽독\u00B7담비가 좋고, 스킬은 담비가 더 우수",
      "\u2022 담비는 이후 기용할 기갱펫 돼지\u00B7펭귄과 교체가 쉬운 편",
      "",
      "\uD83D\uDC3E 기갱: 돼지(레어) \u00B7 펭귄(에픽)",
      "\u2022 각 펫의 스탯은 다르지만 브레이크+@ 스탯으로 모두 기갱딜러에게 유효",
      "\u2022 이중 신신신 효율은 펭귄이 더 좋으나, 스킬 성능은 돼지가 높은 편",
      "",
      "\u2022 그 외 펫들도 장비 스탯 및 기타 조정을 통해 사용 가능"
    ],
    cycleLines: [
      "\u203B 테스트 중인 예시 사이클",
      "",
      "\uD83D\uDCCC 일반 평딜",
      "\u2022 (\u3131) 31212 5 31212 반복 + 마나 모자랄 시 조절",
      "\u2022 (\u3134) 312 312 5 312 반복 + 마나 모자랄 시 조절",
      "",
      "\uD83D\uDCCC 궁 \u2014 궁 개조 적용",
      "\u2022 (\u3131) 13 6 4 5 222 13 2 + 이후 쿨에 따라 사용",
      "\u2022 (\u3134) 6 4 13 5 222 13 2 + 이후 쿨에 따라 사용",
      "",
      "\uD83D\uDCCC 궁 \u2014 노개조",
      "\u2022 (\u3131) 134 6 2 5 22 13 2 + 이후 쿨에 따라 사용",
      "\u203B 5스 후 2스 2연속이 안 되면 6413 5 212 등 1스를 섞어 진행",
      "",
      "\u2B50 즐겜마법사님 기준",
      "\u2022 평딜: 23 위주 \u00B7 3번 빙창 메인딜(2번 못 써도 3번 우선, 마나 대비 대미지 계수)",
      "\u2022 궁딜: 12 위주 \u00B7 2번 파이어레인 메인딜, 3번은 버프 (DPS 중시)",
      "\u2022 1번은 아케인파워 패시브 트리거로만 사용",
      "\u2022 빙창 버프가 끊기지 않게 시전 후 8초 이내 재사용",
      "",
      "\uD83D\uDEE0 스킬 기초",
      "\u2022 4번: 밤축 트리거 \u2014 타이밍 조절 가능",
      "\u2022 5번: 마나쉴드(댐감 50%+CC기 1회 방어) 20초 + 마나회복, 쿨감 5초",
      "\u2022 123 반복 시 공증\u00B7지속딜\u00B7엠블럼 패시브가 고르게 발동 \u2192 2스 전 13스",
      "\u2022 3스 빙창: 원소피해 증가 버프 + 마나소모 증가 디버프, 2스 전 버프겸 딜",
      "\u2022 궁: 모션 3초 \u2014 브약\u00B7침식에 맞춰 미리 사용",
      "",
      "\uD83D\uDD25 종말룬(파이어레인) 대세: 채용률 80%+ \u2014 마나 관리 편의성, 무난한 딜사이클, 딜 상승, 빠른 스킬 전개",
      "\u2022 채널링이라 스킬 사이 마나가 아껴지고 딜은 올라 마나 회복 시간이 벌어짐"
    ]
  };

  /** 직업 아이콘 - 목록/헤더 표시용. */
  var JOB_ICONS = {
    "전사": "⚔️", "대검전사": "⚔️", "검술사": "\uD83D\uDDE1", "기사": "\uD83D\uDEE1",
    "궁수": "\uD83C\uDFF9", "석궁사수": "\uD83C\uDFAF", "장궁병": "\uD83C\uDFF9",
    "마법사": "\uD83D\uDD2E", "화염술사": "\uD83D\uDD25", "빙결술사": "❄",
    "전격술사": "⚡", "힐러": "\uD83D\uDC9A", "사제": "✝", "수도사": "\uD83D\uDE4F",
    "암흑술사": "\uD83C\uDF11", "음유시인": "\uD83C\uDFB5", "댄서": "\uD83D\uDC83", "악사": "\uD83C\uDFBB",
    "도적": "\uD83D\uDDE1", "격투가": "\uD83E\uDD4A", "듀얼블레이드": "⚔️"
  };
  function jobIcon(jobName) { return JOB_ICONS[jobName] || "⚔️"; }

  function resolveJobName(input) {
    var s = String(input).trim();
    if (JOBS.hasOwnProperty(s)) return s;
    if (JOB_ALIASES.hasOwnProperty(s)) return JOB_ALIASES[s];
    return null;
  }

  function rnd(p) { return Math.floor(Number(p) + 0.5); }

  function fmtPct(p) {
    var v = Math.round(Number(p) * 10) / 10;
    return (v === Math.floor(v)) ? String(v) : v.toFixed(1);
  }

  var GRADE_ICON = { "일반": "⬜", "고급": "\uD83D\uDFE9", "희귀": "\uD83D\uDFE6", "영웅": "\uD83D\uDFEA", "전설": "\uD83D\uDFE8", "신화": "\uD83D\uDFE7" };

  /** 룬 이름 옆 태그: 신규 > 고대 > 신화 (원형은 이름에 +가 붙어 있어 따로 안 붙인다) */
  function tagText(it) {
    var tags = it.tags || [];
    if (tags.indexOf("신규") !== -1) return "(신규)";
    if (tags.indexOf("고대") !== -1) return "(고대)";
    if (it.grade === "신화") return "(신화)";
    return "";
  }

  function shortItem(it) {
    if (!it) return "";
    return it.name + tagText(it) + " " + rnd(it.pct);
  }

  function slotLine(jobName, slot, maxN, minRounded) {
    var list = (JOBS[jobName][slot] && JOBS[jobName][slot].merged) || [];
    var parts = [], picked = [];
    for (var i = 0; i < list.length; i++) {
      if (minRounded !== null && minRounded !== undefined && rnd(list[i].pct) < minRounded) continue;
      parts.push(shortItem(list[i]));
      picked.push(list[i]);
      if (parts.length >= maxN) break;
    }
    return { text: parts.join(" · "), picked: picked };
  }

  function statusLabel(s) {
    if (s === "검증") return "검증";
    if (s === "참고(미확인)") return "참고(미확인)";
    return s || "확인 중";
  }

  function trimDot(s) { return String(s || "").replace(/[.\s]+$/, ""); }

  function clip(s, max) {
    s = String(s || "").replace(/\s+/g, " ").trim();
    if (s.length <= max) return s;
    return s.substring(0, max - 1) + "…";
  }

  function remodelShort(w) {
    var t = String((w.skill_remodel && w.skill_remodel.text) || "").replace(/[.,\s]+$/, "").trim();
    if (!t) return "확인 중";
    return t.replace(/(\d)\(/g, "$1 (");
  }

  function engraveShort(w) {
    var t = String((w.engraving && w.engraving.text) || "").replace(/[.\s]+$/, "").trim();
    if (!t) return "확인 중";
    t = t.replace(/ 또는 /g, " / ");
    t = t.replace(/\(([^()\s]+)\s+강화[^()]*\)/g, "($1)");
    return t;
  }

  /** 카드용: 룬 이름 공백 제거("빛바랜 별" → "빛바랜별") */
  function nos(s) { return String(s || "").replace(/\s+/g, ""); }

  /** 카드용 룬 표기: 이름(태그) 채용률% — 예) 죽음(신화) 61%, 유령용(고대) 6%, 일도양단(신규) 95% */
  function cardTagText(it) {
    var tags = it.tags || [];
    if (tags.indexOf("신규") !== -1) return "(신규)";
    if (tags.indexOf("고대") !== -1) return "(고대)";
    if (it.grade === "신화") return "(신화)";
    if (tags.indexOf("원형") !== -1 && String(it.name).indexOf("+") === -1) return "(원형)";
    return "";
  }
  function cardItemText(it) {
    return nos(it.name) + cardTagText(it) + " " + rnd(it.pct) + "%";
  }

  /** 카드용 세공(통합 추천안): 설명용 괄호는 빼되 (4스)/(궁) 같은 짧은 실전 표기는 유지 */
  function cardEngrave(w) {
    var t = String((w.engraving && w.engraving.text) || "").replace(/[.\s]+$/, "").trim();
    if (!t) return "확인 중";
    t = t.replace(/ 또는 /g, " / ");
    t = t.replace(/\(([^()\s]+)\s+강화[^()]*\)/g, "($1)");
    t = t.replace(/\([^()]*\s[^()]*\)/g, "");
    t = t.replace(/\([^()]*,[^()]*\)/g, "");
    t = t.replace(/\.\s*오토:.*$/, "");
    t = t.replace(/\.\s*$/, "").trim();
    t = t.replace(/\s*논쟁$/, "").trim();
    return t || "확인 중";
  }

  function countDigits(s) { var m = String(s || "").match(/\d/g); return m ? m.length : 0; }

  /** 카드용 스탯 첫 문장(통합 추천안): "브 8,300 · 추 6,800 · 치 7,300" 식으로 축약 */
  function cardStatsFirstLine(text) {
    var t = String(text || "");
    var i = t.indexOf(" 컨닝페이퍼");
    if (i !== -1) t = t.substring(0, i);
    i = t.indexOf(". ");
    if (i !== -1) t = t.substring(0, i);
    i = t.indexOf(", ");
    if (i !== -1) {
      var after = t.substring(i + 2);
      var keepAfter = (/\d/.test(after) || /^나머지/.test(after)) && !/필요|불필요/.test(after);
      if (!keepAfter) t = t.substring(0, i);
    }
    return t.replace(/[.\s]+$/, "").trim();
  }
  function abbreviateStats(s) {
    var out = String(s || "");
    out = out.replace(/스킬\s*위력/g, "스위");
    out = out.replace(/빠른\s*스킬/g, "빠스");
    out = out.replace(/브레이크/g, "브");
    out = out.replace(/추가타/g, "추");
    out = out.replace(/치명타/g, "치");
    out = out.replace(/치명/g, "치");
    out = out.replace(/연타\s*강화/g, "연");
    out = out.replace(/연타/g, "연");
    out = out.replace(/강타\s*강화/g, "강");
    out = out.replace(/강타/g, "강");
    return out;
  }
  function cardStatsText(w) {
    var st = w.stats || {};
    var status = st.status;
    var sg = (w.cheatsheet && w.cheatsheet.stat_goal) || [];
    var raw = String(st.text || "");
    var a = cardStatsFirstLine(raw);
    var exampleLike = /^(드릴|유행)\s*:/.test(a);
    a = a.replace(/^(가이드|제보|드릴)\s*:\s*/, "");
    var b = "";
    if (sg.length) {
      b = String(sg[0].text || "").split(" — ")[0];
      b = b.replace(/^(가이드|제보|드릴)\s*:\s*/, "");
      b = b.replace(/[.\s]+$/, "").trim();
    }
    if (status === "확인 중" && (!a || a === "확인 중") && !b) return "스탯 확인 중";
    if (!a || a === "확인 중") a = "";
    var chosen = a;
    if (status === "검증") {
      if (b && exampleLike) chosen = b;
    } else if (b) {
      var pa = a ? a.split(" · ").length : 0;
      var pb = b.split(" · ").length;
      if (pb > pa) chosen = b;
      else if (pb === pa && countDigits(b) > countDigits(a)) chosen = b;
    }
    if (!chosen) chosen = b || a;
    if (!chosen) return "스탯 확인 중";
    var s = abbreviateStats(chosen);
    s = s.replace(/나머지는\s*치명타?/g, "나머지 치");
    s = s.replace(/\([^()]*\s[^()]*\)/g, "");
    s = s.replace(/\(최대\)/g, "");
    s = s.replace(/\([^()]*\d[^()]*\)/g, "");
    s = s.replace(/(천)\s+(?=(후반|초반))/g, "$1");
    s = s.replace(/(연|추|치|브|강|스위|빠스)\s*(\d)/g, "$1 $2");
    s = s.replace(/(\d[+~]?)\s+(?=(치|추|브|강|연|스위|빠스))/g, "$1 · ");
    s = s.replace(/\s\s+/g, " ").replace(/^[\s·]+|[\s·]+$/g, "");
    return s || "스탯 확인 중";
  }

  function topSlotText(jobName, slot, maxN) {
    var list = (JOBS[jobName][slot] && JOBS[jobName][slot].merged) || [];
    var parts = [];
    for (var i = 0; i < list.length && parts.length < maxN; i++) parts.push(cardItemText(list[i]));
    return parts.length ? parts.join(" · ") : "확인 중";
  }

  var CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];
  function circledMark(i) { return CIRCLED[i] || (i + 1) + "."; }

  /** 상세 응답을 900자 이내로 나눠 보낸다. 넘치면 모든 통에 헤더 + (1/2) 표기를 붙인다 */
  function replyChunked(chat, header, lines, limit) {
    limit = limit || DETAIL_LIMIT;
    var budget = limit - String(header).length - 16;
    if (budget < 200) budget = 200;
    var chunks = F.chunkLines(lines, budget);
    if (!chunks.length) { chat.reply(header); return; }
    if (chunks.length === 1) { chat.reply(header + "\n" + chunks[0].join("\n")); return; }
    for (var i = 0; i < chunks.length; i++) {
      chat.reply(header + " (" + (i + 1) + "/" + chunks.length + ")\n" + chunks[i].join("\n"));
    }
  }

  /** stats.text 첫 문장(컨닝페이퍼 문구 앞)만 뽑는다 */
  function statsFirstLine(text) {
    var t = String(text || "");
    var idx = t.indexOf(" 컨닝페이퍼");
    if (idx !== -1) t = t.substring(0, idx);
    idx = t.indexOf(". ");
    if (idx !== -1) t = t.substring(0, idx);
    idx = t.indexOf(", ");
    if (idx !== -1) t = t.substring(0, idx);
    return t.replace(/[.,\s]+$/, "").trim();
  }

  function pushStatsLines(lines, w) {
    var st = w.stats || {};
    var status = st.status;
    var cg = (w.cheatsheet && w.cheatsheet.stat_goal) || [];
    if (status === "검증") {
      lines.push("📊 스탯 " + statsFirstLine(st.text));
      var m = String(st.text || "").match(/컨닝페이퍼:\s*(.+?)\.?\s*$/);
      if (m) lines.push("   컨닝 10.05: " + m[1].replace(/\.\s*$/, "").trim());
      return;
    }
    if (status === "참고(미확인)" && cg.length) {
      var s = String(cg[0].text || "").split(" — ")[0];
      s = s.replace(/치명타/g, "치명");
      s = s.replace(/([천백만])\s+(후반|초반)/g, "$1$2");
      s = s.replace(/\s*이상/g, "+").trim();
      lines.push("📊 스탯(컨닝 10.05) " + s);
      return;
    }
    if (status === "참고(미확인)" && st.text) {
      lines.push("📊 스탯 " + String(st.text).replace(/[.\s]+$/, "").trim() + " (위키DB 미확인)");
      return;
    }
    lines.push("📊 스탯 확인 중");
  }

  /**
   * 직업 종합 카드 - 수아 님이 승인한 통합 추천안(모바일 깔끔 카드, 2026-12-30-s3-v2.1).
   * 350자 안팎 / 16줄 안팎, 출처·기준일 문구 없음, ※ +원형 · %채용률 한 줄로 마무리.
   * 상세(펫·콤보·콘텐츠·패치·전체 룬 순위)는 기존 서브명령(!직업 룬/개조/세공/스탯/펫/사이클)에서 본다.
   */
  function buildJobOverview(jobName) {
    var w = JOBS[jobName];
    if (!w) return jobIcon(jobName) + " " + jobName + "\n\n아직 준비 중이에요";
    var lines = [];
    lines.push(jobIcon(jobName) + " " + jobName + " · " + (w.tags || []).join(" · ") + " (" + (w.role || "") + ")");
    lines.push("");

    // 💍 장신구: 상위 3개 + 시즌3 신규 1개를 채용률 순으로 정렬해 2개씩 두 줄
    var accMerged = (w.accessory && w.accessory.merged) || [];
    var nr = w.new_s3_accessory_rune;
    var entries = [];
    for (var i = 0; i < accMerged.length && entries.length < 3; i++) {
      if (nr && nos(accMerged[i].name) === nos(nr.name)) continue;
      entries.push({ item: accMerged[i], pct: Number(accMerged[i].pct) });
    }
    if (nr) {
      var nrPct = (nr.merged_pct !== undefined && nr.merged_pct !== null) ? nr.merged_pct : nr.pct;
      entries.push({ isNew: true, name: nr.name, pct: Number(nrPct), rank: nr.rank });
    }
    entries.sort(function (a, b) { return b.pct - a.pct; });
    var accTexts = [];
    for (var ai = 0; ai < entries.length; ai++) {
      if (entries[ai].isNew) {
        accTexts.push("신규 " + nos(entries[ai].name) + " " + rnd(entries[ai].pct) + "%" + (entries[ai].rank ? "(" + entries[ai].rank + "위)" : ""));
      } else {
        accTexts.push(cardItemText(entries[ai].item));
      }
    }
    lines.push("💍 장신구");
    if (accTexts.length) lines.push(accTexts.slice(0, 2).join(" · "));
    if (accTexts.length > 2) lines.push(accTexts.slice(2, 4).join(" · "));
    lines.push("");

    lines.push("⚔️ 무기  " + topSlotText(jobName, "weapon", 2));
    lines.push("🔷 엠블럼  " + topSlotText(jobName, "emblem", 2));
    lines.push("🛡️ 방어구  " + topSlotText(jobName, "armor", 3));
    lines.push("");

    if (jobName === "마법사") {
      // ⚠️ 2026-12-30-s3-v2.3 - 마법사는 pandaispanda 임시 가이드 요약(개조·보석·스탯)으로 교체
      lines.push(MAGE_GUIDE.cardRemodelLine);
      lines.push(MAGE_GUIDE.cardStatsLine);
    } else {
      lines.push("⚙️ " + remodelShort(w) + " · " + cardEngrave(w));
      lines.push("📊 " + cardStatsText(w));
    }
    var skillNames = [];
    var sk = w.new_s3_skills || [];
    for (var si = 0; si < sk.length; si++) skillNames.push(sk[si].name);
    lines.push("🆕 시즌스킬 " + skillNames.join(" · "));
    lines.push("");
    lines.push("※ +원형 · %채용률");
    lines.push("📖 !" + jobName + " 룬 · 개조 · 세공 · 스탯 · 펫 · 사이클");
    return lines.join("\n");
  }

  /** 룬 상세 공통: 슬롯별 에린넷 채용률 + 신규 장신구 + 시즌 스킬 + 안내줄 */
  function pushRuneRateLines(lines, jobName, w) {
    var slots = [["accessory", "💍 장신구"], ["weapon", "⚔️ 무기"], ["emblem", "🔷 엠블럼"], ["armor", "🛡️ 방어구"]];
    for (var s = 0; s < slots.length; s++) {
      var merged = (w[slots[s][0]] && w[slots[s][0]].merged) || [];
      if (!merged.length) continue;
      lines.push(slots[s][1]);
      var row = [];
      for (var i = 0; i < merged.length; i++) {
        var it = merged[i];
        row.push((i + 1) + ". " + it.name + tagText(it) + " " + fmtPct(it.pct));
        if (row.length === 3 || i === merged.length - 1) {
          lines.push(row.join(" · "));
          row = [];
        }
      }
      lines.push("");
    }
    var nr = w.new_s3_accessory_rune;
    if (nr) {
      var extra = nr.skill ? " — " + nr.skill + " 스킬 변화" : "";
      var nrPct = (nr.merged_pct !== undefined && nr.merged_pct !== null) ? nr.merged_pct : nr.pct;
      lines.push("🍀 신규 장신구 " + nr.name + " " + fmtPct(nrPct) + "% (에린넷 " + nr.rank + "위)" + extra);
    }
    var skillNames = [];
    var sk = w.new_s3_skills || [];
    for (var si = 0; si < sk.length; si++) skillNames.push(sk[si].name);
    lines.push("🆕 시즌 스킬 " + skillNames.join(" · "));
    lines.push("📖 !" + jobName + " · !" + jobName + " 개조 · !" + jobName + " 세공");
  }

  /** 상세: !직업명 룬 (룬티어/티어/채용률 별칭) - 승인된 !전사 룬 포맷(809자) */
  function buildRuneDetail(jobName) {
    var w = JOBS[jobName];
    if (!w) return jobIcon(jobName) + " " + jobName + " 룬\n\n아직 준비 중이에요";
    if (jobName === "마법사") {
      // ⚠️ 2026-12-30-s3-v2.3 - 에린넷 채용률(%)은 그대로 두고, 추천 룬·업글 우선순위는 pandaispanda 임시 가이드로 보여준다
      var mlines = ["※ + 원형룬 · (고대) 고대룬 · (신규) 시즌3 신규 · 동명 룬은 합산 %", ""];
      for (var g = 0; g < MAGE_GUIDE.runeGuide.length; g++) mlines.push(MAGE_GUIDE.runeGuide[g]);
      mlines.push("", "📊 에린넷 채용률 (2026-12-30)");
      pushRuneRateLines(mlines, jobName, w);
      return { header: jobIcon(jobName) + " " + jobName + " 룬 · 기준 " + AS_OF + " (에린넷 채용률 / pandaispanda 임시 가이드)", lines: mlines };
    }
    var lines = [];
    lines.push("※ + 원형룬 · (고대) 고대룬 · (신규) 시즌3 신규 · 동명 룬은 합산 %");
    lines.push("");
    pushRuneRateLines(lines, jobName, w);
    var header = jobIcon(jobName) + " " + jobName + " 룬 · 기준 " + AS_OF + " (에린넷 채용률 / 위키DB)";
    return { header: header, lines: lines };
  }

  function buildRemodelDetail(jobName) {
    var w = JOBS[jobName];
    var lines = [];
    lines.push("위키DB: " + trimDot((w.skill_remodel && w.skill_remodel.text) || "확인 중") + " · " + statusLabel(w.skill_remodel && w.skill_remodel.status));
    lines.push("세공: " + trimDot((w.engraving && w.engraving.text) || "확인 중") + " · " + statusLabel(w.engraving && w.engraving.status));
    lines.push("");
    lines.push("📌 실전 세팅 (컨닝 10.05)");
    var sets = (w.cheatsheet && w.cheatsheet.sets) || [];
    if (!sets.length) {
      lines.push("• 실전 세팅 자료는 아직 없어요");
    }
    for (var i = 0; i < sets.length; i++) {
      var st = sets[i];
      lines.push(circledMark(i) + " " + (st.name || ""));
      var meta = [];
      if (st.mod) meta.push(st.mod);
      if (st.engrave) meta.push(st.engrave);
      else if (st.sg) meta.push("세공 " + st.sg);
      if (meta.length) lines.push("   " + meta.join(" · "));
      if (st.note) lines.push("   " + clip(st.note, 150));
      if (i < sets.length - 1) lines.push("");
    }
    return { header: jobIcon(jobName) + " " + jobName + " 개조 · 기준 " + AS_OF + " (위키DB)", lines: lines };
  }

  function buildEngravingDetail(jobName) {
    var w = JOBS[jobName];
    var eg = w.engraving || {};
    var lines = [];
    lines.push("위키DB: " + trimDot(eg.text || "확인 중") + " · " + statusLabel(eg.status));
    if (eg.s2_tags && eg.s2_tags.length) lines.push("시즌2 태그: " + eg.s2_tags.join(" · "));
    lines.push("");
    lines.push("📌 실전 세팅 (컨닝 10.05)");
    var sets = (w.cheatsheet && w.cheatsheet.sets) || [];
    if (!sets.length) lines.push("• 실전 세팅 자료는 아직 없어요");
    for (var i = 0; i < sets.length; i++) {
      var st = sets[i];
      var eng = st.engrave || (st.sg ? "세공 " + st.sg : "");
      lines.push(circledMark(i) + " " + (st.name || "") + (st.mod ? " (" + st.mod + ")" : "") + (eng ? " — " + eng : ""));
      if (st.note) lines.push("   " + clip(st.note, 140));
      if (i < sets.length - 1) lines.push("");
    }
    return { header: jobIcon(jobName) + " " + jobName + " 세공 · 기준 " + AS_OF + " (위키DB)", lines: lines };
  }

  function buildStatsDetail(jobName) {
    var w = JOBS[jobName];
    var st = w.stats || {};
    var lines = [];
    lines.push("위키DB: " + trimDot(st.text || "확인 중") + " · " + statusLabel(st.status));
    var sg = (w.cheatsheet && w.cheatsheet.stat_goal) || [];
    if (sg.length) {
      lines.push("");
      lines.push("📌 컨닝 10.05 스탯 목표");
      for (var g = 0; g < sg.length; g++) lines.push("• " + clip(sg[g].text, 180));
    }
    if (st.s2 && st.s2.length) {
      lines.push("");
      lines.push("🗂 시즌2 기록 (참고)");
      for (var i = 0; i < st.s2.length; i++) lines.push("• " + clip(st.s2[i], 140));
    }
    return { header: jobIcon(jobName) + " " + jobName + " 스탯 · 기준 " + AS_OF, lines: lines };
  }

  function buildPetDetail(jobName) {
    var w = JOBS[jobName];
    var pet = w.pet || {};
    var lines = [];
    lines.push("시즌3: " + (pet.status === "확인 중" ? "아직 시즌3 자료가 없어요 (확인 중)" : (pet.text || "확인 중")));
    var sg = (w.cheatsheet && w.cheatsheet.stat_goal) || [];
    var found = false;
    for (var g = 0; g < sg.length; g++) {
      var m = String(sg[g].text || "").match(/펫\s+[^\s—]+/);
      if (m) {
        if (!found) { lines.push(""); lines.push("📌 컨닝 10.05 메모"); found = true; }
        lines.push("• " + clip(sg[g].text, 180));
      }
    }
    if (pet.s2 && pet.s2.length) {
      lines.push("");
      lines.push("🗂 시즌2 기록 (참고)");
      for (var i = 0; i < pet.s2.length; i++) lines.push("• " + clip(pet.s2[i], 150));
    } else if (!found) {
      lines.push("");
      lines.push("아직 시즌3·시즌2 펫 자료가 없어요");
    }
    return { header: jobIcon(jobName) + " " + jobName + " 펫 · 기준 " + AS_OF, lines: lines };
  }

  function buildCycleDetail(jobName) {
    var w = JOBS[jobName];
    var cy = w.cycle || {};
    var lines = [];
    lines.push("위키DB: " + (cy.one_liner || "확인 중") + " · " + statusLabel(cy.status));
    var combos = cy.cheatsheet_combos_1005 || [];
    if (combos.length) {
      lines.push("");
      lines.push("📌 컨닝 10.05 콤보");
      for (var i = 0; i < combos.length; i++) {
        var c = combos[i];
        lines.push(circledMark(i) + " " + c.when);
        lines.push("   " + clip(c.combo, 220));
        if (c.note) lines.push("   " + clip(c.note, 120));
      }
    } else {
      lines.push("");
      lines.push("컨닝 10.05 콤보 자료는 아직 없어요");
    }
    if (cy.s2 && cy.s2.length) {
      lines.push("");
      lines.push("🗂 시즌2 기록 (참고)");
      for (var s = 0; s < cy.s2.length; s++) lines.push("• " + clip(cy.s2[s], 130));
    }
    return { header: jobIcon(jobName) + " " + jobName + " 사이클 · 기준 " + AS_OF, lines: lines };
  }

  function buildArtifactDetail(jobName) {
    var w = JOBS[jobName];
    var art = w.artifact || {};
    var lines = [];
    if (art.status === "확인 중" || !art.text) {
      lines.push("아직 시즌3 아티팩트 자료가 없어요 (확인 중)");
    } else {
      lines.push("위키DB: " + art.text + " · " + statusLabel(art.status));
    }
    lines.push("");
    lines.push("ℹ️ 아티팩트는 팔라딘 변신 공용이라 직업 전용 세팅은 아니에요");
    return { header: jobIcon(jobName) + " " + jobName + " 아티팩트", lines: lines };
  }

  function buildSkillcardFullText(jobName) {
    var data = JOB_SKILLCARDS[jobName];
    var lines = [jobIcon(jobName) + " " + jobName + " 스킬카드", ""];
    if (!data || !data.레벨별 || !data.레벨별.length) {
      lines.push("아직 준비 중이에요");
      return { header: lines[0], lines: lines.slice(1) };
    }
    lines.push("🎴 레벨별 스킬카드");
    for (var i = 0; i < data.레벨별.length; i++) lines.push(data.레벨별[i].level + " " + data.레벨별[i].name);
    if (data.우선순위 && data.우선순위.length) {
      var parts = [];
      for (var p = 0; p < data.우선순위.length; p++) parts.push((p + 1) + "순위 " + data.우선순위[p]);
      lines.push("", "🎯 스탯 우선순위", parts.join(" · "));
    }
    return { header: lines[0], lines: lines.slice(1) };
  }

  /** ⚠️ 2026-12-30-s3-v2.3 - 마법사 전용 서브명령 (pandaispanda 시즌3 임시 가이드). 없으면 null → 기존 빌더. */
  function buildMageDetail(kind) {
    var g = MAGE_GUIDE;
    var base = jobIcon("마법사") + " 마법사 ";
    var tag = " · 기준 " + g.asOf + " (pandaispanda 임시 가이드)";
    if (kind === "개조") return { header: base + "개조" + tag, lines: g.remodelLines.slice(0) };
    if (kind === "세공") return { header: base + "세공" + tag, lines: g.engraveLines.slice(0) };
    if (kind === "스탯") return { header: base + "스탯" + tag, lines: g.statsLines.slice(0) };
    if (kind === "펫") return { header: base + "펫" + tag, lines: g.petLines.slice(0) };
    if (kind === "사이클") return { header: base + "사이클" + tag, lines: g.cycleLines.slice(0) };
    return null;
  }

  function detailResult(jobName, kind) {
    if (jobName === "마법사") {
      var mage = buildMageDetail(kind);
      if (mage) return mage;
    }
    if (kind === "룬") return buildRuneDetail(jobName);
    if (kind === "개조") return buildRemodelDetail(jobName);
    if (kind === "세공") return buildEngravingDetail(jobName);
    if (kind === "스탯") return buildStatsDetail(jobName);
    if (kind === "펫") return buildPetDetail(jobName);
    if (kind === "사이클") return buildCycleDetail(jobName);
    if (kind === "아티팩트") return buildArtifactDetail(jobName);
    if (kind === "스킬카드") return buildSkillcardFullText(jobName);
    return null;
  }

  var RUNE_ALIASES = { "룬": 1, "룬티어": 1, "티어": 1, "채용률": 1, "장신구": 1 };

  /** 직업 하나의 명령어를 등록한다(정식명+별칭 전부 이 함수로) */
  function registerJobCommand(commandName, canonicalName) {
    GoombaBot.registerCommand(commandName, {
      category: "직업",
      summary: canonicalName + " 추천 룬·세팅 보기",
      usage: ["!" + commandName, "!" + commandName + " 룬"],
      detail: {
        title: canonicalName,
        examples: ["!" + commandName, "!" + commandName + " 룬", "!" + commandName + " 개조"],
        features: ["!" + commandName + " 치면 룬·세팅 요약, !" + commandName + " 룬은 룬 순위", "개조·세공·스탯·펫·사이클·아티팩트도 !" + commandName + " 뒤에 붙여서 확인해요"]
      },
      execute: function (chat) {
        var sub = String(chat.args[0] || "");
        if (RUNE_ALIASES.hasOwnProperty(sub)) {
          var r = buildRuneDetail(canonicalName);
          replyChunked(chat, r.header, r.lines);
          return;
        }
        if (sub === "가이드") { chat.reply(buildJobOverview(canonicalName)); return; }
        var res = detailResult(canonicalName, sub);
        if (res) {
          replyChunked(chat, res.header, res.lines);
          return;
        }
        chat.reply(buildJobOverview(canonicalName));
      }
    });
  }

  // ---- !룬티어 (전체 직업 목록) - 표시는 "룬 티어" ----
  GoombaBot.registerCommand("룬티어", {
    category: "정보", summary: "직업별 룬 순위 보기", usage: ["!룬티어", "!기사 룬"],
    detail: { title: "⚔️ 룬 티어", examples: ["!룬티어", "!기사 룬"], features: ["!룬티어로 전체 직업 목록, !직업명 룬으로 그 직업 상세"] },
    execute: function (chat) {
      var lines = ["📖 직업 선택", ""];
      var sorted = JOB_NAMES.slice().sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
      for (var i = 0; i < sorted.length; i++) lines.push(jobIcon(sorted[i]) + " " + sorted[i]);
      lines.push("", "사용법", "!기사 룬");
      chat.reply(lines.join("\n"));
    }
  });

  // ---- !개조 (목록 / 번호로 사용 직업 검색) ----
  function jobMatchesCode(w, code) {
    var rx = new RegExp("(^|[^0-9])" + code + "([^0-9]|$)");
    if (w.skill_remodel && rx.test(String(w.skill_remodel.text || ""))) return true;
    var sets = (w.cheatsheet && w.cheatsheet.sets) || [];
    for (var i = 0; i < sets.length; i++) {
      if (sets[i].mod && rx.test(String(sets[i].mod))) return true;
    }
    return false;
  }

  GoombaBot.registerCommand("개조", {
    category: "정보", summary: "개조 목록/번호로 사용 직업 검색", usage: ["!개조", "!개조 246"],
    detail: { title: "\uD83D\uDD2E 개조 검색", examples: ["!개조", "!개조 246"], features: ["!개조만 치면 전 직업 추천 개조 목록, !개조 246처럼 번호를 입력하면 그 개조를 쓰는 직업을 세공·실전 세팅과 함께 보여줘요"] },
    execute: function (chat) {
      var code = String(chat.args[0] || "").trim();
      var sortedJobs = JOB_NAMES.slice().sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
      if (!code) {
        var lines0 = [];
        for (var j = 0; j < sortedJobs.length; j++) {
          var w0 = JOBS[sortedJobs[j]];
          lines0.push(jobIcon(sortedJobs[j]) + " " + sortedJobs[j] + " — " + remodelShort(w0));
        }
        replyChunked(chat, "\uD83D\uDD2E 개조 목록 · 기준 " + AS_OF, lines0);
        return;
      }
      var hits = [];
      for (var k = 0; k < sortedJobs.length; k++) {
        var w = JOBS[sortedJobs[k]];
        if (jobMatchesCode(w, code)) hits.push(sortedJobs[k]);
      }
      if (!hits.length) {
        chat.reply(F.emoji.warn + " '" + code + "' 개조 데이터는 없어요. !개조 치면 전체 목록이 나와요");
        return;
      }
      var lines = ["기준 " + AS_OF + " (위키DB · 컨닝 10.05)"];
      for (var h = 0; h < hits.length; h++) {
        var job = hits[h];
        var ww = JOBS[job];
        lines.push("", jobIcon(job) + " " + job + " — " + remodelShort(ww));
        if (ww.engraving && ww.engraving.text) lines.push("  세공: " + clip(ww.engraving.text, 90));
        var sets = (ww.cheatsheet && ww.cheatsheet.sets) || [];
        for (var s = 0; s < sets.length; s++) {
          if (sets[s].mod && sets[s].mod.indexOf(code) !== -1) {
            lines.push("  실전: " + sets[s].name + " (" + sets[s].mod + (sets[s].engrave ? " · " + sets[s].engrave : "") + ")");
          }
        }
      }
      replyChunked(chat, "\uD83D\uDD2E 개조 " + code, lines);
    }
  });

  // ---- !세공 (목록 / 태그로 사용 직업 검색) ----
  function jobMatchesEngrave(w, tag) {
    if (w.engraving && String(w.engraving.text || "").indexOf(tag) !== -1) return true;
    if (w.engraving && w.engraving.s2_tags) {
      for (var i = 0; i < w.engraving.s2_tags.length; i++) {
        if (String(w.engraving.s2_tags[i]).indexOf(tag) !== -1) return true;
      }
    }
    var sets = (w.cheatsheet && w.cheatsheet.sets) || [];
    for (var s = 0; s < sets.length; s++) {
      if (String(sets[s].sg || "").indexOf(tag) !== -1 || String(sets[s].engrave || "").indexOf(tag) !== -1) return true;
    }
    return false;
  }

  GoombaBot.registerCommand("세공", {
    category: "정보", summary: "세공 목록/태그로 사용 직업 검색", usage: ["!세공", "!세공 강타"],
    detail: { title: "\uD83D\uDC8E 세공 검색", examples: ["!세공", "!세공 강타"], features: ["!세공만 치면 전 직업 추천 세공 목록, !세공 강타처럼 태그를 입력하면 그 태그를 쓰는 직업을 실전 세팅과 함께 보여줘요"] },
    execute: function (chat) {
      var tag = String(chat.args[0] || "").trim();
      var sortedJobs = JOB_NAMES.slice().sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
      if (!tag) {
        var lines0 = [];
        for (var j = 0; j < sortedJobs.length; j++) {
          lines0.push(jobIcon(sortedJobs[j]) + " " + sortedJobs[j] + " — " + engraveShort(JOBS[sortedJobs[j]]));
        }
        replyChunked(chat, "\uD83D\uDC8E 세공 목록 · 기준 " + AS_OF, lines0);
        return;
      }
      var hits = [];
      for (var k = 0; k < sortedJobs.length; k++) {
        if (jobMatchesEngrave(JOBS[sortedJobs[k]], tag)) hits.push(sortedJobs[k]);
      }
      if (!hits.length) {
        chat.reply("'" + tag + "' 태그를 추천하는 직업은 없어요. !세공 치면 전체 목록이 나와요");
        return;
      }
      var lines = ["기준 " + AS_OF + " (위키DB · 컨닝 10.05)"];
      for (var h = 0; h < hits.length; h++) {
        var job = hits[h];
        var ww = JOBS[job];
        lines.push("", jobIcon(job) + " " + job + " — " + engraveShort(ww));
        var sets = (ww.cheatsheet && ww.cheatsheet.sets) || [];
        for (var s = 0; s < sets.length; s++) {
          var hay = String(sets[s].sg || "") + " " + String(sets[s].engrave || "");
          if (hay.indexOf(tag) !== -1) lines.push("  실전: " + sets[s].name + (sets[s].mod ? " (" + sets[s].mod + ")" : "") + " — " + (sets[s].engrave || ("세공 " + sets[s].sg)));
        }
      }
      replyChunked(chat, "\uD83D\uDC8E " + tag + " 태그 사용 직업", lines);
    }
  });

  for (var j = 0; j < JOB_NAMES.length; j++) registerJobCommand(JOB_NAMES[j], JOB_NAMES[j]);
  for (var alias in JOB_ALIASES) {
    if (JOB_ALIASES.hasOwnProperty(alias)) registerJobCommand(alias, JOB_ALIASES[alias]);
  }
})();

module.exports = { GoombaBot: GoombaBot };
},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/class-artifacts.json":24,"../data/engraving.json":26,"../data/job-aliases.json":28,"../data/job-cycles.json":29,"../data/job-pets.json":30,"../data/job-skillcards.json":31,"../data/job-stats.json":32,"../data/rune-tier.json":37,"../data/skill-remodel.json":40}],8:[function(require,module,exports){

/**
 * commands/maintenance.js
 * --------------------------
 * 공지/점검 상태 조회 서비스 + !공지/!점검 명령어 + 모니터 레지스트리(Event.TICK) +
 * 자동 점검 알림 모니터를 담당한다.
 * (요구사항 ⑩ - "점검중 -> 정상" 전환 시에만 1회 알림)
 *
 * ⚠️ 원본 main.js에서 이 파일 안에 모니터 레지스트리(GoombaBot.monitors/registerMonitor/
 * dispatchTick) 인프라 자체가 위치해 있었다 - 스타일을 그대로 유지하기 위해 여기서도
 * 옮기지 않고 그대로 둔다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

GoombaBot.provider = GoombaBot.provider || {};

(function () {
  var E = GoombaBotConfig.endpoints;
  var toArray = GoombaBot.http.toArray;
  var extractField = GoombaBot.http.extractField;

  // ---- 공지 ----
  function getNotices(limit) {
    limit = limit || 5;
    var cacheKey = "notices_" + limit;
    var cached = GoombaBot.storage.read(cacheKey, GoombaBotConfig.cacheTtlMs.notice);
    if (cached) return cached;
    try {
      var json = GoombaBot.http.getJson(E.notices + "?limit=" + limit + "&offset=0");
      var arr = toArray(json);
      GoombaBot.storage.write(cacheKey, arr);
      return arr;
    } catch (e) {
      GoombaBot.log("공지 조회 실패: " + e);
      return GoombaBot.storage.readStale(cacheKey) || [];
    }
  }

  // ---- 점검 상태 ----
  // ⚠️ 2026-12-30-s3-v2 - relay /maintenance-status 실제 응답은 스네이크 케이스다:
  //   {"is_maintenance": false, "last_maintenance_end_time": "...", "current_maintenance_start_time": null}
  // 예전 코드는 isUnderMaintenance/isMaintenance/status 만 찾아서 항상 false(정상 운영)로 나왔고
  // 점검알림모니터도 절대 울리지 않았다. is_maintenance 를 첫 후보로 넣어 고친다.
  function getMaintenanceStatus() {
    try {
      var json = GoombaBot.http.getJson(E.maintenanceStatus);
      var raw = extractField(json, ["is_maintenance", "isUnderMaintenance", "isMaintenance", "maintenance", "status"]);
      var isUnderMaintenance = raw === true || raw === "true" || raw === "maintenance" || raw === "UNDER_MAINTENANCE";
      return {
        ok: true,
        isUnderMaintenance: isUnderMaintenance,
        currentStart: (json && json.current_maintenance_start_time) || null,
        lastEnd: (json && json.last_maintenance_end_time) || null,
        raw: json
      };
    } catch (e) {
      GoombaBot.log("점검 상태 조회 실패: " + e);
      return { ok: false, isUnderMaintenance: null, raw: null };
    }
  }

  GoombaBot.provider.getNotices = getNotices;
  GoombaBot.provider.getMaintenanceStatus = getMaintenanceStatus;
})();

(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;
  var extractField = GoombaBot.http.extractField;

  /** 공식 공지 제목에서 "아직 안 끝난 점검 안내"를 찾아 "12/31(목) 06:00 ~ 11:00" 형태로 돌려준다.
   *  (공식 공지 목록을 제공하는 m11 officialnews가 로드돼 있을 때만 — 없으면 null) */
  function findUpcomingMaintenanceLine() {
    try {
      var list = (GoombaBot.provider && GoombaBot.provider.getOfficialNotices) ? GoombaBot.provider.getOfficialNotices() : [];
      for (var i = 0; i < list.length; i++) {
        var title = String(list[i].title || "");
        if (!/정기\s*점검|임시\s*점검|긴급\s*점검|점검\s*안내/.test(title)) continue;
        if (/^\s*(\(완료\)|완료\s)/.test(title)) continue;
        var tm = title.match(/(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/);
        if (!tm) continue;
        var dateM = title.match(/(\d{1,2}\/\d{1,2}\s*\([^)]*\))/);
        var prefix = dateM ? dateM[1] + " " : "";
        return prefix + tm[1] + ":" + tm[2] + " ~ " + tm[3] + ":" + tm[4];
      }
    } catch (e) {}
    return null;
  }

  // ---- !공지 ----
  GoombaBot.registerCommand("공지", {
    category: "공지", summary: "최근 공지 5개 / 공식 공지·업데이트 자동알림 켜기·끄기", usage: ["!공지", "!공지 켜기", "!공지 끄기", "!공지 테스트"],
    detail: {
      title: F.emoji.notice + " 공지 조회", examples: ["!공지", "!공지 켜기", "!공지 테스트"],
      features: [
        "최근 공지 5개를 보여줘요",
        "!공지 켜기/끄기로 이 방에서 마비노기 모바일 공식 공지·업데이트 자동알림을 받을지 정할 수 있어요",
        "!공지 테스트로 실제 발송되는 형식을 미리 볼 수 있어요(실제 알림은 아님, 나에게만 보임)"
      ]
    },
    execute: function (chat) {
      // ⚠️ 신규 - 공식 홈페이지 자동알림 켜기/끄기 및 테스트 미리보기(officialnews.js).
      // 해당 없으면 아래 기존 동작(최근 공지 5개 조회)을 그대로 수행한다.
      if (GoombaBot.officialNews && GoombaBot.officialNews.handleToggleSub(chat, "공지", "공지·업데이트")) return;
      if (GoombaBot.officialNews && GoombaBot.officialNews.handleTestSub(chat, "공지")) return;

      // ⚠️ 2026-12-30-s3-v2 - !공지는 넥슨 공식 홈 공지(/main/articles notice)를 먼저 보여준다.
      // 공식 공지가 0건이면 예전 모비라이프 /notices 결과를 fallback으로 보여준다.
      var notices = [];
      if (P.getOfficialNotices) {
        try { notices = P.getOfficialNotices(); } catch (eOfficial) { notices = []; }
      }
      if (notices.length === 0) notices = P.getNotices(5);
      if (notices.length === 0) { chat.reply(F.emoji.warn + " 공지사항을 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }
      var lines = [];
      var shown = Math.min(notices.length, 5);
      for (var i = 0; i < shown; i++) lines.push("▸ " + extractField(notices[i], ["title", "name"]));
      lines.push("", "자동알림: !공지 켜기 · 끄기 · 상태");
      chat.reply(F.box(F.emoji.notice + " 최신 공지 " + shown + "개", lines));
    }
  });

  // ---- !점검 ----
  GoombaBot.registerCommand("점검", {
    category: "공지", summary: "점검 상태 확인 (🟢/🔴 아이콘) / 공식 점검 자동알림 켜기·끄기", usage: ["!점검", "!점검 켜기", "!점검 끄기", "!점검 테스트"],
    detail: {
      title: F.emoji.maintenance + " 점검 상태", examples: ["!점검", "!점검 켜기", "!점검 테스트"],
      features: [
        "🟢 정상 운영 / 🔴 점검 중을 한눈에 보여줘요",
        "!점검 켜기/끄기로 이 방에서 공식 점검 시작·종료·연장 자동알림을 받을지 정할 수 있어요",
        "!점검 테스트로 실제 발송되는 형식을 미리 볼 수 있어요(실제 알림은 아님, 나에게만 보임)"
      ]
    },
    execute: function (chat) {
      // ⚠️ 신규 - 공식 홈페이지 점검 자동알림 켜기/끄기 및 테스트 미리보기(officialnews.js).
      // 해당 없으면 아래 기존 동작(점검 상태 조회)을 그대로 수행한다.
      if (GoombaBot.officialNews && GoombaBot.officialNews.handleToggleSub(chat, "점검", "점검")) return;
      if (GoombaBot.officialNews && GoombaBot.officialNews.handleTestSub(chat, "점검")) return;

      var status = P.getMaintenanceStatus();
      if (!status.ok) { chat.reply(F.emoji.warn + " 점검 상태를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }
      var mlines = [status.isUnderMaintenance ? F.emoji.red + " 지금 점검 중이에요" : F.emoji.green + " 지금 정상 운영 중이에요"];
      var upcoming = findUpcomingMaintenanceLine();
      if (upcoming) mlines.push("⏰ 다음 점검: " + upcoming);
      mlines.push("", "자동알림: !점검 켜기 · 끄기 · 상태");
      chat.reply(mlines.join("\n"));
    }
  });
})();

// ---- MONITORS (Event.TICK 리스너는 이 프로젝트 전체에서 여기 한 곳에서만 등록) ----
/**
 * Event.TICK(1초 주기)은 여기서 딱 한 번만 등록한다. 등록된 각 모니터는 자기 주기
 * (intervalMs)마다만 check()가 실행된다.
 */

GoombaBot.monitors = [];

GoombaBot.registerMonitor = function (name, handler) {
  if (!handler || typeof handler.check !== "function") { GoombaBot.log("잘못된 모니터 등록 시도: " + name); return; }
  handler._name = name;
  handler._lastRunAt = 0;
  GoombaBot.monitors.push(handler);
};

// ⚠️ 2027-01-02-s3-v2.3.3 - 자체 백그라운드 타이머(60초마다 dispatchTick 호출)와
// Event.COMMAND(누군가 !명령어를 칠 때 호출)가 같은 순간에 겹치거나, 네트워크 조회가
// 오래 걸려 이전 tick이 아직 끝나지 않은 채 다음 tick이 들어오면 같은 알림이 두 번 나갈
// 수 있다. 재진입 락으로 겹침을 막고, 락이 3분 넘게 남아 있으면(스레드가 도중에 끊긴 경우)
// 자동으로 강제 해제한다. 반환값: 실제로 실행했으면 true, 락에 막혀 건너뛰었으면 false.
var TICK_LOCK_STALE_MS = 3 * 60 * 1000;
GoombaBot._tickLock = { running: false, since: 0, token: 0, skipped: 0, stale: 0, runs: 0, lastStartedAt: 0, lastFinishedAt: 0 };

GoombaBot.dispatchTick = function () {
  var lock = GoombaBot._tickLock;
  var now = Date.now();
  if (lock.running) {
    if (now - lock.since < TICK_LOCK_STALE_MS) {
      lock.skipped++;
      return false;
    }
    lock.stale++;
    GoombaBot.log("dispatchTick 재진입 락이 3분을 넘겨 강제 해제합니다 (since=" + lock.since + ", now=" + now + ")");
  }
  lock.token = (lock.token || 0) + 1;
  var myToken = lock.token;
  lock.running = true;
  lock.since = now;
  lock.lastStartedAt = now;
  lock.runs++;
  try {
    // ⚠️ 2027-01-02-s3-v2.3.3 - 백그라운드 스레드에서 처음 실행될 때를 대비해 bot 참조가 비어
    // 있으면 BotManager 전역에서 다시 잡는다(로더 모드에서도 bot.send가 조용히 실패하지 않게).
    if (!GoombaBot.bot) {
      try {
        if (typeof BotManager !== "undefined" && BotManager && typeof BotManager.getCurrentBot === "function") {
          GoombaBot.bot = BotManager.getCurrentBot();
        }
      } catch (eBot) { GoombaBot.log("dispatchTick bot 재연결 실패: " + eBot); }
    }
    for (var i = 0; i < GoombaBot.monitors.length; i++) {
      var monitor = GoombaBot.monitors[i];
      var interval = monitor.intervalMs || 60000;
      if (now - monitor._lastRunAt < interval) continue;
      monitor._lastRunAt = now;
      try {
        var message = monitor.check();
        if (!message) continue;
        var rooms = typeof monitor.rooms === "function" ? monitor.rooms() : [];
        for (var r = 0; r < rooms.length; r++) {
          if (!GoombaBot.bot || typeof GoombaBot.bot.send !== "function") {
            GoombaBot.log("모니터 알림 전송 실패(" + monitor._name + "): bot이 아직 연결되지 않았습니다");
            break;
          }
          GoombaBot.bot.send(rooms[r], message);
        }
      } catch (e) {
        GoombaBot.log("모니터 실행 중 오류 (" + monitor._name + "): " + e);
      }
    }
  } finally {
    if (lock.token === myToken) { lock.running = false; lock.since = 0; }
    lock.lastFinishedAt = Date.now();
  }
  return true;
};

/**
 * ⚠️ 틱 진단용 모니터 - "어구 알림이 몇 주째 하나도 안 온다"는 문의가 들어왔는데,
 * Event.TICK 자체가 실기기에서 실제로 도는지 확인할 방법이 그동안 전혀 없었다
 * (어구감시/어구 개인알림/공식공지/점검알림 전부 이 TICK에 의존하는데, 전부 "로직은
 * 맞는데 실기기 확인 안 됨" 상태였음). 가장 가벼운 모니터를 하나 만들어서 카운트만
 * 센다 - DB에 매초 쓰면 부담이라 메모리에만 저장한다(세션 동안만 유효 -
 * "!로더업데이트"로 재시작하면 0부터 다시 셈. 오히려 "방금 재시작됐다"는 것도
 * 알 수 있어서 유용함). !틱진단(admin.js)에서 이 값을 읽어서 보여준다.
 */
GoombaBot._tickDebug = { count: 0, lastAt: 0 };
GoombaBot.registerMonitor("틱카운터모니터", {
  intervalMs: 1000,
  check: function () {
    GoombaBot._tickDebug.count++;
    GoombaBot._tickDebug.lastAt = Date.now();
    return null;
  },
  rooms: function () { return []; }
});

/**
 * ⚠️ 데이터 예열(prefetch) 모니터 - 실기기에서 !룬(1756건) 같은 무거운 데이터의
 * "첫 조회"가 느리거나(심하면 네트워크 요청 자체가 실패) 하는 게 확인됐다. 사용자가
 * 직접 검색하기 전에, 봇이 시작된 직후 백그라운드에서 미리 하나씩 받아둬서, 실제
 * 사용자가 처음 검색할 때는 이미 캐시가 채워져 있게 만든다. 한 번에 다 받으면 그
 * 자체로 오래 걸리니, 1초(TICK)마다 하나씩만 순서대로 받는다.
 */
(function () {
  var warmupQueue = [
    function () { GoombaBot.provider.getRunes(); },
    function () { GoombaBot.provider.getRuneWords(); },
    function () { if (GoombaBot.provider.getRuneWordIndex) GoombaBot.provider.getRuneWordIndex(); }, // 룬↔룬워드 Map 인덱스 - 검색 시점이 아니라 여기서 미리 만들어둔다
    function () { if (GoombaBot.provider.findUsageFor) GoombaBot.provider.findUsageFor(""); }, // 룬 사용률 데이터도 미리 받아둠(검색마다 새로 안 받게)
    function () { GoombaBot.provider.getEnchants(); },
    function () { GoombaBot.provider.getArtifacts(); },
    function () { GoombaBot.provider.getItems(); },
    function () { GoombaBot.provider.getTitles(); },
    function () { if (GoombaBot.provider.getMarketCatalog) GoombaBot.provider.getMarketCatalog(); }
  ];
  var warmupIndex = 0;

  GoombaBot.registerMonitor("데이터예열모니터", {
    intervalMs: 1000,
    check: function () {
      if (warmupIndex >= warmupQueue.length) return null;
      try { warmupQueue[warmupIndex](); } catch (e) { GoombaBot.log("데이터 예열 실패(" + warmupIndex + "번): " + e); }
      warmupIndex++;
      return null; // 사용자에게 아무 메시지도 안 보냄 - 조용히 캐시만 채운다
    },
    rooms: function () { return []; }
  });
})();

/**
 * 자동 점검 알림 (요구사항 ⑩) - "점검중 -> 정상"으로 바뀔 때만 1회 알림.
 * 이전 상태를 Database에 저장해두고, 이번에 조회한 상태와 비교한다.
 */
GoombaBot.registerMonitor("점검알림모니터", {
  intervalMs: GoombaBotConfig.maintenanceCheckIntervalMs,
  check: function () {
    var status = GoombaBot.provider.getMaintenanceStatus();
    if (!status.ok) return null; // 조회 자체가 실패하면 조용히 넘어감 (다음 주기에 재시도)

    var previous = GoombaBot.storage.readStale("maintenance_last_state"); // true=점검중, false=정상, null=최초
    GoombaBot.storage.write("maintenance_last_state", status.isUnderMaintenance);

    if (previous === null) return null; // 최초 실행 - 기준점만 저장, 알림 없음
    if (previous === true && status.isUnderMaintenance === false) {
      return GoombaBot.format.emoji.party + " 마비노기 모바일 점검이 종료됐어요!\n지금 접속할 수 있어요.";
    }
    if (previous === false && status.isUnderMaintenance === true) {
      return GoombaBot.format.emoji.red + " 마비노기 모바일 서버 점검이 시작됐어요.\n점검이 끝나면 다시 알려줄게요.";
    }
    return null;
  },
  rooms: function () { return GoombaBotConfig.alertRooms; }
});

module.exports = { GoombaBot: GoombaBot };




},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],9:[function(require,module,exports){

/**
 * commands/market.js
 * ---------------------
 * 거래소 시세 조회 서비스 + !시세 명령어를 담당한다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

var MARKET_SETS = require("../data/market-sets.json");

GoombaBot.provider = GoombaBot.provider || {};

(function () {
  var E = GoombaBotConfig.endpoints;
  var toArray = GoombaBot.http.toArray;
  var extractField = GoombaBot.http.extractField;

  // ---- 시세 (이전 프로젝트에서 실제로 확인된 페이지네이션 방식 재사용) ----
  // ⚠️ 실기기에서 "이상한 고양이의 특별 무기 선택 상자" 같은 아이템이 안 잡히는 문제
  // 발견 - 원인은 여기 있던 "page < 20"(200개×20페이지=최대 4000개) 하드코딩 상한이었음.
  // 24시간 변동률 내림차순 정렬이라, 가격이 잘 안 움직이는 비인기/희귀 아이템은 4000위
  // 밖으로 밀려서 아예 캐시에 못 들어오고 있었다. API가 스스로 "더 없다"고 할 때까지
  // (items.length < pageSize) 계속 가져오도록 바꾸고, 무한루프 방지용 안전상한만 훨씬
  // 넉넉하게(200페이지=4만개) 올려둔다.
  function fetchAllMarketPrices() {
    var all = [], pageSize = 200;
    for (var page = 0; page < 200; page++) {
      var json = GoombaBot.http.getJson(E.marketPrices + "?sort=pct_change_24h_desc&limit=" + pageSize + "&offset=" + (page * pageSize));
      var items = toArray(json);
      all = all.concat(items);
      if (items.length < pageSize) break;
    }
    return all;
  }
  var getMarketCatalog = GoombaBot.http.memoize(function () {
    var cacheKey = "market_catalog";
    var cached = GoombaBot.storage.read(cacheKey, GoombaBotConfig.cacheTtlMs.market);
    if (cached) return cached;
    try {
      var fresh = fetchAllMarketPrices();
      GoombaBot.storage.write(cacheKey, fresh);
      return fresh;
    } catch (e) {
      GoombaBot.log("시세 조회 실패: " + e);
      return GoombaBot.storage.readStale(cacheKey) || [];
    }
  }, GoombaBotConfig.cacheTtlMs.market);
  function searchMarket(keyword) { return GoombaBot.search.fuzzyFilter(getMarketCatalog(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  GoombaBot.provider.getMarketCatalog = getMarketCatalog;
  GoombaBot.provider.searchMarket = searchMarket;
  // ⚠️ "!시세 새로고침"용 - 메모리(memoize)+디스크(storage) 캐시를 둘 다 비워야
  // 다음 조회에서 진짜로 새로 가져온다. 하나만 비우면 나머지 캐시가 여전히 예전
  // 데이터를 돌려줘서 소용없다.
  GoombaBot.provider.resetMarketCatalog = function () {
    getMarketCatalog.reset();
    GoombaBot.storage.remove("market_catalog");
    // ⚠️ 2026-12-30-s3-v2.3 - 미러(시세 스냅샷) 메모리 캐시도 함께 비워야 "!시세 새로고침"이 최신 미러를 읽는다
    if (GoombaBot.http && GoombaBot.http.resetMirrorCache) GoombaBot.http.resetMirrorCache();
  };
})();

(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;
  var extractField = GoombaBot.http.extractField;

  function formatSyncedAt() {
    var syncedAt = GoombaBot.storage.getSyncedAt ? GoombaBot.storage.getSyncedAt("market_catalog") : null;
    if (!syncedAt) return "정보 없음";
    var d = new Date(syncedAt);
    return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
  }

  /** "오후 3:42" 형태(요청받은 세트 시세 화면 스타일) - formatSyncedAt()의 24시간
   * "15:42" 형태와는 별도로 유지(!시세 단일조회는 기존 스타일 그대로 안 건드림). */
  function formatSyncedAt12h() {
    var syncedAt = GoombaBot.storage.getSyncedAt ? GoombaBot.storage.getSyncedAt("market_catalog") : null;
    if (!syncedAt) return "정보 없음";
    var d = new Date(syncedAt);
    var h = d.getHours();
    var ampm = h < 12 ? "오전" : "오후";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return ampm + " " + h12 + ":" + ("0" + d.getMinutes()).slice(-2);
  }

  /** ⚠️ "남은 수량"(재고) - 2026-08-23 공식 문서(open.mabimobi.life/docs)로
   * "total_count"(등록 수량)라는 실제 필드명이 확인됨. 혹시 모를 이름 차이에
   * 대비해서 예전에 추측했던 이름들도 후순위로 계속 시도한다(못 찾으면 생략). */
  function extractQuantity(item) {
    var q = extractField(item, ["total_count", "quantity", "stock", "remaining_quantity", "remain_qty", "remainQty", "count", "qty"]);
    if (q === null || q === undefined) return null;
    var n = Number(q);
    return isNaN(n) ? null : n;
  }

  /** ⚠️ 신규(2026-08-23) - /market/prices(목록 조회) 응답엔 평균가/최고가 필드가
   * 아예 없다는 게 공식 문서로 확인됐다. 대신 /market/prices/history가 kind_id
   * 기준 OHLC 캔들 배열(points)을 주므로, 최근 days일치 high/low/close를 모아
   * 직접 최저~최고 범위와 평균(종가 평균)을 계산한다. 네트워크 실패/필드 이상 시
   * null을 돌려주고, 호출부는 "정보 없음"으로 정직하게 처리한다(지어내지 않음).
   * 목록(여러 개 검색결과) 화면에서는 호출 안 함 - 정확히 하나로 좁혀진 상세화면
   * 에서만 추가 API 호출 1회가 발생하도록 최소화. */
  function fetchPriceRange(kindId, days) {
    try {
      var json = GoombaBot.http.getJson(GoombaBotConfig.endpoints.marketPriceHistory + "?kind_id=" + kindId + "&days=" + (days || 3));
      var points = GoombaBot.http.toArray(extractField(json, ["points"]) || json);
      if (!points || !points.length) return null;
      var lows = [], highs = [], closes = [];
      for (var i = 0; i < points.length; i++) {
        var lo = extractField(points[i], ["low"]);
        var hi = extractField(points[i], ["high"]);
        var cl = extractField(points[i], ["close"]);
        if (lo !== null && lo !== undefined) lows.push(Number(lo));
        if (hi !== null && hi !== undefined) highs.push(Number(hi));
        if (cl !== null && cl !== undefined) closes.push(Number(cl));
      }
      if (!lows.length && !highs.length) return null;
      var sum = 0;
      for (var c = 0; c < closes.length; c++) sum += closes[c];
      return {
        min: lows.length ? Math.min.apply(null, lows) : null,
        max: highs.length ? Math.max.apply(null, highs) : null,
        avg: closes.length ? Math.round(sum / closes.length) : null
      };
    } catch (e) {
      GoombaBot.log("시세 history 조회 실패: " + e);
      return null;
    }
  }

  /** ⚠️ 2026-08-23 정정: 처음엔 "숏소드" 같은 밋밋한 이름이 카탈로그에 그대로 있는
   * 줄 알았는데, 사용자가 !시세 숏소드/!시세 페리도트 네크리스로 직접 확인해준 결과
   * 실제로는 "해연의 숏소드ZZ", "잔영의 페리도트 네크리스ZZ"처럼 세트명이 아이템
   * 이름 자체에 접두사로 붙어있었다(뒤에 붙는 접미사가 항상 "ZZ"인지는 확정 못해서
   * 접두사만 정확히 보고 접미사는 안 가림). 그래서 baseItems는 세트마다 따로 두지
   * 않고 전부 공유하며, 실제 검색은 "{세트명}의 " 접두사로 시작하는 아이템만 골라서
   * 그 나머지 부분이 어떤 baseItem으로 시작하는지 본다. */
  function findMarketSet(name) {
    for (var i = 0; i < MARKET_SETS.sets.length; i++) {
      if (MARKET_SETS.sets[i] === name) return name;
    }
    return null;
  }

  /** 세트명 하나에 대해, 카탈로그에서 "{세트명}의 {baseItem}..." 형태로 시작하는
   * 아이템을 전부 찾아서 슬롯별로 분류한다. 슬롯별 최저가(best)와 슬롯별 전체
   * 매칭 목록(matches, 화면에 다 보여줄 때 씀)을 함께 돌려준다. */
  function findSetItems(catalog, setName) {
    var prefix = setName + "의 ";
    var bySlot = {};
    for (var s = 0; s < MARKET_SETS.slotOrder.length; s++) {
      bySlot[MARKET_SETS.slotOrder[s]] = { best: null, bestPrice: null, matches: [] };
    }
    for (var i = 0; i < catalog.length; i++) {
      var itemName = String(extractField(catalog[i], ["name", "title"]));
      if (itemName.indexOf(prefix) !== 0) continue;
      var remainder = itemName.substring(prefix.length); // 예: "숏소드ZZ"
      for (var sl = 0; sl < MARKET_SETS.slotOrder.length; sl++) {
        var slotName = MARKET_SETS.slotOrder[sl];
        var baseList = MARKET_SETS.baseItems[slotName] || [];
        var matchedBase = false;
        for (var b = 0; b < baseList.length; b++) {
          if (remainder.indexOf(baseList[b]) === 0) { matchedBase = true; break; }
        }
        if (!matchedBase) continue;
        var bucket = bySlot[slotName];
        bucket.matches.push(catalog[i]);
        var price = Number(extractField(catalog[i], ["min_price", "minPrice"]) || 0);
        if (bucket.best === null || price < bucket.bestPrice) { bucket.best = catalog[i]; bucket.bestPrice = price; }
        break; // 이 아이템은 이 슬롯으로 확정 - 다음 카탈로그 아이템으로
      }
    }
    return bySlot;
  }

  /** "!시세 해연"처럼 세트명이 들어왔을 때 세트 하나의 슬롯별(무기/투구/상의/...)
   * 최저가 요약 + 후보 장비 전체 목록을 한 번에 보여준다(요청받은 "해연 무기 시세"
   * 예시 화면 형식 재현). */
  function renderMarketSet(setName) {
    var catalog = P.getMarketCatalog();
    var bySlot = findSetItems(catalog, setName);
    var lines = [F.emoji.market + " " + setName + " 시세", "Data based on 모비라이프 OpenAPI", "", "💰 최저가 검색"];
    var allMatches = [];
    for (var s = 0; s < MARKET_SETS.slotOrder.length; s++) {
      var slotName = MARKET_SETS.slotOrder[s];
      var bucket = bySlot[slotName];
      allMatches = allMatches.concat(bucket.matches);
      if (bucket.best) {
        var bn = String(extractField(bucket.best, ["name", "title"]));
        var bp = GoombaBot.format.number(Number(extractField(bucket.best, ["min_price", "minPrice"]) || 0));
        lines.push(":: " + slotName + ": " + bn + " " + bp + "데카");
      } else {
        lines.push(":: " + slotName + ": 시세 정보 없음");
      }
    }
    lines.push("", "🕒 서버 데이터 갱신 시간: " + formatSyncedAt12h());
    lines.push("", "📦 관련 전체 장비 최저가" + (allMatches.length ? "" : " (일치하는 품목 없음)"));
    for (var m = 0; m < allMatches.length; m++) {
      var item = allMatches[m];
      var name = String(extractField(item, ["name", "title"]));
      var price = GoombaBot.format.number(Number(extractField(item, ["min_price", "minPrice"]) || 0));
      var qty = extractQuantity(item);
      lines.push("  :: " + name + ": " + price + "데카" + (qty !== null ? " / " + qty + "개 남음" : ""));
    }
    return lines.join("\n");
  }

  var SEARCH_LIST_LIMIT = 10;
  function normalizeForExact(s) { return String(s).replace(/\s+/g, ""); }

  // ---- !시세 ----
  GoombaBot.registerCommand("시세", {
    category: "거래소", summary: "거래소 시세 조회", usage: ["!시세 아이템명", "!시세 마력석", "!시세 해연", "!시세 새로고침"],
    detail: {
      title: F.emoji.market + " 거래소 시세", examples: ["!시세 켈틱류트", "!시세 마력석", "!시세 해연"],
      features: [
        "이름이 정확히 일치하면 바로 시세를 보여줍니다",
        "최저가/평균가/최고가를 보여줍니다",
        "\"해연\"처럼 등록된 세트 이름을 입력하면 무기/투구/상의/하의/장갑/신발/목걸/반지 슬롯별 최저가를 한 번에 보여줍니다",
        "시세는 2분마다 자동 갱신돼요. 급하면 관리자가 !시세 새로고침으로 바로 갱신할 수 있어요"
      ]
    },
    execute: function (chat) {
      // ⚠️ 신규 - 관리자가 캐시를 강제로 비우고 새로 가져오게 하는 서브커맨드.
      // 요청받은 배경: 새 품목이 등록돼도 캐시(15분) 때문에 바로 안 보이는 문제.
      if (String(chat.args[0]) === "새로고침") {
        if (!GoombaBot.isAdmin(chat.author.name)) {
          chat.reply(F.emoji.warn + " 이 기능은 관리자만 쓸 수 있어요.");
          return;
        }
        P.resetMarketCatalog();
        var refreshed = P.getMarketCatalog();
        chat.reply(refreshed.length > 0
          ? F.emoji.ok + " 시세 캐시를 새로고침했어요 (" + refreshed.length + "건)"
          : F.emoji.warn + " 새로고침해 봤는데 데이터를 못 불러왔어요.");
        return;
      }

      var keyword = chat.args.join(" ").trim();
      if (!keyword) { chat.reply(F.usageBlock(["!시세 아이템명", "!시세 마력석", "!시세 해연"])); return; }

      // ⚠️ 신규(2026-08-22) - "해연"/"잔영"처럼 market-sets.json에 등록된 세트
      // 이름이면 슬롯별 최저가 요약 화면으로 바로 연결한다. 처음엔 "!시세세트"라는
      // 별도 명령어였는데, 사용자가 "!시세 해연"처럼 짧게 되면 좋겠다고 요청해서
      // !시세 안으로 통합함(별도 명령어는 삭제) - 세트명이 아니면 기존 방식 그대로
      // 아이템 시세 검색으로 넘어간다(기존 동작 전혀 안 건드림).
      var setName = findMarketSet(keyword);
      if (setName) {
        chat.reply(renderMarketSet(setName));
        return;
      }

      var catalog = P.getMarketCatalog();
      if (catalog.length === 0) { chat.reply(F.emoji.warn + " 시세 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var normKeyword = normalizeForExact(keyword);
      // 1) 정확 일치를 먼저 빠르게 찾는다(유사검색보다 훨씬 빠름) - "분류: 이름"처럼
      // 콜론 뒤에 실제 이름이 오는 경우도 인식한다.
      var exactMatches = [];
      for (var i = 0; i < catalog.length; i++) {
        var itemName = String(extractField(catalog[i], ["name", "title"]));
        if (normalizeForExact(itemName) === normKeyword) { exactMatches.push(catalog[i]); continue; }
        var colonIdx = itemName.search(/[:：]/);
        if (colonIdx !== -1 && normalizeForExact(itemName.substring(colonIdx + 1)) === normKeyword) exactMatches.push(catalog[i]);
      }

      var item = null;
      if (exactMatches.length > 0) {
        item = exactMatches[0];
      } else {
        // 2) 정확 일치가 없으면 부분일치(포함) 검색 - fuzzyFilter 결과에는 부분일치가
        // 이미 포함되어 있다. ⚠️ 이전엔 여기서 바로 "비슷한 이름 추천(suggest)"으로
        // 넘어가서, "마력석"처럼 이름의 일부만 친 경우도 결과가 있는데 없다고 나오는
        // 버그가 있었다 - 부분일치 결과를 실제로 사용하도록 고쳤다.
        var results = P.searchMarket(keyword);
        if (results.length === 0) {
          chat.reply(F.emoji.error + " 검색 결과가 없어요.");
          return;
        }
        if (results.length === 1) {
          item = results[0];
        } else {
          var lines = [F.emoji.search + " '" + keyword + "' 검색 결과 (" + results.length + "개)", ""];
          for (var ri = 0; ri < Math.min(results.length, SEARCH_LIST_LIMIT); ri++) {
            var ritem = results[ri];
            var riName = String(extractField(ritem, ["name", "title"]));
            var riPrice = GoombaBot.format.number(Number(extractField(ritem, ["min_price", "minPrice"]) || 0));
            lines.push("• " + riName + " " + riPrice + "데카");
          }
          if (results.length > SEARCH_LIST_LIMIT) lines.push("", "... 외 " + (results.length - SEARCH_LIST_LIMIT) + "개 더 (검색어를 더 구체적으로 입력해보세요)");
          chat.reply(lines.join("\n"));
          return;
        }
      }

      var name = String(extractField(item, ["name", "title"]));
      // ⚠️ 2026-08-23 정정 - /market/prices(목록) 응답엔 평균가/최고가 필드가 아예
      // 없다는 게 공식 문서로 확인됨(전에 avg_price/max_price를 찾던 건 존재하지
      // 않는 필드였음). 대신 kind_id로 /market/prices/history(최근 3일 캔들)를
      // 한 번 더 불러서 직접 계산한다 - 실패/데이터 없음이면 정직하게 "정보 없음".
      var kindId = extractField(item, ["kind_id", "kindId"]);
      var range = (kindId !== null && kindId !== undefined) ? fetchPriceRange(kindId, 3) : null;
      chat.reply([
        F.emoji.market + " " + name + " 시세",
        "",
        F.field("최저가", GoombaBot.format.number(Number(extractField(item, ["min_price", "minPrice"]) || 0)) + " 데카"),
        F.field("평균가(최근 3일)", range && range.avg !== null ? GoombaBot.format.number(range.avg) + " 데카" : null),
        F.field("최고가(최근 3일)", range && range.max !== null ? GoombaBot.format.number(range.max) + " 데카" : null),
        "",
        F.emoji.clock + " 최근 갱신 : " + formatSyncedAt()
      ].join("\n"));
    }
  });

})();

module.exports = { GoombaBot: GoombaBot };




},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/market-sets.json":33}],10:[function(require,module,exports){

/**
 * commands/multiplier.js
 * -----------------------
 * !배율 - 딜 기댓값(배율) 계산기.
 *
 * ⚠️ 출처/정확도에 대한 정직한 설명:
 * 이 기능은 마비노기 모바일 커뮤니티에서 쓰이는 다른 카카오톡 봇의
 * !배율 기능을 참고해서 만들었다. 공식 게임 문서가 아니라, 사용자가 보내준
 * - 실제 !배율 결과 예시(화법/암흑/검술 3건, 세부정보 숫자까지 포함)
 * - fmkorea.com에 정리된 "참조 메모용 대미지 계산공식" 커뮤니티 문서
 * - 사용자가 직접 만든 엑셀(치명추가타 확률 계산기, 스탯 효율표 등)
 * 이 세 가지를 서로 교차검증해서 역산한 공식이다. 검술 예시 하나는 세부정보의
 * 모든 중간값(공증/피증/치명타/추가타/강화류/무방비/총 기댓값)까지 소수점 단위로
 * 정확히 일치하는 걸 확인했지만("확실한 정보만" 원칙에 따라 실측 검증한 값만
 * 사용), 검증 예시가 3건뿐이라 아직 확인 못 한 케이스(예: 밤의 축복 공증 +15%p가
 * 정말 모든 직업/상황에서 고정값인지, 미지원 직업 7개 등)가 남아있을 수 있다.
 *
 * ⚠️ 아래 상수들은 전부 실제 예시 역산으로 확인된 값이다(추측 아님):
 *   - 공증 계산 시 인챈트 고정 보너스 6.8%
 *   - 피증 계산 시 헬리오도트(캐시 보석) 고정 5.4% + 파티 힐러 버프 가정 20%
 *   - 밤의 축복(밤축) 컬럼은 공증에 고정 +15%p (암흑술사/검술사 두 예시에서 정확히
 *     동일하게 확인됨 - 어떤 룬을 넣어도 이 값은 변하지 않았음)
 *   - 무방비 배율은 브익(브레이크+무방비) 상태일 때만 적용, 기본 브레이크 스탯 2500
 *     + "+60%" 고정 보너스(검술 예시로 확인 - 브레이크 종류별 태그 세분화는 안 함)
 *   - 콤보강화 고정값 1800/17500
 *
 * ⚠️ 안 되는 것(원본 봇도 지원 안 하거나, 근거 부족해서 일부러 안 만든 것):
 *   - 기사/격투가/전격술사/장궁병/빙결술사/수도사/음유시인 7개 직업(원본 봇 자체가 미지원)
 *   - "💡 최적 세팅 제안"(스탯 배분 최적화) - 원본 봇의 최적화 로직을 알 수 있는
 *     자료가 없어서 추측으로 만들지 않음
 *   - 직피/지피(스킬 자체 계수 강화, H항)나 정밀 최종대미지(L항 전체) - 원본 봇도
 *     "제 판단으로 반영해야만 하는 것만 넣는다"고 밝힌 부분이라 재현 근거가 약함
 */

var GoombaBot = require("../core/config.js").GoombaBot;
require("../core/format.js");
require("../core/router.js");

var RUNES_FILE = require("../data/multiplier-runes.json");
var RUNES = RUNES_FILE.룬;
var RUNES_REVIEW = RUNES_FILE._확인중 || {}; // 시즌3 고대룬 중 발동/조건/소환형/미수록 → "확인 중"
var EXCLUDED_ACC_RUNES = RUNES_FILE._excludedAccessoryRunes || {}; // 시즌3 신규 장신구 21종(스킬 교체형)
var RUNE_ALIASES = RUNES_FILE._별칭 || {}; // 원형룬 방어구 변형(원/투/반/풀) 별칭
var ITEMS_BUFFS_FILE = require("../data/multiplier-items-buffs.json");
var JOB_PASSIVES = require("../data/multiplier-job-passives.json");

(function () {
  var F = GoombaBot.format;

  // ---- 룬 + 아이템/버프를 하나의 검색 대상으로 합침 (겹치는 이름 없음 확인됨) ----
  var ITEM_DB = {};
  (function () {
    for (var rk in RUNES) { if (RUNES.hasOwnProperty(rk)) ITEM_DB[rk] = RUNES[rk]; }
    var ib = ITEMS_BUFFS_FILE.아이템버프;
    for (var ik in ib) { if (ib.hasOwnProperty(ik)) ITEM_DB[ik] = ib[ik]; }
  })();

  var MANUAL_STAT_NAMES = ["공증", "피증", "연피", "강피", "치확", "치피", "추확", "브익브레이크"];
  var MANUAL_STAT_ALIAS = { "연피": "연타피해", "강피": "강타피해" };

  var SUPPORTED_JOBS = ["화법", "암흑", "힐러", "검술", "궁수", "사제", "악사", "도적", "전사", "듀블", "석궁", "댄서", "댄서다수", "대검", "미선택"];
  var UNSUPPORTED_JOB_NOTE = "기사/격투가/전격술사/장궁병/빙결술사/수도사/음유시인은 아직 지원하지 않습니다(근거 데이터 부족).";

  var STAT_TOKEN_MAP = { "연": "연타강화", "강": "강타강화", "치": "치명타", "추": "추가타", "스": "스킬위력" };

  var CONST = {
    인챈공증: 6.8,
    헬리오도트피증: 5.4,
    힐러버프피증: 20,
    밤축공증보너스: 15,
    콤보강화값: 1800,
    콤보강화분모: 17500,
    브레이크기본값: 2500,
    브레이크분모: 5250,
    무방비브익보너스: 60,
    강화분모: 8500,
    추가타분모: 13000
  };

  function colHasNight(col) { return col === "밤축" || col === "브익밤축"; }
  function colHasBrik(col) { return col === "브익일반" || col === "브익밤축"; }
  var COLUMNS = ["일반", "밤축", "브익일반", "브익밤축"];

  // ---------------------------------------------------------------------
  // 입력 파싱
  // ---------------------------------------------------------------------
  /** 원형룬 이름 정규화 - 공백/"+"/"의 각인" 접미사 제거 (예: "계시+"→"계시", "황동 날개+"→"황동날개") */
  function normalizeRuneToken(tok) {
    var t = String(tok || "").replace(/\s+/g, "");
    t = t.replace(/^원형:/, "");
    t = t.replace(/의각인$/, "");
    if (t.charAt(t.length - 1) === "+") t = t.substring(0, t.length - 1);
    return t;
  }
  /** 토큰 → DB 키 찾기 (정확 → 단계숫자 → 원형룬 정규화 → 방어구 별칭 매핑) */
  function lookupItemToken(token) {
    var t = String(token);
    if (ITEM_DB.hasOwnProperty(t)) return { key: t, tier: 0 };
    var hasTier = false, tier = 0, base = t;
    var last = t.charAt(t.length - 1);
    if (t.length > 1 && (last === "0" || last === "1" || last === "2")) {
      base = t.substring(0, t.length - 1);
      tier = parseInt(last, 10);
      hasTier = true;
      if (ITEM_DB.hasOwnProperty(base)) return { key: base, tier: tier };
    }
    var normBase = normalizeRuneToken(base);
    if (normBase && ITEM_DB.hasOwnProperty(normBase)) return { key: normBase, tier: hasTier ? tier : 0 };
    if (normBase && RUNE_ALIASES.hasOwnProperty(normBase)) {
      var keys = RUNE_ALIASES[normBase] || [];
      for (var i = 0; i < keys.length; i++) {
        if (ITEM_DB.hasOwnProperty(keys[i])) {
          return { key: keys[i], tier: hasTier ? tier : 0, aliasFrom: normBase, aliasKeys: keys };
        }
      }
    }
    return null;
  }
  function stripTierDigit(norm) {
    var last = norm.charAt(norm.length - 1);
    if (norm.length > 1 && (last === "0" || last === "1" || last === "2")) return norm.substring(0, norm.length - 1);
    return norm;
  }

  function parseInput(args) {
    var rest = [];
    for (var a = 0; a < args.length; a++) rest.push(String(args[a]));

    var job = "미선택";
    if (rest.length && SUPPORTED_JOBS.indexOf(rest[0]) !== -1) {
      job = rest[0];
      rest = rest.slice(1);
    }

    var baseStats = { 연타강화: 0, 강타강화: 0, 치명타: 0, 추가타: 0, 스킬위력: 0 };
    var includedNames = [];
    var excludedTokens = [];
    var manualInputs = [];
    var selectedItems = [];
    var aliasNotes = [];
    var reviewTokens = [];
    var accTokens = [];

    for (var i = 0; i < rest.length; i++) {
      var token = rest[i];
      if (!token) continue;

      var statMatch = token.match(/^(연|강|치|추|스)(\d+(\.\d+)?)$/);
      if (statMatch) {
        baseStats[STAT_TOKEN_MAP[statMatch[1]]] = parseFloat(statMatch[2]);
        continue;
      }

      var manualMatch = token.match(/^(상시|밤축|브익)([가-힣]+)(-?\d+(\.\d+)?)$/);
      if (manualMatch && MANUAL_STAT_NAMES.indexOf(manualMatch[2]) !== -1) {
        var statName = MANUAL_STAT_ALIAS[manualMatch[2]] || manualMatch[2];
        manualInputs.push({ scope: manualMatch[1], stat: statName, value: parseFloat(manualMatch[3]) });
        includedNames.push(token);
        continue;
      }

      var found = lookupItemToken(token);
      if (found) {
        selectedItems.push({ key: found.key, tier: found.tier, data: ITEM_DB[found.key], raw: token });
        includedNames.push(token);
        if (found.aliasFrom) {
          var alt = [];
          for (var ak = 0; ak < found.aliasKeys.length; ak++) alt.push(found.aliasKeys[ak]);
          aliasNotes.push("ℹ️ 원형룬 " + token + " → " + found.key + " 적용 (" + alt.join(" / ") + " 중 선택)");
        }
        continue;
      }

      var normTok = normalizeRuneToken(token);
      var normReview = RUNES_REVIEW.hasOwnProperty(normTok) ? normTok : stripTierDigit(normTok);
      if (RUNES_REVIEW.hasOwnProperty(normReview)) {
        reviewTokens.push({ name: token, reason: RUNES_REVIEW[normReview] });
        excludedTokens.push(token);
        continue;
      }
      var normAcc = EXCLUDED_ACC_RUNES.hasOwnProperty(normTok) ? normTok : stripTierDigit(normTok);
      if (EXCLUDED_ACC_RUNES.hasOwnProperty(normAcc)) {
        accTokens.push({ name: token, job: EXCLUDED_ACC_RUNES[normAcc] });
        excludedTokens.push(token);
        continue;
      }

      excludedTokens.push(token);
    }

    return {
      job: job, baseStats: baseStats, selectedItems: selectedItems,
      manualInputs: manualInputs, includedNames: includedNames, excludedTokens: excludedTokens,
      aliasNotes: aliasNotes, reviewTokens: reviewTokens, accTokens: accTokens
    };
  }

  function tierValue(arr, tier) {
    if (!arr || !arr.length) return 0;
    var idx = tier < arr.length ? tier : arr.length - 1;
    return Number(arr[idx]) || 0;
  }

  // ---------------------------------------------------------------------
  // 컬럼별 스탯 합산 + 계산
  // ---------------------------------------------------------------------
  function aggregate(parsed, col) {
    var totals = {};
    function add(stat, value) { totals[stat] = (totals[stat] || 0) + value; }

    for (var i = 0; i < parsed.selectedItems.length; i++) {
      var it = parsed.selectedItems[i];
      var d = it.data;
      if (d.상시) { for (var s1 in d.상시) { if (d.상시.hasOwnProperty(s1)) add(s1, tierValue(d.상시[s1], it.tier)); } }
      if (colHasNight(col) && d.밤축) { for (var s2 in d.밤축) { if (d.밤축.hasOwnProperty(s2)) add(s2, tierValue(d.밤축[s2], it.tier)); } }
      if (colHasBrik(col) && d.브익) { for (var s3 in d.브익) { if (d.브익.hasOwnProperty(s3)) add(s3, tierValue(d.브익[s3], it.tier)); } }
    }

    for (var m = 0; m < parsed.manualInputs.length; m++) {
      var mi = parsed.manualInputs[m];
      if (mi.scope === "상시") add(mi.stat, mi.value);
      else if (mi.scope === "밤축" && colHasNight(col)) add(mi.stat, mi.value);
      else if (mi.scope === "브익" && colHasBrik(col)) add(mi.stat, mi.value);
    }

    var passive = (JOB_PASSIVES[parsed.job] && JOB_PASSIVES[parsed.job].stats) || {};
    for (var p in passive) { if (passive.hasOwnProperty(p)) add(p, passive[p]); }

    return totals;
  }

  function computeColumn(parsed, col) {
    var t = aggregate(parsed, col);
    var s = parsed.baseStats;

    var 공증 = (t.공증 || 0) + CONST.인챈공증 + (colHasNight(col) ? CONST.밤축공증보너스 : 0);

    var 스킬피증합 = t.스킬피증 || 0;
    var 피증기본 = ((1 + s.스킬위력 / CONST.강화분모) * (1 + 스킬피증합 / 100) - 1) * 100;
    var 피증 = 피증기본 + (t.피증 || 0) + CONST.헬리오도트피증 + CONST.힐러버프피증;

    var 치확 = Math.min(100, (0.5 - 1 / (2 + s.치명타 / 1000)) * 100 + (t.치확 || 0));
    var 치피 = t.치피 || 0;
    var 치명타배율 = (1.4 + s.치명타 / 5000) * (1 + 치피 / 100);
    var 치댓값 = 1 + (치확 / 100) * (치명타배율 - 1);

    var 추확 = Math.min(100, ((1 + s.추가타 / CONST.추가타분모) * (1 + (t.추확 || 0) / 100) - 1) * 100);
    var 추가대미지1 = t.추가타시추가대미지 || 0;
    var 추가대미지2 = t.공격시추가대미지 || 0;
    var 추댓값 = 1 + (추확 / 100) * (1 + 추가대미지1 / 100) + 추가대미지2 / 100;

    var 연타배율 = ((1 + s.연타강화 / CONST.강화분모) * (1 + (t.연타피해 || 0) / 100) - 1) * 100;
    var 강타배율 = ((1 + s.강타강화 / CONST.강화분모) * (1 + (t.강타피해 || 0) / 100) - 1) * 100;
    var 강화류배율 = 1 + 연타배율 / 100 + 강타배율 / 100 + CONST.콤보강화값 / CONST.콤보강화분모;

    var 무방비배율 = 1;
    if (colHasBrik(col)) {
      var 브레이크값 = CONST.브레이크기본값 + (t.브익브레이크 || 0);
      무방비배율 = (1 + 브레이크값 / CONST.브레이크분모) * (1 + (t.무방비피해 || 0) / 100) + CONST.무방비브익보너스 / 100;
    }

    var 이속증가 = t.이속증가 || 0;
    var 상시최종 = t.상시최종대미지증가 || 0;
    var 특수최종 = 0; // 현재 보유 데이터엔 이 항목을 주는 아이템이 없음(생기면 추가)

    var 총기댓값 = (1 + 공증 / 100) * (1 + 피증 / 100) * 치댓값 * 추댓값 * 강화류배율 * 무방비배율 * (1 + 상시최종 / 100) * (1 + 특수최종 / 100);

    return {
      공증: 공증, 피증: 피증, 치확: 치확, 치피: 치피, 치명타배율: 치명타배율, 치댓값: 치댓값,
      추확: 추확, 추가대미지1: 추가대미지1, 추가대미지2: 추가대미지2, 추댓값: 추댓값,
      연타배율: 연타배율, 강타배율: 강타배율, 강화류배율: 강화류배율,
      무방비배율: 무방비배율, 이속증가: 이속증가, 상시최종: 상시최종, 특수최종: 특수최종,
      총기댓값: 총기댓값
    };
  }

  // ---------------------------------------------------------------------
  // 출력 포맷
  // ---------------------------------------------------------------------
  function pct(n, decimals) { return (isFinite(n) ? n.toFixed(decimals) : "0") + "%"; }
  function pctBig(n) { return Math.round(n * 100) + "%"; } // 배율값(1.523 등)을 "152300%"가 아니라 % 표기로

  function fourCol(results, field, fmt, sep) {
    var parts = [];
    for (var i = 0; i < COLUMNS.length; i++) parts.push(fmt(results[COLUMNS[i]][field]));
    return parts.join(sep || " . ");
  }

  function itemOptionLine(item) {
    var d = item.data;
    var parts = [];
    function statsText(scope) {
      var obj = d[scope];
      if (!obj) return null;
      var out = [];
      for (var k in obj) { if (obj.hasOwnProperty(k)) out.push(k + " " + tierValue(obj[k], item.tier) + "%"); }
      return out.length ? out.join(", ") : null;
    }
    var s상시 = statsText("상시");
    if (s상시) parts.push(s상시);
    var s밤축 = statsText("밤축");
    if (s밤축) parts.push("(밤축) " + s밤축);
    var s브익 = statsText("브익");
    if (s브익) parts.push("(브익) " + s브익);
    return item.raw + " : " + (parts.length ? parts.join(" / ") : "(수치 없음)");
  }

  function buildResult(chat) {
    var parsed = parseInput(chat.args);
    var results = {};
    for (var c = 0; c < COLUMNS.length; c++) results[COLUMNS[c]] = computeColumn(parsed, COLUMNS[c]);

    var authorName = (chat.author && chat.author.name) ? String(chat.author.name) : "익명";
    var passive = JOB_PASSIVES[parsed.job];
    var lines = [];

    lines.push(F.emoji.calc + " " + authorName + " 님의 배율 계산 결과");
    lines.push("");
    lines.push("🎭 클래스 : [" + parsed.job + "] " + ((passive && passive.raw) ? passive.raw : "패시브 없음"));
    var statParts = [];
    for (var stKey in STAT_TOKEN_MAP) { if (STAT_TOKEN_MAP.hasOwnProperty(stKey)) statParts.push(stKey + parsed.baseStats[STAT_TOKEN_MAP[stKey]]); }
    lines.push("📈 스탯 : " + statParts.join(" "));
    lines.push("✅ 계산포함룬: " + (parsed.includedNames.length ? parsed.includedNames.join(", ") : "없음"));
    lines.push("❌ 미포함룬: " + (parsed.excludedTokens.length ? parsed.excludedTokens.join(", ") : "없음"));
    if (parsed.reviewTokens.length) {
      lines.push("⏳ 확인 중(계산 미반영):");
      for (var rv = 0; rv < parsed.reviewTokens.length; rv++) lines.push("    • " + parsed.reviewTokens[rv].name + " — " + parsed.reviewTokens[rv].reason);
    }
    if (parsed.accTokens.length) {
      var accNames = [];
      for (var ac = 0; ac < parsed.accTokens.length; ac++) accNames.push(parsed.accTokens[ac].name + "(" + parsed.accTokens[ac].job + ")");
      lines.push("💍 스킬 교체형 신규 장신구 룬(계산 제외): " + accNames.join(", "));
    }
    for (var an = 0; an < parsed.aliasNotes.length; an++) lines.push(parsed.aliasNotes[an]);
    lines.push("    • 룬명에 공백을 넣으면 포함이 안됩니다(원형룬 +/공백 제거는 자동 인식).");
    lines.push("    • 입력가능 룬/버프/템 목록: !배율입력정보, !배율가이드");

    lines.push("");
    lines.push("🧾 결과 요약 (일반 / 밤축 / 브익일반 / 브익밤축)");
    lines.push("  💥 치확 : " + fourCol(results, "치확", function (v) { return v.toFixed(2) + "%"; }));
    lines.push("  ❄️ 추확 : " + fourCol(results, "추확", function (v) { return v.toFixed(2) + "%"; }));
    lines.push("  ⚔️ 총 기댓값 : " + fourCol(results, "총기댓값", function (v) { return Math.round(v * 100) + "%"; }));

    lines.push("‼️ 치확, 추확 100% 넘을 경우 100%로 계산됩니다.");
    lines.push("    직피, 지피, 스킬계수강화, 정밀 최종대미지(L항)는 고려되지 않은 근사치입니다.");
    lines.push("    브익브레이크는 내 브레이크 스탯에서 " + CONST.브레이크기본값 + " 뺀 만큼을 \"브익브레이크\" 수동입력에 넣어야 합니다.");

    var noteLines = [];
    for (var n = 0; n < parsed.selectedItems.length; n++) {
      var it = parsed.selectedItems[n];
      if (it.data.note) noteLines.push("• " + it.key + ": " + it.data.note);
    }
    if (noteLines.length) {
      lines.push("");
      lines.push("⚠️ 특이사항");
      for (var nl = 0; nl < noteLines.length; nl++) lines.push(" " + noteLines[nl]);
    }

    lines.push("------------------------------");
    lines.push("⚙️ 세부정보 (일반 / 밤축 / 브익일반 / 브익밤축)");
    if (parsed.selectedItems.length) {
      lines.push("반영한 룬 옵션 정보");
      for (var oi = 0; oi < parsed.selectedItems.length; oi++) lines.push(itemOptionLine(parsed.selectedItems[oi]));
    }
    lines.push("공증 수치 : " + fourCol(results, "공증", function (v) { return v.toFixed(2) + "%"; }));
    lines.push("(공증수치 계산식 : 룬공증%+클래스패시브공증%+인챈" + CONST.인챈공증 + "%" + " + 밤축시 " + CONST.밤축공증보너스 + "%)");
    lines.push("피증 수치 : " + fourCol(results, "피증", function (v) { return v.toFixed(2) + "%"; }));
    lines.push("(피증수치 계산식 : (1+스위/" + CONST.강화분모 + ")*(1+스킬피증%)-1+룬피증%+클래스패시브피증%+헬리" + CONST.헬리오도트피증 + "%+힐러" + CONST.힐러버프피증 + "%)");
    lines.push("치명타 확률 : " + fourCol(results, "치확", function (v) { return v.toFixed(1) + "%"; }));
    lines.push("치명타 배율 : " + fourCol(results, "치명타배율", function (v) { return Math.round(v * 100) + "%"; }));
    lines.push("치명타 기댓값 : " + fourCol(results, "치댓값", function (v) { return Math.round(v * 100) + "%"; }));
    lines.push("추가타 확률(A) : " + fourCol(results, "추확", function (v) { return v.toFixed(1) + "%"; }));
    lines.push("추가 대미지1(B) : " + fourCol(results, "추가대미지1", function (v) { return Math.round(v) + "%"; }));
    lines.push("추가 대미지2(C) : " + fourCol(results, "추가대미지2", function (v) { return Math.round(v) + "%"; }));
    lines.push("추가타 기댓값 : " + fourCol(results, "추댓값", function (v) { return Math.round(v * 100) + "%"; }));
    lines.push("(기댓값 계산식 : 1+A*(1+B)+C)");
    lines.push("연타 배율(A) : " + fourCol(results, "연타배율", function (v) { return Math.round(v) + "%"; }));
    lines.push("강타 배율(B) : " + fourCol(results, "강타배율", function (v) { return Math.round(v) + "%"; }));
    lines.push("강화류 배율 : " + fourCol(results, "강화류배율", function (v) { return Math.round(v * 100) + "%"; }));
    lines.push("(배율 계산식 : 1+A+B+" + CONST.콤보강화값 + "(콤강)/" + CONST.콤보강화분모 + ")");
    lines.push("무방비 배율 : " + fourCol(results, "무방비배율", function (v) { return Math.round(v * 100) + "%"; }));
    lines.push("(무방비 계산식 : (1+" + CONST.브레이크기본값 + "(브레이크)/" + CONST.브레이크분모 + ")*(1+무방비피해%)+" + CONST.무방비브익보너스 + "% , 브레이크스탯 수동입력 시 " + CONST.브레이크기본값 + "+수동입력값)");
    lines.push("이속 증가 : " + fourCol(results, "이속증가", function (v) { return Math.round(v) + "%"; }));
    lines.push("상시최종대미지증가 : " + fourCol(results, "상시최종", function (v) { return v.toFixed(2) + "%"; }));
    lines.push("특수최종대미지증가 : " + fourCol(results, "특수최종", function (v) { return v.toFixed(2) + "%"; }));
    lines.push("총 기댓값 : " + fourCol(results, "총기댓값", function (v) { return Math.round(v * 100) + "%"; }, " / "));
    lines.push("계산식 : 공*피*치댓값*추댓값*강화류배율*무방비*상시최종대미지증가*특수최종대미지증가");

    return lines.join("\n");
  }

  function multiplierExecute(chat) {
    if (!chat.args || chat.args.length === 0) {
      chat.reply(F.usageBlock([
        "!배율 [직업] [연N 강N 치N 추N 스N] [룬/버프이름...]",
        "예) !배율 검술 연7061 강3806 치9236 추2888 스3332 타오르는영광 해방 잠들지않는불반",
        "직업 목록: " + SUPPORTED_JOBS.join(", "),
        UNSUPPORTED_JOB_NOTE,
        "자세한 건 !배율가이드, 입력 가능한 룬/버프 전체 목록은 !배율입력정보"
      ]));
      return;
    }
    chat.reply(buildResult(chat));
  }

  function guideExecute(chat) {
    var lines = [
      "📋 배율 계산기 사용법",
      "",
      "!배율 [직업] [스탯...] [룬/버프이름...]",
      "",
      F.emoji.warn + " 스탯 입력",
      "  연[숫자] = 연타강화, 강[숫자] = 강타강화, 치[숫자] = 치명타, 추[숫자] = 추가타, 스[숫자] = 스킬위력",
      "  예) 연7061 강3806 치9236 추2888 스3332",
      "",
      F.emoji.warn + " 룬/버프/아이템 입력",
      "  이름을 공백 없이 그대로 입력합니다. 룬은 이름 끝에 0/1/2를 붙이면 해당 단계(1강/2강/3강 등) 수치를 씁니다(생략하면 0단계).",
      "  예) 죽음1, 해방, 타오르는영광궁반",
      "  시즌3: 원형룬은 +/공백을 자동으로 떼고 인식해요(예: 계시+ → 계시). 방어구 변형 룬은 금간봉인원/금간봉인투 처럼 원·투·반·풀까지 적어주세요(이름만 쓰면 기본값 기준).",
      "  시즌3 고대룬 중 공개 수치가 명확한 것만 반영했고, 발동·조건·소환형·미수록은 입력하면 '확인 중'으로 안내해요. 스킬 교체형 신규 장신구 21종은 계산 제외예요.",
      "  전체 목록은 !배율입력정보 참고",
      "",
      F.emoji.warn + " 수동 스탯 입력",
      "  (상시|밤축|브익)(스탯명)(수치) 형식. 지원 스탯명: " + MANUAL_STAT_NAMES.join(", "),
      "  예) 상시공증10, 밤축피증5, 브익치확15, 브익브레이크1300(브레이크 스탯이 " + CONST.브레이크기본값 + "보다 많은 만큼)",
      "",
      F.emoji.warn + " 지원 직업",
      "  " + SUPPORTED_JOBS.join(", "),
      "  " + UNSUPPORTED_JOB_NOTE,
      "",
      F.emoji.warn + " 결과는 일반 / 밤축(밤의 축복) / 브익일반(브레이크+무방비) / 브익밤축 4가지 상황을 동시에 보여줍니다."
    ];
    chat.reply(lines.join("\n"));
  }

  function inputInfoExecute(chat) {
    var blocks = [];

    var jobBlockLines = ["🎭 직업 패시브"];
    for (var j = 0; j < SUPPORTED_JOBS.length; j++) {
      var jk = SUPPORTED_JOBS[j];
      var jp = JOB_PASSIVES[jk];
      jobBlockLines.push(jk + " : " + ((jp && jp.raw) ? jp.raw : "패시브 없음"));
    }
    jobBlockLines.push(UNSUPPORTED_JOB_NOTE);
    blocks.push(jobBlockLines.join("\n"));

    var itemNames = [];
    for (var key in ITEM_DB) { if (ITEM_DB.hasOwnProperty(key)) itemNames.push(key); }
    itemNames.sort();
    var itemBlockLines = ["🔮 룬/버프/아이템 목록 (" + itemNames.length + "개, 끝에 0/1/2 붙이면 단계 선택)"];
    for (var it = 0; it < itemNames.length; it++) itemBlockLines.push("• " + itemNames[it]);
    blocks.push(itemBlockLines.join("\n"));

    blocks.push("✍️ 수동 스탯 입력: (상시|밤축|브익)(스탯명)(수치) - 지원 스탯명: " + MANUAL_STAT_NAMES.join(", "));

    var chunks = F.chunkLines(blocks, 1500);
    for (var c = 0; c < chunks.length; c++) {
      chat.reply(chunks[c].join("\n\n"));
    }
  }

  GoombaBot.registerCommand("배율", {
    category: "정보", summary: "직업/스탯/룬으로 딜 기댓값(배율) 계산 (실험적 기능)",
    usage: ["!배율 검술 연7061 강3806 치9236 추2888 스3332 타오르는영광 해방"],
    detail: {
      title: F.emoji.calc + " 배율 계산기",
      examples: ["!배율 검술 연7061 강3806 치9236 추2888 스3332 타오르는영광 해방"],
      features: [
        "직업/스탯/룬·버프 이름을 입력하면 일반/밤축/브익일반/브익밤축 4가지 상황의 딜 기댓값을 계산합니다",
        "!배율가이드 - 입력 방법 자세히 안내",
        "!배율입력정보 - 입력 가능한 직업/룬/버프 전체 목록"
      ]
    },
    execute: multiplierExecute
  });

  GoombaBot.registerCommand("배율가이드", {
    category: "정보", summary: "!배율 사용법 안내",
    usage: ["!배율가이드"],
    detail: { title: F.emoji.calc + " 배율 계산기 가이드", examples: ["!배율가이드"], features: ["!배율 입력 형식(스탯/룬/수동입력)을 자세히 안내합니다"] },
    execute: guideExecute
  });

  GoombaBot.registerCommand("배율입력정보", {
    category: "정보", summary: "!배율에 입력 가능한 직업/룬/버프 전체 목록",
    usage: ["!배율입력정보"],
    detail: { title: F.emoji.calc + " 배율 입력 정보", examples: ["!배율입력정보"], features: ["직업 패시브 목록과 룬/버프/아이템 전체 목록을 보여줍니다"] },
    execute: inputInfoExecute
  });

  // 테스트/디버깅용 - main.js.b64 밖에서(mock_test.js) 계산 로직만 직접 검증할 때 사용
  GoombaBot._multiplierInternal = { parseInput: parseInput, computeColumn: computeColumn, aggregate: aggregate };
})();

module.exports = { GoombaBot: GoombaBot };

},{"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/multiplier-items-buffs.json":34,"../data/multiplier-job-passives.json":35,"../data/multiplier-runes.json":36}],11:[function(require,module,exports){

/**
 * commands/officialnews.js
 * ---------------------------
 * 마비노기 모바일 "공식" 홈페이지(mabimobi.life와는 다른, Nexon 공식 운영 사이트)의
 * 공지/이벤트/업데이트를 주기적으로 확인해서 자동으로 카카오톡 방에 알려주는 기능.
 *
 * ⚠️ RSS/공개 API 확인 결과 - 없음. 대신 공지/이벤트/업데이트 목록 페이지 자체가
 * 서버에서 완성된 형태로 내려오는 걸 확인해서(JS 렌더링 아님), Worker가 그 페이지를
 * 대신 가져와 글목록(id/제목/링크)만 정규식으로 뽑아 깨끗한 JSON으로 돌려준다.
 * ⚠️ 이 파싱은 실제 raw HTML을 직접 보지 못한 채로 "링크 태그는 이렇게 생겼을
 * 것이다"라는 가장 안전한 가정만으로 짠 것 - 배포 후 !진단으로 실제 추출 결과를
 * 확인해서 다듬어야 할 수 있다(mabimobi.life 필드명 확인 때와 같은 방식).
 *
 * ⚠️ 핵심 발견 - 점검 공지는 "새 글"이 아니라 "같은 글의 제목을 나중에 수정"하는
 * 방식으로 운영됨(예: "7/16 정기점검 안내(06:00~13:00)" → 나중에 "(완료) 7/16
 * 정기점검 안내(06:00~13:00)"로 제목만 바뀜). 그래서 "새 글 감지"뿐 아니라 이미
 * 알림을 보낸 글의 제목이 나중에 바뀌었는지도 계속 대조해야 점검 종료/연장을 잡을
 * 수 있다.
 *
 * ⚠️ "패치노트 AI 자동요약"은 굼바봇 코드 자체가 정적 JS라 실행 중에 AI를 호출할
 * 방법이 없어서(별도 AI API 연동 필요, 미확정) 이번엔 넣지 않았다. 대신 !패치로
 * 최신 업데이트 글 목록(제목+링크)만 확실하게 보여준다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");

GoombaBot.provider = GoombaBot.provider || {};

(function () {
  var E = GoombaBotConfig.endpoints;

  /**
   * ⚠️ 2026-12-30-s3-v2 - 공식 소식을 relay의 /main/articles 하나로 바꿨다.
   * (/nexon-official-notice/events/update 3경로는 Worker 파싱 셀렉터가 깨져 항상 0건이었다)
   * /main/articles는 base64 래핑 없이 JSON 배열 48건을 그대로 돌려준다:
   *   [{id, created, category: "notice"|"event"|"update"|"devnote", title, url, ...}, ...]
   * 쿼리 파라미터는 무시되므로 봇에서 category로 걸러 쓴다.
   * (!패치에는 update만 — devnote(CM노트)는 넣지 않는다)
   */
  var CATEGORY_CACHE_KEY = { notice: "official_notice_list", event: "official_events_list", update: "official_update_list" };

  function fetchMainArticles() {
    var raw = GoombaBot.http.getJson(E.mainArticles);
    var arr = GoombaBot.http.toArray(raw);
    return arr || [];
  }

  function filterByCategory(all, category) {
    var items = [];
    for (var i = 0; i < all.length; i++) {
      if (all[i] && String(all[i].category) === category) items.push(all[i]);
    }
    // /main/articles는 최신순(id 내림차순)으로 오지만 방어적으로 한 번 더 정렬
    items.sort(function (a, b) { return Number(b.id) - Number(a.id); });
    return items;
  }

  function fetchNewsList(category, cacheKey) {
    // 빈 배열([])은 캐시로 인정하지 않는다 - 일시적으로 0건이 나온 경우 10분 동안 가리지 않게
    var cached = GoombaBot.storage.read(cacheKey, GoombaBotConfig.cacheTtlMs.notice);
    if (cached && cached.length > 0) return cached;
    try {
      var items = filterByCategory(fetchMainArticles(), category);
      if (items.length > 0) GoombaBot.storage.write(cacheKey, items);
      return items.length ? items : (GoombaBot.storage.readStale(cacheKey) || []);
    } catch (e) {
      GoombaBot.log("공식 소식 조회 실패(" + category + "): " + e);
      return GoombaBot.storage.readStale(cacheKey) || [];
    }
  }

  // ⚠️ 모니터 전용 - 캐시 TTL(10분)이 모니터 주기(5분)보다 길어서 모니터는 항상 최신으로
  // 직접 가져온다. 빈 배열이면 캐시를 덮어쓰지 않는다.
  function fetchNewsListFresh(category, cacheKey) {
    try {
      var items = filterByCategory(fetchMainArticles(), category);
      if (items.length > 0) GoombaBot.storage.write(cacheKey, items);
      return items;
    } catch (e) {
      GoombaBot.log("공식 소식 조회 실패(모니터, " + category + "): " + e);
      return [];
    }
  }

  function getOfficialNotices() { return fetchNewsList("notice", CATEGORY_CACHE_KEY.notice); }
  function getOfficialEvents() { return fetchNewsList("event", CATEGORY_CACHE_KEY.event); }
  function getOfficialUpdates() { return fetchNewsList("update", CATEGORY_CACHE_KEY.update); }

  function getOfficialNoticesFresh() { return fetchNewsListFresh("notice", CATEGORY_CACHE_KEY.notice); }
  function getOfficialEventsFresh() { return fetchNewsListFresh("event", CATEGORY_CACHE_KEY.event); }
  function getOfficialUpdatesFresh() { return fetchNewsListFresh("update", CATEGORY_CACHE_KEY.update); }

  GoombaBot.provider.getOfficialNotices = getOfficialNotices;
  GoombaBot.provider.getOfficialEvents = getOfficialEvents;
  GoombaBot.provider.getOfficialUpdates = getOfficialUpdates;
  GoombaBot.provider.getOfficialNoticesFresh = getOfficialNoticesFresh;
  GoombaBot.provider.getOfficialEventsFresh = getOfficialEventsFresh;
  GoombaBot.provider.getOfficialUpdatesFresh = getOfficialUpdatesFresh;
})();

(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;

  // ---- 제목 텍스트만으로 분류(별도 태그 필드에 의존하지 않음 - 요청: 오탐 최소화를
  // 위해 내용 분석 필요, 지금은 제목에 이미 종류/시간이 다 들어있어서 이걸로 충분함) ----
  function isMaintenanceTitle(title) { return /정기\s*점검|임시\s*점검|긴급\s*점검|점검\s*안내/.test(title); }
  function isEmergencyTitle(title) { return /긴급\s*점검|임시\s*점검/.test(title); }
  function isDoneTitle(title) { return /^\s*(\(완료\)|완료\s)/.test(title); }
  function extractTimeRange(title) {
    var m = title.match(/(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return m[1] + ":" + m[2] + " ~ " + m[3] + ":" + m[4];
  }
  /** 연장 감지는 전체 시간대 문자열이 아니라 "종료 시각"만 비교한다(요청 반영) -
   * 시작시각은 그대로고 종료시각만 늘어나는 게 "연장"의 정확한 의미이기 때문. */
  function extractEndTime(title) {
    var m = title.match(/(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return m[3] + ":" + m[4];
  }
  /** 공지 하나의 상태를 "일반"/"점검시작"/"점검종료" 중 하나로 판정한다(요청 반영 -
   * id+제목뿐 아니라 상태값 자체를 저장해서 비교에 쓴다). */
  function computeStatus(title) {
    if (!isMaintenanceTitle(title)) return "일반";
    return isDoneTitle(title) ? "점검종료" : "점검시작";
  }

  // ---- 방별 설정 저장 (기본값: 전부 꺼짐 - 기존 방에 갑자기 스팸처럼 안 오도록) ----
  // ⚠️ 2026-12-30-s3-v2 - 수아 님 요청("공지는 자동으로 뜨게할수는 없나??")으로 기본값 변경:
  //   설정을 한 번도 안 바꾼 방은 GoombaBotConfig.alertRooms(길드방)이면 기본 켜짐으로 본다.
  //   (!공지 끄기 처럼 명시적으로 저장한 값이 있으면 그 값을 따른다)
  var SETTINGS_KEY = "official_news_room_settings";
  function getAllRoomSettings() { return GoombaBot.storage.readStale(SETTINGS_KEY) || {}; }
  function defaultOnForRoom(room) {
    var alertRooms = GoombaBotConfig.alertRooms || [];
    for (var i = 0; i < alertRooms.length; i++) { if (String(alertRooms[i]) === String(room)) return true; }
    return false;
  }
  function getRoomSetting(room, key) {
    var all = getAllRoomSettings();
    if (all[room] && all[room][key] !== undefined) return !!all[room][key];
    return defaultOnForRoom(room);
  }
  function setRoomSetting(room, key, value) {
    var all = getAllRoomSettings();
    if (!all[room]) all[room] = {}; // 다른 키는 저장하지 않는다 — 안 바꾼 알림은 기본값(길드방=켜짐)을 따르게
    all[room][key] = value;
    GoombaBot.storage.write(SETTINGS_KEY, all);
  }
  function roomsWanting(key) {
    var all = getAllRoomSettings();
    var rooms = [];
    var seen = {};
    for (var room in all) {
      if (all.hasOwnProperty(room) && all[room][key] === true) { rooms.push(room); seen[room] = true; }
    }
    var alertRooms = GoombaBotConfig.alertRooms || [];
    for (var a = 0; a < alertRooms.length; a++) {
      var ar = String(alertRooms[a]);
      if (seen[ar]) continue;
      if (all[ar] && all[ar][key] !== undefined) { if (all[ar][key]) { rooms.push(ar); seen[ar] = true; } continue; }
      rooms.push(ar); seen[ar] = true;
    }
    return rooms;
  }

  GoombaBot.officialNews = {
    isMaintenanceTitle: isMaintenanceTitle, isEmergencyTitle: isEmergencyTitle,
    isDoneTitle: isDoneTitle, extractTimeRange: extractTimeRange, extractEndTime: extractEndTime,
    computeStatus: computeStatus,
    getRoomSetting: getRoomSetting, setRoomSetting: setRoomSetting, roomsWanting: roomsWanting
  };

  // ---- 토글은 기존 "!공지"/"!점검" 명령어의 서브커맨드로 추가한다(!이벤트는 신규라
  // 별도 명령어로 만든다) - 절대 같은 이름으로 새 명령어를 등록하지 않는다(기존 기능이
  // 덮어써져서 사라지는 걸 방지). commands/maintenance.js에서 이 함수들을 불러서 쓴다.
  GoombaBot.officialNews.handleToggleSub = function (chat, key, label) {
    var sub = String(chat.args[0] || "");
    if (sub === "켜기") { setRoomSetting(chat.room.name, key, true); chat.reply(F.emoji.ok + " 이 방에서 공식 " + label + " 자동알림을 켰어요."); return true; }
    if (sub === "끄기") { setRoomSetting(chat.room.name, key, false); chat.reply(F.emoji.ok + " 이 방에서 공식 " + label + " 자동알림을 껐어요."); return true; }
    if (sub === "상태") {
      var on = getRoomSetting(chat.room.name, key);
      var cmd = key === "점검" ? "점검" : (key === "이벤트" ? "이벤트" : "공지");
      chat.reply(F.emoji.ok + " 이 방의 공식 " + label + " 자동알림: " + (on ? "켜짐 🟢" : "꺼짐 ⚪") + "\n켜기: !" + cmd + " 켜기 · 끄기: !" + cmd + " 끄기");
      return true;
    }
    return false; // 켜기/끄기/상태가 아니면 처리 안 함 - 호출부(기존 명령어)가 원래 하던 동작을 마저 하면 됨
  };

  // ---- "!공지 테스트" / "!점검 테스트" - 실제 공지가 올라올 때까지 안 기다리고
  // 실제 발송 형식 그대로 미리 볼 수 있게 하는 미리보기(요청 반영). **실제 API에서
  // 가져온 최신 데이터를 그대로 사용한다**(예전엔 하드코딩된 문구였는데, 실제 데이터로
  // 확인하고 싶다는 요청을 받아서 수정함) - seenMap/저장된 상태는 안 건드리고, 그
  // 자리에서 chat.reply로만 보여준다(실제 방 브로드캐스트 아님).
  GoombaBot.officialNews.handleTestSub = function (chat, key) {
    if (String(chat.args[0]) !== "테스트") return false;

    var notices = GoombaBot.provider.getOfficialNotices();
    if (notices.length === 0) {
      chat.reply(F.emoji.warn + " 공식 공지를 못 불러오고 있어요. 관리자에게 알려 주세요");
      return true;
    }

    if (key === "공지") {
      var latest = notices[0];
      chat.reply([
        "\uD83D\uDEA8 새 공지사항 발견! (테스트 미리보기)", "",
        "\uD83D\uDCDD " + latest.title, "",
        "\uD83D\uDD17 " + latest.url
      ].join("\n"));
      return true;
    }
    if (key === "점검") {
      var maint = null;
      for (var i = 0; i < notices.length; i++) { if (isMaintenanceTitle(notices[i].title)) { maint = notices[i]; break; } }
      if (!maint) { chat.reply(F.emoji.warn + " 지금 목록에 점검 관련 공지가 없어서 테스트 미리보기를 만들 수 없어요."); return true; }
      var range = extractTimeRange(maint.title);
      var lines = [
        (isEmergencyTitle(maint.title) ? "\uD83D\uDEA8 긴급 점검" : "\uD83D\uDEA8 서버 점검 시작") + " (테스트 미리보기)",
        "", maint.title
      ];
      if (range) lines.push("", "\uD83D\uDD52 시간", range);
      lines.push("", maint.url);
      chat.reply(lines.join("\n"));
      return true;
    }
    return false;
  };

  // ---- !이벤트 (신규 명령어) ----
  GoombaBot.registerCommand("이벤트", {
    category: "공지", summary: "공식 홈페이지 최근 이벤트 목록 / 자동알림 켜기·끄기", usage: ["!이벤트", "!이벤트 켜기", "!이벤트 끄기"],
    detail: {
      title: "\uD83C\uDF89 이벤트", examples: ["!이벤트", "!이벤트 켜기"],
      features: ["최근 이벤트 5개를 보여줘요", "!이벤트 켜기/끄기로 이 방에서 새 이벤트 자동알림을 받을지 정할 수 있어요"]
    },
    execute: function (chat) {
      if (GoombaBot.officialNews.handleToggleSub(chat, "이벤트", "이벤트")) return;

      var items = P.getOfficialEvents();
      if (items.length === 0) { chat.reply(F.emoji.warn + " 이벤트 목록을 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }
      var lines = [];
      for (var i = 0; i < Math.min(items.length, 5); i++) lines.push("▸ " + items[i].title);
      chat.reply(F.box("\uD83C\uDF89 최근 이벤트", lines));
    }
  });

  // ---- !패치 (신규 명령어 - 최신 업데이트/패치노트 목록) ----
  GoombaBot.registerCommand("패치", {
    category: "공지", summary: "공식 홈페이지 최근 업데이트(패치노트) 목록 / 자동알림 켜기·끄기·상태", usage: ["!패치", "!패치 켜기", "!패치 끄기", "!패치 상태"],
    detail: {
      title: "\uD83D\uDCD6 패치노트", examples: ["!패치", "!패치 켜기", "!패치 상태"],
      features: ["최근 업데이트(패치노트) 5개의 제목과 링크를 보여줘요", "!패치 켜기/끄기/상태로 이 방의 공식 공지·업데이트 자동알림(새 글만)을 정할 수 있어요"]
    },
    execute: function (chat) {
      if (GoombaBot.officialNews.handleToggleSub(chat, "공지", "공지·업데이트")) return;
      var items = P.getOfficialUpdates();
      if (items.length === 0) { chat.reply(F.emoji.warn + " 업데이트 목록을 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }
      var lines = [];
      for (var i = 0; i < Math.min(items.length, 5); i++) {
        lines.push(items[i].title);
        lines.push(items[i].url);
        if (i < Math.min(items.length, 5) - 1) lines.push("");
      }
      chat.reply(F.box("\uD83D\uDCD6 최근 업데이트", lines));
    }
  });
})();

// ---- MONITOR: 5분마다 공지/점검/이벤트/업데이트 새 글·제목변경 감지 ----
(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;
  var N = GoombaBot.officialNews;

  var SEEN_KEY = "official_notice_seen"; // { id: { title, isDone } } - 최대 MAX_SEEN개까지만 보관
  var MAX_SEEN = 150;

  function getSeenMap() { return GoombaBot.storage.readStale(SEEN_KEY) || {}; }
  function saveSeenMap(map) {
    // 너무 오래된 항목까지 무한정 쌓이지 않도록, id가 큰(최신) 순으로 MAX_SEEN개만 남긴다
    var ids = [];
    for (var id in map) { if (map.hasOwnProperty(id)) ids.push(id); }
    if (ids.length > MAX_SEEN) {
      ids.sort(function (a, b) { return Number(b) - Number(a); });
      var trimmed = {};
      for (var i = 0; i < MAX_SEEN; i++) trimmed[ids[i]] = map[ids[i]];
      map = trimmed;
    }
    GoombaBot.storage.write(SEEN_KEY, map);
  }

  function broadcast(rooms, message) {
    for (var i = 0; i < rooms.length; i++) {
      try { GoombaBot.bot.send(rooms[i], message); } catch (e) { GoombaBot.log("공식 소식 알림 전송 실패(" + rooms[i] + "): " + e); }
    }
  }

  // ⚠️ 2026-12-31-s3-v2.3.2 - 한 회차에 새 글이 3건 이상 몰리면(미러 지연 등으로 밀린
  // 공지가 한꺼번에 도착) 1건씩 연달아 보내 도배가 되던 문제 → 요약 1건으로 묶어 발송한다.
  // 1~2건일 때는 기존 메시지 양식을 그대로 쓴다.
  var GROUP_THRESHOLD = 3;

  /** 여러 건을 헤더 + 번호/제목/링크 목록의 묶음 요약 메시지 1개로 만든다(카톡에서 읽기 좋게 간결하게) */
  function buildGroupedMessage(headerLine, items) {
    var lines = [headerLine, ""];
    for (var i = 0; i < items.length; i++) {
      if (i > 0) lines.push("");
      lines.push((i + 1) + ". " + items[i].title);
      lines.push("\uD83D\uDD17 " + items[i].url);
    }
    return lines.join("\n");
  }

  /**
   * 공지 목록 처리 - 새 글/점검 시작·긴급점검/점검 종료/점검 연장을 전부 여기서 판단한다.
   * ⚠️ 요청 반영 - 각 글마다 {제목, 상태(일반/점검시작/점검종료), 종료시각, 마지막확인시각}을
   * 전부 저장해서 비교한다(이전엔 제목+완료여부만 저장했음). 이 저장 자체가 Database에
   * 영구 보관되므로, Worker나 봇이 재시작돼도 "이미 알린 상태"는 그대로 남아있어 같은
   * 알림이 중복 발송되지 않는다(요청 2번 - 중복 알림 방지).
   */
  function processNoticeList(items, seenMap, nowTs) {
    var newGeneralNotices = []; // 이번 회차에 새로 잡힌 일반 공지(점검 제외) - 묶음 발송 판단용
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var prev = seenMap[item.id];
      var status = N.computeStatus(item.title);
      var endTime = N.extractEndTime(item.title);

      if (!prev) {
        // 신규 글
        if (status === "점검시작") {
          var timeRange = N.extractTimeRange(item.title);
          var isEmergency = N.isEmergencyTitle(item.title);
          var lines = [
            isEmergency ? "\uD83D\uDEA8 긴급 점검" : "\uD83D\uDEA8 서버 점검 시작",
            "",
            item.title
          ];
          if (timeRange) lines.push("", "\uD83D\uDD52 시간", timeRange);
          lines.push("", item.url);
          broadcast(N.roomsWanting("점검"), lines.join("\n"));
        } else if (status === "일반") {
          // ⚠️ 2026-12-31-s3-v2.3.2 - 바로 보내지 않고 모아 두었다가, 이번 회차에 3건 이상이면
          // 묶음 1건으로, 1~2건이면 기존 양식 그대로 보낸다. (점검 알림은 위에서 기존대로 즉시 별도 발송)
          newGeneralNotices.push(item);
        }
        // status === "점검종료"인 글이 "신규"로 잡히는 경우(예: 봇 다운 중에 시작→종료가
        // 한번에 지나간 경우)는 이미 지나간 점검이라 알림 없이 조용히 기록만 한다.
        seenMap[item.id] = { title: item.title, status: status, endTime: endTime, lastCheckedAt: nowTs };
        continue;
      }

      // 이미 본 글 - 제목이 그대로면 마지막 확인시각만 갱신하고 넘어간다(알림 없음)
      if (prev.title === item.title) { prev.lastCheckedAt = nowTs; continue; }

      // 제목이 바뀜 - 상태가 바뀐 경우와 종료시각만 바뀐 경우(연장)를 구분해서 딱 1번만 알린다
      if (prev.status !== "점검종료" && status === "점검종료") {
        broadcast(N.roomsWanting("점검"), [
          "\u2705 서버 점검 종료", "", "서버 접속 가능합니다.", "", "즐마하세요 \uD83C\uDF44"
        ].join("\n"));
      } else if (prev.endTime && endTime && prev.endTime !== endTime) {
        broadcast(N.roomsWanting("점검"), [
          "\u23F0 점검 연장", "", "기존", prev.endTime, "", "변경", endTime
        ].join("\n"));
      }
      // 그 외의 사소한 제목 수정(오타 정정 등)은 알림 스팸을 막기 위해 조용히 넘어간다
      seenMap[item.id] = { title: item.title, status: status, endTime: endTime, lastCheckedAt: nowTs };
    }

    // 이번 회차에 새로 잡힌 일반 공지 발송 - 3건 이상은 묶음 1건, 1~2건은 기존과 동일하게 개별 발송
    if (newGeneralNotices.length >= GROUP_THRESHOLD) {
      broadcast(N.roomsWanting("공지"), buildGroupedMessage(
        "\uD83D\uDEA8 새 공지사항 " + newGeneralNotices.length + "건 발견!", newGeneralNotices));
    } else {
      for (var g = 0; g < newGeneralNotices.length; g++) {
        broadcast(N.roomsWanting("공지"), [
          "\uD83D\uDEA8 새 공지사항 발견!", "",
          "\uD83D\uDCDD " + newGeneralNotices[g].title, "",
          "\uD83D\uDD17 " + newGeneralNotices[g].url
        ].join("\n"));
      }
    }
  }

  /** 이벤트/업데이트는 새 글만 있으면 알린다(제목 수정 추적 불필요).
   * ⚠️ 2026-12-31-s3-v2.3.2 - 한 회차에 새 글이 3건 이상이면 1건씩 연달아 보내지 않고
   * 묶음 요약 1건으로 보낸다(1~2건은 기존 양식 그대로). 모든 항목은 seenMap에 기록한다. */
  function processSimpleList(items, seenMap, roomSettingKey, headerLine) {
    var nowTs = Date.now();
    var fresh = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (seenMap[item.id]) { seenMap[item.id].lastCheckedAt = nowTs; continue; }
      fresh.push(item);
      seenMap[item.id] = { title: item.title, lastCheckedAt: nowTs };
    }
    if (fresh.length === 0) return;
    if (fresh.length >= GROUP_THRESHOLD) {
      broadcast(N.roomsWanting(roomSettingKey), buildGroupedMessage(headerLine + " " + fresh.length + "건", fresh));
      return;
    }
    for (var j = 0; j < fresh.length; j++) {
      broadcast(N.roomsWanting(roomSettingKey), [headerLine, "", fresh[j].title, "", fresh[j].url].join("\n"));
    }
  }

  GoombaBot.registerMonitor("공식공지모니터", {
    intervalMs: 5 * 60 * 1000, // 5분 주기
    check: function () {
      var nowTs = Date.now();
      var seenNotice = getSeenMap();
      // ⚠️ 소스 교체(/nexon-official-* → /main/articles) 이전 빌드에서 이미
      // official_news_initialized=true 가 저장돼 있고 seen 맵은 비어 있을 수 있다(예전 소스가
      // 항상 0건을 줬음). 그대로 두면 업그레이드 첫 순간 기존 48건이 전부 "새 글"로 폭탄
      // 발송된다 → 버전 키(official_news_initialized_v2)로 새로 초기화하고,
      // 카테고리별 seen 맵이 비어 있을 때도 조용히 기준점만 기록한다.
      var isFirstRun = GoombaBot.storage.readStale("official_news_initialized_v2") !== true;

      var notices = P.getOfficialNoticesFresh();
      var events = P.getOfficialEventsFresh();
      var updates = P.getOfficialUpdatesFresh();
      var totalFetched = notices.length + events.length + updates.length;

      if (isFirstRun) {
        if (totalFetched === 0) return null; // 조회 실패 - 초기화하지 않고 다음 주기에 재시도
        // 봇을 처음 켠 순간 과거 글 전체를 "신규"로 착각해 몰아 보내지 않도록, 본 것으로만 기록한다.
        for (var i = 0; i < notices.length; i++) {
          seenNotice[notices[i].id] = {
            title: notices[i].title, status: N.computeStatus(notices[i].title),
            endTime: N.extractEndTime(notices[i].title), lastCheckedAt: nowTs
          };
        }
        saveSeenMap(seenNotice);

        var seenEvents = {};
        for (var e = 0; e < events.length; e++) seenEvents[events[e].id] = { title: events[e].title, lastCheckedAt: nowTs };
        GoombaBot.storage.write("official_events_seen", seenEvents);

        var seenUpdates = {};
        for (var u = 0; u < updates.length; u++) seenUpdates[updates[u].id] = { title: updates[u].title, lastCheckedAt: nowTs };
        GoombaBot.storage.write("official_updates_seen", seenUpdates);
        GoombaBot.storage.write("official_news_initialized_v2", true);
        return null;
      }

      processNoticeList(notices, seenNotice, nowTs);
      saveSeenMap(seenNotice);

      var seenEvents2 = GoombaBot.storage.readStale("official_events_seen") || {};
      processSimpleList(events, seenEvents2, "이벤트", "\uD83C\uDF89 마비노기 공식 이벤트");
      GoombaBot.storage.write("official_events_seen", seenEvents2);

      var seenUpdates2 = GoombaBot.storage.readStale("official_updates_seen") || {};
      processSimpleList(updates, seenUpdates2, "공지", "\uD83D\uDCD6 마비노기 공식 업데이트");
      GoombaBot.storage.write("official_updates_seen", seenUpdates2);

      return null; // 이 모니터는 broadcast()로 직접 send하므로 반환 메시지 없음
    },
    rooms: function () { return []; }
  });
})();

module.exports = { GoombaBot: GoombaBot };



},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],12:[function(require,module,exports){/**
 * commands/resistance.js
 * -------------------------
 * 마도 저항 계산기(!마도저항, !마저) - 시즌3(2026-12-30) 기준으로 갱신.
 *
 * ⚠️ 공식 출처: 나무위키 "마비노기 모바일/능력치" 문서 + 08.13 패치(오버 저항 구간 변경)
 *   공격 최종대미지: 저항<압력 → 0.5^((압력-저항)/1000) | 저항=압력 → 100%
 *                    | 저항>압력 → 1.5-0.5*0.5^((저항-압력)/4000)
 *   피격 최종대미지: 저항<압력 → 1+(((압력-저항)/1000)^0.75) | 저항>=압력 → 100%
 *
 * 시즌3 (「용의 피」 · 12/17 시작 · 12/21 크라테야·룬다 신규 3구역·아에라칸 개방) 변경:
 *   - 기본 압력: 룬다 지옥1(4400, 12/21 종료) → 크라테야 어려움 3900
 *   - ★10 원형/고대 룬 1개 마도저항 390 (시즌2 ★10 300 대비 +90/개 · 10칸 +900)
 *     → 룬 교체 시뮬레이션을 "8→10성 룬 +300"에서 "원형룬 1개 교체 +90"으로 교체
 *   - 목표 마저: [7200, 8600, 10000] → [2500, 3000, 3200, 3900]
 *   - 콘텐츠 압력표: 시즌3 신규 4개 + 카브락 매우 어려움 추가, 지옥1~4는 (종료) 표기
 *     (기존 구역 압력은 시즌2 역산값 유지 — 시즌3에서 바뀌었다는 자료 없음)
 *   - 출처: work/goomba_s3_phase2/magic_resist_s3.json (공식 12/17 노트 3605161 · 위키DB 12/25)
 *   - 응답은 1통 900자 기준으로 나눠 보낸다.
 */

var GoombaBot = require("../core/config.js").GoombaBot;
require("../core/format.js");
require("../core/router.js");

(function () {
  var F = GoombaBot.format;

  function calcAttackFinalDamagePct(resistance, pressure) {
    if (resistance < pressure) return Math.pow(0.5, (pressure - resistance) / 1000) * 100;
    if (resistance === pressure) return 100;
    return (1.5 - 0.5 * Math.pow(0.5, (resistance - pressure) / 4000)) * 100; // 08.13 패치 반영(최대 +50%)
  }
  function calcHitFinalDamagePct(resistance, pressure) {
    if (resistance < pressure) return (1 + Math.pow((pressure - resistance) / 1000, 0.75)) * 100;
    return 100;
  }

  // 시즌3 기본 압력 = 크라테야 어려움(3900). (시즌2 기본값이던 룬다 지옥1 4400은 12/21 종료)
  var DEFAULT_PRESSURE = 3900;
  var DEFAULT_PRESSURE_LABEL = "크라테야 어려움";

  var CONTENT_PRESSURES = [
    { key: "crateya_intro", label: "크라테야 입문", pressure: 3000 },
    { key: "crateya_hard", label: "크라테야 어려움", pressure: 3900 },
    { key: "runda_new_intro", label: "룬다 신규 입문", pressure: 2500 },
    { key: "runda_new_hard", label: "룬다 신규 어려움", pressure: 3200 },
    { key: "abyss_intro", label: "어비스 입문", pressure: 1000 },
    { key: "abyss_hard", label: "어비스 어려움", pressure: 1600 },
    { key: "abyss_veryhard", label: "어비스 매우 어려움", pressure: 2700 },
    { key: "abyss_veryhard2", label: "어비스 매우 어려움2", pressure: 3000 },
    { key: "kabrak_intro", label: "카브락 입문", pressure: 2500 },
    { key: "kabrak_hard", label: "카브락 어려움", pressure: 3700, estimated: true },
    { key: "kabrak_veryhard", label: "카브락 매우 어려움", pressure: 4400 },
    { key: "abyss_hell1", label: "어비스 지옥1", pressure: 4400, ended: true },
    { key: "abyss_hell2", label: "어비스 지옥2", pressure: 7200, ended: true },
    { key: "abyss_hell3", label: "어비스 지옥3", pressure: 8600, estimated: true, ended: true },
    { key: "abyss_hell4", label: "어비스 지옥4", pressure: 10000, estimated: true, ended: true }
  ];
  var MAIN_DISPLAY_KEYS = ["crateya_intro", "crateya_hard", "runda_new_intro", "runda_new_hard", "abyss_intro", "abyss_hard", "abyss_veryhard", "abyss_veryhard2", "kabrak_intro", "kabrak_hard"];
  var MAIN_DISPLAY_CONTENTS = [];
  for (var mi = 0; mi < CONTENT_PRESSURES.length; mi++) {
    if (MAIN_DISPLAY_KEYS.indexOf(CONTENT_PRESSURES[mi].key) !== -1) MAIN_DISPLAY_CONTENTS.push(CONTENT_PRESSURES[mi]);
  }

  // 시즌3 목표 마저(압력): 룬다 신규 입문 2500 · 크라테야 입문 3000 · 룬다 신규 어려움 3200 · 크라테야 어려움 3900
  var GOAL_TARGETS = [2500, 3000, 3200, 3900];
  // ★10 원형룬·고대룬 1개 = 마도저항 +390 (시즌2 ★10 300 대비 +90/개)
  var RUNE_DELTA_PER_PIECE = 90;
  var RUNE_STEPS = [1, 2, 3];
  // 룬 교체 예상은 시즌3 신규 4개 콘텐츠(크라테야 입문/어려움 · 룬다 신규 입문/어려움)만 보여준다(1통 900자 이내)
  var RUNE_SIM_CONTENTS = MAIN_DISPLAY_CONTENTS.slice(0, 4);

  var SECTION_LINE = "\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501";

  function contentSuffix(c) {
    var sfx = "";
    if (c.estimated) sfx += " (예상)";
    if (c.ended) sfx += " (종료)";
    return sfx;
  }
  function formatContentLineOnly(resistance, content) {
    var pct = calcAttackFinalDamagePct(resistance, content.pressure) - 100;
    var sign = pct >= 0 ? "+" : "";
    return content.label + contentSuffix(content) + " : " + sign + pct.toFixed(1) + "%";
  }
  function formatContentLineWithDelta(newResistance, baseResistance, content) {
    var newPct = calcAttackFinalDamagePct(newResistance, content.pressure) - 100;
    var basePct = calcAttackFinalDamagePct(baseResistance, content.pressure) - 100;
    var deltaPct = newPct - basePct;
    var sign = newPct >= 0 ? "+" : "";
    return content.label + contentSuffix(content) + " : " + sign + newPct.toFixed(1) + "% (\u25B2" + deltaPct.toFixed(1) + "%)";
  }

  /** 1통 900자 기준 분할 - 모든 통에 첫 줄 제목을 유지한다 */
  function sendLines(chat, headLine, lines) {
    var text = lines.join("\n");
    if (text.length <= 900) { chat.reply(text); return; }
    var budget = 900 - String(headLine).length - 16;
    if (budget < 200) budget = 200;
    var chunks = F.chunkLines(lines, budget);
    if (chunks.length <= 1) { chat.reply(text); return; }
    for (var i = 0; i < chunks.length; i++) {
      chat.reply(headLine + " (" + (i + 1) + "/" + chunks.length + ")\n" + chunks[i].join("\n"));
    }
  }

  /**
   * 간단 출력 - !마저 [저항] (압력 생략) 전용. 시즌3 기준(bubbleSamples와 동일 형식).
   */
  function buildSimpleStyleReply(resistance) {
    var out = [SECTION_LINE, "📊 마도저항 정보", "⚔ 현재 마도저항", String(resistance), SECTION_LINE];

    out.push("📈 최종 대미지");
    for (var i = 0; i < MAIN_DISPLAY_CONTENTS.length; i++) {
      out.push(formatContentLineOnly(resistance, MAIN_DISPLAY_CONTENTS[i]));
    }
    out.push(SECTION_LINE);

    out.push("🎯 목표 마저");
    for (var g = 0; g < GOAL_TARGETS.length; g++) {
      var target = GOAL_TARGETS[g];
      var gap = target - resistance;
      out.push(String(target) + " \u2192 " + (gap > 0 ? gap + " 부족" : "달성"));
    }
    out.push(SECTION_LINE);

    out.push("📉 룬 교체 예상");
    for (var r = 0; r < RUNE_STEPS.length; r++) {
      var count = RUNE_STEPS[r];
      var delta = count * RUNE_DELTA_PER_PIECE;
      var newResistance = resistance + delta;
      out.push("🌟 원형룬 " + count + "개 (+" + delta + ")");
      for (var j = 0; j < RUNE_SIM_CONTENTS.length; j++) {
        out.push(formatContentLineWithDelta(newResistance, resistance, RUNE_SIM_CONTENTS[j]));
      }
    }
    out.push(SECTION_LINE);
    out.push("• !마저 목표 [현재] [목표] · !마저 전체 [저항] · !마저 비교 [A] [B]");
    return out.join("\n");
  }

  function formatContentLine(c, resistance) {
    var pct = calcAttackFinalDamagePct(resistance, c.pressure);
    var sign = pct >= 100 ? "+" : "";
    var pctText = sign + (pct - 100).toFixed(1) + "%";
    return c.label + contentSuffix(c) + " : " + pctText;
  }

  var NOTE_LINE = "📌 압력표: 공식 12/17 노트(크라테야·룬다 신규 3구역) + 시즌2 어비스/카브락 검증값 · 원형룬 1개=마도저항 390(+90/개)";
  var FORMULA_NOTE = "⚠ 공식 출처: 나무위키·ErinnData(커뮤니티 문서, 공식 자료 아님) - 참고용으로만 사용하세요.";

  function resistanceExecute(chat) {
    var args = chat.args;

    if (String(args[0]) === "전체") {
      var resistanceAll = Number(args[1]);
      if (isNaN(resistanceAll)) {
        chat.reply(F.usageBlock(["!마저 전체 [내 저항]", "예) !마저 전체 3200"]));
        return;
      }
      var allLines = [F.field("내 마도 저항", resistanceAll), ""];
      for (var ai = 0; ai < CONTENT_PRESSURES.length; ai++) {
        allLines.push(formatContentLine(CONTENT_PRESSURES[ai], resistanceAll));
      }
      allLines.push("", NOTE_LINE, FORMULA_NOTE);
      sendLines(chat, F.emoji.calc + " 마도 저항 - 콘텐츠별 대미지 배율", allLines);
      return;
    }

    if (String(args[0]) === "비교") {
      var valA = Number(args[1]);
      var valB = Number(args[2]);
      if (isNaN(valA) || isNaN(valB)) {
        chat.reply(F.usageBlock(["!마저 비교 [A] [B]", "예) !마저 비교 3000 3900"]));
        return;
      }
      var cmpLines = [F.field("A", valA), F.field("B", valB), ""];
      for (var ci = 0; ci < CONTENT_PRESSURES.length; ci++) {
        var c = CONTENT_PRESSURES[ci];
        var pctA = calcAttackFinalDamagePct(valA, c.pressure) - 100;
        var pctB = calcAttackFinalDamagePct(valB, c.pressure) - 100;
        cmpLines.push(c.label + contentSuffix(c));
        cmpLines.push("  A " + (pctA >= 0 ? "+" : "") + pctA.toFixed(1) + "%   B " + (pctB >= 0 ? "+" : "") + pctB.toFixed(1) + "%");
      }
      cmpLines.push("", NOTE_LINE);
      sendLines(chat, F.emoji.calc + " 마도 저항 - A/B 비교", cmpLines);
      return;
    }

    if (String(args[0]) === "목표") {
      var current = Number(args[1]);
      var goal = Number(args[2]);
      var pressureArg = Number(args[3]);
      var pressure2 = isNaN(pressureArg) ? DEFAULT_PRESSURE : pressureArg;

      if (isNaN(current) || isNaN(goal)) {
        chat.reply(F.usageBlock(["!마저 목표 [현재 저항] [목표 저항]", "예) !마저 목표 3200 3900"]));
        return;
      }

      var curAttack = calcAttackFinalDamagePct(current, pressure2);
      var curHit = calcHitFinalDamagePct(current, pressure2);
      var goalAttack = calcAttackFinalDamagePct(goal, pressure2);
      var goalHit = calcHitFinalDamagePct(goal, pressure2);
      var need = goal - current;

      var goalLines = [
        F.field("콘텐츠 마도 압력", pressure2 + (isNaN(pressureArg) ? " (" + DEFAULT_PRESSURE_LABEL + " 기준)" : "")),
        "",
        F.field("📍 현재 마도저항", current),
        F.field("  ⚔️ 공격 최종대미지", curAttack.toFixed(1) + "%"),
        F.field("  🛡️ 피격 최종대미지", curHit.toFixed(1) + "%"),
        "",
        F.field("🎯 목표 마도저항", goal),
        F.field("  ⚔️ 공격 최종대미지", goalAttack.toFixed(1) + "%"),
        F.field("  🛡️ 피격 최종대미지", goalHit.toFixed(1) + "%"),
        "",
        F.field("📊 필요한 수치", (need > 0 ? "저항 " + need + " 더 필요" : (need < 0 ? "이미 목표 초과(+" + (-need) + ")" : "이미 목표 도달"))),
        "",
        FORMULA_NOTE
      ];
      sendLines(chat, F.emoji.calc + " 마도 저항 목표 비교", goalLines);
      return;
    }

    var resistance = Number(args[0]);

    if (args.length === 0 || isNaN(resistance)) {
      chat.reply(F.usageBlock([
        "!마도저항 [내 저항]", "!마도저항 [내 저항] [콘텐츠 압력]", "!마도저항 목표 [현재] [목표]",
        "!마도저항 전체 [내 저항]", "!마도저항 비교 [A] [B]",
        "예) !마도저항 3200", "예) !마도저항 3200 3900", "예) !마도저항 목표 3200 3900",
        "예) !마도저항 전체 3200", "예) !마도저항 비교 3000 3900"
      ]));
      return;
    }

    var usingDefault = args.length < 2 || isNaN(Number(args[1]));
    if (usingDefault) {
      chat.reply(buildSimpleStyleReply(resistance));
      return;
    }

    var pressure = Number(args[1]);

    var attackPct = calcAttackFinalDamagePct(resistance, pressure);
    var hitPct = calcHitFinalDamagePct(resistance, pressure);

    var lines = [
      F.field("내 마도 저항", resistance),
      F.field("콘텐츠 마도 압력", pressure),
      "",
      F.field("⚔️ 공격 최종대미지", attackPct.toFixed(1) + "%"),
      F.field("🛡️ 피격 최종대미지", hitPct.toFixed(1) + "%")
    ];

    if (resistance < pressure) {
      var needed = pressure - resistance;
      lines.push("", F.emoji.target + " 압력과 같아지려면 저항 " + needed + " 더 필요");
    }

    lines.push("", FORMULA_NOTE);

    chat.reply(F.box(F.emoji.calc + " 마도 저항 계산", lines));
  }

  var FEATURES = [
    "!마저 [저항]만 넣으면 시즌3 콘텐츠 10개(크라테야·룬다 신규·어비스·카브락) + 목표(2500/3000/3200/3900) + 원형룬 1~3개 교체(+90/개) 시뮬레이션까지 한 메시지로 보여줘요",
    "기본 압력은 크라테야 어려움 3900이에요(시즌2 룬다 지옥1은 12/21 종료)",
    "!마저 [저항] [압력]으로 압력을 직접 지정하면 그 콘텐츠 하나만 계산해요",
    "!마저 목표 [현재] [목표]로 현재/목표 저항을 나란히 비교하고 필요한 수치까지 확인할 수 있어요",
    "!마저 전체 [저항] · !마저 비교 [A] [B]로 전체 콘텐츠(종료·예상 포함)를 한눈에 봐요",
    "시즌3 ★10 원형룬·고대룬 1개 = 마도저항 +390 (시즌2 300 대비 +90)"
  ];

  GoombaBot.registerCommand("마도저항", {
    category: "정보", summary: "마도 저항 계산 (압력 생략 시 크라테야 어려움 3900 기준)", usage: ["!마도저항 3200", "!마도저항 3200 3900", "!마도저항 목표 3200 3900", "!마도저항 전체 3200", "!마도저항 비교 3000 3900"],
    detail: { title: F.emoji.calc + " 마도 저항 계산기", examples: ["!마도저항 3200", "!마도저항 3200 3900", "!마도저항 목표 3200 3900", "!마도저항 전체 3200", "!마도저항 비교 3000 3900"], features: FEATURES },
    execute: resistanceExecute
  });

  GoombaBot.registerCommand("마저", {
    category: "정보", summary: "마도 저항 계산 (!마도저항과 완전히 동일)", usage: ["!마저 3200", "!마저 3200 3900", "!마저 목표 3200 3900", "!마저 전체 3200", "!마저 비교 3000 3900"],
    detail: { title: F.emoji.calc + " 마도 저항 계산기", examples: ["!마저 3200", "!마저 3200 3900", "!마저 목표 3200 3900", "!마저 전체 3200", "!마저 비교 3000 3900"], features: ["!마도저항과 완전히 동일하게 동작해요"] },
    execute: resistanceExecute
  });
})();

module.exports = { GoombaBot: GoombaBot };
},{"../core/config.js":17,"../core/format.js":18,"../core/router.js":19}],13:[function(require,module,exports){

/**
 * commands/scroll.js
 * ---------------------
 * 생활 스크롤 정보 조회(!스크롤)를 담당한다. 기존 명령어/모듈은 전혀 건드리지
 * 않는 완전히 새로운 파일 - src/data/scroll-quests.json(엑셀 스크롤퀘스트_v5
 * 시트를 그대로 옮긴 데이터)을 읽어서 서비스(GoombaBot.provider.*)를 만들고,
 * 그 위에 !스크롤 명령어를 붙인다.
 *
 * ⚠️ 데이터 출처: 사용자가 준 "생활스크롤v5의 사본.xlsx"의 스크롤퀘스트_v5 시트.
 * 실제 수식을 열어서 확인한 확정 규칙:
 *   - 제작물 수 = 스크롤 개수 × 2 (PRODUCTS_PER_SCROLL 상수로 관리 - 하드코딩 금지)
 *   - expPerScroll은 "스크롤 1개 완료시 얻는 경험치"(스크롤 개수와 무관하게 고정값)
 *   - materials의 qty는 "그 레시피(원본 scrollCount개 배치) 전체에 드는 재료
 *     총량"으로 해석함(스크롤 1개당 아님) - 그래서 수량 계산시 비례식(qty÷scrollCount
 *     ×원하는개수)으로 계산하고, 정수로 딱 안 떨어지면 올림(ceil)해서 "최소 이만큼은
 *     있어야 한다" 기준으로 보여준다. ⚠️ 이 해석이 실제 게임 제작 방식과 맞는지는
 *     확인이 필요함(사용자에게 결과보고서에서 별도 확인 요청) - 배치 단위로만 제작
 *     가능한 시스템이라면 계산 방식 자체를 다시 설계해야 할 수 있다.
 *   - 경험치 보너스(수정주의 시트의 1.33배)는 의미가 아직 불확실해서 1차에서는
 *     전혀 사용하지 않는다(expPerScroll 그대로만 사용).
 */

var GoombaBot = require("../core/config.js").GoombaBot;
require("../core/format.js");
require("../core/router.js");

var SCROLL_QUESTS = require("../data/scroll-quests.json");
var SCROLL_LEVEL_EXP = require("../data/scroll-level-exp.json");

GoombaBot.provider = GoombaBot.provider || {};

(function () {
  // ⚠️ 스크롤 1개당 제작물 개수 - 지금까지 확인된 데이터(12건) 전부 "스크롤수×2"라서
  // 상수로 뺐다. 나중에 게임 업데이트로 배율이 바뀌면 이 숫자 하나만 고치면 된다.
  var PRODUCTS_PER_SCROLL = 2;

  // ---- 스킬 목록(데이터에 실제로 등장하는 스킬만, 등장 순서 그대로) ----
  // 스킬이 늘어나도 이 배열이 아니라 scroll-quests.json에 항목만 추가하면 자동 반영된다.
  var SKILL_ORDER = [];
  (function collectSkills() {
    var seen = {};
    for (var i = 0; i < SCROLL_QUESTS.length; i++) {
      var skill = SCROLL_QUESTS[i].skill;
      if (!seen[skill]) { seen[skill] = true; SKILL_ORDER.push(skill); }
    }
  })();

  // ---- 재료 목록(유니크, 등장 순서 그대로) - 재료 역검색/오검색 방지용 ----
  var MATERIAL_NAMES = [];
  (function collectMaterials() {
    var seen = {};
    for (var i = 0; i < SCROLL_QUESTS.length; i++) {
      var mats = SCROLL_QUESTS[i].materials;
      for (var j = 0; j < mats.length; j++) {
        if (!seen[mats[j].name]) { seen[mats[j].name] = true; MATERIAL_NAMES.push(mats[j].name); }
      }
    }
  })();

  function getSkills() { return SKILL_ORDER.slice(); }

  function isKnownSkill(name) {
    for (var i = 0; i < SKILL_ORDER.length; i++) { if (SKILL_ORDER[i] === name) return true; }
    return false;
  }

  function getItemsBySkill(skill) {
    var result = [];
    for (var i = 0; i < SCROLL_QUESTS.length; i++) {
      if (SCROLL_QUESTS[i].skill === skill) result.push(SCROLL_QUESTS[i]);
    }
    return result;
  }

  /** 아이템 이름 검색 - 기존 !룬 등과 동일한 fuzzyFilter(정확일치→부분일치→초성→오타허용)를
   * 그대로 재사용한다(대소문자/공백 등은 fuzzyFilter 내부의 normalize가 처리). 스킬을
   * 지정했으면 그 스킬 안에서만, 안 하면 전체 12개 중에서 찾는다("스킬명 생략 단축"용). */
  function searchItems(keyword, withinSkill) {
    var pool = withinSkill ? getItemsBySkill(withinSkill) : SCROLL_QUESTS;
    return GoombaBot.search.fuzzyFilter(pool, keyword, function (q) { return q.item; });
  }

  /**
   * 재료 역검색 - "가죽"으로 검색해도 "가죽+"와 "상급 가죽"을 서로 다른 재료로 정확히
   * 구분해서 보여줘야 한다(요청 반영). 그래서 문자열 포함 여부로 스크롤을 직접 뒤지는
   * 대신, 먼저 "실제로 존재하는 재료명 목록"에서 fuzzyFilter로 몇 개나 매칭되는지부터
   * 찾고, 매칭된 각각의 "정확한 재료명"별로 결과를 나눠서 돌려준다 - 결과에 항상
   * 실제 매칭된 재료명이 명시되므로 사용자가 뭐가 검색됐는지 헷갈릴 일이 없다.
   */
  function findScrollsByMaterialKeyword(keyword) {
    var matchedNames = GoombaBot.search.fuzzyFilter(MATERIAL_NAMES, keyword, function (n) { return n; });
    var groups = [];
    for (var i = 0; i < matchedNames.length; i++) {
      var materialName = matchedNames[i];
      var scrolls = [];
      for (var j = 0; j < SCROLL_QUESTS.length; j++) {
        var quest = SCROLL_QUESTS[j];
        for (var k = 0; k < quest.materials.length; k++) {
          if (quest.materials[k].name === materialName) {
            scrolls.push({ quest: quest, qty: quest.materials[k].qty });
            break;
          }
        }
      }
      groups.push({ materialName: materialName, scrolls: scrolls });
    }
    return groups;
  }

  /** 스크롤 count개를 만들 때의 제작물/경험치/재료를 계산한다. 재료는 원본 레시피가
   * "scrollCount개 배치당 qty개"라는 비율로 보고 비례식으로 계산 후 올림한다. */
  function calcForCount(quest, count) {
    var products = count * PRODUCTS_PER_SCROLL;
    var exp = count * quest.expPerScroll;
    var materials = [];
    for (var i = 0; i < quest.materials.length; i++) {
      var m = quest.materials[i];
      var exact = (m.qty / quest.scrollCount) * count;
      materials.push({ name: m.name, qty: Math.ceil(exact), exact: exact });
    }
    return { products: products, exp: exp, materials: materials };
  }

  // ---- 경험치 계산 (수정주의 시트의 레벨별 누적 경험치 데이터 기반) ----
  var MIN_LEVEL = SCROLL_LEVEL_EXP.levels[0].level;
  var MAX_LEVEL = SCROLL_LEVEL_EXP.levels[SCROLL_LEVEL_EXP.levels.length - 1].level;

  function getCumulativeExp(level) {
    for (var i = 0; i < SCROLL_LEVEL_EXP.levels.length; i++) {
      if (SCROLL_LEVEL_EXP.levels[i].level === level) return SCROLL_LEVEL_EXP.levels[i].cumulative;
    }
    return null;
  }

  /** 목표레벨 누적EXP - 현재레벨 누적EXP = 필요 EXP. 레벨이 데이터 범위 밖이면 null. */
  function calcExpNeeded(currentLevel, targetLevel) {
    var cur = getCumulativeExp(currentLevel);
    var tgt = getCumulativeExp(targetLevel);
    if (cur === null || tgt === null) return null;
    return tgt - cur;
  }

  /**
   * ⚠️ 계산식(요청 반영) - 필요 스크롤 수 = ceil(필요EXP ÷ (expPerScroll × bonusMultiplier)).
   * 1차에서는 bonusMultiplier를 인자로 안 넘기면 1(미적용)로 기본 처리된다 - 나중에
   * 보너스 적용 조건이 확정되면 호출부에서 실제 배율(예: SCROLL_LEVEL_EXP.bonusMultiplier
   * = 1.33)만 넘기면 되고, 이 함수 자체는 안 바뀐다(계산 로직 분리 요청 반영).
   */
  function calcScrollsNeeded(neededExp, expPerScroll, bonusMultiplier) {
    var mult = bonusMultiplier || 1;
    return Math.ceil(neededExp / (expPerScroll * mult));
  }

  /** 특정 스킬의 레벨업 계산 - 그 스킬에 속한 모든 아이템(현재 2개씩)을 전부 계산해서
   * 돌려주고, 그 중 필요 스크롤 수가 가장 적은 아이템을 recommended로 같이 표시한다. */
  function calcSkillLevelUp(skill, currentLevel, targetLevel) {
    var neededExp = calcExpNeeded(currentLevel, targetLevel);
    if (neededExp === null) return { error: "range" };
    if (neededExp <= 0) return { error: "notHigher" };

    var items = getItemsBySkill(skill);
    var results = [];
    for (var i = 0; i < items.length; i++) {
      var quest = items[i];
      var scrolls = calcScrollsNeeded(neededExp, quest.expPerScroll, 1);
      results.push({ quest: quest, scrollsNeeded: scrolls });
    }
    var recommended = null;
    for (var r = 0; r < results.length; r++) {
      if (!recommended || results[r].scrollsNeeded < recommended.scrollsNeeded) recommended = results[r];
    }
    return { neededExp: neededExp, results: results, recommended: recommended };
  }

  GoombaBot.provider.getScrollSkills = getSkills;
  GoombaBot.provider.isKnownScrollSkill = isKnownSkill;
  GoombaBot.provider.getScrollItemsBySkill = getItemsBySkill;
  GoombaBot.provider.searchScrollItems = searchItems;
  GoombaBot.provider.findScrollsByMaterialKeyword = findScrollsByMaterialKeyword;
  GoombaBot.provider.calcScrollForCount = calcForCount;
  GoombaBot.provider.calcSkillLevelUp = calcSkillLevelUp;
  GoombaBot.provider.SCROLL_PRODUCTS_PER_SCROLL = PRODUCTS_PER_SCROLL;
  GoombaBot.provider.SCROLL_MIN_LEVEL = MIN_LEVEL;
  GoombaBot.provider.SCROLL_MAX_LEVEL = MAX_LEVEL;
})();

(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;

  var SKILL_ICON = { "대장": "\u2692", "목공": "\uD83D\uDD28", "매직": "\uD83D\uDD2E", "중갑": "\uD83D\uDEE1", "경갑": "\uD83D\uDC55", "천옷": "\uD83E\uDDF5" };
  function skillIcon(skill) { return SKILL_ICON[skill] || "\uD83D\uDCDC"; }

  function formatMaterialsInline(materials) {
    var parts = [];
    for (var i = 0; i < materials.length; i++) parts.push(materials[i].name + " \u00D7 " + materials[i].qty);
    return parts.join(", ");
  }

  // ---- 시즌3 글란 임무 게시판 스크롤 9종 (공식 12/17 노트) ----
  var GLAN_SCROLLS = {
    asOf: "2026-12-30",
    gathering: [
      { name: "특급 통나무+", exp: 412 },
      { name: "흑철 광석", exp: 412 },
      { name: "선라이트 허브", exp: 271 },
      { name: "겹겹 버섯", exp: 303 },
      { name: "특급 양늕+", exp: 412 },
      { name: "보리", exp: 307 },
      { name: "마늘", exp: 263 },
      { name: "순무", exp: 312 }
    ],
    hunt: [{ name: "거인의 무덤", exp: 79100 }]
  };

  function replyGlan(chat) {
    var lines = ["기준 " + GLAN_SCROLLS.asOf + " · 공식 12/17 노트 · 생활 스킬 상한 40", ""];
    lines.push("\uD83C\uDF3E 채집 스크롤 " + GLAN_SCROLLS.gathering.length + "종 (생활 경험치)");
    for (var i = 0; i < GLAN_SCROLLS.gathering.length; i++) {
      lines.push("• " + GLAN_SCROLLS.gathering[i].name + " — " + GLAN_SCROLLS.gathering[i].exp);
    }
    lines.push("", "\u2694\uFE0F 토벌 스크롤 " + GLAN_SCROLLS.hunt.length + "종");
    for (var h = 0; h < GLAN_SCROLLS.hunt.length; h++) {
      lines.push("• " + GLAN_SCROLLS.hunt[h].name + " — 캐릭터 경험치 " + GoombaBot.format.number(GLAN_SCROLLS.hunt[h].exp));
    }
    lines.push("", "※ 제작 스크롤 계산식(제작물=스크롤×2)은 적용되지 않아요 - !스크롤 <스킬>은 제작 스크롤 12종 전용");
    chat.reply(F.box("\uD83D\uDCDC 글란 스크롤 9종 (시즌3)", lines));
  }

  // ---- 화면 1: 메뉴 ----
  function replyMenu(chat) {
    var skills = P.getScrollSkills();
    var lines = [];
    for (var i = 0; i < skills.length; i++) lines.push(skillIcon(skills[i]) + " " + skills[i]);
    lines.push("");
    lines.push("🆕 시즌3 레벨 상한 40 · 글란 스크롤 9종 → !스크롤 글란");
    lines.push("");
    lines.push("사용법");
    lines.push("!스크롤 대장");
    lines.push("!스크롤 대장 크레센트 10");
    lines.push("!스크롤 재료 가죽");
    lines.push("!스크롤 글란");
    chat.reply(F.box("\uD83D\uDCDC 생활 스크롤", lines));
  }

  // ---- 화면 2: 스킬별 아이템 목록 ----
  function replySkillList(chat, skill) {
    var items = P.getScrollItemsBySkill(skill);
    var lines = [];
    for (var i = 0; i < items.length; i++) lines.push(F.circled(i + 1) + " " + items[i].item + " \u00B7 " + items[i].shop);
    lines.push("");
    lines.push("!\uC2A4\uD06C\uB864 " + skill + " [\uC544\uC774\uD15C\uBA85]\uC73C\uB85C \uC0C1\uC138 \uD655\uC778");
    chat.reply(F.box(skillIcon(skill) + " " + skill + " \uC0DD\uD65C \uC2A4\uD06C\uB864", lines));
  }

  // ---- 화면 3: 아이템 상세(수량 미지정) ----
  function replyItemDetail(chat, quest) {
    var lines = [
      "\uD83D\uDCCD " + quest.shop,
      "",
      F.field("\uC2A4\uD06C\uB864", quest.scrollCount + "\uAC1C"),
      F.field("\uC81C\uC791\uBB3C", (quest.scrollCount * P.SCROLL_PRODUCTS_PER_SCROLL) + "\uAC1C"),
      F.field("\uACBD\uD5D8\uCE58(\uC2A4\uD06C\uB864 1\uAC1C)", String(quest.expPerScroll)),
      F.field("\uC7AC\uB8CC(" + quest.scrollCount + "\uAC1C \uAE30\uC900)", formatMaterialsInline(quest.materials)),
      "",
      "!\uC2A4\uD06C\uB864 " + quest.skill + " " + quest.item + " [\uC218\uB7C9]\uC73C\uB85C \uACC4\uC0B0 \uAC00\uB2A5"
    ];
    chat.reply(F.box(skillIcon(quest.skill) + " " + quest.item, lines));
  }

  // ---- 화면 4: 수량 계산 ----
  function replyItemCalc(chat, quest, count) {
    var calc = P.calcScrollForCount(quest, count);
    var lines = ["\uD83D\uDCCD " + quest.shop, ""];
    lines.push(F.field("\uC81C\uC791\uBB3C", calc.products + "\uAC1C"));
    lines.push(F.field("\uACBD\uD5D8\uCE58", GoombaBot.format.number(calc.exp)));
    lines.push("");
    lines.push("\uC7AC\uB8CC");
    for (var i = 0; i < calc.materials.length; i++) lines.push("\u2022 " + calc.materials[i].name + " \u00D7 " + calc.materials[i].qty);
    lines.push("");
    lines.push("\u26A0\uFE0F \uC6D0\uBCF8 \uB808\uC2DC\uD53C(\uC2A4\uD06C\uB864 " + quest.scrollCount + "\uAC1C \uAE30\uC900) \uBE44\uC728\uB85C \uACC4\uC0B0\uD574 \uC62C\uB9BC\uD55C \uAC12\uC785\uB2C8\uB2E4");
    chat.reply(F.box(skillIcon(quest.skill) + " " + quest.item + " (" + count + "\uAC1C \uAE30\uC900)", lines));
  }

  // ---- 화면 5: 아이템 검색 결과가 여러 개일 때(선택 목록) ----
  function replyItemChoices(chat, results, skillContext) {
    var lines = [];
    for (var i = 0; i < results.length; i++) {
      lines.push(F.circled(i + 1) + " " + results[i].item + " \u00B7 " + results[i].shop + " (" + results[i].skill + ")");
    }
    lines.push("");
    lines.push("\uC544\uC774\uD15C\uBA85\uC744 \uB354 \uAD6C\uCCB4\uC801\uC73C\uB85C \uC785\uB825\uD574\uC8FC\uC138\uC694");
    chat.reply(F.box("\uD83D\uDD0E \uAC80\uC0C9 \uACB0\uACFC (" + results.length + "\uAC1C)", lines));
  }

  // ---- 화면 6: 재료 역검색 ----
  function replyMaterialSearch(chat, groups) {
    if (groups.length === 0) { chat.reply(F.emoji.error + " \uD574\uB2F9 \uC7AC\uB8CC\uB97C \uC4F0\uB294 \uC0DD\uD65C \uC2A4\uD06C\uB864\uC774 \uC5C6\uC2B5\uB2C8\uB2E4."); return; }
    var lines = [];
    for (var g = 0; g < groups.length; g++) {
      var group = groups[g];
      if (g > 0) lines.push("");
      lines.push("\uD83D\uDD29 " + group.materialName);
      for (var i = 0; i < group.scrolls.length; i++) {
        var s = group.scrolls[i];
        lines.push(skillIcon(s.quest.skill) + " " + s.quest.item + "(" + s.quest.shop + ") \u00B7 " + s.qty + "\uAC1C");
      }
    }
    lines.push("");
    lines.push("\uC6D0\uBCF8 \uB808\uC2DC\uD53C \uAE30\uC900 \uD544\uC694\uB7C9\uC785\uB2C8\uB2E4");
    chat.reply(F.box("\uD83D\uDD0D \uC7AC\uB8CC \uAC80\uC0C9", lines));
  }

  // ---- 화면 7: 경험치 계산 ----
  function replyExpCalc(chat, skill, currentLevel, targetLevel) {
    var calc = P.calcSkillLevelUp(skill, currentLevel, targetLevel);
    if (calc.error === "range") {
      chat.reply(F.emoji.warn + " \uB808\uBCA8 \uB370\uC774\uD130\uB294 " + P.SCROLL_MIN_LEVEL + "~" + P.SCROLL_MAX_LEVEL + "\uAE4C\uC9C0\uB9CC \uC788\uC2B5\uB2C8\uB2E4.");
      return;
    }
    if (calc.error === "notHigher") {
      chat.reply(F.emoji.warn + " \uBAA9\uD45C \uB808\uBCA8\uC774 \uD604\uC7AC\uBCF4\uB2E4 \uB192\uC544\uC57C \uD569\uB2C8\uB2E4.");
      return;
    }

    var lines = [
      "Lv." + currentLevel + " \u2192 Lv." + targetLevel,
      "\uD544\uC694 \uACBD\uD5D8\uCE58",
      GoombaBot.format.number(calc.neededExp) + " EXP",
      ""
    ];
    for (var i = 0; i < calc.results.length; i++) {
      var r = calc.results[i];
      if (i > 0) lines.push("");
      lines.push(skillIcon(r.quest.skill) + " " + r.quest.item);
      lines.push("1\uD68C EXP: " + r.quest.expPerScroll);
      lines.push("\uD544\uC694 \uC2A4\uD06C\uB864: " + calc.results[i].scrollsNeeded + "\uAC1C");
    }
    lines.push("");
    lines.push("\uD83D\uDCA1 \uCD94\uCC9C");
    lines.push(calc.recommended.quest.item + "\uAC00 \uB354 \uC801\uC740 \uC2A4\uD06C\uB864\uB85C \uB3C4\uB2EC \uAC00\uB2A5\uD569\uB2C8\uB2E4");
    chat.reply(F.box("\u2B50 " + skill + " \uACBD\uD5D8\uCE58 \uACC4\uC0B0", lines));
  }

  // ---- !스크롤 ----
  GoombaBot.registerCommand("스크롤", {
    category: "정보", summary: "생활 스크롤 정보 조회(구매처/재료/수량/경험치 계산 · 시즌3 글란 스크롤)", usage: ["!스크롤", "!스크롤 대장", "!스크롤 대장 크레센트 10", "!스크롤 재료 가죽", "!스크롤 경험치 24,26 목공", "!스크롤 글란"],
    detail: {
      title: "\uD83D\uDCDC \uC0DD\uD65C \uC2A4\uD06C\uB864", examples: ["!스크롤 대장", "!스크롤 대장 크레센트 10", "!스크롤 재료 가죽", "!스크롤 경험치 24,26 목공", "!스크롤 글란"],
      features: [
        "!스크롤 글란(또는 시즌3)으로 글란 임무 게시판 스크롤 9종(채집 8·토벌 1)을 봐요 - 시즌3 레벨 상한 40 반영",
        "!스크롤만 치면 스킬 목록이 나옵니다(대장/목공/매직/중갑/경갑/천옷)",
        "!스크롤 대장처럼 스킬명을 넣으면 그 스킬의 스크롤 아이템 목록이 나옵니다",
        "!스크롤 대장 크레센트처럼 아이템명(부분검색 가능)을 더하면 상세 정보가 나옵니다. 스킬명은 !스크롤 크레센트처럼 생략해도 됩니다",
        "!스크롤 대장 크레센트 10처럼 수량을 더하면 그 수량 기준 제작물/경험치/재료를 계산합니다",
        "!스크롤 재료 가죽처럼 재료명(부분검색 가능)을 검색하면 그 재료를 쓰는 스크롤을 전부 보여줍니다",
        "!스크롤 경험치 24,26 목공(또는 !스크롤 경험치 목공 24 26)으로 현재→목표 레벨까지 필요한 경험치와 아이템별 필요 스크롤 수를 계산합니다"
      ]
    },
    execute: function (chat) {
      var args = chat.args;

      // 인자 없음 -> 메뉴
      if (args.length === 0) { replyMenu(chat); return; }

      // "!스크롤 글란" (별칭: 시즌3/신규) - 시즌3 글란 임무 게시판 스크롤 9종
      if (String(args[0]) === "글란" || String(args[0]) === "시즌3" || String(args[0]) === "신규") { replyGlan(chat); return; }

      // "!스크롤 재료 [키워드]" - 예약어라 스킬/아이템명보다 먼저 확인
      if (String(args[0]) === "\uC7AC\uB8CC") {
        var materialKeyword = args.slice(1).join(" ").trim();
        if (!materialKeyword) { chat.reply(F.usageBlock(["!스크롤 재료 가죽"])); return; }
        replyMaterialSearch(chat, P.findScrollsByMaterialKeyword(materialKeyword));
        return;
      }

      // "!스크롤 경험치 [현재],[목표] [스킬]" 또는 "!스크롤 경험치 [스킬] [현재] [목표]" -
      // 콤마는 공백으로 바꿔서 통일한 다음, 숫자 2개와 스킬명 1개를 순서 무관하게 찾는다.
      if (String(args[0]) === "\uACBD\uD5D8\uCE58") {
        var expRaw = args.slice(1).join(" ").replace(/,/g, " ");
        var expTokens = expRaw.split(/\s+/).filter(function (t) { return t.length > 0; });

        var expNumbers = [];
        var expSkill = null;
        for (var et = 0; et < expTokens.length; et++) {
          var etok = expTokens[et];
          if (/^\d+$/.test(etok)) { expNumbers.push(parseInt(etok, 10)); }
          else if (P.isKnownScrollSkill(etok)) { expSkill = etok; }
        }

        if (!expSkill) {
          chat.reply(F.emoji.warn + " \uC2A4\uD0AC\uBA85\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.");
          replyMenu(chat);
          return;
        }
        if (expNumbers.length !== 2) {
          chat.reply(F.usageBlock(["!스크롤 경험치 24,26 목공", "!스크롤 경험치 목공 24 26"]));
          return;
        }
        replyExpCalc(chat, expSkill, expNumbers[0], expNumbers[1]);
        return;
      }

      // 마지막 토큰이 순수 숫자면 수량으로 뗀다(나머지는 스킬/아이템 검색어)
      var tokens = [];
      for (var t = 0; t < args.length; t++) tokens.push(String(args[t]));
      var count = null;
      if (tokens.length > 1 && /^\d+$/.test(tokens[tokens.length - 1])) {
        count = parseInt(tokens.pop(), 10);
        if (count <= 0) count = null;
      }

      // 남은 토큰 중 첫 번째가 "알려진 스킬명"과 정확히 일치하면 스킬 지정으로 본다
      var skillContext = null;
      var searchTokens = tokens;
      if (tokens.length > 0 && P.isKnownScrollSkill(tokens[0])) {
        skillContext = tokens[0];
        searchTokens = tokens.slice(1);
      }

      // 스킬만 있고 아이템명이 없으면 -> 그 스킬의 아이템 목록
      if (skillContext && searchTokens.length === 0) {
        if (count !== null) {
          // "!스크롤 대장 10"처럼 아이템명 없이 수량만 온 경우 - 1차에서 지원 안 하는
          // 형태(요청 반영) - 에러 대신 목록을 다시 보여주면서 자연스럽게 안내한다.
          chat.reply(F.emoji.warn + " \uC5B4\uB5A4 \uC544\uC774\uD15C\uC778\uC9C0 \uBA3C\uC800 \uACE8\uB77C\uC8FC\uC138\uC694.\n\n" + skillIcon(skillContext) + " " + skillContext + " \uC544\uC774\uD15C \uBAA9\uB85D");
          replySkillList(chat, skillContext);
          return;
        }
        replySkillList(chat, skillContext);
        return;
      }

      // 아이템명 검색어가 있으면(스킬 지정 여부 무관) 검색
      var keyword = searchTokens.join(" ").trim();
      if (!keyword) {
        // 스킬명도 아니고 아이템 검색어도 없음(예: 순수 숫자만 입력) - 메뉴로 안내
        chat.reply(F.emoji.warn + " \uC0AC\uC6A9\uBC95\uC744 \uD655\uC778\uD574\uC8FC\uC138\uC694.");
        replyMenu(chat);
        return;
      }

      var results = P.searchScrollItems(keyword, skillContext);
      if (results.length === 0) {
        chat.reply(F.emoji.error + " '" + keyword + "' \uAC80\uC0C9 \uACB0\uACFC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.");
        return;
      }
      if (results.length > 1) {
        // ⚠️ 요청 반영 - 여러 개 매칭되면 임의로 하나 고르지 않고 번호 목록을 보여주고
        // 사용자가 다시 구체적으로 입력하게 한다(지금 12개 데이터에선 거의 안 나오지만,
        // 나중에 이름이 비슷한 아이템이 추가돼도 안전하게 동작하도록).
        replyItemChoices(chat, results, skillContext);
        return;
      }

      var quest = results[0];
      if (count !== null) { replyItemCalc(chat, quest, count); } else { replyItemDetail(chat, quest); }
    }
  });
})();

module.exports = { GoombaBot: GoombaBot };



},{"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/scroll-level-exp.json":38,"../data/scroll-quests.json":39}],14:[function(require,module,exports){

/**
 * commands/search.js
 * --------------------
 * 룬/룬워드/인챈트/아티팩트/칭호/아이템 - 조회 서비스 + 검색형 명령어를 담당한다.
 * (!룬, !ㄹ, !룬워드, !인챈트, !아티팩트, !칭호, !아이템)
 */

var GoombaBot = require("../core/config.js").GoombaBot;
var GoombaBotConfig = require("../core/config.js").GoombaBotConfig;
require("../core/api.js");
require("../core/format.js");
require("../core/router.js");
// ⚠️ API(effects_html)가 실제 게임 데이터보다 불완전한 인챈트를 사용자가 실기기로
// 직접 확인해줬을 때만 채워넣는 수동 보정 파일(추측 데이터 절대 없음, data/enchant-overrides.json
// 참고). !인챈트 상세화면에서 API 값 대신 이걸 우선 사용한다.
var ENCHANT_OVERRIDES = require("../data/enchant-overrides.json");

// 시즌3 룬 분류표(위키DB 2026-12-25 + 에린넷 2026-12-30) - API의 season 필드는 시즌3도 2로 오므로
// 고대/원형/신규와 등급(전설/신화)은 이 표를 우선 신뢰한다. (빌드 시 자동 주입)
var RUNE_CLASS = {"asOf":"2026-12-30","source":"wikiDB runes list 2026-12-25 + erinn 2026-12-30","map":{"대지를뒤덮는날개":{"n":"대지를 뒤덮는 날개","g":"신화","t":["고대"],"p":"무기","j":"공용"},"만갈래물길":{"n":"만 갈래 물길","g":"신화","t":[],"p":"무기","j":"공용"},"메아리치는진노":{"n":"메아리치는 진노","g":"신화","t":[],"p":"무기","j":"공용"},"무한":{"n":"무한","g":"신화","t":[],"p":"무기","j":"공용"},"불꽃으로새긴문장":{"n":"불꽃으로 새긴 문장","g":"신화","t":["원형"],"p":"무기","j":"공용"},"저물지않는낮":{"n":"저물지 않는 낮","g":"신화","t":["고대"],"p":"무기","j":"공용"},"죽음":{"n":"죽음","g":"신화","t":["원형"],"p":"무기","j":"공용"},"흰까마귀":{"n":"흰 까마귀","g":"신화","t":[],"p":"무기","j":"공용"},"가라앉은왕국":{"n":"가라앉은 왕국","g":"신화","t":["원형"],"p":"방어구","j":"공용"},"검게물든후광":{"n":"검게 물든 후광","g":"신화","t":[],"p":"방어구","j":"공용"},"그림자로엮은회랑":{"n":"그림자로 엮은 회랑","g":"신화","t":[],"p":"방어구","j":"공용"},"닫힌운명":{"n":"닫힌 운명","g":"신화","t":[],"p":"방어구","j":"공용"},"맹약의잔":{"n":"맹약의 잔","g":"신화","t":["고대"],"p":"방어구","j":"공용"},"무형":{"n":"무형","g":"신화","t":["원형"],"p":"방어구","j":"공용"},"바스러지는빛":{"n":"바스러지는 빛","g":"신화","t":[],"p":"방어구","j":"공용"},"사라진봄":{"n":"사라진 봄","g":"신화","t":["고대"],"p":"방어구","j":"공용"},"사슬로묶은법전":{"n":"사슬로 묶은 법전","g":"신화","t":["원형"],"p":"방어구","j":"공용"},"세상을삼키는악의":{"n":"세상을 삼키는 악의","g":"신화","t":[],"p":"방어구","j":"공용"},"쏟아지는별":{"n":"쏟아지는 별","g":"신화","t":[],"p":"방어구","j":"공용"},"어둠이내린바다":{"n":"어둠이 내린 바다","g":"신화","t":["고대"],"p":"방어구","j":"공용"},"여신":{"n":"여신","g":"신화","t":["원형"],"p":"방어구","j":"공용"},"영원":{"n":"영원","g":"신화","t":[],"p":"방어구","j":"공용"},"용사냥꾼":{"n":"용 사냥꾼","g":"신화","t":["원형"],"p":"방어구","j":"공용"},"유폐된어둠":{"n":"유폐된 어둠","g":"신화","t":["원형"],"p":"방어구","j":"공용"},"이름없는혼돈":{"n":"이름 없는 혼돈","g":"신화","t":[],"p":"방어구","j":"공용"},"태고":{"n":"태고","g":"신화","t":["고대"],"p":"방어구","j":"공용"},"가시덩굴":{"n":"가시 덩굴","g":"전설","t":[],"p":"무기","j":"공용"},"거대한분노":{"n":"거대한 분노","g":"전설","t":["원형"],"p":"무기","j":"공용"},"검무+":{"n":"검무+","g":"전설","t":[],"p":"무기","j":"공용"},"격노+":{"n":"격노+","g":"전설","t":[],"p":"무기","j":"공용"},"격전+":{"n":"격전+","g":"전설","t":[],"p":"무기","j":"공용"},"결정":{"n":"결정","g":"전설","t":[],"p":"무기","j":"공용"},"결투+":{"n":"결투+","g":"전설","t":[],"p":"무기","j":"공용"},"경이+":{"n":"경이+","g":"전설","t":[],"p":"무기","j":"공용"},"계시+":{"n":"계시+","g":"전설","t":["원형"],"p":"무기","j":"공용"},"고뇌":{"n":"고뇌","g":"전설","t":[],"p":"무기","j":"공용"},"고독한늑대":{"n":"고독한 늑대","g":"전설","t":["고대"],"p":"무기","j":"공용"},"공포":{"n":"공포","g":"전설","t":[],"p":"무기","j":"공용"},"광채+":{"n":"광채+","g":"전설","t":["원형"],"p":"무기","j":"공용"},"그림자거미":{"n":"그림자 거미","g":"전설","t":["고대"],"p":"무기","j":"공용"},"금빛문장":{"n":"금빛 문장","g":"전설","t":[],"p":"무기","j":"공용"},"급속성장":{"n":"급속 성장","g":"전설","t":["고대"],"p":"무기","j":"공용"},"끝없는순환":{"n":"끝없는 순환","g":"전설","t":[],"p":"무기","j":"공용"},"냉혹한겨울":{"n":"냉혹한 겨울","g":"전설","t":[],"p":"무기","j":"공용"},"뇌명":{"n":"뇌명","g":"전설","t":[],"p":"무기","j":"공용"},"눈먼분노":{"n":"눈 먼 분노","g":"전설","t":[],"p":"무기","j":"공용"},"눈부신잔영":{"n":"눈부신 잔영","g":"전설","t":["원형"],"p":"무기","j":"공용"},"대군주+":{"n":"대군주+","g":"전설","t":["원형"],"p":"무기","j":"공용"},"독사+":{"n":"독사+","g":"전설","t":[],"p":"무기","j":"공용"},"돌비늘독사":{"n":"돌비늘 독사","g":"전설","t":["고대"],"p":"무기","j":"공용"},"두갈래뿔":{"n":"두 갈래 뿔","g":"전설","t":["원형"],"p":"무기","j":"공용"},"뒤틀린칼날":{"n":"뒤틀린 칼날","g":"전설","t":[],"p":"무기","j":"공용"},"마법탐구가":{"n":"마법 탐구가","g":"전설","t":[],"p":"무기","j":"공용"},"마지막자비":{"n":"마지막 자비","g":"전설","t":[],"p":"무기","j":"공용"},"망각+":{"n":"망각+","g":"전설","t":[],"p":"무기","j":"공용"},"망령군마":{"n":"망령 군마","g":"전설","t":["고대"],"p":"무기","j":"공용"},"명암":{"n":"명암","g":"전설","t":[],"p":"무기","j":"공용"},"몰아치는바람":{"n":"몰아치는 바람","g":"전설","t":[],"p":"무기","j":"공용"},"무거운일격":{"n":"무거운 일격","g":"전설","t":["고대"],"p":"무기","j":"공용"},"무명기사":{"n":"무명 기사","g":"전설","t":["고대"],"p":"무기","j":"공용"},"무수한궤적":{"n":"무수한 궤적","g":"전설","t":[],"p":"무기","j":"공용"},"무수한담금질":{"n":"무수한 담금질","g":"전설","t":[],"p":"무기","j":"공용"},"물결치는날":{"n":"물결치는 날","g":"전설","t":[],"p":"무기","j":"공용"},"바위칼날":{"n":"바위 칼날","g":"전설","t":["원형"],"p":"무기","j":"공용"},"밤+":{"n":"밤+","g":"전설","t":[],"p":"무기","j":"공용"},"부식":{"n":"부식","g":"전설","t":["고대"],"p":"무기","j":"공용"},"부패+":{"n":"부패+","g":"전설","t":["원형"],"p":"무기","j":"공용"},"불길":{"n":"불길","g":"전설","t":[],"p":"무기","j":"공용"},"비틀린송곳니":{"n":"비틀린 송곳니","g":"전설","t":["고대"],"p":"무기","j":"공용"},"살아있는번갯불":{"n":"살아있는 번갯불","g":"전설","t":[],"p":"무기","j":"공용"},"서리바람+":{"n":"서리바람+","g":"전설","t":[],"p":"무기","j":"공용"},"암운+":{"n":"암운+","g":"전설","t":["원형"],"p":"무기","j":"공용"},"야수+":{"n":"야수+","g":"전설","t":[],"p":"무기","j":"공용"},"억눌린충동":{"n":"억눌린 충동","g":"전설","t":["원형"],"p":"무기","j":"공용"},"역병+":{"n":"역병+","g":"전설","t":[],"p":"무기","j":"공용"},"영웅":{"n":"영웅","g":"전설","t":[],"p":"무기","j":"공용"},"영혼수확자":{"n":"영혼 수확자","g":"전설","t":[],"p":"무기","j":"공용"},"옛검투사":{"n":"옛 검투사","g":"전설","t":[],"p":"무기","j":"공용"},"옛마법사":{"n":"옛 마법사","g":"전설","t":[],"p":"무기","j":"공용"},"오랜광기":{"n":"오랜 광기","g":"전설","t":["원형"],"p":"무기","j":"공용"},"유령용":{"n":"유령 용","g":"전설","t":["고대"],"p":"무기","j":"공용"},"은둔자+":{"n":"은둔자+","g":"전설","t":[],"p":"무기","j":"공용"},"잊힌시대":{"n":"잊힌 시대","g":"전설","t":[],"p":"무기","j":"공용"},"조화":{"n":"조화","g":"전설","t":[],"p":"무기","j":"공용"},"종언+":{"n":"종언+","g":"전설","t":[],"p":"무기","j":"공용"},"질풍+":{"n":"질풍+","g":"전설","t":[],"p":"무기","j":"공용"},"집행자":{"n":"집행자","g":"전설","t":[],"p":"무기","j":"공용"},"차오르는안개":{"n":"차오르는 안개","g":"전설","t":[],"p":"무기","j":"공용"},"창백한기수":{"n":"창백한 기수","g":"전설","t":["원형"],"p":"무기","j":"공용"},"천자루검":{"n":"천 자루 검","g":"전설","t":[],"p":"무기","j":"공용"},"천체정렬":{"n":"천체 정렬","g":"전설","t":[],"p":"무기","j":"공용"},"추적자":{"n":"추적자","g":"전설","t":["원형"],"p":"무기","j":"공용"},"타오르는불씨":{"n":"타오르는 불씨","g":"전설","t":[],"p":"무기","j":"공용"},"타오르는영광":{"n":"타오르는 영광","g":"전설","t":["원형"],"p":"무기","j":"공용"},"투사+":{"n":"투사+","g":"전설","t":[],"p":"무기","j":"공용"},"파괴자+":{"n":"파괴자+","g":"전설","t":[],"p":"무기","j":"공용"},"파열":{"n":"파열","g":"전설","t":[],"p":"무기","j":"공용"},"폭군":{"n":"폭군","g":"전설","t":[],"p":"무기","j":"공용"},"핏빛사냥개":{"n":"핏빛 사냥개","g":"전설","t":["고대"],"p":"무기","j":"공용"},"햇살+":{"n":"햇살+","g":"전설","t":["원형"],"p":"무기","j":"공용"},"환영까마귀":{"n":"환영 까마귀","g":"전설","t":["고대"],"p":"무기","j":"공용"},"간교함":{"n":"간교함","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"갈라진땅":{"n":"갈라진 땅","g":"전설","t":[],"p":"엠블럼","j":"공용"},"강렬함+":{"n":"강렬함+","g":"전설","t":[],"p":"엠블럼","j":"공용"},"결의에찬":{"n":"결의에 찬","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"고결함":{"n":"고결함","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"과격함":{"n":"과격함","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"광폭함+":{"n":"광폭함+","g":"전설","t":[],"p":"엠블럼","j":"공용"},"굳건함+":{"n":"굳건함+","g":"전설","t":[],"p":"엠블럼","j":"공용"},"날쌤+":{"n":"날쌤+","g":"전설","t":[],"p":"엠블럼","j":"공용"},"냉혹함":{"n":"냉혹함","g":"전설","t":[],"p":"엠블럼","j":"공용"},"녹아내린대지":{"n":"녹아내린 대지","g":"전설","t":[],"p":"엠블럼","j":"공용"},"다섯번째계절":{"n":"다섯 번째 계절","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"대마법사":{"n":"대마법사","g":"전설","t":[],"p":"엠블럼","j":"공용"},"무자비한포식자":{"n":"무자비한 포식자","g":"전설","t":[],"p":"엠블럼","j":"공용"},"백금천칭":{"n":"백금 천칭","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"변덕스러움":{"n":"변덕스러움","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"부서진하늘":{"n":"부서진 하늘","g":"전설","t":[],"p":"엠블럼","j":"공용"},"빛바랜별":{"n":"빛바랜 별","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"산맥군주":{"n":"산맥 군주","g":"전설","t":[],"p":"엠블럼","j":"공용"},"순수한어둠":{"n":"순수한 어둠","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"순수한힘":{"n":"순수한 힘","g":"전설","t":[],"p":"엠블럼","j":"공용"},"아득한빛":{"n":"아득한 빛","g":"전설","t":[],"p":"엠블럼","j":"공용"},"여신의가호":{"n":"여신의 가호","g":"전설","t":[],"p":"엠블럼","j":"공용"},"여신의권능":{"n":"여신의 권능","g":"전설","t":[],"p":"엠블럼","j":"공용"},"영원한밤":{"n":"영원한 밤","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"위대함":{"n":"위대함","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"인도하는빛":{"n":"인도하는 빛","g":"전설","t":[],"p":"엠블럼","j":"공용"},"지혜로움":{"n":"지혜로움","g":"전설","t":[],"p":"엠블럼","j":"공용"},"찬란함":{"n":"찬란함","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"초월":{"n":"초월","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"축복받은":{"n":"축복받은","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"침묵":{"n":"침묵","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"태초":{"n":"태초","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"해방":{"n":"해방","g":"전설","t":["원형"],"p":"엠블럼","j":"공용"},"현란함":{"n":"현란함","g":"전설","t":[],"p":"엠블럼","j":"공용"},"흉포함":{"n":"흉포함","g":"전설","t":["고대"],"p":"엠블럼","j":"공용"},"흩날리는검":{"n":"흩날리는 검","g":"전설","t":[],"p":"엠블럼","j":"공용"},"가시돋친수의":{"n":"가시 돋친 수의","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"갈퀴발톱+":{"n":"갈퀴발톱+","g":"전설","t":[],"p":"방어구","j":"공용"},"강철갑각":{"n":"강철 갑각","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"거두는손길":{"n":"거두는 손길","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"거센소나기":{"n":"거센 소나기","g":"전설","t":[],"p":"방어구","j":"공용"},"거인의팔":{"n":"거인의 팔","g":"전설","t":[],"p":"방어구","j":"공용"},"검은불길":{"n":"검은 불길","g":"전설","t":[],"p":"방어구","j":"공용"},"검은서약":{"n":"검은 서약","g":"전설","t":[],"p":"방어구","j":"공용"},"검호":{"n":"검호","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"격통+":{"n":"격통+","g":"전설","t":[],"p":"방어구","j":"공용"},"계승자":{"n":"계승자","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"고대수호자":{"n":"고대 수호자","g":"전설","t":[],"p":"방어구","j":"공용"},"고요한바람":{"n":"고요한 바람","g":"전설","t":[],"p":"방어구","j":"궁수"},"공명하는수정":{"n":"공명하는 수정","g":"전설","t":[],"p":"방어구","j":"공용"},"공성전차":{"n":"공성 전차","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"공세+":{"n":"공세+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"공허":{"n":"공허","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"과충전":{"n":"과충전","g":"전설","t":[],"p":"방어구","j":"공용"},"괴력":{"n":"괴력","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"괴수사냥꾼":{"n":"괴수 사냥꾼","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"교차하는사슬":{"n":"교차하는 사슬","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"굶주린칼날":{"n":"굶주린 칼날","g":"전설","t":[],"p":"방어구","j":"공용"},"그믐달":{"n":"그믐달","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"극야":{"n":"극야","g":"전설","t":[],"p":"방어구","j":"공용"},"근위병+":{"n":"근위병+","g":"전설","t":[],"p":"방어구","j":"공용"},"금간봉인":{"n":"금 간 봉인","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"금지된계약":{"n":"금지된 계약","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"긍지":{"n":"긍지","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"기본기":{"n":"기본기","g":"전설","t":[],"p":"방어구","j":"공용"},"기본기+":{"n":"기본기+","g":"전설","t":[],"p":"방어구","j":"공용"},"기사단장":{"n":"기사단장","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"깃털달린뱀":{"n":"깃털 달린 뱀","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"깨달음":{"n":"깨달음","g":"전설","t":[],"p":"방어구","j":"공용"},"끓는피":{"n":"끓는 피","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"끝없는활력":{"n":"끝없는 활력","g":"전설","t":[],"p":"방어구","j":"공용"},"나무껍질":{"n":"나무 껍질","g":"전설","t":[],"p":"방어구","j":"공용"},"나무사슴":{"n":"나무 사슴","g":"전설","t":[],"p":"방어구","j":"공용"},"난투+":{"n":"난투+","g":"전설","t":[],"p":"방어구","j":"공용"},"날선적의":{"n":"날 선 적의","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"날뛰는불꽃":{"n":"날뛰는 불꽃","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"네갈래창":{"n":"네 갈래 창","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"녹슨방패":{"n":"녹슨 방패","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"눈먼예언자":{"n":"눈 먼 예언자","g":"전설","t":[],"p":"방어구","j":"공용"},"눈부신파멸":{"n":"눈부신 파멸","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"다가오는죽음":{"n":"다가오는 죽음","g":"전설","t":[],"p":"방어구","j":"공용"},"단조된빛":{"n":"단조된 빛","g":"전설","t":[],"p":"방어구","j":"공용"},"독안개":{"n":"독 안개","g":"전설","t":[],"p":"방어구","j":"공용"},"돌심장":{"n":"돌 심장","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"돌격대장+":{"n":"돌격대장+","g":"전설","t":[],"p":"방어구","j":"공용"},"들불":{"n":"들불","g":"전설","t":[],"p":"방어구","j":"공용"},"등대지기":{"n":"등대지기","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"땅울림":{"n":"땅울림","g":"전설","t":[],"p":"방어구","j":"공용"},"마나격류":{"n":"마나 격류","g":"전설","t":[],"p":"방어구","j":"공용"},"마지막겨울":{"n":"마지막 겨울","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"맹세+":{"n":"맹세+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"메마른땅":{"n":"메마른 땅","g":"전설","t":[],"p":"방어구","j":"공용"},"명사수":{"n":"명사수","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"모래폭풍":{"n":"모래 폭풍","g":"전설","t":[],"p":"방어구","j":"공용"},"무게추":{"n":"무게추","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"무너진경계":{"n":"무너진 경계","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"무덤지기+":{"n":"무덤지기+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"무도가+":{"n":"무도가+","g":"전설","t":[],"p":"방어구","j":"공용"},"무리군주":{"n":"무리 군주","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"무법자":{"n":"무법자","g":"전설","t":[],"p":"방어구","j":"공용"},"무한한탐욕":{"n":"무한한 탐욕","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"바다뱀":{"n":"바다뱀","g":"전설","t":[],"p":"방어구","j":"공용"},"바다뱀+":{"n":"바다뱀+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"바람화살":{"n":"바람 화살","g":"전설","t":[],"p":"방어구","j":"공용"},"바위감시자":{"n":"바위 감시자","g":"전설","t":[],"p":"방어구","j":"공용"},"바위거인":{"n":"바위 거인","g":"전설","t":[],"p":"방어구","j":"공용"},"반작용":{"n":"반작용","g":"전설","t":[],"p":"방어구","j":"공용"},"방랑기사":{"n":"방랑 기사","g":"전설","t":[],"p":"방어구","j":"공용"},"방호+":{"n":"방호+","g":"전설","t":[],"p":"방어구","j":"공용"},"번개숨결":{"n":"번개 숨결","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"번개채찍":{"n":"번개 채찍","g":"전설","t":[],"p":"방어구","j":"공용"},"별바라기":{"n":"별바라기","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"복수":{"n":"복수","g":"전설","t":[],"p":"방어구","j":"공용"},"복수+":{"n":"복수+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"볼록거울":{"n":"볼록 거울","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"봉인술사":{"n":"봉인술사","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"부서진왕관":{"n":"부서진 왕관","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"분쇄+":{"n":"분쇄+","g":"전설","t":[],"p":"방어구","j":"공용"},"불사":{"n":"불사","g":"전설","t":[],"p":"방어구","j":"공용"},"불안정한힘":{"n":"불안정한 힘","g":"전설","t":[],"p":"방어구","j":"공용"},"불완전한끝":{"n":"불완전한 끝","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"불을머금은망치":{"n":"불을 머금은 망치","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"붉은맹약":{"n":"붉은 맹약","g":"전설","t":[],"p":"방어구","j":"공용"},"붕괴하는별":{"n":"붕괴하는 별","g":"전설","t":[],"p":"방어구","j":"공용"},"비늘덮인현자":{"n":"비늘 덮인 현자","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"비열한일격":{"n":"비열한 일격","g":"전설","t":[],"p":"방어구","j":"공용"},"비정한승부사":{"n":"비정한 승부사","g":"전설","t":[],"p":"방어구","j":"도적"},"빗발치는화염":{"n":"빗발치는 화염","g":"전설","t":[],"p":"방어구","j":"공용"},"빛살+":{"n":"빛살+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"뼈인장":{"n":"뼈 인장","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"사냥꾼":{"n":"사냥꾼","g":"전설","t":[],"p":"방어구","j":"공용"},"사멸":{"n":"사멸","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"산들바람":{"n":"산들바람","g":"전설","t":[],"p":"방어구","j":"공용"},"산울림":{"n":"산울림","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"새벽별":{"n":"새벽별","g":"전설","t":[],"p":"방어구","j":"공용"},"생명+":{"n":"생명+","g":"전설","t":[],"p":"방어구","j":"공용"},"생존본능":{"n":"생존 본능","g":"전설","t":[],"p":"방어구","j":"공용"},"서광":{"n":"서광","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"선봉장":{"n":"선봉장","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"설산":{"n":"설산","g":"전설","t":[],"p":"방어구","j":"공용"},"섬세한손놀림":{"n":"섬세한 손놀림","g":"전설","t":[],"p":"방어구","j":"공용"},"섭정":{"n":"섭정","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"성역+":{"n":"성역+","g":"전설","t":[],"p":"방어구","j":"공용"},"성운":{"n":"성운","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"성채+":{"n":"성채+","g":"전설","t":[],"p":"방어구","j":"공용"},"소환사":{"n":"소환사","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"쇄도+":{"n":"쇄도+","g":"전설","t":[],"p":"방어구","j":"공용"},"쇄빙":{"n":"쇄빙","g":"전설","t":[],"p":"방어구","j":"공용"},"쇠약+":{"n":"쇠약+","g":"전설","t":[],"p":"방어구","j":"공용"},"수정꽃잎":{"n":"수정 꽃잎","g":"전설","t":[],"p":"방어구","j":"공용"},"수호자":{"n":"수호자","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"순은거울":{"n":"순은 거울","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"숲길잡이":{"n":"숲 길잡이","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"스며드는그림자":{"n":"스며드는 그림자","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"스치는가을":{"n":"스치는 가을","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"승전":{"n":"승전","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"신성":{"n":"신성","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"신성한수양":{"n":"신성한 수양","g":"전설","t":[],"p":"방어구","j":"힐러"},"신성한칙령":{"n":"신성한 칙령","g":"전설","t":[],"p":"방어구","j":"공용"},"신전기사":{"n":"신전 기사","g":"전설","t":[],"p":"방어구","j":"공용"},"싸움꾼":{"n":"싸움꾼","g":"전설","t":[],"p":"방어구","j":"공용"},"싹쓸바람":{"n":"싹쓸바람","g":"전설","t":[],"p":"방어구","j":"공용"},"쌍둥이별":{"n":"쌍둥이 별","g":"전설","t":[],"p":"방어구","j":"공용"},"쏟아진불길":{"n":"쏟아진 불길","g":"전설","t":[],"p":"방어구","j":"공용"},"쐐기":{"n":"쐐기","g":"전설","t":[],"p":"방어구","j":"공용"},"아귀":{"n":"아귀","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"악몽":{"n":"악몽","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"악의":{"n":"악의","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"안정+":{"n":"안정+","g":"전설","t":[],"p":"방어구","j":"공용"},"압도적인힘":{"n":"압도적인 힘","g":"전설","t":[],"p":"방어구","j":"공용"},"약탈자":{"n":"약탈자","g":"전설","t":[],"p":"방어구","j":"공용"},"어두운징조":{"n":"어두운 징조","g":"전설","t":[],"p":"방어구","j":"공용"},"얼어붙은불꽃":{"n":"얼어붙은 불꽃","g":"전설","t":[],"p":"방어구","j":"공용"},"얼어붙음+":{"n":"얼어붙음+","g":"전설","t":[],"p":"방어구","j":"공용"},"얼음발톱":{"n":"얼음 발톱","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"엄습하는그림자":{"n":"엄습하는 그림자","g":"전설","t":[],"p":"방어구","j":"공용"},"에메랄드숲":{"n":"에메랄드 숲","g":"전설","t":[],"p":"방어구","j":"공용"},"여름":{"n":"여름","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"여명+":{"n":"여명+","g":"전설","t":[],"p":"방어구","j":"공용"},"역린":{"n":"역린","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"연승":{"n":"연승","g":"전설","t":[],"p":"방어구","j":"공용"},"열의":{"n":"열의","g":"전설","t":[],"p":"방어구","j":"공용"},"열의+":{"n":"열의+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"영구동토":{"n":"영구 동토","g":"전설","t":[],"p":"방어구","j":"공용"},"영혼약탈자":{"n":"영혼 약탈자","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"오목거울":{"n":"오목 거울","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"요정무리":{"n":"요정 무리","g":"전설","t":[],"p":"방어구","j":"공용"},"용병왕":{"n":"용병 왕","g":"전설","t":[],"p":"방어구","j":"공용"},"용암비늘":{"n":"용암 비늘","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"울려퍼지는천둥":{"n":"울려퍼지는 천둥","g":"전설","t":[],"p":"방어구","j":"공용"},"원소조화":{"n":"원소 조화","g":"전설","t":[],"p":"방어구","j":"공용"},"원소술사":{"n":"원소술사","g":"전설","t":[],"p":"방어구","j":"공용"},"위엄":{"n":"위엄","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"유성":{"n":"유성","g":"전설","t":[],"p":"방어구","j":"공용"},"은빛찬가":{"n":"은빛 찬가","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"은빛첨탑":{"n":"은빛 첨탑","g":"전설","t":[],"p":"방어구","j":"공용"},"응징+":{"n":"응징+","g":"전설","t":[],"p":"방어구","j":"공용"},"응축된마력":{"n":"응축된 마력","g":"전설","t":[],"p":"방어구","j":"마법사"},"이면":{"n":"이면","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"이중맹약":{"n":"이중 맹약","g":"전설","t":[],"p":"방어구","j":"공용"},"일렁이는불꽃":{"n":"일렁이는 불꽃","g":"전설","t":[],"p":"방어구","j":"공용"},"잊힌맹약":{"n":"잊힌 맹약","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"잊힌성소":{"n":"잊힌 성소","g":"전설","t":[],"p":"방어구","j":"공용"},"잠든땅":{"n":"잠든 땅","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"잠들지않는불":{"n":"잠들지 않는 불","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"잿빛장막":{"n":"잿빛 장막","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"저격+":{"n":"저격+","g":"전설","t":[],"p":"방어구","j":"공용"},"저무는달":{"n":"저무는 달","g":"전설","t":[],"p":"방어구","j":"공용"},"전령":{"n":"전령","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"전율하는악상":{"n":"전율하는 악상","g":"전설","t":[],"p":"방어구","j":"음유시인"},"절개+":{"n":"절개+","g":"전설","t":[],"p":"방어구","j":"공용"},"정복자":{"n":"정복자","g":"전설","t":[],"p":"방어구","j":"공용"},"정복자+":{"n":"정복자+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"제물+":{"n":"제물+","g":"전설","t":[],"p":"방어구","j":"공용"},"죄어오는한기":{"n":"죄어오는 한기","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"주문매듭":{"n":"주문 매듭","g":"전설","t":[],"p":"방어구","j":"공용"},"준비된자":{"n":"준비된 자","g":"전설","t":[],"p":"방어구","j":"공용"},"지휘관":{"n":"지휘관","g":"전설","t":[],"p":"방어구","j":"공용"},"집념+":{"n":"집념+","g":"전설","t":[],"p":"방어구","j":"공용"},"집정관":{"n":"집정관","g":"전설","t":[],"p":"방어구","j":"공용"},"창백한섬광":{"n":"창백한 섬광","g":"전설","t":[],"p":"방어구","j":"공용"},"천공의화로":{"n":"천공의 화로","g":"전설","t":[],"p":"방어구","j":"공용"},"첫번째서약":{"n":"첫 번째 서약","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"초기+":{"n":"초기+","g":"전설","t":[],"p":"방어구","j":"공용"},"초신성":{"n":"초신성","g":"전설","t":[],"p":"방어구","j":"공용"},"초자연+":{"n":"초자연+","g":"전설","t":[],"p":"방어구","j":"공용"},"침묵하는산":{"n":"침묵하는 산","g":"전설","t":[],"p":"방어구","j":"공용"},"침식+":{"n":"침식+","g":"전설","t":[],"p":"방어구","j":"공용"},"칼날보루":{"n":"칼날 보루","g":"전설","t":[],"p":"방어구","j":"전사"},"칼바람":{"n":"칼바람","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"타오르는심장":{"n":"타오르는 심장","g":"전설","t":[],"p":"방어구","j":"공용"},"태양":{"n":"태양","g":"전설","t":[],"p":"방어구","j":"공용"},"파멸+":{"n":"파멸+","g":"전설","t":[],"p":"방어구","j":"공용"},"파멸의낙인":{"n":"파멸의 낙인","g":"전설","t":[],"p":"방어구","j":"공용"},"평원방랑자":{"n":"평원 방랑자","g":"전설","t":[],"p":"방어구","j":"공용"},"폭식":{"n":"폭식","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"폭염":{"n":"폭염","g":"전설","t":[],"p":"방어구","j":"공용"},"폭염+":{"n":"폭염+","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"폭풍구름":{"n":"폭풍 구름","g":"전설","t":[],"p":"방어구","j":"공용"},"폭풍+":{"n":"폭풍+","g":"전설","t":[],"p":"방어구","j":"공용"},"푸른거목":{"n":"푸른 거목","g":"전설","t":[],"p":"방어구","j":"공용"},"필사+":{"n":"필사+","g":"전설","t":[],"p":"방어구","j":"공용"},"하얀폭군":{"n":"하얀 폭군","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"해결사+":{"n":"해결사+","g":"전설","t":[],"p":"방어구","j":"공용"},"혜성":{"n":"혜성","g":"전설","t":["고대"],"p":"방어구","j":"공용"},"혼돈":{"n":"혼돈","g":"전설","t":[],"p":"방어구","j":"공용"},"환영+":{"n":"환영+","g":"전설","t":[],"p":"방어구","j":"공용"},"황금들판":{"n":"황금 들판","g":"전설","t":[],"p":"방어구","j":"공용"},"황동날개":{"n":"황동 날개","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"황폐+":{"n":"황폐+","g":"전설","t":[],"p":"방어구","j":"공용"},"황혼":{"n":"황혼","g":"전설","t":[],"p":"방어구","j":"공용"},"횃불":{"n":"횃불","g":"전설","t":[],"p":"방어구","j":"공용"},"흉포한의지":{"n":"흉포한 의지","g":"전설","t":[],"p":"방어구","j":"공용"},"흐릿한형상":{"n":"흐릿한 형상","g":"전설","t":["원형"],"p":"방어구","j":"공용"},"흡혈+":{"n":"흡혈+","g":"전설","t":[],"p":"방어구","j":"공용"},"가벼운몸놀림":{"n":"가벼운 몸놀림","g":"전설","t":["신규"],"p":"장신구","j":"댄서"},"가호":{"n":"가호","g":"전설","t":[],"p":"장신구","j":"힐러"},"가호+":{"n":"가호+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"간결함+":{"n":"간결함+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"갈채+":{"n":"갈채+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"감쌈+":{"n":"감쌈+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"감전+":{"n":"감전+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"강격+":{"n":"강격+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"강습":{"n":"강습","g":"전설","t":["신규"],"p":"장신구","j":"듀얼블레이드"},"강화+":{"n":"강화+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"개화+":{"n":"개화+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"검투사":{"n":"검투사","g":"전설","t":[],"p":"장신구","j":"전사"},"검투사+":{"n":"검투사+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"겨울+":{"n":"겨울+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"격돌":{"n":"격돌","g":"전설","t":[],"p":"장신구","j":"기사"},"격돌+":{"n":"격돌+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"격파+":{"n":"격파+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"결속+":{"n":"결속+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"결의+":{"n":"결의+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"고갈+":{"n":"고갈+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"고동침+":{"n":"고동침+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"고드름+":{"n":"고드름+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"고압":{"n":"고압","g":"전설","t":["신규"],"p":"장신구","j":"석궁사수"},"공명+":{"n":"공명+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"관통+":{"n":"관통+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"광기+":{"n":"광기+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"광륜+":{"n":"광륜+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"광전사+":{"n":"광전사+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"광휘+":{"n":"광휘+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"교차":{"n":"교차","g":"전설","t":[],"p":"장신구","j":"듀얼블레이드"},"교차+":{"n":"교차+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"교활함+":{"n":"교활함+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"구속":{"n":"구속","g":"전설","t":[],"p":"장신구","j":"암흑술사"},"구속+":{"n":"구속+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"균열+":{"n":"균열+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"극점+":{"n":"극점+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"급습+":{"n":"급습+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"기만+":{"n":"기만+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"기본+":{"n":"기본+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"깜빡임+":{"n":"깜빡임+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"꿰뚫음":{"n":"꿰뚫음","g":"전설","t":[],"p":"장신구","j":"석궁사수"},"꿰뚫음+":{"n":"꿰뚫음+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"끈질김+":{"n":"끈질김+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"끝없는공세":{"n":"끝없는 공세","g":"전설","t":["신규"],"p":"장신구","j":"기사"},"나락":{"n":"나락","g":"전설","t":[],"p":"장신구","j":"암흑술사"},"나락+":{"n":"나락+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"나비+":{"n":"나비+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"나선":{"n":"나선","g":"전설","t":[],"p":"장신구","j":"궁수"},"나선+":{"n":"나선+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"낙뢰+":{"n":"낙뢰+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"낙화+":{"n":"낙화+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"날개+":{"n":"날개+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"날렵함+":{"n":"날렵함+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"내상+":{"n":"내상+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"뇌정+":{"n":"뇌정+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"다가옴+":{"n":"다가옴+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"닻+":{"n":"닻+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"대지파괴자":{"n":"대지 파괴자","g":"전설","t":["신규"],"p":"장신구","j":"대검전사"},"덫":{"n":"덫","g":"전설","t":[],"p":"장신구","j":"도적"},"덫+":{"n":"덫+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"도관+":{"n":"도관+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"도약+":{"n":"도약+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"독무+":{"n":"독무+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"독성+":{"n":"독성+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"돌개+":{"n":"돌개+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"돌격+":{"n":"돌격+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"돌진+":{"n":"돌진+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"돌파":{"n":"돌파","g":"전설","t":[],"p":"장신구","j":"기사"},"돌파+":{"n":"돌파+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"등불":{"n":"등불","g":"전설","t":[],"p":"장신구","j":"수도사"},"등불+":{"n":"등불+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"땅거미+":{"n":"땅거미+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"매+":{"n":"매+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"매혹+":{"n":"매혹+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"맹공+":{"n":"맹공+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"맹렬+":{"n":"맹렬+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"맹약+":{"n":"맹약+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"맹위":{"n":"맹위","g":"전설","t":["신규"],"p":"장신구","j":"전사"},"명예":{"n":"명예","g":"전설","t":[],"p":"장신구","j":"기사"},"명예+":{"n":"명예+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"몰아침+":{"n":"몰아침+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"무너짐+":{"n":"무너짐+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"무아+":{"n":"무아+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"무자비":{"n":"무자비","g":"전설","t":[],"p":"장신구","j":"대검전사"},"무자비+":{"n":"무자비+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"무한한힘":{"n":"무한한 힘","g":"전설","t":["신규"],"p":"장신구","j":"전격술사"},"무희+":{"n":"무희+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"물결+":{"n":"물결+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"박애+":{"n":"박애+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"반격+":{"n":"반격+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"반전+":{"n":"반전+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"발걸음+":{"n":"발걸음+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"발화+":{"n":"발화+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"방전+":{"n":"방전+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"방해+":{"n":"방해+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"벼락+":{"n":"벼락+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"변주+":{"n":"변주+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"보름달+":{"n":"보름달+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"봉쇄+":{"n":"봉쇄+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"북풍+":{"n":"북풍+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"분노+":{"n":"분노+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"분출+":{"n":"분출+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"불기둥+":{"n":"불기둥+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"불씨+":{"n":"불씨+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"불타는별":{"n":"불타는 별","g":"전설","t":["신규"],"p":"장신구","j":"화염술사"},"붕괴+":{"n":"붕괴+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"비연+":{"n":"비연+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"빙검+":{"n":"빙검+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"빙창":{"n":"빙창","g":"전설","t":[],"p":"장신구","j":"마법사"},"빙창+":{"n":"빙창+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"빙하+":{"n":"빙하+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"빛나는손길":{"n":"빛나는 손길","g":"전설","t":["신규"],"p":"장신구","j":"사제"},"빛무리+":{"n":"빛무리+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"빛줄기+":{"n":"빛줄기+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"산뜻함+":{"n":"산뜻함+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"산사태+":{"n":"산사태+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"산탄+":{"n":"산탄+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"서리가시+":{"n":"서리가시+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"서약+":{"n":"서약+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"설원":{"n":"설원","g":"전설","t":[],"p":"장신구","j":"빙결술사"},"설원+":{"n":"설원+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"섬광+":{"n":"섬광+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"성전+":{"n":"성전+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"속박+":{"n":"속박+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"속주+":{"n":"속주+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"속행+":{"n":"속행+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"수레바퀴+":{"n":"수레바퀴+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"수정+":{"n":"수정+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"순발력+":{"n":"순발력+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"순환":{"n":"순환","g":"전설","t":[],"p":"장신구","j":"악사"},"순환+":{"n":"순환+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"승천":{"n":"승천","g":"전설","t":[],"p":"장신구","j":"격투가"},"승천+":{"n":"승천+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"심연+":{"n":"심연+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"심판+":{"n":"심판+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"암석+":{"n":"암석+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"압박+":{"n":"압박+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"약점+":{"n":"약점+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"억압+":{"n":"억압+","g":"전설","t":["원형"],"p":"장신구","j":"힐러"},"얼어붙은바람":{"n":"얼어붙은 바람","g":"전설","t":["신규"],"p":"장신구","j":"빙결술사"},"업화+":{"n":"업화+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"역장+":{"n":"역장+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"연쇄+":{"n":"연쇄+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"열상+":{"n":"열상+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"열풍+":{"n":"열풍+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"열혈+":{"n":"열혈+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"염원":{"n":"염원","g":"전설","t":["신규"],"p":"장신구","j":"수도사"},"영광":{"n":"영광","g":"전설","t":["신규"],"p":"장신구","j":"힐러"},"오로라+":{"n":"오로라+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"용기":{"n":"용기","g":"전설","t":[],"p":"장신구","j":"기사"},"용기+":{"n":"용기+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"우레+":{"n":"우레+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"운석+":{"n":"운석+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"유도":{"n":"유도","g":"전설","t":["신규"],"p":"장신구","j":"장궁병"},"응보+":{"n":"응보+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"이중주+":{"n":"이중주+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"인과+":{"n":"인과+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"일도양단":{"n":"일도양단","g":"전설","t":["신규"],"p":"장신구","j":"검술사"},"일섬+":{"n":"일섬+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"잔상":{"n":"잔상","g":"전설","t":["신규"],"p":"장신구","j":"궁수"},"장막+":{"n":"장막+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"재빠른+":{"n":"재빠른+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"재치+":{"n":"재치+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"잿더미+":{"n":"잿더미+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"전류+":{"n":"전류+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"전진+":{"n":"전진+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"전환+":{"n":"전환+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"절단+":{"n":"절단+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"절정":{"n":"절정","g":"전설","t":["신규"],"p":"장신구","j":"악사"},"절제+":{"n":"절제+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"정열+":{"n":"정열+","g":"전설","t":["원형"],"p":"장신구","j":"댄서"},"정화+":{"n":"정화+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"제사장+":{"n":"제사장+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"조롱+":{"n":"조롱+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"조율+":{"n":"조율+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"종말":{"n":"종말","g":"전설","t":["신규"],"p":"장신구","j":"마법사"},"종장+":{"n":"종장+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"주입+":{"n":"주입+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"중검":{"n":"중검","g":"전설","t":[],"p":"장신구","j":"검술사"},"중검+":{"n":"중검+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"즉흥+":{"n":"즉흥+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"증폭+":{"n":"증폭+","g":"전설","t":["원형"],"p":"장신구","j":"마법사"},"지진":{"n":"지진","g":"전설","t":[],"p":"장신구","j":"기사"},"지진+":{"n":"지진+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"질주+":{"n":"질주+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"집중+":{"n":"집중+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"집행":{"n":"집행","g":"전설","t":[],"p":"장신구","j":"사제"},"집행+":{"n":"집행+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"착취+":{"n":"착취+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"찰나":{"n":"찰나","g":"전설","t":["신규"],"p":"장신구","j":"도적"},"참격+":{"n":"참격+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"천둥+":{"n":"천둥+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"천침+":{"n":"천침+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"청염+":{"n":"청염+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"초음파+":{"n":"초음파+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"추적+":{"n":"추적+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"축복+":{"n":"축복+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"축성+":{"n":"축성+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"충돌+":{"n":"충돌+","g":"전설","t":["원형"],"p":"장신구","j":"격투가"},"치명적+":{"n":"치명적+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"치밀함+":{"n":"치밀함+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"타락+":{"n":"타락+","g":"전설","t":["원형"],"p":"장신구","j":"암흑술사"},"탄력+":{"n":"탄력+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"탈출+":{"n":"탈출+","g":"전설","t":["원형"],"p":"장신구","j":"궁수"},"텅빈제단":{"n":"텅 빈 제단","g":"전설","t":["신규"],"p":"장신구","j":"암흑술사"},"투척+":{"n":"투척+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"투혼":{"n":"투혼","g":"전설","t":["신규"],"p":"장신구","j":"격투가"},"파쇄+":{"n":"파쇄+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"파편+":{"n":"파편+","g":"전설","t":["원형"],"p":"장신구","j":"빙결술사"},"패기+":{"n":"패기+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"평정+":{"n":"평정+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"포효+":{"n":"포효+","g":"전설","t":["원형"],"p":"장신구","j":"전사"},"폭격":{"n":"폭격","g":"전설","t":[],"p":"장신구","j":"화염술사"},"폭격+":{"n":"폭격+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"폭발+":{"n":"폭발+","g":"전설","t":["원형"],"p":"장신구","j":"도적"},"폭풍우":{"n":"폭풍우","g":"전설","t":[],"p":"장신구","j":"전격술사"},"폭풍우+":{"n":"폭풍우+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"피바람+":{"n":"피바람+","g":"전설","t":["원형"],"p":"장신구","j":"검술사"},"합주":{"n":"합주","g":"전설","t":[],"p":"장신구","j":"음유시인"},"합주+":{"n":"합주+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"해일+":{"n":"해일+","g":"전설","t":["원형"],"p":"장신구","j":"수도사"},"헌신+":{"n":"헌신+","g":"전설","t":["원형"],"p":"장신구","j":"기사"},"호응":{"n":"호응","g":"전설","t":[],"p":"장신구","j":"장궁병"},"호응+":{"n":"호응+","g":"전설","t":["원형"],"p":"장신구","j":"장궁병"},"화력+":{"n":"화력+","g":"전설","t":["원형"],"p":"장신구","j":"화염술사"},"화약+":{"n":"화약+","g":"전설","t":["원형"],"p":"장신구","j":"석궁사수"},"화음+":{"n":"화음+","g":"전설","t":["원형"],"p":"장신구","j":"음유시인"},"환기+":{"n":"환기+","g":"전설","t":["원형"],"p":"장신구","j":"전격술사"},"환희":{"n":"환희","g":"전설","t":["신규"],"p":"장신구","j":"음유시인"},"회심+":{"n":"회심+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"회오리+":{"n":"회오리+","g":"전설","t":["원형"],"p":"장신구","j":"듀얼블레이드"},"회전+":{"n":"회전+","g":"전설","t":["원형"],"p":"장신구","j":"대검전사"},"흉성+":{"n":"흉성+","g":"전설","t":["원형"],"p":"장신구","j":"악사"},"희생+":{"n":"희생+","g":"전설","t":["원형"],"p":"장신구","j":"사제"},"강철":{"n":"강철","g":"에픽","t":[],"p":"무기","j":"공용"},"검무":{"n":"검무","g":"에픽","t":[],"p":"무기","j":"공용"},"격노":{"n":"격노","g":"에픽","t":[],"p":"무기","j":"공용"},"격전":{"n":"격전","g":"에픽","t":[],"p":"무기","j":"공용"},"결투":{"n":"결투","g":"에픽","t":[],"p":"무기","j":"공용"},"경이":{"n":"경이","g":"에픽","t":[],"p":"무기","j":"공용"},"고통":{"n":"고통","g":"에픽","t":[],"p":"무기","j":"공용"},"궁극":{"n":"궁극","g":"에픽","t":[],"p":"무기","j":"공용"},"극독":{"n":"극독","g":"에픽","t":[],"p":"무기","j":"공용"},"독사":{"n":"독사","g":"에픽","t":[],"p":"무기","j":"공용"},"망각":{"n":"망각","g":"에픽","t":[],"p":"무기","j":"공용"},"밤":{"n":"밤","g":"에픽","t":[],"p":"무기","j":"공용"},"서리바람":{"n":"서리바람","g":"에픽","t":[],"p":"무기","j":"공용"},"선고":{"n":"선고","g":"에픽","t":[],"p":"무기","j":"공용"},"야수":{"n":"야수","g":"에픽","t":[],"p":"무기","j":"공용"},"역병":{"n":"역병","g":"에픽","t":[],"p":"무기","j":"공용"},"연격":{"n":"연격","g":"에픽","t":[],"p":"무기","j":"공용"},"은둔자":{"n":"은둔자","g":"에픽","t":[],"p":"무기","j":"공용"},"적혈":{"n":"적혈","g":"에픽","t":[],"p":"무기","j":"공용"},"전율":{"n":"전율","g":"에픽","t":[],"p":"무기","j":"공용"},"질풍":{"n":"질풍","g":"에픽","t":[],"p":"무기","j":"공용"},"투사":{"n":"투사","g":"에픽","t":[],"p":"무기","j":"공용"},"파괴자":{"n":"파괴자","g":"에픽","t":[],"p":"무기","j":"공용"},"혹한":{"n":"혹한","g":"에픽","t":[],"p":"무기","j":"공용"},"화염":{"n":"화염","g":"에픽","t":[],"p":"무기","j":"공용"},"강렬함":{"n":"강렬함","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"광폭함":{"n":"광폭함","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"굳건함":{"n":"굳건함","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"기력":{"n":"기력","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"기원":{"n":"기원","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"날쌤":{"n":"날쌤","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"비구름":{"n":"비구름","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"용감함":{"n":"용감함","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"우두머리":{"n":"우두머리","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"쾌검":{"n":"쾌검","g":"에픽","t":[],"p":"엠블럼","j":"공용"},"갈퀴발톱":{"n":"갈퀴발톱","g":"에픽","t":[],"p":"방어구","j":"공용"},"격통":{"n":"격통","g":"에픽","t":[],"p":"방어구","j":"공용"},"결핍":{"n":"결핍","g":"에픽","t":[],"p":"방어구","j":"공용"},"근위병":{"n":"근위병","g":"에픽","t":[],"p":"방어구","j":"공용"},"기습":{"n":"기습","g":"에픽","t":[],"p":"방어구","j":"공용"},"끈기":{"n":"끈기","g":"에픽","t":[],"p":"방어구","j":"공용"},"난투":{"n":"난투","g":"에픽","t":[],"p":"방어구","j":"공용"},"돌격대장":{"n":"돌격대장","g":"에픽","t":[],"p":"방어구","j":"공용"},"무도가":{"n":"무도가","g":"에픽","t":[],"p":"방어구","j":"공용"},"발진":{"n":"발진","g":"에픽","t":[],"p":"방어구","j":"공용"},"방호":{"n":"방호","g":"에픽","t":[],"p":"방어구","j":"공용"},"분쇄":{"n":"분쇄","g":"에픽","t":[],"p":"방어구","j":"공용"},"생명":{"n":"생명","g":"에픽","t":[],"p":"방어구","j":"공용"},"성역":{"n":"성역","g":"에픽","t":[],"p":"방어구","j":"공용"},"성채":{"n":"성채","g":"에픽","t":[],"p":"방어구","j":"공용"},"쇄도":{"n":"쇄도","g":"에픽","t":[],"p":"방어구","j":"공용"},"쇠약":{"n":"쇠약","g":"에픽","t":[],"p":"방어구","j":"공용"},"안정":{"n":"안정","g":"에픽","t":[],"p":"방어구","j":"공용"},"압도":{"n":"압도","g":"에픽","t":[],"p":"방어구","j":"공용"},"얼어붙음":{"n":"얼어붙음","g":"에픽","t":[],"p":"방어구","j":"공용"},"여명":{"n":"여명","g":"에픽","t":[],"p":"방어구","j":"공용"},"영약":{"n":"영약","g":"에픽","t":[],"p":"방어구","j":"공용"},"위협":{"n":"위협","g":"에픽","t":[],"p":"방어구","j":"공용"},"응징":{"n":"응징","g":"에픽","t":[],"p":"방어구","j":"공용"},"저격":{"n":"저격","g":"에픽","t":[],"p":"방어구","j":"공용"},"전술가":{"n":"전술가","g":"에픽","t":[],"p":"방어구","j":"공용"},"절개":{"n":"절개","g":"에픽","t":[],"p":"방어구","j":"공용"},"절망":{"n":"절망","g":"에픽","t":[],"p":"방어구","j":"공용"},"제물":{"n":"제물","g":"에픽","t":[],"p":"방어구","j":"공용"},"집념":{"n":"집념","g":"에픽","t":[],"p":"방어구","j":"공용"},"초기":{"n":"초기","g":"에픽","t":[],"p":"방어구","j":"공용"},"초자연":{"n":"초자연","g":"에픽","t":[],"p":"방어구","j":"공용"},"침식":{"n":"침식","g":"에픽","t":[],"p":"방어구","j":"공용"},"파멸":{"n":"파멸","g":"에픽","t":[],"p":"방어구","j":"공용"},"폭풍":{"n":"폭풍","g":"에픽","t":[],"p":"방어구","j":"공용"},"필사":{"n":"필사","g":"에픽","t":[],"p":"방어구","j":"공용"},"해결사":{"n":"해결사","g":"에픽","t":[],"p":"방어구","j":"공용"},"환영":{"n":"환영","g":"에픽","t":[],"p":"방어구","j":"공용"},"황폐":{"n":"황폐","g":"에픽","t":[],"p":"방어구","j":"공용"},"흡혈":{"n":"흡혈","g":"에픽","t":[],"p":"방어구","j":"공용"},"갈채":{"n":"갈채","g":"에픽","t":[],"p":"장신구","j":"댄서"},"격파":{"n":"격파","g":"에픽","t":[],"p":"장신구","j":"격투가"},"관통":{"n":"관통","g":"에픽","t":[],"p":"장신구","j":"검술사"},"광기":{"n":"광기","g":"에픽","t":[],"p":"장신구","j":"암흑술사"},"광전사":{"n":"광전사","g":"에픽","t":[],"p":"장신구","j":"대검전사"},"균열":{"n":"균열","g":"에픽","t":[],"p":"장신구","j":"석궁사수"},"나비":{"n":"나비","g":"에픽","t":[],"p":"장신구","j":"댄서"},"낙화":{"n":"낙화","g":"에픽","t":[],"p":"장신구","j":"검술사"},"날개":{"n":"날개","g":"에픽","t":[],"p":"장신구","j":"사제"},"닻":{"n":"닻","g":"에픽","t":[],"p":"장신구","j":"궁수"},"도관":{"n":"도관","g":"에픽","t":[],"p":"장신구","j":"전격술사"},"독무":{"n":"독무","g":"에픽","t":[],"p":"장신구","j":"도적"},"돌개":{"n":"돌개","g":"에픽","t":[],"p":"장신구","j":"장궁병"},"돌격":{"n":"돌격","g":"에픽","t":[],"p":"장신구","j":"전사"},"땅거미":{"n":"땅거미","g":"에픽","t":[],"p":"장신구","j":"도적"},"매":{"n":"매","g":"에픽","t":[],"p":"장신구","j":"궁수"},"맹공":{"n":"맹공","g":"에픽","t":[],"p":"장신구","j":"전사"},"반격":{"n":"반격","g":"에픽","t":[],"p":"장신구","j":"대검전사"},"방전":{"n":"방전","g":"에픽","t":[],"p":"장신구","j":"전격술사"},"불씨":{"n":"불씨","g":"에픽","t":[],"p":"장신구","j":"화염술사"},"붕괴":{"n":"붕괴","g":"에픽","t":[],"p":"장신구","j":"전사"},"빙검":{"n":"빙검","g":"에픽","t":[],"p":"장신구","j":"빙결술사"},"빙하":{"n":"빙하","g":"에픽","t":[],"p":"장신구","j":"빙결술사"},"빛무리":{"n":"빛무리","g":"에픽","t":[],"p":"장신구","j":"힐러"},"빛줄기":{"n":"빛줄기","g":"에픽","t":[],"p":"장신구","j":"사제"},"서리가시":{"n":"서리가시","g":"에픽","t":[],"p":"장신구","j":"마법사"},"억압":{"n":"억압","g":"에픽","t":[],"p":"장신구","j":"힐러"},"업화":{"n":"업화","g":"에픽","t":[],"p":"장신구","j":"수도사"},"연쇄":{"n":"연쇄","g":"에픽","t":[],"p":"장신구","j":"석궁사수"},"오로라":{"n":"오로라","g":"에픽","t":[],"p":"장신구","j":"빙결술사"},"운석":{"n":"운석","g":"에픽","t":[],"p":"장신구","j":"마법사"},"응보":{"n":"응보","g":"에픽","t":[],"p":"장신구","j":"수도사"},"일섬":{"n":"일섬","g":"에픽","t":[],"p":"장신구","j":"검술사"},"잿더미":{"n":"잿더미","g":"에픽","t":[],"p":"장신구","j":"화염술사"},"조롱":{"n":"조롱","g":"에픽","t":[],"p":"장신구","j":"음유시인"},"종장":{"n":"종장","g":"에픽","t":[],"p":"장신구","j":"악사"},"질주":{"n":"질주","g":"에픽","t":[],"p":"장신구","j":"듀얼블레이드"},"집중":{"n":"집중","g":"에픽","t":[],"p":"장신구","j":"장궁병"},"청염":{"n":"청염","g":"에픽","t":[],"p":"장신구","j":"화염술사"},"초음파":{"n":"초음파","g":"에픽","t":[],"p":"장신구","j":"장궁병"},"충돌":{"n":"충돌","g":"에픽","t":[],"p":"장신구","j":"격투가"},"치명적":{"n":"치명적","g":"에픽","t":[],"p":"장신구","j":"궁수"},"탄력":{"n":"탄력","g":"에픽","t":[],"p":"장신구","j":"대검전사"},"화약":{"n":"화약","g":"에픽","t":[],"p":"장신구","j":"석궁사수"},"화음":{"n":"화음","g":"에픽","t":[],"p":"장신구","j":"음유시인"},"회오리":{"n":"회오리","g":"에픽","t":[],"p":"장신구","j":"듀얼블레이드"},"흉성":{"n":"흉성","g":"에픽","t":[],"p":"장신구","j":"악사"},"강타":{"n":"강타","g":"엘리트","t":[],"p":"무기","j":"공용"},"난타":{"n":"난타","g":"엘리트","t":[],"p":"무기","j":"공용"},"대결":{"n":"대결","g":"엘리트","t":[],"p":"무기","j":"공용"},"맹독":{"n":"맹독","g":"엘리트","t":[],"p":"무기","j":"공용"},"삭풍":{"n":"삭풍","g":"엘리트","t":[],"p":"무기","j":"공용"},"선혈":{"n":"선혈","g":"엘리트","t":[],"p":"무기","j":"공용"},"은총":{"n":"은총","g":"엘리트","t":[],"p":"무기","j":"공용"},"의식":{"n":"의식","g":"엘리트","t":[],"p":"무기","j":"공용"},"전장":{"n":"전장","g":"엘리트","t":[],"p":"무기","j":"공용"},"철":{"n":"철","g":"엘리트","t":[],"p":"무기","j":"공용"},"확산":{"n":"확산","g":"엘리트","t":[],"p":"무기","j":"공용"},"흑월":{"n":"흑월","g":"엘리트","t":[],"p":"무기","j":"공용"},"강력함":{"n":"강력함","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"강인함":{"n":"강인함","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"기민함":{"n":"기민함","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"기술":{"n":"기술","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"난폭함":{"n":"난폭함","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"바람":{"n":"바람","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"손재주":{"n":"손재주","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"일격":{"n":"일격","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"흐름":{"n":"흐름","g":"엘리트","t":[],"p":"엠블럼","j":"공용"},"갈퀴":{"n":"갈퀴","g":"엘리트","t":[],"p":"방어구","j":"공용"},"격류":{"n":"격류","g":"엘리트","t":[],"p":"방어구","j":"공용"},"경계":{"n":"경계","g":"엘리트","t":[],"p":"방어구","j":"공용"},"굶주림":{"n":"굶주림","g":"엘리트","t":[],"p":"방어구","j":"공용"},"극복":{"n":"극복","g":"엘리트","t":[],"p":"방어구","j":"공용"},"기묘":{"n":"기묘","g":"엘리트","t":[],"p":"방어구","j":"공용"},"발톱":{"n":"발톱","g":"엘리트","t":[],"p":"방어구","j":"공용"},"사격":{"n":"사격","g":"엘리트","t":[],"p":"방어구","j":"공용"},"사활":{"n":"사활","g":"엘리트","t":[],"p":"방어구","j":"공용"},"송곳니":{"n":"송곳니","g":"엘리트","t":[],"p":"방어구","j":"공용"},"수비":{"n":"수비","g":"엘리트","t":[],"p":"방어구","j":"공용"},"시작":{"n":"시작","g":"엘리트","t":[],"p":"방어구","j":"공용"},"안심":{"n":"안심","g":"엘리트","t":[],"p":"방어구","j":"공용"},"약화":{"n":"약화","g":"엘리트","t":[],"p":"방어구","j":"공용"},"연계":{"n":"연계","g":"엘리트","t":[],"p":"방어구","j":"공용"},"장벽":{"n":"장벽","g":"엘리트","t":[],"p":"방어구","j":"공용"},"재활":{"n":"재활","g":"엘리트","t":[],"p":"방어구","j":"공용"},"투쟁":{"n":"투쟁","g":"엘리트","t":[],"p":"방어구","j":"공용"},"포만":{"n":"포만","g":"엘리트","t":[],"p":"방어구","j":"공용"},"폭주":{"n":"폭주","g":"엘리트","t":[],"p":"방어구","j":"공용"},"흡수":{"n":"흡수","g":"엘리트","t":[],"p":"방어구","j":"공용"},"간결함":{"n":"간결함","g":"엘리트","t":[],"p":"장신구","j":"댄서"},"감쌈":{"n":"감쌈","g":"엘리트","t":[],"p":"장신구","j":"힐러"},"감전":{"n":"감전","g":"엘리트","t":[],"p":"장신구","j":"석궁사수"},"강화":{"n":"강화","g":"엘리트","t":[],"p":"장신구","j":"듀얼블레이드"},"겨울":{"n":"겨울","g":"엘리트","t":[],"p":"장신구","j":"빙결술사"},"결속":{"n":"결속","g":"엘리트","t":[],"p":"장신구","j":"사제"},"고동침":{"n":"고동침","g":"엘리트","t":[],"p":"장신구","j":"힐러"},"고드름":{"n":"고드름","g":"엘리트","t":[],"p":"장신구","j":"빙결술사"},"공명":{"n":"공명","g":"엘리트","t":[],"p":"장신구","j":"악사"},"광휘":{"n":"광휘","g":"엘리트","t":[],"p":"장신구","j":"수도사"},"교활함":{"n":"교활함","g":"엘리트","t":[],"p":"장신구","j":"도적"},"극점":{"n":"극점","g":"엘리트","t":[],"p":"장신구","j":"전사"},"급습":{"n":"급습","g":"엘리트","t":[],"p":"장신구","j":"음유시인"},"기만":{"n":"기만","g":"엘리트","t":[],"p":"장신구","j":"음유시인"},"깜빡임":{"n":"깜빡임","g":"엘리트","t":[],"p":"장신구","j":"마법사"},"끈질김":{"n":"끈질김","g":"엘리트","t":[],"p":"장신구","j":"장궁병"},"낙뢰":{"n":"낙뢰","g":"엘리트","t":[],"p":"장신구","j":"마법사"},"날렵함":{"n":"날렵함","g":"엘리트","t":[],"p":"장신구","j":"궁수"},"내상":{"n":"내상","g":"엘리트","t":[],"p":"장신구","j":"장궁병"},"뇌정":{"n":"뇌정","g":"엘리트","t":[],"p":"장신구","j":"수도사"},"다가옴":{"n":"다가옴","g":"엘리트","t":[],"p":"장신구","j":"댄서"},"도약":{"n":"도약","g":"엘리트","t":[],"p":"장신구","j":"격투가"},"독성":{"n":"독성","g":"엘리트","t":[],"p":"장신구","j":"도적"},"돌진":{"n":"돌진","g":"엘리트","t":[],"p":"장신구","j":"전사"},"맹렬":{"n":"맹렬","g":"엘리트","t":[],"p":"장신구","j":"검술사"},"몰아침":{"n":"몰아침","g":"엘리트","t":[],"p":"장신구","j":"궁수"},"무너짐":{"n":"무너짐","g":"엘리트","t":[],"p":"장신구","j":"장궁병"},"무희":{"n":"무희","g":"엘리트","t":[],"p":"장신구","j":"검술사"},"물결":{"n":"물결","g":"엘리트","t":[],"p":"장신구","j":"힐러"},"박애":{"n":"박애","g":"엘리트","t":[],"p":"장신구","j":"악사"},"반전":{"n":"반전","g":"엘리트","t":[],"p":"장신구","j":"석궁사수"},"발화":{"n":"발화","g":"엘리트","t":[],"p":"장신구","j":"화염술사"},"방해":{"n":"방해","g":"엘리트","t":[],"p":"장신구","j":"석궁사수"},"벼락":{"n":"벼락","g":"엘리트","t":[],"p":"장신구","j":"전격술사"},"보름달":{"n":"보름달","g":"엘리트","t":[],"p":"장신구","j":"듀얼블레이드"},"봉쇄":{"n":"봉쇄","g":"엘리트","t":[],"p":"장신구","j":"대검전사"},"북풍":{"n":"북풍","g":"엘리트","t":[],"p":"장신구","j":"빙결술사"},"분노":{"n":"분노","g":"엘리트","t":[],"p":"장신구","j":"대검전사"},"분출":{"n":"분출","g":"엘리트","t":[],"p":"장신구","j":"화염술사"},"불기둥":{"n":"불기둥","g":"엘리트","t":[],"p":"장신구","j":"화염술사"},"비연":{"n":"비연","g":"엘리트","t":[],"p":"장신구","j":"장궁병"},"산뜻함":{"n":"산뜻함","g":"엘리트","t":[],"p":"장신구","j":"댄서"},"산사태":{"n":"산사태","g":"엘리트","t":[],"p":"장신구","j":"마법사"},"산탄":{"n":"산탄","g":"엘리트","t":[],"p":"장신구","j":"석궁사수"},"서약":{"n":"서약","g":"엘리트","t":[],"p":"장신구","j":"힐러"},"성전":{"n":"성전","g":"엘리트","t":[],"p":"장신구","j":"사제"},"속박":{"n":"속박","g":"엘리트","t":[],"p":"장신구","j":"암흑술사"},"속주":{"n":"속주","g":"엘리트","t":[],"p":"장신구","j":"악사"},"속행":{"n":"속행","g":"엘리트","t":[],"p":"장신구","j":"듀얼블레이드"},"수레바퀴":{"n":"수레바퀴","g":"엘리트","t":[],"p":"장신구","j":"사제"},"수정":{"n":"수정","g":"엘리트","t":[],"p":"장신구","j":"빙결술사"},"순발력":{"n":"순발력","g":"엘리트","t":[],"p":"장신구","j":"격투가"},"압박":{"n":"압박","g":"엘리트","t":[],"p":"장신구","j":"검술사"},"역장":{"n":"역장","g":"엘리트","t":[],"p":"장신구","j":"전격술사"},"열상":{"n":"열상","g":"엘리트","t":[],"p":"장신구","j":"듀얼블레이드"},"열풍":{"n":"열풍","g":"엘리트","t":[],"p":"장신구","j":"화염술사"},"열혈":{"n":"열혈","g":"엘리트","t":[],"p":"장신구","j":"격투가"},"이중주":{"n":"이중주","g":"엘리트","t":[],"p":"장신구","j":"악사"},"인과":{"n":"인과","g":"엘리트","t":[],"p":"장신구","j":"수도사"},"장막":{"n":"장막","g":"엘리트","t":[],"p":"장신구","j":"전격술사"},"재빠름":{"n":"재빠름","g":"엘리트","t":[],"p":"장신구","j":"궁수"},"재치":{"n":"재치","g":"엘리트","t":[],"p":"장신구","j":"음유시인"},"전류":{"n":"전류","g":"엘리트","t":[],"p":"장신구","j":"석궁사수"},"전진":{"n":"전진","g":"엘리트","t":[],"p":"장신구","j":"격투가"},"절단":{"n":"절단","g":"엘리트","t":[],"p":"장신구","j":"대검전사"},"정열":{"n":"정열","g":"엘리트","t":[],"p":"장신구","j":"댄서"},"정화":{"n":"정화","g":"엘리트","t":[],"p":"장신구","j":"수도사"},"즉흥":{"n":"즉흥","g":"엘리트","t":[],"p":"장신구","j":"음유시인"},"증폭":{"n":"증폭","g":"엘리트","t":[],"p":"장신구","j":"마법사"},"참격":{"n":"참격","g":"엘리트","t":[],"p":"장신구","j":"전사"},"천둥":{"n":"천둥","g":"엘리트","t":[],"p":"장신구","j":"전격술사"},"추적":{"n":"추적","g":"엘리트","t":[],"p":"장신구","j":"궁수"},"축성":{"n":"축성","g":"엘리트","t":[],"p":"장신구","j":"수도사"},"치밀함":{"n":"치밀함","g":"엘리트","t":[],"p":"장신구","j":"도적"},"탈출":{"n":"탈출","g":"엘리트","t":[],"p":"장신구","j":"궁수"},"투척":{"n":"투척","g":"엘리트","t":[],"p":"장신구","j":"도적"},"파쇄":{"n":"파쇄","g":"엘리트","t":[],"p":"장신구","j":"장궁병"},"파편":{"n":"파편","g":"엘리트","t":[],"p":"장신구","j":"빙결술사"},"패기":{"n":"패기","g":"엘리트","t":[],"p":"장신구","j":"전사"},"평정":{"n":"평정","g":"엘리트","t":[],"p":"장신구","j":"검술사"},"포효":{"n":"포효","g":"엘리트","t":[],"p":"장신구","j":"전사"},"피바람":{"n":"피바람","g":"엘리트","t":[],"p":"장신구","j":"검술사"},"화력":{"n":"화력","g":"엘리트","t":[],"p":"장신구","j":"화염술사"},"회심":{"n":"회심","g":"엘리트","t":[],"p":"장신구","j":"대검전사"},"회전":{"n":"회전","g":"엘리트","t":[],"p":"장신구","j":"대검전사"},"희생":{"n":"희생","g":"엘리트","t":[],"p":"장신구","j":"사제"},"독":{"n":"독","g":"레어","t":[],"p":"무기","j":"공용"},"바위":{"n":"바위","g":"레어","t":[],"p":"무기","j":"공용"},"불꽃":{"n":"불꽃","g":"레어","t":[],"p":"무기","j":"공용"},"빙결":{"n":"빙결","g":"레어","t":[],"p":"무기","j":"공용"},"전기":{"n":"전기","g":"레어","t":[],"p":"무기","j":"공용"},"강함":{"n":"강함","g":"레어","t":[],"p":"엠블럼","j":"공용"},"단단함":{"n":"단단함","g":"레어","t":[],"p":"엠블럼","j":"공용"},"민첩함":{"n":"민첩함","g":"레어","t":[],"p":"엠블럼","j":"공용"},"잔인함":{"n":"잔인함","g":"레어","t":[],"p":"엠블럼","j":"공용"},"친절함":{"n":"친절함","g":"레어","t":[],"p":"엠블럼","j":"공용"},"결사":{"n":"결사","g":"레어","t":[],"p":"방어구","j":"공용"},"반동":{"n":"반동","g":"레어","t":[],"p":"방어구","j":"공용"},"방벽":{"n":"방벽","g":"레어","t":[],"p":"방어구","j":"공용"},"보호":{"n":"보호","g":"레어","t":[],"p":"방어구","j":"공용"},"불굴":{"n":"불굴","g":"레어","t":[],"p":"방어구","j":"공용"},"선제":{"n":"선제","g":"레어","t":[],"p":"방어구","j":"공용"},"신비":{"n":"신비","g":"레어","t":[],"p":"방어구","j":"공용"},"안전":{"n":"안전","g":"레어","t":[],"p":"방어구","j":"공용"},"저항":{"n":"저항","g":"레어","t":[],"p":"방어구","j":"공용"},"조준":{"n":"조준","g":"레어","t":[],"p":"방어구","j":"공용"},"허기":{"n":"허기","g":"레어","t":[],"p":"방어구","j":"공용"},"격분":{"n":"격분","g":"레어","t":[],"p":"장신구","j":"공용"},"경감":{"n":"경감","g":"레어","t":[],"p":"장신구","j":"공용"},"안도":{"n":"안도","g":"레어","t":[],"p":"장신구","j":"공용"},"암습":{"n":"암습","g":"레어","t":[],"p":"장신구","j":"공용"},"점괘":{"n":"점괘","g":"레어","t":[],"p":"장신구","j":"공용"},"열이":{"n":"열이","g":"미확인","t":[],"p":"방어구","j":"공용"},"자석":{"n":"자석","g":"미확인","t":[],"p":"방어구","j":"공용"}},"new":{"맹위":{"n":"맹위","job":"전사","pct":3.8,"merged":3.8,"rank":8,"skill":"연속 베기"},"대지파괴자":{"n":"대지 파괴자","job":"대검전사","pct":70.1,"merged":74.2,"rank":2,"skill":"가르기"},"일도양단":{"n":"일도양단","job":"검술사","pct":61.1,"merged":95.3,"rank":3,"skill":"강철 쐐기"},"끝없는공세":{"n":"끝없는 공세","job":"기사","pct":59.2,"merged":76.7,"rank":3,"skill":"찌르기"},"잔상":{"n":"잔상","job":"궁수","pct":66.3,"merged":72.1,"rank":3,"skill":"사이드 스텝"},"고압":{"n":"고압","job":"석궁사수","pct":62.1,"merged":67.5,"rank":2,"skill":"버스터 샷"},"유도":{"n":"유도","job":"장궁병","pct":69.3,"merged":80.3,"rank":2,"skill":"플레임 애로우"},"종말":{"n":"종말","job":"마법사","pct":55.3,"merged":91.7,"rank":3,"skill":"파이어 볼"},"불타는별":{"n":"불타는 별","job":"화염술사","pct":63.2,"merged":93.3,"rank":3,"skill":"플래시오버"},"얼어붙은바람":{"n":"얼어붙은 바람","job":"빙결술사","pct":59.1,"merged":64.9,"rank":3,"skill":"글래시어 커터"},"무한한힘":{"n":"무한한 힘","job":"전격술사","pct":60.5,"merged":82.7,"rank":3,"skill":"갈래 번개"},"영광":{"n":"영광","job":"힐러","pct":57.4,"merged":62.1,"rank":3,"skill":"팬텀 페인"},"빛나는손길":{"n":"빛나는 손길","job":"사제","pct":28.2,"merged":29.8,"rank":4,"skill":"디바인 윙"},"염원":{"n":"염원","job":"수도사","pct":64.9,"merged":71.2,"rank":3,"skill":"벽력타"},"텅빈제단":{"n":"텅 빈 제단","job":"암흑술사","pct":32.3,"merged":34.1,"rank":4,"skill":"어둠의 손아귀"},"환희":{"n":"환희","job":"음유시인","pct":67.7,"merged":86.4,"rank":2,"skill":"멜로디 쇼크"},"가벼운몸놀림":{"n":"가벼운 몸놀림","job":"댄서","pct":15.0,"merged":16.1,"rank":5,"skill":"윈드밀"},"절정":{"n":"절정","job":"악사","pct":52.7,"merged":55.2,"rank":3,"skill":"기교: 클라이맥스"},"찰나":{"n":"찰나","job":"도적","pct":72.8,"merged":87.9,"rank":3,"skill":"스크류 대거"},"투혼":{"n":"투혼","job":"격투가","pct":83.0,"merged":91.0,"rank":2,"skill":"백 스텝"},"강습":{"n":"강습","job":"듀얼블레이드","pct":68.0,"merged":84.0,"rank":3,"skill":"더블 크레센트, 라이징 크레센트"}},"newList":[{"n":"맹위","job":"전사","pct":3.8,"merged":3.8,"rank":8,"skill":"연속 베기"},{"n":"대지 파괴자","job":"대검전사","pct":70.1,"merged":74.2,"rank":2,"skill":"가르기"},{"n":"일도양단","job":"검술사","pct":61.1,"merged":95.3,"rank":3,"skill":"강철 쐐기"},{"n":"끝없는 공세","job":"기사","pct":59.2,"merged":76.7,"rank":3,"skill":"찌르기"},{"n":"잔상","job":"궁수","pct":66.3,"merged":72.1,"rank":3,"skill":"사이드 스텝"},{"n":"고압","job":"석궁사수","pct":62.1,"merged":67.5,"rank":2,"skill":"버스터 샷"},{"n":"유도","job":"장궁병","pct":69.3,"merged":80.3,"rank":2,"skill":"플레임 애로우"},{"n":"종말","job":"마법사","pct":55.3,"merged":91.7,"rank":3,"skill":"파이어 볼"},{"n":"불타는 별","job":"화염술사","pct":63.2,"merged":93.3,"rank":3,"skill":"플래시오버"},{"n":"얼어붙은 바람","job":"빙결술사","pct":59.1,"merged":64.9,"rank":3,"skill":"글래시어 커터"},{"n":"무한한 힘","job":"전격술사","pct":60.5,"merged":82.7,"rank":3,"skill":"갈래 번개"},{"n":"영광","job":"힐러","pct":57.4,"merged":62.1,"rank":3,"skill":"팬텀 페인"},{"n":"빛나는 손길","job":"사제","pct":28.2,"merged":29.8,"rank":4,"skill":"디바인 윙"},{"n":"염원","job":"수도사","pct":64.9,"merged":71.2,"rank":3,"skill":"벽력타"},{"n":"텅 빈 제단","job":"암흑술사","pct":32.3,"merged":34.1,"rank":4,"skill":"어둠의 손아귀"},{"n":"환희","job":"음유시인","pct":67.7,"merged":86.4,"rank":2,"skill":"멜로디 쇼크"},{"n":"가벼운 몸놀림","job":"댄서","pct":15.0,"merged":16.1,"rank":5,"skill":"윈드밀"},{"n":"절정","job":"악사","pct":52.7,"merged":55.2,"rank":3,"skill":"기교: 클라이맥스"},{"n":"찰나","job":"도적","pct":72.8,"merged":87.9,"rank":3,"skill":"스크류 대거"},{"n":"투혼","job":"격투가","pct":83.0,"merged":91.0,"rank":2,"skill":"백 스텝"},{"n":"강습","job":"듀얼블레이드","pct":68.0,"merged":84.0,"rank":3,"skill":"더블 크레센트, 라이징 크레센트"}]};

// ---- 시즌3 최신 룬 2,148건 내장 폴백 (2026-12-30 relay /runes 응답 2,148건 기준) ----
// 원본 응답의 name/description/grade/category/stars_value/season/tier/klass만 남기고,
// 설명은 <br> 단위 라인 사전(LINE_DICT) + 라인 인덱스 배열로 압축했다(강조용 HTML 태그는 제거).
var EMBEDDED_RUNES_S3 = (function () {
  var LINE_DICT = ["초월 각인 시, 적에게 주는 최종 피해량이 단계마다 1.5% 증가한다","추가 체력 +1559","추가 체력 +1307","추가 체력 +910","방어력 +499","추가 체력 +756","추가 체력 +167","방어력 +445","추가 체력 +334","공격력 +1164","추가 체력 +508","공격 적중 시, 일정 확률로 대상 주변 3m 범위 내의 적들에게 공격력의 32%의 지속 피해: 신성을 준다. (재사용 대기 시간: 5초)","적에게 주는 피해가 10% 증가한다.","전격술사의 낙뢰 스킬에 변화를 준다.","공격력 +1038","방어력 +350","전격술사의 전자기 폭풍 스킬에 변화를 준다.","궁수의 매그넘 샷 스킬에 변화를 준다.","대검전사의 회전 베기 스킬에 변화를 준다.","댄서의 피루엣 스킬에 변화를 준다.","듀얼블레이드의 하울링 게일, 하울링 템페스트 스킬에 변화를 준다.","마법사의 마나 스톰 스킬에 변화를 준다.","사제의 생츄어리 스킬에 변화를 준다.","석궁사수의 슬라이딩 스텝 스킬에 변화를 준다.","스킬 차징이 가능해져 더욱 큰 피해를 준다.","장궁병의 쉘 브레이커 스킬에 변화를 준다.","전사의 전장의 함성 스킬에 변화를 준다.","화염술사의 파이어 스톰 스킬에 변화를 준다.","힐러의 생명의 고동 스킬에 변화를 준다.","격투가의 섬머솔트 스킬에 변화를 준다.","격투가의 차징 피스트 스킬에 변화를 준다.","도적의 기습 스킬에 변화를 준다.","도적의 쓰로잉 봄 스킬에 변화를 준다.","도적의 은신 스킬에 변화를 준다.","마법사의 텔레키네시스 스킬에 변화를 준다.","석궁사수의 스프레딩 볼트 스킬에 변화를 준다.","장궁병의 하트 시커 스킬에 변화를 준다.","전격술사의 과충전 스킬에 변화를 준다.","추가 체력 +618","검술사의 간파 스킬에 변화를 준다.","공격력 +408","궁수의 호크 샷 스킬에 변화를 준다.","기사의 파쇄 스킬에 변화를 준다.","대검전사의 대검술 스킬에 변화를 준다.","대검전사의 발구르기와 어깨 치기 스킬에 변화를 준다.","댄서의 내추럴 턴 스킬에 변화를 준다.","댄서의 프론트 스텝 스킬에 변화를 준다.","빙결술사의 크리스탈 엣지 스킬에 변화를 준다.","빙결술사의 프리징 필드 스킬에 변화를 준다.","사제의 서먼 링커 스킬에 변화를 준다.","사제의 켈틱 크로스 스킬에 변화를 준다.","수도사의 쇄도 스킬에 변화를 준다.","암흑술사의 생명력 흡수 스킬에 변화를 준다.","암흑술사의 혼돈의 제례 스킬에 변화를 준다.","음유시인의 바즈 테일 스킬에 변화를 준다.","음유시인의 스트링 샷 스킬에 변화를 준다.","전사의 블레이드 스매시 스킬에 변화를 준다.","전투 시, 1초마다 침식 수치가 5 증가한다.","침식 수치가 100 이상일 경우, 효과가 두 배로 증가한다. 침식 수치가 300에 도달하면 오염되며, 15초 동안 모든 효과를 잃는다.","침식과 오염은 전투 중에만 진행된다.","화염술사의 플레임 캐논 스킬에 변화를 준다.","힐러의 프로텍션 스킬에 변화를 준다.","검술사의 비검 스킬에 변화를 준다.","공격력 +250","기사의 사기 진작 스킬에 변화를 준다.","기사의 휩쓸기 스킬에 변화를 준다.","댄서의 애드리브 스킬에 변화를 준다.","듀얼블레이드의 글라이딩 퓨리, 라이트닝 퓨리 스킬에 변화를 준다.","마력 폭발 공격 발동 시, 전자기 폭풍이 사라진 자리에 잠시 동안 피해를 주고 적을 끌어당기는 역장이 생성된다.","방어구 파괴는 중복 적용되지 않는다.","악사의 기교: 크레센도 스킬에 변화를 준다.","음유시인의 트리플 스트로크 스킬에 변화를 준다.","장궁병의 윙 스큐어 스킬에 변화를 준다.","전사의 방패 치기 스킬에 변화를 준다.","차징 단계가 감소하며, 벼락의 개수가 증가한다. 또한, 단일 타겟에게 벼락이 집중될 때의 위력이 소폭 감소한다.","초월 각인 시, 적에게 주는 최종 피해량이 단계마다 1.5% 증가한다.","힐러의 서먼 루미너스 스킬에 변화를 준다.","","검술사의 강철 쐐기 스킬에 변화를 준다.","기사의 방패 돌격 스킬에 변화를 준다.","방어력 +236","방어력 +310","음유시인의 멜로디 쇼크 스킬에 변화를 준다.","전사의 연속 베기 스킬에 변화를 준다.","화염술사의 래피드 파이어 스킬에 변화를 준다.","화염술사의 플래시오버 스킬에 변화를 준다.","공격력 +817","단일 타겟에게 대미지를 주고 약화 효과: 번개 도관을 부여한다.","또한, 파괴의 섬광 스킬을 주변에 범위 피해를 주는 번개 폭풍으로 교체한다.","번개 도관이 부여된 적을 공격하면 추가 범위 피해를 주며, 마나를 소량 회복한다.","악사의 연주: 세레나데 스킬에 변화를 준다.","악사의 연주: 아르페지오 스킬에 변화를 준다.","적에게 주는 피해가 15% 증가한다.","전격술사의 갈래 번개 스킬을 번개 도관으로 교체한다.","전격술사의 플라즈마 망토 스킬에 변화를 준다.","차징 시간과 마나 소모량이 증가하며, 타겟 한 명에게 공격이 집중될 때의 위력이 대폭 증가한다.","효과가 지속되는 동안 스킬 추가타 확률과 급소 회피 확률이 증가하며, 급소 회피 시 번개 파장을 내뿜어 주변 적들에게 피해를 준다.","34% 확률로 과충전되어 강화 볼트 탄창의 소모 없이 주변의 적들에게 지속 피해: 감전을 주는 썬더 스프레딩 볼트를 사용할 수 있다.","가드 상태일 경우, 적에게 맹렬한 연속 공격을 가하고 잠시 동안 공격력을 증가시키는 제압 스킬로 변화한다.","가르기 사용 시, 차징 단계에 따라 탄력 효과를 얻는다.","가르기를 제외한 차징 스킬을 사용 시, 탄력 효과를 소모해 차징 단계가 증가한다.","간파에 성공할 경우, 일정 시간 동안 검술사가 적에게 추가 피해를 준다.","강철 쐐기 혹은 비검: 강철 쐐기를 1회 사용 시, 범위 피해를 주는 쾌검을 사용할 수 있다.","강화 스킬 사용 시 하울링 게일, 하울링 템페스트 스킬 피해량이 증가한다.","거스팅 볼트에 전기 속성이 적용되며, 치명타 적중 시 연쇄적인 번개 줄기를 방출하여 타겟과 근접한 적들에게도 피해를 준다.","검술사의 질풍 베기 스킬에 변화를 준다.","검술사의 칼집 치기 스킬에 변화를 준다.","검술사의 질풍 베기 스킬에 변화를 준다.","격투가의 백 스텝 스킬에 변화를 준다.","격투가의 버스트 펀치 스킬에 변화를 준다.","격투가의 스러스트 킥 스킬에 변화를 준다.","격투가의 스톰프 킥 스킬에 변화를 준다.","공격력이 16% 증가한다.","공격력이 20% 증가한다.","공격할 때 검기를 날려 전방에 범위 피해를 준다.","궁수의 사이드 스텝 스킬에 변화를 준다.","궁수의 애로우 리볼버 스킬에 변화를 준다.","궁수의 이스케이프 스텝 스킬에 변화를 준다.","기교: 크레센도 사용 시, 연주 스킬들의 재사용 대기 시간이 감소한다.","내추럴 턴 사용 시, 적을 추적하는 3마리의 나비가 나타나 날아간다.","다운된 상태일 때, 즉시 기상하며 주변 적들에게 특수탄을 발사해 공격하고 약화시킨다.","단일 타겟 스킬로 변경되며, 타겟에게 걸린 약화 효과가 많을수록 피해량이 증가한다.","대검술 사용 시, 차징 단계에 따라 증가된 치명타 확률을 얻고, 적이 일정 체력 이하일 경우에는 치명타 확률이 두 배로 증가한다.","대검전사의 가르기 스킬에 변화를 준다.","대검전사의 라이징 스매시 스킬에 변화를 준다.","대상에 따라 회복과 피해를 주고, 신성력을 소모하면 회복량이 증가한다.","댄서의 윈드밀 스킬에 변화를 준다.","도적 스킬이 치명타로 적용될 경우 쓰로잉 봄의 재사용 대기 시간이 감소한다.","도적의 스크류 대거 스킬에 변화를 준다.","도적의 포이즌 트랩 스킬에 변화를 준다.","독 안개는 일정 시간 동안 나를 따라다니며, 범위 내의 적에게 지속 피해: 중독을 준다.","독 지대 내에서는 자신의 급소 회피가 증가한다.","돌진 스킬로 변경되며 마지막 연속기 스킬, 콤보 스킬 피해량이 증가한다.","두 배의 체력을 소모하여, 두 배의 신성력 지속 회복 효과와 더 강력한 회복 효과를 제공하는 강화된 성역을 생성한다.","뒤로 물러나며 적을 기습 공격하고, 악상: 반격을 떠올린다.","듀얼블레이드의 더블 크레센트, 라이징 크레센트 스킬에 변화를 준다.","듀얼블레이드의 스크류 러시 스킬을 3960 허리케인으로 교체한다.","듀얼블레이드의 스플릿 슬래시, 스플릿 다운 스킬에 변화를 준다.","떠오르는 악상이 없으면, 불협화음을 내는 변칙적인 연주로 주변 모든 적에게 강력한 피해를 준다.","떠올린 악상에 따라 셋 중 한 곡을 연주해 추가 효과를 얻는다.","또한 두 배 증가된 강화 효과: 불굴을 얻는다.","또한 생명의 고동을 통해 라이프 링크의 효과를 전이 시, 주변 아군에게 부여하는 강화 효과의 위력이 상승한다.","라이트닝 퓨리 사용 시 글라이딩 퓨리의 재사용 대기 시간을 초기화하며, 34% 확률로 질풍 자원을 1개 추가로 획득한다.","링커가 연결 대상에 따른 회복과 피해를 주면 신성력을 일부 회복한다.","마법사의 라이트닝 스킬에 변화를 준다.","마법사의 아이스 대거 스킬에 변화를 준다.","마법사의 파이어 볼 스킬을 메테오 스트라이크로 교체한다.","멜로디 쇼크 사용 시, 승전의 연주를 하는 승리의 세레모니 스킬을 1회에 한해 사용할 수 있다.","바위 파편 무더기를 몰아치듯 타겟에게 발사하여 피해를 주며, 일정 시간 동안 적에게 주는 원소 피해가 증가한다.","반달형 충격파는 피해를 주며 뒤로 밀쳐낸다.","발구르기의 경우, 브레이크 피해가 추가된다.","발에 실은 화염의 기운을 검날의 형태로 발산해 전방의 적에게 범위 피해를 준다.","방해 스킬 사용 시, 8초 동안 회복력이 5% 증가한다. 보조 스킬 사용 시, 8초 동안 공격력이 5% 증가한다. 각 효과는 최대 3회까지 중첩된다.","백 스텝으로 적에게 피해를 주면, 적의 이동 속도가 느려진다.","버스트 펀치 적중 시, 주변에 또 다른 적이 없다면 타겟에게 추가 공격을 가한다.","범위 피해에 맞은 적의 받는 피해가 증가한다.","벼락은 동일한 적에게 중복으로 피해를 줄 수 있다.","브레이크 된 상태에서도 이스케이프 스텝을 사용 가능하며, 자신에게 걸린 브레이크 상태를 해제한다.","브레이크된 상태일 때도 사용할 수 있다.","브레이크된 적에게 사용 시 더블 크레센트 재사용 대기 시간이 완전히 감소한다.","빙결술사의 아이스 스파이크 스킬에 변화를 준다.","빙결술사의 프로즌 오브 스킬을 프로즌 글로브로 교체한다.","빙결술사의 아이스 스파이크 스킬에 변화를 준다.","사이드 스텝 스킬 사용 시, 급소 회피 및 이동 속도 증가 효과를 얻는다.","사제의 디바인 윙 스킬을 헤븐즈 도어로 교체한다.","사제의 홀리 스피어 스킬을 피어싱 라이트로 교체한다.","새 형상의 빛무리를 주기적으로 퍼트리는 마법진을 소환한다.","생명력을 응축한 마력 구체가 적과 아군 사이를 이동하며 여러 번에 걸쳐 폭발을 일으킨다.","서리를 일정량 생성할 때마다 서리검을 획득하며 서리검을 일정 이상 모을 시 크리스탈 소드로 강화된다.","서먼 링커가 아닌 다른 스킬을 사용할 경우, 20% 확률로 링커가 재발동된다.","석궁사수의 거스팅 볼트 스킬에 변화를 준다.","석궁사수의 버스터 샷 스킬에 변화를 준다.","석궁사수의 쇼크 익스플로전 스킬에 변화를 준다.","성역 안에 있는 동안 사제의 모든 신성력 소모 스킬의 피해량이 증가한다.","소환하는 얼음 파편의 수가 열 두 개로 증가하며, 소환 즉시 타겟을 향해 파편을 잇달아 발사한다.","수도사의 치유 스킬을 업화로 교체한다.","수도사의 화신 스킬에 변화를 준다.","쉘 브레이커에 맞은 타겟 주변으로 충격파가 발생하여 범위 피해를 준다.","스킬 공격 시 지속 피해: 상처를 주는 약화 효과: 내상 효과가 추가된다.","스킬 사용 시, 지속 피해: 상처를 추가로 준다.","스킬 사용 중에 궁극기를 제외한 액티브 스킬들의 재사용 대기 시간 회복 속도가 빨라진다.","스킬 재사용 대기 시간이 감소한다.","스킬 재사용 시, 마나 실드의 폭발을 일으켜 주변 적들에게 범위 피해를 주고 후방으로 즉시 이동한다.","스킬 차징이 가능해지며, 차징 단계에 따라 타격 범위가 타겟을 향해 집중된다.","스킬이 활성화되는 즉시 폭발 피해를 주며, 스킬을 준비 중인 적은 공중으로 높이 떠오른다.","스킬이 활성화된 동안, 30의 열기를 소모할 때마다 스킬의 지속 시간이 1초씩 증가한다.","신성력을 모두 소모해 타겟에게 피해를 주고 주변의 아군을 회복시킨다.","아이스 스파이크가 활성화된 상태에서 피격될 때마다 반격 피해와 효과 종료 시의 폭발 피해가 증가한다.","악사의 연주: 별의 소나타 스킬을 연주: 혼돈의 야상곡으로 교체한다.","앞으로 미끄러지며 강화 볼트 탄창을 한 번에 2개 장전한다.","약화 효과: 현혹의 지속 피해가 최대 8번까지 중첩된다.","어깨 치기 사용 시, 전투 템포가 상승한다.","얼어붙은 구체를 폭발시켜 범위 피해를 주고, 얼음 장막을 만들어 아군을 보호한다.","엘리멘탈 하모니가 일정 시간 발동하며 엘리멘탈 지속 피해량이 증가한다.","연결된 대상의 적, 아군 여부에 따라 지속 회복 효과를 주고 이동 속도를 증가시키거나, 지속 피해를 주고 이동 속도를 감소시킨다.","연쇄적인 번개 줄기에 피격된 적들의 머리 위로 벼락을 떨어뜨려 주변의 적들에게 범위 피해와 함께 지속 피해: 감전을 준다.","열기가 50 이상일 경우, 5의 열기를 소모해 강화된 형태로 사용한다.","오버 차지 단계에 따라 기습 스킬에 적용되는 치명타 확률이 증가한다.","온 힘을 검 끝에 모아, 타겟에게 위력적인 돌진 공격을 가한다.","위력이 감소하는 대신, 스킬 연속 사용 횟수가 증가하고 재사용 대기 시간이 감소한다.","윈드밀 사용 시 적에게 지속 피해를 주며 해당 효과는 정열 타입의 스킬로 지속 시간이 연장된다.","은신 스킬 사용 시, 은신 스킬을 제외한 스킬들의 재사용 대기 시간이 감소한다.","음유시인의  라이징 윈드밀 스킬을 서프라이즈 샷으로 교체한다.","음유시인의 죽은 척 하기 스킬을 맞은 척 하기로 교체한다.","일정 범위 내의 아군에게 스킬 공격 시 추가 공격 효과를 부여한다.","일정 시간 동안 매초마다 피해량이 증가한다.","작은 빛의 창을 쏘아 직선상의 모든 적을 꿰뚫는다.","잠시 동안 받는 피해가 추가로 감소한다.","장궁병의 크래시 샷 스킬에 변화를 준다.","장궁병의 플레임 애로우 스킬에 변화를 준다.","재사용 대기 시간 감소 효과는 일정 시간마다 한 번만 발동한다.","재사용 대기 시간과 지속 시간이 대폭 감소하고, 화신이 활성화될 때 수도사로부터 강렬한 빛이 뿜어져 나와 주변의 모든 적에게 피해를 준다.","재사용 대기 시간이 소폭 증가하는 대신, 최대 스택 수가 1 증가한다.","전기 속성이 주입된 볼트로 적에게 지속 피해: 감전을 주고, 일정 시간 치명타 확률이 증가한다.","전방의 넓은 범위로 볼트를 퍼트리듯 발사하여 다수의 적에게 더 큰 피해를 준다.","전방의 모든 적들을 매혹한다. 크레센도로 강화 시, 위력이 대폭 증가한다.","전사의 찌르기 스킬을 꿰뚫기로 교체한다.","지속 시간이 증가할 때 추가로 화염 파동을 내뿜으며, 추가 화염 파동은 지속 시간 증가량과 무관하게 1회만 발생한다.","질주하는 바람 상태에서 운용 시, 치명적인 사격 스킬을 사용할 수 있다.","질풍 베기와 비검: 질풍 베기를 사용할 때마다 집중 상태 여부에 따라 스킬 사용 속도가 더욱 빨라진다.","차징 단계마다 타겟 방향으로 반달형 충격파를 발사한다.","차징 중 피해를 받으면 차징 단계가 최대로 오르고, 브레이크 피해를 받았을 경우에는 더 강한 브레이크 피해로 반격한다.","착지 시, 공격 범위가 커지며 스킬의 이동 거리에 비례해 거리가 멀수록 적에게 더 큰 피해를 준다.","체력이 일정 이하가 되면 자원 소모와 재사용 대기 시간 없이 아이스 스파이크를 자동 발동시킨다.","최대 스택 수가 증가하며, 더 많은 아군과 적 타겟에게 각기 치유나 피해를 준다.","추가로, 아군과 연결 시 발생하는 빛의 파동의 위력이 증가한다.","추가로, 항상 타겟을 향해 돌진하는 형태로 사용한다.","추가타 확률 +10%","칼집 치기 혹은 비검: 칼집 치기 스킬의 공격이 적 주변에 영향을 주는 범위 피해로 강화된다.","켈틱 크로스의 공격 성공 시, 심볼의 이동 속도가 느려지며 지속 시간이 증가한다.","타겟의 위치로 순간 이동해 거센 마나 폭풍으로 주변 적들에게 범위 피해를 주는 동시에 일정량의 마나를 즉시 회복하고, 마나 실드를 얻는다.","타격한 적을 멀리 날리고, 날아간 적이 충돌한 지점 주변의 적들에게 범위 피해를 준다.","투창 지원 공격이 타겟을 중심으로 3번에 걸쳐 떨어지며, 총합 피해량이 소폭 증가한다.","프론트 스텝으로 이동한 거리에 비례하여 재사용 대기 시간이 감소한다.","피루엣 사용 이후, 다음 스킬이 주는 피해가 증가한다.","피루엣으로 강화된 원거리 공격 피해량이 일정 횟수 동안 증가하며 해당 효과를 보유하는 동안 공격 속도가 빨라진다. 또한 강화된 기본 공격이 적중한 적은 일정 시간 동안 자신에게 더 큰 피해를 받는다.","항상 주변 원형 범위의 적을 빠르게 공격하며, 추가로 지속 피해: 화상 상태로 만든다.","호크 샷의 약화 효과가 부여된 타겟에게 바람결 의 도탄 효과가 발생하였으나 주변에 다른 적이 없는 경우, 도탄된 화살이 되돌아와 타겟을 재차 공격한다.","화신의 효과가 지속되는 동안 회복력이 증가한다.","활성화된 진언이 많을수록 연타 횟수가 증가한다.","힐러와 라이프 링크로 연결된 타겟의 위치에 일정 시간 동안 전투를 지원하는 빛의 결정체를 소환한다.","힐러의 라이프 링크 스킬에 변화를 준다.","힐러의 팬텀 페인 스킬에 변화를 준다.","힘, 빛, 정화의 진언을 모두 활성화하면 10초 동안 벽력장을 1회 사용할 수 있다."," 사기 진작 스킬 사용 시, 다음으로 사용하는 사기 진작이 아닌 스킬의 재사용 대기 시간을 초기화한다.","각기 다른 비검 스킬을 모두 사용하였을 경우, 피해량이 높은 비검: 낙화를 사용할 수 있다.","강화된 파쇄 스킬 사용 시, 지면에 문장을 설치하여 자신과 아군을 지속적으로 치유한다.","강화된 휩쓸기 스킬 사용 시, 지속 피해: 상처를 부여하고 주위 적들을 끌어당긴다.","공격 적중 시, 대상에게 10의 지속 피해: 빙결을 준다. (재사용 대기 시간: 5초)","공격력 +550","공격력 +723","공격력이 15% 증가한다. ","궁극기 게이지를 많이 획득하고 강한 피해를 주지만, 스킬 재사용 대기 시간이 적용된다.","글래시어 커터의 스킬 사용 속도와 사용 가능 횟수가 증가하고 재사용 대기 시간이 감소한다.","기사의 찌르기 스킬에 변화를 준다.","기습을 통해 포이즌 익스플로전 발동 시, 타겟에게 지속 피해: 중독을 부여한 뒤 독성 폭발을 일으켜 주변 넓은 범위의 적들에게도 피해를 입힌다.","다수의 화염구를 동시에 발사하여 전방의 모든 적에게 피해를 준다.","더 이상 강화 볼트 탄창을 장전하지 않는다.","듀얼블레이드의 스플릿 슬래시, 스플릿 다운 스킬을 사우전드 니들로 교체한다.","듀얼블레이드의 스핀 러시, 스크류 러시 스킬에 변화를 준다.","마법사의 라이트닝 스킬을 썬더로 교체한다.","모든 의식 스킬을 한 번씩 사용하면 의식: 황혼의 시간을 한 번 사용할 수 있다.","문장이 새겨진 적을 공격하면 지속 피해량이 점점 증가한다.","방어력 +107","방어력 +269","방패 돌격 스킬 사용 시, 자신에게 부여된 모든 서약에 대해서 강화된다.","백합의 인장을 시든 백합의 인장으로 변경한다.","번개 구름을 소환해 범위 내의 적들에게 일정 시간 동안 지속적으로 벼락을 떨어뜨린다.","보호막을 만들 때, 아군의 속성 지속 피해를 모두 해제한다.","빙결술사의 글래시어 커터 스킬에 변화를 준다.","빙의 상태일 때 시전 시, 더는 체력 회복량이 증가하지 않으나 피해량이 대폭 증가한다.","빙의 상태일 때, 남은 체력을 일부 소모하여 막대한 피해를 주는 심연의 창으로 변화한다.","생성된 바위들이 몸에 둘러져 타겟을 향해 날아가 범위 피해를 준다.","석궁사수의 쇼크 익스플로전 스킬을 할로우 샷으로 교체한다.","스킬 사용 시, 저격술을 발동시킨다.","스핀 러시 재사용 대기 시간이 증가한다.","시든 백합의 인장은 더 이상 아군을 회복시키지 않지만 만료 시에 피해를 입힌다. 중복해서 부여할 경우 지속 시간을 감소시킨다.","암흑술사의 검은 창 스킬에 변화를 준다.","암흑술사의 남은 체력이 적을수록 위력이 증가한다.","암흑술사의 뒤틀린 성역 스킬에 변화를 준다.","암흑술사의 뒤틀린 성역 스킬을 뒤틀린 서약으로 교체한다.","암흑술사의 어둠의 손아귀 스킬에 변화를 준다.","약점 노출이 부여된 적에게 가하는 다음 1회의 콤보 스킬은 방어력을 일부 무시하고 치명타 확률이 증가한다.","엑스트라 액션 발동 시, 훨씬 더 강력한 폭발형 볼트를 추가로 발사한다.","연속기 스킬 동작이 사라지며, 섬머솔트가 카운터로 적중 시 재사용 대기 시간이 감소한다.","오버 차지 스킬로 변경되며, 피해량과 공격 횟수가 증가한다.","의식 스킬 사용 시, 잠시 동안 공격력과 스킬 사용 속도, 캐스팅 속도가 증가한다.","이동 효과가 사라지며 스핀 러시, 스크류 러시 대미지 판정이 기본 공격으로 적용된다.","일정 범위 내의 모든 적에게 효과를 적용하며, 중심부에 가까울수록 더 큰 피해를 준다.","일정 시간 동안 포이즌 익스플로전으로 주는 피해가 증가한다.","장궁병의 크래시 샷 스킬을 토네이도 샷으로 교체한다.","재사용 대기 시간이 늘어나지만, 공격 범위와 열기 생성량이 증가한다.","적에게 불길한 문장을 새겨 강력한 지속 피해를 입힌다. 시전 시 암흑술사는 한계까지 잠식되며, 이 때 생성한 잠식 수치에 비례해 위력이 증가한다.","전방의 적들을 빠른 속도로 연속 공격하여 범위 피해를 주며, 사용 시 사우전드 니들의 피해량이 점점 증가한다.","주변의 불길을 곧장 폭발시키지 않고,  화염구의 형태로 응축하여 타겟을 향해 발사한다.","즉시 빙의 상태가 되고 공격력이 증가하며, 한계까지 잠식된 채 수치가 고정된다. 황혼의 시간은 브레이크되거나 어둠을 시전하지 않는 한 무한히 지속된다.","찌르기 스킬의 총합 피해량과 공격 횟수가 증가한다.","차징 동작이 사라져 스킬을 빠르게 사용하고, 적중 시 지속 피해: 상처를 준다.","차징 동작이 사라지며 카운터 시 약화 효과: 약점 노출을 남긴다.","채널링 종료 시, 채널링한 시간에 비례하여 성역이 일정 시간 추가로 유지된다.","추가 체력 +76","추가타 적중 시, 3.80의 지속 피해: 상처를 추가로 준다.","피니시 어택 적중 시, 냉기 폭발을 일으켜 대상 주변 3m 범위 내의 적들에게 7.70의 지속 피해: 빙결을 추가로 준다. (재사용 대기 시간: 1초)","화염술사의 익스플로전 스킬을 크로스 파이어로 교체한다.","회오리를 만드는 특수 화살을 발사해 타겟 주변 적들을 중점으로 빨아들이며 피해를 준다."," 사기 진작 스킬 사용 시, 다음 기본 공격이 방패 강타로 강화된다.","간파 사용 시, 더 이상 상대의 행동에 영향을 받지 않고 즉시 상대를 공격한다.","거대 심볼로 적을 강타하여 타겟 주변 좁은 범위의 적에게 피해를 주고, 아군을 회복시킨다.","공격 범위가 감소하나 위력이 대폭 증가하며, 일정 체력 이하의 적에게 사용 시 강화 효과: 압도를 얻어 잠시 동안 적에게 주는 최종 피해량이 증가한다.","공격력 +628","공격력이 10% 증가한다.","과충전을 채널링하는 동안 과충전 효과 중첩을 획득하며, 스킬 사용 시마다 중첩을 하나씩 잃는다.","과충전이 지속되는 동안 주변의 적들에게 번개 줄기를 내뿜어 주기적인 피해를 준다. 과충전 효과 중첩 수에 따라 번개 줄기의 개수와 위력이 증가하는 대신, 다른 스킬의 피해량을 증가시키는 효과가 사라진다.","궁극의 악상을 얻으면 전설의 무곡을 한 번 연주할 수 있다.","궁수의 이스케이프 스텝 스킬을 앵커 샷 스킬로 교체한다.","깨달음 효과 적용 시, 쇄도의 위력이 대폭 강화된다.","내추럴 턴 스킬 사용 시, 현재 영감 상태에 따라서 지속 피해: 화상 혹은 지속 피해: 빙결을 적용시키고 상태를 전환한다.","단일 타겟 스킬로 변경되며, 기회 포착 효과를 보유한 동안 위력이 대폭 증가한다.","단일 타겟 스킬로 변경되며, 대상에게 약화 효과: 여운을 부여해 악사에게 공격받을 때마다 추가 피해를 입게 만든다.","배틀 심포니를 사용하거나, 악상이 떠오를 때 낮은 확률로 궁극의 악상을 얻는다.","벽력타 사용 시, 깨달음 효과를 즉시 발동시킨다.","브레이크된 적에게는 추가 피해를 준다.","비검 사용 시, 집중을 소모하여 일정 시간 동안 자신이 입히는 피해를 증가시킨다.","수도사의 벽력타 스킬에 변화를 준다.","수도사의 벽력타스킬에 변화를 준다.","수도사의 수호진 스킬에 변화를 준다.","스킬 사용 시 무드가 지정된 확률에 따라 증가하며, 증가한 무드의 양에 비례해 일정 시간 동안 기교 스킬의 위력이 강화된다.","스킬 사용 시, 원형 파동이 퍼져나가 주변 넓은 범위의 대상에게 피해를 주거나 회복시키며, 보호막과 약화 효과: 쇠약을 부여한다.","스킬 사용 시, 지정된 확률에 따라 생명의 고동 스킬의 재사용 대기 시간이 초기화되고, 잠시 동안 생명의 고동과 프로텍션의 위력이 증가한다.","스킬 사용 시, 폭발시킨 적과 불길의 수에 비례해 일정 시간 동안 열기를 생성한다.","스킬 차징이 가능해져 더욱 큰 피해를 준다. 강화된 휩쓸기는 항상 최대치로 차징한 것으로 취급한다.","악사의 기교: 클라이맥스 스킬에 변화를 준다.","앵커 샷 사용 시, 더 이상 피해를 입히지 않지만 일정 시간 동안 자신이 입히는 피해와 사거리가 증가한다.","열기를 모두 소모해 폭발하는 화염구를 타겟에게 발사한다.","이후 기존 자리로 돌아가며 적을 공격하는 와이어 샷 스킬을 사용할 수 있다.","자세에 상관없이 항상 어깨 치기를 사용할 수 있으며, 어깨 치기 사용 시, 전투 템포를 높이고 돌진하는 동안 방어력이 증가하고, 넘어지지 않으며 보호막을 생성한다.","전사의 찌르기 스킬에 변화를 준다.","전자기 폭풍의 최대 스택 수가 1 증가한다.","전투 템포가 0일 경우, 자신의 여러 능력치와 전투 템포 그리고 강화 효과: 맹공을 획득하는 생기폭발을 사용할 수 있다.","정열 상태 돌입 시, 더 강력한 범위 피해를 입히는 강화 : 프론트 스텝을 1회 사용할 수 있다.","초월 상태의 전자기 폭풍을 평상시에도 쓸 수 있게 되나, 약간의 정신 집중을 필요로 한다.","추가로 어깨 치기의 재사용 대기시간이 감소한다.","추가로 집중 상태 진입 시에 즉시 간파의 재사용 대기시간이 초기화 된다.","크리스탈 엣지 사용 시, 지속 피해: 빙결의 영향을 받는 대상에게 적중 시 치명타 확률이 증가하며 치명타 적중 시에 지속 피해: 빙결을 적용한다.","투지가 최고조에 이르면 지속 피해: 상처를 추가로 주고 다른 스킬의 남은 재사용 대기 시간이 감소한다.","투지가 최고조에 이르면 피해량이 증가하며, 타겟의 체력이 낮을수록 많은 투지를 획득한다.","프리징 필드의 영향을 받는 대상에게 일정 횟수 만큼 빙결술사의 스킬을 적중시키거나 지속 피해: 빙결을 부여할 경우 추가 피해를 주고 얼어붙게 한다.","행동 불능에 이르는 공격을 1회 막아주고 체력을 대량 회복한다. 이 후 3초 동안 받는 피해가 80% 감소한다. 동일한 행동 불능에 저항하는 효과와 재사용 대기 시간을 공유한다. (재사용 대기 시간 : 180초)","호크 샷의 영향을 받는 적이 죽을 경우, 호크 샷의 재사용 대기시간이 초기화 된다.","화염술사의 익스플로전 스킬에 변화를 준다.","활성화된 악상이 있을 경우 피해량이 증가하며, 스트링 샷을 연주이자 타격 스킬로 취급한다.","힐러의 서먼 스프라이트 스킬에 변화를 준다.","※사용 기준은 환경 설정>게임>자동 회복 물약 사용 조건에서 설정할 수 있습니다.","강타 적중 시, 해당 스킬 위력의 20%만큼 지속 피해: 상처를 준다. (전사 계열 클래스 전용)","강타 피해가 15% 증가한다.","공격 범위가 증가하며, 오버 차지 단계가 3단계까지 증가한다.","공격 시, 10초 동안 용의 문장을 활성화한다. (재사용 대기 시간 : 20초)","공격력 +140","공격력이 15% 증가한다.","공격력이 24% 증가한다.","궁극기 스킬로 주는 피해가 20% 증가한다.","또한 사용 가능 횟수가 1회 추가되고, 재사용 대기 시간이 감소한다.","또한, 쇄도를 기본 공격으로도 취급하며 공격 속도에 영향을 받도록 변경한다.","보유 자원이 50% 미만일 경우, 공격력이 15% 증가한다. (마법사 계열 클래스 전용)","보조 스킬 사용 시, 10초 동안 공격력과 아군에게 주는 회복량이 4%씩 증가하며 해당 효과는 최대 3회까지 중첩된다. (힐러 계열 클래스 전용)","불의 소용돌이 지속 시간과 피해가 대폭 증가하며, 피해를 준 적의 수에 비례하여 열기를 생성한다.","빠른 스킬 +61","사용 시간과 재사용 대기 시간이 크게 증가한다.","수도사의 벽력타 스킬에 변화를 준다. ","수도사의 수호진 스킬에 변화를 준다. ","수도사의 화신 에 변화를 준다. ","스킬 사용 시 일정 시간 자신이 주는 화염 속성 피해가 증가한다.","스킬 위력 +61","스킬 피해량이 증가하며, 카운터로 적중 시 대상을 브레이크시킨다.","스킬의 재사용 대기시간과 피해량이 증가하고, 최대 스택 수가 증가한다.","스트링 샷 사용 시 잠시 동안 스킬 사용 속도가 증가하며, 연주 스킬에 이어서 사용 시 추가로 스트링 샷의 재사용 대기 시간이 피버 효과 단계에 따라 감소한다.","악사의 기교: 크레센도 스킬에 변화를 준다. ","악사의 기교: 클라이맥스 스킬에 변화를 준다. ","악사의 연주: 세레나데 스킬에 변화를 준다. ","악사의 연주: 아르페지오 스킬에 변화를 준다. ","용의 문장의 지속 시간이 10초만큼 증가한다.","이동 속도가 15% 감소한다.","재사용 대기 시간과 피해량이 대폭 증가하며, 잠식 감소 효과가 사라진다.","재사용 대기 시간이 감소하며, 브레이크 상태가 아닌 적에게도 항상 증가된 피해를 준다.","재사용 대기 시간이 증가한다.","적에게 주는 피해가 20% 증가한다.","적에게 주는 피해가 24% 증가한다.","적에게 주는 피해가 7% 증가한다.","전투 중 체력이 일정 수준 이하가 되면,","주변 3m 범위 내에 적이 없을 경우, 적에게 주는 피해가 13% 증가한다. (궁수 계열 클래스 전용)","지속 피해: 중독, 상처를 보유한 적에게 주는 피해가 12% 증가하고, 적에게 주는 무방비 피해가 5% 증가한다. (도적 계열 클래스 전용)","질주하는 바람 발동 유무와 상관없이, 캐스팅 시간이 줄어든다.","짧은 거리를 돌진해 적을 공격하며, 적이 스킬 준비 중일 경우 두 배의 피해를 준다.","최대 체력의 2배를 초과하는 피해는 방지할 수 없다.","추가로 연주이자 타격 스킬로 취급한다.","추가로, 파인 튜닝 스킬의 피해량과 궁극기 게이지 획득량이 증가한다.","치명타 +61","타격한 적의 수에 따라 피해량이 증가한다.","투지가 최고조에 이르면 아군에게 부여하는 피해 증가 효과가 강화되며, 주변의 모든 적을 넘어뜨리는 매우 강력한 충격파를 일으킨다.","파티 플레이 시 공격력이 12% 증가한다. (음유시인 계열 클래스 전용)","폭발 속성이 독 속성으로 변경되고, 지속 피해: 중독을 준다.","피해 감소 +46","함성 피해가 대폭 증가하고, 다음에 사용하는 스킬의 피해량이 1회에 한해 대폭 강해진다. 스킬 사용 시 투지 상승 효과가 사라진다.","회복 물약을 자동으로 사용한다.","회전 횟수를 늘려 적을 더 많이 벤다.","강타 피해가 25% 증가한다.","거대한 얼음 창을 타겟에게 발사해 큰 피해를 주고 잠시 후에 폭발하며 주변에 범위 피해를 준다.","거울 룬 장착 시, 효과가 바뀐다.","거울 룬은 1개만 장착할 수 있다.","검술사의 칼집 치기 스킬을 무쇠 폭풍으로 교체한다.","격투가의 버스트 펀치 스킬을 소닉 피스트로 교체한다.","과충전 효과가 지속되는 동안 주변의 적들에게 번개 줄기를 내뿜어 주기적인 피해를 주며, 스킬의 위력이 점점 증가하는 대신 번개 줄기의 개수와 위력이 증가한다.","궁극기 게이지 획득량이 20% 감소한다.","궁극기 게이지를 획득할 때마다 다음에 소환하는 빛무리의 효과가 1회에 한해 강해진다.","궁수의 애로우 리볼버 스킬을 폭풍 화살로 교체한다.","기본 공격 시, 6초 동안 공격력이 4%씩 증가하며 해당 효과는 최대 6회까지 중첩된다.","기본 공격 적중 시, 모든 스킬의 재사용 대기 시간이 8% 감소한다.","다른 스킬로 폭발을 일으키면 재사용 대기 시간이 감소하며, 일정 시간 동안 래피드 파이어의 피해량이 증가한다.","대검전사의 대검술 스킬을 처단으로 교체한다.","대량의 신성력을 소모하여 일정 시간 동안 최종 피해량이 증가하며, 디바인 윙, 켈틱 크로스 스킬이 타오르는 빛의 영향을 받게 만든다.","대상과 그 주위의 적들에게 범위 피해를 준다.","더 이상 적을 넘어뜨리지 않는대신, 큰 피해를 입히며 비검으로 재사용 시에 긴 시간동안 지속 피해를 입힌다.","도적의 포이즌 트랩 스킬을 스플린터 트랩으로 교체한다.","또한, 추가 공격 효과가 범위 피해를 입히도록 변경되고 발동 확률이 100%로 증가하나 발동 주기가 증가한다.","링커를 아군 대상과 연결 시 자신과 연결 대상이 적에게 주는 피해가 대폭 증가한다.","마법사의 아이스 대거 스킬을 아이스 스피어로 교체한다.","모든 바람을 소모하여 매그넘 샷 스킬의 피해량을 증가시킨다.","받는 피해와 주는 피해가 모두 25% 증가한다.","방어력 +175","방어력 +60","방패 돌격 스킬 사용 시, 범위 피해를 주며 적을 끌어당긴다. 강화 시에는 적을 넘어뜨린다.","버스터 샷 공격이 적중한 최대 5명의 적에게 약화 효과: 분진을 부여한다.","번개 구름의 지속 시간과 피해량은 차지 단계에 비례하여 증가하며, 번개 구름은 과충전 효과를 실시간으로 반영한다.","별의 종말 룬은 1개만 장착할 수 있다.","별의 탄생 룬은 1개만 장착할 수 있다.","보조, 생존 스킬 사용 시,  7초 동안 적에게 주는 피해가  7.0% 증가한다. 해당 효과는 최대 3회까지 중첩된다. 또한, 보조, 생존 스킬의 피해량이 5% 증가한다.","불의 소용돌이 지속 시간과 피해가 대폭 증가한다.","빙결술사의 프로즌 오브 스킬을 프로스트 가든으로 교체한다.","사용 시간과 재사용 대기 시간이 크게 감소한다.","사제의 홀리 스피어 스킬을 베네딕션으로 교체한다.","석궁사수의 거스팅 볼트 스킬을 피어싱으로 교체한다.","소모한 신성력에 비례하여 대미지가 증가하는 효과가 추가되며, 일정량의 신성력을 소모하면 전방의 적들에게 강력한 피해를 입히고 기절시키는 파쇄격 스킬을 1회 사용할 수 있다.","수도사의 화신 에 변화를 준다.","스크류 대거 타겟의 체력이 일정 비율 이상일 경우 추가 피해가 적용된다.","스킬 공격 일정 횟수 적중 시, 크로스 스트라이크 스킬을 사용할 수 있다.","스킬 사용 또는 기본 공격 시, 55% 확률로 5초 동안 캐스팅 및 차지 속도가 25% 증가한다.","스킬 사용 시, 마지막으로 벤 적들에게 지속 피해: 상처를 준다.","스킬 피해가 20% 증가한다.","스킬 피해량과 약화 효과: 쇠약의 지속 시간이 증가하며, 카운터로 적중 시 대상을 브레이크시킨다.","악사의 연주: 별의 소나타 스킬을 연주: 태양과 달의 론도로 교체한다.","암흑술사의 검은 창 스킬을 검은 사슬로 교체한다.","애드리브 스킬 사용 시, 하나의 자세만을 취하는 스킬로 변화시킨다. 마지막 포즈를 취할 때, 취한 포즈에 따라서 다른 효과를 가진다.","약화 효과: 분진을 가진 적이 화염 속성 공격을 받으면 폭발을 일으켜 주변에 범위 피해를 준다.","얼음꽃을 피워내 범위 피해를 준다. 서리를 소모하여 이 기술의 재사용 대기시간을 감소시킨다.","연주 스킬에 이어서 사용 시, 더 신속히 발사한다.","연주: 일식과 연주: 월식을 돌아가며 연주하여 적들에게 피해를 주고 약화 효과를 부여하며, 연주 스킬과 기교 스킬을 강화한다.","연타 적중 시, 주는 피해가 2% 증가하며 해당 효과는 최대 12회까지 중첩된다. 연타가 아닌 공격 적중 시, 효과가 즉시 해제된다.","연타 피해가 25% 증가한다.","우호적인 타겟에게 라이프 링크 또는 서먼 링커 스킬을 연결한 경우, 5초마다 근처의 가장 체력이 낮은 아군에게 자동으로 연결한다.","일직선 상 다수의 적들에게 강력한 관통 볼트를 발사하여 범위 피해를 준다.","자신 주변 5m 범위 내에 있는 적의 수가 많을수록, 적에게 주는 피해가 최대 12%까지 증가하고 받는 피해가 최대 6%까지 감소한다.","장비를 +10 강화 시, 공격력이 12% 증가한다. +15 강화 시에는 8% 더 증가한다.","적에게 주는 피해가 2% 증가한다.","적에게 주는 피해가 22% 증가한다.","적에게 주는 피해가 25% 증가하며, 모든 스킬의 재사용 대기시간이 6% 증가한다.","적에게 주는 피해가 5% 증가한다.","적에게 피해를 입을 경우 12초 동안 공격력이 5%, 받는 회복량이 2% 증가한다.","전격술사의 위치에 소환되어 잠시 동안 주변의 적을 주기적으로 공격하는 번개 구름을 소환한다.","전격술사의 플라즈마 망토 스킬을 번개 구름으로 교체한다.","전투 중 지속 피해를 받으면, 붕대를 자동으로 사용한다. (재사용 대기 시간: 20초)","정신 집중 시간과 공격 주기가 감소한다.","주변 넓은 범위의 아군을 회복시키고, 스킬 공격 적중 시 추가 공격 효과 및 피해 증가 효과를 부여한다. 또한, 피격된 적에게 자신이 주는 피해가 증가하며, 일부 타격 스킬의 재사용 대기 시간을 초기화한다.","주위에서 적이 5/10/20명 처치될 경우, 적에게 주는 피해가 3%/6%/12% 증가한다.","주위의 적이 처치되거나, 지속 피해: 상처로 피해를 입힐 경우에 사용 가능해지며, 범위 피해를 준다.","즉시 도약하며 타겟 주변의 적들을 기절시키는 강력한 화살을 발사한다. 매그넘 샷의 최대 스택 수가 증가한다.","즉시 범위 피해를 주며, 피격된 적들은 일정 시간 동안 도적의 기본 공격에 더 큰 피해를 받는다.","지속 피해: 빙결을 보유한 적 공격 시, 5초 동안 추가타 확률이 10% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 화상, 빙결, 감전을 보유한 적 공격 시, 9초 동안 공격력이 3.5% 증가한다. (재사용 대기 시간: 각 10초)","지속 피해: 화상을 보유한 적 공격 시, 5초 동안 치명타 확률이 10% 증가한다. (재사용 대기 시간: 3초)","짧은 거리를 돌진해 적을 공격한다.","최대 스택 수가 증가하고, 항상 타겟에게 두 발의 화염구를 발사하여 큰 피해를 준다.","추가 체력 +41","카운터 공격 적중 시, 4초 동안 공격력이 24% 증가한다.","클래스 레벨이 40 이상일 때 공격력이 6% 증가하며, 클래스 레벨이 65 이상이면 4% 추가로 증가한다.","타겟 주변으로 광범위한 영역에 일정 시간 동안 지속되는 지원 사격 영역을 전개하며 범위 피해를 주고 넘어뜨린다.","타겟에게 이동하여 어퍼컷으로 피해를 주며, 일정 확률로 추가 스킬 발동이 가능해진다.","타겟에게 접근하여 방패로 강타한다. 또한, 투지가 최고조에 이를 경우 전방 넓은 범위의 적들에게 사슬을 발사해 잡아당긴 뒤 방패로 강타한다.","타겟에게 피해를 주고 약화시켜 체력을 일부 회복한다. 검은 사슬의 효과를 받는 적을 생명력 흡수와 검은 사슬로 공격 시 추가 피해를 입히며, 체력을 회복한다.","타겟의 위치에 짧은 시간 동안 주변의 적들에게 강한 피해를 주고 아군을 치유하는 빛무리를 소환한다.","투지가 최고조에 이르면, 주변의 모든 적을 넘어뜨리는 매우 강력한 충격파를 일으킨다.","함성 피해가 대폭 증가하고, 스킬 사용 시 투지 상승 효과가 사라진다.","화염구는 타겟 주변 적들에게 소모한 열기의 양에 비례하는 피해를 준다.","회복력 +46","회전 횟수를 대폭 줄여 빠르게 적을 벤다.","효과가 지속되는 동안 디바인 윙, 켈틱 크로스 스킬 사용 시, 지정된 확률로 저지먼트 스킬을 1회 사용할 수 있다.","( 재사용 대기 시간: 각 4초 )","(듀얼블레이드, 댄서, 격투가 클래스 전용)","(모든 클래스로 사용 가능하며, 캐릭터가 달성한 클래스 레벨 정보를 기준으로 효과 적용)","3초 동안 이동하지 않을 경우, 공격력이 12% 증가한다.","3초 동안 이동하지 않을 경우, 공격력이 15% 증가한다.","3초마다 타겟 주변 적 최대 3명에게 어둠의 화살을 발사하여 [공격력 21%]의 피해를 주고 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다.","강타 강화 +393","강타 강화 500마다 적에게 주는 피해가 2.5% 증가한다. (최대 10%)","강타 적중 시, 5초 동안 적에게 주는 연타 피해가 15% 증가한다. (재사용 대기 시간: 10초)","강타 적중 시, 스킬 피해가 3% 증가하며 해당 효과는 최대 4회까지 중첩된다. 강타가 아닌 공격 적중 시, 효과가 즉시 해제된다.","강타 피해가 35% 증가한다.","검을 뒤로 쥐었을 때만 사용할 수 있으며, 전투 템포를 높이지 않는다.","격투가의 백 스텝 스킬을 위빙으로 교체한다.","결함: 재사용 대기 시간 회복 속도가 7.0% 감소한다.","공격 10회 적중 혹은 5m를 이동할 경우, 10초 동안 이동 속도를 추가로 5%, 적에게 주는 피해를 21% 증가시킨다.","공격 속도가 18%, 기본 공격으로 주는 피해와 기본 공격 추가타 확률이 18% 증가한다. 재사용 대기 시간 회복 속도가 5% 감소한다. 기본 공격 시, 장착한 빛 계열 룬의 수에 따라 10초 동안 치명타 확률이 3%/7%/12%/18% 증가한다.","공격 속도가 30% 증가하며, 기본 공격으로 주는 피해가 30% 증가한다.","공격 시, 15초 동안 공격력이 40% 증가한다. (재사용 대기 시간: 60초)","공격 시, 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. 방어구 파괴는 중복 적용되지 않는다. (재사용 대기 시간: 1초)","공격 적중 시, 맹독의 정수를 1개 소모하여 타겟 주변 4m 범위 내의 적들에게 [공격력 77%]의 피해와 [공격력 116%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 0.5초)","공격 적중 시, 타겟 주변의 적 5명에게 바위 쐐기를 발사해 [공격력 32%]의 피해와 [공격력 36%]의 지속 피해 : 심판, 절망을 준다. (재사용 대기 시간 : 10초)","공격 적중 시, 타겟 주변의 적들을 끌어당기며 [공격력 1%] ~ [공격력 13%] 의 피해를 2회 준다. ","공격력 +85","공격력이 13% 증가한다.","공격력이 15%, 궁극기 스킬로 주는 피해가 10% 증가한다.","공격력이 15%, 무방비 피해가 12% 증가한다.","공격력이 16% 증가하고, 재사용 대기 시간 회복 속도가 15% 증가한다.","공격력이 16% 증가한다. 자신과 전투 중인 적이 처치되었을 경우, 자신의 체력을 최대 체력의 14.1%만큼 회복한다.","공격력이 17%, 적에게 주는 피해가 17% 증가한다.","공격력이 17.5% 증가한다.","공격력이 18% 증가하고, 멀티히트 피해는 6% 감소한다.","공격력이 18% 증가한다.","공격력이 20%, 치명타 피해가 20%, 증가한다.","공격력이 20%/22%/24% 증가한다.","공격력이 21% 증가한다.","공격력이 22% 증가한다.","공격력이 23%/25%/27% 증가한다.","공격력이 23.5% 증가한다.","공격력이 24% 증가하고, 캐스팅 및 차지 속도가 25% 증가한다.","공격력이 30% 증가하며, 치명타 피해가 5% 증가한다.","공격력이 5% 증가한다.","공격력이 5%, 스킬 사용 속도가 5% 증가한다.","공격력이 5%, 재사용 대기 시간 회복 속도가 6% 증가한다.","공격력이 5%, 적에게 주는 피해가 9% 증가한다.","공격력이 6%, 치명타 확률, 추가타 확률, 적에게 주는 피해가 6% 증가한다.","공격력이 7%, 강타 피해, 연타 피해, 치명타 확률, 추가타 확률이 7% 증가한다. 오염의 지속 시간이 33% 감소한다.","공격이 적중할 때마다 10초 동안 공격력이 0.7%, 치명타 확률이 0.5% 증가한다. 해당 효과는 최대 30회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","광역 강화 +393","궁극기 게이지 회복량이 20% 증가한다.","궁극기 사용 시, 10초 동안 용의 문장을 활성화한다. (재사용 대기 시간 : 20초)","궁극기 사용 시, 30초 동안 재사용 대기 시간 회복 속도가 8% 증가하며, 10초 동안 속박 상태가 된다.","궁극기 사용 시, 모든 불씨를 소모하여 15초 동안 공격력이 소모한 중첩 당 3.5% 증가한다.","궁극기 스킬로 주는 피해가 20% 증가하고, 궁극기 게이지 회복량이 20% 감소한다.","궁수의 사이드 스텝 스킬을 페이드 샷으로 교체한다.","글래시어 커터를 일정 횟수 사용하면 아이스 글레이브를 조건 없이 사용할 수 있다.","급소 회피 +46","기본 공격 사용 시, 스킬 사용 속도가 5초 동안 15% 증가한다.","기본 공격 사용 시, 적에게 주는 피해가 10초 동안 21% 증가한다.","기본 공격 적중 시, 7초 동안 화염, 냉기, 전기로 주는 피해가 10% 증가한다.","기본 공격 적중 시, 모든 스킬의 재사용 대기 시간이 6% 감소한다.","기본 공격의 피해량이 90%, 드래곤 헌터 스킬의 피해량이 90% 증가한다.","기사의 찌르기 스킬을 돌격으로 교체한다.","누적:  자신과 전투 중인 적이 처치되었을 경우, 공격력이 20초 동안 2% 증가한다. 해당 효과는 최대 10회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","단일 타겟 스킬로 변경되며, 마나 회복 효과가 사라지고 피해량이 대폭 증가한다.","대검전사의 가르기 스킬을 짓뭉개기로 교체한다.","댄서의 윈드밀 스킬을 프론트 플립으로 교체한다.","도발 시, 적에게 주는 피해가 26%, 무방비 피해가 16% 증가한다.","도적의 스크류 대거 스킬을 슬라이스 앤 다이스로 교체한다.","동시에 두 명 이상을 회복시킬 경우, 해당 효과는 회복 대상 중 한 명에게만 적용된다. (재사용 대기 시간: 9초)","동일한 무기를 양손에 장착한 클래스일 경우 활성화된다. ","두 효과가 모두 활성화될 경우, 증가량이 1.5배가 된다.","듀얼블레이드의 더블 크레센트, 라이징 크레센트 스킬을 점프 대시, 점프 러시로 교체한다.","링커를 아군 대상과 연결 시, 추가 공격 효과가 범위 피해를 입히도록 변경되고 발동 확률이 100%로 증가하나 발동 주기가 증가한다.","마력의 원에 올라설 경우, 15초 동안 공격력이 4%, 강타 피해가 4.5% 증가한다. 최대 3회까지 중첩된다.","마법사의 파이어 볼 스킬을 파이어 레인으로 교체한다.","매 5초마다, 다음 공격 시  [공격력 21%]의 피해와  [공격력 53%]의 지속 피해: 상처를 추가로 준다.","무방비 공격 적중 시, 10초 동안 캐스팅 및 차지 속도와 스킬 사용 속도가 추가로 20% 증가한다.","무방비 공격 적중 시, 5초 동안 스킬 사용 속도 및 공격 속도가 40% 증가한다.","무방비 공격 적중 시, 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. 방어구 파괴는 중복 적용되지 않는다. (재사용 대기 시간: 1초)","무방비 피해가 31% 증가한다.","바람을 최대치까지 생성하며, 잠시 동안 적에게 주는 피해가 증가한다.","바람을 최대치까지 생성하며, 잠시 동안 적에게 주는 피해가 증가한다. ","받는 피해가 15%, 적에게 주는 피해가 15% 증가한다.","받는 회복량이 60% 감소한다.","밤의 축복 스킬 활성화 시, 15초 동안 강타 피해가 40% 추가로 증가하며, 공격 적중 시 타겟 주변 3m 범위 내의 적들에게 [공격력 17%]의 피해를 준다. (재사용 대기 시간: 1초)","밤의 축복 스킬 활성화 시, 15초 동안 연타 피해가 40% 추가로 증가하며, 공격 적중 시 타겟에게 [공격력 22%]의 피해를 준다. (재사용 대기 시간: 1초)","밤의 축복 스킬 활성화 시, 15초 동안 적에게 주는 피해가 48% 증가한다.","밤의 축복 스킬 활성화 시, 강타 피해와 치명타 확률, 공격력이 11% 증가한다.","밤의 축복 스킬 활성화 시, 모든 스킬의 재사용 대기 시간이 초기화된다.","밤의 축복 스킬 활성화 시, 스킬 사용 속도와 캐스팅 및 차지 속도, 재사용 대기 시간 회복 속도가 13% 증가한다.","밤의 축복 스킬 활성화 시, 연타 피해와 추가타 확률, 공격력이 11% 증가한다.","밤의 축복 스킬 활성화 시, 자신 주변 12m 범위 내의 모든 적에게  [공격력 389%]의 피해를 준다.","밤의 축복 스킬이 활성화된 동안 발사 횟수가 2배로 증가한다.","밤의 흔적이 45레벨 이상일 경우, 불의 인장이 사라지는 대신 강화되어 공격 적중 시 전방의 적들에게 [공격력 16%]의 피해를 주는 불길을 내뿜는다. (재사용 대기 시간: 3초)","방어력 +36","보유한 자원이 50% 미만일 경우, 공격력이 10% 증가한다.","브레이크 +29","브레이크 +61","브레이크 스킬 사용 시, 7초 동안 치명타 피해가 10% 증가한다.","브레이크 스킬로 주는 피해가 29% 증가한다. ","브레이크 익스텐드 스킬 사용 시, 10초 동안 적에게 주는 피해가 20% 증가한다.","블레이드 스매시 스킬 사용 시 타겟에게 약화 효과: 무기 파괴를 부여해 공격력을 12초 동안 10% 감소시킨다.","빙결술사의 글래시어 커터 스킬에 변화를 주고, 아이시클 섀클 스킬을 아이스 글레이브로 교체한다.","빛, 어둠, 용 계열 룬을 각각 2개 이상 장착한 경우, 빠른 스킬 500마다 치명타 피해가 1.5% 증가한다 (최대 6%).","빛, 어둠, 용 계열 룬을 모두 장착한 경우, 치명타 500마다 공격력이 1% 추가 증가한다. (최대 4%)","빛의 구체를 소환한다. 소환된 구체는 일정 시간 뒤에 날아가 타겟 주변의 적을 공격하고 아군을 회복시킨다. 빛의 구체가 소환되어 있는 동안 힐러가 아군을 일정 횟수 회복시키면 구체가 강화되어 즉시 발사된다.","빠른 스킬 +14","빠른 스킬 +179","빠른 스킬 +29","사용할 때마다 짓뭉개기의 피해량과 공격 범위가 3단계에 걸쳐 증가한다.","사제의 디바인 윙 스킬을 디바인 블레싱으로 교체한다.","서먼 링커로 연결된 아군의 스킬 피해량과 스킬 사용 속도를 일정 시간 동안 증가시키며, 효과를 받은 아군이 강화 효과: 소생을 보유한 경우 주변 적들에게 빛의 화살을 발사한다.","석궁사수의 버스터 샷 스킬을 썬더 샷으로 교체한다.","순서대로 하나의 효과만 적용되며, 활성화되지 않은 경우 공격력이 29% 증가한다.","스킬 8회 사용 시 주변 10m 범위 내의 적들에게 [공격력 117%]의 피해를 주고, 강타 피해가 6초 동안 20% 감소한다.","스킬 8회 사용 시, 모든 스킬의 재사용 대기 시간이 3초 감소한다.","스킬 공격이 치명타로 적중 시, 35% 확률로 글라이딩 퓨리 스킬의 재사용 대기 시간이 초기화된다.","스킬 사용 또는 기본 공격 시, 55% 확률로 5초 동안 캐스팅 및 차지 속도가 20% 증가한다.","스킬 사용 속도가 15%, 재사용 대기 시간 회복 속도가 10% 증가한다.","스킬 사용 시, 6초 동안 적에게 주는 피해가 5.5% 증가한다. 해당 효과는 최대 5회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","스킬 사용 시, 공격 속도가 5초 동안 15% 증가한다.","스킬 사용 시, 기본 공격의 추가타 확률이 10초 동안 21% 증가한다.","스킬 사용 시, 다음 기본 공격 적중 시 타겟 주변 3m 범위 내의 적들에게 [공격력 147%]의 피해를 추가로 입히고, 다음 1회의 공격 속도가 10% 증가한다.","스킬 사용 시, 다음 기본 공격이 적 주변 3m 범위의 모든 적들에게 [공격력 76%]의 지속 피해: 절망을 준다.","스킬 사용 시, 불의 정수를 1개 소모하여 타겟의 위치에 화염 지대를 소환한다. 화염 지대는 3초 동안 주변 2m 범위 내의 적들에게 0.5초마다  [공격력 14%]의 화염 피해를 준다. (재사용 대기 시간 0.5초)","스킬 사용 시, 스킬 피해가 6.5% 증가한다. 이 효과는 최대 5회까지 중첩되며, 최대 중첩을 초과하여 발동 시 효과가 초기화된다.","스킬 사용 시, 최대 체력의 4% 만큼 피해를 입고 5초 동안 스킬 피해가 24% 증가한다.","스킬 위력 +14","스킬 위력 +179","스킬 위력 +29","스킬 자원을 소모하는 스킬로 주는 피해가 38% 증가한다.","스킬을 연속으로 사용할 경우 스킬 피해가 점점 증가하며 최대 스택 수가 증가한다.","스테이지 다이빙 사용 시 서프라이즈 샷, 라이징 윈드밀의 재사용 대기 시간이 즉시 초기화된다.","신성력으로 강화되면 연결된 아군 주변 넓은 범위 내의 다른 아군에게도 효과를 부여한다.","신성력을 전부 소모하여 타겟과 주변 적들에게 피해를 주고 넘어뜨리며, 소모한 신성력에 비례하여 위력이 증가한다.","아군 치유 시, 15초 동안 자신의 공격력이 20% 증가한다.","아군 치유 시, 공격력이 25%, 재사용 대기 시간 회복 속도가 4% 증가한다.","아군을 회복시키거나 회복 물약을 사용하면 15초 동안 받는 피해 증가 효과가 무효화된다.","암흑술사의 어둠의 손아귀 스킬을 제물의 원으로 교체한다.","액티브 3번 슬롯 스킬로 주는 피해가 53% 증가한다.","연속 베기 스킬 사용 시 타겟에게 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다.","연타 강화 +393","연타 적중 시, 5초 동안 적에게 주는 강타 피해가 15% 증가한다. (재사용 대기 시간: 10초)","연타 적중 시, 타겟에게 [공격력 5.5%]의 지속 피해: 절망을 주고 10초 동안 적에게 주는 피해가 3% 증가한다. 해당 효과는 최대 3회까지 중첩된다. (재사용 대기시간 0.5초)","연타 피해가 10% 증가하며, 연타 강화 500마다 적에게 주는 피해가 2% 증가한다. (최대 8%)","연타 피해가 13%, 강타 피해가 13% 증가한다.","오버 차지 기능이 사라지고, 최대 스택 수가 증가한다.","용 계열 룬 2개 이상 장착 시 활성화된다. 공격력이 10%, 스킬 사용 속도가 10% 증가한다. 스킬 위력 500마다 공격력이 1% 추가 증가한다. (최대 4%)","용의 문장 룬 착용 시, 스킬 피해가 27% 증가한다.","용의 문장이 활성화된 동안 1초마다 가장 가까운 적에게 [공격력 10%]의 피해를 준다.","용의 문장이 활성화된 동안 공격력이 14% 증가한다.","용의 문장이 활성화된 동안 스킬 사용 속도와 캐스팅 및 차지 속도가 17%, 강타 피해가 18% 증가한다.","용의 문장이 활성화된 동안 재사용 대기 시간 회복 속도가 20%, 연타 피해가 18% 증가한다.","용의 문장이 활성화된 동안 적에게 주는 피해가 14% 증가한다.","용의 문장이 활성화된 동안 추가타 확률이 12.5% 증가한다.","용의 문장이 활성화된 동안 치명타 확률이 12.5% 증가한다.","이 효과는 남은 체력이 30% 이상일 때만 발동한다.","이 효과는 최대 5회까지 중첩된다.","이동 속도가 10% 증가한다.","자신과 전투 중인 적이 처치되었을 경우 재발동한다.","장궁병의 플레임 애로우 스킬을 가이디드 애로우로 교체한다.","장비를 +10, +15 강화 시 각각 적에게 주는 피해가 6% 추가로 증가한다.","재사용 대기 시간 회복 속도가 10% 감소한다.","저주 룬 착용 시, 적에게 주는 피해와 받는 피해가 30% 증가하고 이동 속도 감소 효과가 사라진다.","적색,청색,녹색,무색,황금색 팔라딘 아티팩트를 모두 1개 이상 장착했을 경우, 받는 피해가 10% 감소한다.","적에게 달려들어 주위 적들을 베어넘기고 강화 효과: 연계를 얻는다. 강화된 돌격은 타겟에게 약화 효과: 연계 표식을 남긴다.","적에게 달려들어 피해를 주고, 일정 시간 동안 최종 피해와 점프 러시로 주는 피해가 증가한다.","적에게 약화 효과: 현기증 부여 시, 타겟에게 뛰어들어 강력한 피해를 주고 넘어지는 스테이지 다이빙 스킬을 사용할 수 있다.","적에게 주는 브레이크 피해가 30% 증가한다.","적에게 주는 피해가  13% 증가한다.","적에게 주는 피해가 13% 증가한다.","적에게 주는 피해가 16% 증가한다.","적에게 주는 피해가 20% 증가하며 공격 속도, 캐스팅 및 차지 속도, 스킬 사용 속도가 10% 증가한다.","적에게 주는 피해가 21% 증가한다.","적에게 주는 피해가 22% 증가한다. ","적에게 주는 피해가 29% 증가한다.","적에게 주는 피해가 31% 증가한다.","적에게 주는 피해가 33% 증가한다.","적에게 주는 피해가 5%, 공격 속도 및 스킬 사용 속도가 6% 증가한다.","적에게 주는 피해가 5%, 치명타 피해가 10% 증가한다.","적에게 주는 피해가 5.5%, 캐스팅 및 차지 속도와 스킬 사용 속도가 5% 증가한다.","적에게 주는 피해가 9% 증가한다.","적에게 주는 피해가 9% 증가한다. 서로 다른 계열의 룬을 장착했을 때, 1종마다 공격력이 5% 증가한다. (최대 15%)","적을 도발하면 체력의 5% 만큼 피해를 흡수하는 보호막을 만들고, 도발한 적들에게 [공격력 38%]의 지속 피해: 두려움과 [공격력 38%]의 지속 피해: 상처를 준다.","적의 측면으로 파고들며, 일정 시간 동안 받는 피해가 감소하고 연속기 스킬과 콤보 스킬로 주는 피해가 증가한다.","전격술사의 갈래 번개 스킬에 변화를 준다.","전방으로 검기를 발사하여 경로 위의 모든 적에게 피해를 준다. 검기가 적에게 적중할 때마다 재사용 대기 시간이 감소한다.","전투 숙련: 수호 보유 시 공격력이 16%, 무방비 피해가 32% 증가하며 적에게 받는 피해가 5% 감소한다.","전투 숙련: 지원 보유 시 공격력이 25%, 회복량이 10% 증가한다.","전투 시, 2초마다 자신 주변 4m 범위 내의 모든 적에게 [공격력 45%]의 피해와  [공격력 21%]의 지속 피해: 화상을 준다.","전투 시, 5초마다 불씨를 얻는다. 이 효과는 최대 12회까지 중첩된다.","전투 시작 시 및 궁극기 사용 시, 30초 동안 적에게 주는 피해가 25% 증가한다.","전투 시작 시,  15초 동안 적에게 주는 피해가 26% 증가한다.","전투 시작 시, 2중첩을 즉시 획득한다.","전투 시작 시, 30초 동안 공격력이 16% 증가한다.","전투 시작 시, 30초 동안 공격력이 20% 증가한다.","전투 시작 시, 3분 동안 불의 인장을 활성화해 적에게 주는 피해가 20%, 재사용 대기 시간 회복 속도가 15%, 증가한다.","전투 시작 시, 3중첩을 즉시 획득한다.","전투 중 4초마다 1개씩, 최대 3개까지 충전되는 불의 정수를 얻는다.","전투 중 5초마다 신기루 효과를 얻어, 적에게 주는 피해가 1%, 강타 피해가 1% 증가한다. 해당 효과는 최대 10회까지 중첩되며 전투 시작 시 즉시 5중첩을 얻는다. 적에게 피해를 입을 경우 중첩이 1 감소한다.","전투 중 6초마다 1개씩, 최대 2개까지 충전되는 맹독의 정수를 얻는다.","전투 중,  5초마다 자신 주위 5m 범위 내에 15초 동안 지속되는 마력의 원을 생성한다.","전투 중, 5초마다 최대 체력의 10% 만큼 피해를 입는다.","정신을 집중해 타겟 주변의 적들에게 주기적으로 피해를 준다.","제물의 원 위의 적들에게 살아 있는 그림자로 주는 피해가 증가한다.","주변 넓은 범위 내의 적들에게 피해를 주고 일정 시간 동안 적에게 주는 최종 피해가 대폭 증가한다.","주위에서 적이 5/10/20명 처치될 경우, 공격 속도 및 스킬 사용 속도가 3%/6%/12% 증가한다.","주위에서 적이 5/10/20명 처치될 경우, 재사용 대기시간 회복속도가 3%/6%/12% 증가한다.","주위에서 적이 5/10/20명 처치될 경우, 치명타 피해가 3%/6%/12% 증가한다.","지속 피해: 두려움을 보유한 적 공격 시, 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. (재사용 대기 시간: 3초)","지속 피해: 상처를 보유한 적 공격 시, 8초 동안 공격력이 15% 증가한다. (재사용 대기 시간: 12초)","지속 피해: 중독, 상처, 두려움, 절망이 부여된 적 공격 시, 타겟 주변 3m 내의 적들에게 [공격력 43%]의 피해를 주고 15초 동안 스킬 피해가 10% 증가한다. (재사용 대기 시간: 5초)","지속 피해: 화상, 빙결, 감전, 심판을 보유한 적 공격 시, 15초 동안 치명타 피해가 15% 증가한다.","직전에 사용한 스킬에 따라 이동 방향이 바뀌며, 애로우 리볼버, 매그넘 샷, 호크 샷, 이스케이프 스텝 중 사용한 스킬에 맞는 부가 효과를 얻는다.","채널링 스킬로 주는 피해가 31% 증가한다.","채널링 시간과 피해량이 증가하며, 잠식 감소 효과가 사라진다.","체력이 50% 이하일 경우 받는 피해가 10% 감소하며, 2초마다 맹세 효과를 얻어 12초 동안 적에게 주는 피해가 3% 증가한다. 이 효과는 최대 5회까지 중첩된다.","체력이 75% 이상일 경우, 공격력이 11% 증가한다.","체력이 75% 이상일 경우, 공격력이 9% 증가한다.","체력이 75% 이상일 경우, 적에게 받는 피해가 8% 감소한다.","최고 단계 사용 시, 일정 시간 동안 회전 베기, 라이징 스매시, 어깨치기, 짓뭉개기와 그 파생 스킬의 피해가 증가하고 강화 단계가 초기화된다.","추가 체력 +12","추가 체력 +5","추가로, 공격 스킬과 기본 공격 적중 시 연계가 쌓이며, 강화된 스킬 사용 시 연계를 모두 소모하여 피해량이 증가한다.","추가로, 스킬 사용 시 8초 동안 치명타 피해가 1% 증가한다. 해당 효과는 최대 5회까지 중첩된다.","추가로, 화염구, 불길, 작열을 모두 흡수한 뒤 막대한 광역 피해를 주는 슈퍼노바를 사용할 수 있다.","추가로, 회복된 아군 근처에 10초 동안 지속되는 회복 구슬을  생성한다. (재사용 대기시간:  5초) ","추가타 +291","추가타를 5회 적중시킬 경우, 다음 공격 적중 시 [공격력 41%]의 피해를 주고, 적에게 주는 피해가 10초 동안 15% 증가한다. ","치명타 +14","치명타 +179","치명타 +29","치명타 +291","치명타 적중 시, 타겟에게 [공격력 56%]의 지속 피해: 상처를 주고 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. 방어구 파괴는 중복 적용되지 않는다. (재사용 대기 시간: 3초)","치명타 확률이 10%, 치명타 피해가 10% 증가한다.","치명타 확률이 4% 증가한다.","치명타를 5회 적중시킬 경우, 다음 공격 적중 시 [공격력 41%]의 피해를 주고, 치명타 피해가 10초 동안 15% 증가한다. ","침식 룬 착용 시,  5초마다 타겟 방향의 적들에게 [공격력 157%]의 피해를 준다.","침식 효과를 부여하는 룬 장착 시, 침식 수치가 100 미만이거나 오염 상태일 때 연타 피해가 추가로 17% 증가한다.","침식이 부여된 동안 강타 피해가 18% 증가한다.","침식이 부여된 동안 연타 피해가 18% 증가한다.","침식이 부여된 동안 추가타 확률이 16.5% 증가한다.","침식이 부여된 동안 치명타 확률이 16.5% 증가한다.","캐스팅 및 차지 속도가 15% 증가한다.","캐스팅 및 차지 스킬로 주는 피해가 25% 증가한다.","콤보 강화 +393","퀵슬롯 아이템 사용 시, 마력탄을 발사해 타겟 방향의 적들에게 [공격력 29%]의 피해를 주고 60초 동안 적에게 주는 피해가 5% 증가한다. (재사용 대기 시간: 3초)","퀵슬롯의 회복 물약 개수가 2개 증가하며, 붕대 개수가 2개 증가한다.","타겟에게 뛰어들어 짓밟아 타겟 주변의 적들에게 피해를 주고 넘어뜨린다. 활성화된 템포 단계만큼 반복해서 사용할 수 있으며, 반복 사용 시에는 적을 넘어뜨리지 않는다.","타겟에게 빠르게 접근하며 연속 공격을 가하고, 일정 시간 동안 스킬 사용 속도가 증가한다.","타겟에게 유도되는 마력 화살을 발사하여 피해를 주고, 추가로 지속 피해: 상처를 준다.","타겟에게 피해를 주며, 스킬 공격 적중 시 뇌격이 발생하는 약화 효과: 고압 전류를 부여한다.","타겟의 위치에 제물의 원을 소환해, 즉시 넓은 범위 내의 적들에게 피해를 주고 기절시킨다.","투지가 최고조에 이르면 브레이크되지 않은 적에게 더 큰 피해를 주는 강력한 검기를 발사한다.","폭발 속성이 독 속성으로 변경되고, 지속 피해: 중독 을 준다.","피해 감소 +11","피해 감소 +134","피해 감소 +219","피해 감소 +22","피해 감소 +294","피해량은 마도 저항에 비례하여 증가하며, 마도 저항 3000이상일 때 최대 피해를 준다. (재사용 대기 시간: 4초) ","하나의 효과만 적용되며, 활성화되지 않은 경우 적에게 주는 피해가 29% 증가한다.","행동 불능 상태가 될 경우, 30초 동안 공격력이 10% 감소한다.","행동 불능에 이르는 공격을 1회 막아주고 체력을 대량 회복한다. (재사용 대기 시간 : 180초)","행동 불능을 방지하는 룬의 효과를 받을 수 없게 된다.","화염구는 타겟 주변 적들에게 소모한 열기의 양에 비례하는 피해를 주며, 버닝 소울 단계에 따라 피해량이 추가로 증폭된다.","회복 구슬을 획득한 대상의 최대 체력을  2% 회복시키고, 15초 동안 공격력을 5%만큼 증가시킨다.","회복력 +11","회복력 +134","회복력 +219","회복력 +22","회복력 +294","효과가 지속되는 동안 1회에 한해 재시전할 수 있으며, 재시전 시 남은 시간이 절반으로 줄어들지만 최종 피해 증가량이 두 배가 된다.","효과가 지속되는 동안 주변 적들에게 피해를 주는 효과가 사라지며, 열기 소모 시 화염구를 소환한다.","힐러의 팬텀 페인 스킬을 래디언트 오브로 교체한다.","힘을 모아 타겟을 내려쳐 큰 피해를 준다. 강철 쐐기가 치명타로 적중하면 집중력을 회복한다.","(검술사 제외)","(궁수 제외)","(대검전사 제외)","(장궁병 제외)","(재사용 대기 시간: 10초)","(재사용 대기 시간: 각 8초)","1.5초마다 지나간 자리에 6초 동안 불길을 남긴다. 불길은 영역 위의 적에게 2초마다 [공격력 3%]의 지속 피해: 화상을 준다.","100 이상의 전력을 보유한 상태에서 각성 혹은 궁극기 사용 시, 과부하 상태가 된다.","100 이상의 전력을 보유한 상태에서 각성 혹은 궁극기 사용 시, 과부하 상태가 된다. 1초마다 자신의 현재 타겟 주변 3.5m 범위 내의 적들에게 [공격력 76%]의 피해를 주는 마력포를 발사하고 100의 전력을 소모한다. 전력이 100 미만이 될 경우 즉시 과부하가 종료된다.","100 이상의 전력을 보유한 상태에서 각성 혹은 궁극기 사용 시, 과부하 상태가 된다. 공격 적중 시, 대상 방향으로 전력을 방출하여 [공격력 76%]의 피해를 주고 100의 전력을 소모한다. 전력이 100 미만이 될 경우 즉시 과부하가 종료된다.","10m 이동할 경우, 다음 공격 시 타겟에게 바람 화살을 발사해 (공격력×127%/140%/152%)의 피해를 주고 10초 동안 이동 속도가 20% 증가한다. ","10초마다 3초 동안 공격력이 30% 증가한다.","10초마다 3초 동안 공격력이 36% 증가한다.","15초마다 2초 동안 바람을 모은 뒤 [공격력 460%]의 피해를 주는 모으기 공격을 한다.","15초마다 [공격력 420%]의 피해를 주고 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시키는 혹한 공격을 한다. 방어구 파괴는 중복 적용되지 않는다.","15초마다 [공격력 420%]의 피해를 주는 강력한 브레이크 공격을 한다.","15초마다 [공격력 440%]의 피해를 주는 강력한 공격을 한다.","16초마다 8초 동안 스킬 사용 속도가 35% 증가한다.","20초마다 10초 동안 스킬 사용 속도가 26% 증가한다.","20초마다 자신이 공격한 대상의 영혼을 쪼개, 자신만 공격할 수 있는 영혼 파편 4개를 소환한다.","3.5초마다 자신 주위 3m 범위 내의 적에게 (공격력×89%/98%/107%)의 피해를 준다.","3초 동안 이동하지 않을 경우, 공격력이 6% 증가한다.","3초 동안 이동하지 않을 경우, 공격력이 9% 증가한다.","4초 마다 가속 효과 중첩을 1 잃는다.","4초/3초/2초 동안 이동하지 않을 경우, 공격력이 22% 증가한다.","50 이상의 전력을 보유한 상태에서 각성 혹은 궁극기 사용 시, 과부하 상태가 된다. 공격 적중 시 선행 타격의 30% 피해를 주는 추가 공격이 발생하며, 1초마다 50의 전력을 소모한다. 전력이 50 미만이 될 경우, 즉시 과부하가 종료된다.","50 이상의 전력을 보유한 상태에서 각성 혹은 궁극기 사용 시, 과부하 상태가 된다. 치명타 피해가 32% 증가하며, 1초마다 50의 전력을 소모한다. 전력이 50 미만이 될 경우, 즉시 과부하가 종료된다.","5m 이동할 때마다 5초 동안 적에게 주는 피해가 16% 증가한다.","5m 이동할 때마다 모든 스킬의 재사용 대기 시간이 0.5초 감소한다. (재사용 대기 시간: 4초)","60초 동안 적을 추가로 처치하지 않으면 처치 수가 초기화된다.","가방의 무게가 50% 이하일 때 공격력이 20% 증가한다.","각성 혹은 궁극기 사용 시, 전력을 모두 소모하여 주변 10m 범위 내의 적들에게 전력 수치 × [공격력 0.762%]의 피해를 준다.","각성의 재사용 대기 시간이 38/39/40초 감소한다.","강타 강화 +61","강타 스킬 사용 시, 6초 동안 기본 공격이 [공격력 17%]의 지속 피해: 감전을 추가로 준다. (재사용 대기 시간: 10초)","강타 적중 시 4초 동안 적에게 주는 피해가 10% 증가하며, 연타 적중 시 3초 동안 적에게 주는 피해가 8% 증가한다.","강타 적중 시 [공격력 42%]의 지속 피해: 빙결을 주고, 10초 동안 이동 속도를 50%, 공격력을 10% 감소시킨다. (재사용 대기 시간: 3초)","강타 적중 시, 5초 동안 적에게 주는 연타 피해가 10% 증가한다. (재사용 대기 시간: 10초)","강타 적중 시, 5초 동안 적에게 주는 연타 피해가 18% 증가한다. (재사용 대기 시간: 10초)","강타 적중 시, 5초 동안 적에게 주는 연타 피해가 5% 증가한다. (재사용 대기 시간: 10초)","강타 적중 시, [공격력 30%]의 지속 피해: 빙결을 주고, 10초 동안 이동 속도를 50% 감소시킨다. (재사용 대기 시간: 3초)","강타 적중 시, 공격력이 3% 증가하며 해당 효과는 최대 3회까지 중첩된다. 3중첩 도달 시, 중첩을 모두 소모하여 5초 동안 공격력이 20% 증가한다.","강타 적중 시, 궁극기 게이지를 2 획득한다. (재사용 대기 시간: 0.5초)","강타 적중 시, 전방 넓은 범위의 적들에게 (공격력×110%)의 피해와 (공격력×35%)의 지속 피해: 화상을 준다.","강타 피해 적중 시,  6초 동안 적에게 주는 강타 피해가 28% 증가한다. (재사용 대기 시간: 4초)","강타 피해가 12% 증가한다.","강타 피해가 20%/22%/24% 증가한다.","강타 피해가 32% 증가한다.","강타 피해가 33.5% 증가한다.","강타 피해가 5% 증가한다.","강타 피해가 6%/8%/10%, 공격력이 6%, 치명타 확률이 4% 증가한다. 엠블럼의 각성 효과가 활성화될 때, 20초간 이 룬으로 증가한 능력치가 두 배가 된다.","강타, 연타, 무방비, 치명타, 추가타 공격 시, 8초 동안 공격력이 4.5%/5.1%/5.5% 증가하며, 해당 효과는 최대 5회까지 중첩된다. 각 공격력 증가 효과는 별도의 지속 시간을 가진다.","강타, 연타, 무방비, 카운터 공격 시, 10초 동안 공격력이 2.5% 증가하며, 해당 효과는 최대 4회까지 중첩된다. (재사용 대기 시간: 각 5초)","강화 소모품 사용 시, 20초 동안 적에게 주는 피해가 30% 증가한다.","검을 사용하는 클래스로 클래스 레벨 40을 달성할 때마다 공격력이 4%씩 증가하며 해당 효과는 최대 6회까지 중첩된다.","격앙 상태에서는 적에게 주는 피해가 57% 증가하며, 공격이 10회 적중하면 격앙이 사라진다. 격앙 상태에서는 투지를 얻을 수 없다.","결함: 만약 오르지 않았을 경우, 그만큼 감소한다.","결함: 멀티히트 피해가 10% 감소한다.","결함: 멀티히트 피해가 7.0% 감소한다.","결함: 스킬 사용 속도와 캐스팅 및 차지 속도가 8% 감소한다.","결함: 이동 속도가 8% 감소한다.","결함: 재사용 대기 시간 회복 속도가 6% 감소한다.","결함: 재사용 대기 시간 회복 속도가 9% 감소한다.","결함: 적에게 주는 피해가 10% 감소한다.","결함: 치명타 적중 시, 효과 중첩을 1 잃는다.","결함: 치명타 확률이 8% 감소한다.","골드 획득량이 3% 증가한다.","공격 속도가 21% 증가하며, 기본 공격의 추가타 확률이 21% 증가한다.","공격 속도가 30%/33%/36% 증가하며, 기본 공격의 추가타 확률이 30% 증가한다.","공격 시 50% 확률로 각성하여 20초 동안 공격력이 45%/55%/55%, 스킬 사용 속도, 캐스팅 및 차지 속도가 25% 증가한다.(재사용 대기 시간: 90초)","공격 시 50% 확률로 각성하여 20초 동안 상시 효과의 발동 주기가 1초로 변화하며, 범위 내의 모든 적에게 피해를 준다. ( 재사용 대기 시간 : 90초 )","공격 시 50% 확률로 각성하여 20초 동안 치명타 확률이 20%, 치명타 피해량이 50%/50%/62% 증가한다.(재사용 대기 시간: 90초)","공격 시 50% 확률로 각성하여 35초 동안 공격력이 55%/60%/60%, 공격 속도가 20%, 기본 공격의 추가타 확률이 20% 증가한다.(재사용 대기 시간: 90초)","공격 시 50% 확률로 각성하여 35초 동안 추가타 확률이 30% 증가하며, 추가타 적중 시 다음 공격은 선행 타격의 18%/18%/23% 만큼의 피해를 주는 추가 공격이 발생한다. ( 재사용 대기 시간 : 90초 )","공격 시 스킬 사용 속도, 공격 속도, 캐스팅 및 차지 속도가 15초 동안 6% 증가한다. 보유한 모든 충전을 전력으로 변환하고 변환된 전력 수치 × 0.06%만큼 스킬 사용 속도, 공격 속도, 캐스팅 및 차지 속도가 추가로 증가한다. ( 재사용 대기 시간 : 15초 )","공격 시 전방의 적들에게 [공격력 38%]의 피해와 [공격력 35%]의 지속 피해: 상처를 주고, 이동 속도가 30% 감소하는 약화 효과: 구속의 칼날을 부여한다.","공격 시, 대상에게 [공격력 254%]의 피해를 준다. 추가로, 대상이 무방비 상태일 경우 대상에게 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. (재사용 대기 시간: 10초)","공격 시, 대상의 체력이 80% 이상이거나 30% 이하일 경우, 10초 동안 적에게 주는 피해가 15% 증가한다.","공격 시, 적에게 [공격력 170.688%]의 피해를 준다. 보유한 모든 충전을 전력으로 변환하고, 변환된 전력 수치 × [공격력 1.778%]만큼의 피해를 추가로 준다. ( 재사용 대기 시간 : 15초 )","공격 시, 적에게 [공격력 76.2%]의 피해를 주고 15초 동안 공격력이 5% 증가한다. 보유한 모든 충전을 전력으로 변환하고, 변환된 전력 1마다 [공격력 1.016%]의 피해를 추가로 주며, 0.04%만큼 공격력이 추가로 증가한다. ( 재사용 대기 시간 : 15초 )","공격 시, 적에게 주는 피해가 15초 동안 9/11/% 증가한다.","공격 시, 추가타 확률이 15초 동안 8% 증가한다. 보유한 모든 충전을 전력으로 변환하고 변환된 전력 수치 × 0.09%만큼 추가타 확률이 추가로 증가한다. ( 재사용 대기 시간 : 15초 )","공격 시, 치명타 확률이 15초 동안 8% 증가한다. 보유한 모든 충전을 전력으로 변환하고 변환된 전력 수치 × 0.09%만큼 치명타 확률이 추가로 증가한다. ( 재사용 대기 시간 : 15초 )","공격 시, 타겟에게 5초 동안 약화 효과: 부패를 부여한다. 해당 효과를 보유한 적이 사망하면 타겟 주변 모든 적에게 [공격력 93%]의 지속 피해: 중독을 준다.","공격 시 50% 확률로 각성하여 20초 동안 강타 피해가 55.0% 증가한다. ( 재사용 대기 시간 : 90초 )","공격 시 50% 확률로 각성하여 20초 동안 강타 피해가 60% 증가한다. 또한 지속 시간 동안 공격 적중 시 대상과 3m 범위 내의 적들에게 [공격력 155%]의 추가 피해를 입히며 이 효과는 3초마다 한 번만 적용된다. ( 재사용 대기 시간 : 90초 )","공격 시 50% 확률로 각성하여 20초 동안 연타 피해가 55.0% 증가한다. ( 재사용 대기 시간 : 90초 )","공격 시 50% 확률로 각성하여 20초 동안 연타 피해가 60%/60%/75% 증가한다. 또한, 지속 시간 동안 공격 적중 시 [공격력 29%]의 추가 피해를 입히며 이 효과는 0.5초마다 한 번만 적용된다. ( 재사용 대기 시간 : 90초 )","공격 시 50% 확률로 각성하여 공격력이 20초 동안 30% 증가하며 공격 속도가 30% 증가한다. ( 재사용 대기 시간 : 90초 )","공격 적중 시 추가타가 발생하면 충전이 1 증가하고, 발생하지 않으면 1 감소한다. 이 효과는 최대 10회까지 중첩된다.","공격 적중 시, 10초 동안 용의 문장을 활성화한다. (재사용 대기 시간: 20초)","공격 적중 시, 15% 확률로 대상에게 화염, 냉기 혹은 전기 구체를 발사한다. 날아간 구체는 폭발하여 대상 주변 3m 범위 내의 적들에게 0.50의 피해와 0.80의 지속 피해: 화상, 빙결 또는 감전을 준다.","공격 적중 시, 15% 확률로 대상에게 화염, 냉기 혹은 전기 구체를 발사한다. 날아간 구체는 폭발하여 대상 주변 3m 범위 내의 적들에게 [공격력 5%]의 피해와 [공격력 8%]의 지속 피해: 화상, 빙결 또는 감전을 준다.","공격 적중 시, 20% 확률로 강화 효과: 열화: 맹공을 2중첩 얻는다. 스킬 사용 시 열화: 맹공을 1중첩 소모하여, 캐스팅 및 차지 속도와 스킬 사용 속도가 20% 증가한다.","공격 적중 시, 25% 확률로 최대 4명의 적에게 [공격력 116%]의 지속 피해: 감전을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 25% 확률로 최대 4명의 적에게 [공격력 56%]의 지속 피해: 감전을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 150%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 31%]의 지속 피해: 감전을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 31%]의 지속 피해: 빙결을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 31%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 31%]의 지속 피해: 화상을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 63%]의 지속 피해: 중독, 상처 혹은 두려움을 준다. (재사용 대기 시간: 각 10초)","공격 적중 시, 35% 확률로 [공격력 63%]의 지속 피해: 화상, 빙결 혹은 감전을 준다. (재사용 대기 시간: 각 10초)","공격 적중 시, 35% 확률로 [공격력 73%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 73%]의 지속 피해: 상처를 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 73%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 35% 확률로 [공격력 94%]의 지속 피해: 심판 혹은 절망을 준다. (재사용 대기 시간: 각 10초)","공격 적중 시, 35% 확률로 대상 주변 3m 범위 내의 적들에게 [공격력 84%]의 지속 피해: 심판을 준다. (재사용 대기 시간: 5초)","공격 적중 시, 6초 동안 스킬 피해가 4% 증가하고 이동 속도가 5% 감소한다. 이 효과는 최대 5회까지 중첩된다.","공격 적중 시, 75% 확률로 15초 동안 공격력이 15% 증가하거나, 또는 25% 확률로 15초 동안 공격력이 25% 감소한다. (재사용 대기 시간: 15초)","공격 적중 시, [공격력 162%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 162%]의 지속 피해: 상처를 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 162%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 213%]의 지속 피해: 감전을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 213%]의 지속 피해: 빙결을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 213%]의 지속 피해: 화상을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 감전을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 빙결을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 상처를 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 절망을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 356%]의 지속 피해: 화상을 준다. (재사용 대기 시간: 10초)","공격 적중 시, [공격력 533%]의 지속 피해: 심판을 준다. (재사용 대기 시간: 10초)","공격 적중 시, 결계를 생성하여 타겟과 그 주변에 [공격력 68%]의 피해를 입히고, 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. 결계는 1, 2, 4겹으로 늘어나며 최대치까지 늘어난 이후에는 다시 1겹으로 돌아온다. ( 재사용 대기 시간 : 5초 )","공격 적중 시, 대상 방향으로 사슬을 휘둘러 (공격력×76%)의 피해를 주고 100의 전력을 소모한다. 전력이 100 미만이 될 경우, 즉시 과부하가 종료된다.","공격 적중 시, 대상과 주위 2.5m내의 적들에게 [공격력 104%]의 피해를 주고 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시키며, 추가로 파괴된 갑옷을 부여한다. 파괴된 갑옷 효과 만료 시, 적에게 약화 효과: 구속의 칼날이 부여되어 있다면 [공격력 35%]의 피해를 준다. 방어구 파괴는 중복 적용되지 않는다. (재사용 대기 시간: 10초)","공격 적중 시, 대상에게 [공격력 100%]의 지속 피해: 빙결을 준다. (재사용 대기 시간: 5초)","공격 적중 시, 자신의 위치에 10초 동안 유지되는 마력의 룬을 만든다. 룬 위에 있으면 공격력이 18% 증가한다. (재사용 대기 시간: 15초)","공격 적중 시, 자신의 위치에 10초 동안 유지되는 보호의 룬을 만든다. 룬 위에 있으면 받는 피해가 18% 감소한다. (재사용 대기 시간: 15초)","공격 적중 시, 전방 10m 범위 내의 적에게 3가지 속성의 투사체를 발사하여 각각 (공격력×42%/47%/51%)의 화염,냉기,전기 속성 피해를 입힌다. ( 재사용 대기 시간: 5초 )","공격 적중 시, 전투 종료 시까지 15초마다 공격력과 방어력이 0.4%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","공격 적중 시, 전투 종료 시까지 15초마다 공격력과 방어력이 0.6%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","공격 적중 시, 전투 종료 시까지 15초마다 공격력과 방어력이 0.8%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","공격 적중 시, 전투 종료 시까지 15초마다 공격력과 방어력이 1%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","공격 적중 시, 전투 종료 시까지 5초마다 공격력과 방어력이 0.8%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","공격 적중 시, 전투 종료 시까지 5초마다 공격력과 방어력이 1%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","공격 적중 시, 주사위를 굴려 5초 동안 다음 효과 중 하나를 얻는다. 50% 확률로 2개의 효과를 얻는다. (재사용 대기 시간: 3초)","공격 적중 시, 체력의 15%만큼 피해를 흡수하는 보호막을 만든다. (재사용 대기 시간: 60초)","공격 적중 시, 충전이 1 증가한다. 충전은 0.3초 동안 지속되며, 최대 10회까지 중첩된다.","공격 적중 시, 타겟 주변 4m 범위 내의 적들에게 [공격력 59%]의 피해와 [공격력 71%]의 지속 피해: 중독을 준다.","공격 적중 시, 타겟에게 5초 동안 약화 효과: 부패를 부여한다. 해당 효과를 보유한 적이 사망하면 주변의 모든 적에게 [공격력 116%]의 지속 피해: 중독을 준다.","공격 적중 시, 타겟에게 [공격력 340%]의 독 피해를 준다. (재사용 대기 시간: 1~5초 중 무작위)","공격 적중 시, 타겟에게 맹독을 부여한다. 이 효과는 최대 5회까지 중첩된다.","공격 적중 시, 타겟에게 불덩이를 발사해 [공격력 32%]의 피해를 주고 5초 동안 지속되는 화염 지대를 만든다.","공격 적중 시, 타겟에게 약화 효과: 파멸의 낙인을 부여해 1초마다 [공격력 9%]의 암흑 피해를 8초 동안 준다.","공격 적중 시, 타겟에게 침투독을 부여한다. 이 효과는 최대 99회까지 중첩된다. (재사용 대기 시간: 0.5초)","공격 적중 시, 타겟의 위치에 4초 동안 지속되는 독 안개를 만든다. 독 안개는 3m 범위 내의 적에게 1초마다 [공격력 10%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 4초)","공격 적중 시, 타겟의 위치에 불길을 소환한다. 소환된 불길은 주변 3m 범위 내의 적들에게 8초 동안 1초마다 (공격력×19%)의 피해를 준다. ( 재사용 대기 시간 : 8초 )","공격 적중 시, 타겟의 위치에 회오리바람을 소환한다. 소환된 회오리바람은 주변 5m 범위 내의 적들을 중앙으로 3초 동안 끌어당기며, 매 0.5초마다 (공격력×38%/42%/47%)의 피해를 준다. ( 재사용 대기 시간 : 10초 )","공격 적중 시, 투지를 얻는다.","공격 적중 시, 파편을 흡수해 20초 동안 지속되는 신성 효과를 얻는다. 이 효과는 최대 10회까지 중첩된다. (재사용 대기 시간: 0.5초)","공격, 이동, 스킬 사용 속도, 캐스팅 및 차지 속도, 재사용 대기 시간 회복 속도가 10% 증가한다.","공격력 +20","공격력 +20%","공격력 +41","공격력과 방어력이 12% 증가한다.","공격력이 -5% 감소하는 대신, 치명타 피해가 25%  증가한다.","공격력이 10% 감소하는 대신, 치명타 확률이 30%  증가한다.","공격력이 10% 감소한다.","공격력이 10% 증가하고, 멀티히트 피해는 3% 감소한다.","공격력이 10% 증가한다. 자신과 전투 중인 적이 처치되었을 경우, 자신의 체력을 최대 체력의 5.4%만큼 회복한다.","공격력이 10%/12%/14% 증가한다.","공격력이 10%/12%/14% 증가한다. 체력이 50% 이하로 감소하면 20초 동안 공격력이 20% 추가로 증가한다. (재사용 대기 시간: 15초)","공격력이 11% 증가한다.","공격력이 12% 증가하고, 무방비 피해가 40% 증가한다.","공격력이 12%, 스킬 사용 속도가 8% 증가한다.","공격력이 12%/14%/16% 증가한다. 자신과 전투 중인 적이 처치되었을 경우, 자신의 체력을 최대 체력의 14.1%만큼 회복한다.","공격력이 14%, 공격 속도가 10% 증가한다.","공격력이 15% 증가하고, 멀티히트 피해는 5% 감소한다.","공격력이 15% 증가한다. 클래스 레벨 50을 달성할 때마다 추가로 공격력이 1%씩 증가하며 해당 효과는 최대 20회까지 중첩된다.","공격력이 15%/17%/19% 증가한다","공격력이 15%/18%/20% 증가하며, 궁극기 게이지 획득량이 20% 증가한다.","공격력이 16% 증가하고, 캐스팅 및 차지 속도가 15% 증가한다.","공격력이 16% 증가한다. 자신과 전투 중인 적이 처치되었을 경우, 자신의 체력을 최대 체력의 7%만큼 회복한다.","공격력이 17% 증가한다.","공격력이 17%/19%/21%, 공격 속도가 30% 증가하며, 기본 공격 추가타 확률이 30% 증가한다.","공격력이 18% 증가하고, 공격 적중 시 35% 확률로 [공격력 142%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 10초)","공격력이 18% 증가하고, 공격 적중 시 35% 확률로 [공격력 142%]의 지속 피해: 상처를 준다. (재사용 대기 시간: 10초)","공격력이 18% 증가하고, 공격 적중 시 35% 확률로 [공격력 142%]의 지속 피해: 심판을 준다. (재사용 대기 시간: 10초)","공격력이 18% 증가하고, 공격 적중 시 35% 확률로 [공격력 142%]의 지속 피해: 절망을 준다. (재사용 대기 시간: 10초)","공격력이 18% 증가하고, 공격 적중 시 35% 확률로 [공격력 142%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격력이 18%/20%/22% 증가하고, 무방비 피해가 48% 증가한다.","공격력이 18%/20%/22% 증가한다.","공격력이 19%/21%/23% 증가한다.","공격력이 20% 증가하고, 재사용 대기 시간 회복 속도가 8% 증가한다.","공격력이 20% 증가하고, 캐스팅 및 차지 속도가 15% 증가한다.","공격력이 20% 증가하며, 스킬 사용 시 5초 동안 공격 속도가 12% 증가한다.","공격력이 20%/22%/24% 증가하고, 캐스팅 및 차지 속도가 25% 증가한다.","공격력이 22% 증가하고, 캐스팅 및 차지 속도가 20% 증가한다.","공격력이 23%, 궁극기 게이지 획득량이 10% 증가한다.","공격력이 24%, 치명타 확률이 5% 증가한다.","공격력이 24%/26%/28% 증가한다.","공격력이 25% 증가한다.","공격력이 30% 증가한다.","공격력이 34% 증가한다.","공격력이 36% 증가한다.","공격력이 4.3%/6.3%/8.3%, 연타 피해, 강타 피해, 콤보 피해, 스킬 피해, 치명타 피해, 멀티 히트 피해가 각각 4.3% 증가한다.","공격력이 5% 감소한다.","공격력이 5% 증가한다. ","공격력이 5%, 치명타 확률이 15% 증가한다.","공격력이 6%/7%/8% 증가한다. 무방비 공격 적중 시, 10초 동안 적에게 주는 피해가 28.0% 증가한다.","공격력이 7.0% 증가한다. 체력이 50% 이하로 감소하면 20초 동안 공격력이 14.0% 추가로 증가한다. (재사용 대기 시간: 15초)","공격력이 8% 증가하며, 궁극기 게이지 획득량이 15% 증가한다.","공격력이 8% 증가한다.","공격력이 8%/10%/12% 증가한다. 전투 시작 시, 공격력이 30% 증가한다. 증가한 공격력은 매 3초마다 2%씩 감소한다.","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 145%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 145%]의 지속 피해: 상처를 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 145%]의 지속 피해: 심판을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 145%]의 지속 피해: 절망을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 88%]의 지속 피해: 감전을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 88%]의 지속 피해: 빙결을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 88%]의 지속 피해: 중독을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가하고, 공격 적중 시 35% 확률로 [공격력 88%]의 지속 피해: 화상을 준다. (재사용 대기 시간: 10초)","공격력이 9% 증가한다.","공격이 치명타로 적중하지 않을 때마다 치명타 확률이 12% 증가한다. 증가한 치명타 확률은 치명타 적중 시 초기화된다.","공명하는 수정의 각인을 보유한 경우, 초기 중첩 5회가 부여된다.","궁극기 +291","궁극기 게이지 획득량이 15% 감소한다.","궁극기 게이지 획득량이 15% 증가한다.","궁극기 게이지 획득량이 20% 증가한다.","궁극기 게이지를 획득할 수 없게 되며, 공격력이 20% 증가한다.","궁극기 사용 시, 10초 동안 1초마다 주변 적들에게 [공격력 48%]의 지속 피해: 감전을 준다.","궁극기 사용 시, 12초 동안 공격 적중 시 타겟에게 [공격력 150%]의 피해를 추가로 준다. 이 효과는 1초마다 한 번만 적용된다.","궁극기 사용 시, 15초 동안 공격력이 8% 증가한다.","궁극기 사용 시, 15초 동안 적에게 주는 모든 피해가 30% 증가한다.","궁극기 사용 시, 15초 동안 적에게 주는 피해가 15% 감소한다.","궁극기 사용 시, 20초 동안 공격력이 18% 증가한다.","궁극기 사용 시, 20초 동안 공격력이 23% 증가한다.","궁극기 사용 시, 20초 동안 공격력이 25%/27%/29% 증가한다.","궁극기 사용 시, 20초 동안 공격력이 30% 증가하지만 궁극기 게이지 획득량이 20% 감소한다.","궁극기 사용 시, 30초 동안 적에게 주는 피해가 22% 증가한다.","궁극기 사용 시, 30초 동안 적에게 주는 피해가 30%/32%/34% 증가한다.","궁극기 사용 시, 모든 천공의 불길을 소모하여 15초 동안 적에게 주는 피해량이 소모한 중첩 당 3.5%/3.5%/3.5% 증가한다.","궁극기 사용 시, 자신과 주위 15m 내의 아군에게 15초 동안 8%/10%/12%의 공격력 증가 효과를 부여한다.","궁극기 사용 시, 적에게 주는 피해가 15초 동안 30% 증가한다.","궁극기 스킬 레벨이 30으로 고정된다.","궁극기 스킬로 주는 피해가 15% 증가한다.","궁극기 스킬로 주는 피해가 21% 증가한다.","급소 회피 +11","급소 회피 +134","급소 회피 +219","급소 회피 +22","급소 회피 +294","기본 공격 사용 시, 5초 동안 스킬 사용 속도가 10% 증가한다.","기본 공격 사용 시, 모든 스킬의 재사용 대기 시간이 9% 감소한다.","기본 공격 적중 시, 25% 확률로 타겟 주변 적 4명에게 [공격력 9%]의 지속 피해: 화상을 준다. (재사용 대기 시간: 0.2초)","기본 공격 적중 시, 7초 동안 독, 출혈로 주는 피해가 10% 증가한다.","기본 공격 적중 시, 7초 동안 정신, 신성, 암흑으로 주는 피해가 10% 증가한다.","기본 공격 적중 시, 모든 스킬의 재사용 대기 시간이 9% 감소한다.","기본 공격으로 주는 피해가 30% 증가한다.","남은 체력이 50% 이하인 적을 공격했을 경우, 10초 동안 공격력이 추가로 20% 증가한다.","누적 효과가 발생할 때, 추가로 한 번 더 발생한다.","누적:  공격력과 방어력이 6%/8%/10% 증가한다. 전투 시작 시, 전투 종료 까지 30초마다 공격력과 방어력이 추가로 2%씩 증가하며, 해당 효과는 최대 10회까지 중첩된다.","누적:  공격이 적중할 때마다 10초 동안 공격력이 1.7% 증가하며, 치명타 확률이 0.5% 증가한다. 해당 효과는 최대 10회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","누적:  공격이 적중할 때마다 10초 동안 공격력이 2%/2.2%/2.4%, 치명타 확률이 1% 증가한다. 해당 효과는 최대 10회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","누적:  공격이 적중할 때마다 8초 동안 적에게 주는 피해가 1.4%/1.6%/1.7% 증가한다. 해당 효과는 최대 16회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","누적:  스킬을 사용할 때마다 10초 동안 공격력이 3.5%/3.8%/4% 증가한다. 해당 효과는 최대 6회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","누적:  스킬을 사용할 때마다 8초 동안 공격력이 3.5% 증가한다. 해당 효과는 최대 4회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","누적:  스킬을 사용할 때마다 8초 동안 스킬 재사용 대기 시간 회복 속도가 3%/3.3%/3.6% 빨라진다. 해당 효과는 최대 6회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","누적: 궁극기 사용 시, 전투가 끝날 때까지 공격력이 0.6%/0.7%/0.8%, 치명타 확률이 0.6%, 적에게 주는 피해가 0.6% 증가한다. 이 효과는 최대 30회까지 중첩된다.","누적: 전투 시, 5초마다 천공의 불길 효과를 얻는다. 이 효과는 최대 8회까지 중첩된다.","누적: 전투 시, 천체 정렬 효과를 얻어 10초마다 공격력과 적에게 주는 피해가 3%/3.2%/3.4%씩 증가한다. 이 효과는 최대 6회까지 중첩된다.","대상에게 부여한 약화 효과 1개당 적에게 주는 피해가 4% 증가한다. 최대 5개까지 적용된다. (최대 20%)","두 조건을 모두 만족할 경우, 추가타 확률이 7% 증가한다.","또한, 공격력이 5% 증가한다.","맹독은 5초 동안 1초마다 [공격력 17%]의 피해를 준다.","모든 결함 효과를 제거한다.","모든 스킬의 재사용 대기 시간이 18% 감소한다.","무방비 공격 시 각성하여 20초 동안 적에게 주는 스킬 피해가 55.0% 증가하며, 모든 스킬의 재사용 대기 시간이 초기화된다. ( 재사용 대기 시간 : 90초 )","무방비 공격 시 각성하여 20초 동안 적에게 주는 스킬 피해가 55.0% 증가한다. ( 재사용 대기 시간 : 90초 )","무방비 공격 적중 시, 10초 동안 적에게 주는 스킬 피해가 15% 증가한다.","무방비 공격 적중 시, 10초 동안 캐스팅 및 차지 속도와 스킬 사용 속도가 추가로 25% 증가한다.","무방비 공격 적중 시, 15초 동안 적에게 주는 피해가 28.0% 증가한다.","무방비 공격 적중 시, 3초 동안 스킬 사용 속도 및 공격 속도가 24% 증가한다.","무방비 공격 적중 시, 3초 동안 스킬 피해 증가량이 25%, 재사용 대기 시간 회복 속도 증가량이 10%로 바뀐다.","무방비 공격 적중 시, 5초 동안 스킬 사용 속도 및 공격 속도가 32% 증가한다.","무방비 공격 적중 시, 5초 동안 치명타 확률이 25% 증가한다.","무방비 공격 적중 시, 불명예 상태가 되어 3초 동안 이 효과가 절반이 된다.","무방비 공격 적중 시, 타겟 주변 3m 범위 내의 적들에게 [공격력 22%]의 피해를 준다. (재사용 대기 시간: 1초)","무방비 공격 적중 시, 타겟에게 [공격력 22%]의 암흑 피해를 준다. (재사용 대기 시간: 1초)","무방비 공격 적중 시, 타겟에게 [공격력 31%]의 지속 피해: 감전을 추가로 준다. (재사용 대기 시간: 1초)","무방비 공격 적중 시, 타겟의 위치에 꽃잎 회오리를 생성해 2초 동안 0.5초마다 [공격력 20%]의 피해를 준다. (재사용 대기 시간: 2초)","무방비 피해가 15% 감소한다.","무방비 피해가 28% 증가한다.","받는 지속 피해가 12% 감소한다.","받는 지속 피해가 16% 감소한다.","받는 지속 피해가 20% 감소한다.","받는 지속 피해가 8% 감소한다.","밤의 축복이 활성화된 동안 퀵슬롯 아이템 사용 시, 최대 체력의 30%만큼 피해를 입고 15초 동안 강화 효과: 어둠의 맹약을 얻는다.","방어구 파괴는 중복 적용되지 않는다. (재사용 대기 시간: 3초)","방어력 +18","방어력 +9","방어력이 10% 증가한다.","방어력이 15% 증가한다.","방어력이 20% 증가한다.","별의 탄생 룬을 장착하지 않은 경우, 공격 적중 시 5초 동안 자신 주변의 적들의 이동 속도를 30% 감소시키고, 1초마다 [공격력 30%]의 피해를 준다. (재사용 대기 시간: 15초)","별의 탄생 룬을 장착하지 않은 경우, 공격 적중 시 타겟에게 [공격력 370%]의 피해를 추가로 준다. (재사용 대기 시간: 15초)","별의 탄생 룬을 장착하지 않은 경우, 공격 적중 시 폭발을 일으켜 타겟에게 [공격력 250%]의 피해를 준다. (재사용 대기 시간: 15초)","별의 탄생 룬을 장착한 경우, 공격 적중 시 별의 탄생 효과가 최대 중첩이면 이를 전부 소모하여 지속 시간이 9초로 증가하고, 대상에게 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. (재사용 대기 시간: 20초) 방어구 파괴는 중복 적용되지 않는다.","별의 탄생 룬을 장착한 경우, 공격 적중 시 별의 탄생 효과가 최대 중첩이면 이를 전부 소모하여 타겟 주변의 적들에게 [공격력 170%]의 피해를 주고 브레이크시킨다. (재사용 대기 시간: 20초)","별의 탄생 룬을 장착한 경우, 공격 적중 시 별의 탄생 효과가 최대 중첩이면 이를 전부 소모하여 타겟에게 [공격력 120%]의 피해를 주고, 타겟 주변의 적들에게 [공격력 60%]의 피해를 준다. (재사용 대기 시간: 20초)","보유한 모든 충전을 전력으로 변환하고 변환된 전력 수치 × 0.09%만큼 적에게 주는 피해가 추가로 증가한다.(재사용 대기 시간: 15초)","보유한 자원이 33% 미만일 경우, 공격력이 5% 증가한다.","보유한 자원이 33% 미만일 경우, 공격력이 7.0% 증가한다.","보유한 자원이 50% 미만일 경우, 공격력이 9% 증가한다.","보유한 자원이 50% 미만일 경우, 적에게 주는 피해가 12%/13%/14%, 추가타 확률이 7.0% 증가한다.","보유한 자원이 50% 미만일 경우, 적에게 주는 피해가 8%, 추가타 확률이 5% 증가한다.","보유한 자원이 50% 미만일 경우, 적에게 주는 피해가 9%, 추가타 확률이 6% 증가한다.","보호막 계열 효과가 유지되는 동안 공격력이 10% 증가한다. 30초가 지날 때마다 최대 체력의 8%의 피해를 흡수하는 보호막이 생성된다.","보호막 계열 효과가 유지되는 동안 공격력이 15% 증가한다.","보호막 계열 효과가 유지되는 동안 공격력이 17%/19%/21% 증가한다. 포션을 사용하거나 30초가 지날 때마다 최대 체력의 8%의 피해를 흡수하는 보호막이 생성된다.","부활 시, 20초간 공격력 +20%, 방어력 +20%","불씨 0~7: [공격력 26%]의 피해 / 불씨 8~15: 더 넓은 범위에 [공격력 39%]의 피해","불씨가 16이 되면 불씨 폭주 상태가 되어 [공격력 78%]의 피해를 주지만, 피해를 줄 때마다 불씨를 1 잃는다. 불씨가 8이 되면 불씨 폭주가 끝난다.","브레이크 +291","브레이크 +393","브레이크 스킬로 주는 피해가 24% 증가한다. 추가로 적에게 주는 브레이크 피해가 24% 증가한다.","브레이크 스킬로 주는 피해가 24%/27%/30% 증가한다. 추가로 적에게 주는 브레이크 피해가 24% 증가하며, 무방비 피해가 24% 증가한다.","브레이크 피해가 20%, 무방비 피해가 10% 증가한다.","빛 계열 룬을 5개 이상 장착한 경우, 치명타 확률이 13%, 재사용 대기 시간 회복 속도가 12% 증가한다.","빛, 어둠, 용 계열 룬을 각각 2개 이상 장착한 경우, 공격력이 6% 증가한다.","빛, 어둠, 용 계열 룬을 각각 3개 이상 장착한 경우, 공격력이 3% 추가로 증가한다.","빠른 스킬 +291","사용한 스킬을 5초 내에 다시 사용할 경우, 해당 스킬로 주는 피해가 6% 증가한다. 이 효과는 최대 3회까지 중첩되며 지속 시간은 중첩마다 개별로 가진다.","살아있는 원소 룬으로 얻는 원소의 힘 효과가 증가한다. (1개: 218%, 2개: 105%, 3개: 68%)","살아있는 원소의 강력한 공격 주기가 10초로 감소하고, 살아있는 원소가 주는 피해가 30% 증가한다.","상시 효과 : 강타 피해가 10% 증가한다.","상시 효과 : 강타 피해가 8%/10%/10%, 스킬 사용 속도가 8%/10%/10% 증가한다.","상시 효과 : 공격 속도가 15% 증가한다.","상시 효과 : 연타 피해가 10% 증가한다.","상시 효과 : 연타 피해가 8%/10%/10%, 재사용 대기 시간 회복 속도가 8%/10%/10% 증가한다.","상시 효과 : 적에게 주는 피해가 10% 증가한다.","상시 효과 : 적에게 주는 피해가 21%/23%/23% 증가한다.","상시 효과: 공격 속도가 24%/24%/27%, 기본 공격 추가타 확률이 24%/24%/27% 증가한다.","상시 효과: 스킬 사용 속도, 캐스팅 및 차지 속도가 14%/14%/16%, 캐스팅 및 차지 스킬의 피해량이 14%/14%/16% 증가한다.","상시 효과: 전투 중, 5초마다 5m 범위 내의 가장 가까운 대상에게 (공격력×118%/124%/131%)의 피해를 준다.","상시 효과: 추가타 확률이 12%/14%/14% 증가한다.","상시 효과: 치명타 확률이 5%/7%/7%, 치명타 피해량이 10%, 적에게 주는 피해가 5%/7%/7% 증가한다.","상의에 각인 시, 기본 공격이 30% 확률로 타겟에게 [공격력 125%]의 지속 피해: 화상을 준다.","생존 스킬 사용 시, 전방의 적들에게 [공격력 80%]의 피해를 주고 10초 동안 이동 속도를 30% 감소시킨다.","생존 태그가 있는 스킬 사용 시, 수호자 효과를 얻는다. 수호자가 3회 중첩되면 10초 동안 집결의 깃발을 세워, 2초마다 넓은 범위 내의 아군 체력을 최대 체력의 1%만큼 회복시킨다.","성운 중첩 수가 홀수이면 1중첩당 강타 피해가 1.2%, 짝수이면 1중첩당 연타 피해가 1.2% 증가한다.","성운 효과가 5중첩 이상인 상태에서 모두 소멸하면, 6초 동안 강타 피해가 23%, 연타 피해가 23% 증가한다. 이 효과가 지속되는 동안에는 성운 효과를 얻을 수 없다. (재사용 대기 시간: 20초)","소환 태그가 있는 스킬 사용 시, 차원의 균열 효과를 얻는다. 차원의 균열이 3회 중첩되면 균열을 열어 타겟 주변의 적들에게 [공격력 200%]의 피해를 준다. (재사용 대기 시간: 8초)","순발력이 있으면 공격 속도와 스킬 사용 속도가 8% 증가한다. 이 효과는 최대 3회까지 중첩되며, 중첩당 초기 효과의 25%만큼 추가로 증가한다. (최대 12%) 지속 시간은 중첩마다 개별로 가진다.","스킬 5회 사용 시, 모든 스킬의 재사용 대기 시간이 초기화된다. (재사용 대기 시간: 60초)","스킬 사용 또는 기본 공격 시, 25% 확률로 5초 동안 캐스팅 및 차지 속도가 10% 증가한다.","스킬 사용 또는 기본 공격 시, 35% 확률로 5초 동안 캐스팅 및 차지 속도가 15% 증가한다.","스킬 사용 또는 기본 공격 시, 35% 확률로 5초 동안 캐스팅 및 차지 속도가 20% 증가한다.","스킬 사용 속도 및 공격 속도 19% 증가 / 강타 피해 23% 증가 / 치명타 피해 23% 증가 / 적에게 주는 피해 19% 증가","스킬 사용 속도 및 공격 속도가 10%/12%/14% 증가한다. 무방비 공격 적중 시, 10초 동안 스킬 사용 속도 및 공격 속도가 24% 추가로 증가한다.","스킬 사용 속도가 10%, 적에게 주는 피해가 20% 증가한다.","스킬 사용 속도가 15%, 재사용 대기 시간 회복 속도가 15% 증가한다.","스킬 사용 속도가 3% 증가한다.","스킬 사용 시 전투 종료 시까지 공격력과 방어력이 2.5%씩 증가하며, 해당 효과는 최대 8회까지 중첩된다.","스킬 사용 시, 10초 동안 자신이 준 가장 강한 피해를 최대 3회까지 저장한다. 지속 시간이 끝나면 저장한 피해의 50%를 자신 주변의 적들에게 나누어 준다. (재사용 대기 시간: 30초)","스킬 사용 시, 20% 확률로 5초 동안 캐스팅 및 차지 속도와 스킬 사용 속도가 14.0% 증가한다.","스킬 사용 시, 25% 확률로 5초 동안 캐스팅 및 차지 속도와 스킬 사용 속도가 20%/22%/24% 증가한다.","스킬 사용 시, 6초 동안 공격력이 5.5% 증가한다. 해당 효과는 최대 4회까지 중첩되며 지속 시간은 스택마다 개별로 가진다.","스킬 사용 시, 다음 기본 공격 적중 시 대상에게 [공격력 152%]의 피해를 추가로 입히고, 다음 1회의 공격 속도가 10% 증가한다.","스킬 사용 시, 다음 기본 공격 적중 시 타겟에게 [공격력 112%]의 피해를 추가로 준다. (재사용 대기 시간: 5초)","스킬 사용 시, 다음 기본 공격이 적 주변 3m 범위의 모든 적들에게 [공격력 41%]의 지속 피해: 절망을 준다.","스킬 위력 +291","스킬 적중 시, 5초 동안 공격 속도가 30% 증가한다.","스킬 적중 시, 5초 동안 공격 속도가 54%  증가한다.","스킬 피해가 10%, 재사용 대기 시간 회복 속도가 25% 증가한다.","스킬 피해가 21% 증가한다.","스킬 피해가 29% 증가한다.","스킬 피해가 7% 증가한다.","스킬 피해량과 기본 공격 피해량이 15% 증가한다.","스킬 피해량이 22% 증가한다.","스킬 피해량이 30%/31.5%/33% 증가한다.","스킬을 사용할 때마다 5초 동안 공격력이 3.5% 증가하며, 해당 효과는 최대 4회까지 중첩된다.","스킬을 사용할 때마다 8초 동안 공격력이 5.5% 증가한다. 해당 효과는 최대 5회까지 중첩된다.","신성 1중첩당 공격력이 1%, 추가타 확률이 0.6% 증가한다.","신성 효과가 5중첩 이상인 상태에서 모두 소멸하면, 6초 동안 공격력이 22%, 추가타 확률이 10% 증가한다. 이 효과가 지속되는 동안에는 신성 효과를 얻을 수 없다. (재사용 대기 시간: 20초)","아군 회복 시, 15초 동안 자신의 공격력이 18% 증가한다.","아군 회복 시, 15초 동안 자신의 공격력이 20% 증가한다.","아군의 체력을 회복시키면 15초 동안 적에게 주는 피해가 5% 증가한다. 해당 효과는 최대 3회까지 중첩된다. (재사용 대기 시간: 5초)","아군의 체력을 회복시키면 5초 동안 공격력이 15%/18%/20% 증가하며 회복량이 9% 증가한다.","아군의 체력을 회복시키면 대상과 자신의 공격력이 12초 동안 13% 증가한다.","아군의 체력을 회복시키면 대상과 자신의 공격력이 12초 동안 13% 증가한다. ","액티브 2번 슬롯 스킬 사용 시, 연마 효과를 얻는다. 이 효과는 최대 5회까지 중첩된다.","액티브 4번 슬롯 스킬을 4회 사용할 때마다 액티브 4번 슬롯 스킬로 주는 피해가 66% 증가한다.","약화 효과: 파괴된 갑옷을 보유한 대상에게는 두 배의 직접 피해를 준다. (재사용 대기 시간: 8초)","약화 효과: 파멸의 낙인을 보유한 적이 있을 경우 중첩 당 피해가 0.6% 추가 증가한다.","어둠 계열 룬을 6개 이상 장착한 경우, 공격력이 24%, 궁극기 스킬로 주는 피해가 8% 증가한다.","어둠의 맹약은 전투마다 한 번만 얻을 수 있다.","어둠의 맹약이 지속되는 동안 스킬 사용 속도가 10% 증가하고, 브레이크되지 않는다.","어시스트 모드일 시, 궁극기를 자동으로 사용한다.","연계 스킬의 마지막 공격 적중 시, 대상 주변 3m 범위 내의 적에게 8.70의 지속 피해: 감전을 준다.","연계 스킬의 마지막 공격 적중 시, 대상 주변 3m 범위 내의 적에게 [공격력 87%]의 지속 피해: 감전을 준다.","연마 1중첩당 액티브 2번 슬롯 스킬로 주는 피해가 6.5% 증가하며, 액티브 2번 슬롯 스킬 사용 시 지속 시간이 갱신된다.","연속 베기 및 블레이드 스매시 스킬 적중 시, 10% 확률로 11의 피해를 추가로 준다. (재사용 대기 시간: 3초)","연속 베기 및 블레이드 스매시 스킬 적중 시, 10% 확률로 [공격력 110%]의 피해를 추가로 준다. (재사용 대기 시간: 3초)","연타 강화 +61","연타 스킬 사용 시, 6초 동안 기본 공격이 타겟 주변 최대 4명의 적에게 [공격력 13%]의 지속 피해: 화상을 추가로 준다. (재사용 대기 시간: 10초)","연타 적중 시, 5초 동안 적에게 주는 강타 피해가 10% 증가한다. (재사용 대기 시간: 10초)","연타 적중 시, 5초 동안 적에게 주는 강타 피해가 18% 증가한다. (재사용 대기 시간: 10초)","연타 적중 시, 5초 동안 적에게 주는 강타 피해가 5% 증가한다. (재사용 대기 시간: 10초)","연타 적중 시, 전방 넓은 범위의 적들에게 (공격력×110%)의 피해와 (공격력×35%)의 지속 피해: 빙결을 준다.","연타 적중 시, 타겟에게 0.55의 지속 피해: 절망을 주고 10초 동안 적에게 주는 피해가 3% 증가한다. 해당 효과는 최대 3회까지 중첩된다. (재사용 대기시간 0.5초)","연타 피해 적중 시,  6초 동안 적에게 주는 연타 피해가 28% 증가한다. (재사용 대기 시간: 4초)","연타 피해가 10%, 스킬 피해가 10% 증가한다.","연타 피해가 16% 증가한다.","연타 피해가 19% 증가한다.","연타 피해가 20%/22%/24% 증가한다.","연타 피해가 23%/25%/27% 증가한다.","연타 피해가 31% 증가한다.","연타 피해가 5% 감소한다.","연타 피해가 5% 증가한다.","연타 피해가 6%/8%/10%, 공격력이 6%, 추가타 확률이 4% 증가한다. 엠블럼의 각성 효과가 활성화될 때, 20초간 이 룬으로 증가한 능력치가 두 배가 된다.","영혼 파편을 처치할 때마다 [공격력 40%]의 피해를 주고, 15초 동안 공격력이 3% 증가한다. 이 효과는 최대 4회까지 중첩된다.","용 계열 룬을 5개 이상 장착한 경우, 공격력이 16%, 스킬 사용 속도가 12% 증가한다.","용의 문장이 종료되면, 충전된 힘 1회당 [공격력 100%]의 피해가 추가된 폭발을 일으켜 자신 주변의 적들에게 피해를 준다.","용의 문장이 활성화된 동안 2초마다 힘을 충전한다. 이 효과는 최대 10회까지 중첩된다.","용의 문장이 활성화된 동안 브레이크 피해가 20%, 강타 피해가 11.5%, 무방비 피해가 12% 증가한다.","용의 문장이 활성화된 동안 치명타 확률이 10% 증가한다.","원소 지속 피해를 보유한 적에게 주는 피해가 16% 증가하고, 적에게 주는 무방비 피해가 16% 증가한다.","원소의 힘을 받아 공격력이 12%, 스킬 사용 속도가 4% 증가한다.","원소의 힘을 받아 공격력이 12%, 추가타 확률이 4% 증가한다.","원소의 힘을 받아 공격력이 12%, 치명타 피해가 4% 증가한다.","원소의 힘을 받아 공격력이 12%, 치명타 확률이 4% 증가한다.","유일 거신의 파편","음식 효과가 지속되는 동안 공격력이 15% 증가하고, 배고픈 상태로 전투 시 5초마다 체력을 5% 잃는다.","음식 효과를 갖고 있을 때, 공격력이 12% 증가한다.","음식 효과를 갖고 있을 때, 공격력이 14% 증가한다.","음식 효과의 지속 시간이 5분 감소한다.","이 룬은 빛, 어둠, 용 계열 룬으로 모두 취급된다.","이 효과는 10초마다 최대 2회 발동한다.","이 효과는 최대 4회까지 중첩된다.","이 효과로 적에게 처음 피해를 주면 불씨를 1 얻고, 이 효과로 피해를 10회 줄 때마다 불씨를 1 얻는다. 불씨는 최대 16개까지 얻을 수 있다.","이동 속도 감소 효과를 보유한 적 공격 시, 적에게 주는 피해가 6% 증가한다.","이동 속도 증가량 1%당 적에게 주는 피해가 0.4% 증가한다.","이동 속도가 20% 감소한다.","이동 스킬 사용 시, 10초 동안 적에게 주는 피해가 12% 증가하고 이동 속도가 30% 증가한다.","이동 스킬 사용 시, 5초 동안 공격력이 5% 증가한다.","이동 스킬 사용 시, 5초 동안 공격력이 8% 증가한다.","이동 스킬 사용 시, 6초 동안 공격력이 7.0% 증가한다.","이동 스킬 사용 시, 7초 동안 공격력이 9% 증가한다.","이동 스킬 사용 시, 전방의 적들에게 [공격력 80%]의 피해를 주고 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다.","이동 시작 시, 4초 동안 공격력이 20% 증가한다.","이동 태그가 있는 스킬 사용 시, 12초 동안 순발력 효과를 얻는다. (10초마다 최대 2회)","이동하지 않는 동안 1초마다 이동 속도가 10%씩 증가한다. (최대 50%)","이동할 경우, 3초 후에 증가한 이동 속도가 사라진다.","자신 주변 15m 범위 내에 아군이 없을 경우, 적에게 주는 피해가 5%, 공격력이 12% 추가로 증가한다.","자신 주변 5m 범위 내에 있는 적의 수가 많을수록, 적에게 받는 피해가 최대 12%까지 감소한다.","자신 주변 5m 범위 내에 있는 적의 수가 많을수록, 적에게 받는 피해가 최대 15%까지 감소한다.","자신 주변 5m 범위 내에 있는 적의 수가 많을수록, 적에게 받는 피해가 최대 9%까지 감소한다.","자신 주변 5m 범위 내에 있는 적의 수에 따라 적에게 주는 피해가 최대 10%까지 증가한다.","자신 주변 5m 범위 내에 있는 적의 수에 따라 적에게 주는 피해가 최대 15%까지 증가한다.","자신 주변 5m 범위 내에 있는 적의 수에 따라 적에게 주는 피해가 최대 18%까지 증가한다.","자신 주변 6m 범위 내에 있는 적의 수가 많을수록, 적에게 입히는 피해가 최소 12%에서 최대 16%까지 증가한다. 적에게 받는 피해는 최소 8%에서 최대 12%까지 감소한다. 적이 3명일 때 최대 효과를 가진다.","자신과 전투 중인 적이 처치되었을 경우, 자신의 체력을 최대 체력의 7%만큼 회복한다.","자신의 공격에 적중당한 대상이 자신으로부터 지속 피해: 화상,지속 피해: 빙결,지속 피해: 감전,지속 피해: 상처,지속 피해: 중독,지속 피해: 절망,지속 피해: 두려움,지속 피해: 심판 효과을 받을 때마다 중첩을 쌓는다. 중첩이 3회 쌓일 경우, 중첩을 전부 소모하여 (공격력×102%/112%/122%)의 피해를 준다. 이 효과는 각 대상마다 4초에 한 번만 발동한다.","자신의 공격이 적에게 적중 할 때마다 중첩을 쌓는다. 중첩이 3회 쌓일 경우, 중첩을 전부 소모하여 [공격력 51%]의 피해를 주고, 자신의 공격력을 10초 동안 10%/12%/14% 증가시킨다. 이 효과는 각 대상마다 3초에 한 번만 발동한다.","자원이 50% 이상일 때, 추가타 확률이 12% 증가한다.","장비를 +10 강화 시, 적에게 주는 피해가 7.0% 증가한다.","장비를 +10, +15 강화 시 각각 공격력이 3% 추가로 증가한다.","장비를 +10, +15 강화 시 각각 적에게 주는 피해가 3% 추가로 증가한다.","장비를 +15 강화 시, 50% 확률로 추가 중첩이 발생한다.","장비를 +15 강화 시, 5초마다 발사되는 마력 사슬이 추가된다.","장비를 +15 강화 시, 공격력 증가 최대치가 40%로 변경된다.","장비를 +15 강화 시, 공격력이 7.0% 증가한다.","장비와 보석 장착을 잊은 경우,\n던전 입장 후에 안내한다.","장착 시, 살아있는 바람이 소환되어 함께 다닌다. 전투 중 2초마다 주 타겟에게 [공격력 24%]의 피해를 준다.","장착 시, 살아있는 빙하가 소환되어 함께 다닌다. 전투 중 2초마다 주 타겟에게 [공격력 24%]의 피해를 준다.","장착 시, 살아있는 어둠이 소환되어 함께 다닌다. 전투 중 2초마다 주 타겟에게 [공격력 50%]의 피해와 [공격력 20%]의 지속 피해: 절망을 준다.","장착 시, 살아있는 화염이 소환되어 함께 다닌다. 전투 중 2초마다 주 타겟에게 [공격력 24%]의 피해를 준다.","장착한 마력이 깃든 형상 룬의 감소 효과가 증가 효과로 반전되고, 모든 효과가 1.5배가 된다.","장착한 마력이 깃든 형상 룬의 마지막 효과가 첫 번째 효과와 같은 증가 수치로 바뀐다.","장착한 마력이 깃든 형상 룬의 증가 효과와 감소 효과가 모두 2배가 된다.","장착한 빛 계열 룬의 수가 짝수일 경우 적에게 주는 피해가 12%, 추가타 확률이 13% 증가한다.","장착한 빛 계열 룬의 수가 홀수일 경우 공격력이 12%, 치명타 확률이 13% 증가한다.","장착한 살아있는 원소 룬이 없으면 공격력이 36% 증가한다.","재사용 대기 시간 회복 속도가 15%, 스킬 피해가 7% 증가한다.","재사용 대기 시간 회복 속도가 29%/31%/33% 증가한다.","저주 받은 무기로 공격 시, 30% 확률로 대상에게 암흑 구체를 발사한다. 날아간 구체는 폭발하여 대상 주변 3m 범위 내의 적들에게 [공격력 34%]의 지속 피해: 절망을 준다. (재사용 대기 시간: 2초)","적 처치 시, 15초 동안 공격력이 2.5% 증가한다.","적 처치 시, 5초 동안 다음 공격의 치명타 확률이 50% 증가한다.","적 처치 시, 연쇄 사냥 효과를 얻어 연타 피해가 12%, 공격력이 5% 증가한다. 적을 처치할 때마다 지속 시간이 8초씩 연장된다.","적에게 주는 브레이크 피해가 10% 증가한다.","적에게 주는 브레이크 피해가 20% 증가한다.","적에게 주는 브레이크 피해가 30% 증가하며, 무방비 피해가 18% 증가한다.","적에게 주는 피해가  20% 증가한다.","적에게 주는 피해가  7.0% 증가한다.","적에게 주는 피해가 10% 감소한다.","적에게 주는 피해가 10%/12%/14% 증가한다.","적에게 주는 피해가 10%/13%/16% 증가한다.","적에게 주는 피해가 11%, 치명타 피해가 11% 증가한다.","적에게 주는 피해가 12%, 추가타 확률이 16% 증가한다.","적에게 주는 피해가 14% 증가한다.","적에게 주는 피해가 17% 증가한다.","적에게 주는 피해가 18%/20%/22% 증가한다.","적에게 주는 피해가 19% 증가한다.","적에게 주는 피해가 20% 증가하며, 퀵슬롯 아이템을 사용했을 경우 10초 동안 받는 피해가 20% 감소한다.","적에게 주는 피해가 20%/22%/24% 증가한다.","적에게 주는 피해가 23%/25%/27% 증가한다.","적에게 주는 피해가 28% 증가한다.","적에게 주는 피해가 3% 증가한다.","적에게 주는 피해가 33%/35%/37% 증가한다.","적에게 주는 피해가 36% 증가한다.","적에게 주는 피해가 42% 증가한다.","적에게 직접 피해를 받으면 5초 동안 강타 피해가 18% 증가한다.","적에게 피해를 받아 체력이 50% 이하가 되면, 10초 동안 받는 피해가 24% 감소한다. (재사용 대기 시간: 30초)","적에게 피해를 받아 체력이 50% 이하가 되면, 5초 동안 받는 피해가 12% 감소한다. (재사용 대기 시간:30초)","적에게 피해를 받아 체력이 50% 이하가 되면, 8초 동안 받는 피해가 18% 감소한다. (재사용 대기 시간: 30초)","적에게 피해를 받으면 10초 동안 방어력이 0.3% 증가하고, 체력을 총 0.2% 회복한다. 해당 효과는 최대 10회까지 중첩된다.","적에게 피해를 받으면 10초 동안 방어력이 0.4% 증가하고, 체력을 총 0.3% 회복한다. 해당 효과는 최대 10회까지 중첩된다.","적에게 피해를 받으면 10초 동안 방어력이 0.5% 증가하고, 체력을 총 0.4% 회복한다. 해당 효과는 최대 10회까지 중첩된다.","적에게 피해를 받으면 35% 확률로 궁극기 게이지를 9 획득한다. (재사용 대기 시간: 3초)","적에게 피해를 받으면 6초 동안 공격력이 4%씩 증가하며 해당 효과는 최대 6회까지 중첩된다.","적에게 피해를 입을 경우, 10초 동안 용의 문장을 활성화한다. (재사용 대기 시간: 20초)","적을 도발하면 체력의 5% 만큼 피해를 흡수하는 보호막을 만들고, 도발한 적들에게 [공격력 13%]의 지속 피해: 두려움과 [공격력 13%]의 지속 피해: 상처를 준다.","적을 도발할 경우, 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시키며, 자신의 공격력을 15초 동안 14.0% 증가시킨다.","적을 도발할 경우, 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시키며, 자신의 공격력을 15초 동안 20%/22%/24% 증가시킨다. ","적을 향해 느리게 날아가는 암흑 구체를 발사한다. 암흑 구체가 날아간 거리에 비례하여 최소 (공격력×144.325/158.525/173.3%) 피해를 입히고, 최대 18m 거리에서 (공격력×311.742/342.414/374.328%)의 피해를 입힌다.(재사용 대기 시간: 10초)","적의 공격에 브레이크 당할 경우, 6초 동안 받는 피해가 30% 감소한다.","전투 숙련 스킬을 열화: 고양감으로 대체한다.","전투 숙련 스킬을 열화: 날카로운 눈으로 대체한다.","전투 숙련 스킬을 열화: 맹공으로 대체한다.","전투 숙련 스킬을 열화: 추진력으로 대체한다.","전투 시, 2초마다 자신 주변 4m 범위 내의 적에게[공격력 39%]의 피해와 [공격력 21%]의 지속 피해: 화상을 준다.","전투 시, 3초마다 자신 주변 3m 범위 내의 적에게 [공격력 45%]의 피해를 준다.","전투 시, 3초마다 자신 주변 3m 범위 내의 적에게 [공격력 55%]의 피해를 준다.","전투 시작 시 또는 이동 스킬 사용 시,  $#Buff@개발명(Rune_Armor_S2_Tier8_SkillDamageBuffOnUsingMovingSkill_Buff)!지속시간[s]$동안 지속되는 4중첩의 가속 효과를 얻는다. 연타 피해가 중첩마다 $#MagicEffect@개발명(Rune_Armor_S2_Tier8_SkillDamageBuffOnUsingMovingSkill_Buff)!액션 인자0[%]|0$ 증가한다.","전투 시작 시, 10중첩을 즉시 획득한다.","전투 시작 시, 10초 동안 공격력이 8% 증가한다.","전투 시작 시, 20초 동안 공격력이 12% 증가한다.","전투 시작 시, 30초 동안 공격력이 23% 증가한다.","전투 시작 시, 적에게 주는 피해가 22%/24%/26% 증가한다. 브레이크 당할 경우 효과가 사라지며, 30/25/20초 후에 재활성화된다.","전투 중 15초마다 자신 주위 15m 범위 내의 무작위 적을 섬광으로 타격하여 대상에게 [공격력 315%]의 피해를 입히고 대상 주위 2m 범위 내의 대상에게 [공격력 45%]의 피해를 입힌다. 궁극기를 사용했을 경우, 자신 주위 15m 범위 내의 모든 적들을 섬광으로 타격한다.","전투 중 1초마다 자신 주변의 적들에게 피해를 준다.","전투 중 2초마다 20초 동안 지속되는 성운 효과를 얻는다. 이 효과는 최대 10회까지 중첩된다.","전투 중 2초마다 궁극기 게이지를 3% 회복한다.","전투 중 3m 이동할 때마다 20초 동안 지속되는 혜성 효과를 얻는다. 이 효과는 최대 10회까지 중첩된다.","전투 중 각각 2초, 3초, 4초마다 마력 사슬을 발사해 전방의 적들에게 [공격력 25%]의 피해를 준다.","전투 중 지속 피해를 받으면, 붕대를 자동으로 사용한다. ( 재사용 대기 시간 : 20초 )","전투 중, 1초마다 강화 효과: 공명을 얻어 적에게 주는 피해가 2% 증가한다.","전투 중, 1초마다 주변 4m 반경 내의 적들에게 [공격력 12%]의 지속 피해: 빙결을 준다.","전투 중, 1초마다 치명타 피해가 3.5%/3.8%/4%씩 증가한다. 이 효과는 최대 10회까지 중첩된다.","전투 중, 5초 마다 적에게 주는 피해가 1.2% 증가하고 받는 피해가 0.4% 증가한다.","전투 중, 5초마다 5초 동안 공격력이 10% ~ 30% 증가한다.","전투 중, 5초마다 75%/80%/85% 확률로 5초 동안 적에게 주는 피해가 20%, 치명타 확률이 10% 증가한다. ","전투 중, 매 2초마다 공격력이 6%씩 증가하며 해당 효과는 최대 4회까지 중첩된다. 피해를 받으면 효과가 초기화된다.","전투 중, 15초 마다 주변 반경 8m 범위 내의 적 최대 6명에게 벼락을 떨어뜨려 [공격력 161%]의 피해를 주고, 각각 주변 좁은 범위의 적들에게도 [공격력 20%]의 피해를 준다.","주위에서 적이 5/10/20명 처치될 경우, 무방비 피해가 추가로 8%/16%/32% 증가한다. 적을 브레이크시킨 경우에도 처치한 것으로 취급한다.","지속 피해: 감전을 보유한 적 공격 시, 5초 동안 연타 피해가 12% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 두려움을 보유한 적 공격 시, 적 주변 6m 내의 적들에게 [공격력 31%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 5초)","지속 피해: 두려움을 보유한 적 공격 시, 적 주변 6m 내의 적들에게 [공격력 40%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 5초)","지속 피해: 두려움을 보유한 적 공격 시, 타겟에게 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. 또한, 공격력이 10초 동안 10% 증가하며 해당 효과는 최대 2회까지 중첩된다. 방어구 파괴는 중복 적용되지 않는다.","지속 피해: 빙결을 보유한 적 공격 시, 5초 동안 추가타 확률이 16%/18%/20% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 빙결을 보유한 적 공격 시, 5초 뒤에 [공격력 40%]의 추가 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 빙결을 보유한 적 공격 시, 5초 뒤에 [공격력 52%]의 추가 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 빙결을 보유한 적 공격 시, 적에게 주는 피해가 5% 증가한다.","지속 피해: 상처를 보유한 적 공격 시, 5초 동안 공격력이 14.0% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 상처를 보유한 적 공격 시, 5초 동안 공격력이 20%/22%/24% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 상처를 보유한 적 공격 시, 8초 동안 공격력이 12% 증가한다. (재사용 대기 시간: 12초)","지속 피해: 상처를 보유한 적 공격 시, 8초 동안 공격력이 9% 증가한다. (재사용 대기 시간: 12초)","지속 피해: 심판을 보유한 적 공격 시, 5초 동안 강타 피해가 12% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 심판을 보유한 적 공격 시, 체력을 최대 체력의 1.5% 회복한다. (재사용 대기 시간 : 5초)","지속 피해: 심판을 보유한 적 공격 시, 체력을 최대 체력의 1.8% 회복한다. (재사용 대기 시간: 5초)","지속 피해: 심판을 보유한 적 공격 시, 추가로 [공격력 31%]의 지속 피해: 절망을 준다. (재사용 대기 시간: 3초)","지속 피해: 절망을 보유한 적 공격 시, 자신이 부여한 약화 효과의 수에 따라 [공격력 32%]/[공격력 40%]/[공격력 60%]의 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 절망을 보유한 적 공격 시, 자신이 부여한 약화 효과의 수에 따라 [공격력 41.6%]/[공격력 52%]/[공격력 78%]의 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 중독, 상처, 두려움, 절망이 부여된 적 공격 시, 타겟 주변 3m 내의 적들에게 [공격력 32%]의 피해를 주고 15초 동안 스킬 피해가 8% 증가한다. (재사용 대기 시간: 5초)","지속 피해: 중독으로 받는 피해가 75% 감소하며, 지속 피해: 중독으로 주는 피해가 30% 증가한다.","지속 피해: 중독을 보유한 적 공격 시, 5초 동안 콤보 피해가 12% 증가한다. (재사용 대기 시간: 3초)","지속 피해: 중독을 보유한 적 공격 시, [공격력 22%]의 추가 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 중독을 보유한 적 공격 시, [공격력 40%]의 추가 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 중독을 보유한 적 공격 시, [공격력 52%]의 추가 피해를 준다. (재사용 대기 시간: 5초)","지속 피해: 중독을 보유한 적 공격 시, [공격력 75%]의 지속 피해: 두려움을 추가로 준다. (재사용 대기 시간: 5초)","지속 피해: 화상, 빙결, 감전, 심판을 보유한 적 공격 시, 15초 동안 치명타 피해가 10% 증가한다.","지속 피해: 화상을 보유한 적 공격 시, 5초 동안 치명타 확률이 14%/16%/18% 증가한다. (재사용 대기 시간: 3초)","집결의 깃발이 유지되는 동안 자신의 받는 회복량이 20%, 공격력이 6% 증가한다.","체력이 50% 이상일 경우, 3초마다 최대 체력의 3%만큼 피해를 입고 적에게 주는 피해와 이동 속도, 공격 속도, 스킬 준비 및 사용 속도가 15% 증가한다.","체력이 50% 이하로 감소하면 20초 동안 적에게 주는 피해가 15% 증가하고, 받는 회복량이 8% 증가한다.","체력이 50% 이하일 경우, 공격력이 12% 증가한다.","체력이 50% 이하일 경우, 공격력이 8% 증가한다.","체력이 50% 이하일 경우, 적에게 받는 피해가 12% 감소한다.","체력이 50% 이하일 경우, 적에게 받는 피해가 8% 감소한다.","체력이 60% 이상일 경우, 공격력이 17% 증가한다.","체력이 60% 이상일 경우, 적에게 받는 피해가 12% 감소한다.","체력이 60% 이상일 경우, 적에게 주는 피해가 20% 증가한다.","체력이 70% 이상일 경우, 공격력이 14% 증가한다.","체력이 70% 이상일 경우, 공격력이 26% 증가한다.","체력이 70% 이상일 경우, 적에게 받는 피해가 8% 감소한다.","체력이 70% 이하일 경우, 공격력이 11.5% 증가한다.","체력이 70% 이하일 경우, 공격력이 17% 증가한다.","체력이 70% 이하일 경우, 적에게 받는 피해가 10% 감소한다.","체력이 70% 이하일 경우, 적에게 받는 피해가 8% 감소한다.","체력이 75% 이상일 경우, 공격력이 10% 증가한다.","체력이 75% 이상일 경우, 공격력이 20%/22%/24% 증가한다.","체력이 75% 이상일 경우, 공격력이 5% 증가한다.","체력이 75% 이상일 경우, 공격력이 7.0% 증가한다.","체력이 75% 이상일 경우, 공격력이 8% 증가한다.","체력이 75% 이상일 경우, 적에게 받는 피해가 10% 감소한다.","체력이 75% 이상일 경우, 적에게 받는 피해가 4% 감소한다.","체력이 75% 이상일 경우, 적에게 받는 피해가 6% 감소한다.","체력이 75% 이하일 경우, 연타 피해가 18% 증가한다.","최대 중첩에 도달할 경우 추가로 각 공격 시 선행 타격의 20% 만큼의 피해를 주는 추가 공격이 발생하며, 20초 뒤에 모든 중첩을 잃는다.","최종 피해가 40% 증가하고, 치명타 피해가 20% 감소한다.","추가 체력 +41회복력 +46","추가타 적중 시, [공격력 38%]의 지속 피해: 상처를 추가로 준다.","추가타 적중 시, 자신의 체력을 1.3% 회복한다. (재사용 대기 시간: 0.5초)","추가타 적중 시, 체력이 최대 체력의 1.4% 회복된다. ( 재사용 대기시간: 1초 )","추가타 확률이 10%/12%/14% 증가한다.","추가타 확률이 18%/20%/22% 증가한다.","추가타 확률이 19% 증가한다. 어둠 계열 룬을 3개 이상 장착한 경우, 증가량이 절반으로 감소한다.","추가타 확률이 2.5% 증가한다.","추가타 확률이 5% 감소하는 대신, 강타 피해가 22% 증가한다.","축적 효과는 각각 0.5초에 한 번만 획득 할 수 있다.","축적:  강타 7회 적중 시, 6초 동안 공격력이 22%/24%/26% 증가한다.","축적:  효과에 필요한 횟수를 누적시킬 때, 1회 추가로 누적시킨다.","축적: 스킬 혹은 기본 공격을 60회 사용 시, 화염, 번개 혹은 얼음의 힘으로 스스로를 감싸 주위 2.5m 범위에 5초 동안 0.1초마다 1.5m 범위를 (공격력×15%/17%/18%)의 피해로 공격하는 원소 화살을 난사한다.","축적: 스킬을 5회 사용 시, 전투 종료 시까지 스킬 피해량이 2.2%/2.4%/2.6% 증가한다. 이 효과는 최대 10회 까지 중첩된다.","축적: 스킬을 7회 사용 시, 모든 스킬의 재사용 대기 시간이 2.1초 감소한다. ( 재사용 대기 시간: 3초 )","축적: 아군을 20회 회복시킨 이후, 다음 공격 적중 시 대상의 위치에 마법진을 펼쳐 9m 범위 내의 적들에게 0.5초마다 (공격력×21%/23%/24%)의 암흑 피해를 4.5초 동안 입힌다.","축적: 적을 20회 공격한 이후, 다음 아군 회복 시 대상의 위치에 마법진을 펼쳐 9m 범위 내의 아군의 체력을 0.5초마다 (공격력×0.5%/0.6%/0.7%)씩 4.5초 동안 회복한다.","축적: 추가타 공격을 6회 적중시킬 경우, 다음 공격 적중 시 (공격력×56%/71%/85%)의 피해를 입히고, 자신의 공격력이 10초 동안 12% 증가한다. ( 재사용 대기 시간: 4초 )","축적: 치명타 공격을 6회 적중시킬 경우, 다음 공격 적중 시 (공격력×45%/56%/68%)의 피해를 입히고, 자신의 공격력이 10초 동안 12% 증가한다. ( 재사용 대기 시간: 3초 )","충전 1중첩당 적에게 주는 피해가 16% 증가하고, 치명타 확률이 8% 감소한다.","충전 1중첩당 적에게 주는 피해가 2.5% 증가하고, 스킬 사용 속도가 1% 감소한다.","충전 1중첩당 적에게 주는 피해가 4% 증가하고, 추가타 확률이 3% 감소한다.","치명타 적중 시 충전이 1 증가하고, 치명타가 아닌 공격 적중 시 1 감소한다. 이 효과는 최대 10회까지 중첩된다.","치명타 적중 시, 10초 동안 치명타 피해가 2.5% 증가한다. 이 효과는 최대 5회까지 중첩되며, 치명타가 아닌 공격 적중 시 즉시 해제된다.","치명타 적중 시, [공격력 45%]의 지속 피해: 상처를 준다. (재사용 대기 시간: 3초)","치명타 적중 시, 타겟에게 [공격력 28%]의 지속 피해: 상처를 주고 약화 효과: 방어구 파괴를 부여해 10초 동안 받는 피해를 10% 증가시킨다. 방어구 파괴는 중복 적용되지 않는다. (재사용 대기 시간: 3초)","치명타 피해가 10% 증가한다.","치명타 피해가 18%/20%/22% 증가한다.","치명타 피해가 4% 증가한다.","치명타 피해가 5% 감소한다.","치명타 확률이 10% 증가하며, 적에게 주는 치명타 피해가 30% 증가한다.","치명타 확률이 18%/20%/22% 증가한다.","치명타 확률이 5% 감소하는 대신, 연타 피해가 22% 증가한다.","치명타가 아닌 공격 적중 시, 횟수가 초기화된다.","치명타를 3회 연속 적중시킬 경우, 다음 공격 적중 시까지 치명타 피해가 21% 증가한다.","치유량이 20%, 적에게 주는 피해가 10%/12%/14% 증가한다.","침식이 부여된 동안 공격력이 15% 증가한다.","침식이 부여된 동안 공격력이 4%, 강타 피해, 연타 피해, 치명타 확률, 치명타 피해, 추가타 확률이 각각 3% 증가한다.","침식이 부여된 동안 스킬 사용 속도가 15% 증가한다.","침식이 부여된 동안 캐스팅 및 차지 속도가 12.5%, 공격력이 14.5% 증가한다.","카운터 공격 적중 시, 3초 동안 공격력이 16% 증가한다.","카운터 공격 적중 시, 타겟 주변 3m 범위 내의 적들에게 [공격력 74%]의 지속 피해: 절망을 준다. (재사용 대기 시간: 3초)","캐스팅 및 차지 속도, 스킬 사용 속도가 7%/9%/11% 증가한다.","캐스팅 및 차지 속도가 15%, 적에게 주는 피해가 8% 증가한다.","캐스팅 및 차지 속도가 25%, 적에게 주는 피해가 10%/12%/14% 증가한다.","콤보 강화 +61","퀵슬롯 아이템 사용 시, 15초 동안 공격력이 18% 증가한다.","퀵슬롯 아이템 사용 시, 15초 동안 공격력이 22% 증가한다.","퀵슬롯 아이템 사용 시, 15초 동안 적에게 주는 피해가 15% 증가하고 3초마다 체력을 최대 체력의 1.3% 회복한다.","퀵슬롯 아이템을 사용했을 경우 15초 동안 적에게 주는 피해가 14.0% 증가한다.","퀵슬롯 아이템을 사용했을 경우 15초 동안 적에게 주는 피해가 20%/22%/24% 증가한다. 퀵슬롯의 회복 물약 개수가 2개 증가하며, 붕대 개수가 2개 증가한다.","퀵슬롯 아이템을 사용했을 경우 5초 동안 받는 피해가 10% 감소한다.","크로스 공격 적중 시, 3m 범위 내의 적에게 [공격력 68%]의 지속 피해: 화상을 준다. 카운터 공격 시, 타겟에게 [공격력 87%]의 지속 피해: 두려움을 준다. (재사용 대기 시간: 각 3초)","크리스탈 엣지 스킬의 마지막 공격 사용 시, 붉은 서리를 내뿜어 전방의 적들에게 -76.80의 지속 피해: 빙결을 준다.","크리스탈 엣지 스킬의 마지막 공격 사용 시, 붉은 서리를 내뿜어 전방의 적들에게 [공격력 253%]의 지속 피해: 빙결을 준다.","타겟 한 명을 세 번 공격할 때마다 충격파가 발생하여 타겟 주변의 적에게 [공격력 22%]의 피해를 준다. (재사용 대기 시간: 1초)","타겟 한 명을 세 번 공격할 때마다 충격파가 발생하여 타겟 주변의 적에게 [공격력 43%]의 피해를 준다. (재사용 대기 시간: 1초)","타겟 한 명을 세 번 공격할 때마다 충격파가 발생하여 타겟 주변의 적에게 [공격력 46%]의 피해를 준다. (재사용 대기 시간: 1초)","타겟 한 명을 세 번 공격할 때마다 충격파가 발생하여 타겟 주변의 적에게 [공격력 58%]의 피해를 준다. (재사용 대기 시간: 1초)","타겟을 브레이크시키면 침투독이 폭발하여 [공격력 10%]의 독 피해를 주며, 침투독 1중첩당 [공격력 8.5%]의 피해가 추가된다. 침투독은 브레이크마다 각각 한 번만 폭발한다.","투지가 10회 중첩되면 격앙 상태가 된다.","파멸의 낙인은 하나의 대상에게만 부여된다.","파멸의 낙인이 만료될 때마다 다음 파멸의 낙인의 피해량이 10% 증가하며, 해당 효과는 최대 10회까지 중첩된다.","퍼스트 어택 적중 시, 대상에게 [공격력 94%]의 지속 피해: 두려움을 준다.","퍼스트 어택 적중 시, 타겟에게 [공격력 90%]의 지속 피해: 심판을 주고 20초 동안 공격력을 10% 감소시킨다.","피니시 어택 적중 시, 냉기 폭발을 일으켜 대상 주변 3m 범위 내의 적들에게 [공격력 77%]의 지속 피해: 빙결을 추가로 준다. (재사용 대기 시간: 1초)","피니시 어택 적중 시, 다음 공격이 타겟 주변 3m 범위 내의 적들에게 피해량의 30%만큼 지속 피해: 상처를 준다 (재사용 대기 시간: 1초)","피니시 어택 적중 시, 주변 3m 반경 내의 모든 적들에게 [공격력 9%]의 피해와 [공격력 53%]의 지속 피해: 절망을 주고 공포에 질려 달아나게 만든다.","피니시 어택 적중 시, 체력을 3% 회복하고 8초 동안 공격력이 5% 증가한다. 해당 효과는 최대 3회까지 중첩된다.","피해를 받으면 50% 확률로 주변 4m 반경 내, 모든 적에게 [공격력 16%]의 피해를 주는 충격파를 발산한다. (재사용 대기 시간: 0.5초)","하의에 각인 시, 스킬 공격이 30% 확률로 타겟에게 [공격력 125%]의 지속 피해: 빙결을 준다. (재사용 대기 시간: 10초)","해당 효과는 최대 10회까지 중첩되며, 빗발치는 화염의 각인을 보유한 경우 받는 피해 증가 효과가 받는 피해 감소 효과로 전환된다.","해당 효과는 최대 12회까지 중첩되며, 12회 중첩될 경우 중첩을 모두 잃을 때까지 중첩 수가 점점 감소한다.","혜성 1중첩당 공격력이 0.7%, 스킬 사용 속도가 1% 증가한다.","혜성 효과가 5중첩 이상인 상태에서 모두 소멸하면, 6초 동안 공격력이 14%, 스킬 사용 속도가 30% 증가한다. 이 효과가 지속되는 동안에는 혜성 효과를 얻을 수 없다. (재사용 대기 시간: 20초)","화염 지대는 1초마다 [공격력 17.5%]의 피해를 준다. 타오르는 심장의 각인을 보유한 경우, 불덩이를 총 3개 발사한다.","황금색 팔라딘 아티팩트를 착용하고 있을 경우, 추가로 공격력이 20% 증가한다.","회복 물약 사용 시, 20초 동안 공격력이 20% 증가한다.","회복 물약 사용 시, 20초 동안 공격력이 25% 증가한다."];
  var RUNE_ROWS = [["대군주","04","01",9,2,9,"00",[86,1008,990,112]],["눈사태","04","01",9,2,9,"00",[86,964,1050]],["햇살","04","01",9,2,9,"00",[86,956]],["첩자","04","01",9,2,9,"00",[86,113,1015]],["암운","04","01",9,2,9,"00",[86,354,1337]],["부패","04","01",9,2,9,"00",[86,92,911]],["광채","04","01",9,2,9,"00",[86,385,1344]],["계시","04","01",9,2,9,"00",[86,960]],["영약+","04","02",9,2,9,"00",[15,1422]],["무덤지기","04","02",9,2,9,"00",[15,945]],["황무지","04","02",9,2,9,"00",[15,57,1410,58,59]],["정복자","04","02",9,2,9,"00",[15,676,472]],["어스름","04","02",9,2,9,"00",[15,57,1412,58,59]],["바다뱀","04","02",9,2,9,"00",[15,937]],["폭염","04","02",9,2,9,"00",[15,1271,1294]],["칠흑","04","02",9,2,9,"00",[15,92,1051]],["열의","04","02",9,2,9,"00",[15,387,1021]],["빛살","04","02",9,2,9,"00",[15,465,1043]],["복수","04","02",9,2,9,"00",[15,466,1202]],["맹목","04","02",9,2,9,"00",[15,1001]],["공세","04","02",9,2,9,"00",[15,1130]],["고행","04","02",9,2,9,"00",[15,970,1348]],["숲","04","02",9,2,9,"00",[15,1355]],["치명적인","04","03",9,2,9,"04",[3,116,218]],["서리가시","04","03",9,2,9,"07",[3,145,174]],["회오리","04","03",9,2,9,"18",[3,136]],["폭풍우","04","03",9,2,9,"25",[3,468,467,432]],["초음파","04","03",9,2,9,"06",[3,36,220,149]],["제사장","04","03",9,2,9,"26",[3,53,286]],["잿더미","04","03",9,2,9,"08",[3,303,294]],["오로라","04","03",9,2,9,"09",[3,161,192]],["빛줄기","04","03",9,2,9,"11",[3,165,206]],["빛무리","04","03",9,2,9,"10",[3,76,240]],["발걸음","04","03",9,2,9,"14",[3,46,339]],["무자비","04","03",9,2,9,"02",[3,418,473]],["땅거미","04","03",9,2,9,"16",[3,33,201]],["꿰뚫음","04","03",9,2,9,"05",[3,440,459]],["광전사","04","03",9,2,9,"02",[3,43,338]],["검투사","04","03",9,2,9,"01",[3,73,486]],["흉성","04","03",9,2,9,"15",[3,188]],["환호","04","03",9,2,9,"14",[3,66,451]],["환기","04","03",9,2,9,"25",[3,37,311]],["화음","04","03",9,2,9,"13",[3,71,139]],["화약","04","03",9,2,9,"05",[3,171,371]],["호응","04","03",9,2,9,"06",[3,72,484]],["해일","04","03",9,2,9,"12",[3,51,315]],["합주","04","03",9,2,9,"13",[3,71,471]],["폭발","04","03",9,2,9,"16",[3,31,255]],["폭격","04","03",9,2,9,"08",[3,84,480,417]],["평정","04","03",9,2,9,"03",[3,62,322]],["탄력","04","03",9,2,9,"02",[3,123,24,99,100]],["충돌","04","03",9,2,9,"17",[3,30,231]],["축복","04","03",9,2,9,"11",[3,49,424,423]],["추적","04","03",9,2,9,"04",[3,41,348]],["청염","04","03",9,2,9,"08",[3,60,333,491]],["천침","04","03",9,2,9,"18",[3,258,293]],["집행","04","03",9,2,9,"11",[3,439,419,494]],["집중","04","03",9,2,9,"06",[3,209,183]],["질주","04","03",9,2,9,"18",[3,67,142]],["지진","04","03",9,2,9,"27",[3,79,430]],["중검","04","03",9,2,9,"03",[3,409,421]],["주입","04","03",9,2,9,"16",[3,33,289]],["종장","04","03",9,2,9,"15",[3,377,121]],["조율","04","03",9,2,9,"15",[3,91,326]],["조롱","04","03",9,2,9,"13",[3,82,147]],["전환","04","03",9,2,9,"14",[3,45,316]],["일섬","04","03",9,2,9,"03",[3,39,306,342]],["응보","04","03",9,2,9,"12",[3,368,243]],["운석","04","03",9,2,9,"07",[3,146]],["우레","04","03",9,2,9,"07",[3,260,267,285]],["용기","04","03",9,2,9,"27",[3,64,305]],["연쇄","04","03",9,2,9,"05",[3,170,104]],["업화","04","03",9,2,9,"12",[3,175,186]],["억압","04","03",9,2,9,"10",[3,242,167]],["약점","04","03",9,2,9,"17",[3,30,298,282]],["암석","04","03",9,2,9,"07",[3,34,272]],["심판","04","03",9,2,9,"11",[3,50,307,321]],["심연","04","03",9,2,9,"26",[3,277,271]],["승천","04","03",9,2,9,"17",[3,410,485]],["순환","04","03",9,2,9,"15",[3,449,455]],["수정","04","03",9,2,9,"09",[3,47,343]],["섬광","04","03",9,2,9,"25",[3,16,340,337]],["설원","04","03",9,2,9,"09",[3,437,453]],["산탄","04","03",9,2,9,"05",[3,35,252]],["빙하","04","03",9,2,9,"09",[3,48,346]],["빙창","04","03",9,2,9,"07",[3,425,406]],["빙검","04","03",9,2,9,"09",[3,47,168]],["비연","04","03",9,2,9,"06",[3,36,297,274]],["붕괴","04","03",9,2,9,"01",[3,56,308,345]],["불씨","04","03",9,2,9,"08",[3,84,256,291]],["봉쇄","04","03",9,2,9,"02",[3,44,335,341]],["변주","04","03",9,2,9,"13",[3,55,350]],["방전","04","03",9,2,9,"25",[3,37,312,88]],["발화","04","03",9,2,9,"08",[3,349,329]],["반격","04","03",9,2,9,"02",[3,124,24,221,140]],["무아","04","03",9,2,9,"13",[3,54,319,313]],["맹약","04","03",9,2,9,"27",[3,79,265]],["맹공","04","03",9,2,9,"01",[3,83,98]],["매혹","04","03",9,2,9,"15",[3,90,318]],["등불","04","03",9,2,9,"12",[3,325,441]],["돌파","04","03",9,2,9,"27",[3,254,296]],["돌격","04","03",9,2,9,"01",[3,216,198]],["돌개","04","03",9,2,9,"06",[3,290,304]],["독무","04","03",9,2,9,"16",[3,129,130,131]],["도관","04","03",9,2,9,"25",[3,93,87,89]],["뇌정","04","03",9,2,9,"12",[3,324,320]],["날개","04","03",9,2,9,"11",[3,164,166,125]],["낙화","04","03",9,2,9,"03",[3,62,245]],["나선","04","03",9,2,9,"04",[3,414,420]],["나비","04","03",9,2,9,"14",[3,45,119,226]],["나락","04","03",9,2,9,"26",[3,280,292,262]],["기본","04","03",9,2,9,"18",[3,259,287,275]],["극점","04","03",9,2,9,"01",[3,336,317,344]],["균열","04","03",9,2,9,"05",[3,273,283,257]],["구속","04","03",9,2,9,"26",[3,450,487]],["교차","04","03",9,2,9,"18",[3,67,444]],["광륜","04","03",9,2,9,"10",[3,61,327]],["광기","04","03",9,2,9,"26",[3,53,261,295]],["관통","04","03",9,2,9,"03",[3,78,102]],["격파","04","03",9,2,9,"17",[3,109,154]],["격돌","04","03",9,2,9,"27",[3,65,330]],["개화","04","03",9,2,9,"10",[3,351,328]],["강격","04","03",9,2,9,"17",[3,29,284]],["갈채","04","03",9,2,9,"14",[3,66,204]],["가호","04","03",9,2,9,"10",[3,76,488,413]],["매","04","03",9,2,9,"04",[3,41,237]],["덫","04","03",9,2,9,"16",[3,422,475]],["닻","04","03",9,2,9,"04",[3,314,332,334]],["평온함","04","04",9,2,9,"00",[3,12,1117]],["용감함","04","04",9,2,9,"00",[3,457,512]],["신중함","04","04",9,2,9,"00",[3,1270,1055]],["냉철함","04","04",9,2,9,"00",[3,405,512]],["고요함","04","04",9,2,9,"00",[3,1124]],["만 갈래 물길","08","01",8,1,8,"00",[941,497]],["흰 까마귀","08","01",8,1,8,"00",[923,1229,1235]],["메아리치는 진노","08","01",8,1,8,"00",[1172,814,1036,1230,776]],["무한","08","01",8,1,8,"00",[1016,958]],["이름 없는 혼돈","08","02",8,1,8,"00",[1314,1234]],["검게 물든 후광","08","02",8,1,8,"00",[577,632,656]],["닫힌 운명","08","02",8,1,8,"00",[895,69]],["세상을 삼키는 악의","08","02",8,1,8,"00",[1190,1231]],["그림자로 엮은 회랑","08","02",8,1,8,"00",[1308,1233]],["쏟아지는 별","08","02",8,1,8,"00",[1303]],["메아리치는 진노","08","02",8,1,8,"00",[81,577,632,656]],["바스러지는 빛","08","02",8,1,8,"00",[1145,1232]],["영원","08","02",8,1,8,"00",[1038,1141]],["밤+","05","01",8,1,8,"00",[528,888]],["옛 마법사","05","01",8,1,8,"00",[1248,834]],["투사+","05","01",8,1,8,"00",[1272,828]],["종언+","05","01",8,1,8,"00",[557,963]],["야수+","05","01",8,1,8,"00",[1268,890]],["망각+","05","01",8,1,8,"00",[955,1020]],["독사+","05","01",8,1,8,"00",[1178,892]],["검무+","05","01",8,1,8,"00",[1026]],["천체 정렬","05","01",8,1,8,"00",[1033,1372,688]],["금빛 문장","05","01",8,1,8,"00",[1256,1450]],["파괴자+","05","01",8,1,8,"00",[953]],["은둔자+","05","01",8,1,8,"00",[1143,833]],["무수한 궤적","05","01",8,1,8,"00",[947]],["마지막 자비","05","01",8,1,8,"00",[528,1022]],["끝없는 순환","05","01",8,1,8,"00",[1389,1390,1383]],["서리바람+","05","01",8,1,8,"00",[959]],["물결치는 날","05","01",8,1,8,"00",[1131]],["집행자","05","01",8,1,8,"00",[1409,894]],["폭군","05","01",8,1,8,"00",[1312,835,1298]],["영웅","05","01",8,1,8,"00",[968,77]],["불길","05","01",8,1,8,"00",[1405,893]],["뇌명","05","01",8,1,8,"00",[817,887]],["공포","05","01",8,1,8,"00",[1401,891]],["결정","05","01",8,1,8,"00",[1379,889]],["눈 먼 예언자","05","02",8,1,8,"00",[803]],["황폐+","05","02",8,1,8,"00",[1077]],["환영+","05","02",8,1,8,"00",[954,704,69]],["필사+","05","02",8,1,8,"00",[934]],["파멸+","05","02",8,1,8,"00",[1000]],["집념+","05","02",8,1,8,"00",[1418]],["절개+","05","02",8,1,8,"00",[1328]],["응징+","05","02",8,1,8,"00",[938]],["여명+","05","02",8,1,8,"00",[1028]],["쇄도+","05","02",8,1,8,"00",[1129]],["성역+","05","02",8,1,8,"00",[1082]],["분쇄+","05","02",8,1,8,"00",[972]],["바위 감시자","05","02",8,1,8,"00",[1384]],["고대 수호자","05","02",8,1,8,"00",[531,831]],["황금 들판","05","02",8,1,8,"00",[1364]],["푸른 거목","05","02",8,1,8,"00",[1387]],["주문 매듭","05","02",8,1,8,"00",[359,989]],["잊힌 성소","05","02",8,1,8,"00",[1386]],["원소 조화","05","02",8,1,8,"00",[901]],["요정 무리","05","02",8,1,8,"00",[1388]],["신전 기사","05","02",8,1,8,"00",[1179,836]],["수정 꽃잎","05","02",8,1,8,"00",[1392]],["번개 채찍","05","02",8,1,8,"00",[1195,851,1073,778,896]],["바람 화살","05","02",8,1,8,"00",[781,1201]],["모래 폭풍","05","02",8,1,8,"00",[1122]],["나무 사슴","05","02",8,1,8,"00",[1391]],["나무 껍질","05","02",8,1,8,"00",[1267,1309]],["해결사+","05","02",8,1,8,"00",[1257,839]],["무도가+","05","02",8,1,8,"00",[943]],["근위병+","05","02",8,1,8,"00",[531,508]],["섬세한 손놀림","05","02",8,1,8,"00",[1183]],["천공의 화로","05","02",8,1,8,"00",[933,1032,1004,688]],["창백한 섬광","05","02",8,1,8,"00",[853,797]],["어두운 징조","05","02",8,1,8,"00",[1031]],["쏟아진 불길","05","02",8,1,8,"00",[820,919]],["신성한 칙령","05","02",8,1,8,"00",[1151]],["준비된 자","05","02",8,1,8,"00",[1424]],["저무는 달","05","02",8,1,8,"00",[1024]],["쌍둥이 별","05","02",8,1,8,"00",[1023,1416]],["단조된 빛","05","02",8,1,8,"00",[386,1054]],["돌격대장+","05","02",8,1,8,"00",[1287,69]],["갈퀴발톱+","05","02",8,1,8,"00",[1089,77]],["일렁이는 불꽃","05","02",8,1,8,"00",[852,796]],["다가오는 죽음","05","02",8,1,8,"00",[1288]],["침묵하는 산","05","02",8,1,8,"00",[795]],["에메랄드 숲","05","02",8,1,8,"00",[1385,1260]],["압도적인 힘","05","02",8,1,8,"00",[821]],["붕괴하는 별","05","02",8,1,8,"00",[1227]],["불안정한 힘","05","02",8,1,8,"00",[1302]],["울려퍼지는 천둥","05","02",8,1,8,"00",[845,780]],["싹쓸바람","05","02",8,1,8,"00",[920]],["산들바람","05","02",8,1,8,"00",[1297,794]],["초신성","05","02",8,1,8,"00",[850,802]],["집정관","05","02",8,1,8,"00",[1269,830]],["지휘관","05","02",8,1,8,"00",[822]],["약탈자","05","02",8,1,8,"00",[1377,1378]],["싸움꾼","05","02",8,1,8,"00",[1224]],["새벽별","05","02",8,1,8,"00",[1030]],["사냥꾼","05","02",8,1,8,"00",[1259,848]],["무법자","05","02",8,1,8,"00",[1315,827]],["땅울림","05","02",8,1,8,"00",[976,77]],["기본기","05","02",8,1,8,"00",[942]],["황혼","05","02",8,1,8,"00",[1027]],["혼돈","05","02",8,1,8,"00",[1226]],["태양","05","02",8,1,8,"00",[791]],["유성","05","02",8,1,8,"00",[849,779]],["쐐기","05","02",8,1,8,"00",[847,69]],["설산","05","02",8,1,8,"00",[1323]],["불사","05","02",8,1,8,"00",[1265,347]],["들불","05","02",8,1,8,"00",[1345]],["매+","05","03",8,1,8,"04",[41,237,0]],["닻+","05","03",8,1,8,"04",[314,332,334,0]],["희생+","05","03",8,1,8,"11",[22,133,0]],["흉성+","05","03",8,1,8,"15",[188,0]],["회전+","05","03",8,1,8,"02",[18,493,438,0]],["회심+","05","03",8,1,8,"02",[43,122,0]],["환기+","05","03",8,1,8,"25",[37,311,0]],["화음+","05","03",8,1,8,"13",[71,139,0]],["화약+","05","03",8,1,8,"05",[171,431,452,0]],["화력+","05","03",8,1,8,"08",[60,196,0]],["헌신+","05","03",8,1,8,"27",[42,246,0]],["해일+","05","03",8,1,8,"12",[51,315,0]],["폭발+","05","03",8,1,8,"16",[31,255,0]],["포효+","05","03",8,1,8,"01",[26,489,0]],["평정+","05","03",8,1,8,"03",[62,322,0]],["패기+","05","03",8,1,8,"01",[26,490,0]],["파편+","05","03",8,1,8,"09",[162,187,0]],["파쇄+","05","03",8,1,8,"06",[25,177,155,0]],["투척+","05","03",8,1,8,"16",[32,127,0]],["탈출+","05","03",8,1,8,"04",[117,157,0]],["탄력+","05","03",8,1,8,"02",[123,24,99,100,0]],["타락+","05","03",8,1,8,"26",[5,279,299,0]],["충돌+","05","03",8,1,8,"17",[30,231,0]],["축성+","05","03",8,1,8,"12",[176,238,0]],["축복+","05","03",8,1,8,"11",[49,567,0]],["추적+","05","03",8,1,8,"04",[41,348,0]],["청염+","05","03",8,1,8,"08",[60,333,760,0]],["천침+","05","03",8,1,8,"18",[258,293,0]],["천둥+","05","03",8,1,8,"25",[13,74,0]],["참격+","05","03",8,1,8,"01",[56,236,0]],["착취+","05","03",8,1,8,"26",[5,52,278,0]],["집중+","05","03",8,1,8,"06",[209,183,0]],["질주+","05","03",8,1,8,"18",[67,142,0]],["증폭+","05","03",8,1,8,"07",[21,193,0]],["즉흥+","05","03",8,1,8,"13",[54,138,0]],["주입+","05","03",8,1,8,"16",[33,289,0]],["종장+","05","03",8,1,8,"15",[331,121,0]],["조율+","05","03",8,1,8,"15",[91,326,0]],["조롱+","05","03",8,1,8,"13",[82,147,0]],["정화+","05","03",8,1,8,"12",[325,268,0]],["정열+","05","03",8,1,8,"14",[126,200,0]],["절제+","05","03",8,1,8,"26",[5,52,382,270,0]],["절단+","05","03",8,1,8,"02",[18,446,0]],["전환+","05","03",8,1,8,"14",[45,316,0]],["전진+","05","03",8,1,8,"17",[110,132,0]],["전류+","05","03",8,1,8,"05",[35,97,0]],["재치+","05","03",8,1,8,"13",[203,134,0]],["장막+","05","03",8,1,8,"25",[94,96,0]],["일섬+","05","03",8,1,8,"03",[39,306,342,0]],["인과+","05","03",8,1,8,"12",[51,239,0]],["응보+","05","03",8,1,8,"12",[323,243,0]],["운석+","05","03",8,1,8,"07",[146,0]],["우레+","05","03",8,1,8,"07",[260,267,285,0]],["용기+","05","03",8,1,8,"27",[64,305,0]],["열혈+","05","03",8,1,8,"17",[29,151,0]],["열풍+","05","03",8,1,8,"08",[27,436,0]],["열상+","05","03",8,1,8,"18",[137,114,181,0]],["연쇄+","05","03",8,1,8,"05",[170,104,0]],["역장+","05","03",8,1,8,"25",[16,68,0]],["업화+","05","03",8,1,8,"12",[175,186,0]],["억압+","05","03",8,1,8,"10",[242,167,0]],["약점+","05","03",8,1,8,"17",[30,298,282,0]],["압박+","05","03",8,1,8,"03",[106,228,0]],["암석+","05","03",8,1,8,"07",[34,272,0]],["심판+","05","03",8,1,8,"11",[50,307,321,0]],["심연+","05","03",8,1,8,"26",[5,277,271,0]],["수정+","05","03",8,1,8,"09",[47,343,0]],["속행+","05","03",8,1,8,"18",[20,180,0]],["속주+","05","03",8,1,8,"15",[5,70,118,0]],["속박+","05","03",8,1,8,"26",[5,281,288,0]],["성전+","05","03",8,1,8,"11",[22,173,0]],["섬광+","05","03",8,1,8,"25",[16,340,337,0]],["서약+","05","03",8,1,8,"10",[241,194,225,0]],["산탄+","05","03",8,1,8,"05",[35,252,0]],["빙하+","05","03",8,1,8,"09",[48,346,0]],["빙검+","05","03",8,1,8,"09",[47,168,0]],["비연+","05","03",8,1,8,"06",[36,297,274,0]],["붕괴+","05","03",8,1,8,"01",[56,308,345,0]],["불씨+","05","03",8,1,8,"08",[84,256,291,0]],["분출+","05","03",8,1,8,"08",[85,185,217,0]],["분노+","05","03",8,1,8,"02",[44,191,150,0]],["북풍+","05","03",8,1,8,"09",[269,253,0]],["봉쇄+","05","03",8,1,8,"02",[44,335,341,0]],["변주+","05","03",8,1,8,"13",[55,350,0]],["벼락+","05","03",8,1,8,"25",[13,95,0]],["방해+","05","03",8,1,8,"05",[23,214,0]],["방전+","05","03",8,1,8,"25",[37,411,88,0]],["발화+","05","03",8,1,8,"08",[349,329,0]],["반전+","05","03",8,1,8,"05",[23,189,0]],["반격+","05","03",8,1,8,"02",[124,24,221,140,0]],["박애+","05","03",8,1,8,"15",[90,215,0]],["물결+","05","03",8,1,8,"10",[28,224,141,0]],["무희+","05","03",8,1,8,"03",[105,219,0]],["무아+","05","03",8,1,8,"13",[54,319,313,0]],["명예+","05","03",8,1,8,"27",[64,244,0]],["맹약+","05","03",8,1,8,"27",[79,265,0]],["맹공+","05","03",8,1,8,"01",[83,98,0]],["매혹+","05","03",8,1,8,"15",[90,318,0]],["돌파+","05","03",8,1,8,"27",[254,296,0]],["돌진+","05","03",8,1,8,"01",[73,479,158,0]],["돌격+","05","03",8,1,8,"01",[216,198,0]],["돌개+","05","03",8,1,8,"06",[290,304,0]],["독성+","05","03",8,1,8,"16",[32,400,0]],["독무+","05","03",8,1,8,"16",[129,130,131,0]],["도약+","05","03",8,1,8,"17",[111,222,0]],["도관+","05","03",8,1,8,"25",[93,87,89,0]],["뇌정+","05","03",8,1,8,"12",[324,320,0]],["내상+","05","03",8,1,8,"06",[25,178,0]],["날개+","05","03",8,1,8,"11",[164,166,125,0]],["낙화+","05","03",8,1,8,"03",[62,245,0]],["낙뢰+","05","03",8,1,8,"07",[144,195,156,0]],["나비+","05","03",8,1,8,"14",[45,119,226,0]],["나락+","05","03",8,1,8,"26",[280,292,262,0]],["기본+","05","03",8,1,8,"18",[259,287,275,0]],["기만+","05","03",8,1,8,"13",[202,120,0]],["급습+","05","03",8,1,8,"13",[55,454,0]],["극점+","05","03",8,1,8,"01",[336,317,344,0]],["균열+","05","03",8,1,8,"05",[273,283,257,0]],["광휘+","05","03",8,1,8,"12",[442,211,0]],["광륜+","05","03",8,1,8,"10",[61,327,0]],["광기+","05","03",8,1,8,"26",[53,261,295,0]],["관통+","05","03",8,1,8,"03",[78,102,0]],["공명+","05","03",8,1,8,"15",[91,190,0]],["고갈+","05","03",8,1,8,"27",[42,266,276,0]],["결의+","05","03",8,1,8,"27",[65,247,0]],["결속+","05","03",8,1,8,"11",[49,143,169,0]],["격파+","05","03",8,1,8,"17",[109,154,0]],["격돌+","05","03",8,1,8,"27",[65,330,0]],["겨울+","05","03",8,1,8,"09",[48,205,0]],["개화+","05","03",8,1,8,"10",[351,328,0]],["강화+","05","03",8,1,8,"18",[20,103,0]],["강격+","05","03",8,1,8,"17",[29,284,0]],["감전+","05","03",8,1,8,"05",[172,213,0]],["감쌈+","05","03",8,1,8,"10",[61,207,0]],["갈채+","05","03",8,1,8,"14",[66,204,0]],["회오리+","05","03",8,1,8,"18",[136,0]],["피바람+","05","03",8,1,8,"03",[107,179,0]],["치밀함+","05","03",8,1,8,"16",[31,197,0]],["초음파+","05","03",8,1,8,"06",[36,220,149,0]],["제사장+","05","03",8,1,8,"26",[53,286,0]],["잿더미+","05","03",8,1,8,"08",[303,294,0]],["재빠른+","05","03",8,1,8,"04",[17,391,361,0]],["이중주+","05","03",8,1,8,"15",[70,212,0]],["오로라+","05","03",8,1,8,"09",[161,192,0]],["순발력+","05","03",8,1,8,"17",[108,153,0]],["산사태+","05","03",8,1,8,"07",[34,148,0]],["산뜻함+","05","03",8,1,8,"14",[19,235,0]],["빛줄기+","05","03",8,1,8,"11",[165,206,0]],["빛무리+","05","03",8,1,8,"10",[76,240,0]],["불기둥+","05","03",8,1,8,"08",[27,184,199,0]],["보름달+","05","03",8,1,8,"18",[135,159,210,0]],["발걸음+","05","03",8,1,8,"14",[46,339,0]],["무너짐+","05","03",8,1,8,"06",[208,448,0]],["몰아침+","05","03",8,1,8,"04",[17,426,0]],["맹렬한+","05","03",8,1,8,"03",[39,101,0]],["땅거미+","05","03",8,1,8,"16",[33,201,0]],["다가옴+","05","03",8,1,8,"14",[46,233,0]],["날렵함+","05","03",8,1,8,"04",[115,163,0]],["끈질김+","05","03",8,1,8,"06",[72,232,0]],["깜빡임+","05","03",8,1,8,"07",[21,230,182,0]],["교활함+","05","03",8,1,8,"16",[128,443,0]],["광전사+","05","03",8,1,8,"02",[43,338,0]],["고드름+","05","03",8,1,8,"09",[160,223,0]],["고동침+","05","03",8,1,8,"10",[28,470,0]],["간결함+","05","03",8,1,8,"14",[19,234,0]],["치명적인+","05","03",8,1,8,"04",[116,218,0]],["수레바퀴+","05","03",8,1,8,"11",[50,229,0]],["서리가시+","05","03",8,1,8,"07",[145,174,0]],["산맥 군주","05","04",8,1,8,"00",[856,1099]],["부서진 하늘","05","04",8,1,8,"00",[858,1102]],["아득한 빛","05","04",8,1,8,"00",[842,1109]],["순수한 힘","05","04",8,1,8,"00",[1003,991]],["갈라진 땅","05","04",8,1,8,"00",[844,1108]],["무자비한 포식자","05","04",8,1,8,"00",[1040,1104]],["녹아내린 대지","05","04",8,1,8,"00",[841,1107]],["흩날리는 검","05","04",8,1,8,"00",[843,1105]],["인도하는 빛","05","04",8,1,8,"00",[1005,1149]],["대마법사","05","04",8,1,8,"00",[840,1106]],["진눈깨비","03","01",8,2,8,"00",[250,113,885]],["주문","03","01",8,2,8,"00",[250,957]],["점화","03","01",8,2,8,"00",[250,113,886]],["서리","03","01",8,2,8,"00",[250,310,1132]],["번개","03","01",8,2,8,"00",[250,113,884]],["고목","03","01",8,2,8,"00",[250,1357]],["생기+","03","02",8,2,8,"00",[81,1353]],["방패+","03","02",8,2,8,"00",[81,1354]],["발톱+","03","02",8,2,8,"00",[81,1406]],["궁극+","03","02",8,2,8,"00",[81,999]],["갈퀴+","03","02",8,2,8,"00",[81,1048]],["가시+","03","02",8,2,8,"00",[81,1296]],["송곳니+","03","02",8,2,8,"00",[81,1382]],["개전","03","02",8,2,8,"00",[81,1301]],["수레바퀴","03","03",8,2,8,"11",[5,50,229]],["무너지는","03","03",8,2,8,"06",[5,208,373]],["피바람","03","03",8,2,8,"03",[5,107,179]],["치밀함","03","03",8,2,8,"16",[5,31,197]],["재빠른","03","03",8,2,8,"04",[5,17,474]],["이중주","03","03",8,2,8,"15",[5,376,212]],["순발력","03","03",8,2,8,"17",[5,108,153]],["산사태","03","03",8,2,8,"07",[5,34,148]],["산뜻함","03","03",8,2,8,"14",[5,19,235]],["불기둥","03","03",8,2,8,"08",[5,27,184,199]],["보름달","03","03",8,2,8,"18",[5,135,159,210]],["몰아침","03","03",8,2,8,"04",[5,17,576,384]],["다가옴","03","03",8,2,8,"14",[5,46,233]],["날렵함","03","03",8,2,8,"04",[5,115,163]],["끈질김","03","03",8,2,8,"06",[5,72,232]],["깜빡임","03","03",8,2,8,"07",[5,21,230,182]],["교활함","03","03",8,2,8,"16",[5,128,355]],["고드름","03","03",8,2,8,"09",[5,160,223]],["고동침","03","03",8,2,8,"10",[5,28,383]],["간결함","03","03",8,2,8,"14",[5,19,234]],["희생","03","03",8,2,8,"11",[5,22,133]],["회전","03","03",8,2,8,"02",[5,18,404,367]],["회심","03","03",8,2,8,"02",[5,43,122]],["화력","03","03",8,2,8,"08",[5,60,196]],["헌신","03","03",8,2,8,"27",[5,42,246]],["포효","03","03",8,2,8,"01",[5,26,398]],["패기","03","03",8,2,8,"01",[5,26,402]],["파편","03","03",8,2,8,"09",[5,162,187]],["파쇄","03","03",8,2,8,"06",[5,25,177,155]],["투척","03","03",8,2,8,"16",[5,32,127]],["탈출","03","03",8,2,8,"04",[5,117,157]],["타락","03","03",8,2,8,"26",[5,279,299]],["축성","03","03",8,2,8,"12",[5,176,238]],["천둥","03","03",8,2,8,"25",[5,13,74]],["참격","03","03",8,2,8,"01",[5,56,236,397]],["착취","03","03",8,2,8,"26",[5,52,278]],["증폭","03","03",8,2,8,"07",[5,21,193]],["즉흥","03","03",8,2,8,"13",[5,54,138,394]],["정화","03","03",8,2,8,"12",[5,369,268]],["정열","03","03",8,2,8,"14",[5,126,200]],["절제","03","03",8,2,8,"26",[5,52,382,270]],["절단","03","03",8,2,8,"02",[5,18,374]],["전진","03","03",8,2,8,"17",[5,110,132]],["전류","03","03",8,2,8,"05",[5,35,97]],["재치","03","03",8,2,8,"13",[5,203,134]],["장막","03","03",8,2,8,"25",[5,94,96]],["인과","03","03",8,2,8,"12",[5,51,239,362]],["열혈","03","03",8,2,8,"17",[5,29,151]],["열풍","03","03",8,2,8,"08",[5,27,365]],["열상","03","03",8,2,8,"18",[5,137,114,181]],["역장","03","03",8,2,8,"25",[5,16,68]],["압박","03","03",8,2,8,"03",[5,106,228]],["속행","03","03",8,2,8,"18",[5,20,180]],["속주","03","03",8,2,8,"15",[5,70,118]],["속박","03","03",8,2,8,"26",[5,281,288]],["성전","03","03",8,2,8,"11",[5,22,173]],["서약","03","03",8,2,8,"10",[5,241,194,225]],["분출","03","03",8,2,8,"08",[5,85,185,217]],["분노","03","03",8,2,8,"02",[5,44,191,150]],["북풍","03","03",8,2,8,"09",[5,269,253]],["벼락","03","03",8,2,8,"25",[5,13,95]],["방해","03","03",8,2,8,"05",[5,23,214]],["반전","03","03",8,2,8,"05",[5,23,189]],["박애","03","03",8,2,8,"15",[5,378,215]],["물결","03","03",8,2,8,"10",[5,28,224,141]],["무희","03","03",8,2,8,"03",[5,105,219]],["명예","03","03",8,2,8,"27",[5,64,244]],["맹렬","03","03",8,2,8,"03",[5,39,101]],["돌진","03","03",8,2,8,"01",[5,73,392,158]],["독성","03","03",8,2,8,"16",[5,32,400]],["도약","03","03",8,2,8,"17",[5,111,222]],["내상","03","03",8,2,8,"06",[5,25,178]],["낙뢰","03","03",8,2,8,"07",[5,144,195,156]],["기만","03","03",8,2,8,"13",[5,202,120,395]],["급습","03","03",8,2,8,"13",[5,55,375]],["광휘","03","03",8,2,8,"12",[5,370,211]],["공명","03","03",8,2,8,"15",[5,379,190]],["고갈","03","03",8,2,8,"27",[5,42,266,276]],["결의","03","03",8,2,8,"27",[5,65,247]],["결속","03","03",8,2,8,"11",[5,49,143,169]],["겨울","03","03",8,2,8,"09",[5,48,205]],["강화","03","03",8,2,8,"18",[5,20,103]],["감전","03","03",8,2,8,"05",[5,172,213]],["감쌈","03","03",8,2,8,"10",[5,61,207]],["흐름+","03","04",8,2,8,"00",[5,358,789]],["일격+","03","04",8,2,8,"00",[5,929]],["기민함+","03","04",8,2,8,"00",[5,1174]],["강력함+","03","04",8,2,8,"00",[5,815]],["철저함","03","04",8,2,8,"00",[5,1126]],["서리바람","04","01",7,1,7,"00",[944]],["파괴자","04","01",7,1,7,"00",[936]],["은둔자","04","01",7,1,7,"00",[1142,832]],["투사","04","01",7,1,7,"00",[386,829]],["종언","04","01",7,1,7,"00",[557,112]],["야수","04","01",7,1,7,"00",[666,882]],["망각","04","01",7,1,7,"00",[935,416]],["독사","04","01",7,1,7,"00",[1176,883]],["검무","04","01",7,1,7,"00",[1025]],["밤","04","01",7,1,7,"00",[112,881]],["돌격대장","04","02",7,1,7,"00",[1286,69]],["갈퀴발톱","04","02",7,1,7,"00",[1088]],["해결사","04","02",7,1,7,"00",[838]],["무도가","04","02",7,1,7,"00",[974]],["근위병","04","02",7,1,7,"00",[946,508]],["황폐","04","02",7,1,7,"00",[1078]],["환영","04","02",7,1,7,"00",[518,704,69]],["필사","04","02",7,1,7,"00",[973]],["파멸","04","02",7,1,7,"00",[998]],["집념","04","02",7,1,7,"00",[1417]],["절개","04","02",7,1,7,"00",[1327]],["응징","04","02",7,1,7,"00",[932]],["영약","04","02",7,1,7,"00",[1423]],["여명","04","02",7,1,7,"00",[1029]],["쇄도","04","02",7,1,7,"00",[1128]],["성역","04","02",7,1,7,"00",[1080]],["분쇄","04","02",7,1,7,"00",[1044]],["발걸음","04","03",7,1,7,"14",[46,339]],["광전사","04","03",7,1,7,"02",[43,338]],["해일","04","03",7,1,7,"12",[51,315]],["폭발","04","03",7,1,7,"16",[38,31,255]],["청염","04","03",7,1,7,"08",[60,333,760]],["천침","04","03",7,1,7,"18",[38,258,293]],["일섬","04","03",7,1,7,"03",[39,306,342]],["우레","04","03",7,1,7,"07",[38,260,267,285]],["심판","04","03",7,1,7,"11",[50,307,321]],["섬광","04","03",7,1,7,"25",[16,340,337]],["빙하","04","03",7,1,7,"09",[48,346]],["붕괴","04","03",7,1,7,"01",[56,308,345]],["무아","04","03",7,1,7,"13",[54,319,313]],["매혹","04","03",7,1,7,"15",[90,318]],["돌개","04","03",7,1,7,"06",[38,290,304]],["나락","04","03",7,1,7,"26",[280,292,262]],["균열","04","03",7,1,7,"05",[38,273,283,257]],["광륜","04","03",7,1,7,"10",[61,327]],["격돌","04","03",7,1,7,"27",[65,330]],["강격","04","03",7,1,7,"17",[38,29,284]],["닻","04","03",7,1,7,"04",[314,332,334]],["우두머리","04","04",7,1,7,"00",[855,1098]],["추적자","04","04",7,1,7,"00",[1041,1103]],["비구름","04","04",7,1,7,"00",[857,1101]],["쾌검","04","04",7,1,7,"00",[859,1100]],["기원","04","04",7,1,7,"00",[995,1148]],["기력","04","04",7,1,7,"00",[1002]],["중독","02","01",7,2,7,"00",[309,952]],["영혼","02","01",7,2,7,"00",[309,948]],["암흑","02","01",7,2,7,"00",[309,951]],["신성","02","01",7,2,7,"00",[309,950]],["상처","02","01",7,2,7,"00",[309,949]],["풍요","02","02",7,2,7,"00",[264,1198]],["수확","02","02",7,2,7,"00",[264,310,1225]],["생기","02","02",7,2,7,"00",[264,1356]],["방패","02","02",7,2,7,"00",[264,1358]],["매듭","02","02",7,2,7,"00",[264,526,412]],["가시","02","02",7,2,7,"00",[264,1295]],["자연","02","03",7,2,7,"00",[38,553]],["약초","02","03",7,2,7,"00",[38,1425]],["수복","02","03",7,2,7,"00",[38,388,403,352]],["소생","02","03",7,2,7,"00",[38,469]],["바람+","02","04",7,2,7,"00",[38,92,1135]],["손재주+","02","04",7,2,7,"00",[38,1421]],["난폭함+","02","04",7,2,7,"00",[38,358,1042]],["눈 먼 분노","07","01",6,0,250,"00",[456]],["원형: 눈 먼 분노","07","01",6,0,6,"00",[456]],["원형: 경이+","07","01",6,0,6,"00",[416]],["원형: 마법 탐구가","07","01",6,0,6,"00",[435]],["원형: 잊힌 시대","07","01",6,0,6,"00",[464]],["원형: 가시 덩굴","07","01",6,0,6,"00",[427]],["원형: 무수한 담금질","07","01",6,0,6,"00",[461]],["원형: 뒤틀린 칼날","07","01",6,0,6,"00",[618]],["원형: 몰아치는 바람","07","01",6,0,6,"00",[415]],["원형: 파열","07","01",6,0,6,"00",[728]],["마법 탐구가","07","01",6,0,250,"00",[435]],["잊힌 시대","07","01",6,0,250,"00",[464]],["가시 덩굴","07","01",6,0,250,"00",[427]],["무수한 담금질","07","01",6,0,250,"00",[461]],["뒤틀린 칼날","07","01",6,0,250,"00",[1133]],["몰아치는 바람","07","01",6,0,250,"00",[415]],["파열","07","01",6,0,250,"00",[1399]],["경이","07","01",6,0,150,"00",[554]],["원형: 저격+","07","02",6,0,6,"00",[499]],["원형: 안정+","07","02",6,0,6,"00",[712]],["원형: 칼날 보루","07","02",6,0,6,"00",[353]],["원형: 방랑 기사","07","02",6,0,6,"00",[678]],["원형: 용병 왕","07","02",6,0,6,"00",[460]],["원형: 초자연+","07","02",6,0,6,"00",[445]],["원형: 비정한 승부사","07","02",6,0,6,"00",[390]],["원형: 응축된 마력","07","02",6,0,6,"00",[363]],["원형: 신성한 수양","07","02",6,0,6,"00",[364]],["원형: 비열한 일격","07","02",6,0,6,"00",[482]],["원형: 고요한 바람","07","02",6,0,6,"00",[389]],["원형: 엄습하는 그림자","07","02",6,0,6,"00",[638]],["원형: 전율하는 악상","07","02",6,0,6,"00",[399]],["원형: 원소술사","07","02",6,0,6,"00",[477]],["원형: 깨달음","07","02",6,0,6,"00",[483]],["원형: 횃불","07","02",6,0,6,"00",[478]],["원형: 쇄빙","07","02",6,0,6,"00",[476]],["칼날 보루","07","02",6,0,250,"00",[353]],["방랑 기사","07","02",6,0,250,"00",[1285]],["용병 왕","07","02",6,0,250,"00",[460]],["비정한 승부사","07","02",6,0,250,"00",[390]],["응축된 마력","07","02",6,0,250,"00",[363]],["신성한 수양","07","02",6,0,250,"00",[364]],["비열한 일격","07","02",6,0,250,"00",[482]],["고요한 바람","07","02",6,0,250,"00",[389]],["엄습하는 그림자","07","02",6,0,250,"00",[1173]],["전율하는 악상","07","02",6,0,250,"00",[399]],["원소술사","07","02",6,0,250,"00",[477]],["초자연","07","02",6,0,150,"00",[612]],["깨달음","07","02",6,0,250,"00",[483]],["횃불","07","02",6,0,250,"00",[478]],["저격","07","02",6,0,150,"00",[498]],["안정","07","02",6,0,150,"00",[713]],["쇄빙","07","02",6,0,250,"00",[476]],["크림슨 크리스탈","06","01",6,0,6,"00",[249,1428]],["균형의 수호자","06","02",6,0,6,"00",[927]],["악몽의 손길","06","02",6,0,6,"00",[1053]],["리시타의 실전용 전투화","06","02",6,0,6,"00",[1213]],["잠복자의 껍질","06","02",6,0,6,"00",[1338]],["모리안의 은총","06","02",6,0,6,"00",[758]],["광전사의 면갑","06","02",6,0,6,"00",[1347]],["타락한 생명의 고리","06","03",6,0,6,"00",[1451]],["비틀린 생명의 고리","06","03",6,0,6,"00",[1452]],["검붉은 안개의 고리","06","03",6,0,6,"00",[1081,909]],["눈 먼 분노","05","01",6,0,6,"00",[456]],["천 자루 검","05","01",6,0,6,"00",[825,497]],["옛 검투사","05","01",6,0,6,"00",[1283]],["질풍+","05","01",6,0,6,"00",[1432]],["역병+","05","01",6,0,6,"00",[912]],["경이+","05","01",6,0,6,"00",[416]],["결투+","05","01",6,0,6,"00",[525]],["격전+","05","01",6,0,6,"00",[1223]],["격노+","05","01",6,0,6,"00",[783]],["영혼 수확자","05","01",6,0,6,"00",[1322]],["마법 탐구가","05","01",6,0,6,"00",[435]],["잊힌 시대","05","01",6,0,6,"00",[464]],["가시 덩굴","05","01",6,0,6,"00",[427]],["무수한 담금질","05","01",6,0,6,"00",[461]],["뒤틀린 칼날","05","01",6,0,6,"00",[618]],["냉혹한 겨울","05","01",6,0,6,"00",[807]],["살아있는 번갯불","05","01",6,0,6,"00",[805]],["타오르는 불씨","05","01",6,0,6,"00",[1168]],["차오르는 안개","05","01",6,0,6,"00",[1316]],["몰아치는 바람","05","01",6,0,6,"00",[415]],["파열","05","01",6,0,6,"00",[728]],["조화","05","01",6,0,6,"00",[873]],["명암","05","01",6,0,6,"00",[877]],["고뇌","05","01",6,0,6,"00",[872]],["흡혈+","05","02",6,0,6,"00",[705]],["폭풍+","05","02",6,0,6,"00",[572]],["침식+","05","02",6,0,6,"00",[1336]],["초기+","05","02",6,0,6,"00",[690]],["제물+","05","02",6,0,6,"00",[1333]],["저격+","05","02",6,0,6,"00",[499]],["안정+","05","02",6,0,6,"00",[712]],["쇠약+","05","02",6,0,6,"00",[1342]],["성채+","05","02",6,0,6,"00",[1368]],["생명+","05","02",6,0,6,"00",[1281]],["방호+","05","02",6,0,6,"00",[1058]],["난투+","05","02",6,0,6,"00",[1219]],["격통+","05","02",6,0,6,"00",[1321]],["평원 방랑자","05","02",6,0,6,"00",[1207]],["거센 소나기","05","02",6,0,6,"00",[1006]],["폭풍 구름","05","02",6,0,6,"00",[1317]],["칼날 보루","05","02",6,0,6,"00",[80,353]],["칼날 보루","05","02",6,0,250,"01",[353]],["은빛 첨탑","05","02",6,0,6,"00",[1150]],["영구 동토","05","02",6,0,6,"00",[1311]],["생존 본능","05","02",6,0,6,"00",[1289]],["붉은 맹약","05","02",6,0,6,"00",[899]],["방랑 기사","05","02",6,0,6,"00",[678]],["바위 거인","05","02",6,0,6,"00",[812]],["마나 격류","05","02",6,0,6,"00",[1144]],["검은 서약","05","02",6,0,6,"00",[900]],["검은 불길","05","02",6,0,6,"00",[1426]],["용병 왕","05","02",6,0,6,"00",[460]],["초자연+","05","02",6,0,6,"00",[445]],["비정한 승부사","05","02",6,0,6,"00",[80,390]],["비정한 승부사","05","02",6,0,250,"16",[390]],["흉포한 의지","05","02",6,0,6,"00",[1282]],["파멸의 낙인","05","02",6,0,6,"00",[916,1435,1436,987]],["응축된 마력","05","02",6,0,250,"07",[363]],["응축된 마력","05","02",6,0,6,"00",[80,363]],["신성한 수양","05","02",6,0,250,"10",[364]],["신성한 수양","05","02",6,0,6,"00",[80,364]],["비열한 일격","05","02",6,0,6,"00",[482]],["끝없는 활력","05","02",6,0,6,"00",[1376]],["굶주린 칼날","05","02",6,0,6,"00",[846,1156]],["고요한 바람","05","02",6,0,6,"00",[80,389]],["고요한 바람","05","02",6,0,250,"04",[389]],["메마른 땅","05","02",6,0,6,"00",[1079]],["거인의 팔","05","02",6,0,6,"00",[897]],["얼어붙은+","05","02",6,0,6,"00",[1325]],["엄습하는 그림자","05","02",6,0,6,"00",[638]],["타오르는 심장","05","02",6,0,6,"00",[1313,1445]],["전율하는 악상","05","02",6,0,250,"13",[399]],["전율하는 악상","05","02",6,0,6,"00",[80,399]],["얼어붙은 불꽃","05","02",6,0,6,"00",[1110,1444]],["빗발치는 화염","05","02",6,0,6,"00",[915,1449,775]],["공명하는 수정","05","02",6,0,6,"00",[1310,1446,1157]],["불안정한 힘","05","02",6,0,6,"00",[824]],["원소술사","05","02",6,0,6,"00",[477]],["반작용","05","02",6,0,6,"00",[1443]],["독안개","05","02",6,0,6,"00",[918]],["깨달음","05","02",6,0,6,"00",[483]],["과충전","05","02",6,0,6,"00",[993]],["횃불","05","02",6,0,6,"00",[478]],["연승","05","02",6,0,6,"00",[1440]],["쇄빙","05","02",6,0,6,"00",[476]],["극야","05","02",6,0,6,"00",[1334]],["매+","05","03",6,0,6,"04",[41,237]],["희생+","05","03",6,0,6,"11",[22,133]],["흉성+","05","03",6,0,6,"15",[188]],["회전+","05","03",6,0,6,"02",[18,493,438]],["회심+","05","03",6,0,6,"02",[43,122]],["화음+","05","03",6,0,6,"13",[71,139]],["화약+","05","03",6,0,6,"05",[171,431,452]],["화력+","05","03",6,0,6,"08",[60,196]],["헌신+","05","03",6,0,6,"27",[42,246]],["포효+","05","03",6,0,6,"01",[26,489]],["패기+","05","03",6,0,6,"01",[26,490]],["파편+","05","03",6,0,6,"09",[162,187]],["파쇄+","05","03",6,0,6,"06",[25,177,155]],["투척+","05","03",6,0,6,"16",[32,127]],["탈출+","05","03",6,0,6,"04",[117,157]],["탄력+","05","03",6,0,6,"02",[123,24,99,100]],["타락+","05","03",6,0,6,"26",[279,299]],["충돌+","05","03",6,0,6,"17",[30,231]],["축성+","05","03",6,0,6,"12",[176,238]],["천둥+","05","03",6,0,6,"25",[13,74]],["천둥+","05","03",6,0,6,"00",[10,13,74]],["천둥+","05","03",6,0,6,"00",[10,13,74]],["천둥+","05","03",6,0,6,"00",[10,13,74]],["천둥+","05","03",6,0,6,"00",[10,13,74]],["참격+","05","03",6,0,6,"01",[56,236]],["착취+","05","03",6,0,6,"26",[52,278]],["집중+","05","03",6,0,6,"06",[209,183]],["질주+","05","03",6,0,6,"18",[67,142]],["증폭+","05","03",6,0,6,"07",[21,193]],["즉흥+","05","03",6,0,6,"13",[54,138]],["종장+","05","03",6,0,6,"15",[331,121]],["조롱+","05","03",6,0,6,"13",[82,147]],["정화+","05","03",6,0,6,"12",[325,268]],["정열+","05","03",6,0,6,"14",[126,200]],["절제+","05","03",6,0,6,"26",[52,710,270]],["절단+","05","03",6,0,6,"02",[18,446]],["전진+","05","03",6,0,6,"17",[110,132]],["전류+","05","03",6,0,6,"05",[35,97]],["재치+","05","03",6,0,6,"13",[203,134]],["장막+","05","03",6,0,6,"00",[10,94,96]],["장막+","05","03",6,0,6,"25",[94,96]],["장막+","05","03",6,0,6,"00",[10,94,96]],["인과+","05","03",6,0,6,"12",[51,239]],["응보+","05","03",6,0,6,"12",[323,243]],["운석+","05","03",6,0,6,"07",[146]],["열혈+","05","03",6,0,6,"17",[29,151]],["열풍+","05","03",6,0,6,"08",[27,436]],["열상+","05","03",6,0,6,"18",[137,114,181]],["연쇄+","05","03",6,0,6,"05",[170,104]],["역장+","05","03",6,0,6,"00",[10,16,68]],["역장+","05","03",6,0,6,"00",[10,16,68]],["역장+","05","03",6,0,6,"00",[10,16,68]],["역장+","05","03",6,0,6,"00",[10,16,68]],["역장+","05","03",6,0,6,"25",[16,68]],["업화+","05","03",6,0,6,"12",[175,186]],["억압+","05","03",6,0,6,"10",[242,167]],["압박+","05","03",6,0,6,"03",[106,228]],["심연+","05","03",6,0,6,"26",[277,271]],["속행+","05","03",6,0,6,"18",[20,180]],["속주+","05","03",6,0,6,"15",[70,118]],["속박+","05","03",6,0,6,"26",[281,288]],["성전+","05","03",6,0,6,"11",[22,173]],["서약+","05","03",6,0,6,"10",[241,194,225]],["빙검+","05","03",6,0,6,"09",[47,168]],["불씨+","05","03",6,0,6,"08",[84,256,291]],["분출+","05","03",6,0,6,"08",[85,185,217]],["분노+","05","03",6,0,6,"02",[44,191,150]],["북풍+","05","03",6,0,6,"09",[269,253]],["벼락+","05","03",6,0,6,"25",[13,95]],["벼락+","05","03",6,0,6,"00",[10,13,95]],["벼락+","05","03",6,0,6,"00",[10,13,95]],["방해+","05","03",6,0,6,"05",[23,214]],["방전+","05","03",6,0,6,"25",[37,411,88]],["방전+","05","03",6,0,6,"00",[10,37,312,88]],["방전+","05","03",6,0,6,"00",[10,37,312,88]],["반전+","05","03",6,0,6,"05",[23,189]],["반격+","05","03",6,0,6,"02",[124,24,221,140]],["박애+","05","03",6,0,6,"15",[90,215]],["물결+","05","03",6,0,6,"10",[28,224,141]],["무희+","05","03",6,0,6,"03",[105,219]],["명예+","05","03",6,0,6,"27",[64,244]],["맹약+","05","03",6,0,6,"27",[79,265]],["맹공+","05","03",6,0,6,"01",[83,98]],["돌파+","05","03",6,0,6,"27",[254,296]],["돌진+","05","03",6,0,6,"01",[73,479,158]],["돌격+","05","03",6,0,6,"01",[216,198]],["독성+","05","03",6,0,6,"16",[32,400]],["독무+","05","03",6,0,6,"16",[129,130,131]],["도약+","05","03",6,0,6,"17",[111,222]],["도관+","05","03",6,0,6,"00",[10,93,87,89]],["도관+","05","03",6,0,6,"25",[93,87,89]],["도관+","05","03",6,0,6,"00",[10,93,87,89]],["내상+","05","03",6,0,6,"06",[25,178]],["날개+","05","03",6,0,6,"11",[164,166,125]],["낙화+","05","03",6,0,6,"03",[62,245]],["낙뢰+","05","03",6,0,6,"07",[144,195,156]],["나비+","05","03",6,0,6,"14",[45,119,226]],["기만+","05","03",6,0,6,"13",[202,120]],["급습+","05","03",6,0,6,"13",[55,454]],["광휘+","05","03",6,0,6,"12",[442,211]],["광기+","05","03",6,0,6,"26",[53,261,295]],["관통+","05","03",6,0,6,"03",[78,102]],["공명+","05","03",6,0,6,"15",[91,190]],["고갈+","05","03",6,0,6,"27",[42,266,276]],["결의+","05","03",6,0,6,"27",[65,247]],["결속+","05","03",6,0,6,"11",[49,143,169]],["격파+","05","03",6,0,6,"17",[109,154]],["겨울+","05","03",6,0,6,"09",[48,205]],["강화+","05","03",6,0,6,"18",[20,103]],["감전+","05","03",6,0,6,"05",[172,213]],["감쌈+","05","03",6,0,6,"10",[61,207]],["갈채+","05","03",6,0,6,"14",[66,204]],["회오리+","05","03",6,0,6,"18",[136]],["피바람+","05","03",6,0,6,"03",[107,179]],["치밀함+","05","03",6,0,6,"16",[31,197]],["초음파+","05","03",6,0,6,"06",[36,220,149]],["잿더미+","05","03",6,0,6,"08",[303,294]],["재빠른+","05","03",6,0,6,"04",[17,391,361]],["이중주+","05","03",6,0,6,"15",[70,212]],["오로라+","05","03",6,0,6,"09",[161,192]],["순발력+","05","03",6,0,6,"17",[108,153]],["산사태+","05","03",6,0,6,"07",[34,148]],["산뜻함+","05","03",6,0,6,"14",[19,235]],["빛줄기+","05","03",6,0,6,"11",[165,206]],["빛무리+","05","03",6,0,6,"10",[76,240]],["불기둥+","05","03",6,0,6,"08",[27,184,199]],["보름달+","05","03",6,0,6,"18",[135,159,210]],["몰아침+","05","03",6,0,6,"04",[17,426]],["맹렬한+","05","03",6,0,6,"03",[39,101]],["땅거미+","05","03",6,0,6,"16",[33,201]],["다가옴+","05","03",6,0,6,"14",[46,233]],["날렵함+","05","03",6,0,6,"04",[115,163]],["끈질긴+","05","03",6,0,6,"06",[72,232]],["깜빡임+","05","03",6,0,6,"07",[21,230,182]],["교활함+","05","03",6,0,6,"16",[128,443]],["고드름+","05","03",6,0,6,"09",[160,223]],["고동침+","05","03",6,0,6,"10",[28,470]],["간결함+","05","03",6,0,6,"14",[19,234]],["치명적인+","05","03",6,0,6,"04",[116,218]],["수레바퀴+","05","03",6,0,6,"11",[50,229]],["서리가시+","05","03",6,0,6,"07",[145,174]],["무너지는+","05","03",6,0,6,"06",[208,448]],["날쌘+","05","04",6,0,6,"00",[809]],["굳건한+","05","04",6,0,6,"00",[905]],["광폭한+","05","04",6,0,6,"00",[1255]],["강렬한+","05","04",6,0,6,"00",[1170]],["여신의 권능","05","04",6,0,150,"00",[1152,563]],["여신의 가호","05","04",6,0,150,"00",[686]],["지혜로운","05","04",6,0,6,"00",[1039]],["현란한","05","04",6,0,6,"00",[1404]],["냉혹한","05","04",6,0,6,"00",[986]],["권능","05","04",6,0,6,"00",[10,1153,563]],["가호","05","04",6,0,6,"00",[10,686]],["의식+","03","01",6,1,6,"00",[977]],["선혈+","03","01",6,1,6,"00",[978]],["삭풍+","03","01",6,1,6,"00",[1430]],["대결+","03","01",6,1,6,"00",[525]],["흑월","03","01",6,1,6,"00",[980]],["은총","03","01",6,1,6,"00",[979]],["난타","03","01",6,1,6,"00",[1371]],["강타","03","01",6,1,6,"00",[1275]],["흡수+","03","02",6,1,6,"00",[705]],["안심+","03","02",6,1,6,"00",[1363]],["시작+","03","02",6,1,6,"00",[690]],["사활+","03","02",6,1,6,"00",[1360]],["기묘+","03","02",6,1,6,"00",[445]],["경계+","03","02",6,1,6,"00",[1361]],["격류+","03","02",6,1,6,"00",[572]],["송곳니","03","02",6,1,6,"00",[1331]],["포만","03","02",6,1,6,"00",[1197]],["연계","03","02",6,1,6,"00",[1339]],["발톱","03","02",6,1,6,"00",[1319]],["갈퀴","03","02",6,1,6,"00",[1228]],["제사장","03","03",6,1,6,"26",[53,286]],["환기","03","03",6,1,6,"25",[37,311]],["평정","03","03",6,1,6,"03",[62,322]],["축복","03","03",6,1,6,"11",[49,567]],["추적","03","03",6,1,6,"04",[41,348]],["주입","03","03",6,1,6,"16",[10,33,289]],["조율","03","03",6,1,6,"15",[91,326]],["전환","03","03",6,1,6,"14",[45,316]],["용기","03","03",6,1,6,"27",[64,305]],["약점","03","03",6,1,6,"17",[10,30,298,282]],["암석","03","03",6,1,6,"07",[10,34,272]],["수정","03","03",6,1,6,"09",[47,343]],["산탄","03","03",6,1,6,"05",[10,35,252]],["비연","03","03",6,1,6,"06",[10,36,297,274]],["봉쇄","03","03",6,1,6,"02",[44,335,341]],["변주","03","03",6,1,6,"13",[55,350]],["발화","03","03",6,1,6,"08",[349,329]],["뇌정","03","03",6,1,6,"12",[324,320]],["기본","03","03",6,1,6,"18",[10,259,287,275]],["극점","03","03",6,1,6,"01",[336,317,344]],["개화","03","03",6,1,6,"10",[351,328]],["강인한+","03","04",6,1,6,"00",[907]],["손재주","03","04",6,1,6,"00",[1420]],["흐름","03","04",6,1,6,"00",[788]],["일격","03","04",6,1,6,"00",[928]],["바람","03","04",6,1,6,"00",[1136]],["기술","03","04",6,1,6,"00",[992]],["학자","02","01",6,2,6,"00",[249,542]],["용병","02","01",6,2,6,"00",[249,740]],["상인","02","01",6,2,6,"00",[249,1087]],["도둑","02","01",6,2,6,"00",[249,636]],["검사","02","01",6,2,6,"00",[249,501]],["이슬","02","02",6,2,6,"00",[80,766]],["안개","02","02",6,2,6,"00",[80,1014]],["구름","02","02",6,2,6,"00",[80,754]],["풀잎","02","03",6,2,6,"00",[10,501]],["이끼","02","03",6,2,6,"00",[10,542]],["새싹","02","03",6,2,6,"00",[10,636]],["들꽃","02","03",6,2,6,"00",[10,740]],["날카로움","02","04",6,2,6,"00",[10,754]],["냉정함","02","04",6,2,6,"00",[10,766]],["킬 샷","06","01",5,0,5,"00",[40,555]],["킬 샷","06","01",5,0,80,"06",[555]],["트윈 팽(장검)","06","01",5,0,150,"03",[227,301]],["트윈 팽(대검)","06","01",5,0,150,"02",[227,301]],["트윈 팽(단검)","06","01",5,0,150,"16",[227,301]],["트윈 팽(너클)","06","01",5,0,150,"17",[227,301]],["트윈 팽(듀얼 소드)","06","01",5,0,150,"18",[227,301]],["트윈 팽(검과 방패)","06","01",5,0,150,"01",[227,301]],["하얀 사신(케인)","06","01",5,0,150,"08",[248,302]],["하얀 사신(장궁)","06","01",5,0,150,"06",[248,302]],["하얀 사신(완드)","06","01",5,0,150,"07",[248,302]],["하얀 사신(석궁)","06","01",5,0,150,"05",[248,302]],["하얀 사신(단궁)","06","01",5,0,150,"04",[248,302]],["빛의 손길(힐링 완드)","06","01",5,0,80,"10",[458]],["빛의 손길(힐링 스태프)","06","01",5,0,80,"11",[458]],["하얀 사신(아이스 오브)","06","01",5,0,150,"09",[248,302]],["하얀 사신","06","01",5,0,5,"00",[40,898,1439]],["빛의 손길","06","01",5,0,5,"00",[40,925,458]],["트윈 팽","06","01",5,0,5,"00",[40,227,1375]],["저주의 뿌리(힐링 완드)","06","01",5,0,150,"10",[152]],["저주의 뿌리(전투 하프)","06","01",5,0,150,"15",[152]],["저주의 뿌리(전투 부채)","06","01",5,0,150,"14",[152]],["저주의 뿌리(전투 류트)","06","01",5,0,150,"13",[152]],["저주의 뿌리(힐링 스태프)","06","01",5,0,150,"11",[152]],["저주의 뿌리(쿼터 스태프)","06","01",5,0,150,"12",[152]],["법황청 축성 샤프 듀얼소드","06","01",5,0,0,"18",[11]],["법황청 축성 플랫 류트","06","01",5,0,0,"13",[11]],["법황청 축성 앤티크 크로스보우","06","01",5,0,0,"05",[11]],["법황청 축성 디바인 쿼터스태프","06","01",5,0,0,"12",[11]],["법황청 축성 커브드 엣지소드","06","01",5,0,0,"03",[11]],["법황청 축성 앤티크 차크람","06","01",5,0,0,"14",[11]],["법황청 축성 라이트 롱보우","06","01",5,0,0,"06",[11]],["법황청 축성 클래식 하프","06","01",5,0,0,"15",[11]],["법황청 축성 커브드 보우","06","01",5,0,0,"04",[11]],["법황청 축성 라운드 너클","06","01",5,0,0,"17",[11]],["법황청 축성 크리스탈 힐링 완드","06","01",5,0,0,"10",[11]],["법황청 축성 자이언트 블레이드","06","01",5,0,0,"02",[11]],["법황청 축성 크리스탈 완드","06","01",5,0,0,"07",[11]],["법황청 축성 바스타드 소드","06","01",5,0,0,"01",[11]],["법황청 축성 글래시어 오브","06","01",5,0,0,"09",[11]],["법황청 축성 심볼크로스 스태프","06","01",5,0,0,"11",[11]],["법황청 축성 라운드헤드 케인","06","01",5,0,0,"08",[11]],["법황청 축성 스틸레토","06","01",5,0,0,"16",[11]],["크림슨 크리스탈","06","01",5,0,150,"09",[1427]],["저주의 뿌리","06","01",5,0,5,"00",[40,152]],["요정의 활","06","01",5,0,5,"00",[40,863]],["요정의 활","06","01",5,0,80,"04",[862]],["퍼거스의 잃어버린 망치","06","01",5,0,60,"01",[1165,635,596,69]],["리버레이터","06","01",5,0,80,"18",[611]],["리버레이터","06","01",5,0,5,"00",[40,611]],["천둥주먹","06","01",5,0,5,"00",[40,1163]],["천둥주먹","06","01",5,0,80,"17",[1162]],["채워지지 않는 굶주림","06","02",5,0,5,"00",[1199,1196]],["정복자의 쌍둥이 수호 갑옷","06","02",5,0,5,"00",[1442]],["정복자의 쌍둥이 외투","06","02",5,0,5,"00",[1437]],["리시타의 수련용 각반","06","02",5,0,5,"00",[1206,801]],["모리안의 가호","06","02",5,0,5,"00",[758]],["회오리","05","03",5,0,150,"04",[136]],["충돌","05","03",5,0,150,"01",[30,231]],["질주","05","03",5,0,150,"04",[67,142]],["격파","05","03",5,0,150,"01",[109,154]],["화염","04","01",5,0,5,"00",[1017]],["혹한","04","01",5,0,5,"00",[811]],["질풍","04","01",5,0,5,"00",[1431]],["전율","04","01",5,0,5,"00",[865]],["적혈","04","01",5,0,5,"00",[1398]],["연격","04","01",5,0,5,"00",[806]],["역병","04","01",5,0,5,"00",[854]],["선고","04","01",5,0,5,"00",[1438]],["극독","04","01",5,0,5,"00",[867]],["궁극","04","01",5,0,5,"00",[996]],["고통","04","01",5,0,5,"00",[1343]],["경이","04","01",5,0,5,"00",[554]],["결투","04","01",5,0,5,"00",[940]],["격전","04","01",5,0,5,"00",[1222]],["격노","04","01",5,0,5,"00",[782]],["강철","04","01",5,0,5,"00",[1066]],["얼어붙은","04","02",5,0,5,"00",[1324]],["초자연","04","02",5,0,5,"00",[612]],["전술가","04","02",5,0,5,"00",[823]],["흡혈","04","02",5,0,5,"00",[1329]],["폭풍","04","02",5,0,5,"00",[1047]],["침식","04","02",5,0,5,"00",[1335]],["초기","04","02",5,0,5,"00",[689]],["제물","04","02",5,0,5,"00",[1332]],["절망","04","02",5,0,5,"00",[1415]],["저격","04","02",5,0,5,"00",[498]],["위협","04","02",5,0,5,"00",[1441]],["압도","04","02",5,0,5,"00",[1052]],["안정","04","02",5,0,5,"00",[713]],["쇠약","04","02",5,0,5,"00",[1341]],["성채","04","02",5,0,5,"00",[714]],["생명","04","02",5,0,5,"00",[1280]],["방호","04","02",5,0,5,"00",[1057]],["발진","04","02",5,0,5,"00",[1211]],["난투","04","02",5,0,5,"00",[1218]],["끈기","04","02",5,0,5,"00",[1276]],["기습","04","02",5,0,5,"00",[1414]],["결핍","04","02",5,0,5,"00",[1076]],["격통","04","02",5,0,5,"00",[1320]],["치명적인","04","03",5,0,5,"04",[8,116,218]],["치명적인","04","03",5,0,150,"04",[116,218]],["서리가시","04","03",5,0,5,"07",[8,145,174]],["서리가시","04","03",5,0,150,"07",[145,174]],["회오리","04","03",5,0,5,"18",[8,136]],["초음파","04","03",5,0,5,"06",[8,36,220,149]],["초음파","04","03",5,0,150,"06",[36,220,149]],["잿더미","04","03",5,0,5,"08",[8,303,294]],["오로라","04","03",5,0,5,"09",[8,161,192]],["오로라","04","03",5,0,150,"09",[161,192]],["빛줄기","04","03",5,0,5,"11",[8,165,206]],["빛줄기","04","03",5,0,150,"11",[165,206]],["빛무리","04","03",5,0,5,"10",[8,76,240]],["빛무리","04","03",5,0,150,"10",[76,240]],["땅거미","04","03",5,0,5,"16",[8,33,201]],["땅거미","04","03",5,0,150,"16",[33,201]],["흉성","04","03",5,0,5,"15",[8,188]],["흉성","04","03",5,0,150,"15",[188]],["화음","04","03",5,0,5,"13",[8,71,139]],["화음","04","03",5,0,150,"13",[71,139]],["화약","04","03",5,0,150,"05",[171,431,452]],["화약","04","03",5,0,5,"05",[8,171,371]],["폭발","04","03",5,0,5,"00",[31,255]],["탄력","04","03",5,0,5,"02",[8,123,24,99,100]],["탄력","04","03",5,0,150,"02",[123,24,99,100]],["충돌","04","03",5,0,5,"17",[8,30,231]],["천침","04","03",5,0,5,"00",[258,293]],["집중","04","03",5,0,150,"06",[209,183]],["집중","04","03",5,0,5,"06",[8,209,183]],["질주","04","03",5,0,5,"18",[8,67,142]],["종장","04","03",5,0,150,"15",[331,121]],["종장","04","03",5,0,5,"15",[8,377,121]],["조롱","04","03",5,0,5,"13",[8,82,147]],["조롱","04","03",5,0,150,"13",[82,147]],["응보","04","03",5,0,150,"12",[323,243]],["응보","04","03",5,0,5,"12",[8,368,243]],["운석","04","03",5,0,150,"07",[146]],["운석","04","03",5,0,5,"07",[8,146]],["우레","04","03",5,0,5,"00",[260,267,285]],["연쇄","04","03",5,0,5,"05",[8,170,104]],["연쇄","04","03",5,0,150,"05",[170,104]],["업화","04","03",5,0,5,"12",[8,175,186]],["업화","04","03",5,0,150,"12",[175,186]],["억압","04","03",5,0,150,"10",[242,167]],["억압","04","03",5,0,5,"10",[8,242,167]],["심연","04","03",5,0,5,"26",[277,271]],["빙검","04","03",5,0,5,"09",[8,47,168]],["빙검","04","03",5,0,150,"09",[47,168]],["불씨","04","03",5,0,5,"08",[8,84,256,291]],["방전","04","03",5,0,5,"25",[37,411,88]],["반격","04","03",5,0,150,"02",[124,24,221,140]],["반격","04","03",5,0,5,"02",[8,124,24,221,140]],["맹약","04","03",5,0,5,"27",[79,265]],["맹공","04","03",5,0,5,"01",[8,83,98]],["맹공","04","03",5,0,150,"01",[83,98]],["돌파","04","03",5,0,5,"27",[254,296]],["돌격","04","03",5,0,150,"01",[216,198]],["돌격","04","03",5,0,5,"01",[8,216,198]],["돌개","04","03",5,0,5,"00",[290,304]],["독무","04","03",5,0,150,"16",[129,130,131]],["독무","04","03",5,0,5,"16",[8,129,130,131]],["도관","04","03",5,0,5,"25",[93,87,89]],["날개","04","03",5,0,150,"11",[164,166,125]],["날개","04","03",5,0,5,"11",[8,164,166,125]],["낙화","04","03",5,0,5,"03",[8,62,245]],["나비","04","03",5,0,150,"14",[45,119,226]],["나비","04","03",5,0,5,"14",[8,45,119,226]],["나락","04","03",5,0,5,"00",[8,280,292,262]],["균열","04","03",5,0,5,"00",[273,283,257]],["광기","04","03",5,0,5,"26",[53,261,295]],["관통","04","03",5,0,5,"03",[8,78,102]],["관통","04","03",5,0,150,"03",[78,102]],["격파","04","03",5,0,5,"17",[8,109,154]],["강격","04","03",5,0,5,"00",[29,284]],["갈채","04","03",5,0,150,"14",[66,204]],["갈채","04","03",5,0,5,"14",[8,66,204]],["매","04","03",5,0,5,"04",[8,41,237]],["매","04","03",5,0,150,"04",[41,237]],["굳건한","04","04",5,0,5,"00",[904]],["광폭한","04","04",5,0,5,"00",[663]],["강렬한","04","04",5,0,5,"00",[637]],["날쌘","04","04",5,0,5,"00",[503]],["독+","02","01",5,1,5,"00",[983]],["전기+","02","01",5,1,5,"00",[981]],["빙결+","02","01",5,1,5,"00",[982]],["불꽃+","02","01",5,1,5,"00",[984]],["저항+","02","02",5,1,5,"00",[1362]],["안전+","02","02",5,1,5,"00",[1367]],["신비+","02","02",5,1,5,"00",[1120]],["선제+","02","02",5,1,5,"00",[689]],["방벽+","02","02",5,1,5,"00",[714]],["반동+","02","02",5,1,5,"00",[1209]],["결사+","02","02",5,1,5,"00",[1359]],["안도+","02","03",5,1,5,"00",[388,403,352]],["경감+","02","03",5,1,5,"00",[469]],["저주","02","03",5,1,5,"00",[1019]],["원소","02","03",5,1,5,"00",[553]],["악화","02","03",5,1,5,"00",[1018]],["강한+","02","04",5,1,5,"00",[637]],["잔인한+","02","04",5,1,5,"00",[663]],["민첩한+","02","04",5,1,5,"00",[503]],["단단한+","02","04",5,1,5,"00",[906]],["투지+","01","01",5,2,5,"00",[40,1134]],["신속+","01","01",5,2,5,"00",[40,1094]],["기회+","01","01",5,2,5,"00",[40,727]],["기교+","01","01",5,2,5,"00",[40,722]],["철벽+","01","02",5,2,5,"00",[428,752]],["재생+","01","02",5,2,5,"00",[428,764]],["민첩+","01","02",5,2,5,"00",[428,1012]],["파괴+","01","03",5,2,5,"00",[8,727]],["타격+","01","03",5,2,5,"00",[8,988]],["제압+","01","03",5,2,5,"00",[8,1086]],["속사+","01","03",5,2,5,"00",[8,722]],["안정됨","01","04",5,2,5,"00",[8,764]],["섬세함","01","04",5,2,5,"00",[8,752]],["법황청 축성 무기","06","01",4,0,4,"00",[878]],["퍼거스의 잃어버린 망치","06","01",4,0,4,"00",[63,1166,635,596,69]],["화염의 궤적","06","02",4,0,4,"00",[777]],["불길한 오닉스 반지","06","03",4,0,4,"00",[1249]],["순발력","05","03",4,0,80,"01",[108,153]],["보름달","05","03",4,0,80,"04",[135,159,210]],["전진","05","03",4,0,80,"01",[110,132]],["열혈","05","03",4,0,80,"01",[29,151]],["열상","05","03",4,0,80,"04",[137,114,181]],["속행","05","03",4,0,80,"04",[20,180]],["도약","05","03",4,0,80,"01",[111,222]],["강화","05","03",4,0,80,"04",[20,103]],["확산","03","01",4,0,4,"00",[866]],["전장","03","01",4,0,4,"00",[1221]],["의식","03","01",4,0,4,"00",[874]],["선혈","03","01",4,0,4,"00",[875]],["삭풍","03","01",4,0,4,"00",[1429]],["맹독","03","01",4,0,4,"00",[876]],["대결","03","01",4,0,4,"00",[931]],["철","03","01",4,0,4,"00",[1065]],["굶주림","03","02",4,0,4,"00",[1075]],["흡수","03","02",4,0,4,"00",[1330]],["폭주","03","02",4,0,4,"00",[1210]],["투쟁","03","02",4,0,4,"00",[1220]],["재활","03","02",4,0,4,"00",[1279]],["장벽","03","02",4,0,4,"00",[1370]],["약화","03","02",4,0,4,"00",[1340]],["안심","03","02",4,0,4,"00",[1366]],["시작","03","02",4,0,4,"00",[1300]],["수비","03","02",4,0,4,"00",[1056]],["사활","03","02",4,0,4,"00",[1349]],["사격","03","02",4,0,4,"00",[793]],["기묘","03","02",4,0,4,"00",[1119]],["극복","03","02",4,0,4,"00",[1278]],["경계","03","02",4,0,4,"00",[1351]],["격류","03","02",4,0,4,"00",[1045]],["수레바퀴","03","03",4,0,4,"11",[6,50,229]],["수레바퀴","03","03",4,0,80,"11",[50,229]],["무너지는","03","03",4,0,4,"06",[6,208,373]],["무너지는","03","03",4,0,80,"06",[208,448]],["피바람","03","03",4,0,80,"03",[107,179]],["피바람","03","03",4,0,4,"03",[6,107,179]],["치밀함","03","03",4,0,4,"16",[6,31,197]],["치밀함","03","03",4,0,80,"16",[31,197]],["제사장","03","03",4,0,4,"00",[6,53,286]],["재빠른","03","03",4,0,4,"04",[17,391,361]],["재빠른","03","03",4,0,80,"04",[17,391,361]],["이중주","03","03",4,0,4,"15",[6,376,212]],["이중주","03","03",4,0,80,"15",[70,212]],["순발력","03","03",4,0,4,"17",[6,108,153]],["산사태","03","03",4,0,4,"07",[6,34,148]],["산사태","03","03",4,0,80,"07",[34,148]],["산뜻함","03","03",4,0,4,"14",[6,19,235]],["산뜻함","03","03",4,0,80,"14",[19,235]],["불기둥","03","03",4,0,80,"08",[27,184,199]],["불기둥","03","03",4,0,4,"08",[6,27,184,199]],["보름달","03","03",4,0,4,"18",[6,135,159,210]],["몰아침","03","03",4,0,80,"04",[17,426]],["몰아침","03","03",4,0,4,"04",[6,17,576,384]],["맹렬한","03","03",4,0,4,"03",[6,39,101]],["맹렬한","03","03",4,0,80,"03",[39,101]],["다가옴","03","03",4,0,4,"14",[6,46,233]],["다가옴","03","03",4,0,80,"14",[46,233]],["날렵함","03","03",4,0,80,"04",[115,163]],["날렵함","03","03",4,0,4,"04",[6,115,163]],["끈질긴","03","03",4,0,4,"06",[6,72,232]],["끈질긴","03","03",4,0,80,"06",[72,232]],["깜빡임","03","03",4,0,4,"07",[6,21,230,182]],["깜빡임","03","03",4,0,80,"07",[21,230,182]],["교활함","03","03",4,0,80,"16",[128,443]],["교활함","03","03",4,0,4,"16",[6,128,355]],["고드름","03","03",4,0,4,"09",[6,160,223]],["고드름","03","03",4,0,80,"09",[160,223]],["고동침","03","03",4,0,80,"10",[28,470]],["고동침","03","03",4,0,4,"10",[6,28,383]],["간결함","03","03",4,0,80,"14",[19,234]],["간결함","03","03",4,0,4,"14",[6,19,234]],["희생","03","03",4,0,4,"11",[6,22,133]],["희생","03","03",4,0,80,"11",[22,133]],["회전","03","03",4,0,80,"02",[18,493,438]],["회전","03","03",4,0,4,"02",[6,18,404,367]],["회심","03","03",4,0,4,"02",[6,43,122]],["회심","03","03",4,0,80,"02",[43,122]],["화력","03","03",4,0,4,"08",[6,60,196]],["화력","03","03",4,0,80,"08",[60,196]],["헌신","03","03",4,0,4,"27",[42,246]],["포효","03","03",4,0,80,"01",[26,489]],["포효","03","03",4,0,4,"01",[6,26,398]],["패기","03","03",4,0,80,"01",[26,490]],["패기","03","03",4,0,4,"01",[6,26,402]],["파편","03","03",4,0,4,"09",[6,162,187]],["파편","03","03",4,0,80,"09",[162,187]],["파쇄","03","03",4,0,80,"06",[25,177,155]],["파쇄","03","03",4,0,4,"06",[6,25,177,155]],["투척","03","03",4,0,80,"16",[32,127]],["투척","03","03",4,0,4,"16",[6,32,127]],["탈출","03","03",4,0,80,"04",[117,157]],["탈출","03","03",4,0,4,"04",[6,117,157]],["타락","03","03",4,0,4,"26",[279,299]],["축성","03","03",4,0,80,"12",[176,238]],["축성","03","03",4,0,4,"12",[6,176,238]],["천둥","03","03",4,0,4,"25",[13,74]],["참격","03","03",4,0,80,"01",[56,236]],["참격","03","03",4,0,4,"01",[6,56,236,397]],["착취","03","03",4,0,4,"26",[52,278]],["증폭","03","03",4,0,4,"07",[6,21,193]],["증폭","03","03",4,0,80,"07",[21,193]],["즉흥","03","03",4,0,80,"13",[54,138]],["즉흥","03","03",4,0,4,"13",[6,54,138,394]],["주입","03","03",4,0,4,"00",[33,289]],["정화","03","03",4,0,4,"12",[6,369,268]],["정열","03","03",4,0,4,"14",[6,126,200]],["정열","03","03",4,0,80,"14",[126,200]],["절제","03","03",4,0,4,"26",[52,710,270]],["절단","03","03",4,0,80,"02",[18,446]],["절단","03","03",4,0,4,"02",[6,18,374]],["전진","03","03",4,0,4,"17",[6,110,132]],["전류","03","03",4,0,4,"05",[6,35,97]],["전류","03","03",4,0,80,"05",[35,97]],["재치","03","03",4,0,4,"13",[6,203,134]],["재치","03","03",4,0,80,"13",[203,134]],["장막","03","03",4,0,4,"25",[94,96]],["인과","03","03",4,0,4,"12",[6,51,239,362]],["인과","03","03",4,0,80,"12",[51,239]],["열혈","03","03",4,0,4,"17",[6,29,151]],["열풍","03","03",4,0,4,"08",[6,27,365]],["열풍","03","03",4,0,80,"08",[27,436]],["열상","03","03",4,0,4,"18",[6,137,114,181]],["역장","03","03",4,0,4,"25",[16,68]],["약점","03","03",4,0,4,"00",[30,298,282]],["압박","03","03",4,0,80,"03",[106,228]],["압박","03","03",4,0,4,"03",[6,106,228]],["암석","03","03",4,0,4,"00",[34,272]],["속행","03","03",4,0,4,"18",[6,20,180]],["속주","03","03",4,0,4,"15",[6,70,118]],["속주","03","03",4,0,80,"15",[70,118]],["속박","03","03",4,0,4,"26",[281,288]],["성전","03","03",4,0,80,"11",[22,173]],["성전","03","03",4,0,4,"11",[6,22,173]],["서약","03","03",4,0,4,"10",[6,241,194,225]],["서약","03","03",4,0,80,"10",[241,194,225]],["산탄","03","03",4,0,4,"00",[35,252]],["비연","03","03",4,0,4,"00",[36,297,274]],["분출","03","03",4,0,4,"08",[6,85,185,217]],["분출","03","03",4,0,80,"08",[85,185,217]],["분노","03","03",4,0,80,"02",[44,191,150]],["분노","03","03",4,0,4,"02",[6,44,191,150]],["북풍","03","03",4,0,4,"09",[6,269,253]],["벼락","03","03",4,0,4,"25",[13,95]],["방해","03","03",4,0,4,"05",[6,23,214]],["방해","03","03",4,0,80,"05",[23,214]],["반전","03","03",4,0,4,"05",[6,23,189]],["반전","03","03",4,0,80,"05",[23,189]],["박애","03","03",4,0,80,"15",[90,215]],["박애","03","03",4,0,4,"15",[6,378,215]],["물결","03","03",4,0,80,"10",[28,224,141]],["물결","03","03",4,0,4,"10",[6,28,224,141]],["무희","03","03",4,0,4,"03",[6,105,219]],["무희","03","03",4,0,80,"03",[105,219]],["명예","03","03",4,0,4,"27",[64,244]],["돌진","03","03",4,0,80,"01",[73,479,158]],["돌진","03","03",4,0,4,"01",[6,73,392,158]],["독성","03","03",4,0,4,"16",[6,32,400]],["도약","03","03",4,0,4,"17",[6,111,222]],["내상","03","03",4,0,80,"06",[25,178]],["내상","03","03",4,0,4,"06",[6,25,178]],["낙뢰","03","03",4,0,4,"07",[6,144,195,156]],["낙뢰","03","03",4,0,80,"07",[144,195,156]],["기본","03","03",4,0,4,"00",[259,287,275]],["기만","03","03",4,0,80,"13",[202,120]],["기만","03","03",4,0,4,"13",[6,202,120,395]],["급습","03","03",4,0,4,"13",[6,55,375]],["급습","03","03",4,0,80,"13",[55,454]],["광휘","03","03",4,0,4,"12",[6,370,211]],["광휘","03","03",4,0,80,"12",[442,211]],["공명","03","03",4,0,80,"15",[91,190]],["공명","03","03",4,0,4,"15",[6,379,190]],["고갈","03","03",4,0,4,"27",[42,266,276]],["결의","03","03",4,0,4,"27",[65,247]],["결속","03","03",4,0,4,"11",[6,49,143,169]],["결속","03","03",4,0,80,"11",[49,143,169]],["겨울","03","03",4,0,4,"09",[6,48,205]],["겨울","03","03",4,0,80,"09",[48,205]],["강화","03","03",4,0,4,"18",[6,20,103]],["감전","03","03",4,0,80,"05",[172,213]],["감전","03","03",4,0,4,"05",[6,172,213]],["감쌈","03","03",4,0,80,"10",[61,207]],["감쌈","03","03",4,0,4,"10",[6,61,207]],["난폭한","03","04",4,0,4,"00",[1254]],["기민한","03","04",4,0,4,"00",[808]],["강인한","03","04",4,0,4,"00",[903]],["강력한","03","04",4,0,4,"00",[1169]],["뱀+","02","01",4,1,4,"00",[63]],["곰+","02","01",4,1,4,"00",[63]],["표범+","02","01",4,1,4,"00",[63]],["사자+","02","01",4,1,4,"00",[63]],["늑대+","02","01",4,1,4,"00",[63]],["올빼미+","02","01",4,1,4,"00",[63]],["까마귀+","02","01",4,1,4,"00",[63]],["치유+","02","02",4,1,4,"00",[263]],["직감+","02","02",4,1,4,"00",[263]],["인내+","02","02",4,1,4,"00",[263]],["파괴+","02","03",4,1,4,"00",[6]],["제압+","02","03",4,1,4,"00",[6]],["속사+","02","03",4,1,4,"00",[6]],["방사+","02","03",4,1,4,"00",[6]],["거친+","02","04",4,1,4,"00",[6]],["사나운+","02","04",4,1,4,"00",[6]],["치명+","01","01",4,2,4,"00",[63,725]],["충격+","01","01",4,2,4,"00",[63,623]],["가속+","01","01",4,2,4,"00",[63,602]],["회피+","01","02",4,2,4,"00",[263,1011]],["회복+","01","02",4,2,4,"00",[263,763]],["방어+","01","02",4,2,4,"00",[263,751]],["탐험가+","01","03",4,2,4,"00",[6,725]],["방랑자+","01","03",4,2,4,"00",[6,623]],["모험가+","01","03",4,2,4,"00",[6,602]],["수수함","01","04",4,2,4,"00",[6,751]],["단순함","01","04",4,2,4,"00",[6,763]],["황금의 손","06","02",3,0,3,"00",[837]],["전기","02","01",3,0,3,"00",[868]],["빙결","02","01",3,0,3,"00",[869]],["불꽃","02","01",3,0,3,"00",[871]],["바위","02","01",3,0,3,"00",[1064]],["독","02","01",3,0,3,"00",[870]],["허기","02","02",3,0,3,"00",[1074]],["조준","02","02",3,0,3,"00",[792]],["저항","02","02",3,0,3,"00",[1352]],["안전","02","02",3,0,3,"00",[1365]],["신비","02","02",3,0,3,"00",[1118]],["선제","02","02",3,0,3,"00",[1299]],["불굴","02","02",3,0,3,"00",[1277]],["보호","02","02",3,0,3,"00",[1059]],["방벽","02","02",3,0,3,"00",[1369]],["반동","02","02",3,0,3,"00",[1208]],["결사","02","02",3,0,3,"00",[1350]],["점괘","02","03",3,0,3,"00",[880]],["암습","02","03",3,0,3,"00",[1251]],["안도","02","03",3,0,3,"00",[388,403,352]],["경감","02","03",3,0,3,"00",[469]],["격분","02","03",3,0,3,"00",[1250]],["친절한","02","04",3,0,3,"00",[1161]],["잔인한","02","04",3,0,3,"00",[1253]],["민첩한","02","04",3,0,3,"00",[810]],["단단한","02","04",3,0,3,"00",[902]],["강한","02","04",3,0,3,"00",[1171]],["투지+","01","01",3,1,3,"00",[357]],["신속+","01","01",3,1,3,"00",[357]],["기회+","01","01",3,1,3,"00",[357]],["기교+","01","01",3,1,3,"00",[357]],["철벽+","01","02",3,1,3,"00",[429]],["재생+","01","02",3,1,3,"00",[429]],["민첩+","01","02",3,1,3,"00",[429]],["타격+","01","03",3,1,3,"00",[300]],["지속+","01","03",3,1,3,"00",[300]],["연속+","01","03",3,1,3,"00",[300]],["빠른+","01","03",3,1,3,"00",[300]],["거센+","01","04",3,1,3,"00",[300]],["가벼운+","01","04",3,1,3,"00",[300]],["거침","02","04",0,0,0,"00",[]],["사나움","02","04",0,0,0,"00",[]],["올빼미","02","01",2,0,2,"00",[804]],["까마귀","02","01",2,0,2,"00",[366]],["표범","02","01",2,0,2,"00",[592]],["사자","02","01",2,0,2,"00",[1167]],["늑대","02","01",2,0,2,"00",[517,396]],["뱀","02","01",2,0,2,"00",[372]],["곰","02","01",2,0,2,"00",[1419]],["치유","02","02",2,0,2,"00",[589,492]],["직감","02","02",2,0,2,"00",[550]],["인내","02","02",2,0,2,"00",[401]],["파괴","02","03",2,0,2,"00",[481,396]],["제압","02","03",2,0,2,"00",[592]],["속사","02","03",2,0,2,"00",[366]],["방사","02","03",2,0,2,"00",[372]],["사나운","02","04",2,0,2,"00",[401]],["거친","02","04",2,0,2,"00",[481,492]],["치명+","01","01",2,1,2,"00",[517,396]],["충격+","01","01",2,1,2,"00",[372]],["가속+","01","01",2,1,2,"00",[366]],["회피+","01","02",2,1,2,"00",[550]],["회복+","01","02",2,1,2,"00",[589,492]],["방어+","01","02",2,1,2,"00",[401]],["탐험가+","01","03",2,1,2,"00",[481,396]],["방랑자+","01","03",2,1,2,"00",[372]],["모험가+","01","03",2,1,2,"00",[366]],["쾌속+","01","04",2,1,2,"00",[401]],["체력+","01","04",2,1,2,"00",[1374]],["빠름","01","03",0,0,0,"00",[]],["가벼움","01","04",0,0,0,"00",[]],["거셈","01","04",0,0,0,"00",[]],["저물지 않는 낮","08","01",10,2,10,"00",[9,1380,879]],["대지를 뒤덮는 날개","08","01",10,2,10,"00",[9,1123,861,1189]],["불꽃으로 새긴 문장","08","01",10,2,10,"00",[14,691,588]],["죽음","08","01",10,2,10,"00",[14,527,759,757]],["용 사냥꾼","08","02",10,2,10,"00",[7,729,742,741]],["어둠이 내린 바다","08","02",10,2,10,"00",[4,1373,1111,1212,1061]],["사슬로 묶은 법전","08","02",10,2,10,"00",[7,561,631,756]],["유폐된 어둠","08","02",10,2,10,"00",[7,12,500,587,69]],["사라진 봄","08","02",10,2,10,"00",[4,1239,787,1193]],["맹약의 잔","08","02",10,2,10,"00",[4,965,1060,1160,1159]],["가라앉은 왕국","08","02",10,2,10,"00",[7,519,545]],["태고","08","02",10,2,10,"00",[4,447,1200,1092,1093]],["여신","08","02",10,2,10,"00",[7,670,659,347,393]],["무형","08","02",10,2,10,"00",[7,658,732,643,608]],["두 갈래 뿔","07","01",10,2,10,"00",[9,112,551,615]],["햇살+","07","01",10,2,10,"00",[9,521]],["암운+","07","01",10,2,10,"00",[9,354,706]],["부패+","07","01",10,2,10,"00",[9,358,695,514]],["광채+","07","01",10,2,10,"00",[9,385,707]],["계시+","07","01",10,2,10,"00",[9,533]],["오랜 광기","07","01",10,2,10,"00",[9,667,697]],["바위 칼날","07","01",10,2,10,"00",[9,541]],["대군주+","07","01",10,2,10,"00",[9,360,543,112]],["창백한 기수","07","01",10,2,10,"00",[9,547,523]],["억눌린 충동","07","01",10,2,10,"00",[9,534,381]],["눈부신 잔영","07","01",10,2,10,"00",[9,617]],["거대한 분노","07","01",10,2,10,"00",[9,668,504]],["불꽃으로 새긴 문장","07","01",10,2,10,"00",[9,691,588]],["타오르는 영광","07","01",10,2,10,"00",[9,532,685,546]],["추적자","07","01",10,2,10,"00",[9,505,609]],["죽음","07","01",10,2,10,"00",[9,527,759,757]],["날 선 적의","07","02",10,2,10,"00",[4,539,381]],["금 간 봉인","07","02",10,2,10,"00",[4,57,737,58,59]],["첫 번째 서약","07","02",10,2,10,"00",[4,251,582]],["용 사냥꾼","07","02",10,2,10,"00",[4,729,742,741]],["숲 길잡이","07","02",10,2,10,"00",[4,653,509]],["뼈 인장","07","02",10,2,10,"00",[4,634,77]],["두 영웅","07","02",10,2,10,"00",[4,564,669,516,755,496]],["돌 심장","07","02",10,2,10,"00",[4,12,647]],["폭염+","07","02",10,2,10,"00",[4,465,684]],["열의+","07","02",10,2,10,"00",[4,387,511]],["빛살+","07","02",10,2,10,"00",[4,675,571]],["복수+","07","02",10,2,10,"00",[4,466,652]],["맹세+","07","02",10,2,10,"00",[4,310,711]],["공세+","07","02",10,2,10,"00",[4,614]],["비늘 덮인 현자","07","02",10,2,10,"00",[4,630,721,761]],["황혼 숨결","07","02",10,2,10,"00",[4,642,515]],["황동 날개","07","02",10,2,10,"00",[4,12,544,648]],["잿빛 장막","07","02",10,2,10,"00",[4,57,735,58,59]],["잊힌 맹약","07","02",10,2,10,"00",[4,251,584]],["은빛 찬가","07","02",10,2,10,"00",[4,537,702]],["용암 비늘","07","02",10,2,10,"00",[4,12,356,644]],["오팔 성배","07","02",10,2,10,"00",[4,524,598,719]],["얼음 발톱","07","02",10,2,10,"00",[4,12,380,649,77]],["번개 숨결","07","02",10,2,10,"00",[4,12,646]],["녹슨 방패","07","02",10,2,10,"00",[4,463,347,393]],["잠든 땅","07","02",10,2,10,"00",[4,578,640]],["끓는 피","07","02",10,2,10,"00",[4,621,651]],["정복자+","07","02",10,2,10,"00",[4,538,472]],["바다뱀+","07","02",10,2,10,"00",[4,536,709]],["사슬로 묶은 법전","07","02",10,2,10,"00",[4,561,631,756]],["잠들지 않는 불","07","02",10,2,10,"00",[4,12,380,650,77]],["흐릿한 형상","07","02",10,2,10,"00",[4,57,734,58,59]],["유폐된 어둠","07","02",10,2,10,"00",[4,12,500,587,69]],["삼키는 모래","07","02",10,2,10,"00",[4,639,733]],["부서진 왕관","07","02",10,2,10,"00",[4,696,568]],["무한한 탐욕","07","02",10,2,10,"00",[4,625,657]],["무너진 경계","07","02",10,2,10,"00",[4,57,736,58,59]],["거두는 손길","07","02",10,2,10,"00",[4,687,654]],["무덤지기+","07","02",10,2,10,"00",[4,522]],["교차하는 사슬","07","02",10,2,10,"00",[4,251,585]],["가라앉은 왕국","07","02",10,2,10,"00",[4,519,545]],["작열하는","07","02",10,2,10,"00",[4,510]],["봉인술사","07","02",10,2,10,"00",[4,738,739]],["별바라기","07","02",10,2,10,"00",[4,12,356,645]],["등대지기","07","02",10,2,10,"00",[4,386,573]],["기사단장","07","02",10,2,10,"00",[4,673,701]],["칼바람","07","02",10,2,10,"00",[4,594,593]],["쐐기돌","07","02",10,2,10,"00",[4,677,599]],["신기루","07","02",10,2,10,"00",[4,502,694]],["수호자","07","02",10,2,10,"00",[4,412,359,360]],["그믐달","07","02",10,2,10,"00",[4,92,590]],["계승자","07","02",10,2,10,"00",[4,664,620]],["위엄","07","02",10,2,10,"00",[4,682]],["여신","07","02",10,2,10,"00",[4,670,659,347,393]],["악몽","07","02",10,2,10,"00",[4,693,619,692]],["아귀","07","02",10,2,10,"00",[4,570,520]],["승전","07","02",10,2,10,"00",[4,674,703]],["서광","07","02",10,2,10,"00",[4,113,595]],["무형","07","02",10,2,10,"00",[4,658,732,643,608]],["긍지","07","02",10,2,10,"00",[4,683,513]],["공허","07","02",10,2,10,"00",[4,610,535]],["매+","07","03",10,2,10,"04",[1,41,237,0]],["덫+","07","03",10,2,10,"16",[1,422,475,0]],["닻+","07","03",10,2,10,"04",[1,314,332,334,0]],["텅 빈 제단","07","03",10,2,10,"26",[1,633,747,699,0]],["희생+","07","03",10,2,10,"11",[1,22,133,0]],["흉성+","07","03",10,2,10,"15",[1,188,0]],["회전+","07","03",10,2,10,"02",[1,18,404,367,75]],["회심+","07","03",10,2,10,"02",[1,43,122,0]],["환호+","07","03",10,2,10,"14",[1,66,451,0]],["환기+","07","03",10,2,10,"25",[1,37,311,0]],["화음+","07","03",10,2,10,"13",[1,71,139,0]],["화약+","07","03",10,2,10,"05",[1,171,371,0]],["화력+","07","03",10,2,10,"08",[1,60,196,0]],["호응+","07","03",10,2,10,"06",[1,72,484,0]],["헌신+","07","03",10,2,10,"27",[1,42,246,0]],["해일+","07","03",10,2,10,"12",[1,51,315,0]],["합주+","07","03",10,2,10,"13",[1,71,471,0]],["폭발+","07","03",10,2,10,"16",[1,31,255,0]],["폭격+","07","03",10,2,10,"08",[1,84,480,417,0]],["포효+","07","03",10,2,10,"01",[1,26,398,0]],["평정+","07","03",10,2,10,"03",[1,62,322,0]],["패기+","07","03",10,2,10,"01",[1,26,402,0]],["파편+","07","03",10,2,10,"09",[1,162,187,0]],["파쇄+","07","03",10,2,10,"06",[1,25,177,155,0]],["투척+","07","03",10,2,10,"16",[1,32,127,0]],["탈출+","07","03",10,2,10,"04",[1,117,157,0]],["탄력+","07","03",10,2,10,"02",[1,123,24,99,100,0]],["타락+","07","03",10,2,10,"26",[1,279,299,0]],["충돌+","07","03",10,2,10,"17",[1,30,231,0]],["축성+","07","03",10,2,10,"12",[1,176,238,0]],["축복+","07","03",10,2,10,"11",[1,49,424,423,0]],["추적+","07","03",10,2,10,"04",[1,41,348,0]],["청염+","07","03",10,2,10,"08",[1,60,333,491,0]],["천침+","07","03",10,2,10,"18",[1,258,293,0]],["천둥+","07","03",10,2,10,"25",[1,13,74,0]],["참격+","07","03",10,2,10,"01",[1,56,236,397,0]],["착취+","07","03",10,2,10,"26",[1,52,278,0]],["집행+","07","03",10,2,10,"11",[1,439,419,494,0]],["집중+","07","03",10,2,10,"06",[1,209,183,0]],["질주+","07","03",10,2,10,"18",[1,67,142,0]],["지진+","07","03",10,2,10,"27",[1,79,430,0]],["증폭+","07","03",10,2,10,"07",[1,21,193,0]],["즉흥+","07","03",10,2,10,"13",[1,54,138,394,0]],["중검+","07","03",10,2,10,"03",[1,409,421,0]],["주입+","07","03",10,2,10,"16",[1,33,289,0]],["종장+","07","03",10,2,10,"15",[1,377,121,0]],["조율+","07","03",10,2,10,"15",[1,91,326,0]],["조롱+","07","03",10,2,10,"13",[1,82,147,0]],["정화+","07","03",10,2,10,"12",[1,369,268,0]],["정열+","07","03",10,2,10,"14",[1,126,200,0]],["절제+","07","03",10,2,10,"26",[1,52,382,270,0]],["절단+","07","03",10,2,10,"02",[1,18,374,75]],["전환+","07","03",10,2,10,"14",[1,45,316,0]],["전진+","07","03",10,2,10,"17",[1,110,132,0]],["전류+","07","03",10,2,10,"05",[1,35,97,0]],["재치+","07","03",10,2,10,"13",[1,203,134,0]],["장막+","07","03",10,2,10,"25",[1,94,96,0]],["일섬+","07","03",10,2,10,"03",[1,39,306,342,0]],["인과+","07","03",10,2,10,"12",[1,51,239,362,0]],["응보+","07","03",10,2,10,"12",[1,368,243,0]],["운석+","07","03",10,2,10,"07",[1,146,0]],["우레+","07","03",10,2,10,"07",[1,260,267,285,0]],["용기+","07","03",10,2,10,"27",[1,64,305,0]],["열혈+","07","03",10,2,10,"17",[1,29,151,0]],["열풍+","07","03",10,2,10,"08",[1,27,365,0]],["열상+","07","03",10,2,10,"18",[1,137,114,181,0]],["연쇄+","07","03",10,2,10,"05",[1,170,104,0]],["역장+","07","03",10,2,10,"25",[1,16,68,0]],["업화+","07","03",10,2,10,"12",[1,175,186,0]],["억압+","07","03",10,2,10,"10",[1,242,167,0]],["약점+","07","03",10,2,10,"17",[1,30,298,282,0]],["압박+","07","03",10,2,10,"03",[1,106,228,0]],["암석+","07","03",10,2,10,"07",[1,34,272,0]],["심판+","07","03",10,2,10,"11",[1,50,307,321,0]],["심연+","07","03",10,2,10,"26",[1,277,271,0]],["승천+","07","03",10,2,10,"17",[1,410,485,0]],["순환+","07","03",10,2,10,"15",[1,449,455,0]],["수정+","07","03",10,2,10,"09",[1,47,343,0]],["속행+","07","03",10,2,10,"18",[1,20,180,0]],["속주+","07","03",10,2,10,"15",[1,70,118,0]],["속박+","07","03",10,2,10,"26",[1,281,288,0]],["성전+","07","03",10,2,10,"11",[1,22,173,0]],["섬광+","07","03",10,2,10,"25",[1,16,340,337,0]],["설원+","07","03",10,2,10,"09",[1,437,453,0]],["서약+","07","03",10,2,10,"10",[1,241,194,225,0]],["산탄+","07","03",10,2,10,"05",[1,35,252,0]],["빙하+","07","03",10,2,10,"09",[1,48,346,0]],["빙창+","07","03",10,2,10,"07",[1,425,406,0]],["빙검+","07","03",10,2,10,"09",[1,47,168,0]],["비연+","07","03",10,2,10,"06",[1,36,297,274,0]],["붕괴+","07","03",10,2,10,"01",[1,56,308,345,0]],["불씨+","07","03",10,2,10,"08",[1,84,256,291,0]],["분출+","07","03",10,2,10,"08",[1,85,185,217,0]],["분노+","07","03",10,2,10,"02",[1,44,191,150,0]],["북풍+","07","03",10,2,10,"09",[1,269,253,0]],["봉쇄+","07","03",10,2,10,"02",[1,44,335,341,0]],["변주+","07","03",10,2,10,"13",[1,55,350,0]],["벼락+","07","03",10,2,10,"25",[1,13,95,0]],["방해+","07","03",10,2,10,"05",[1,23,214,0]],["방전+","07","03",10,2,10,"25",[1,37,312,88,0]],["발화+","07","03",10,2,10,"08",[1,349,329,0]],["반전+","07","03",10,2,10,"05",[1,23,189,0]],["반격+","07","03",10,2,10,"02",[1,124,24,221,140,0]],["박애+","07","03",10,2,10,"15",[1,378,215,0]],["물결+","07","03",10,2,10,"10",[1,28,224,141,0]],["무희+","07","03",10,2,10,"03",[1,105,219,0]],["무아+","07","03",10,2,10,"13",[1,54,319,313,0]],["명예+","07","03",10,2,10,"27",[1,64,244,0]],["맹약+","07","03",10,2,10,"27",[1,79,265,0]],["맹렬+","07","03",10,2,10,"03",[1,39,101,0]],["맹공+","07","03",10,2,10,"01",[1,83,98,0]],["매혹+","07","03",10,2,10,"15",[1,90,318,0]],["등불+","07","03",10,2,10,"12",[1,325,441,0]],["돌파+","07","03",10,2,10,"27",[1,254,296,0]],["돌진+","07","03",10,2,10,"01",[1,73,392,158,0]],["돌격+","07","03",10,2,10,"01",[1,216,198,0]],["돌개+","07","03",10,2,10,"06",[1,290,304,0]],["독성+","07","03",10,2,10,"16",[1,32,749,0]],["독무+","07","03",10,2,10,"16",[1,129,130,131,0]],["도약+","07","03",10,2,10,"17",[1,111,222,0]],["도관+","07","03",10,2,10,"25",[1,93,87,89,0]],["뇌정+","07","03",10,2,10,"12",[1,324,320,0]],["내상+","07","03",10,2,10,"06",[1,25,178,0]],["날개+","07","03",10,2,10,"11",[1,164,166,125,0]],["낙화+","07","03",10,2,10,"03",[1,62,245,0]],["낙뢰+","07","03",10,2,10,"07",[1,144,195,156,0]],["나선+","07","03",10,2,10,"04",[1,414,420,0]],["나비+","07","03",10,2,10,"14",[1,45,119,226,0]],["나락+","07","03",10,2,10,"26",[1,280,292,262,0]],["기본+","07","03",10,2,10,"18",[1,259,287,275,0]],["기만+","07","03",10,2,10,"13",[1,202,120,395,0]],["급습+","07","03",10,2,10,"13",[1,55,375,0]],["극점+","07","03",10,2,10,"01",[1,336,317,344,0]],["균열+","07","03",10,2,10,"05",[1,273,283,257,0]],["구속+","07","03",10,2,10,"26",[1,450,487,0]],["교차+","07","03",10,2,10,"18",[1,67,444,0]],["광휘+","07","03",10,2,10,"12",[1,370,211,0]],["광륜+","07","03",10,2,10,"10",[1,61,327,0]],["광기+","07","03",10,2,10,"26",[1,53,261,295,0]],["관통+","07","03",10,2,10,"03",[1,78,102,0]],["공명+","07","03",10,2,10,"15",[1,379,190,0]],["고갈+","07","03",10,2,10,"27",[1,42,266,276,0]],["결의+","07","03",10,2,10,"27",[1,65,247,0]],["결속+","07","03",10,2,10,"11",[1,49,143,169,0]],["격파+","07","03",10,2,10,"17",[1,109,154,0]],["격돌+","07","03",10,2,10,"27",[1,65,330,0]],["겨울+","07","03",10,2,10,"09",[1,48,205,0]],["개화+","07","03",10,2,10,"10",[1,351,328,0]],["강화+","07","03",10,2,10,"18",[1,20,103,0]],["강격+","07","03",10,2,10,"17",[1,29,284,0]],["감전+","07","03",10,2,10,"05",[1,172,213,0]],["감쌈+","07","03",10,2,10,"10",[1,61,207,0]],["갈채+","07","03",10,2,10,"14",[1,66,204,0]],["가호+","07","03",10,2,10,"10",[1,76,488,413,0]],["대지 파괴자","07","03",10,2,10,"02",[1,559,604,715,506,0]],["회오리+","07","03",10,2,10,"18",[1,136,0]],["피바람+","07","03",10,2,10,"03",[1,107,179,0]],["폭풍우+","07","03",10,2,10,"25",[1,468,467,432,0]],["치밀함+","07","03",10,2,10,"16",[1,31,197,0]],["초음파+","07","03",10,2,10,"06",[1,36,220,149,0]],["제사장+","07","03",10,2,10,"26",[1,53,286,0]],["잿더미+","07","03",10,2,10,"08",[1,303,294,0]],["재빠른+","07","03",10,2,10,"04",[1,17,474,75]],["이중주+","07","03",10,2,10,"15",[1,376,212,0]],["오로라+","07","03",10,2,10,"09",[1,161,192,0]],["순발력+","07","03",10,2,10,"17",[1,108,153,0]],["산사태+","07","03",10,2,10,"07",[1,34,148,0]],["산뜻함+","07","03",10,2,10,"14",[1,19,235,0]],["빛줄기+","07","03",10,2,10,"11",[1,165,206,0]],["빛무리+","07","03",10,2,10,"10",[1,76,240,0]],["불기둥+","07","03",10,2,10,"08",[1,27,184,199,0]],["보름달+","07","03",10,2,10,"18",[1,135,159,210,0]],["발걸음+","07","03",10,2,10,"14",[1,46,339,0]],["무자비+","07","03",10,2,10,"02",[1,418,473,0]],["무너짐+","07","03",10,2,10,"06",[1,208,373,75]],["몰아침+","07","03",10,2,10,"04",[1,17,575,384,75]],["땅거미+","07","03",10,2,10,"16",[1,33,201,0]],["다가옴+","07","03",10,2,10,"14",[1,46,233,0]],["날렵함+","07","03",10,2,10,"04",[1,115,163,0]],["끈질김+","07","03",10,2,10,"06",[1,72,232,0]],["꿰뚫음+","07","03",10,2,10,"05",[1,440,459,0]],["깜빡임+","07","03",10,2,10,"07",[1,21,230,182,0]],["교활함+","07","03",10,2,10,"16",[1,128,355,0]],["광전사+","07","03",10,2,10,"02",[1,43,338,0]],["고드름+","07","03",10,2,10,"09",[1,160,223,0]],["고동침+","07","03",10,2,10,"10",[1,28,383,0]],["검투사+","07","03",10,2,10,"01",[1,73,486,0]],["간결함+","07","03",10,2,10,"14",[1,19,234,0]],["가벼운 몸놀림","07","03",10,2,10,"14",[1,560,743,0]],["빛나는 손길","07","03",10,2,10,"11",[1,605,606,628,0]],["끝없는 공세","07","03",10,2,10,"27",[1,556,660,718,0]],["불타는 별","07","03",10,2,10,"08",[1,85,768,720,0]],["무한한 힘","07","03",10,2,10,"25",[1,680,558,0]],["치명적인+","07","03",10,2,10,"04",[1,116,218,0]],["수레바퀴+","07","03",10,2,10,"11",[1,50,229,0]],["서리가시+","07","03",10,2,10,"07",[1,145,174,0]],["얼어붙은 바람","07","03",10,2,10,"09",[1,597,549,0]],["일도양단","07","03",10,2,10,"03",[1,78,770,0]],["환희","07","03",10,2,10,"13",[1,82,662,627,0]],["투혼","07","03",10,2,10,"17",[1,507,679,0]],["찰나","07","03",10,2,10,"16",[1,562,744,641,0]],["종말","07","03",10,2,10,"07",[1,569,698,0]],["절정","07","03",10,2,10,"15",[1,331,700,767,0]],["잔상","07","03",10,2,10,"04",[1,548,708,0]],["유도","07","03",10,2,10,"06",[1,655,745,626,0]],["영광","07","03",10,2,10,"10",[1,769,600,0]],["염원","07","03",10,2,10,"12",[1,323,629,0]],["맹위","07","03",10,2,10,"01",[1,83,681,748,0]],["고압","07","03",10,2,10,"05",[1,607,746,0]],["강습","07","03",10,2,10,"18",[1,566,661,0]],["백금 천칭","07","04",10,2,10,"00",[1,616,552,565]],["영원한 밤","07","04",10,2,10,"00",[1,540]],["빛바랜 별","07","04",10,2,10,"00",[1,671,574]],["위대함","07","04",10,2,10,"00",[1,405,579]],["고결함","07","04",10,2,10,"00",[1,613,581]],["해방","07","04",10,2,10,"00",[1,457,580]],["태초","07","04",10,2,10,"00",[1,447,583]],["침묵","07","04",10,2,10,"00",[1,672,586]],["초월","07","04",10,2,10,"00",[1,723,731,495]],["두 갈래 뿔","05","01",10,2,10,"00",[14,112,551,615]],["햇살+","05","01",10,2,10,"00",[14,521]],["암운+","05","01",10,2,10,"00",[14,354,706]],["부패+","05","01",10,2,10,"00",[14,358,695,514]],["광채+","05","01",10,2,10,"00",[14,385,707]],["계시+","05","01",10,2,10,"00",[14,533]],["환영 까마귀","05","01",10,2,10,"00",[9,818,1181,1125,407]],["핏빛 사냥개","05","01",10,2,10,"00",[9,962,1396,1393]],["오랜 광기","05","01",10,2,10,"00",[14,667,697]],["바위 칼날","05","01",10,2,10,"00",[14,541]],["무명 기사","05","01",10,2,10,"00",[9,1274,1049]],["망령 군마","05","01",10,2,10,"00",[9,1180,969,730,407]],["급속 성장","05","01",10,2,10,"00",[9,113,1306,997]],["유령 용","05","01",10,2,10,"00",[9,1139,1403,1381,407]],["대군주+","05","01",10,2,10,"00",[14,360,543,112]],["비틀린 송곳니","05","01",10,2,10,"00",[9,1262,860,1395]],["창백한 기수","05","01",10,2,10,"00",[14,547,523]],["억눌린 충동","05","01",10,2,10,"00",[14,534,381]],["무거운 일격","05","01",10,2,10,"00",[9,1175,910,1394]],["돌비늘 독사","05","01",10,2,10,"00",[9,819,917,1433]],["눈부신 잔영","05","01",10,2,10,"00",[14,617]],["그림자 거미","05","01",10,2,10,"00",[9,354,913]],["고독한 늑대","05","01",10,2,10,"00",[9,1266,1217]],["거대한 분노","05","01",10,2,10,"00",[14,668,504]],["타오르는 영광","05","01",10,2,10,"00",[14,532,685,546]],["추적자","05","01",10,2,10,"00",[14,505,609]],["부식","05","01",10,2,10,"00",[9,1177,914,1037]],["날 선 적의","05","02",10,2,10,"00",[7,539,381]],["금 간 봉인","05","02",10,2,10,"00",[7,57,737,58,59]],["첫 번째 서약","05","02",10,2,10,"00",[7,251,582]],["네 갈래 창","05","02",10,2,10,"00",[4,526,1155]],["숲 길잡이","05","02",10,2,10,"00",[7,653,509]],["뼈 인장","05","02",10,2,10,"00",[7,634,77]],["두 영웅","05","02",10,2,10,"00",[7,564,669,516,755,496]],["돌 심장","05","02",10,2,10,"00",[7,12,647]],["폭염+","05","02",10,2,10,"00",[7,465,684]],["열의+","05","02",10,2,10,"00",[7,387,511]],["빛살+","05","02",10,2,10,"00",[7,675,571]],["복수+","05","02",10,2,10,"00",[7,466,652]],["맹세+","05","02",10,2,10,"00",[7,310,711]],["공세+","05","02",10,2,10,"00",[7,614]],["비늘 덮인 현자","05","02",10,2,10,"00",[7,630,721,761]],["가시 돋친 수의","05","02",10,2,10,"00",[4,92,1408,1407]],["깃털 달린 뱀","05","02",10,2,10,"00",[4,799,798]],["불을 머금은 망치","05","02",10,2,10,"00",[4,1182,1154,1164]],["영혼 약탈자","05","02",10,2,10,"00",[4,665,790,1184]],["괴수 사냥꾼","05","02",10,2,10,"00",[4,816,1290,813,1009,774]],["황혼 숨결","05","02",10,2,10,"00",[7,642,515]],["황동 날개","05","02",10,2,10,"00",[7,12,544,648]],["하얀 폭군","05","02",10,2,10,"00",[4,1140,1204,1326,1035]],["잿빛 장막","05","02",10,2,10,"00",[7,57,735,58,59]],["잊힌 맹약","05","02",10,2,10,"00",[7,251,584]],["은빛 찬가","05","02",10,2,10,"00",[7,537,702]],["용암 비늘","05","02",10,2,10,"00",[7,12,356,644]],["오팔 성배","05","02",10,2,10,"00",[7,524,598,719]],["오목 거울","05","02",10,2,10,"00",[4,462,1241,408]],["얼음 발톱","05","02",10,2,10,"00",[7,12,380,649,77]],["순은 거울","05","02",10,2,10,"00",[4,462,1242,408]],["볼록 거울","05","02",10,2,10,"00",[4,462,1243,408]],["번개 숨결","05","02",10,2,10,"00",[7,12,646]],["무리 군주","05","02",10,2,10,"00",[4,463,1112,1346]],["녹슨 방패","05","02",10,2,10,"00",[7,463,347,393]],["공성 전차","05","02",10,2,10,"00",[4,1402,1292,864,773]],["강철 갑각","05","02",10,2,10,"00",[4,666,1187,1186]],["잠든 땅","05","02",10,2,10,"00",[7,578,640]],["끓는 피","05","02",10,2,10,"00",[7,621,651]],["정복자+","05","02",10,2,10,"00",[7,538,472]],["바다뱀+","05","02",10,2,10,"00",[7,536,709]],["기본기+","05","02",10,2,10,"00",[7,385]],["잠들지 않는 불","05","02",10,2,10,"00",[7,12,380,650,77]],["흐릿한 형상","05","02",10,2,10,"00",[7,57,734,58,59]],["스치는 가을","05","02",10,2,10,"00",[4,1237,784,1191]],["삼키는 모래","05","02",10,2,10,"00",[7,639,733]],["부서진 왕관","05","02",10,2,10,"00",[7,696,568]],["무한한 탐욕","05","02",10,2,10,"00",[7,625,657]],["무너진 경계","05","02",10,2,10,"00",[7,57,736,58,59]],["마지막 겨울","05","02",10,2,10,"00",[4,1238,785,1192]],["눈부신 파멸","05","02",10,2,10,"00",[4,530,1069,1071,433]],["날뛰는 불꽃","05","02",10,2,10,"00",[4,310,1304,1084,1203,1085]],["금지된 계약","05","02",10,2,10,"00",[4,1138,1007]],["거두는 손길","05","02",10,2,10,"00",[7,687,654]],["무덤지기+","05","02",10,2,10,"00",[7,522]],["스며드는 그림자","05","02",10,2,10,"00",[4,57,1411,58,59]],["죄어오는 한기","05","02",10,2,10,"00",[4,57,1413,58,59]],["교차하는 사슬","05","02",10,2,10,"00",[7,251,585]],["불완전한 끝","05","02",10,2,10,"00",[4,530,1068,1072,433]],["작열하는","05","02",10,2,10,"00",[7,510]],["봉인술사","05","02",10,2,10,"00",[7,738,739]],["별바라기","05","02",10,2,10,"00",[7,12,356,645]],["등대지기","05","02",10,2,10,"00",[7,386,573]],["기사단장","05","02",10,2,10,"00",[7,673,701]],["칼바람","05","02",10,2,10,"00",[7,594,593]],["쐐기돌","05","02",10,2,10,"00",[7,677,599]],["신기루","05","02",10,2,10,"00",[7,502,694]],["수호자","05","02",10,2,10,"00",[7,412,359,360]],["소환사","05","02",10,2,10,"00",[4,359,1115]],["선봉장","05","02",10,2,10,"00",[4,1263,1090,1318,800]],["산울림","05","02",10,2,10,"00",[4,1264,1095]],["무게추","05","02",10,2,10,"00",[4,1273,930]],["명사수","05","02",10,2,10,"00",[4,665,1293,1205,772]],["그믐달","05","02",10,2,10,"00",[7,92,590]],["계승자","05","02",10,2,10,"00",[7,664,620]],["혜성","05","02",10,2,10,"00",[4,975,1307,1447,1448,434]],["폭식","05","02",10,2,10,"00",[4,676,1252]],["전령","05","02",10,2,10,"00",[4,518,1214,1116]],["이면","05","02",10,2,10,"00",[4,1245,1244]],["위엄","05","02",10,2,10,"00",[7,682]],["역린","05","02",10,2,10,"00",[4,12,1284,1188]],["여름","05","02",10,2,10,"00",[4,1240,786,1194]],["악의","05","02",10,2,10,"00",[4,387,1034]],["악몽","05","02",10,2,10,"00",[7,693,619,692]],["아귀","05","02",10,2,10,"00",[7,570,520]],["신성","05","02",10,2,10,"00",[4,985,922,1146,1147,434]],["승전","05","02",10,2,10,"00",[7,674,703]],["성운","05","02",10,2,10,"00",[4,939,1305,1113,1114,434]],["섭정","05","02",10,2,10,"00",[4,1247]],["서광","05","02",10,2,10,"00",[7,113,595]],["사멸","05","02",10,2,10,"00",[4,529,1067,1070,433]],["긍지","05","02",10,2,10,"00",[7,683,513]],["괴력","05","02",10,2,10,"00",[4,967,1258]],["공허","05","02",10,2,10,"00",[7,610,535]],["검호","05","02",10,2,10,"00",[4,529,1291,1397,771]],["매+","05","03",10,2,10,"04",[2,41,237,0]],["덫+","05","03",10,2,10,"16",[2,422,475,0]],["닻+","05","03",10,2,10,"04",[2,314,332,334,0]],["텅 빈 제단","05","03",10,2,10,"26",[2,633,747,699,0]],["희생+","05","03",10,2,10,"11",[2,22,133,0]],["흉성+","05","03",10,2,10,"15",[2,188,0]],["회전+","05","03",10,2,10,"02",[2,18,404,367,75]],["회심+","05","03",10,2,10,"02",[2,43,122,0]],["환호+","05","03",10,2,10,"14",[2,66,451,0]],["환기+","05","03",10,2,10,"25",[2,37,311,0]],["화음+","05","03",10,2,10,"13",[2,71,139,0]],["화약+","05","03",10,2,10,"05",[2,171,371,0]],["화력+","05","03",10,2,10,"08",[2,60,196,0]],["호응+","05","03",10,2,10,"06",[2,72,484,0]],["헌신+","05","03",10,2,10,"27",[2,42,246,0]],["해일+","05","03",10,2,10,"12",[2,51,315,0]],["합주+","05","03",10,2,10,"13",[2,71,471,0]],["폭발+","05","03",10,2,10,"16",[2,31,255,0]],["폭격+","05","03",10,2,10,"08",[2,84,480,417,0]],["포효+","05","03",10,2,10,"01",[2,26,398,0]],["평정+","05","03",10,2,10,"03",[2,62,322,0]],["패기+","05","03",10,2,10,"01",[2,26,402,0]],["파편+","05","03",10,2,10,"09",[2,162,187,0]],["파쇄+","05","03",10,2,10,"06",[2,25,177,155,0]],["투척+","05","03",10,2,10,"16",[2,32,127,0]],["탈출+","05","03",10,2,10,"04",[2,117,157,0]],["탄력+","05","03",10,2,10,"02",[2,123,24,99,100,0]],["타락+","05","03",10,2,10,"26",[2,279,299,0]],["충돌+","05","03",10,2,10,"17",[2,30,231,0]],["축성+","05","03",10,2,10,"12",[2,176,238,0]],["축복+","05","03",10,2,10,"11",[2,49,424,423,0]],["추적+","05","03",10,2,10,"04",[2,41,348,0]],["청염+","05","03",10,2,10,"08",[2,60,333,491,0]],["천침+","05","03",10,2,10,"18",[2,258,293,0]],["천둥+","05","03",10,2,10,"25",[2,13,74,0]],["참격+","05","03",10,2,10,"01",[2,56,236,397,0]],["착취+","05","03",10,2,10,"26",[2,52,278,0]],["집행+","05","03",10,2,10,"11",[2,439,419,494,0]],["집중+","05","03",10,2,10,"06",[2,209,183,0]],["질주+","05","03",10,2,10,"18",[2,67,142,0]],["지진+","05","03",10,2,10,"27",[2,79,430,0]],["증폭+","05","03",10,2,10,"07",[2,21,193,0]],["즉흥+","05","03",10,2,10,"13",[2,54,138,394,0]],["중검+","05","03",10,2,10,"03",[2,409,421,0]],["주입+","05","03",10,2,10,"16",[2,33,289,0]],["종장+","05","03",10,2,10,"15",[2,377,121,0]],["조율+","05","03",10,2,10,"15",[2,91,326,0]],["조롱+","05","03",10,2,10,"13",[2,82,147,0]],["정화+","05","03",10,2,10,"12",[2,369,268,0]],["정열+","05","03",10,2,10,"14",[2,126,200,0]],["절제+","05","03",10,2,10,"26",[2,52,382,270,0]],["절단+","05","03",10,2,10,"02",[2,18,374,75]],["전환+","05","03",10,2,10,"14",[2,45,316,0]],["전진+","05","03",10,2,10,"17",[2,110,132,0]],["전류+","05","03",10,2,10,"05",[2,35,97,0]],["재치+","05","03",10,2,10,"13",[2,203,134,0]],["장막+","05","03",10,2,10,"25",[2,94,96,0]],["일섬+","05","03",10,2,10,"03",[2,39,306,342,0]],["인과+","05","03",10,2,10,"12",[2,51,239,362,0]],["응보+","05","03",10,2,10,"12",[2,368,243,0]],["운석+","05","03",10,2,10,"07",[2,146,0]],["우레+","05","03",10,2,10,"07",[2,260,267,285,0]],["용기+","05","03",10,2,10,"27",[2,64,305,0]],["열혈+","05","03",10,2,10,"17",[2,29,151,0]],["열풍+","05","03",10,2,10,"08",[2,27,365,0]],["열상+","05","03",10,2,10,"18",[2,137,114,181,0]],["연쇄+","05","03",10,2,10,"05",[2,170,104,0]],["역장+","05","03",10,2,10,"25",[2,16,68,0]],["업화+","05","03",10,2,10,"12",[2,175,186,0]],["억압+","05","03",10,2,10,"10",[2,242,167,0]],["약점+","05","03",10,2,10,"17",[2,30,298,282,0]],["압박+","05","03",10,2,10,"03",[2,106,228,0]],["암석+","05","03",10,2,10,"07",[2,34,272,0]],["심판+","05","03",10,2,10,"11",[2,50,307,321,0]],["심연+","05","03",10,2,10,"26",[2,277,271,0]],["승천+","05","03",10,2,10,"17",[2,410,485,0]],["순환+","05","03",10,2,10,"15",[2,449,455,0]],["수정+","05","03",10,2,10,"09",[2,47,343,0]],["속행+","05","03",10,2,10,"18",[2,20,180,0]],["속주+","05","03",10,2,10,"15",[2,70,118,0]],["속박+","05","03",10,2,10,"26",[2,281,288,0]],["성전+","05","03",10,2,10,"11",[2,22,173,0]],["섬광+","05","03",10,2,10,"25",[2,16,340,337,0]],["설원+","05","03",10,2,10,"09",[2,437,453,0]],["서약+","05","03",10,2,10,"10",[2,241,194,225,0]],["산탄+","05","03",10,2,10,"05",[2,35,252,0]],["빙하+","05","03",10,2,10,"09",[2,48,346,0]],["빙창+","05","03",10,2,10,"07",[2,425,406,0]],["빙검+","05","03",10,2,10,"09",[2,47,168,0]],["비연+","05","03",10,2,10,"06",[2,36,297,274,0]],["붕괴+","05","03",10,2,10,"01",[2,56,308,345,0]],["불씨+","05","03",10,2,10,"08",[2,84,256,291,0]],["분출+","05","03",10,2,10,"08",[2,85,185,217,0]],["분노+","05","03",10,2,10,"02",[2,44,191,150,0]],["북풍+","05","03",10,2,10,"09",[2,269,253,0]],["봉쇄+","05","03",10,2,10,"02",[2,44,335,341,0]],["변주+","05","03",10,2,10,"13",[2,55,350,0]],["벼락+","05","03",10,2,10,"25",[2,13,95,0]],["방해+","05","03",10,2,10,"05",[2,23,214,0]],["방전+","05","03",10,2,10,"25",[2,37,312,88,0]],["발화+","05","03",10,2,10,"08",[2,349,329,0]],["반전+","05","03",10,2,10,"05",[2,23,189,0]],["반격+","05","03",10,2,10,"02",[2,124,24,221,140,0]],["박애+","05","03",10,2,10,"15",[2,378,215,0]],["물결+","05","03",10,2,10,"10",[2,28,224,141,0]],["무희+","05","03",10,2,10,"03",[2,105,219,0]],["무아+","05","03",10,2,10,"13",[2,54,319,313,0]],["명예+","05","03",10,2,10,"27",[2,64,244,0]],["맹약+","05","03",10,2,10,"27",[2,79,265,0]],["맹렬+","05","03",10,2,10,"03",[2,39,101,0]],["맹공+","05","03",10,2,10,"01",[2,83,98,0]],["매혹+","05","03",10,2,10,"15",[2,90,318,0]],["등불+","05","03",10,2,10,"12",[2,325,441,0]],["돌파+","05","03",10,2,10,"27",[2,254,296,0]],["돌진+","05","03",10,2,10,"01",[2,73,392,158,0]],["돌격+","05","03",10,2,10,"01",[2,216,198,0]],["돌개+","05","03",10,2,10,"06",[2,290,304,0]],["독성+","05","03",10,2,10,"16",[2,32,749,0]],["독무+","05","03",10,2,10,"16",[2,129,130,131,0]],["도약+","05","03",10,2,10,"17",[2,111,222,0]],["도관+","05","03",10,2,10,"25",[2,93,87,89,0]],["뇌정+","05","03",10,2,10,"12",[2,324,320,0]],["내상+","05","03",10,2,10,"06",[2,25,178,0]],["날개+","05","03",10,2,10,"11",[2,164,166,125,0]],["낙화+","05","03",10,2,10,"03",[2,62,245,0]],["낙뢰+","05","03",10,2,10,"07",[2,144,195,156,0]],["나선+","05","03",10,2,10,"04",[2,414,420,0]],["나비+","05","03",10,2,10,"14",[2,45,119,226,0]],["나락+","05","03",10,2,10,"26",[2,280,292,262,0]],["기본+","05","03",10,2,10,"18",[2,259,287,275,0]],["기만+","05","03",10,2,10,"13",[2,202,120,395,0]],["급습+","05","03",10,2,10,"13",[2,55,375,0]],["극점+","05","03",10,2,10,"01",[2,336,317,344,0]],["균열+","05","03",10,2,10,"05",[2,273,283,257,0]],["구속+","05","03",10,2,10,"26",[2,450,487,0]],["교차+","05","03",10,2,10,"18",[2,67,444,0]],["광휘+","05","03",10,2,10,"12",[2,370,211,0]],["광륜+","05","03",10,2,10,"10",[2,61,327,0]],["광기+","05","03",10,2,10,"26",[2,53,261,295,0]],["관통+","05","03",10,2,10,"03",[2,78,102,0]],["공명+","05","03",10,2,10,"15",[2,379,190,0]],["고갈+","05","03",10,2,10,"27",[2,42,266,276,0]],["결의+","05","03",10,2,10,"27",[2,65,247,0]],["결속+","05","03",10,2,10,"11",[2,49,143,169,0]],["격파+","05","03",10,2,10,"17",[2,109,154,0]],["격돌+","05","03",10,2,10,"27",[2,65,330,0]],["겨울+","05","03",10,2,10,"09",[2,48,205,0]],["개화+","05","03",10,2,10,"10",[2,351,328,0]],["강화+","05","03",10,2,10,"18",[2,20,103,0]],["강격+","05","03",10,2,10,"17",[2,29,284,0]],["감전+","05","03",10,2,10,"05",[2,172,213,0]],["감쌈+","05","03",10,2,10,"10",[2,61,207,0]],["갈채+","05","03",10,2,10,"14",[2,66,204,0]],["가호+","05","03",10,2,10,"10",[2,76,488,413,0]],["대지 파괴자","05","03",10,2,10,"02",[2,559,604,715,506,0]],["회오리+","05","03",10,2,10,"18",[2,136,0]],["피바람+","05","03",10,2,10,"03",[2,107,179,0]],["폭풍우+","05","03",10,2,10,"25",[2,468,467,432,0]],["치밀함+","05","03",10,2,10,"16",[2,31,197,0]],["초음파+","05","03",10,2,10,"06",[2,36,220,149,0]],["제사장+","05","03",10,2,10,"26",[2,53,286,0]],["잿더미+","05","03",10,2,10,"08",[2,303,294,0]],["재빠른+","05","03",10,2,10,"04",[2,17,474,75]],["이중주+","05","03",10,2,10,"15",[2,376,212,0]],["오로라+","05","03",10,2,10,"09",[2,161,192,0]],["순발력+","05","03",10,2,10,"17",[2,108,153,0]],["산사태+","05","03",10,2,10,"07",[2,34,148,0]],["산뜻함+","05","03",10,2,10,"14",[2,19,235,0]],["빛줄기+","05","03",10,2,10,"11",[2,165,206,0]],["빛무리+","05","03",10,2,10,"10",[2,76,240,0]],["불기둥+","05","03",10,2,10,"08",[2,27,184,199,0]],["보름달+","05","03",10,2,10,"18",[2,135,159,210,0]],["발걸음+","05","03",10,2,10,"14",[2,46,339,0]],["무자비+","05","03",10,2,10,"02",[2,418,473,0]],["무너짐+","05","03",10,2,10,"06",[2,208,373,75]],["몰아침+","05","03",10,2,10,"04",[2,17,575,384,75]],["땅거미+","05","03",10,2,10,"16",[2,33,201,0]],["다가옴+","05","03",10,2,10,"14",[2,46,233,0]],["날렵함+","05","03",10,2,10,"04",[2,115,163,0]],["끈질김+","05","03",10,2,10,"06",[2,72,232,0]],["꿰뚫음+","05","03",10,2,10,"05",[2,440,459,0]],["깜빡임+","05","03",10,2,10,"07",[2,21,230,182,0]],["교활함+","05","03",10,2,10,"16",[2,128,355,0]],["광전사+","05","03",10,2,10,"02",[2,43,338,0]],["고드름+","05","03",10,2,10,"09",[2,160,223,0]],["고동침+","05","03",10,2,10,"10",[2,28,383,0]],["검투사+","05","03",10,2,10,"01",[2,73,486,0]],["간결함+","05","03",10,2,10,"14",[2,19,234,0]],["가벼운 몸놀림","05","03",10,2,10,"14",[2,560,743,0]],["빛나는 손길","05","03",10,2,10,"11",[2,605,606,628,0]],["끝없는 공세","05","03",10,2,10,"27",[2,556,660,718,0]],["불타는 별","05","03",10,2,10,"08",[2,85,768,720,0]],["무한한 힘","05","03",10,2,10,"25",[2,680,558,0]],["치명적인+","05","03",10,2,10,"04",[2,116,218,0]],["수레바퀴+","05","03",10,2,10,"11",[2,50,229,0]],["서리가시+","05","03",10,2,10,"07",[2,145,174,0]],["얼어붙은 바람","05","03",10,2,10,"09",[2,597,549,0]],["일도양단","05","03",10,2,10,"03",[2,78,770,0]],["환희","05","03",10,2,10,"13",[2,82,662,627,0]],["투혼","05","03",10,2,10,"17",[2,507,679,0]],["찰나","05","03",10,2,10,"16",[2,562,744,641,0]],["종말","05","03",10,2,10,"07",[2,569,698,0]],["절정","05","03",10,2,10,"15",[2,331,700,767,0]],["잔상","05","03",10,2,10,"04",[2,548,708,0]],["유도","05","03",10,2,10,"06",[2,655,745,626,0]],["영광","05","03",10,2,10,"10",[2,769,600,0]],["염원","05","03",10,2,10,"12",[2,323,629,0]],["맹위","05","03",10,2,10,"01",[2,83,681,748,0]],["고압","05","03",10,2,10,"05",[2,607,746,0]],["강습","05","03",10,2,10,"18",[2,566,661,0]],["다섯 번째 계절","05","04",10,2,10,"00",[1,730,1096,1097,1246]],["백금 천칭","05","04",10,2,10,"00",[2,616,552,565]],["순수한 어둠","05","04",10,2,10,"00",[1,92,1158]],["영원한 밤","05","04",10,2,10,"00",[2,540]],["빛바랜 별","05","04",10,2,10,"00",[2,671,574]],["결의에 찬","05","04",10,2,10,"00",[1,961,994]],["변덕스러운","05","04",10,2,10,"00",[1,908,1121]],["축복받은","05","04",10,2,10,"00",[1,971,1215,1216]],["흉포한","05","04",10,2,10,"00",[1,1261,1127]],["찬란한","05","04",10,2,10,"00",[1,92,1091,1185]],["위대함","05","04",10,2,10,"00",[2,405,579]],["원정대","05","04",10,2,10,"00",[2,966]],["과격한","05","04",10,2,10,"00",[1,1400,921,1434,826]],["고결함","05","04",10,2,10,"00",[2,613,581]],["간교한","05","04",10,2,10,"00",[1,1137,1046]],["해방","05","04",10,2,10,"00",[2,457,580]],["태초","05","04",10,2,10,"00",[2,447,583]],["침묵","05","04",10,2,10,"00",[2,672,586]],["초월","05","04",10,2,10,"00",[2,723,731,495]],["투지","01","01",1,0,1,"00",[624]],["신속","01","01",1,0,1,"00",[603]],["기회","01","01",1,0,1,"00",[926,726]],["기교","01","01",1,0,1,"00",[591]],["철벽","01","02",1,0,1,"00",[753]],["재생","01","02",1,0,1,"00",[1062,765]],["민첩","01","02",1,0,1,"00",[1013]],["초심자","01","03",1,0,1,"00",[1083,388,403,352,1236]],["타격","01","03",1,0,1,"00",[624]],["지속","01","03",1,0,1,"00",[716,726]],["연속","01","03",1,0,1,"00",[603]],["빠른","01","03",1,0,1,"00",[591]],["가벼운","01","04",1,0,1,"00",[716,765]],["거센","01","04",1,0,1,"00",[753]],["치명","01","01",0,0,0,"00",[924,724]],["충격","01","01",0,0,0,"00",[622]],["가속","01","01",0,0,0,"00",[601]],["회피","01","02",0,0,0,"00",[1010]],["회복","01","02",0,0,0,"00",[1063,762]],["방어","01","02",0,0,0,"00",[750]],["탐험가","01","03",0,0,0,"00",[717,724]],["방랑자","01","03",0,0,0,"00",[622]],["모험가","01","03",0,0,0,"00",[601]],["쾌속","01","04",0,0,0,"00",[750]],["체력","01","04",0,0,0,"00",[717,762]]];
  var built = null;
  function build() {
    if (built) return built;
    var out = [];
    for (var i = 0; i < RUNE_ROWS.length; i++) {
      var row = RUNE_ROWS[i];
      var ids = row[7], lines = [];
      for (var j = 0; j < ids.length; j++) lines.push(LINE_DICT[ids[j]]);
      out.push({
        name: row[0], description: lines.join("<br>"), grade: row[1], category: row[2],
        stars_value: row[3], season: row[4], tier: row[5], klass: row[6]
      });
    }
    built = out;
    return built;
  }
  return { count: RUNE_ROWS.length, build: build };
})();


GoombaBot.provider = GoombaBot.provider || {};

// ---- 서비스 (API 조회 - 각 함수를 GoombaBot.provider에 붙인다) ----
(function () {
  var E = GoombaBotConfig.endpoints;
  var toArray = GoombaBot.http.toArray;
  var extractField = GoombaBot.http.extractField;
  var fetchCached = GoombaBot.http.fetchCached;

  // ---- 룬 ----
  // ⚠️ 실기기 !진단 1에서 /runes가 timeout으로 실패 확인됨(JSON 파싱 문제 아님) - 데이터가
  // 많아서 응답이 오래 걸리는 것으로 보고 처음부터 넉넉한 타임아웃을 준다.
  //
  // ⚠️ 응답속도 개선 - 모든 도감 데이터에 memoize(메모리 TTL 캐시)를 적용한다. 봇이
  // 켜져있는 동안(같은 실행 세션)에는 디스크 캐시조차 다시 안 읽고 그 자리에서 바로
  // 반환한다 - 검색이 몇 번이든 실질적으로 최초 1회만 로딩한다.
  var memoize = GoombaBot.http.memoize;
  var TTL = GoombaBotConfig.cacheTtlMs.default;

  // ⚠️ 2026-12-30-s3-v2.1 - 시즌3 룬 2,148건 내장 폴백 + 새 캐시 키(runes_v3)
  // - API가 200 OK로 최신 건수(2,148건 안팎)를 주면 그걸 우선 사용
  // - 403/오류/구버전(1,764건)처럼 건수가 현저히 적으면 자동으로 내장 최신본(2,148건, 맹위 포함)을 반환
  // - 예전 "runes" 캐시(1,764건)는 디스크에 남아 있어도 읽지 않는다
  var RUNES_CACHE_KEY = "runes_v3";
  var RUNES_MIN_LATEST = EMBEDDED_RUNES_S3.count - 100; // 2,048건 미만이면 구버전/불완전 응답으로 판단
  var runeSourceInfo = { source: "none", count: 0, checkedAt: 0 };
  function isLatestRuneSet(arr) {
    return Object.prototype.toString.call(arr) === "[object Array]" && arr.length >= RUNES_MIN_LATEST;
  }
  function getRunes() {
    return getRunesMemo();
  }
  var getRunesMemo = memoize(function () {
    var cached = GoombaBot.storage.read(RUNES_CACHE_KEY, TTL);
    if (isLatestRuneSet(cached)) {
      runeSourceInfo = { source: "cache", count: cached.length, checkedAt: Date.now() };
      return cached;
    }
    try {
      var json = GoombaBot.http.getJson(E.runes, { timeout: 20000 });
      var arr = toArray(json, null);
      if (isLatestRuneSet(arr)) {
        GoombaBot.storage.write(RUNES_CACHE_KEY, arr);
        runeSourceInfo = { source: "live", count: arr.length, checkedAt: Date.now() };
        return arr;
      }
      GoombaBot.log("[GoombaBot] 룬 응답 " + arr.length + "건(최신 2,148건보다 적음) - 내장 최신본 사용");
    } catch (e) {
      GoombaBot.log("[GoombaBot] 룬 API 실패 - 내장 최신본 사용: " + e);
    }
    var stale = GoombaBot.storage.readStale(RUNES_CACHE_KEY);
    if (isLatestRuneSet(stale)) {
      runeSourceInfo = { source: "cache-stale", count: stale.length, checkedAt: Date.now() };
      return stale;
    }
    var embedded = EMBEDDED_RUNES_S3.build();
    runeSourceInfo = { source: "embedded", count: embedded.length, checkedAt: Date.now() };
    return embedded;
  }, TTL);
  function searchRunes(keyword) { return GoombaBot.search.fuzzyFilter(getRunes(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  var getRuneUsage = memoize(function () {
    // TODO: usage-batch 응답의 정확한 형태(룬 이름별 사용률 매핑인지, 배열인지)를 실제로
    // 확인 후 이 함수를 다듬어주세요. 지금은 배열/객체 둘 다 최대한 방어적으로 처리합니다.
    var cacheKey = "rune_usage";
    var cached = GoombaBot.storage.read(cacheKey, TTL);
    if (cached) return cached;
    try {
      var json = GoombaBot.http.getJson(E.runeUsage);
      GoombaBot.storage.write(cacheKey, json);
      return json;
    } catch (e) {
      GoombaBot.log("룬 사용률 조회 실패: " + e);
      return GoombaBot.storage.readStale(cacheKey) || null;
    }
  }, TTL);

  function findUsageFor(runeName) {
    var usage = getRuneUsage();
    if (!usage) return null;
    // 흔한 형태 후보: { "화염": 12.3 } 같은 맵, 또는 [{name, usageRate}] 배열
    if (usage[runeName] !== undefined) return usage[runeName];
    var arr = toArray(usage);
    for (var i = 0; i < arr.length; i++) {
      if (String(extractField(arr[i], ["name", "runeName"])) === runeName) {
        return extractField(arr[i], ["usageRate", "usage", "rate", "percentage"]);
      }
    }
    return null;
  }

  // ---- 룬워드 ----
  // ⚠️ 실기기 !진단 2 결과 확인됨: 응답 최상위가 {version, seasons, words, total}인데
  // seasons가 배열이라 먼저 잡혀서 룬워드 도감이 "총 2개 / null / null"로 나오던 원인.
  // words를 명시적으로 우선 사용하도록 고침. 캐시키도 rune_words_v2로 바꿔서, 기존에
  // seasons로 잘못 캐싱된 값이 TTL 남아있어도 이번 배포 후 무조건 새로 받아오게 한다.
  var getRuneWords = memoize(function () {
    return fetchCached("rune_words_v2", TTL, E.runeWords, "words");
  }, TTL);
  function searchRuneWords(keyword) { return GoombaBot.search.fuzzyFilter(getRuneWords(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  /**
   * ⚠️ 성능개선 - "이 룬을 쓰는 룬워드"를 찾을 때 매번 룬워드 전체(198건 등)를
   * 순회하던 것을, "룬 이름 -> 룬워드 목록" Map을 한 번만 만들어서 캐시해두고
   * 검색 시엔 인덱스[룬이름]로 O(1)에 바로 찾도록 바꾼다. getRuneWords()와 같은
   * TTL로 memoize해서, 룬워드 데이터가 갱신될 때만 다시 만든다.
   */
  var getRuneWordIndex = memoize(function () {
    var words = getRuneWords();
    var index = {};
    for (var w = 0; w < words.length; w++) {
      var req = extractField(words[w], ["requiredRunes", "required_runes"]);
      if (!req || !req.length) continue;
      for (var r = 0; r < req.length; r++) {
        var it = req[r];
        var runeName = (it && typeof it === "object") ? String(extractField(it, ["name", "title"])) : String(it);
        if (!index[runeName]) index[runeName] = [];
        index[runeName].push(words[w]);
      }
    }
    return index;
  }, TTL);

  // ---- 인챈트 ----
  var getEnchants = memoize(function () { return fetchCached("enchants", TTL, E.enchants); }, TTL);
  function searchEnchants(keyword) { return GoombaBot.search.fuzzyFilter(getEnchants(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  // ---- 아티팩트 ----
  var getArtifacts = memoize(function () { return fetchCached("artifacts", TTL, E.artifacts); }, TTL);
  function searchArtifacts(keyword) { return GoombaBot.search.fuzzyFilter(getArtifacts(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  // ---- 칭호 ----
  var getTitles = memoize(function () { return fetchCached("titles", TTL, E.titles); }, TTL);
  function searchTitles(keyword) { return GoombaBot.search.fuzzyFilter(getTitles(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  // ---- 아이템 ----
  var getItems = memoize(function () { return fetchCached("items", TTL, E.items); }, TTL);
  function searchItems(keyword) { return GoombaBot.search.fuzzyFilter(getItems(), keyword, function (r) { return String(extractField(r, ["name", "title"])); }); }

  GoombaBot.provider.getRunes = getRunes;
  GoombaBot.provider.runeSourceInfo = function () { return runeSourceInfo; };
  GoombaBot.provider.EMBEDDED_RUNES_S3 = EMBEDDED_RUNES_S3;
  GoombaBot.provider.searchRunes = searchRunes;
  GoombaBot.provider.findUsageFor = findUsageFor;
  GoombaBot.provider.getRuneWords = getRuneWords;
  GoombaBot.provider.getRuneWordIndex = getRuneWordIndex;
  GoombaBot.provider.searchRuneWords = searchRuneWords;
  GoombaBot.provider.getEnchants = getEnchants;
  GoombaBot.provider.searchEnchants = searchEnchants;
  GoombaBot.provider.getArtifacts = getArtifacts;
  GoombaBot.provider.searchArtifacts = searchArtifacts;
  GoombaBot.provider.getTitles = getTitles;
  GoombaBot.provider.searchTitles = searchTitles;
  GoombaBot.provider.getItems = getItems;
  GoombaBot.provider.searchItems = searchItems;
})();

// ---- 명령어 (!룬 / !ㄹ / !룬워드 / !인챈트 / !아티팩트 / !칭호 / !아이템) ----
(function () {
  var F = GoombaBot.format;
  var P = GoombaBot.provider;
  var extractField = GoombaBot.http.extractField;
  var extractFieldWithKey = GoombaBot.http.extractFieldWithKey;

  function nameOf(obj) { return String(extractField(obj, ["name", "title"])); }
  function allNamesOf(list) {
    var names = [];
    for (var i = 0; i < list.length; i++) names.push(nameOf(list[i]));
    return names;
  }
  /** 검색 결과 0건일 때 - 그냥 실패 대신 비슷한 이름을 추천한다 */
  function notFoundReply(chat, keyword, allNames) {
    var suggestions = GoombaBot.search.suggest(allNames, keyword, 3);
    var lines = [F.emoji.error + ' "' + keyword + '" 검색 결과가 없어요.'];
    if (suggestions.length) {
      lines.push("", "혹시 아래를 찾으셨나요?");
      for (var i = 0; i < suggestions.length; i++) lines.push(F.emoji.search + " " + suggestions[i]);
    }
    chat.reply(lines.join("\n"));
  }
  function toListText(val) {
    if (val === null || val === undefined) return null;
    if (typeof val === "object") return F.objectSummary(val);
    return String(val);
  }

  var SEARCH_ICON = "\uD83D\uDD0E"; // 돋보기 스타일 검색 아이콘(F.emoji.search=🔍와 다름 - 검색결과 헤더 전용)
  var DIVIDER = "----------------";

  /** 배열 요소가 문자열이든 {name,...} 객체든 상관없이 이름으로 특정 값을 포함하는지 확인 */
  function arrayContainsName(arr, name) {
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      var itName = (it && typeof it === "object") ? String(extractField(it, ["name", "title"])) : String(it);
      if (itName === name) return true;
    }
    return false;
  }

  /**
   * 상세 출력 - "{등급이모지} 이름 [등급] [시즌2]" 한 줄(있는 것만) + 설명 본문(그대로) +
   * 나머지 필드 + (있으면) 관련 정보 섹션들. order에 명시된 필드만 보여준다
   * (허용목록) - API 내부 필드(scroll_type 등)가 몰라도 자동으로 안 보임.
   * ⚠️ grade/tier 같은 필드를 무조건 보여주진 않는다 - 실제 API의 grade가 "0801" 같은
   * 내부 코드값일 수 있어서, 보여주려면 아래처럼 명시적으로 지정해야 한다.
   *   detailOptions.namePrefix: 이름 앞에 붙일 이모지(예: 등급 색깔 이모지 "🟨 ").
   *   detailOptions.gradeTag: 이름 옆에 "[전설]"처럼 표시할 등급 텍스트.
   *   detailOptions.seasonTag: "시즌2" 같은 문자열 - 있으면 이름 옆에 "[시즌2]"로 표시.
   *   detailOptions.infoLine: 이름 줄 다음에 별도로 한 줄 더 보여줄 내용(예: 아티팩트 색상).
   *   detailOptions.sections: [{ title: "🧩 룬 워드", lines: [...] }, ...] - 데이터가
   *   있는 섹션만(lines가 비어있으면 그 섹션 자체를 생략) 순서대로 붙는다.
   */
  function formatDetailCard(emojiChar, obj, detailOptions) {
    detailOptions = detailOptions || {};
    var name = detailOptions.displayName || nameOf(obj);

    var bodyCandidates = [detailOptions.bodyField].concat(detailOptions.bodyFallback || ["description", "effect", "effects", "flavor_text", "desc"]);
    var bodyKey = null, bodyText = null;
    for (var i = 0; i < bodyCandidates.length; i++) {
      var k = bodyCandidates[i];
      if (!k || bodyKey) continue;
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") {
        bodyKey = k;
        bodyText = typeof obj[k] === "object" ? F.objectSummary(obj[k], "\n", true) : String(obj[k]);
      }
    }

    var usedKeys = {};
    if (bodyKey) usedKeys[bodyKey] = true;
    var order = (detailOptions.order || []).filter(function (k) { return !usedKeys[k]; });

    var fieldLines = F.renderDetail(obj, { order: order });

    var sections = detailOptions.sections || [];
    var hasSectionContent = false;
    for (var s = 0; s < sections.length; s++) {
      if (sections[s] && sections[s].lines && sections[s].lines.length > 0) { hasSectionContent = true; break; }
    }

    // ⚠️ 안전장치 - 본문/필드/섹션이 전부 비어서 카드가 사실상 "이름만" 나오는
    // 상태가 되면, 어떤 필드가 실제로 있는지 몰라서 놓친 것일 수 있으니 renderDetailAll로
    // 실제 데이터에 있는 값들을 대신 보여준다(내부 ID류 몇 개는 renderDetailAll이
    // 알아서 스킵함) - 완전히 빈 응답보다는 뭐라도 보여주는 게 낫다.
    if (!bodyText && fieldLines.length === 0 && !hasSectionContent) {
      var fallbackLines = F.renderDetailAll(obj, {});
      if (fallbackLines.length) fieldLines = fallbackLines;
    }

    var headerLine = (detailOptions.namePrefix ? detailOptions.namePrefix + " " : "") + name;
    if (detailOptions.gradeTag) headerLine += " [" + detailOptions.gradeTag + "]";
    if (detailOptions.seasonTag) headerLine += " [" + detailOptions.seasonTag + "]";

    var out = [headerLine];
    if (detailOptions.infoLine) out.push(detailOptions.infoLine);
    if (bodyText) out.push(bodyText);
    if (fieldLines.length) out.push(fieldLines.join("\n"));

    for (var s2 = 0; s2 < sections.length; s2++) {
      var sec = sections[s2];
      if (!sec || !sec.lines || sec.lines.length === 0) continue;
      out.push(sec.title);
      out.push(sec.lines.join("\n"));
    }

    return out.join("\n");
  }

  function sortKo(arr) {
    return arr.slice().sort(function (a, b) { return a < b ? -1 : (a > b ? 1 : 0); });
  }

  /** 공백만 무시하고 완전히 같은 이름인지 비교할 때 쓴다(한글은 대소문자가 없어 소문자화는 불필요). */
  function normalizeForExact(s) { return String(s).replace(/\s+/g, ""); }

  /** "아티팩트: 분쇄"처럼 분류명이 콜론과 함께 앞에 붙어있으면 그 부분을 떼어내고
   * 실제 이름만 남긴다(표시용). 콜론이 없으면 원본 그대로. */
  function stripCategoryPrefix(name) {
    var s = String(name);
    var colonIdx = s.search(/[:：]/);
    if (colonIdx === -1) return s;
    return s.substring(colonIdx + 1).replace(/^\s+/, "");
  }

  /**
   * ⚠️ 속도 최적화의 핵심 - 정확히 일치하는 항목을 "이름 직접 비교"만으로 빠르게 찾는다
   * (레벤슈타인 거리 계산 등이 들어간 fuzzyFilter를 아예 안 돌린다). 대부분의 검색은
   * 사용자가 정확한 이름을 아는 경우라, 이 빠른 경로만으로 끝나는 경우가 훨씬 많다.
   * fuzzyFilter(유사검색)는 이 빠른 경로에서 못 찾았을 때만(=진짜 필요할 때만) 돌린다.
   *
   * ⚠️ "아티팩트: 분쇄"처럼 실제 name 필드에 분류가 콜론과 함께 앞에 붙어있는 경우도
   * 있어서, 콜론(:/：) 뒤쪽만 떼어서도 비교한다 - 사용자는 "분쇄"라고만 쳐도 찾아지게.
   */
  function findExactMatchesFast(all, keyword) {
    var normKeyword = normalizeForExact(keyword);
    var matches = [];
    for (var i = 0; i < all.length; i++) {
      var itemName = nameOf(all[i]);
      var normName = normalizeForExact(itemName);
      if (normName === normKeyword) { matches.push(all[i]); continue; }

      var colonIdx = itemName.search(/[:：]/);
      if (colonIdx !== -1) {
        var afterColon = normalizeForExact(itemName.substring(colonIdx + 1));
        if (afterColon === normKeyword) matches.push(all[i]);
      }
    }
    return matches;
  }

  /**
   * 도감(전체 목록) - 시즌별로 구분한다. 시즌 인자가 없으면 시즌 목록(선택 안내)을,
   * 있으면 그 시즌의 이름 목록을 보여준다. 시즌 정보는 실제 데이터에 있는 값을
   * 그대로 쓴다(임의로 지어내지 않음) - season 필드가 없는 항목은 "미분류"로 묶인다.
   */
  function runCatalogCommand(chat, getAllFn, catLabel, emojiChar, seasonArg) {
    var all = getAllFn();
    if (all.length === 0) { chat.reply(F.emoji.warn + " " + catLabel + " 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

    var grouped = F.groupBySeasons(all, extractField);

    if (!seasonArg) {
      var lines = ["\uD83D\uDCD8 " + catLabel + " 도감", "", "시즌 선택:"];
      for (var i = 0; i < grouped.order.length; i++) {
        lines.push(F.circled(i + 1) + " " + F.formatSeasonLabel(grouped.order[i]) + " (" + grouped.groups[grouped.order[i]].length + "개)");
      }
      lines.push("", "예) !" + catLabel + " 도감 시즌" + (F.seasonNumber(grouped.order[0]) !== null ? F.seasonNumber(grouped.order[0]) : grouped.order[0]));
      chat.reply(lines.join("\n"));
      return;
    }

    var matchedSeason = F.matchSeasonArg(grouped.order, seasonArg);
    if (!matchedSeason) {
      chat.reply(F.emoji.warn + ' "' + seasonArg + '" 시즌을 찾지 못했어요.\n시즌 목록: ' + grouped.order.map(F.formatSeasonLabel).join(", "));
      return;
    }

    var items = grouped.groups[matchedSeason];
    var names = sortKo(items.map ? items.map(nameOf) : (function () { var r = []; for (var j = 0; j < items.length; j++) r.push(nameOf(items[j])); return r; })());
    var blocks = names.map ? names.map(function (n) { return "• " + n; }) : (function () { var r = []; for (var k = 0; k < names.length; k++) r.push("• " + names[k]); return r; })();

    var chunks = F.chunkLines(blocks, 860);
    for (var c = 0; c < chunks.length; c++) {
      var header = "\uD83D\uDCD8 " + F.formatSeasonLabel(matchedSeason) + " " + catLabel + " 도감 (" + items.length + "개)" + (chunks.length > 1 ? " " + (c + 1) + "/" + chunks.length : "");
      chat.reply(header + "\n\n" + chunks[c].join("\n"));
    }
  }

  /**
   * 정확 일치 검색 결과를 화면에 그린다 - 현재시즌 데이터가 있으면(또는 내용이 겹쳐서
   * 하나로 합쳐지면) 카드 1개만, 시즌별로 내용이 서로 다르게 남으면 구분선으로 나눠서
   * 전부 보여준다. buildCardFn(item, seasonLabel)은 그 항목 1건의 카드 텍스트(이름줄
   * 제외한 본문)를 만들어주는 콜백.
   */
  function renderSeasonalResult(chat, keyword, resolved, buildCardFn) {
    var header = SEARCH_ICON + " " + keyword;
    var blocks = [];
    for (var i = 0; i < resolved.entries.length; i++) {
      var entry = resolved.entries[i];
      var seasonLabel = F.formatMergedSeasonLabel(entry.seasons);
      blocks.push(buildCardFn(entry.item, seasonLabel));
    }
    chat.reply(header + "\n\n" + blocks.join("\n\n" + DIVIDER + "\n\n"));
  }

  /**
   * 검색형 명령어 공통 실행기 - "정확 일치 우선" 방식:
   *   1) 이름이 정확히 일치하는 항목이 있으면, 현재 시즌(있으면) 데이터만 바로
   *      보여준다. 다른 유사 검색 결과는 전혀 보여주지 않는다.
   *   2) 정확히 일치하는 게 없을 때만 "비슷한 OO" 이름 목록을 보여준다(효과 없이
   *      이름만).
   *   3) 검색 결과 자체가 0건이면 완전히 없다는 안내.
   */
  var SEARCH_LIST_LIMIT = 10;
  function runSearchCommand(chat, keyword, getAllFn, searchFn, catLabel, emojiChar, detailOptions, usageExamples) {
    if (!keyword) { chat.reply(F.usageBlock(usageExamples)); return; }

    var all = getAllFn();
    if (all.length === 0) { chat.reply(F.emoji.warn + " " + catLabel + " 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

    var exactMatches = findExactMatchesFast(all, keyword);

    if (exactMatches.length === 0) {
      var results = searchFn(keyword); // 유사검색은 정확일치가 없을 때만 실행(속도)
      if (results.length === 0) { notFoundReply(chat, keyword, allNamesOf(all)); return; }
      var deduped = F.dedupeBySeasonalContent(results, extractField, nameOf);
      if (deduped.length !== 1) {
        showSimilarNamesOnly(chat, keyword, results, catLabel);
        return;
      }
      exactMatches = results; // 부분일치였지만 결국 1개로 좁혀졌으니 정확일치처럼 그대로 처리
    }

    var resolved = F.resolveSeasonalDisplay(exactMatches, extractField, nameOf, GoombaBotConfig.currentSeason);
    renderSeasonalResult(chat, keyword, resolved, function (item, seasonLabel) {
      var opts = {};
      for (var k in (detailOptions || {})) { if (detailOptions.hasOwnProperty(k)) opts[k] = detailOptions[k]; }
      opts.seasonTag = seasonLabel;
      if (opts.gradeCandidateKeys) {
        var rawGrade = extractField(item, opts.gradeCandidateKeys);
        if (rawGrade) { opts.namePrefix = F.gradeEmoji(rawGrade); opts.gradeTag = rawGrade; }
        delete opts.gradeCandidateKeys;
      }
      return formatDetailCard(emojiChar, item, opts);
    });
  }

  /** 정확 일치가 없을 때 - 비슷한 이름만(효과 내용 없이) 보여준다 */
  function showSimilarNamesOnly(chat, keyword, results, catLabel) {
    var entries = F.dedupeBySeasonalContent(results, extractField, nameOf);
    var uniqueNames = [];
    for (var i = 0; i < entries.length; i++) { if (uniqueNames.indexOf(entries[i].name) === -1) uniqueNames.push(entries[i].name); }
    var lines = [F.emoji.search + " '" + keyword + "' 검색 결과 (" + uniqueNames.length + "개)", ""];
    for (var j = 0; j < Math.min(uniqueNames.length, SEARCH_LIST_LIMIT); j++) lines.push((j + 1) + ". " + uniqueNames[j]);
    lines.push("", "원하는 " + catLabel + " 이름을 다시 입력해 주세요.");
    chat.reply(lines.join("\n"));
  }

  /**
   * ⚠️ !디버그모드가 켜져있을 때만 각 단계 소요시간을 모은다. 공용(모듈스코프) 변수에
   * 담으면 "!룬"과 "!ㄹ"이 거의 동시에 들어와 겹쳐 실행될 때 서로의 기록을 덮어써서
   * 단계가 중복 출력되는 버그가 있었다 - 그래서 이 호출 하나만의 chat 객체에 직접
   * 붙여서(chat._debugStages) 서로 절대 안 섞이게 한다.
   */
  function markStage(chat, label, elapsedMs) {
    if (chat && chat._debugStages) chat._debugStages.push(label + ": " + elapsedMs + "ms");
  }

  // ===== 시즌3 룬 검색 (2026-12-30 개편) =====
  // - !룬 고대 유령 용 / !룬 원형 붕괴+ / !룬 신규 맹위 / !룬 붕괴+ / !룬 죽음 모두 지원
  // - season:"2" 필터는 시즌3 룬에도 2가 오므로 거르는 용도로만 쓰고, 분류는 RUNE_CLASS로 판별
  // - 같은 이름 룬이 여러 종이면(원형/구버전 등) 합치지 않고 기본 능력치·공통 효과로 나눠 보여준다
  var GRADE_WORD_BY_CODE = { "01": "일반", "02": "레어", "03": "엘리트", "04": "에픽", "05": "전설", "07": "전설", "08": "신화" };
  var CATEGORY_WORD_BY_CODE = { "01": "무기", "02": "방어구", "03": "장신구", "04": "엠블럼" };
  var RUNE_PART_ORDER = ["무기", "방어구", "엠블럼", "장신구"];

  function runeNorm(s) { return String(s).replace(/\s+/g, "").toLowerCase(); }
  function runeClassOf(name) {
    var key = runeNorm(name).replace(/^원형:/, "");
    if (RUNE_CLASS.map && RUNE_CLASS.map.hasOwnProperty(key)) return RUNE_CLASS.map[key];
    return null;
  }
  function runeTagsOf(item) {
    var name = nameOf(item);
    var c = runeClassOf(name);
    var tags = (c && c.t) ? c.t.slice() : [];
    if (String(name).indexOf("+") !== -1 && tags.indexOf("원형") === -1) tags.push("원형");
    return tags;
  }
  function runeGradeOf(item) {
    var c = runeClassOf(nameOf(item));
    if (c && c.g) return c.g;
    return GRADE_WORD_BY_CODE[String(item.grade || "")] || "";
  }
  function runePartOf(item) {
    var c = runeClassOf(nameOf(item));
    if (c && c.p) return c.p;
    return CATEGORY_WORD_BY_CODE[String(item.category || "")] || "";
  }
  function runeJobOf(item) {
    var c = runeClassOf(nameOf(item));
    if (c && c.j) return c.j;
    return "공용";
  }
  function cleanRuneText(s) {
    s = String(s || "");
    s = s.replace(/<br\s*\/?>/gi, "\n");
    s = s.replace(/<[^>]+>/g, "");
    s = s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'");
    s = s.replace(/[ \t]+\n/g, "\n").replace(/\n\n\n+/g, "\n\n");
    return s.replace(/^\s+|\s+$/g, "");
  }
  function runePctText(p) {
    var v = Math.round(Number(p) * 10) / 10;
    return (v === Math.floor(v)) ? String(v) : v.toFixed(1);
  }
  /** 시즌2 룬(시즌3 신규·고대·원형 태그가 없는 기존 룬, 데이터 season=2)인지 */
  function runeIsSeason2(item) {
    return F.seasonNumber(extractField(item, ["season", "시즌"])) === 2;
  }
  /** !룬 이름 심플 포맷용 라벨: [시즌3](신규 장신구) / [시즌3 고대] / [시즌3 원형], 태그 없는 시즌2 룬은 [시즌2], 그 외는 등급([에픽] 등) */
  function runeSimpleTag(item) {
    var tags = runeTagsOf(item);
    if (tags.indexOf("신규") !== -1) return "시즌3";
    if (tags.indexOf("고대") !== -1) return "시즌3 고대";
    if (tags.indexOf("원형") !== -1) return "시즌3 원형";
    if (runeIsSeason2(item)) return "시즌2";
    return runeGradeOf(item) || "";
  }
  /** 여러 이름이 함께 나올 때 각 룬 블록 첫 줄 제목 */
  function runeBlockTitle(items) {
    var first = items[0];
    var tag = runeSimpleTag(first);
    var title = nameOf(first);
    if (tag) title = "[" + tag + "] " + title;
    if (items.length > 1) title += " (" + items.length + "종)";
    return title;
  }
  function runeListSuffix(item) {
    var tags = runeTagsOf(item);
    if (tags.indexOf("신규") !== -1) return "(시즌3)";
    if (tags.indexOf("고대") !== -1) return "(시즌3 고대)";
    if (tags.indexOf("원형") !== -1) return "(시즌3 원형)";
    if (runeGradeOf(item) === "신화") return "(신화)";
    if (runeIsSeason2(item)) return "(시즌2)";
    return "";
  }
  function sendRuneChunks(chat, header, bodyLines, limit) {
    limit = limit || 900;
    var budget = limit - String(header).length - 14;
    if (budget < 200) budget = 200;
    var chunks = F.chunkLines(bodyLines, budget);
    if (!chunks.length) { chat.reply(header); return; }
    if (chunks.length === 1) { chat.reply(header + "\n" + chunks[0].join("\n")); return; }
    for (var i = 0; i < chunks.length; i++) {
      chat.reply(header + " (" + (i + 1) + "/" + chunks.length + ")\n" + chunks[i].join("\n"));
    }
  }
  function buildRuneWordsLine(item) {
    var index = P.getRuneWordIndex();
    var words = index[nameOf(item)] || [];
    if (!words.length) return null;
    var names = [];
    for (var i = 0; i < words.length && i < 6; i++) names.push(nameOf(words[i]));
    return "\uD83E\uDDE9 룬워드: " + names.join(" · ") + (words.length > 6 ? " 외 " + (words.length - 6) + "개" : "");
  }
  /** !룬 이름 심플 포맷: 첫 줄 "[시즌3 고대] - 설명..." 식으로 바로 보여준다 */
  function buildSingleRuneLines(item) {
    var lines = [];
    var desc = cleanRuneText(item.description);
    var tag = runeSimpleTag(item);
    var dl = desc ? desc.split("\n") : [];
    var head = (tag ? "[" + tag + "] - " : "");
    if (dl.length) lines.push(head + dl[0]);
    else if (tag) lines.push("[" + tag + "]");
    for (var i = 1; i < dl.length; i++) lines.push(dl[i]);
    var wl = buildRuneWordsLine(item);
    if (wl) lines.push("", wl);
    return lines;
  }
  function buildMultiRuneLines(items) {
    var first = items[0];
    var tag = runeSimpleTag(first);
    var head = (tag ? "[" + tag + "] - " : "");
    var lines = [];
    var parts = [];
    for (var pi = 0; pi < items.length; pi++) {
      var d = cleanRuneText(items[pi].description);
      var idx = d.indexOf("\n");
      parts.push({ first: idx === -1 ? d : d.substring(0, idx), rest: idx === -1 ? "" : d.substring(idx + 1) });
    }
    var sameRest = true;
    for (var ri = 1; ri < parts.length; ri++) {
      if (parts[ri].rest !== parts[0].rest) sameRest = false;
    }
    if (sameRest) {
      var firsts = [];
      for (var vi = 0; vi < parts.length; vi++) firsts.push(parts[vi].first);
      lines.push(head + firsts.join(" / ") + (items.length > 1 ? " (" + items.length + "종)" : ""));
      if (parts[0].rest) {
        var rl = parts[0].rest.split("\n");
        for (var rj = 0; rj < rl.length; rj++) lines.push(rl[rj]);
      }
    } else {
      for (var di = 0; di < items.length; di++) {
        if (di > 0) lines.push("");
        lines.push(head + "★" + (items[di].stars_value || "?") + " · " + parts[di].first);
        if (parts[di].rest) {
          var dl2 = parts[di].rest.split("\n");
          for (var dj = 0; dj < dl2.length; dj++) lines.push(dl2[dj]);
        }
      }
    }
    var wl = buildRuneWordsLine(first);
    if (wl) lines.push("", wl);
    return lines;
  }
  /** 동명 룬 합산 채용률(21직업 카드와 같은 수치)을 카드와 같은 정수 반올림으로 표시 */
  function runeMergedPctInt(it) {
    var p = (it.merged !== undefined && it.merged !== null) ? it.merged : it.pct;
    return Math.floor(Number(p) + 0.5);
  }
  function sendNewRuneList(chat) {
    var list = RUNE_CLASS.newList || [];
    var lines = ["기준 " + (RUNE_CLASS.asOf || "2026-12-30") + " · 에린넷 채용률 % (동명 룬 합산)", ""];
    for (var i = 0; i < list.length; i++) {
      lines.push((i + 1) + ". " + list[i].job + " — " + list[i].n + " " + runeMergedPctInt(list[i]) + "% (" + list[i].rank + "위)");
    }
    lines.push("", "자세히 보기: !룬 시즌3 " + (list.length ? list[0].n : "맹위"));
    sendRuneChunks(chat, "\uD83C\uDF40 시즌3 신규 장신구 룬 " + list.length + "종", lines, 900);
  }
  function sendTagGuide(chat, tag) {
    var names = [], parts = {};
    for (var key in RUNE_CLASS.map) {
      if (!RUNE_CLASS.map.hasOwnProperty(key)) continue;
      var c = RUNE_CLASS.map[key];
      if ((c.t || []).indexOf(tag) === -1) continue;
      names.push(c.n);
      if (c.p) parts[c.p] = (parts[c.p] || 0) + 1;
    }
    var partText = [];
    for (var p = 0; p < RUNE_PART_ORDER.length; p++) {
      if (parts[RUNE_PART_ORDER[p]]) partText.push(RUNE_PART_ORDER[p] + " " + parts[RUNE_PART_ORDER[p]]);
    }
    var lines = [];
    if (tag === "고대") {
      lines.push("고대룬 " + names.length + "종 · 기준 " + (RUNE_CLASS.asOf || "2026-12-30") + " (위키DB)");
      if (partText.length) lines.push("부위: " + partText.join(" · "));
      lines.push("", "이름을 붙여서 검색해요. 예)");
      lines.push("!룬 고대 유령 용");
      lines.push("!룬 고대 돌비늘 독사");
      lines.push("!룬 고대 다섯 번째 계절");
      lines.push("", "※ 고대룬은 장신구에 없어요. 장신구는 시즌3 신규 룬 → !룬 신규");
      sendRuneChunks(chat, "\uD83E\uDEA8 시즌3 고대룬", lines, 900);
      return;
    }
    lines.push("원형룬 " + names.length + "종 · 기준 " + (RUNE_CLASS.asOf || "2026-12-30") + " (위키DB)");
    lines.push("시즌2 ★10 룬의 원형 버전이에요. 이름 뒤에 +가 붙어요(일부는 같은 이름).");
    if (partText.length) lines.push("부위: " + partText.join(" · "));
    lines.push("", "검색 예)");
    lines.push("!룬 원형 붕괴+");
    lines.push("!룬 원형 평정+");
    lines.push("!룬 붕괴+");
    sendRuneChunks(chat, "✨ 원형룬", lines, 900);
  }
  function sendSeason2RuneGuide(chat) {
    var all = P.getRunes();
    var pool = [];
    for (var i = 0; i < all.length; i++) {
      if (runeSimpleTag(all[i]) === "시즌2") pool.push(all[i]);
    }
    var groups = uniqueRuneGroups(pool);
    var lines = ["시즌2 룬 " + groups.length + "종 · 기준 " + (RUNE_CLASS.asOf || "2026-12-30"), ""];
    lines.push("이름을 붙여서 검색해요. 예)");
    lines.push("!룬 시즌2 대군주");
    lines.push("!룬 시즌2 붕괴");
    lines.push("", "※ 시즌3 룬은 !룬 시즌3 · !룬 시즌3 고대 · !룬 시즌3 원형");
    sendRuneChunks(chat, "\uD83D\uDCDC 시즌2 룬", lines, 900);
  }
  /** 태그 필터 매칭: 시즌2는 [시즌2] 라벨이 붙는 룬만, 나머지는 RUNE_CLASS 태그 */
  function runeMatchesTag(item, tagFilter) {
    if (tagFilter === "시즌2") return runeSimpleTag(item) === "시즌2";
    return runeTagsOf(item).indexOf(tagFilter) !== -1;
  }
  function parseRuneTagToken(tok) {
    var t = String(tok).replace(/\s+/g, "");
    if (t === "고대" || t === "고대룬" || t === "시즌3고대" || t === "시즌3고대룬") return "고대";
    if (t === "원형" || t === "원형룬" || t === "시즌3원형" || t === "시즌3원형룬") return "원형";
    if (t === "신규" || t === "신규룬" || t === "시즌3") return "신규";
    if (t === "시즌2" || t === "시즌2룬") return "시즌2";
    return null;
  }
  /** "시즌3 고대" / "시즌3 원형" 처럼 시즌3과 종류가 두 토큰으로 나뉜 라벨 */
  function parseRuneTagCompound(tok, next) {
    var t = String(tok).replace(/\s+/g, "");
    var n = String(next || "").replace(/\s+/g, "");
    if (t === "시즌3" && (n === "고대" || n === "고대룬")) return { tag: "고대", skip: 1 };
    if (t === "시즌3" && (n === "원형" || n === "원형룬")) return { tag: "원형", skip: 1 };
    return null;
  }
  function findRuneExact(items, kwNorm) {
    var out = [];
    for (var i = 0; i < items.length; i++) {
      if (runeNorm(nameOf(items[i])) === kwNorm) out.push(items[i]);
    }
    return out;
  }
  function findRuneVariant(items, kwNorm) {
    var out = [];
    if (!kwNorm) return out;
    var kwHasPlus = kwNorm.charAt(kwNorm.length - 1) === "+";
    var kwBase = kwHasPlus ? kwNorm.substring(0, kwNorm.length - 1) : kwNorm;
    for (var i = 0; i < items.length; i++) {
      var nm = runeNorm(nameOf(items[i]));
      if (kwHasPlus && nm === kwBase) { out.push(items[i]); continue; }
      if (!kwHasPlus && nm === kwBase + "+") out.push(items[i]);
    }
    return out;
  }
  function findRunePartial(items, kwNorm) {
    var out = [];
    if (!kwNorm) return out;
    for (var i = 0; i < items.length; i++) {
      if (runeNorm(nameOf(items[i])).indexOf(kwNorm) !== -1) out.push(items[i]);
    }
    return out;
  }
  function uniqueRuneGroups(items) {
    var groups = [], seen = {};
    for (var i = 0; i < items.length; i++) {
      var key = runeNorm(nameOf(items[i]));
      if (!seen[key]) { seen[key] = { name: nameOf(items[i]), items: [] }; groups.push(seen[key]); }
      seen[key].items.push(items[i]);
    }
    return groups;
  }
  function showRuneCandidates(chat, keyword, items, tagFilter) {
    var groups = uniqueRuneGroups(items);
    var lines = ["\uD83D\uDD0D '" + keyword + "' 검색 결과 (" + groups.length + "개)", ""];
    for (var i = 0; i < groups.length && i < 12; i++) {
      var g = groups[i];
      lines.push((i + 1) + ". " + g.name + runeListSuffix(g.items[0]));
    }
    if (groups.length > 12) lines.push("… 외 " + (groups.length - 12) + "개");
    lines.push("", "원하는 룬 이름을 다시 입력해 주세요. 예) !룬 " + groups[0].name);
    chat.reply(lines.join("\n"));
  }
  function notFoundRune(chat, keyword, pool) {
    var suggestions = GoombaBot.search.suggest(allNamesOf(pool), keyword, 3);
    var lines = [F.emoji.error + ' "' + keyword + '" 룬은 없어요.'];
    if (suggestions.length) {
      lines.push("", "혹시 이 룬을 찾으셨나요?");
      for (var i = 0; i < suggestions.length; i++) lines.push(F.emoji.search + " " + suggestions[i]);
    }
    lines.push("", "룬 이름만 치면 돼요. 예) !룬 유령용 · !룬 맹위");
    chat.reply(lines.join("\n"));
  }
  /** 장신구 룬의 기본 능력치 값(설명 첫 줄의 첫 숫자, 예: "추가 체력 +1559" → 1559) */
  function runeBaseStatValue(item) {
    var d = cleanRuneText(item.description || "");
    var nl = d.indexOf("\n");
    var first = nl === -1 ? d : d.substring(0, nl);
    var m = first.match(/[+-]?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : -Infinity;
  }
  /** 장신구(season3 신규 등)는 같은 이름 룬이 기본 능력치만 다른 2종으로 오는 경우가 있어
   * 기본 능력치가 가장 높은 1종만 남긴다. 무기/방어구/엠블럼은 기존처럼 여러 종을 나눠 보여준다. */
  function filterRuneMatches(matched) {
    var groups = uniqueRuneGroups(matched);
    var out = [];
    for (var gi = 0; gi < groups.length; gi++) {
      var items = groups[gi].items;
      if (items.length > 1 && runePartOf(items[0]) === "장신구") {
        var best = items[0], bestVal = runeBaseStatValue(items[0]);
        for (var ii = 1; ii < items.length; ii++) {
          var v = runeBaseStatValue(items[ii]);
          if (v > bestVal) { best = items[ii]; bestVal = v; }
        }
        out.push(best);
      } else {
        for (var jj = 0; jj < items.length; jj++) out.push(items[jj]);
      }
    }
    return out;
  }
  function renderRuneMatches(chat, keyword, matched) {
    matched = filterRuneMatches(matched);
    var groups = uniqueRuneGroups(matched);
    if (groups.length === 1) {
      var g = groups[0];
      var bodyLines = g.items.length > 1 ? buildMultiRuneLines(g.items) : buildSingleRuneLines(g.items[0]);
      sendRuneChunks(chat, SEARCH_ICON + " " + g.name, bodyLines, 900);
      return;
    }
    var allLines = [];
    for (var i = 0; i < groups.length; i++) {
      if (i > 0) allLines.push("", DIVIDER, "");
      allLines.push(runeBlockTitle(groups[i].items));
      var gl = groups[i].items.length > 1 ? buildMultiRuneLines(groups[i].items) : buildSingleRuneLines(groups[i].items[0]);
      allLines.push.apply(allLines, gl);
    }
    sendRuneChunks(chat, SEARCH_ICON + " " + keyword, allLines, 900);
  }

  function runeSearchExecuteInner(chat) {
    var args = chat.args;
    if (String(args[0]) === "도감") { runCatalogCommand(chat, P.getRunes, "룬", F.emoji.rune, args[1]); return; }
    if (String(args[0]) === "티어") {
      if (GoombaBot.commands && GoombaBot.commands["룬티어"]) GoombaBot.commands["룬티어"].execute(chat);
      return;
    }

    var tokens = [];
    for (var ti = 0; ti < args.length; ti++) { var tk = String(args[ti]).trim(); if (tk) tokens.push(tk); }
    if (!tokens.length) { chat.reply(F.usageBlock(["!룬 유령용", "!룬 맹위", "!룬 죽음", "!룬 신규", "!룬 도감"])); return; }

    var allSeasons = P.getRunes();
    if (allSeasons.length === 0) { chat.reply(F.emoji.warn + " 룬 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

    // season:"2"는 시즌3 룬도 2로 오기 때문에 "최신 시즌만 보기" 용도로만 쓴다.
    var pool = [];
    for (var ai = 0; ai < allSeasons.length; ai++) {
      if (F.seasonNumber(extractField(allSeasons[ai], ["season"])) === GoombaBotConfig.currentSeason) pool.push(allSeasons[ai]);
    }
    if (!pool.length) pool = allSeasons;

    var tagFilter = null, nameTokens = [];
    for (var ki = 0; ki < tokens.length; ki++) {
      var comp = parseRuneTagCompound(tokens[ki], (ki + 1 < tokens.length) ? tokens[ki + 1] : "");
      if (comp && !tagFilter) { tagFilter = comp.tag; ki += comp.skip; continue; }
      var tg = parseRuneTagToken(tokens[ki]);
      if (tg && !tagFilter) tagFilter = tg; else nameTokens.push(tokens[ki]);
    }
    if (tagFilter && !nameTokens.length) {
      if (tagFilter === "신규") sendNewRuneList(chat);
      else if (tagFilter === "시즌2") sendSeason2RuneGuide(chat);
      else sendTagGuide(chat, tagFilter);
      return;
    }

    var keyword = nameTokens.join(" ").trim();
    var kwNorm = runeNorm(keyword);
    var candidates = pool;
    if (tagFilter) {
      candidates = [];
      for (var ci = 0; ci < pool.length; ci++) {
        if (runeMatchesTag(pool[ci], tagFilter)) candidates.push(pool[ci]);
      }
    }

    var matched = findRuneExact(candidates, kwNorm);
    if (!matched.length) matched = findRuneVariant(candidates, kwNorm);

    if (!matched.length) {
      var partial = findRunePartial(candidates, kwNorm);
      if (!partial.length && tagFilter) {
        var partialNoTag = findRunePartial(pool, kwNorm);
        if (partialNoTag.length) {
          showRuneCandidates(chat, keyword, partialNoTag, tagFilter);
          return;
        }
      }
      if (!partial.length) {
        // 시즌0/1 구버전 룬까지 한 번 더 확인
        var oldCand = allSeasons;
        if (tagFilter) {
          oldCand = [];
          for (var oi = 0; oi < allSeasons.length; oi++) {
            if (runeMatchesTag(allSeasons[oi], tagFilter)) oldCand.push(allSeasons[oi]);
          }
        }
        matched = findRuneExact(oldCand, kwNorm);
        if (!matched.length) matched = findRuneVariant(oldCand, kwNorm);
        if (!matched.length) partial = findRunePartial(oldCand, kwNorm);
      }
      if (!matched.length) {
        if (!partial.length) { notFoundRune(chat, keyword, pool); return; }
        var ug = uniqueRuneGroups(partial);
        if (ug.length === 1) matched = partial;
        else { showRuneCandidates(chat, keyword, partial, tagFilter); return; }
      }
    }
    renderRuneMatches(chat, keyword, matched);
  }

  /**
   * ⚠️ !속도진단(별도 명령어)이 아니라 "실제 !룬 호출 그 자체"의 소요시간을 재는 용도.
   * !디버그모드 켜기가 켜져 있을 때만, 기존 응답 뒤에 타이밍을 별도 메시지로 덧붙인다
   * (꺼져있으면 기존 출력과 완전히 동일 - UX 변화 없음).
   */
  function runeSearchExecute(chat) {
    // ⚠️ 디버그 타이밍은 관리자에게만 - 일반 사용자는 !디버그모드가 켜져있어도
    // 평소와 똑같은 결과만 보인다(길드원들에게 내부 로그가 노출되지 않게).
    var debugOn = GoombaBot.isDebugTimingEnabled && GoombaBot.isDebugTimingEnabled() && GoombaBot.isAdmin(chat.author.name);
    if (!debugOn) {
      runeSearchExecuteInner(chat);
      return;
    }
    chat._debugStages = [];
    var debugT0 = Date.now();
    runeSearchExecuteInner(chat);
    var debugT1 = Date.now();
    var report = ["⏱️ [디버그] 단계별 소요시간"];
    for (var i = 0; i < chat._debugStages.length; i++) report.push("• " + chat._debugStages[i]);
    report.push("", "총 소요시간: " + (debugT1 - debugT0) + "ms");
    chat.reply(report.join("\n"));
    chat._debugStages = null;
  }

  // ---- !룬 ----
  GoombaBot.registerCommand("룬", {
    category: "정보", summary: "룬 검색 (효과·관련 룬워드)", usage: ["!룬 유령용", "!룬 맹위", "!룬 신규", "!룬 도감"],
    detail: { title: F.emoji.rune + " 룬 검색", examples: ["!룬 유령용", "!룬 맹위", "!룬 죽음", "!룬 신규", "!룬 도감"], features: ["태그 없이 이름만 치면 바로 [시즌3]/[시즌3 고대]/[시즌3 원형]/[시즌2] - 설명으로 보여줘요(!룬 유령용 == !룬 유령 용)", "!룬 신규 → 시즌3 신규 장신구 룬 21종 / !룬 고대 · !룬 원형 · !룬 시즌2 → 안내와 검색 팁", "장신구 동명 룬은 기본 능력치 최고 1개만, 무기·방어구·엠블럼은 여러 종을 나눠 보여줘요", "이 룬을 쓰는 룬워드까지 한 번에 · !룬 도감으로 시즌별 전체 목록"] },
    execute: runeSearchExecute
  });

  // ---- !ㄹ (!룬과 완전히 동일한 함수 - alias 아니라 진짜 같은 함수) ----
  // ---- !룬워드 ----
  GoombaBot.registerCommand("룬워드", {
    category: "정보", summary: "룬워드 검색 (효과/필요 룬/시즌)", usage: ["!룬워드 맹공", "!룬워드 도감"],
    detail: {
      title: F.emoji.runeword + " 룬워드 검색", examples: ["!룬워드 왕관을 받친 두 손", "!룬워드 도감", "!룬워드 도감 시즌2"],
      features: ["이름이 정확히 일치하면 바로 상세를 보여줍니다(현재 시즌 우선)", "!룬워드 도감으로 시즌별 전체 목록"]
    },
    execute: function (chat) {
      var args = chat.args;
      if (String(args[0]) === "도감") { runCatalogCommand(chat, P.getRuneWords, "룬워드", F.emoji.runeword, args[1]); return; }
      if (args.length === 0) { chat.reply(F.usageBlock(["!룬워드 왕관을 받친 두 손", "!룬워드 도감"])); return; }

      var keyword = args.join(" ").trim();
      var all = P.getRuneWords();
      if (all.length === 0) { chat.reply(F.emoji.warn + " 룬워드 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var exactMatches = findExactMatchesFast(all, keyword);

      if (exactMatches.length === 0) {
        var results = P.searchRuneWords(keyword);
        if (results.length === 0) { notFoundReply(chat, keyword, allNamesOf(all)); return; }
        var deduped = F.dedupeBySeasonalContent(results, extractField, nameOf);
        if (deduped.length !== 1) {
          showSimilarNamesOnly(chat, keyword, results, "룬워드");
          return;
        }
        exactMatches = results; // 부분일치였지만 결국 1개로 좁혀졌으니 정확일치처럼 그대로 처리
      }

      var resolved = F.resolveSeasonalDisplay(exactMatches, extractField, nameOf, GoombaBotConfig.currentSeason);
      renderSeasonalResult(chat, keyword, resolved, function (item, seasonLabel) {
        var reqRunes = extractField(item, ["requiredRunes", "required_runes"]);
        var reqLines = [];
        if (reqRunes && reqRunes.length) {
          for (var r = 0; r < reqRunes.length; r++) {
            var it = reqRunes[r];
            reqLines.push("• " + ((it && typeof it === "object") ? String(extractField(it, ["name", "title"]) || F.objectSummary(it)) : String(it)));
          }
        }
        return formatDetailCard(F.emoji.runeword, item, {
          bodyField: "effects", bodyFallback: ["description", "effect"],
          order: [],
          sections: [{ title: "\uD83D\uDCCC 필요 룬", lines: reqLines }],
          seasonTag: seasonLabel
        });
      });
    }
  });

  /**
   * 시즌이 아니라 임의의 필드(등급/색상/종류 등) 기준으로 도감을 보여준다.
   * candidateKeys: 그 필드를 찾을 후보 키 목록. presetOrder: 정해진 순서(색상 등, 없으면
   * 가나다순). "기타"는 항상 맨 뒤. labelFn(선택): 원본 코드값을 사람이 읽기 좋은
   * 한글로 바꿔서 보여줄 때 쓴다(예: "Ingredient" -> "재료") - 매칭도 번역된 이름
   * 기준으로 된다(사용자가 원본 영문 코드를 몰라도 됨).
   */
  function runFieldCatalogCommand(chat, getAllFn, catLabel, emojiChar, fieldArg, candidateKeys, presetOrder, labelFn) {
    var all = getAllFn();
    if (all.length === 0) { chat.reply(F.emoji.warn + " " + catLabel + " 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

    var grouped = F.groupByField(all, extractField, candidateKeys, presetOrder);
    var displayOrder = grouped.order.map(function (raw) { return labelFn ? labelFn(raw) : raw; });

    if (!fieldArg) {
      var lines = ["\uD83D\uDCD8 " + catLabel + " 도감", "", "분류 선택:"];
      for (var i = 0; i < grouped.order.length; i++) {
        lines.push(F.circled(i + 1) + " " + displayOrder[i] + " (" + grouped.groups[grouped.order[i]].length + "개)");
      }
      lines.push("", "예) !" + catLabel + " 도감 " + displayOrder[0]);
      chat.reply(lines.join("\n"));
      return;
    }

    // 번역된 이름으로 먼저 찾고, 안 되면(사용자가 혹시 원본 코드를 알고 있었다면) 원본으로도 찾는다.
    var matchedDisplay = F.matchFieldArg(displayOrder, fieldArg);
    var matchedRaw = matchedDisplay ? grouped.order[displayOrder.indexOf(matchedDisplay)] : F.matchFieldArg(grouped.order, fieldArg);

    if (!matchedRaw) {
      chat.reply(F.emoji.warn + ' "' + fieldArg + '" 분류를 찾지 못했어요.\n분류 목록: ' + displayOrder.join(", "));
      return;
    }

    var matchedDisplayLabel = labelFn ? labelFn(matchedRaw) : matchedRaw;
    var items = grouped.groups[matchedRaw];
    var names = sortKo(items.map ? items.map(nameOf) : (function () { var r = []; for (var j = 0; j < items.length; j++) r.push(nameOf(items[j])); return r; })());
    var blocks = names.map ? names.map(function (n) { return "• " + n; }) : (function () { var r = []; for (var k = 0; k < names.length; k++) r.push("• " + names[k]); return r; })();

    var chunks = F.chunkLines(blocks, 860);
    for (var c = 0; c < chunks.length; c++) {
      var header = "\uD83D\uDCD8 " + matchedDisplayLabel + " " + catLabel + " 도감 (" + items.length + "개)" + (chunks.length > 1 ? " " + (c + 1) + "/" + chunks.length : "");
      chat.reply(header + "\n\n" + chunks[c].join("\n"));
    }
  }

  // ---- !인챈트 (도감은 등급 기준 - 시즌 개념 없음) ----
  GoombaBot.registerCommand("인챈트", {
    category: "인챈트", summary: "인챈트 검색 (등급/효과)", usage: ["!인챈트 강력한", "!인챈트 도감"],
    detail: {
      title: F.emoji.enchant + " 인챈트 검색", examples: ["!인챈트 강력한", "!인챈트 도감", "!인챈트 도감 희귀"],
      features: ["!인챈트 도감으로 등급별 전체 목록(시즌 구분 없음)", "관리자는 이름 뒤에 \"원본\"을 붙이면(예: !인챈트 침잠+ 원본) API 원본 필드를 그대로 볼 수 있습니다"]
    },
    execute: function (chat) {
      var args = chat.args;
      if (String(args[0]) === "도감") { runFieldCatalogCommand(chat, P.getEnchants, "인챈트", F.emoji.enchant, args[1], ["grade", "rarity", "tier"], null); return; }

      // ⚠️ 관리자 전용 - "!인챈트 [이름] 원본" 형태로 뒤에 "원본"을 붙이면 API가 실제로
      // 주는 모든 필드를 그대로 보여준다. "효과"에 표시되는 필드(effects_html 등)가
      // 실기기 표시(예: 강화 보너스 효과)와 다를 때, 원인이 우리 파싱 문제인지 API
      // 데이터 자체에 없는 건지 실기기에서 직접 확인하기 위한 진단용.
      var rawArgs = args.slice();
      var rawDump = false;
      if (rawArgs.length && String(rawArgs[rawArgs.length - 1]) === "원본" && GoombaBot.isAdmin(chat.author.name)) {
        rawDump = true;
        rawArgs = rawArgs.slice(0, rawArgs.length - 1);
      }

      var keyword = rawArgs.join(" ").trim();
      if (!keyword) { chat.reply(F.usageBlock(["!인챈트 강력한", "!인챈트 도감"])); return; }

      var all = P.getEnchants();
      if (all.length === 0) { chat.reply(F.emoji.warn + " 인챈트 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var exactMatches = findExactMatchesFast(all, keyword);

      if (exactMatches.length === 0) {
        var results = P.searchEnchants(keyword);
        if (results.length === 0) { notFoundReply(chat, keyword, allNamesOf(all)); return; }
        var uniqueNamesEnchant = [];
        for (var ue = 0; ue < results.length; ue++) { var ne = nameOf(results[ue]); if (uniqueNamesEnchant.indexOf(ne) === -1) uniqueNamesEnchant.push(ne); }
        if (uniqueNamesEnchant.length !== 1) {
          showSimilarNamesOnly(chat, keyword, results, "인챈트");
          return;
        }
        exactMatches = results;
      }

      // ⚠️ 인챈트는 시즌 개념을 안 쓰므로, 시즌 병합/분리 없이 첫 번째 정확일치 항목만 보여준다.
      var item = exactMatches[0];
      var rawGrade = extractField(item, ["grade", "rarity", "tier"]);
      var gradeIcon = rawGrade ? F.gradeEmoji(rawGrade) : null;

      // ⚠️ 실기기에서 실제로 확인된 인챈트 필드명(scroll_type/effects_html) 기준으로
      // 정리. 사용자 요청으로 "장착 부위"+"효과" 딱 2가지만 보여준다(랜덤옵션/필요
      // 재화/기타 내부정보는 표시 안 함 - 필요하면 !진단으로 원본 필드 확인 가능).
      var partRaw = extractField(item, ["scroll_type", "part", "type"]);
      var partLabel = { "Accessory": "액세서리", "Weapon": "무기", "Armor": "방어구" }[partRaw] || partRaw;

      var effectRaw = extractField(item, ["effects_html", "effect", "effects", "description", "desc"]);
      var effectLines = [];
      if (effectRaw) {
        var effParts = String(effectRaw).replace(/\n/g, ",").split(",");
        for (var ei = 0; ei < effParts.length; ei++) {
          var ep = effParts[ei].trim();
          if (ep) effectLines.push("• " + ep);
        }
      }

      // ⚠️ 2026-08-24 - API의 effects_html이 실제 게임 데이터보다 불완전한 경우가 확인돼서
      // (예: "침잠+"가 연타 강화 +60을 누락) 사용자가 실기기로 직접 확인해준 값만 담은
      // enchant-overrides.json으로 덮어쓴다. API가 나중에 스스로 값을 채워도 문제없도록
      // "효과" 표시에만 쓰고, 원본 필드(!인챈트 [이름] 원본)에는 영향 없음.
      var overrideEntry = ENCHANT_OVERRIDES[nameOf(item)];
      if (overrideEntry && overrideEntry.effects && overrideEntry.effects.length) {
        effectLines = [];
        for (var oi = 0; oi < overrideEntry.effects.length; oi++) {
          effectLines.push("• " + overrideEntry.effects[oi]);
        }
      }

      // ⚠️ 2026-08-24 - "보너스 효과가 실기기랑 다르다" 제보 조사 결과, 마비노기 모바일
      // 공식 가이드(mabinogimobile.nexon.com/Info/Guide/2958652) + 인벤 확인: 인챈트
      // 스크롤의 "보너스 효과"는 이름별 고정값이 아니라 "0~2개가 확률적으로 붙고, 수치도
      // 범위(예: 연타강화 17~22) 내에서 랜덤 결정"되는 구조. 즉 스크롤마다 실제로 다를 수
      // 있어서 API의 random_bonus_data가 비어있어도 "데이터 누락"이 아니라 정상 - 이걸
      // 고정값처럼 지어내서 보여주면 오히려 부정확해지므로, 필드 존재만 확인해서
      // "왜 안 보이는지" 안내 문구만 붙인다(실제 랜덤 수치는 표시 안 함 - 지어낼 수 없음).
      var bonusFieldCandidates = ["random_bonus_data", "bonus_effects", "randomBonus", "bonus_data", "bonusEffects"];
      var hasBonusField = false;
      for (var bfi = 0; bfi < bonusFieldCandidates.length; bfi++) {
        if (item && Object.prototype.hasOwnProperty.call(item, bonusFieldCandidates[bfi])) { hasBonusField = true; break; }
      }

      var lines = [(gradeIcon ? gradeIcon + " " : "") + nameOf(item) + (rawGrade ? " [" + rawGrade + "]" : "")];
      if (partLabel) lines.push("", "장착 부위", partLabel);
      if (effectLines.length) lines.push("", "효과", effectLines.join("\n"));
      if (hasBonusField) lines.push("", "※ 보너스 효과는 스크롤마다 랜덤(0~2개, 수치도 범위 내 랜덤)으로 붙어서 고정값으로 안내하지 않습니다. 실제 보유한 스크롤의 정보로 확인해주세요.");

      if (rawDump) {
        lines.push("", "🔧 원본 필드(관리자 전용)");
        for (var rawKey in item) {
          if (Object.prototype.hasOwnProperty.call(item, rawKey)) {
            lines.push(rawKey + ": " + JSON.stringify(item[rawKey]));
          }
        }
      }

      chat.reply(SEARCH_ICON + " " + keyword + "\n\n" + lines.join("\n"));
    }
  });

  // ---- !아티팩트 (도감은 색상 기준 - 시즌 개념 없음) ----
  var ARTIFACT_COLOR_ORDER = ["적색", "청색", "녹색", "무색", "황금색"]; // 적색,청색,녹색,무색,황금색
  GoombaBot.registerCommand("아티팩트", {
    category: "아티팩트", summary: "아티팩트 검색 (색상/효과/필요 아티팩트)", usage: ["!아티팩트 이름", "!아티팩트 도감"],
    detail: { title: F.emoji.artifact + " 아티팩트 검색", examples: ["!아티팩트 이름", "!아티팩트 도감", "!아티팩트 도감 적색"], features: ["!아티팩트 도감으로 색상별 전체 목록(시즌 구분 없음)", "색상 정보가 있으면 🟥🟦🟩⬜🟨로 표시합니다"] },
    execute: function (chat) {
      var args = chat.args;
      if (String(args[0]) === "도감") { runFieldCatalogCommand(chat, P.getArtifacts, "아티팩트", F.emoji.artifact, args[1], ["color", "색상"], ARTIFACT_COLOR_ORDER); return; }

      var keyword = args.join(" ").trim();
      if (!keyword) { chat.reply(F.usageBlock(["!아티팩트 이름", "!아티팩트 도감"])); return; }

      var all = P.getArtifacts();
      if (all.length === 0) { chat.reply(F.emoji.warn + " 아티팩트 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var exactMatches = findExactMatchesFast(all, keyword);

      if (exactMatches.length === 0) {
        var results = P.searchArtifacts(keyword);
        if (results.length === 0) { notFoundReply(chat, keyword, allNamesOf(all)); return; }
        var uniqueNamesArt = [];
        for (var ua = 0; ua < results.length; ua++) { var na = nameOf(results[ua]); if (uniqueNamesArt.indexOf(na) === -1) uniqueNamesArt.push(na); }
        if (uniqueNamesArt.length !== 1) {
          showSimilarNamesOnly(chat, keyword, results, "아티팩트");
          return;
        }
        exactMatches = results;
      }

      // ⚠️ 아티팩트도 시즌 개념을 안 쓴다 - 첫 번째 정확일치 항목만 보여준다.
      var item = exactMatches[0];
      var colorVal = extractField(item, ["color", "색상"]);
      var uniqueVal = extractField(item, ["unique", "is_unique", "유일"]);
      var requiredArtifacts = extractField(item, ["required_artifacts", "requiredArtifacts"]);

      var colorTag = colorVal ? F.colorTag(colorVal) : null;
      var uniqueMark = (uniqueVal === true || uniqueVal === "true" || uniqueVal === "유일") ? " (‼️유일)" : "";
      var infoLine = colorTag ? (colorTag + uniqueMark) : (uniqueMark ? uniqueMark.trim() : null);

      var reqLines = [];
      if (requiredArtifacts) reqLines.push(F.objectSummary(requiredArtifacts, "\n"));

      var text = formatDetailCard(F.emoji.artifact, item, {
        bodyField: "flavor_text", bodyFallback: ["description", "effect", "effects"],
        order: [],
        displayName: stripCategoryPrefix(nameOf(item)),
        infoLine: infoLine,
        sections: [{ title: "\uD83D\uDCCC 필요 아티팩트", lines: reqLines }]
      });
      chat.reply(SEARCH_ICON + " " + keyword + "\n\n" + text);
    }
  });

  // ---- !칭호 ----
  GoombaBot.registerCommand("칭호", {
    category: "정보", summary: "칭호 검색 (보유효과/획득방법/설명)", usage: ["!칭호 이름", "!칭호 도감"],
    detail: { title: F.emoji.title + " 칭호 검색", examples: ["!칭호 폭력", "!칭호 도감", "!칭호 도감 시즌1"], features: ["이름이 정확히 일치하면 바로 상세를 보여줍니다", "!칭호 도감으로 시즌별 전체 목록"] },
    execute: function (chat) {
      var args = chat.args;
      if (String(args[0]) === "도감") { runCatalogCommand(chat, P.getTitles, "칭호", F.emoji.title, args[1]); return; }

      var keyword = args.join(" ").trim();
      if (!keyword) { chat.reply(F.usageBlock(["!칭호 이름", "!칭호 도감"])); return; }

      var all = P.getTitles();
      if (all.length === 0) { chat.reply(F.emoji.warn + " 칭호 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var exactMatches = findExactMatchesFast(all, keyword);

      if (exactMatches.length === 0) {
        var results = P.searchTitles(keyword);
        if (results.length === 0) { notFoundReply(chat, keyword, allNamesOf(all)); return; }
        var uniqueNames = [];
        for (var u = 0; u < results.length; u++) { var n = nameOf(results[u]); if (uniqueNames.indexOf(n) === -1) uniqueNames.push(n); }
        if (uniqueNames.length !== 1) {
          showSimilarNamesOnly(chat, keyword, results, "칭호");
          return;
        }
        exactMatches = results; // 부분일치였지만 결국 이름 1개로 좁혀졌으니 정확일치처럼 그대로 처리
      }

      // ⚠️ 칭호는 시즌 개념을 안 쓴다 - 첫 번째 정확일치 항목만 보여준다.
      var item = exactMatches[0];
      var text = formatDetailCard(F.emoji.title, item, {
        bodyField: "description", bodyFallback: ["desc", "defaultHint"],
        order: ["achieveEffects", "equipEffects", "condition", "how_to_get", "acquisition"]
      });
      chat.reply(SEARCH_ICON + " " + keyword + "\n\n" + text);
    }
  });

  // ---- !아이템 (도감은 아이템 종류 기준) ----
  GoombaBot.registerCommand("아이템", {
    category: "정보", summary: "아이템 검색 (종류/설명/사용처/획득처)", usage: ["!아이템 아이템명", "!아이템 도감"],
    detail: { title: F.emoji.item + " 아이템 검색", examples: ["!아이템 켈틱류트", "!아이템 도감", "!아이템 도감 무기"], features: ["이름이 정확히 일치하면 바로 상세를 보여줍니다", "!아이템 도감으로 종류별 전체 목록"] },
    execute: function (chat) {
      var args = chat.args;
      if (String(args[0]) === "도감") { runFieldCatalogCommand(chat, P.getItems, "아이템", F.emoji.item, args[1], ["category", "type", "item_type"], null, F.itemCategoryLabel); return; }

      var keyword = args.join(" ").trim();
      if (!keyword) { chat.reply(F.usageBlock(["!아이템 아이템명", "!아이템 도감"])); return; }

      var all = P.getItems();
      if (all.length === 0) { chat.reply(F.emoji.warn + " 아이템 정보를 못 불러왔어요. 잠시 뒤 다시 시도해 주세요."); return; }

      var exactMatches = findExactMatchesFast(all, keyword);

      if (exactMatches.length === 0) {
        var results = P.searchItems(keyword);
        if (results.length === 0) { notFoundReply(chat, keyword, allNamesOf(all)); return; }
        showSimilarNamesOnly(chat, keyword, results, "아이템");
        return;
      }

      var item = exactMatches[0];
      var rawCategory = extractField(item, ["category", "type", "item_type"]);
      // ⚠️ 종류(category)는 내부 영문 코드(예: "Ingredient")일 수 있어서, 표시할 땐
      // 한글로 번역한 값을 별도 필드에 담아서 그 필드가 보이게 한다(원본 코드는 안 보여줌).
      if (rawCategory) item._categoryLabel = F.itemCategoryLabel(rawCategory);

      var rawGrade = extractField(item, ["grade", "rarity", "tier"]);
      var gradeIcon = rawGrade ? F.gradeEmoji(rawGrade) : null;

      var text = formatDetailCard(F.emoji.item, item, {
        bodyField: "description", bodyFallback: ["desc", "flavor_text", "effect", "effects"],
        order: ["_categoryLabel", "drop_location", "usage", "how_to_use", "used_for"],
        namePrefix: gradeIcon,
        gradeTag: rawGrade
      });
      chat.reply(SEARCH_ICON + " " + keyword + "\n\n" + text);
    }
  });
})();

module.exports = { GoombaBot: GoombaBot };







},{"../core/api.js":15,"../core/config.js":17,"../core/format.js":18,"../core/router.js":19,"../data/enchant-overrides.json":25}],15:[function(require,module,exports){

/**
 * core/api.js
 * ------------
 * Http.requestSync() 공통 래퍼(GoombaBot.http) + API 응답 파싱 공통 헬퍼
 * (toArray/extractField/fetchCached)를 담당한다.
 *
 * 실전에서 실제로 겪었던 Rhino 버그 2종을 미리 방어한다:
 *   1) ConsString 문제: Rhino에서 문자열을 "+"로 이어붙이면 java.lang.String이 아니라
 *      org.mozilla.javascript.ConsString이 되는데, 이걸 그대로 Http.requestSync에
 *      넘기면 ClassCastException이 납니다 -> url/method/header 값을 전부 String()으로
 *      강제 변환합니다.
 *   2) JavaException 래퍼 문제: Rhino가 자바 예외를 자기 것으로 한 번 더 감싸서 던지는데,
 *      감싸인 안쪽의 진짜 예외(예: HttpStatusException)에만 getStatusCode() 등이 있어서
 *      겉 포장에 대고 호출하면 못 찾습니다 -> getWrappedException()으로 벗겨서 검사합니다.
 */

var GoombaBot = require("./config.js").GoombaBot;
var GoombaBotConfig = require("./config.js").GoombaBotConfig;
require("./cache.js"); // GoombaBot.storage가 붙도록 로드만 시켜둠

GoombaBot.log = function (message) {
  try { Log.i("GoombaBot", message); } catch (e) {}
};

GoombaBot.http = (function () {
  var DEFAULT_TIMEOUT_MS = 9000;
  // ⚠️ 실기기 !진단 1에서 /runes가 timeout(JSON 파싱 문제가 아니라 요청 자체가 시간 안에
  // 안 끝남)로 확인됨 - 데이터양이 많은 룬처럼 무거운 응답을 위해 더 긴 타임아웃을 쓴다.
  var HEAVY_TIMEOUT_MS = 20000;

  // 응답 헤더 진단용 목록: [소문자 키, [찾을 헤더명 후보...]]
  var HEADER_INFO = [
    ["content-type", ["Content-Type", "content-type"]],
    ["server", ["Server", "server"]],
    ["cf-ray", ["CF-Ray", "cf-ray"]],
    ["cf-mitigated", ["CF-Mitigated", "cf-mitigated"]],
    ["x-relay-upstream-status", ["X-Relay-Upstream-Status", "x-relay-upstream-status"]],
    ["x-relay-duration-ms", ["X-Relay-Duration-Ms", "x-relay-duration-ms"]],
    ["x-relay-body-bytes", ["X-Relay-Body-Bytes", "x-relay-body-bytes"]],
    ["location", ["Location", "location"]],
    ["www-authenticate", ["WWW-Authenticate", "www-authenticate"]]
  ];

  function cloneHeaders(src) {
    var out = {}, key;
    if (!src) return out;
    for (key in src) { if (src.hasOwnProperty(key)) out[key] = String(src[key]); }
    return out;
  }

  function mergeHeaders(overrides) {
    var merged = cloneHeaders(GoombaBotConfig.httpHeaders);
    if (overrides) {
      for (var key in overrides) {
        if (overrides.hasOwnProperty(key)) merged[key] = String(overrides[key]);
      }
    }
    return merged;
  }

  function minimalHeaders() {
    return cloneHeaders(GoombaBotConfig.httpMinimalHeaders || GoombaBotConfig.httpHeaders);
  }

  function extractBodyText(doc) {
    var attempts = [];
    try {
      var t1 = doc.body().text();
      attempts.push({ method: "doc.body().text()", value: t1 });
      if (t1 && (t1.charAt(0) === "{" || t1.charAt(0) === "[")) return { text: t1, method: "doc.body().text()" };
    } catch (e1) {}
    try {
      var t2 = doc.text();
      attempts.push({ method: "doc.text()", value: t2 });
      if (t2 && (t2.charAt(0) === "{" || t2.charAt(0) === "[")) return { text: t2, method: "doc.text()" };
    } catch (e2) {}
    try {
      var t3 = String(doc);
      attempts.push({ method: "String(doc)", value: t3 });
      if (t3 && (t3.indexOf("{") !== -1 || t3.indexOf("[") !== -1)) return { text: t3, method: "String(doc)" };
    } catch (e3) {}
    return { text: attempts.length > 0 ? attempts[0].value : "", method: attempts.length > 0 ? attempts[0].method : "(모두 실패)", attempts: attempts };
  }

  function unwrapJavaException(err) {
    try {
      if (err && typeof err.getWrappedException === "function") {
        var inner = err.getWrappedException();
        if (inner) return inner;
      }
    } catch (ignore1) {}
    try {
      if (err && err.javaException) return err.javaException;
    } catch (ignore2) {}
    return err;
  }

  function describeError(err) {
    if (err === null || err === undefined) return "";
    var real = unwrapJavaException(err);
    try {
      if (real && typeof real.getMessage === "function") {
        var msg = real.getMessage();
        if (msg !== null && msg !== undefined && String(msg) !== "") return String(msg);
      }
    } catch (ignore) {}
    return String(err);
  }

  function extractStatusCode(err) {
    var real = unwrapJavaException(err);
    try {
      if (real && typeof real.getStatusCode === "function") return Number(real.getStatusCode());
    } catch (ignore1) {}
    try {
      var msg = describeError(err);
      var m = msg.match(/status[^\d]{0,10}(\d{3})/i);
      if (m) return parseInt(m[1], 10);
    } catch (ignore2) {}
    return null;
  }

  function isTimeoutError(err) {
    return /timeout|timed out/i.test(String(err === null || err === undefined ? "" : err));
  }

  function normalizeBodyText(raw) {
    var t = String(raw === null || raw === undefined ? "" : raw);
    if (t.length && t.charCodeAt(0) === 0xFEFF) t = t.substring(1);
    return t;
  }

  function hasJavaPackages() {
    try {
      if (typeof Packages === "undefined" || !Packages) return false;
      if (!Packages.java || !Packages.java.net || !Packages.java.net.URL) return false;
      return true;
    } catch (e) { return false; }
  }

  function hasJsoup() {
    try {
      if (typeof Packages === "undefined" || !Packages) return false;
      if (!Packages.org || !Packages.org.jsoup || !Packages.org.jsoup.Jsoup) return false;
      return true;
    } catch (e) { return false; }
  }

  /** 헤더 이름 후보를 순서대로 조회(대소문자 무관하게 잡기 위함) */
  function collectHeaders(getter) {
    var out = {};
    for (var i = 0; i < HEADER_INFO.length; i++) {
      var lk = HEADER_INFO[i][0], names = HEADER_INFO[i][1];
      for (var j = 0; j < names.length; j++) {
        try {
          var hv = getter(names[j]);
          if (hv !== null && hv !== undefined && String(hv) !== "") { out[lk] = String(hv); break; }
        } catch (he) {}
      }
    }
    return out;
  }

  /**
   * ⚠️ 2026-12-30-s3-v2.1 - 1순위 전송: Jsoup.connect()에 브라우저 헤더를 직접 설정.
   * 실기기 403 원인: 메신저봇R Http.requestSync 옵션의 headers가 적용되지 않아 Java 기본 UA
   * (Java/1.8.0_292)로 나갔고, Cloudflare 엣지가 "error code: 1010"(브라우저 시그니처 차단)으로
   * 403을 반환했다. Jsoup.connect는 connection.header("User-Agent", ...)를 확실히 적용한다.
   * 또 response.body()는 HTML 파싱 없이 원문 그대로라 JSON 안의 <br>·<span>이 보존된다.
   */
  function requestViaJsoup(url, timeoutMs, headers) {
    if (!hasJsoup()) throw new Error("Jsoup 사용 불가");
    var conn = Packages.org.jsoup.Jsoup.connect(String(url));
    try { conn.ignoreHttpErrors(true); } catch (e1) {}
    try { conn.ignoreContentType(true); } catch (e2) {}
    try { conn.followRedirects(true); } catch (e3) {}
    try { conn.maxBodySize(0); } catch (e4) {}
    conn.timeout(Number(timeoutMs));
    for (var key in headers) {
      if (headers.hasOwnProperty(key)) conn.header(String(key), String(headers[key]));
    }
    var res = conn.execute();
    var status = Number(res.statusCode());
    var body = "";
    try { body = String(res.body()); } catch (be) { body = ""; }
    var respHeaders = collectHeaders(function (name) { return res.header(String(name)); });
    return { status: status, body: normalizeBodyText(body), headers: respHeaders, via: "jsoup" };
  }

  function readJavaStream(stream) {
    var reader = new Packages.java.io.BufferedReader(new Packages.java.io.InputStreamReader(stream, "UTF-8"));
    var sb = new Packages.java.lang.StringBuilder();
    var line = reader.readLine();
    var first = true;
    while (line !== null) {
      if (!first) sb.append("\n");
      sb.append(line);
      first = false;
      line = reader.readLine();
    }
    reader.close();
    return String(sb.toString());
  }

  /**
   * ⚠️ 2순위 전송(폴백): java.net.URL.openConnection() + setRequestProperty()로
   * 브라우저 헤더를 직접 설정한다. loader.js가 GitHub b64 다운로드에 쓰는 경로와 같은 방식.
   */
  function requestViaUrlConnection(url, timeoutMs, headers) {
    if (!hasJavaPackages()) throw new Error("URLConnection 사용 불가");
    var conn = new Packages.java.net.URL(String(url)).openConnection();
    conn.setConnectTimeout(Number(timeoutMs));
    conn.setReadTimeout(Number(timeoutMs));
    try { conn.setInstanceFollowRedirects(true); } catch (f1) {}
    try { conn.setUseCaches(false); } catch (f2) {}
    var hdr = cloneHeaders(headers);
    // gzip은 Java가 자동 해제하지 못하는 경우가 있어 평문(identity)으로 받는다
    hdr["Accept-Encoding"] = "identity";
    for (var key in hdr) {
      if (hdr.hasOwnProperty(key)) conn.setRequestProperty(String(key), String(hdr[key]));
    }
    var status = Number(conn.getResponseCode());
    var stream = null;
    if (status >= 200 && status < 300) {
      try { stream = conn.getInputStream(); } catch (isErr) {}
    } else {
      try { stream = conn.getErrorStream(); } catch (esErr) {}
    }
    var body = stream ? readJavaStream(stream) : "";
    var respHeaders = collectHeaders(function (name) { return conn.getHeaderField(String(name)); });
    try { conn.disconnect(); } catch (d1) {}
    return { status: status, body: normalizeBodyText(body), headers: respHeaders, via: "URLConnection" };
  }

  /**
   * 3순위(최후 폴백): 메신저봇R API2 Http.requestSync. 일부 기기에서 headers 옵션이
   * 무시되어 Java UA로 나갈 수 있으므로 앞의 두 경로가 모두 실패했을 때만 쓴다.
   */
  function requestViaApiHttp(url, timeoutMs, headers) {
    if (typeof Http === "undefined" || !Http || typeof Http.requestSync !== "function") throw new Error("Http.requestSync 사용 불가");
    var doc = Http.requestSync({
      url: String(url),
      method: "GET",
      timeout: Number(timeoutMs),
      headers: cloneHeaders(headers)
    });
    var extracted = extractBodyText(doc);
    return { status: 200, body: normalizeBodyText(extracted.text), headers: {}, via: "Http.requestSync" };
  }

  var callCounts = {};
  /**
   * ⚠️ 2026-12-30-s3-v2.2 - 1순위 apiBase(원본 mabimobi.life 직접), 그다음 apiFallbackBases(중계 Worker).
   * 실기기에서 중계 Worker가 업스트림 403을 받아 원본 직접 호출을 1순위로 두고, 실패하면 중계로 폴백한다.
   */
  function apiBases() {
    var out = [];
    var i;
    if (GoombaBotConfig.apiBase) out.push(String(GoombaBotConfig.apiBase));
    var extra = GoombaBotConfig.apiFallbackBases || [];
    for (i = 0; i < extra.length; i++) {
      if (extra[i] && out.join("|").indexOf(String(extra[i])) === -1) out.push(String(extra[i]));
    }
    return out;
  }
  function recordCall(url) {
    var key = String(url);
    // ⚠️ 2026-12-30-s3-v2.3 - 미러(raw.githubusercontent.com/data/live/파일명) 호출은
    // 해당 API 경로(/runes 등)로 집계해서 !속도진단의 누적 호출 횟수가 기존과 같이 보이게 한다.
    var mirrorBase = String(GoombaBotConfig.apiMirrorBase || "");
    if (mirrorBase && key.indexOf(mirrorBase) === 0) {
      var mfile = key.substring(mirrorBase.length).replace(/^\/+/, "").split("?")[0];
      var mmap = GoombaBotConfig.apiMirrorMap || {};
      for (var mp in mmap) {
        if (mmap.hasOwnProperty(mp) && String(mmap[mp]) === mfile) { key = mp; break; }
      }
      callCounts[key] = (callCounts[key] || 0) + 1;
      return;
    }
    var bases = apiBases();
    for (var i = 0; i < bases.length; i++) {
      if (key.indexOf(bases[i]) === 0) { key = key.substring(bases[i].length); break; }
    }
    key = key.split("?")[0];
    callCounts[key] = (callCounts[key] || 0) + 1;
  }

  function isOkStatus(status) { return status >= 200 && status < 300; }

  /**
   * 실제 요청 실행: 성공(2xx)할 때까지 브라우저 헤더를 확실히 싣는 경로를 순서대로 시도한다.
   *  1) Jsoup.connect + 헤더 직접 설정 (기본)
   *  2) URLConnection + 같은 헤더
   *  3) Http.requestSync (앞의 자바 HTTP 경로 자체가 예외로 실패했을 때만 최후 폴백)
   * HTTP 응답이 이미 돌아온 경우(403 등)는 2번까지 확인하고 멈춘다(같은 자바 HTTP 스택이라
   * Http.requestSync로 다시 보내도 결과가 같고, 무의미한 중복 요청을 줄이기 위함).
   * 타임아웃이면 불필요한 중복 대기를 피하기 위해 바로 중단한다(호출부가 더 긴 타임아웃으로 1회 재시도).
   */
  function performRequest(url, timeoutMs, headers, options) {
    options = options || {};
    var attempts = [];
    var best = null;
    var firstError = null;
    var timedOut = false;
    var gotHttpResponse = false;

    function remember(res, err) {
      if (res) {
        gotHttpResponse = true;
        attempts.push({ via: res.via, status: res.status, ok: isOkStatus(res.status) });
        if (isOkStatus(res.status)) return true;
        if (!best || (best.status !== 403 && res.status === 403)) best = res;
        return false;
      }
      var st = extractStatusCode(err);
      attempts.push({ via: "?", status: st, ok: false, error: describeError(err) });
      if (isTimeoutError(describeError(err))) timedOut = true;
      if (!firstError) firstError = err;
      return false;
    }

    if (!options.skipJsoup) {
      try {
        var r1 = requestViaJsoup(url, timeoutMs, headers);
        if (remember(r1)) return finish(r1, attempts);
        if (timedOut) return finishFailed(best, firstError, attempts);
      } catch (e1) { remember(null, e1); if (timedOut) return finishFailed(best, firstError, attempts); }
    }

    if (!options.skipUrlConnection && hasJavaPackages()) {
      try {
        var r2 = requestViaUrlConnection(url, timeoutMs, headers);
        if (remember(r2)) return finish(r2, attempts);
        if (timedOut) return finishFailed(best, firstError, attempts);
      } catch (e2) { remember(null, e2); if (timedOut) return finishFailed(best, firstError, attempts); }
    }

    if (!gotHttpResponse) {
      try {
        var r3 = requestViaApiHttp(url, timeoutMs, headers);
        if (remember(r3)) return finish(r3, attempts);
      } catch (e3) { remember(null, e3); }
    }

    return finishFailed(best, firstError, attempts);
  }

  function finish(res, attempts) {
    res.ok = true;
    res.error = null;
    res.attempts = attempts;
    return res;
  }

  function finishFailed(best, firstError, attempts) {
    var out;
    if (best) {
      out = { ok: false, status: best.status, body: best.body || "", headers: best.headers || {}, via: best.via };
    } else {
      out = { ok: false, status: null, body: "", headers: {}, via: attempts.length ? attempts[attempts.length - 1].via : "none" };
    }
    var bodyPreview = out.body ? String(out.body).replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "").substring(0, 120) : "";
    if (out.status !== null && out.status !== undefined) {
      out.error = "HTTP " + out.status + (bodyPreview ? " 응답: " + bodyPreview : "");
    } else {
      out.error = firstError ? describeError(firstError) : "HTTP 요청 실패";
    }
    out.attempts = attempts;
    return out;
  }

  function getJsonFromUrl(url, options) {
    options = options || {};
    url = String(url);
    var timeoutMs = options.timeout || DEFAULT_TIMEOUT_MS;
    recordCall(url);
    var res = performRequest(url, timeoutMs, mergeHeaders(options.headers), options);
    if (!res.ok) {
      // timeout이면 - 원인이 파싱이 아니라 요청 자체가 늦게 끝나는 것이므로, 더 긴
      // 타임아웃으로 한 번만 더 시도한다 (일시적 네트워크/업스트림 지연 대응).
      if (!options._retried && isTimeoutError(res.error)) {
        GoombaBot.log("[GoombaBot] timeout - 더 긴 대기시간으로 재시도: " + url);
        return getJsonFromUrl(url, {
          method: options.method, headers: options.headers,
          timeout: Math.max(timeoutMs * 2, HEAVY_TIMEOUT_MS),
          _retried: true
        });
      }
      throw new Error(
        "[GoombaBot] HTTP 요청 실패" + (res.status !== null && res.status !== undefined ? " (HTTP " + res.status + ")" : "") +
        ": " + url + " - " + (res.error || "알 수 없는 오류")
      );
    }
    try {
      return JSON.parse(res.body);
    } catch (parseError) {
      var preview = res.body ? String(res.body).substring(0, 200) : "(빈 응답)";
      throw new Error("[GoombaBot] JSON 파싱 실패 (" + res.via + "): " + url + " - 응답 미리보기: " + preview);
    }
  }

  /**
   * apiBases() 순서(원본 직접 → 중계 Worker)로 path를 붙여 요청한다 - 대부분의 기존 코드가 쓰는 방식.
   * ⚠️ 2026-12-30-s3-v2.2 - 1순위가 실패(403/타임아웃/파싱오류)하면 다음 베이스로 자동 폴백한다.
   * 모든 베이스가 실패하면 각 베이스의 오류 문구를 모두 담아 던진다("HTTP 403" 문구가 그대로
   * 포함되므로 도감 보관본 폴백/진단 표시도 기존과 동일하게 동작).
   */
  // =========================================================================
  // 2026-12-30-s3-v2.3 - GitHub Actions 미러(data/live/*.json) 1순위 읽기
  // -------------------------------------------------------------------------
  // 실기기에서 원본(mabimobi.life)도 중계 Worker도 Cloudflare 403 이 나와서,
  // GitHub Actions 가 20분마다 원본 11개 엔드포인트를 받아 커밋하는 data/live/*.json 을
  // raw.githubusercontent.com 에서 1순위로 읽는다. 미러가 없거나 실패하면 기존 코드
  // 그대로 원본(apiBase) → 중계(apiFallbackBases) 순으로 자동 폴백한다.
  // =========================================================================
  var mirrorMemory = {}; // pathname -> { at, data } (시세는 페이지 요청이 여러 번이라 재다운로드 방지)
  var MIRROR_MEMO_TTL_MS = 60 * 1000;

  function splitMirrorPath(path) {
    var p = String(path);
    var qi = p.indexOf("?");
    if (qi === -1) return { pathname: p, query: "" };
    return { pathname: p.substring(0, qi), query: p.substring(qi + 1) };
  }

  function parseQueryString(query) {
    var out = {};
    if (!query) return out;
    var parts = String(query).split("&");
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      var eq = part.indexOf("=");
      var k = eq === -1 ? part : part.substring(0, eq);
      var v = eq === -1 ? "" : part.substring(eq + 1);
      try { v = decodeURIComponent(String(v).replace(/\+/g, " ")); } catch (e1) {}
      try { k = decodeURIComponent(k); } catch (e2) {}
      out[k] = v;
    }
    return out;
  }

  /** path(쿼리 포함 가능)가 미러 대상이면 { pathname, query, file } 을 돌려준다. 아니면 null. */
  function mirrorEntryFor(path) {
    var map = GoombaBotConfig.apiMirrorMap || {};
    if (!map || !GoombaBotConfig.apiMirrorBase) return null;
    var sp = splitMirrorPath(path);
    if (!map.hasOwnProperty(sp.pathname)) return null;
    return { pathname: sp.pathname, query: sp.query, file: String(map[sp.pathname]) };
  }

  function mirrorUrlFor(file) {
    var base = String(GoombaBotConfig.apiMirrorBase || "");
    if (!base) return null;
    if (base.charAt(base.length - 1) === "/") base = base.substring(0, base.length - 1);
    return base + "/" + String(file);
  }

  /** 미러 응답이 유효한 JSON 이고 비어 있지 않은지. 배열 필드가 있으면 그중 하나라도 내용이 있어야 한다. */
  function isUsableMirrorData(data) {
    if (data === null || data === undefined) return false;
    if (Object.prototype.toString.call(data) === "[object Array]") return data.length > 0;
    if (typeof data !== "object") return false;
    var hasArray = false, hasItem = false, hasScalar = false;
    for (var k in data) {
      if (!data.hasOwnProperty(k)) continue;
      var v = data[k];
      if (Object.prototype.toString.call(v) === "[object Array]") {
        hasArray = true;
        if (v.length > 0) hasItem = true;
      } else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        hasScalar = true;
      }
    }
    if (hasArray) return hasItem;
    return hasScalar;
  }

  /**
   * 미러 스냅샷에 쿼리를 적용한다.
   * - /market/prices?search=... → 이름 부분일치 필터(원본 API와 같은 동작)
   * - limit/offset → items 배열을 잘라서 반환
   *   (봇의 fetchAllMarketPrices 는 limit=200&offset=0,200,400... 으로 페이지를 끝까지 읽는다.
   *    미러는 전 품목 스냅샷을 하나의 파일로 갖고 있으므로 여기서 페이지 슬라이스를 만든다)
   * 원본 데이터 객체를 변형하지 않고 새 객체를 만들어 돌려준다.
   */
  function applyMirrorQuery(pathname, query, data) {
    if (!query) return data;
    var q = parseQueryString(query);
    var items = null;
    if (Object.prototype.toString.call(data) === "[object Array]") items = data;
    else if (data && data.items && Object.prototype.toString.call(data.items) === "[object Array]") items = data.items;
    if (!items) return data;

    var search = q.search;
    if (pathname === "/market/prices" && search !== undefined && String(search) !== "") {
      var needle = String(search).toLowerCase();
      var filtered = [];
      for (var i = 0; i < items.length; i++) {
        var nm = String((items[i] && items[i].name) || "").toLowerCase();
        if (nm.indexOf(needle) !== -1) filtered.push(items[i]);
      }
      var outS = {};
      for (var ks in data) { if (data.hasOwnProperty(ks)) outS[ks] = data[ks]; }
      outS.items = filtered;
      outS.total = filtered.length;
      return outS;
    }

    var hasLimit = q.limit !== undefined && String(q.limit) !== "";
    var hasOffset = q.offset !== undefined && String(q.offset) !== "";
    if (!hasLimit && !hasOffset) return data;

    var limit = hasLimit ? parseInt(q.limit, 10) : items.length;
    var offset = hasOffset ? parseInt(q.offset, 10) : 0;
    if (isNaN(limit) || limit < 0) limit = items.length;
    if (isNaN(offset) || offset < 0) offset = 0;
    // 원본 API 는 /market/prices 의 limit 를 500 으로 제한한다
    if (pathname === "/market/prices" && limit > 500) limit = 500;
    var sliced = items.slice(offset, offset + limit);
    var out = {};
    for (var k in data) { if (data.hasOwnProperty(k)) out[k] = data[k]; }
    out.items = sliced;
    return out;
  }

  /** 미러 파일을 실제로 받아 파싱한다. 실패하면 예외를 던진다(호출부가 원본/중계로 폴백). */
  function loadMirrorData(entry, timeoutMs, options) {
    options = options || {};
    var url = mirrorUrlFor(entry.file);
    if (!url) throw new Error("[GoombaBot] 미러 주소 없음");
    var useMemo = entry.pathname === "/market/prices";
    if (useMemo) {
      var memo = mirrorMemory[entry.pathname];
      if (memo && (Date.now() - memo.at) < MIRROR_MEMO_TTL_MS) return memo.data;
    }
    var t = timeoutMs || DEFAULT_TIMEOUT_MS;
    recordCall(url);
    var res = performRequest(url, t, mergeHeaders(options.headers), options);
    if (!res.ok) {
      if (!options._mirrorRetried && isTimeoutError(res.error)) {
        GoombaBot.log("[GoombaBot] 미러 timeout - 더 긴 대기시간으로 재시도: " + url);
        var retryOpts = {};
        for (var rk in options) { if (options.hasOwnProperty(rk)) retryOpts[rk] = options[rk]; }
        retryOpts._mirrorRetried = true;
        return loadMirrorData(entry, Math.max(t * 2, HEAVY_TIMEOUT_MS), retryOpts);
      }
      throw new Error("[GoombaBot] 미러 HTTP 요청 실패" + (res.status !== null && res.status !== undefined ? " (HTTP " + res.status + ")" : "") + ": " + url + " - " + (res.error || "알 수 없는 오류"));
    }
    var data;
    try {
      data = JSON.parse(res.body);
    } catch (parseError) {
      var preview = res.body ? String(res.body).substring(0, 120) : "(빈 응답)";
      throw new Error("[GoombaBot] 미러 JSON 파싱 실패 (" + res.via + "): " + url + " - 응답 미리보기: " + preview);
    }
    if (!isUsableMirrorData(data)) throw new Error("[GoombaBot] 미러 응답이 비어 있음: " + url);
    if (useMemo) mirrorMemory[entry.pathname] = { at: Date.now(), data: data };
    return data;
  }

  function getJsonFromMirror(entry, options) {
    options = options || {};
    var url = mirrorUrlFor(entry.file);
    var data = loadMirrorData(entry, options.timeout || DEFAULT_TIMEOUT_MS, options);
    var out = applyMirrorQuery(entry.pathname, entry.query, data);
    if (!isUsableMirrorData(out)) throw new Error("[GoombaBot] 미러 응답이 비어 있음: " + url);
    return out;
  }

  function getJson(path, options) {
    path = String(path);
    // ⚠️ 2026-12-30-s3-v2.3 - 1순위: GitHub Actions 미러(raw.githubusercontent.com)
    var mirrorEntry = mirrorEntryFor(path);
    var mirrorError = null;
    if (mirrorEntry) {
      try {
        return getJsonFromMirror(mirrorEntry, options);
      } catch (e0) {
        mirrorError = describeError(e0);
        GoombaBot.log("[GoombaBot] 미러 경로 실패 - 원본/중계로 폴백: " + path + " : " + mirrorError);
      }
    }
    // 2순위 원본(apiBase) → 3순위 중계(apiFallbackBases)
    var bases = apiBases();
    var errors = [];
    for (var i = 0; i < bases.length; i++) {
      try {
        return getJsonFromUrl(bases[i] + path, options);
      } catch (e) {
        errors.push(describeError(e));
        GoombaBot.log("[GoombaBot] API 경로 실패 (" + bases[i] + "): " + describeError(e));
      }
    }
    var allErrors = errors.slice(0);
    if (mirrorError) allErrors.unshift("미러: " + mirrorError);
    throw new Error("[GoombaBot] HTTP 요청 실패: " + allErrors.join(" / "));
  }

  /**
   * !진단 전용 - 추측이 아니라 실제 응답 구조를 그대로 보여준다.
   * 실패 시에도 상태코드·응답 헤더(X-Relay-* 등)·본문 앞뒤를 돌려준다.
   */
  function inspectOnce(base, path, timeoutMs) {
    var url = String(base) + String(path);
    recordCall(url);
    var res = performRequest(url, timeoutMs || DEFAULT_TIMEOUT_MS, mergeHeaders(null), {});
    if (!res.ok) {
      var failBody = res.body ? String(res.body) : "";
      return {
        ok: false, stage: "request", url: url, statusCode: res.status, error: res.error,
        via: res.via, responseHeaders: res.headers || {}, attempts: res.attempts || [],
        bodyHead: failBody ? failBody.substring(0, 200) : undefined,
        bodyTail: failBody.length > 200 ? failBody.substring(Math.max(0, failBody.length - 200)) : undefined
      };
    }

    var extracted;
    try {
      extracted = extractBodyTextFromText(res.body);
    } catch (extractError) {
      return { ok: false, stage: "extract", url: url, error: describeError(extractError) };
    }

    var parsed;
    try {
      parsed = JSON.parse(extracted.text);
    } catch (parseError) {
      var fullText = extracted.text ? String(extracted.text) : "";
      var head = fullText.substring(0, 200);
      var tail = fullText.length > 200 ? fullText.substring(Math.max(0, fullText.length - 200)) : "";
      return {
        ok: false, stage: "parse", url: url, error: describeError(parseError),
        bodyLength: fullText.length,
        bodyHead: fullText ? head : "(빈 응답)",
        bodyTail: tail
      };
    }

    var topType = Object.prototype.toString.call(parsed) === "[object Array]" ? "array" : (typeof parsed === "object" ? "object" : typeof parsed);
    var topKeys = topType === "object" ? Object.keys(parsed) : null;
    var arr = GoombaBot.http.toArray(parsed);
    var firstItemKeys = (arr.length > 0 && arr[0] && typeof arr[0] === "object") ? Object.keys(arr[0]) : null;
    var debugInfo = (parsed && typeof parsed === "object" && parsed._debug) ? parsed._debug : null;

    return {
      ok: true, stage: "done", url: url, topType: topType, topKeys: topKeys, arrayCount: arr.length,
      firstItemKeys: firstItemKeys, debugInfo: debugInfo, via: res.via, responseHeaders: res.headers || {}
    };
  }

  /**
   * ⚠️ 2026-12-30-s3-v2.3 - !진단 전용 미러 점검: raw.githubusercontent.com 의 data/live/*.json 을
   * 실제로 받아(응답 본문을 모두 받아 JSON.parse) 검사한다. 실패하면 ok:false 를 돌려주고
   * inspect() 가 기존 원본/중계 경로로 폴백한다.
   */
  function inspectMirrorOnce(entry, timeoutMs) {
    var url = mirrorUrlFor(entry.file);
    recordCall(url);
    var res = performRequest(url, timeoutMs || DEFAULT_TIMEOUT_MS, mergeHeaders(null), {});
    if (!res.ok) {
      var failBody = res.body ? String(res.body) : "";
      return {
        ok: false, stage: "mirror-request", url: url, statusCode: res.status, error: res.error,
        via: res.via, mirror: true, responseHeaders: res.headers || {}, attempts: res.attempts || [],
        bodyHead: failBody ? failBody.substring(0, 200) : undefined,
        bodyTail: failBody.length > 200 ? failBody.substring(Math.max(0, failBody.length - 200)) : undefined
      };
    }
    var parsed;
    try {
      parsed = JSON.parse(res.body);
    } catch (parseError) {
      var fullText = res.body ? String(res.body) : "";
      return {
        ok: false, stage: "mirror-parse", url: url, error: describeError(parseError), mirror: true,
        bodyLength: fullText.length, bodyHead: fullText ? fullText.substring(0, 200) : "(빈 응답)"
      };
    }
    if (!isUsableMirrorData(parsed)) {
      return { ok: false, stage: "mirror-empty", url: url, error: "미러 응답이 비어 있음", mirror: true, via: res.via, responseHeaders: res.headers || {} };
    }
    var shaped = applyMirrorQuery(entry.pathname, entry.query, parsed);
    var topType = Object.prototype.toString.call(shaped) === "[object Array]" ? "array" : (typeof shaped === "object" ? "object" : typeof shaped);
    var topKeys = topType === "object" ? Object.keys(shaped) : null;
    var arr = GoombaBot.http.toArray(shaped);
    var firstItemKeys = (arr.length > 0 && arr[0] && typeof arr[0] === "object") ? Object.keys(arr[0]) : null;
    return {
      ok: true, stage: "done", url: url, topType: topType, topKeys: topKeys, arrayCount: arr.length,
      firstItemKeys: firstItemKeys, debugInfo: null, via: res.via, mirror: true, responseHeaders: res.headers || {}
    };
  }

  /** ⚠️ 2026-12-30-s3-v2.3 - 1순위 미러(raw.githubusercontent.com) → 2순위 원본 → 3순위 중계 Worker.
   *  전부 실패하면 미러 실패 결과를 돌려주고, 그 안에 fallback(원본/중계 첫 실패)을 담는다. */
  function inspect(path, timeoutMs) {
    var mirror = mirrorEntryFor(path);
    var firstFail = null;
    if (mirror) {
      var mr = inspectMirrorOnce(mirror, timeoutMs);
      if (mr.ok) return mr;
      firstFail = mr;
    }
    var bases = apiBases();
    for (var i = 0; i < bases.length; i++) {
      var r = inspectOnce(bases[i], path, timeoutMs);
      if (r.ok) { r.mirrorFailed = firstFail ? firstFail.stage : null; return r; }
      if (!firstFail) firstFail = r;
      else if (firstFail.mirror && !firstFail.fallback) {
        firstFail.fallback = { url: r.url, stage: r.stage, statusCode: r.statusCode, via: r.via, error: r.error };
      }
    }
    return firstFail;
  }

  function extractBodyTextFromText(text) {
    return { text: normalizeBodyText(text), method: "raw-body" };
  }

  /**
   * jsoup을 완전히 우회하는 1순위 방법 - Java의 URLConnection/InputStream을 LiveConnect로
   * 직접 사용한다. 실패하면 예외를 던진다(호출부에서 2순위로 넘어감).
   */
  function fetchViaJavaUrlConnection(url, timeoutMs, headers) {
    var res = requestViaUrlConnection(String(url), timeoutMs || 15000, headers ? cloneHeaders(headers) : mergeHeaders(null));
    if (!isOkStatus(res.status)) throw new Error("HTTP " + res.status + (res.body ? " " + String(res.body).substring(0, 80) : ""));
    return res.body;
  }

  /**
   * JSON이 아니라 순수 텍스트(예: GitHub의 코드 파일 원문)를 그대로 받아온다.
   */
  function getRawText(url, timeoutMs) {
    var t = timeoutMs || DEFAULT_TIMEOUT_MS;
    var urlStr = String(url);
    recordCall(urlStr);
    var res = performRequest(urlStr, t, mergeHeaders(null), {});
    if (res.ok) return res.body;
    throw new Error("[GoombaBot] 텍스트 요청 실패" + (res.status !== null && res.status !== undefined ? " (HTTP " + res.status + ")" : "") + ": " + urlStr + " - " + (res.error || "알 수 없는 오류"));
  }

  /**
   * !HTTP진단 전용: 임의 URL을 주어진 헤더 세트 그대로 1회 요청해 상태·헤더·본문을 돌려준다.
   * 헤더 비교 실험(브라우저 UA vs Java UA 등)에 쓴다.
   */
  function probe(url, options) {
    options = options || {};
    var headers = options.headers ? cloneHeaders(options.headers) : mergeHeaders(null);
    recordCall(String(url));
    var res = performRequest(String(url), options.timeout || DEFAULT_TIMEOUT_MS, headers, { tryMinimalHeaders: false, skipUrlConnection: !!options.skipUrlConnection });
    return { ok: !!res.ok, status: res.status, via: res.via, headers: res.headers || {}, body: res.body || "", error: res.error || null, attempts: res.attempts || [] };
  }

  /**
   * ⚠️ 공식공지/이벤트/업데이트(officialnews.js) 전용 - Worker가 base64로 감싼
   * 응답({b64:"..."})을 풀어서 inspect()와 똑같은 형태로 돌려준다.
   */
  function inspectBase64WrappedOnce(base, path, timeoutMs) {
    var url = String(base) + String(path);
    recordCall(url);
    var res = performRequest(url, timeoutMs || DEFAULT_TIMEOUT_MS, mergeHeaders(null), {});
    if (!res.ok) {
      var failBody = res.body ? String(res.body) : "";
      return {
        ok: false, stage: "request", url: url, statusCode: res.status, error: res.error,
        via: res.via, responseHeaders: res.headers || {}, attempts: res.attempts || [],
        bodyHead: failBody ? failBody.substring(0, 200) : undefined
      };
    }

    var outer;
    try {
      outer = JSON.parse(res.body);
    } catch (parseError) {
      var fullText = res.body ? String(res.body) : "";
      return {
        ok: false, stage: "parse(outer/b64래퍼)", url: url, error: describeError(parseError),
        bodyLength: fullText.length,
        bodyHead: fullText ? fullText.substring(0, 200) : "(빈 응답)",
        bodyTail: fullText.length > 200 ? fullText.substring(Math.max(0, fullText.length - 200)) : ""
      };
    }

    if (!outer || typeof outer.b64 !== "string") {
      return { ok: false, stage: "b64필드없음", url: url, error: "응답에 b64 필드가 없습니다(래핑 형식이 예상과 다름)" };
    }

    var parsed;
    try {
      var decodedText = GoombaBot.http.base64Decode(outer.b64);
      parsed = JSON.parse(decodedText);
    } catch (decodeError) {
      return { ok: false, stage: "parse(디코딩후)", url: url, error: describeError(decodeError) };
    }

    var topType = Object.prototype.toString.call(parsed) === "[object Array]" ? "array" : (typeof parsed === "object" ? "object" : typeof parsed);
    var topKeys = topType === "object" ? Object.keys(parsed) : null;
    var arr = GoombaBot.http.toArray(parsed);
    var firstItemKeys = (arr.length > 0 && arr[0] && typeof arr[0] === "object") ? Object.keys(arr[0]) : null;
    var firstItemTitle = (arr.length > 0 && arr[0] && arr[0].title) ? String(arr[0].title) : null;
    var debugInfo = (parsed && typeof parsed === "object" && parsed._debug) ? parsed._debug : null;

    return {
      ok: true, stage: "done", url: url, topType: topType, topKeys: topKeys, arrayCount: arr.length,
      firstItemKeys: firstItemKeys, firstItemTitle: firstItemTitle, debugInfo: debugInfo, via: res.via
    };
  }

  /** ⚠️ 2026-12-30-s3-v2.2 - 원본 직접 → 중계 Worker 순서로 시도 */
  function inspectBase64Wrapped(path, timeoutMs) {
    var bases = apiBases();
    var firstFail = null;
    for (var i = 0; i < bases.length; i++) {
      var r = inspectBase64WrappedOnce(bases[i], path, timeoutMs);
      if (r.ok) return r;
      if (!firstFail) firstFail = r;
    }
    return firstFail;
  }

  /**
   * 순수 JavaScript(ES5)로 직접 구현한 base64 디코더 - loader.js와 완전히 동일한 구현.
   * !굼바봇 업데이트(botcontrol.js)가 GitHub의 코드 파일을 받아서 디코딩할 때 쓴다.
   */
  function base64Decode(b64) {
    var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
    var str = String(b64).replace(/[^A-Za-z0-9\+\/\=]/g, "");
    var output = [];
    var enc1, enc2, enc3, enc4;
    var i = 0;

    while (i < str.length) {
      enc1 = chars.indexOf(str.charAt(i++));
      enc2 = chars.indexOf(str.charAt(i++));
      enc3 = chars.indexOf(str.charAt(i++));
      enc4 = chars.indexOf(str.charAt(i++));

      var chr1 = (enc1 << 2) | (enc2 >> 4);
      var chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
      var chr3 = ((enc3 & 3) << 6) | enc4;

      output.push(String.fromCharCode(chr1));
      if (enc3 !== 64) output.push(String.fromCharCode(chr2));
      if (enc4 !== 64) output.push(String.fromCharCode(chr3));
    }

    var byteStr = output.join("");
    var result = "";
    var j = 0;
    while (j < byteStr.length) {
      var c1 = byteStr.charCodeAt(j);
      if (c1 < 0x80) {
        result += String.fromCharCode(c1);
        j++;
      } else if (c1 >= 0xC0 && c1 < 0xE0) {
        var c2 = byteStr.charCodeAt(j + 1);
        result += String.fromCharCode(((c1 & 0x1F) << 6) | (c2 & 0x3F));
        j += 2;
      } else if (c1 >= 0xE0 && c1 < 0xF0) {
        var c2b = byteStr.charCodeAt(j + 1);
        var c3b = byteStr.charCodeAt(j + 2);
        result += String.fromCharCode(((c1 & 0x0F) << 12) | ((c2b & 0x3F) << 6) | (c3b & 0x3F));
        j += 3;
      } else {
        var c2c = byteStr.charCodeAt(j + 1);
        var c3c = byteStr.charCodeAt(j + 2);
        var c4c = byteStr.charCodeAt(j + 3);
        var codepoint = ((c1 & 0x07) << 18) | ((c2c & 0x3F) << 12) | ((c3c & 0x3F) << 6) | (c4c & 0x3F);
        codepoint -= 0x10000;
        result += String.fromCharCode(0xD800 + (codepoint >> 10), 0xDC00 + (codepoint & 0x3FF));
        j += 4;
      }
    }
    return result;
  }

  // Catalog-only fallback for the 4 smaller catalogs. A 403 is never treated as a successful live response.
  // ⚠️ 2026-12-30-s3-v2.1 - "/runes"는 여기서 더 이상 GitHub 옛 보관본(1,764건, 만료)을 쓰지 않는다.
  // 룬은 search.js의 EMBEDDED_RUNES_S3(최신 2,148건) 내장 폴백이 전담한다.
  var catalogSnapshots = {"/rune-words/catalog":{"label":"룬워드","key":"words","count":198,"fetchedAt":"2026-10-26T19:46:54.705Z","url":"https://raw.githubusercontent.com/schl410-hub/GoombaBot/main/data/catalog-snapshots/2026-10-27-0446/rune-words-catalog.json"},"/enchants":{"label":"인챈트","key":null,"count":80,"fetchedAt":"2026-10-26T19:46:55.974Z","url":"https://raw.githubusercontent.com/schl410-hub/GoombaBot/main/data/catalog-snapshots/2026-10-27-0446/enchants.json"},"/artifacts":{"label":"아티팩트","key":null,"count":36,"fetchedAt":"2026-10-26T19:46:57.008Z","url":"https://raw.githubusercontent.com/schl410-hub/GoombaBot/main/data/catalog-snapshots/2026-10-27-0446/artifacts.json"},"/titles/catalog":{"label":"칭호","key":"titles","count":280,"fetchedAt":"2026-10-26T19:46:58.635Z","url":"https://raw.githubusercontent.com/schl410-hub/GoombaBot/main/data/catalog-snapshots/2026-10-27-0446/titles-catalog.json"}};
  var catalogStateKey = "catalog_sources_v1";
  var catalogSources = null;
  function sources() {
    if (!catalogSources) catalogSources = GoombaBot.storage.readStale(catalogStateKey) || {};
    return catalogSources;
  }
  function markCatalog(path) {
    if (!catalogSnapshots.hasOwnProperty(path)) return;
    GoombaBot._catalogLastPath = path;
    GoombaBot._catalogUsed = GoombaBot._catalogUsed || {};
    GoombaBot._catalogUsed[path] = true;
  }
  function saveSource(path, value) {
    sources()[path] = value;
    try { GoombaBot.storage.write(catalogStateKey, sources()); }
    catch (storageError) { GoombaBot.log("도감 출처 저장 실패: " + storageError); }
    markCatalog(path);
  }
  GoombaBot.catalogFallback = {
    mark: markCatalog,
    sources: sources,
    notes: function () {
      var notes = [], used = GoombaBot._catalogUsed || {}, all = sources();
      for (var path in used) {
        if (used.hasOwnProperty(path) && all[path] && all[path].source === "snapshot") {
          notes.push("⚠ " + catalogSnapshots[path].label + ": 원본 403으로 GitHub 보관본 사용 (수집: " + all[path].fetchedAt + ")");
        }
      }
      return notes;
    }
  };
  var liveGetJson = getJson;
  getJson = function (path, options) {
    path = String(path);
    var snapshot = catalogSnapshots.hasOwnProperty(path) ? catalogSnapshots[path] : null;
    try {
      var data = liveGetJson(path, options);
      if (snapshot) saveSource(path, { source: "live", checkedAt: new Date().toISOString() });
      return data;
    } catch (liveError) {
      if (!snapshot || !/HTTP 403\b/.test(String(liveError))) throw liveError;
      try {
        var envelope = JSON.parse(getRawText(snapshot.url, 20000));
        var fetched = Date.parse(envelope.fetchedAt);
        var age = Date.now() - fetched;
        var rows = envelope.data;
        if (snapshot.key) rows = rows && rows[snapshot.key];
        if (envelope.path !== path || envelope.fetchedAt !== snapshot.fetchedAt ||
            !isFinite(fetched) || age < -300000 || age > 7 * 24 * 60 * 60 * 1000 ||
            Object.prototype.toString.call(rows) !== "[object Array]" || rows.length !== snapshot.count) {
          throw new Error("보관본 경로/수집 시각/건수 검증 실패 또는 7일 유효기간 만료");
        }
        saveSource(path, { source: "snapshot", fetchedAt: envelope.fetchedAt, reason: "HTTP 403" });
        GoombaBot.log("원본 403 - 도감 보관본 사용: " + path + " / " + envelope.fetchedAt);
        return envelope.data;
      } catch (snapshotError) {
        throw new Error(String(liveError) + " / 보관본 조회도 실패: " + String(snapshotError));
      }
    }
  };

  return {
    getJson: getJson, getJsonFromUrl: getJsonFromUrl, getRawText: getRawText, inspect: inspect,
    inspectBase64Wrapped: inspectBase64Wrapped, base64Decode: base64Decode, callCounts: callCounts,
    probe: probe,
    resetMirrorCache: function () { mirrorMemory = {}; }
  };
})();

// ---- API 응답 파싱 공통 헬퍼 (commands/*.js가 공용으로 씀) ----
GoombaBot.http.toArray = function (json, preferredKey) {
  if (!json) return [];
  if (Object.prototype.toString.call(json) === "[object Array]") return json;
  if (typeof json !== "object") return [];

  // 0순위: 호출부가 실제로 확인한 필드명을 명시했다면 그걸 최우선으로 쓴다
  // (예: 룬워드 응답이 {version, seasons, words, total}인데 seasons가 배열이라 먼저
  // 잡혀버리는 문제 - !진단으로 실제 필드명을 확인한 뒤 words를 명시적으로 지정해서 해결)
  if (preferredKey && json[preferredKey] && Object.prototype.toString.call(json[preferredKey]) === "[object Array]") {
    return json[preferredKey];
  }

  // 1순위: 흔히 쓰이는 후보 키 이름들
  var candidateKeys = ["items", "data", "list", "results", "records", "rows", "content", "words"];
  for (var i = 0; i < candidateKeys.length; i++) {
    var v = json[candidateKeys[i]];
    if (v && Object.prototype.toString.call(v) === "[object Array]") return v;
  }
  // 2순위: 후보 키에 없으면 객체 안에서 배열형 값을 자동으로 찾는다
  // (실제 API 필드명이 예상과 다를 때도 도감/검색이 죽지 않도록)
  for (var key in json) {
    if (!json.hasOwnProperty(key)) continue;
    if (Object.prototype.toString.call(json[key]) === "[object Array]") return json[key];
  }
  return [];
};

GoombaBot.http.extractField = function (obj, candidateKeys) {
  for (var i = 0; i < candidateKeys.length; i++) {
    if (obj && obj[candidateKeys[i]] !== undefined && obj[candidateKeys[i]] !== null && obj[candidateKeys[i]] !== "") return obj[candidateKeys[i]];
  }
  return null;
};

/** extractField와 같지만, 실제로 매칭된 키 이름도 같이 돌려준다 (중복 표시 방지용) */
GoombaBot.http.extractFieldWithKey = function (obj, candidateKeys) {
  for (var i = 0; i < candidateKeys.length; i++) {
    if (obj && obj[candidateKeys[i]] !== undefined && obj[candidateKeys[i]] !== null && obj[candidateKeys[i]] !== "") {
      return { key: candidateKeys[i], value: obj[candidateKeys[i]] };
    }
  }
  return { key: null, value: null };
};

/**
 * @param cacheKey 캐시 파일 키
 * @param ttlMs 캐시 유효시간
 * @param path API 경로
 * @param preferredKey (선택) 응답의 최상위 키 중 이 이름을 최우선으로 배열로 사용
 *   (예: 룬워드 응답이 {version, seasons, words, total} 형태인데, 후보키 추측(seasons가
 *   먼저 배열로 잡힘) 대신 실제 데이터가 들어있는 "words"를 확실하게 쓰기 위함)
 * @param fetchOptions (선택) { timeout } - 응답이 무거운 API(룬 등)를 위한 타임아웃 지정
 */
GoombaBot.http.fetchCached = function (cacheKey, ttlMs, path, preferredKey, fetchOptions) {
  var cached = GoombaBot.storage.read(cacheKey, ttlMs);
  if (cached) { GoombaBot.catalogFallback.mark(String(path)); return cached; }
  try {
    var json = GoombaBot.http.getJson(path, fetchOptions || {});
    var arr = GoombaBot.http.toArray(json, preferredKey);
    GoombaBot.storage.write(cacheKey, arr);
    return arr;
  } catch (e) {
    GoombaBot.log("조회 실패 (" + path + "): " + e);
    return GoombaBot.storage.readStale(cacheKey) || [];
  }
};

/**
 * 어떤 zero-arg 조회 함수든 메모리 TTL 캐시로 감싼다. 같은 실행 세션 안에서는
 * TTL이 지나기 전까지 fn()을 다시 호출하지 않고 그 자리에서 바로 반환한다
 * (디스크 캐시보다 한 단계 더 빠름 - Database 읽기/JSON 파싱조차 생략).
 */
GoombaBot.http.memoize = function (fn, ttlMs) {
  var cache = null;
  var cachedAt = 0;
  var catalogMemoPath = null;
  var wrapped = function () {
    var now = Date.now();
    if (cache !== null && (now - cachedAt) < ttlMs) { if (catalogMemoPath) GoombaBot.catalogFallback.mark(catalogMemoPath); return cache; }
    GoombaBot._catalogLastPath = null;
    cache = fn();
    catalogMemoPath = GoombaBot._catalogLastPath;
    cachedAt = now;
    return cache;
  };
  // ⚠️ "!시세 새로고침" 같은 수동 강제 갱신용 - 메모리 캐시를 비워서 다음 호출 때
  // 무조건 fn()을 다시 실행하게 만든다. 기존 memoize(fn, ttl)() 호출부는 전혀
  // 안 바뀌고(그냥 함수 호출), 이 메서드를 쓰는 곳에서만 추가로 활용한다.
  wrapped.reset = function () { cache = null; cachedAt = 0; };
  return wrapped;
};

module.exports = { GoombaBot: GoombaBot };




},{"./cache.js":16,"./config.js":17}],16:[function(require,module,exports){

/**
 * core/cache.js
 * --------------
 * Database API(메신저봇R API2) 기반 캐시 저장소(GoombaBot.storage)를 담당한다.
 */

var GoombaBot = require("./config.js").GoombaBot;
var GoombaBotConfig = require("./config.js").GoombaBotConfig;

GoombaBot.storage = (function () {
  function toFileName(key) {
    return GoombaBotConfig.cacheFilePrefix + String(key).replace(/[^a-zA-Z0-9_-]/g, "_");
  }
  function read(key, ttlMs) {
    var fileName = toFileName(key);
    if (!Database.exists(fileName)) return null;
    var envelope;
    try { envelope = Database.readObject(fileName); } catch (e) { return null; }
    if (!envelope || typeof envelope.syncedAt !== "number") return null;
    if (Date.now() - envelope.syncedAt > ttlMs) return null;
    return envelope.data;
  }
  function readStale(key) {
    var fileName = toFileName(key);
    if (!Database.exists(fileName)) return null;
    try {
      var envelope = Database.readObject(fileName);
      return envelope ? envelope.data : null;
    } catch (e) { return null; }
  }
  function write(key, data) {
    Database.writeObject(toFileName(key), { syncedAt: Date.now(), data: data });
  }
  function getSyncedAt(key) {
    var fileName = toFileName(key);
    if (!Database.exists(fileName)) return null;
    try {
      var envelope = Database.readObject(fileName);
      return envelope && envelope.syncedAt ? envelope.syncedAt : null;
    } catch (e) { return null; }
  }
  /** !굼바봇 재시작 등에서 캐시를 강제로 비울 때 쓴다. Database.remove가 없는 환경일 수도
   * 있어 방어적으로 try/catch 한다 (실패해도 조용히 넘어감 - 다음 TTL 만료 때 갱신됨). */
  function remove(key) {
    try { Database.remove(toFileName(key)); return true; } catch (e) { return false; }
  }
  return { read: read, readStale: readStale, write: write, getSyncedAt: getSyncedAt, remove: remove };
})();

module.exports = { GoombaBot: GoombaBot };




},{"./config.js":17}],17:[function(require,module,exports){

/**
 * core/config.js
 * ---------------
 * 프로젝트의 설정값(GoombaBotConfig)을 담당한다.
 *
 * ⚠️ 이 파일이 GoombaBot 공유 객체의 "유일한 원본"이다. 다른 모든 모듈은
 * require("../core/config.js").GoombaBot 으로 이 객체를 가져다 써야 하며,
 * 자기 나름대로 "var GoombaBot = GoombaBot || {}"로 새로 만들면 안 된다
 * (CommonJS에서 var는 모듈마다 독립된 스코프라서, 그러면 서로 다른 객체가 되어
 * 공유가 깨진다 - 실전에서 겪었던 문제).
 */

var GoombaBot = {};

var GoombaBotConfig = {
  commandPrefix: "!",

  // ⚠️ 매 빌드마다 Claude가 이 값을 새로 바꾼다 - "!버전"으로 확인해서, 실제
  // GitHub에 올라간 코드가 지금 이야기 중인 최신 코드가 맞는지 확실히 구분하기 위함.
  buildVersion: "2027-01-02-s3-v2.3.3",

  // ⚠️ 사용자가 확인한 API들이 전부 "/d/api/v1/..." 형태라, 이전 프로젝트에서 확인된
  // mabimobi.life와 같은 사이트로 보고 이 베이스 URL을 사용합니다. 다르다면 이 값만 고치면
  // 전체 API 호출이 전부 맞게 바뀝니다.
  // ⚠️ 2026-12-30-s3-v2.2 - 실기기에서 중계 Worker의 업스트림 403(x-relay-upstream-status: 403,
  // 본문 "Attention Required! | Cloudflare")이 확인되어, 원본 API(mabimobi.life)를 1순위로
  // 직접 호출하고 실패하면 중계 Worker로 자동 폴백한다.
  // 원본 API는 브라우저 UA 헤더(httpHeaders)가 있으면 200을 준다(curl UA/Java UA만 403).
  // 아래 endpoints 값들은 원본(https://mabimobi.life/d/api/v1/...)과 중계 Worker 모두에서
  // 동일하게 동작한다.
  apiBase: "https://mabimobi.life/d/api/v1",
  // 원본(2순위)도 실패(403/타임아웃 등)하면 순서대로 시도하는 예비 베이스(3순위: 중계 Worker)
  apiFallbackBases: ["https://goombabot-relay.schl410.workers.dev"],

  // ⚠️ 2026-12-30-s3-v2.3 - 실기기에서 원본(mabimobi.life)도 중계 Worker도 403(Cloudflare)이 나서,
  // GitHub Actions가 약 20분마다 원본 11개 엔드포인트를 받아 커밋하는 data/live/*.json 미러를
  // 1순위로 읽는다. raw.githubusercontent.com(Fastly)은 !로더업데이트(1.5MB)가 매번 100% 성공하는 경로다.
  // 미러 파일이 없거나 실패하면 기존처럼 원본(apiBase) → 중계(apiFallbackBases) 순으로 자동 폴백한다.
  // ⚠️ apiMirrorMap 의 경로는 endpoints 의 값(쿼리 없는 경로)과 정확히 같아야 한다.
  apiMirrorBase: "https://raw.githubusercontent.com/schl410-hub/GoombaBot/main/data/live",
  apiMirrorMap: {
    "/runes": "runes.json",
    "/rune-words/catalog": "rune-words.json",
    "/enchants": "enchants.json",
    "/artifacts": "artifacts.json",
    "/titles/catalog": "titles.json",
    "/items": "items.json",
    "/notices": "notices.json",
    "/maintenance-status": "maintenance-status.json",
    "/deep-hole-config": "deep-hole-config.json",
    "/market/prices": "market-prices.json",
    "/main/articles": "main-articles.json"
  },

  endpoints: {
    runes: "/runes",
    runeUsage: "/runes/usage-batch",
    runeWords: "/rune-words/catalog",
    enchants: "/enchants",
    artifacts: "/artifacts",
    titles: "/titles/catalog",
    items: "/items",
    marketPrices: "/market/prices", // 이전 프로젝트에서 실제 확인된 시세 엔드포인트 재사용
    // ⚠️ 신규(2026-08-23) - /market/prices에는 평균가/최고가 필드가 아예 없다는 게
    // 공식 문서(open.mabimobi.life/docs)로 확인됨. 대신 이 history 엔드포인트가
    // kind_id 기준 캔들(OHLC) 배열을 주므로, 여기서 high/low/close를 모아 최근 N일
    // 최저~최고가/평균가를 직접 계산한다("!시세 [정확한 아이템명]" 상세화면 전용).
    marketPriceHistory: "/market/prices/history",
    notices: "/notices",
    maintenanceStatus: "/maintenance-status",
    // ⚠️ 2026-12-30-s3-v2 - 공식 공지/이벤트/업데이트는 relay의 /main/articles 하나로 통일했다.
    // (/nexon-official-* 3경로는 Worker 파싱 셀렉터가 깨어져 항상 0건을 돌려줬음)
    // /main/articles는 base64 없이 JSON 배열 48건을 그대로 주고, category로 나눠 쓴다.
    mainArticles: "/main/articles",
    popularRankings: "/rankings/popular",
    deepHoleConfig: "/deep-hole-config",
    worldChatRecent: "/world-chat/recent",
    // ⚠️ 시즌3 - 에린넷(erinn.kr) 공개 데이터(SvelteKit __data.json, devalue 평탄화 형식).
    // relay를 거치지 않고 원본 URL을 그대로 요청한다(봇 m6의 devalue 해석기로 읽음).
    erinnHoles: "https://erinn.kr/holes/__data.json",
    erinnHolesAbyss: "https://erinn.kr/holes/abyss/__data.json"
  },

  cacheTtlMs: {
    default: 30 * 60 * 1000, // 30분 - 대부분의 도감류 데이터
    notice: 10 * 60 * 1000, // 10분
    market: 2 * 60 * 1000 // 2분(30분→15분→5분→2분으로 재단축 - "게임상이랑 차이 있다" 재신고로 추가 단축)
  },

  // ⚠️ 메신저봇R(API2)은 고유 ID가 아니라 표시 닉네임 문자열로만 사람을 구분합니다.
  // ⚠️ 검색 시 이 시즌 데이터를 최우선으로 보여준다. 새 시즌이 나오면 이 값만
  // 바꾸면 된다 - 다른 코드는 손댈 필요 없음.
  // ⚠️ 숫자로 관리한다 - 실제 API의 season 필드가 "시즌2"가 아니라 그냥 2(숫자)로만
  // 올 수도 있어서, 문자열로 비교하면 매칭이 실패할 수 있다. 새 시즌이 나오면 이 숫자만
  // 바꾸면 된다.
  currentSeason: 2,

  adminNames: ["신수아", "굼바굼바_빙결", "굼바굼바"],

  // ⚠️ 2026-12-30-s3-v2.1 - Cloudflare(relay)가 Java 기본 UA(Java/1.8.0_292)를
  // "error code: 1010"(브라우저 시그니처 차단)으로 403 막는 것이 실기기 403 원인이라,
  // 표준 브라우저(Android Chrome) UA + Accept/Accept-Language 등 브라우저 헤더를 명시한다.
  // (헤더는 Http.requestSync 옵션에 맡기지 않고 api.js가 Jsoup/URLConnection에 직접 설정한다)
  httpHeaders: {
    "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    Referer: "https://mabimobi.life/",
    Origin: "https://mabimobi.life",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "cross-site"
  },

  // 최소 헤더 폴백(혹시 Referer/Origin/Sec-Fetch 헤더가 문제를 일으키는 경우용)
  httpMinimalHeaders: {
    "User-Agent": "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36",
    Accept: "*/*",
    "Accept-Language": "ko-KR,ko;q=0.9"
  },

  cacheFilePrefix: "goombabot2_cache_",
  pageSize: 10,

  // 자동 점검 알림 - 몇 초마다 maintenance-status를 확인할지
  maintenanceCheckIntervalMs: 60 * 1000, // 1분

  // 자동 알림을 보낼 방 목록
  alertRooms: ["라쿤 모비노기 길드방"],

  // ⚠️ !굼바봇 업데이트가 GitHub의 최신 코드를 받아올 때 쓰는 주소. 사용자가 직접
  // 관리할 필요 없음 - 이 값 하나만 정해두면 끝이고, 앞으로 절대 안 바뀐다.
  githubMainJsRawUrl: "https://raw.githubusercontent.com/schl410-hub/GoombaBot/main/main.js.b64"
};

module.exports = {
  GoombaBot: GoombaBot,
  GoombaBotConfig: GoombaBotConfig
};




},{}],18:[function(require,module,exports){

/**
 * core/format.js
 * ---------------
 * 출력 포맷(GoombaBot.format), 검색(GoombaBot.search, 초성/오타허용/유사도),
 * 관리자 판별(GoombaBot.isAdmin)을 담당한다. (원본 main.js의 "util.js" 섹션 그대로)
 */

var GoombaBot = require("./config.js").GoombaBot;
var GoombaBotConfig = require("./config.js").GoombaBotConfig;

GoombaBot.format = (function () {
  var LINE = "━━━━━━━━━━━━━━";

  function box(title, lines) { return [LINE, title, LINE].concat(lines).concat([LINE]).join("\n"); }
  function field(label, value) {
    var v = value === null || value === undefined || value === "" ? "정보 없음" : value;
    return "▸ " + label + " : " + v;
  }
  function bulletList(items) {
    if (!items || items.length === 0) return "  (없음)";
    var lines = [];
    for (var i = 0; i < items.length; i++) lines.push("  • " + items[i]);
    return lines.join("\n");
  }
  function changeArrow(pct) {
    if (pct > 0) return "▲" + pct.toFixed(1) + "%";
    if (pct < 0) return "▼" + Math.abs(pct).toFixed(1) + "%";
    return "－0.0%";
  }
  function number(n) {
    var isNegative = n < 0;
    var s = String(Math.floor(Math.abs(n)));
    var result = "";
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) result += ",";
      result += s.charAt(i);
    }
    return (isNegative ? "-" : "") + result;
  }
  function usageBlock(examples) { return [emoji.error + " 사용법", ""].concat(examples).join("\n"); }
  function similarBlock(names) {
    if (!names || names.length === 0) return "";
    return "\n\n" + emoji.search + " 비슷한 결과\n" + bulletList(names);
  }

  var FIELD_LABELS = {
    category: "분류", grade: "등급", stars: "별", stars_value: "별점수", klass: "직업",
    _categoryLabel: "분류", _partLabel: "장착 부위", _currencyLabel: "필요 재화",
    tier: "티어", season: "시즌", avg_rating: "평점", review_count: "리뷰수",
    drop_location: "획득처", skill_no: "스킬번호", option: "옵션", options: "옵션", options_data: "옵션",
    effect: "효과", extraEffect: "추가효과", extra_effect: "추가효과", part: "부위",
    requiredRunes: "필요 룬", required_runes: "필요 룬", recommendedJobs: "추천 직업",
    recommended_jobs: "추천 직업", type: "종류", rarity: "희귀도",
    condition: "획득 조건", how_to_get: "획득 방법", acquisition: "획득 방법",
    // ⚠️ !진단 5(칭호)로 실제 필드명 확인됨(2026-07-27): achieveEffects(보유 효과,
    // 그냥 얻기만 해도 적용) / equipEffects(장착 효과, 실제로 장착해야 적용). 칭호에
    // 따라 둘 중 하나만 있거나 둘 다 있을 수 있음 - 기존 추측성 후보명들은 실제와
    // 안 맞았어서 정리하고 이 두 개로 정확히 교체.
    achieveEffects: "보유 효과", equipEffects: "장착 효과",
    usage: "사용처", how_to_use: "사용처", used_for: "사용처",
    recommendedAreas: "추천 지역", recommended_areas: "추천 지역", recommendRegion: "추천 지역",
    recommendedRegions: "추천 지역", trackedAreas: "추적 지역", tracked_areas: "추적 지역",
    trackRegion: "추적 지역", trackedRegions: "추적 지역", updatedAt: "갱신 시각", updated_at: "갱신 시각",
    usageRate: "사용률"
  };
  // (renderDetailAll이 자기 자신의 skip 목록을 직접 관리하므로 여기선 별도 상수 불필요)

  /**
   * 값이 배열/객체일 때 사람이 읽을 수 있는 텍스트로 요약한다.
   * ⚠️ 실기기에서 확인된 버그: effects/requiredRunes 등이 문자열 배열이 아니라 객체 배열
   * ("[object Object],[object Object]"로 출력되던 원인) - 각 객체에서 name/description
   * 등 읽을만한 후보 필드를 찾아서 꺼내고, 못 찾으면 "키: 값" 형태로 최소한 사람이
   * 읽을 수 있게 요약한다. joiner 기본값은 ", "(옵션 등 짧은 값), 문단형 텍스트에는
   * "\n"을 넘겨서 쓴다.
   */
  function objectSummary(val, joiner, preferDescription) {
    joiner = joiner || ", ";
    if (val === null || val === undefined) return "";
    if (Object.prototype.toString.call(val) === "[object Array]") {
      var parts = [];
      for (var i = 0; i < val.length; i++) {
        var s = objectSummary(val[i], joiner, preferDescription);
        if (s) parts.push(s);
      }
      return parts.join(joiner);
    }
    if (typeof val === "object") {
      // 흔한 "옵션" 형태(예: {name:"체력", value:"+50"})는 "체력 +50"처럼 합쳐서 보여준다
      if (val.name !== undefined && val.name !== null && typeof val.name !== "object" &&
        val.value !== undefined && val.value !== null && typeof val.value !== "object") {
        return String(val.name) + " " + String(val.value);
      }
      var nameCandidates = preferDescription
        ? ["description", "text", "effect", "name", "value", "label"]
        : ["name", "description", "text", "effect", "value", "label"];
      for (var c = 0; c < nameCandidates.length; c++) {
        var v = val[nameCandidates[c]];
        if (v !== undefined && v !== null && v !== "" && typeof v !== "object") return String(v);
      }
      var kv = [];
      for (var k in val) {
        if (!val.hasOwnProperty(k)) continue;
        if (typeof val[k] === "object") continue;
        kv.push(k + ": " + val[k]);
      }
      return kv.join(", ");
    }
    return String(val);
  }

  /**
   * obj의 필드 중 "order에 명시된 것만" 보여준다 (허용목록 방식).
   * 이전엔 "알려진 필드만 숨기고 나머지는 다 보여주는" 방식이라 scroll_type/block/label/
   * effects_html/artifact_type/slot_icon_path 같은 API 내부 필드가 그대로 새어나왔음 -
   * 이제는 order에 없는 필드는 이름을 몰라도 자동으로 걸러진다(게임 유저 친화적 카드).
   *   options.bodyField - 이 필드는 "▸ 라벨 : 값"이 아니라 그냥 문단(설명글)으로 맨 위에
   *   options.order - 이 목록에 있는 필드만, 이 순서대로 보여준다
   */
  function renderDetail(obj, options) {
    options = options || {};
    var bodyField = options.bodyField;
    var order = options.order || [];
    var shown = {};
    var lines = [];

    if (bodyField && obj[bodyField] !== undefined && obj[bodyField] !== null && obj[bodyField] !== "") {
      var bodyVal = obj[bodyField];
      lines.push(typeof bodyVal === "object" ? objectSummary(bodyVal, "\n", true) : String(bodyVal));
      lines.push("");
      shown[bodyField] = true;
    }

    function pushField(key) {
      if (shown[key]) return;
      var val = obj[key];
      if (val === undefined || val === null || val === "") return;
      if (typeof val === "object") {
        if (Object.prototype.toString.call(val) === "[object Array]" && val.length === 0) return;
        var text = objectSummary(val);
        if (!text) return;
        lines.push(field(FIELD_LABELS[key] || key, text));
        shown[key] = true;
        return;
      }
      lines.push(field(FIELD_LABELS[key] || key, val));
      shown[key] = true;
    }

    for (var i = 0; i < order.length; i++) pushField(order[i]);
    return lines;
  }

  /**
   * renderDetail의 이전(전체노출) 방식 - API 구조를 아직 모르는 엔드포인트(!검구 등)에서만
   * 쓴다. id/name/html/아이콘류만 뺀 나머지 필드를 전부 보여준다(추측 대신 실제 구조 확인용).
   */
  function renderDetailAll(obj, options) {
    options = options || {};
    var skip = ["id", "name", "description_html", "image", "icon", "iconUrl", "icon_url", "thumbnail"].concat(options.skip || []);
    var lines = [];
    var shown = {};
    function pushField(key) {
      if (shown[key] || skip.indexOf(key) !== -1) return;
      var val = obj[key];
      if (val === undefined || val === null || val === "") return;
      if (typeof val === "object") {
        if (Object.prototype.toString.call(val) === "[object Array]" && val.length === 0) return;
        var text = objectSummary(val);
        if (!text) return;
        lines.push(field(FIELD_LABELS[key] || key, text));
        shown[key] = true;
        return;
      }
      lines.push(field(FIELD_LABELS[key] || key, val));
      shown[key] = true;
    }
    for (var key2 in obj) { if (obj.hasOwnProperty(key2)) pushField(key2); }
    return lines;
  }

  var emoji = {
    search: "\uD83D\uDD0D", market: "\uD83D\uDCB0", enchant: "\uD83D\uDCDC", runeword: "\uD83E\uDDE9",
    artifact: "\uD83E\uDDE9", title: "\uD83C\uDFF7\uFE0F", item: "\uD83D\uDCE6", rune: "\uD83D\uDD2E",
    notice: "\uD83D\uDCE2", maintenance: "\uD83D\uDD27", ok: "✅", warn: "⚠️", error: "❌",
    green: "\uD83D\uDFE2", red: "\uD83D\uDD34", party: "\uD83C\uDF89", clock: "\uD83D\uDD52", admin: "⚙️",
    calc: "\uD83E\uDDEE", target: "\uD83C\uDFAF"
  };

  /**
   * 카카오톡 등 메신저의 1건당 길이 제한에 대응 - 라인 배열을 limitChars 이내로
   * 여러 묶음(메시지 여러 통)으로 자동 분할한다. 한 줄이 limitChars보다 길면
   * 어쩔 수 없이 그 줄 하나만으로 묶음을 만든다(강제로 자르지 않음 - 내용 손실 방지).
   */
  function chunkLines(lines, limitChars) {
    limitChars = limitChars || 1200;
    var chunks = [];
    var current = [];
    var currentLen = 0;
    for (var i = 0; i < lines.length; i++) {
      var lineLen = lines[i].length + 1;
      if (current.length > 0 && currentLen + lineLen > limitChars) {
        chunks.push(current);
        current = [];
        currentLen = 0;
      }
      current.push(lines[i]);
      currentLen += lineLen;
    }
    if (current.length > 0) chunks.push(current);
    return chunks;
  }

  /**
   * chunkLines와 비슷하지만 "블록" 단위(도감/검색결과의 항목 하나, 여러 줄을 담은 문자열)로
   * 나눈다 - 항목 중간이 다른 메시지로 잘리지 않게 하기 위함. 화면에는 blocks.join("\n\n")로
   * 항목 사이에 빈 줄을 넣어 표시한다.
   */
  function chunkBlocks(blocks, limitChars) {
    limitChars = limitChars || 1200;
    var chunks = [];
    var current = [];
    var currentLen = 0;
    for (var i = 0; i < blocks.length; i++) {
      var blockLen = blocks[i].length + 2;
      if (current.length > 0 && currentLen + blockLen > limitChars) {
        chunks.push(current);
        current = [];
        currentLen = 0;
      }
      current.push(blocks[i]);
      currentLen += blockLen;
    }
    if (current.length > 0) chunks.push(current);
    return chunks;
  }

  var CIRCLED_NUMBERS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"];
  /** 1부터 시작하는 원문자 번호(①②③...). 20 넘어가면 "21." 형태로 대체. */
  function circled(n) {
    if (n >= 1 && n <= CIRCLED_NUMBERS.length) return CIRCLED_NUMBERS[n - 1];
    return n + ".";
  }

  /**
   * items를 "season"류 필드값으로 묶는다. season 필드가 없는 항목은 "기타"로 모은다.
   * ⚠️ 시즌 이름/번호는 실제 API 응답에 있는 값을 그대로 쓴다 - 임의로 지어내지 않는다.
   * 반환값: { order: [시즌라벨...] (정렬됨, 기타는 맨 뒤), groups: {시즌라벨: [items]} }
   */
  function groupBySeasons(items, extractField) {
    var groups = {};
    var order = [];
    var UNSPECIFIED = "기타"; // "기타"

    for (var i = 0; i < items.length; i++) {
      var raw = extractField(items[i], ["season", "시즌"]);
      var label = (raw === null || raw === undefined || raw === "") ? UNSPECIFIED : String(raw);
      if (!groups[label]) { groups[label] = []; order.push(label); }
      groups[label].push(items[i]);
    }

    order.sort(function (a, b) {
      if (a === UNSPECIFIED) return 1;
      if (b === UNSPECIFIED) return -1;
      return a < b ? -1 : (a > b ? 1 : 0);
    });

    return { order: order, groups: groups };
  }

  /**
   * items를 임의의 필드값(등급/색상/종류 등, season이 아닌 것)으로 묶는다.
   * 값이 없는 항목은 "기타"로 모은다. presetOrder를 주면 그 순서를 우선하고(그 안에
   * 없는 값은 뒤에 가나다순으로), 안 주면 그냥 가나다순 - "기타"는 항상 맨 뒤.
   * 반환값: { order: [값라벨...], groups: {값라벨: [items]} }
   */
  function groupByField(items, extractField, candidateKeys, presetOrder) {
    var groups = {};
    var order = [];
    var UNSPECIFIED = "기타"; // "기타"

    for (var i = 0; i < items.length; i++) {
      var raw = extractField(items[i], candidateKeys);
      var label = (raw === null || raw === undefined || raw === "") ? UNSPECIFIED : String(raw);
      if (!groups[label]) { groups[label] = []; order.push(label); }
      groups[label].push(items[i]);
    }

    order.sort(function (a, b) {
      if (a === UNSPECIFIED) return 1;
      if (b === UNSPECIFIED) return -1;
      if (presetOrder) {
        var ia = presetOrder.indexOf(a), ib = presetOrder.indexOf(b);
        if (ia !== -1 || ib !== -1) {
          if (ia === -1) return 1;
          if (ib === -1) return -1;
          return ia - ib;
        }
      }
      return a < b ? -1 : (a > b ? 1 : 0);
    });

    return { order: order, groups: groups };
  }

  /** 등급/색상/종류 같은 필드 라벨을 번호 또는 이름 일부로 찾는다(시즌 전용 아님). */
  function matchFieldArg(order, arg) {
    var argStr = String(arg).trim();
    var asIndex = parseInt(argStr, 10);
    if (!isNaN(asIndex) && String(asIndex) === argStr && asIndex >= 1 && asIndex <= order.length) {
      return order[asIndex - 1];
    }
    var normalized = argStr.replace(/\s+/g, "").toLowerCase();
    for (var j = 0; j < order.length; j++) {
      if (String(order[j]).replace(/\s+/g, "").toLowerCase().indexOf(normalized) !== -1) return order[j];
    }
    return null;
  }

  /**
   * 시즌 지정 인자(번호 또는 시즌명 일부)로 실제 시즌 라벨을 찾는다.
   * "1"처럼 순번으로 넘기면 order의 1번째(1-based)를, 문자열이면 부분일치로 찾는다.
   */
  function matchSeasonArg(order, arg) {
    var argStr = String(arg).trim();

    // "시즌"이 포함된 인자면 시즌 번호로 매칭한다(실제 데이터의 season 필드가
    // 숫자만(예: 2) 있어도, 문자열로 "시즌2"가 있어도 둘 다 매칭됨).
    if (argStr.indexOf("시즌") !== -1) {
      var num = seasonNumber(argStr);
      if (num !== null) {
        for (var i = 0; i < order.length; i++) {
          if (seasonNumber(order[i]) === num) return order[i];
        }
      }
    }

    // 순수 숫자만 입력하면 "목록에서 몇 번째(1-based)"로 취급한다.
    var asIndex = parseInt(argStr, 10);
    if (!isNaN(asIndex) && String(asIndex) === argStr && asIndex >= 1 && asIndex <= order.length) {
      return order[asIndex - 1];
    }

    var normalized = argStr.replace(/\s+/g, "").toLowerCase();
    for (var j = 0; j < order.length; j++) {
      if (String(order[j]).replace(/\s+/g, "").toLowerCase().indexOf(normalized) !== -1) return order[j];
    }
    return null;
  }

  /** 등급/색상류 값을 색깔 이모지로. 모르는 값이면 원래 텍스트를 그대로 보여준다(지어내지 않음). */
  var COLOR_EMOJI_MAP = {
    "적색": "\uD83D\uDFE5", "red": "\uD83D\uDFE5",
    "청색": "\uD83D\uDFE6", "blue": "\uD83D\uDFE6",
    "녹색": "\uD83D\uDFE9", "green": "\uD83D\uDFE9",
    "무색": "⬜", "colorless": "⬜", "none": "⬜",
    "황금색": "\uD83D\uDFE8", "gold": "\uD83D\uDFE8", "golden": "\uD83D\uDFE8"
  };
  function colorEmoji(value) {
    if (value === null || value === undefined || value === "") return null;
    var key = String(value).replace(/\s+/g, "").toLowerCase();
    return COLOR_EMOJI_MAP[key] || null;
  }
  function colorTag(value) {
    var emoji2 = colorEmoji(value);
    return emoji2 ? emoji2 + " " + String(value) : String(value);
  }

  /** 등급값을 색깔 이모지로. 인식 못하는 값이면 null(표시 안 함 - 지어내지 않음). */
  var GRADE_EMOJI_MAP = {
    "일반": "⬜", "고급": "\uD83D\uDFE9", "희귀": "\uD83D\uDFE6",
    "영웅": "\uD83D\uDFEA", "전설": "\uD83D\uDFE8", "신화": "\uD83D\uDFE7"
  };
  function gradeEmoji(value) {
    if (value === null || value === undefined || value === "") return null;
    var key = String(value).replace(/\s+/g, "");
    return GRADE_EMOJI_MAP[key] || null;
  }

  /** 아이템 종류(category) 내부코드를 사람이 읽기 좋은 한글로. 모르는 값은 원본 그대로(지어내지 않음). */
  var ITEM_CATEGORY_LABELS = {
    "Consumable_Etc": "소모품", "Consumable": "소모품",
    "Ingredient": "재료", "QuickSlot": "퀵슬롯", "tool": "도구", "Tool": "도구",
    "Weapon": "무기", "Armor": "방어구", "Accessory": "장신구",
    "Food": "음식", "Etc": "기타"
  };
  function itemCategoryLabel(value) {
    if (value === null || value === undefined || value === "") return value;
    return ITEM_CATEGORY_LABELS[String(value)] || String(value);
  }

  /**
   * 검색 결과에 "이름이 같은 여러 항목"이 있을 때(대개 시즌별로 따로 등록된 경우),
   * 아래처럼 정리한다:
   *   - 이름이 같고 내용(설명/효과 등, season 필드는 제외)도 완전히 같으면
   *     하나로 묶어서 시즌만 합쳐 보여준다 (예: 화음 [시즌1/시즌2])
   *   - 이름은 같은데 내용이 다르면 시즌별로 각각 분리해서 보여준다
   *     (예: 화음 [시즌1] / 화음 [시즌2] - 서로 다른 항목 취급)
   * 반환값: [{ item: 대표항목, name: 이름, seasons: [시즌라벨...] }, ...] - 원래
   * results 배열의 등장 순서를 최대한 유지한다.
   */
  function dedupeBySeasonalContent(items, extractField, nameOf) {
    function contentSignature(obj) {
      // ⚠️ 사용자에게 실제로 보여주는 정보(효과/설명)만 비교한다 - 등급/티어처럼
      // 화면에 이제 안 보여주는 필드가 시즌마다 살짝 달라도, 효과 자체가 같으면
      // "같은 내용"으로 취급해 병합한다.
      var candidateKeys = ["description", "effect", "effects", "flavor_text", "desc", "requiredRunes", "required_runes"];
      var parts = [];
      for (var i = 0; i < candidateKeys.length; i++) {
        var v = obj[candidateKeys[i]];
        if (v !== undefined) parts.push(candidateKeys[i] + ":" + JSON.stringify(v));
      }
      return parts.join("|");
    }
    function seasonLabelOf(obj) {
      var raw = extractField(obj, ["season", "시즌"]);
      return (raw === null || raw === undefined || raw === "") ? null : String(raw);
    }

    var groups = []; // { name, sig, item, seasons: [] }
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var name = nameOf(item);
      var sig = contentSignature(item);
      var season = seasonLabelOf(item);

      var found = null;
      for (var g = 0; g < groups.length; g++) {
        if (groups[g].name === name && groups[g].sig === sig) { found = groups[g]; break; }
      }
      if (found) {
        if (season && found.seasons.indexOf(season) === -1) found.seasons.push(season);
      } else {
        groups.push({ name: name, sig: sig, item: item, seasons: season ? [season] : [] });
      }
    }
    return groups;
  }

  /** dedupeBySeasonalContent 결과 한 건을 "이름 [시즌1/시즌2]" 형태 태그로 만든다. 시즌 정보가 없으면 이름만. */
  function seasonalNameTag(entry) {
    var labels = entry.seasons.map ? entry.seasons.map(formatSeasonLabel) : entry.seasons;
    return entry.name + (labels.length ? " [" + labels.join("/") + "]" : "");
  }

  /** 시즌 값(숫자든 "시즌2"같은 문자열이든)에서 숫자만 뽑는다. 숫자가 없으면 null. */
  function seasonNumber(raw) {
    if (raw === null || raw === undefined || raw === "") return null;
    var m = String(raw).match(/(\d+)/);
    return m ? parseInt(m[1], 10) : null;
  }

  /** 시즌 값을 "시즌2" 같은 사람이 읽기 좋은 형태로 통일한다. 숫자만 와도(예: 2) "시즌2"로,
   * 이미 "시즌2"처럼 와도 그대로, 숫자를 못 찾으면 원본 그대로(지어내지 않음). */
  function formatSeasonLabel(raw) {
    if (raw === null || raw === undefined || raw === "") return null;
    var n = seasonNumber(raw);
    return n !== null ? ("시즌" + n) : String(raw);
  }

  /** "시즌2" 같은 라벨에서 숫자만 뽑는다 - 시즌 최신순 정렬용. 숫자가 없으면 가장 낮은 우선순위. */
  function seasonRank(label) {
    var n = seasonNumber(label);
    return n === null ? -1 : n;
  }

  /**
   * 이름이 완전히 일치하는 항목들(같은 이름의 여러 시즌 항목일 수 있음)을 어떻게
   * 보여줄지 결정한다:
   *   - 현재 활성 시즌(currentSeasonNumber) 데이터가 있으면, 그 항목만 보여준다(내용이
   *     같은 다른 시즌이 있으면 자동으로 같이 묶여서 시즌 라벨만 합쳐짐 - 병합).
   *   - 현재 시즌 데이터가 없으면:
   *       내용이 겹치는 게 하나로만 묶이면(=사실상 시즌마다 내용이 같음) 그 하나만.
   *       내용이 서로 다른 게 여러 개로 남으면 전부 나눠서 보여준다(분리).
   * 반환값: { mode: "single" | "multiple", entries: [{ item, name, seasons: [원본라벨...] }, ...] }
   */
  function resolveSeasonalDisplay(exactMatches, extractField, nameOf, currentSeasonNumber) {
    var groups = dedupeBySeasonalContent(exactMatches, extractField, nameOf);

    var currentGroup = null;
    for (var i = 0; i < groups.length; i++) {
      for (var j = 0; j < groups[i].seasons.length; j++) {
        if (seasonNumber(groups[i].seasons[j]) === currentSeasonNumber) { currentGroup = groups[i]; break; }
      }
      if (currentGroup) break;
    }

    if (currentGroup) return { mode: "single", entries: [currentGroup] };
    if (groups.length <= 1) return { mode: "single", entries: groups };
    return { mode: "multiple", entries: groups };
  }

  /**
   * 시즌 라벨 여러 개를 하나로 합쳐서 보여준다 - "시즌0 / 시즌1"이 아니라
   * "시즌0·1"처럼 "시즌" 접두어는 한 번만 붙이고 숫자만 가운뎃점(·)으로 잇는다.
   * 1개면 그냥 formatSeasonLabel과 동일. 숫자로 못 뽑는 값이 섞여있으면
   * 안전하게 기존 방식("/")으로 폴백한다.
   */
  function formatMergedSeasonLabel(seasons) {
    if (!seasons || !seasons.length) return null;
    if (seasons.length === 1) return formatSeasonLabel(seasons[0]);
    var nums = [];
    for (var i = 0; i < seasons.length; i++) {
      var n = seasonNumber(seasons[i]);
      if (n === null) {
        var labels = [];
        for (var j = 0; j < seasons.length; j++) labels.push(formatSeasonLabel(seasons[j]));
        return labels.join("/");
      }
      nums.push(n);
    }
    return "시즌" + nums.join("·");
  }

  return {
    box: box, field: field, bulletList: bulletList, changeArrow: changeArrow, number: number,
    usageBlock: usageBlock, similarBlock: similarBlock, renderDetail: renderDetail, renderDetailAll: renderDetailAll,
    chunkLines: chunkLines, chunkBlocks: chunkBlocks, circled: circled, objectSummary: objectSummary, emoji: emoji,
    groupBySeasons: groupBySeasons, matchSeasonArg: matchSeasonArg, colorEmoji: colorEmoji, colorTag: colorTag, gradeEmoji: gradeEmoji, itemCategoryLabel: itemCategoryLabel,
    formatMergedSeasonLabel: formatMergedSeasonLabel,
    groupByField: groupByField, matchFieldArg: matchFieldArg,
    dedupeBySeasonalContent: dedupeBySeasonalContent, seasonalNameTag: seasonalNameTag,
    seasonNumber: seasonNumber, formatSeasonLabel: formatSeasonLabel, resolveSeasonalDisplay: resolveSeasonalDisplay
  };
})();

GoombaBot.search = (function () {
  var CHOSUNG_LIST = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"];
  var HANGUL_BASE = 0xac00, HANGUL_LAST = 0xd7a3, CHOSUNG_UNIT = 21 * 28;

  function extractChosung(str) {
    var result = "";
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      result += (code >= HANGUL_BASE && code <= HANGUL_LAST) ? CHOSUNG_LIST[Math.floor((code - HANGUL_BASE) / CHOSUNG_UNIT)] : str.charAt(i);
    }
    return result;
  }
  function isChosungOnly(str) {
    if (str.length === 0) return false;
    for (var i = 0; i < str.length; i++) { if (CHOSUNG_LIST.indexOf(str.charAt(i)) === -1) return false; }
    return true;
  }
  function normalize(str) { return String(str).replace(/\s+/g, "").toLowerCase(); }

  function levenshtein(a, b) {
    var dp = [];
    for (var i = 0; i <= a.length; i++) { dp.push([]); dp[i][0] = i; }
    for (var j = 0; j <= b.length; j++) dp[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      for (j = 1; j <= b.length; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[a.length][b.length];
  }

  function fuzzyFilter(items, keyword, nameOf) {
    var rawKeyword = String(keyword).trim();
    if (!rawKeyword) return [];
    var normalizedKeyword = normalize(rawKeyword);
    var chosungMode = isChosungOnly(rawKeyword);
    var exact = [], partial = [], chosungMatch = [], typoTolerant = [];

    for (var i = 0; i < items.length; i++) {
      var normalizedName = normalize(nameOf(items[i]));
      if (normalizedName === normalizedKeyword) { exact.push(items[i]); continue; }
      if (normalizedName.indexOf(normalizedKeyword) !== -1) { partial.push(items[i]); continue; }
      if (chosungMode && extractChosung(normalizedName).indexOf(rawKeyword) !== -1) { chosungMatch.push(items[i]); continue; }
      if (!chosungMode && levenshtein(normalizedName, normalizedKeyword) <= 1) typoTolerant.push(items[i]);
    }
    return exact.concat(partial).concat(chosungMatch).concat(typoTolerant);
  }

  function suggest(candidates, keyword, limit) {
    limit = limit || 3;
    var normalizedKeyword = normalize(keyword);
    var scored = [];
    for (var i = 0; i < candidates.length; i++) {
      var normalizedCandidate = normalize(candidates[i]);
      var score = (normalizedCandidate.indexOf(normalizedKeyword) !== -1 || normalizedKeyword.indexOf(normalizedCandidate) !== -1)
        ? 0 : levenshtein(normalizedCandidate, normalizedKeyword);
      scored.push({ name: candidates[i], score: score });
    }
    scored.sort(function (a, b) { return a.score - b.score; });
    var result = [];
    for (var j = 0; j < scored.length && result.length < limit; j++) { if (scored[j].score <= 1) result.push(scored[j].name); }
    return result;
  }

  return { fuzzyFilter: fuzzyFilter, suggest: suggest, extractChosung: extractChosung };
})();

/**
 * 이름을 비교하기 좋게 정규화한다 - 눈으로는 안 보이는 차이(앞뒤 공백, 전각/반각
 * 밑줄 등 비슷하게 생긴 문자 차이)까지 흡수해서, 오픈채팅방/일반채팅방마다 미묘하게
 * 다르게 들어오는 닉네임도 최대한 같은 사람으로 인식되게 한다.
 */
function goombaNormalizeName(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "") // 공백류 전부 제거
    .replace(/[_\-\/\\\.＿‐-―−／・·]/g, ""); // 밑줄/대시/슬래시/역슬래시/점/가운뎃점 등 구분 문자 전부 제거
}

GoombaBot.normalizeName = goombaNormalizeName;

/**
 * 정규화한 이름이 관리자 이름으로 "시작하는지"(prefix 일치)로 판단한다.
 * 예: 관리자 목록에 "굼바굼바"만 있어도, "굼바굼바 / 빙결" 같은 표시 이름이면
 * 정규화 후 "굼바굼바빙결"이 "굼바굼바"로 시작하므로 관리자로 인식된다.
 */
GoombaBot.isAdmin = function (senderName) {
  var normalizedSender = goombaNormalizeName(senderName);
  for (var i = 0; i < GoombaBotConfig.adminNames.length; i++) {
    var normalizedAdmin = goombaNormalizeName(GoombaBotConfig.adminNames[i]);
    if (normalizedAdmin && normalizedSender.indexOf(normalizedAdmin) === 0) return true;
  }
  return false;
};

module.exports = { GoombaBot: GoombaBot };




},{"./config.js":17}],19:[function(require,module,exports){

/**
 * core/router.js
 * ---------------
 * Event.COMMAND 리스너(라우터) 인프라 + !도움/!명령어 명령어를 담당한다.
 * commands/*.js가 전부 이 파일의 GoombaBot.registerCommand()로 자기 명령어를 등록한다.
 */

var GoombaBot = require("./config.js").GoombaBot;
var GoombaBotConfig = require("./config.js").GoombaBotConfig;
require("./cache.js"); // GoombaBot.storage (ON/OFF 상태 저장용)
require("./format.js"); // GoombaBot.format/search/isAdmin이 붙도록 로드만 시켜둠

GoombaBot.commands = GoombaBot.commands || {}; // require()가 여러 번 실행돼도 등록된 명령어가 안 지워지도록 방어

/** 기본은 항상 ON. !굼바봇 끄기로 저장된 값이 명시적으로 false일 때만 꺼진 상태. */
GoombaBot.isBotEnabled = function () {
  return GoombaBot.storage.readStale("bot_enabled") !== false;
};

/** hidden:true인 명령어는 !도움/!명령어 목록에 안 나온다 (재미 기능용) */
GoombaBot.registerCommand = function (name, handler) {
  if (!handler || typeof handler.execute !== "function") {
    GoombaBot.log("잘못된 명령어 등록 시도 (execute 함수 없음): " + name);
    return;
  }
  GoombaBot.commands[name] = handler;
};

/**
 * ⚠️ "!"로 시작하지 않는 일반 메시지를 처리해야 하는 기능(예: !어구감시 시작 후
 * "다음 시간을 입력해주세요" 대화 흐름)을 위한 레지스트리. 각 핸들러는
 * function(chat): boolean 형태 - 자기가 처리했으면 true를 반환해서 뒤 핸들러를
 * 건너뛴다. 대기 상태가 디스크(Database)에 저장되어 있어야 핸들러가 반응하므로,
 * 평소 잡담에는 절대 반응하지 않는다(관리자가 명시적으로 "!어구감시 시작"을 친
 * 직후에만 짧게 대기).
 */
GoombaBot._messageHandlers = GoombaBot._messageHandlers || [];
GoombaBot.registerMessageHandler = function (fn) { GoombaBot._messageHandlers.push(fn); };
GoombaBot.dispatchMessage = function (chat) {
  for (var i = 0; i < GoombaBot._messageHandlers.length; i++) {
    try {
      if (GoombaBot._messageHandlers[i](chat)) return;
    } catch (e) {
      GoombaBot.log("메시지 핸들러 처리 중 오류: " + e);
    }
  }
};

/**
 * ⚠️ chat.command가 등록된 명령어와 정확히 일치하지 않을 때, 유사도 추천을 보여주기
 * 전에 시도해볼 폴백 핸들러들. 예: "!135"(개조번호), "!강타"(세공태그), "!바위칼날"
 * (룬이름)처럼 미리 다 등록해두기 힘든(너무 많거나 동적인) 검색어를 위한 것.
 * function(chat): boolean - 자기가 처리했으면 true.
 */
GoombaBot._fallbackHandlers = GoombaBot._fallbackHandlers || [];
GoombaBot.registerFallbackHandler = function (fn) { GoombaBot._fallbackHandlers.push(fn); };

GoombaBot.dispatchCommand = function (chat) {
  var handler = GoombaBot.commands[chat.command];
  if (!handler) {
    for (var f = 0; f < GoombaBot._fallbackHandlers.length; f++) {
      try {
        if (GoombaBot._fallbackHandlers[f](chat)) return;
      } catch (fallbackError) {
        GoombaBot.log("폴백 핸들러 처리 중 오류: " + fallbackError);
      }
    }
    var suggestions = GoombaBot.search.suggest(Object.keys(GoombaBot.commands), chat.command, 3);
    if (suggestions.length === 0) {
      chat.reply(GoombaBot.format.emoji.error + " 그런 명령어는 없어요 🙈\n!도움 치면 전체 목록 나와요");
      return;
    }
    var lines = [GoombaBot.format.emoji.error + " 그런 명령어는 없어요 🙈", "", "혹시 이거 찾으셨나요?"];
    for (var i = 0; i < suggestions.length; i++) lines.push("!" + suggestions[i]);
    chat.reply(lines.join("\n"));
    return;
  }

  // ⚠️ 굼바봇이 꺼진 상태(!굼바봇 끄기)면, "!굼바봇"(상태/켜기 등 제어용) 명령어를
  // 제외한 나머지는 전부 조용히 무시한다 - 그래야 다시 켤 방법이 막히지 않는다.
  if (chat.command !== "굼바봇" && !GoombaBot.isBotEnabled()) return;

  if (handler.adminOnly && !GoombaBot.isAdmin(chat.author.name)) {
    chat.reply("관리자만 쓸 수 있는 명령어예요");
    return;
  }

  try {
    handler.execute(chat);
  } catch (executeError) {
    GoombaBot.log("명령어 실행 중 오류 (" + chat.command + "): " + executeError);
    try {
      if (GoombaBot.isAdmin(chat.author.name)) {
        var detail = (executeError && executeError.stack) ? String(executeError.stack) : String(executeError && executeError.message ? executeError.message : executeError);
        chat.reply(GoombaBot.format.emoji.warn + " 처리하다가 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.\n\n[관리자용]\n" + detail);
      } else {
        chat.reply(GoombaBot.format.emoji.warn + " 처리하다가 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.");
      }
    } catch (replyError) {}
  }
};

// ---- !도움 / !명령어 (별칭) - 기능설명+사용법+예시를 전부 보여줌 (hidden 명령어는 제외) ----
(function () {
  var F = GoombaBot.format;
  var CATEGORY_EMOJI = {
    "기본": "⭐", "정보": F.emoji.rune, "인챈트": F.emoji.enchant, "아티팩트": F.emoji.artifact,
    "거래소": F.emoji.market, "던전": "\uD83D\uDD73", "공지": F.emoji.notice, "관리자": F.emoji.admin,
    // 추가된 카테고리(보스/채집) - 기존 카테고리 줄은 그대로 두고 아래에만 추가함
    "보스": "\uD83D\uDC09", "채집": "\uD83C\uDF3F"
  };
  var CATEGORY_ORDER = ["기본", "정보", "인챈트", "아티팩트", "거래소", "던전", "공지", "관리자", "보스", "채집"];

  function buildHelpBlocks(admin) {
    var grouped = {};
    for (var name in GoombaBot.commands) {
      if (!GoombaBot.commands.hasOwnProperty(name)) continue;
      var cmd = GoombaBot.commands[name];
      if (cmd.hidden) continue; // 재미 기능은 도움말에서 제외
      if (cmd.adminOnly && !admin) continue;
      var cat = cmd.category || "기타";
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push({ name: name, summary: cmd.summary || "", usage: (cmd.usage && cmd.usage.length ? cmd.usage : ["!" + name]) });
    }

    var blocks = [];
    var seen = {};

    function renderCategory(cat) {
      if (!grouped[cat] || seen[cat]) return;
      seen[cat] = true;
      var lines = [(CATEGORY_EMOJI[cat] || "▸") + " " + cat, ""];
      var list = grouped[cat];
      for (var i = 0; i < list.length; i++) {
        lines.push("!" + list[i].name);
        if (list[i].summary) lines.push(list[i].summary);
        lines.push("", "예)");
        for (var j = 0; j < list[i].usage.length; j++) lines.push(list[i].usage[j]);
        if (i < list.length - 1) lines.push("");
      }
      blocks.push(lines.join("\n"));
    }

    for (var c = 0; c < CATEGORY_ORDER.length; c++) renderCategory(CATEGORY_ORDER[c]);
    for (var cat2 in grouped) renderCategory(cat2); // 목록에 없는 카테고리도 누락 없이

    return blocks;
  }

  function helpHandler(chat) {
    var admin = GoombaBot.isAdmin(chat.author.name);
    var target = chat.args[0];

    if (target) {
      var targetHandler = GoombaBot.commands[String(target).replace(/^!/, "")];
      if (!targetHandler || !targetHandler.detail) {
        chat.reply(F.emoji.warn + ' "' + target + '" 도움말은 아직 없어요. !도움 치면 전체 목록 나와요');
        return;
      }
      var d = targetHandler.detail;
      var lines = [d.title, ""];
      for (var i = 0; i < d.examples.length; i++) lines.push(d.examples[i]);
      if (d.features && d.features.length) {
        lines.push("", "지원 기능");
        for (var f = 0; f < d.features.length; f++) lines.push("• " + d.features[f]);
      }
      chat.reply(lines.join("\n"));
      return;
    }

    var helpBlocks = [
      [
        "\uD83D\uDCDA 정보",
        "!룬 (이름) — 룬 검색 · 예) !룬 화염 · !룬 죽음",
        "!룬 고대 (이름) · !룬 원형 (이름) · !룬 신규 · 예) !룬 고대 유령 용",
        "!룬 도감 — 시즌별 전체 목록",
        "!룬워드 (이름) · !룬워드 도감",
        "!칭호 (이름) · !칭호 도감",
        "!아이템 (이름) · !아이템 도감",
        "!인챈트 (이름) · !인챈트 도감",
        "!아티팩트 (이름) · !아티팩트 도감",
        "",
        "\u2694\uFE0F 직업 정보",
        "!직업명 — 추천 룬·세팅 요약 · 예) !전사 · !기사",
        "!직업명 룬 · 개조 · 세공 · 스탯 · 펫 · 사이클 · 아티팩트",
        "예) !전사 룬 · !기사 개조"
      ],
      [
        "\uD83D\uDD25 마도저항",
        "!마저 (저항) · 예) !마저 3200",
        "!마저 목표 (현재) (목표)",
        "!마저 전체 (저항) · !마저 비교 (A) (B)",
        "",
        "\uD83E\uDDEE 배율 계산기 (실험적)",
        "!배율 (직업) (스탯) (룬...)",
        "예) !배율 검술 연7061 강3806 치9236 추2888 스3332 타오르는영광",
        "!배율가이드 · !배율입력정보",
        "",
        "\uD83D\uDD73 던전",
        "!어구 · !어구 알림 30분뒤 · !어구감시",
        "!심구 · !심구 켜기 · 끄기 · 상태 · !검구",
        "",
        "\uD83D\uDD0E 검색",
        "!개조 (번호) · !세공 (태그) · 예) !개조 246 · !세공 강타",
        "",
        "\uD83D\uDCB0 거래소 · !시세 (이름) · 예) !시세 마력석",
        "\uD83D\uDCE2 공지 · !공지 · !점검 · !이벤트 · !패치"
      ],
      [
        "\uD83D\uDCDC 생활 스크롤",
        "!스크롤 (스킬) · 예) !스크롤 대장",
        "!스크롤 경험치 (현재),(목표) (스킬) · 예) !스크롤 경험치 24,26 목공",
        "!스크롤 재료 (이름) · 예) !스크롤 재료 가죽",
        "!스크롤 글란 — 시즌3 글란 스크롤 9종",
        "",
        "\uD83D\uDC09 보스 공략",
        "!보스 · !어비스 · !레이드",
        "",
        "\uD83C\uDF3F 채집",
        "!채집 · !채집 (재료명) · 예) !채집 나무류 · !채집 통나무",
        "",
        "\uD83D\uDCD6 기타",
        "!도움 · !버전"
      ]
    ];
    for (var hb = 0; hb < helpBlocks.length; hb++) {
      chat.reply("\uD83D\uDCD6 굼바봇 명령어 (" + (hb + 1) + "/" + helpBlocks.length + ")\n" + helpBlocks[hb].join("\n"));
    }
  }

  GoombaBot.registerCommand("도움", {
    category: "기본", summary: "명령어 목록 (기능설명/사용법/예시 전부 표시)", usage: ["!도움", "!도움 룬"],
    execute: helpHandler
  });

  // !명령어는 !도움과 완전히 동일하게 동작하는 별칭
  GoombaBot.registerCommand("명령어", {
    category: "기본", summary: "!도움과 동일", usage: ["!명령어"],
    execute: helpHandler
  });
})();

module.exports = { GoombaBot: GoombaBot };




},{"./cache.js":16,"./config.js":17,"./format.js":18}],20:[function(require,module,exports){
module.exports={
  "name": "허상의 정박지",
  "aliases": ["상어", "허상", "정복지", "정박지", "허상의정복지"],
  "category": "abyss",
  "categoryLabel": "어비스",
  "icon": "⚓",
  "subtitle": "『탐색·초보 기갱용』 초간단 공략",
  "intro": [
    "모든 몬스터 공통! 냥탄은 아끼지 맙시다!",
    "→ 브레이크 게이지가 뜨면 냥탄을 하나씩 던져주세요!"
  ],
  "sections": [
    {
      "numLabel": "①",
      "icon": "🎵",
      "title": "1번 방",
      "lines": [
        "① 오른쪽 음유 석상부터 부수기!",
        "② 부쉈으면 12시 또는 7시 방향으로 이동! (전사라면 7시 방향 추천)",
        "③ 파티원이 함께 이동해서 몹을 몰아 잡아요!"
      ],
      "warning": "원거리 몬스터는 혼자 가면 안 따라와요! 파티원 4명 모두 같이 이동!"
    },
    {
      "numLabel": "②",
      "icon": "🚪",
      "title": "2번 방",
      "lines": [
        "① 파티원 4명 모두 동시에 입장!",
        "② 입장하면서 냥탄 하나씩 던져주기!",
        "③ 브레이크 스킬이 열리면 파티원 모두 몹한테 붙어서 브레이크 스킬 사용!"
      ]
    },
    {
      "numLabel": "③",
      "icon": "🏴‍☠️",
      "title": "3번 방 - 보스",
      "lines": [
        "① 그냥 보스를 계속 때리세요!",
        "② 보스가 어떤 스킬을 써도 일단 무시하고 공격!"
      ]
    },
    {
      "numLabel": "④",
      "icon": "👻",
      "title": "\"추락의 뱃고동\"이 나온다면?",
      "lines": [
        "가운데에 큰 유령선 등장!",
        "",
        "① 4명 모두 모서리 대포로 이동!",
        "② 유령선을 향해 대포 발사!"
      ],
      "warning": "배에 부딪히면 죽을 수 있습니다."
    }
  ],
  "core": {
    "icon": "⭐",
    "title": "이것만 기억하세요!",
    "lines": [
      "1번 방: 4명 같이 이동!",
      "→ 2번 방: 4명 같이 입장 + 몹한테 붙기!",
      "→ 3번 방: 보스 공격!",
      "→ 유령선: 대포 쏘기!"
    ]
  },
  "footer": [
    "이 만화는 8월 22일 카톡 음유시인 방에서 검수 후 제작한 공략 만화입니다.",
    "더 좋은 공략이나 수정할 부분이 있다면 편하게 올려주세요! 함께 더 좋은 공략을 만들어봐요!"
  ],
  "source": "사용자 제공 인포그래픽(허상의 정박지 - 탐색·초보 기갱용 초간단 공략, 2026-08-22 카톡 음유시인방 검수)"
}

},{}],21:[function(require,module,exports){
module.exports={
  "name": "광기의 동굴",
  "aliases": ["동굴", "광기", "광기의동굴"],
  "category": "abyss",
  "categoryLabel": "어비스",
  "icon": "🕳️",
  "pending": true,
  "source": "사용자 요청으로 공식명+별칭 체계만 우선 등록됨 - 공략 자료(인포그래픽 등) 미제공, 임의 데이터 생성 안 함"
}

},{}],22:[function(require,module,exports){
module.exports={
  "name": "흩어진 물길",
  "aliases": ["물길", "흩어진물길"],
  "category": "abyss",
  "categoryLabel": "어비스",
  "icon": "🌊",
  "pending": true,
  "source": "사용자 요청으로 공식명+별칭 체계만 우선 등록됨 - 공략 자료(인포그래픽 등) 미제공, 임의 데이터 생성 안 함"
}

},{}],23:[function(require,module,exports){
module.exports={
  "name": "카브락",
  "category": "raid",
  "categoryLabel": "레이드",
  "icon": "🐉",
  "subtitle": "어려움 핵심 패턴 공략",
  "sections": [
    {
      "numLabel": "①",
      "icon": "🌀",
      "title": "패시브 · 침식의 모래",
      "lines": [
        "모래 피격 횟수 누적 관리",
        "",
        "• 최대 3회까지 허용",
        "• 4번째 피격 → 석화"
      ],
      "warning": "모래 피격 횟수를 반드시 관리하세요."
    },
    {
      "numLabel": "②",
      "icon": "💫",
      "title": "휩쓸기 / 꼬리치기",
      "lines": [
        "입문보다 공격 범위가 넓습니다.",
        "",
        "💡 빨간 장판을 빠르게 벗어나고",
        "외곽으로 유도하세요."
      ]
    },
    {
      "numLabel": "③",
      "icon": "😱",
      "title": "혼돈의 부름",
      "lines": [
        "👥 2명 이상 붙어 있어야 합니다."
      ],
      "warning": "혼자 떨어지면 공포 걸림."
    },
    {
      "numLabel": "④",
      "icon": "☄️",
      "title": "공습",
      "lines": [
        "💥 2~3명이 함께 맞아 피해 분산"
      ],
      "warning": "혼자 맞으면 즉사급 피해."
    },
    {
      "numLabel": "⑤",
      "icon": "🗡️",
      "title": "대지가르기",
      "lines": [
        "중앙의 빨간 원을 피하고",
        "바깥쪽 안전 구역으로 이동."
      ],
      "warning": "후반부 연속 사용 주의."
    },
    {
      "numLabel": "⑥",
      "icon": "🪨",
      "title": "모래지옥",
      "lines": [
        "🪨 맵 전체에 돌기둥 생성",
        "",
        "• 돌기둥 사이 안전지대로 이동",
        "• 돌기둥은 파괴되지 않음",
        "• 이동 경로를 제한하므로 위치 기억"
      ]
    }
  ],
  "core": {
    "icon": "⭐",
    "title": "공통 핵심",
    "lines": [
      "모래 피격 횟수 관리",
      "→ 장판 외곽 유도",
      "→ 2인 이상 패턴 대응",
      "→ 돌기둥 위치 기억",
      "→ 파티원 역할 분담"
    ]
  },
  "source": "사용자 제공 인포그래픽(카브락 레이드 어려움 핵심 패턴 공략, 메이븐·초코뱁빠)"
}

},{}],24:[function(require,module,exports){
module.exports=[
  {
    "class": "검술사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "조화"
        ],
        "reason": "치명·추가타·무방비·공격력·범용피해 중심. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "대검전사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "강타"
        ],
        "reason": "브레이크·강타 중심 딜. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "기사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "조화"
        ],
        "reason": "브레이크 서브딜러 범용딜. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "전사",
    "status": "recommended",
    "builds": [
      {
        "name": "평딜 세팅",
        "type": "general",
        "artifacts": [
          "기교",
          "강인함",
          "강타",
          "분쇄"
        ],
        "reason": "상시 딜 위주 세팅. 5번째 자리는 원문에 '+@'로 표기 - 2026-08-27 사용자가 다시 보내준 전체 인포그래픽에 후보 목록(강타/마력/순수/조화/은의기사)이 명시돼있어 추가함, 상황별 택1로 남겨둠(임의로 확정 안 함)",
        "source": [
          "전사 V1 가이드(2026-08-14, 상댕)"
        ]
      },
      {
        "name": "변신 세팅",
        "type": "transformation",
        "artifacts": [
          "유성우",
          "연사",
          "분노",
          "가호"
        ],
        "reason": "팔라딘 변신 극딜용. 5번째 자리는 원문에 '조화 or 은의 기사'로 택1 표기돼 있어 상황별 선택으로 남겨둠",
        "source": [
          "전사 V1 가이드(2026-08-14, 상댕)"
        ]
      }
    ],
    "updatedAt": "2026-08-24",
    "source": [
      "전사 V1 가이드(2026-08-14, 상댕)"
    ]
  },
  {
    "class": "도적",
    "status": "unverified",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "추가타·연타 중심(8/13 스킬 상향, 아티팩트 자체 변화는 미확인). 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "듀얼블레이드",
    "status": "unverified",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "순수",
          "조화",
          "연타"
        ],
        "reason": "지속딜 중심, 확정 어려움",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "격투가",
    "status": "unverified",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "치명·추가타·연타 중심. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "궁수",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "치명·추가타·공격력·연타 중심. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "석궁사수",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "탄약·연타 다수딜. 어비스=분쇄, 힐러 동반=순수 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "장궁병",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "조화"
        ],
        "reason": "범용 딜. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      },
      {
        "name": "변신·누킹",
        "type": "transformation",
        "artifacts": [
          "유성우",
          "연사",
          "분노",
          "가호",
          "조화"
        ],
        "reason": "궁극기 비중이 낮은 편이라 변신 아티팩트를 딜사이클에 넣기 유리",
        "source": [
          "namu.wiki 장궁병 문서"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "namu.wiki",
      "role-based inference"
    ]
  },
  {
    "class": "마법사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "조화"
        ],
        "reason": "범용딜(지혜=캐스팅 보완 시 대체 가능)",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "화염술사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "강타"
        ],
        "reason": "변신을 사용하지 않는 세팅이라 상시 강화형 위주. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "vortexgaming.io 화염술사 가이드"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "vortexgaming.io"
    ]
  },
  {
    "class": "빙결술사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "조화"
        ],
        "reason": "원소는 필수 아님, 속성 트리거 확보 시 상황부 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "전격술사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "예열형 딜, 원소·연타 시너지 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "암흑술사",
    "status": "unverified",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "치명·추가타·연타 중심(8/13 궁극기·신규스킬 조정 예고, 재검증 필요)",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "사제",
    "status": "unverified",
    "builds": [
      {
        "name": "딜 기여형",
        "type": "dps_support",
        "artifacts": [
          "강인함",
          "기교",
          "순수",
          "분쇄",
          "조화"
        ],
        "reason": "개인딜+파티딜 기여를 함께 고려",
        "source": [
          "role-based inference"
        ]
      },
      {
        "name": "지원·생존형",
        "type": "support",
        "artifacts": [],
        "reason": "구체적인 지원·생존형 아티팩트 조합은 확인된 자료가 없어 비워둠(임의 생성 안 함)",
        "source": []
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "힐러",
    "status": "unverified",
    "builds": [
      {
        "name": "딜 기여형",
        "type": "dps_support",
        "artifacts": [
          "강인함",
          "기교",
          "순수",
          "연타",
          "분쇄"
        ],
        "reason": "개인딜보단 파티 기여용 딜 보조. 8/13 궁극기 조정 이후 재검증 필요",
        "source": [
          "role-based inference"
        ]
      },
      {
        "name": "지원·생존형",
        "type": "support",
        "artifacts": [],
        "reason": "구체적인 지원·생존형 아티팩트 조합은 확인된 자료가 없어 비워둠(임의 생성 안 함)",
        "source": []
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "수도사",
    "status": "recommended",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "치명·추가타·연타 중심. 분쇄는 어비스/브레이크 콘텐츠에서 우선 고려",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "음유시인",
    "status": "unverified",
    "builds": [
      {
        "name": "딜 기여형",
        "type": "dps_support",
        "artifacts": [
          "강인함",
          "기교",
          "순수",
          "분쇄",
          "조화"
        ],
        "reason": "지원+범용딜, 운용따라 차이 있음",
        "source": [
          "role-based inference"
        ]
      },
      {
        "name": "지원·생존형",
        "type": "support",
        "artifacts": [],
        "reason": "구체적인 지원·생존형 아티팩트 조합은 확인된 자료가 없어 비워둠(임의 생성 안 함)",
        "source": []
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  },
  {
    "class": "악사",
    "status": "recommended",
    "builds": [
      {
        "name": "변신 딜",
        "type": "transformation",
        "artifacts": [
          "유성우",
          "연사",
          "분노",
          "가호",
          "조화"
        ],
        "reason": "팔라딘 변신 시 빛의 화살(유성우 6발+연사 2발)과 화살당 공증 중첩(분노), 해방 시 피증(가호)으로 순간 극딜 - 다만 여러 출처에서 \"유성우+연사 조합 자체는 지속딜 대비 데미지가 높지 않다\"는 평가도 있어 참고만",
        "source": [
          "arca.live/b/mabimobile/159662893"
        ]
      },
      {
        "name": "딜증 / 상시 딜",
        "type": "general",
        "artifacts": [
          "영웅",
          "강인함",
          "기교",
          "강타",
          "연타"
        ],
        "reason": "상시 공격력·치명타·추가타·강타·연타 기반 딜 증가",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "arca.live/b/mabimobile/159662893",
      "role-based inference"
    ]
  },
  {
    "class": "댄서",
    "status": "unverified",
    "builds": [
      {
        "name": "일반 딜",
        "type": "general",
        "artifacts": [
          "강인함",
          "기교",
          "분쇄",
          "순수",
          "연타"
        ],
        "reason": "치명·추가타·연타 중심(8/13 상향, 아티팩트 자체 변화는 미확인)",
        "source": [
          "role-based inference"
        ]
      }
    ],
    "updatedAt": "2026-08-21",
    "source": [
      "role-based inference"
    ]
  }
]

},{}],25:[function(require,module,exports){
module.exports={
  "_note": "API(effects_html)가 실제 게임 데이터보다 불완전한 인챈트만 여기 등록. 사용자가 실기기 스크린샷으로 직접 확인해준 값만 넣는다(추측 절대 금지) - 보너스 효과(증폭으로 랜덤하게 붙는 부분)는 여기 안 넣는다(스크롤마다 달라서 고정값으로 안내할 수 없음, !인챈트가 이미 별도 안내문구로 처리함). API가 나중에 스스로 값을 채우면 이 파일 값이 오래된 걸로 남을 수 있으니, 실기기에서 다시 확인되면 갱신할 것.",
  "침잠+": {
    "effects": ["공격력 +1.90%", "추가타 +60", "연타 강화 +60"]
  }
}

},{}],26:[function(require,module,exports){
module.exports={
  "기사": [
    "강타",
    "보조",
    "연타"
  ],
  "대검전사": [
    "강타",
    "보조",
    "강타/보조 쿨"
  ],
  "검술사": [
    "강타",
    "연타",
    "이동"
  ],
  "격투가": [
    "강타",
    "이동",
    "강타쿨/이동쿨",
    "방해/보조"
  ],
  "화염술사": [
    "원소",
    "연타",
    "강타"
  ],
  "마법사": [
    "원소",
    "방해",
    "연타/강타/소환"
  ],
  "전격술사": [
    "원소",
    "강타",
    "보조",
    "방해",
    "보조쿨"
  ],
  "빙결술사": [
    "원소",
    "소환",
    "생존",
    "강타"
  ],
  "석궁사수": [
    "원소",
    "강타",
    "연타"
  ],
  "도적": [
    "방해",
    "연타",
    "소환/이동/강타"
  ],
  "음유시인": [
    "방해",
    "연타",
    "보조",
    "강타"
  ],
  "악사": [
    "방해",
    "강타",
    "연타",
    "보조"
  ],
  "장궁병": [
    "방해",
    "강타",
    "연타"
  ],
  "힐러": [
    "보조",
    "보조쿨",
    "연타",
    "강타",
    "소환"
  ],
  "사제": [
    "보조",
    "강타",
    "보조쿨",
    "방해"
  ],
  "수도사": [
    "보조",
    "연타",
    "보조쿨",
    "이동",
    "방해"
  ],
  "듀얼블레이드": [
    "연타",
    "이동",
    "강타",
    "보조"
  ],
  "궁수": [
    "연타",
    "방해",
    "강타"
  ],
  "전사": [
    "방해",
    "강타",
    "이동"
  ],
  "암흑술사": [
    "소환",
    "방해",
    "연타",
    "보조"
  ],
  "댄서": [
    "연타",
    "이동",
    "강타",
    "보조"
  ]
}

},{}],27:[function(require,module,exports){
module.exports={
  "batchSize": 10,
  "note": "표시된 필요 수량은 데코 상자를 10회 제작 기준으로 화면에 표시된 값을 그대로 옮긴 것입니다(스크린샷의 \"10회\" 설정 기준). 1회 제작 시 필요량은 표시 수량 ÷ 10 입니다.",
  "categories": [
    {
      "category": "나무류",
      "boxes": [
        {
          "box": "독특한 옷장(컬러A) 데코 상자",
          "material": "통나무",
          "qtyPer10": 450,
          "confidence": "confirmed"
        },
        {
          "box": "깔끔한 2층 침대(컬러A) 데코 상자",
          "material": "상급 원목",
          "qtyPer10": 500,
          "confidence": "confirmed"
        },
        {
          "box": "수려한 화이트 스톤 바닥 데코 상자",
          "material": null,
          "materialHint": "갈색 덩어리 아이콘 - \"상급 목재\" 계열로 추정되나 이미지가 흐려 정확한 이름 확인 필요",
          "qtyPer10": 900,
          "confidence": "확인 필요"
        },
        {
          "box": "훌륭한 식탁(컬러A) 데코 상자",
          "material": "단단한 통나무",
          "qtyPer10": 40,
          "confidence": "confirmed"
        }
      ]
    },
    {
      "category": "광석류",
      "boxes": [
        {
          "box": "깔끔한 벽난로(컬러A) 데코 상자",
          "material": "돌조각",
          "qtyPer10": 400,
          "confidence": "confirmed"
        },
        {
          "box": "재료 전송기 데코 상자",
          "material": "돌가루",
          "qtyPer10": 600,
          "confidence": "confirmed"
        },
        {
          "box": "귀환 신호기 데코 상자",
          "material": "돌조각",
          "qtyPer10": 900,
          "confidence": "confirmed"
        },
        {
          "box": "정교한 오르골 데코 상자",
          "material": "백돌조각",
          "qtyPer10": 290,
          "confidence": "medium"
        }
      ]
    },
    {
      "category": "기타",
      "boxes": [
        {
          "box": "편안한 수납장(컬러A) 데코 상자",
          "material": null,
          "materialHint": "갈색 덩어리 아이콘 - 글자가 \"육포\"처럼 보이나 재료명으로는 어색해 확인 필요",
          "qtyPer10": 600,
          "confidence": "확인 필요"
        },
        {
          "box": "뛰어난 수공예 파티션(컬러A) 데코 상자",
          "material": null,
          "materialHint": "황금빛 볏짚/밀 다발 아이콘 - \"~줄기\" 계열로 추정되나 정확한 이름 확인 필요",
          "qtyPer10": 300,
          "confidence": "확인 필요"
        },
        {
          "box": "색다른 찻잎 포대(패턴A) 데코 상자",
          "material": "삼잎",
          "qtyPer10": 260,
          "confidence": "confirmed"
        },
        {
          "box": "고상한 갈대 빗자루(타입A) 데코 상자",
          "material": "나뭇가지",
          "qtyPer10": 90,
          "confidence": "confirmed",
          "tip": "캠프파이어 키트보다는 조금 더 많은 나뭇가지 채집 가능 - 헤이즐넛이나 위험 거미줄에서 채집 시도"
        },
        {
          "box": "아늑한 목재 목조(컬러A) 데코 상자",
          "material": "물이 든 병",
          "qtyPer10": 400,
          "confidence": "medium"
        },
        {
          "box": "고상한 꽃잎 세숫대야 데코 상자",
          "material": "생꽃잎",
          "qtyPer10": 100,
          "confidence": "confirmed"
        },
        {
          "box": "우아한 향로(컬러C) 데코 상자",
          "material": "라벤더 꽃",
          "qtyPer10": 100,
          "confidence": "confirmed"
        },
        {
          "box": "수수한 거미줄(타입D) 데코 상자",
          "material": "거미줄",
          "qtyPer10": 100,
          "confidence": "confirmed",
          "tip": "거미줄 200개(화면 하단에 표시된 참고 문구 - 정확한 맥락 확인 필요)"
        },
        {
          "box": "우아한 허브 건조대(타입A) 데코 상자",
          "material": "허브",
          "qtyPer10": 100,
          "confidence": "confirmed"
        }
      ]
    }
  ],
  "woodGatheringInfo": {
    "note": "나무류 섹션 옆 \"추가 정보\" 패널 내용(이미지 원문)",
    "entries": [
      {
        "material": "부드러운 등나무",
        "source": "침엽수에서 채집",
        "sourceTreesRaw": "붉은나무, 확인 필요(이미지가 흐려 두 번째 나무 이름 불명확 - \"감옷나무\"로 보이나 미확정)",
        "extra": "부드러운 등나무는 데코 제작대 루트가 따로 없음 - 부드러운 목재를 찾아서 부드러운 통나무 30개 정도 채집하는 방식으로 보임(문구 일부 불확실)"
      },
      {
        "material": "단단한 통나무",
        "source": "활엽수에서 채집",
        "sourceTreesRaw": "확인 필요(이미지가 흐려 \"활엽수 = 침엽수, ○○나무 제외 전부\"에서 제외 대상 나무 이름 불명확 - \"벼락나무\" 또는 \"벚나무\"로 추정)"
      }
    ]
  },
  "s3": {
    "asOf": "2026-12-30",
    "source": "공식 12/17 업데이트 노트(3605161) · 나무위키 사냥터 12/28(구역별은 커뮤니티 기준)",
    "note": "시즌3 생활 스킬 최대 레벨 37→40 · 글란·거인의 무덤 신규 채집물 11종(공식 노트 기준)",
    "items": [
      {
        "skill": "나무 베기",
        "icon": "🌲",
        "level": 35,
        "name": "비늘 나무",
        "place": "거인의 무덤",
        "products": "특급 통나무+",
        "golden": "황금 나뭇가지"
      },
      {
        "skill": "광석 캐기",
        "icon": "⛏️",
        "level": 35,
        "name": "흑철 광맥",
        "place": "거인의 무덤",
        "products": "흑철 광석",
        "golden": "황금 부스러기"
      },
      {
        "skill": "약초 채집",
        "icon": "🌿",
        "level": 30,
        "name": "선라이트 허브",
        "place": "거인의 무덤",
        "products": "선라이트 허브",
        "golden": "황금 네잎클로버"
      },
      {
        "skill": "약초 채집",
        "icon": "🌿",
        "level": 35,
        "name": "겹겹 버섯",
        "place": "거인의 무덤",
        "products": "겹겹 버섯",
        "golden": "황금 이끼+ (신규)"
      },
      {
        "skill": "양털 깎기",
        "icon": "🐑",
        "level": 35,
        "name": "노을 양",
        "place": "글란",
        "products": "특급 양털+",
        "golden": "황금 양털+"
      },
      {
        "skill": "추수",
        "icon": "🌾",
        "level": 30,
        "name": "보리",
        "place": "글란",
        "products": "보리",
        "golden": "황금 줄기"
      },
      {
        "skill": "호미질",
        "icon": "🥕",
        "level": 27,
        "name": "마늘",
        "place": "글란",
        "products": "마늘",
        "golden": "황금 부스러기"
      },
      {
        "skill": "호미질",
        "icon": "🥕",
        "level": 30,
        "name": "순무",
        "place": "글란",
        "products": "순무",
        "golden": "황금 순무 (신규)"
      },
      {
        "skill": "곤충 채집",
        "icon": "🦋",
        "level": 1,
        "name": "설원 곤충 무리",
        "place": "글란·거인의 무덤",
        "products": "설원 곤충",
        "golden": "황금 하늘소 (신규)"
      },
      {
        "skill": "곤충 채집",
        "icon": "🦋",
        "level": 30,
        "name": "메마른 곤충 무리",
        "place": "거인의 무덤",
        "products": "메마른 곤충",
        "golden": "황금 하늘소 (신규)"
      },
      {
        "skill": "낚시",
        "icon": "🐟",
        "level": 35,
        "name": "얼음 계곡 낚시터",
        "place": "거인의 무덤",
        "products": "화이트피시, 곤들매기",
        "golden": "황금 곤들매기 (신규)"
      }
    ],
    "areas": [
      {
        "area": "거인의 무덤 1구역",
        "items": "나무·뾰족 나무·약초·마나 허브"
      },
      {
        "area": "2구역 (끓어오르는 둔덕)",
        "items": "뾰족·굵은 나무, 흑철 광맥"
      },
      {
        "area": "3구역 (거인의 수렵지)",
        "items": "설원·메마른 곤충 무리"
      },
      {
        "area": "4구역",
        "items": "비늘 나무, 선라이트 허브"
      },
      {
        "area": "5구역 (고대의 전장)",
        "items": "튼튼·겹겹 버섯"
      },
      {
        "area": "8구역 (얼음 폭포)",
        "items": "동 광맥, 얼음 계곡 낚시터"
      }
    ],
    "processing": [
      "흑철강괴",
      "특급 목재+",
      "겹겹 버섯 포자/진액",
      "불꽃의 결정"
    ],
    "areaNote": "구역별 배치는 나무위키 사냥터(12/28)·커뮤니티 기준이라 구역별 광맥 밀집도는 확인 중",
    "levelNote": "생활 스킬 최대 레벨 37 → 40 (17종)"
  }
}
},{}],28:[function(require,module,exports){
module.exports={
  "화법": "화염술사",
  "불법": "화염술사",
  "빙결": "빙결술사",
  "빙술": "빙결술사",
  "전격": "전격술사",
  "장궁": "장궁병",
  "대검": "대검전사",
  "듀블": "듀얼블레이드",
  "석궁": "석궁사수",
  "음유": "음유시인",
  "암흑": "암흑술사",
  "법사": "마법사",
  "검술": "검술사",
  "검방": "전사",
  "검방전사": "전사"
}

},{}],29:[function(require,module,exports){
module.exports={
  "화염술사": [
    "⚠️ 2026-08-24 사용자 확인(시즌2 세팅가이드 이미지 자료): 시즌2 폭격·청염·분출(개조 136) 세팅 기준 '청폭분 사이클' A/B/C/D로 확정 - 이전(2026-08-21)에 mabilife.com 근거로 '운용형(고정 사이클 없음)'으로 정정했던 내용을 이번 자료 확인 후 다시 교체",
    "A: 421 31115 / 3단계 진입 후 113 15 123 5113 13 / 1415 125 1115",
    "B: 113 15 123 5113 13 / 3단계 진입",
    "C: 1415 125 115 / 3단계 진입",
    "D: 6 313 24 31 113 15 평13",
    "운용: 평상시 A→B→C→B→C… 반복, 궁극기 사용 시 D→C→B→C… 반복"
  ],
  "힐러": [
    "기본: 51433 433 (반복)",
    "5스, 4스는 콜 돌아올 때마다 3스 쓰기 전에 사용",
    "⚠️ 시즌2 재검증 필요 (위 사이클은 이전 세션에 확보된 자료 기준, 시즌2 최신 확인 안 됨)"
  ],
  "악사": [
    "※ 공통 핵심: 4스 전에 무드를 넘기는 것이 중요",
    "[조속종]\n오프닝\n331435\n반복\n14353(5평)1435",
    "[조순매 - 월식]\n3평1425\n이후\n14351425 반복",
    "[조순매 - 일식]\n평1평2435\n이후\n14251435 반복",
    "※ 무드 상황에 따라 평타를 섞어 사이클 조정",
    "⚠️ 2026-08-27 사용자 제공(\"악사 가이드!! (8.27패치 이후)\" 인포그래픽): 악세서리 조율/순환/종장 세팅 기준 - 오프닝 4315→평5→평5→15 / 그 이후 반복 평평4→평5→35→15 (개조 3 4 5, 박애 스위칭 2 3 5). 위 기존 3개 사이클(조속종/조순매-월식/조순매-일식)과는 별도 자료로 원문 그대로 추가 - 어느 쪽이 최신/우선인지는 확인 안 됨(둘 다 유효할 수 있음)"
  ],
  "대검전사": [
    "시즌2 기본 골격: 145 → 55 → 46 → 1435 및 55 반복 (심장찌르기는 브레이크 타이밍에 맞춰 차징)",
    "발구르기(3스)가 1초 이하 남으면 기다렸다 사용, 남았어도 스사속 충분하면 2스(라이징) 먼저 써도 무방",
    "무료 5스 / 1435 / 1425는 콜감·세공에 따른 분기(콜감 부족 시 3145, 3소 콜이면 1345 또는 1435, 그래도 부족하면 1425)",
    "⚠️ 위 조합은 세팅·상황에 따라 갈리는 기본 골격이며 절대 고정 사이클은 아님"
  ],
  "석궁사수": [
    "🎯 꿰화산 [146][범용성 246]\n시작 51 / 반복 444(5)132",
    "🎯 꿰산반 [234]\n444(5)32 444(5) 112\n3스 쿨일시, 1,2 사용\n🎆궁: 444(5)444(5)32",
    "🎯 꿰균반 [234]\n반복 4442(5)31, 모자랄 때 궁\n🎆궁: 444(5)2 444(5)2",
    "🎯 꿰균산 [246 또는 234]\n반복 4442(5)31 산탄 쿨 돌시 53(4)1\n또는 4442(5)(2)313 4442(5)(2)113\n\n-어비스 추천 딜싸-\nYES 프록: 444 252 31 52 3(4)1 444 25 31 442 궁\nNO 프록: 444 2 31 52 31 444 2 = 31로 탄 채우고 균열 궁\n🎆궁: 444252 44425 31 52",
    "🎯 꿰화균 [-]\n반복 4442(5)131, 모자라면 4스 2번",
    "🎯 꿰화반 [146 또는 134]\n1 444(5) 32 444(5) 13 반복\n3스 쿨일시, 1,2 사용"
  ],
  "궁수": [
    "📌 기본 사이클\n541310 → 51310\n반복",
    "📌 궁극기 사이클\n564 → 110 → 110 → 510\n→ 54 → 110 → 110 → 510",
    "📌 바람결 0 시작\n564 → 110 → 110 → 510 → 110 ...",
    "📌 바람결이 남아있거나 풀게이지\n654 → 131 → 510 → 110 ...",
    "상황(적 위치·패턴·바람결 잔량)에 따라 1·2·3스킬을 유동적으로 섞어 쓰며, 기본 골격은 위 사이클을 유지"
  ],
  "검술사": [
    "시즌2(최신) 핵심: 모든 비검을 14로만 터는 '쐐기 검술'이 시즌2 검술 트리 중 최고 효율 - 집중 게이지(치명·스킬 강화)를 최대한 유지하며 14 반복, 평정 스택 유지에 신경쓸 것",
    "⚠️ 시즌2 재검증 필요 (시즌1 참고): 관평일 1345·1344(집중 on) / 1445(집중 off) · 관무맹 1344 134(공짜비검) 시작, 14(비검쿨시 2)34 반복 또는 1344"
  ],
  "기사": [
    "⚠️ 시즌2 재검증 필요: 서약(기사단의 서약) 켜짐 시 [4-평-3-1] 반복(방패 빛날 때 평-3으로 4스 빠르게 굴리기), 안 켜졌으면 [5-평-3-1] 또는 1-평 섞기",
    "명예 게이지를 채워 서약을 자주 발동시키는 게 핵심 - 서약 지속 중 4스 5~6회가 목표",
    "돌파 135(지진 강화) / 156(기사단 소집) / 145(격돌) 세팅별로 갈릴 수 있음"
  ],
  "전사": [
    "운용형(고정 사이클 없음) - 투지 관리가 핵심",
    "풀투지에서 붕괴 → 극점 → 풀투지 극점 → 붕괴 식으로 교차 사용",
    "룬트리별로 다름: 패기/돌격/붕괴 조합은 무기룬 쿨감 고정, 1스 미사용, 유동적 운용 / 맹공/극점/붕괴 조합은 투지 사용처가 고정된 편"
  ],
  "도적": [
    "시즌2(최신): 중독딜이 사실상 삭제되고 평타 지속딜러로 개편됨. 60렙 패시브(평타 3회시 쿨감)로 시즌 스킬이 평타 기반 랜덤 발동 - 고정 사이클보다 평타 유지+오버차지 관리가 핵심",
    "덫(스플린터 트랩) 룬이 사실상 필수, 은신은 유틸로 활용",
    "(시즌1, 현재는 폐기된 방식) 독무 41532평 반복 - 시즌2에서 덫 룬 채용으로 더 이상 사용되지 않음"
  ],
  "듀얼블레이드": [
    "운용형(고정 사이클 없음) - 질풍/버블 획득이 랜덤이라 정형화된 숫자 사이클이 없음",
    "일반 규칙: 5스는 보통 0~1버블일 때 사용(버블 기댓값 3), 단 3버블 상태에서 5스 쿨이 돌면 5-5-5로 연속 사용",
    "강화 스킬은 대부분 강화5가 최강(4스 버프 돌릴 때는 예외) - 4스(리버레이트)는 끊기지 않게 유지, 궁 돌 때마다 사용"
  ],
  "격투가": [
    "⚠️ 시즌2 재검증 필요(2025년 6월 시즌2 정식출시 전 개발단계 자료): 강격 2351 44 3141 / 무방비(브레이크) 시 2352 44 3142 / 궁극기 시 2351 2351 / 무방비+궁극기 시 2352 2352",
    "강격&약점 세팅: 2351 444 311 / 무방비 시 2352 444 312",
    "열혈 세팅: 525351 444 11 / 무방비 525352 444 12, 궁 시 5255 5535"
  ],
  "장궁병": [
    "⚠️ 시즌2 재검증 필요(2025년 10월 시즌1 자료, 작성자 본인도 정확한지 확신 못한다고 밝힘): 초내돌 4321534 62223 / 비내돌 313432평353134 62223",
    "궁극기 회전율이 전 직업 중 최상급이라 딜사이클 1바퀴에 궁극기가 자연스럽게 포함됨 - 저격 자세로 용화살 4발 충전 후 데들리 샷×3 + 드래곤 베인(잡몹 많으면 데스 스팅어 혼용)"
  ],
  "마법사": [
    "⚠️ 시즌2 재검증 필요(2025년 10월 시즌1 자료): 우운서(운석+우레+서리가시) 41 시작, 12345 순서대로 / 우운산(운석+우레+빙창) 41325 시작, 쿨 되는 대로",
    "시즌2에서는 캐스팅(빠른 스킬) 속도 확보가 핵심 - 마나 회복이 캐스팅 속도에 크게 좌우됨"
  ],
  "빙결술사": [
    "운용형(고정 사이클 없음) - 3스(공격력 증가, 15초) 켠 상태 유지하며 1스 빙검 우선, 브레이크(브익) 타이밍 놓치지 않기, 궁극기 쓰기 전 4스 미리 깔아두기",
    "서리 자원을 궁 게이지·쿨감으로 전환, 북풍 6중첩 시 '북풍의 인도자' 발동",
    "참고: '빙빙북' 세팅에서 422111로 시작하는 사례도 있음(정형화된 사이클은 아님)"
  ],
  "전격술사": [
    "⚠️ 사이클 미정립 상태(작성자 본인이 직접 밝힘, 시즌2 재검증 필요): 5 444 2 3 1로 시작, 불(과충전 트리거) 들어올 때마다 1스, 과충전 끝나기 직전에 불이면 5스",
    "불 들어오고 안 들어오고에 따라 사이클이 크게 바뀌어서 상황 판단(센스) 비중이 큼",
    "과충전 스택 유지가 핵심 자원 관리, 벼락(단일 폭딜)/천둥(스택)/방전(광역) 세팅별로 운용이 다름"
  ],
  "암흑술사": [
    "⚠️ 시즌2 재검증 권장(정확한 시점 불명확): 제나속 43523 또는 43352 시작 → 513 53 42 513 513 42 513 513 42 6 (3스 쿨초기화 정도에 따라 변동)",
    "핵심은 소환수 3마리 유지 + 제물의 낙인·추가타로 3스(제나속) 쿨초를 얼마나 회전시키는지가 후반 딜을 좌우함",
    "시즌2에서 소환 방식이 개편되어 3줄 인정 소환수가 2개로 늘어 세팅 여유가 늘었다는 평가 있음"
  ],
  "사제": [
    "세팅별(시즌2 최신에 가까움, 일부 시즌1 자료 혼재 - 재검증 권장): 빛줄기 413555 225 41355 25(쿨대로) / 홀스&날개 2413544(쿨대로) / 성심날 15 43525(쿨대로 1스, 강타 쿨감시 5스, 3스 쿨시 43) / 결수성 15415325 → 가호 → 415355",
    "5스(딜버프) 꾸준히 사용, 홀리 스피어는 타오르는 빛 패시브로 쿨초 - 강타 판정을 많이 띄우면 즉발 쿨초"
  ],
  "수도사": [
    "세팅별(2026년 7월경, 시즌2): 업응광 52 1242 134 / 해뇌정(망각) 54 시작 후 깨달음 위주로 유동 운용(깨달음 안 터지면 123 사용, 1스는 최소 1회 써서 쿨 돌리기)",
    "시즌2 인과+뇌정+등불(삼신기) 세팅 오프닝: 51354121",
    "핵심은 진언(빛·힘·정화·평온) 활성/화신 유지 - 신성력 회복은 등불(300 소모)로"
  ],
  "음유시인": [
    "⚠️ 시즌2 재검증 필요(자료 시점 혼재): 급습 24231(파랑) 또는 24213(빨강 도박) / 재치 2423513(파티 피통 보고 5→4 힐)",
    "파란 악상(공버프)/초록 악상(힐) 관리, 브레이크 시 멜로디쇼크→승리의 세레모니(공+10%), 궁(공+30%+슈퍼아머)가 핵심"
  ],
  "댄서": [
    "⚠️ 시즌2 재검증 필요(2025년 10월 시즌1 자료): 전갈발 세팅 - 133 513 5(우아우아) / 133 531 5(우아정열) / 314 513 5(정열우아) / 314 531 5(정열정열)",
    "1템포 마지막에 5스를 쓰면 갈채 손해가 나므로, 5스는 1템포 맨 앞으로 당기거나 0템포 중간/끝에서 2타 캔슬로 배치"
  ]
}

},{}],30:[function(require,module,exports){
module.exports={
  "화염술사": [
    "치강·치연·치추 중 자유 (위대함=치강, 해방=치연, 영원한 밤=치추)"
  ],
  "사제": [
    "치명타+추가타 (연갈색 시추)",
    "치명타+강타 (프릴 노르웨이 숲 고양이)",
    "치명타+브레이크+스킬추가타 (살구색 아기 돼지, 어비스 기록갱신용)"
  ],
  "음유시인": [
    "치명·연타·스킬 피해 펫 추천"
  ],
  "악사": [
    "치명·스킬 위력 펫 추천 (조순매 세팅)"
  ],
  "암흑술사": [
    "방해 빙결 노데그(기동성 100%)",
    "에빠래사판다(고유 스킬 밸류 좋음 · 신속 신데그 20초 또는 신속 태그 30초)",
    "진돼지 (고유스킬% 최대 초진용, 기갱용)"
  ],
  "마법사": [
    "3반사신경 햄스터(치명타 위주)",
    "노르웨이 숲 고양이(치명타+강타)",
    "시츄(치명타+추가타)"
  ],
  "듀얼블레이드": [
    "연타형: 라쿤/치마곰 또는 노르웨이 숲 고양이(치명타+연타)",
    "추가타형: 시츄(치명타+추가타)"
  ],
  "댄서": [
    "치마곰/라쿤(치명타+연타)",
    "노르웨이 숲 고양이(치명타+강타)",
    "시츄(치명타+추가타)"
  ],
  "도적": [
    "치마곰/라쿤(치명타+연타)",
    "시츄(치명타+추가타)"
  ],
  "대검전사": [
    "노르웨이 숲 고양이(치명타+강타)",
    "시츄(치명타+추가타)"
  ],
  "기사": [
    "시츄(치명타+추가타) 또는 치마곰/라쿤(치명타+연타)",
    "노르웨이 숲 고양이(치명타+연타)",
    "치명타+강타 조합 펫도 활용 가능"
  ],
  "궁수": [
    "시츄(치명타+추가타)",
    "노르웨이 숲 고양이(치명타+강타)",
    "라쿤/치마곰(치명타+연타)"
  ],
  "전사": [
    "시츄, 노르웨이 숲 고양이, 돼지 계열 중 세팅(일반/기록갱신)에 맞게 선택(전사 V1 가이드 기준)",
    "펫스킬 상세(전사 V1 가이드, 2026-08-14, 상댕): 시추/고양이는 방깍 3줄(태그작 약화), 돼지는 신신신(태그작 신속)"
  ],
  "검술사": [
    "시츄(치명타+추가타)",
    "노르웨이 숲 고양이(치명타+연타)",
    "치명타+강타 조합 펫도 활용 가능"
  ],
  "격투가": [
    "시츄(치명타+추가타)",
    "노르웨이 숲 고양이(치명타+강타)"
  ],
  "장궁병": [
    "시츄(치명타+추가타)",
    "노르웨이 숲 고양이(치명타+강타)"
  ]
}

},{}],31:[function(require,module,exports){
module.exports={
  "_note": "스킬카드(레벨별 획득) + 스탯 우선순위. 2026-09-03 사용자가 채팅으로 직접 알려준 값 그대로 옮김(이미지 OCR 아님). 데이터 없는 직업은 자동으로 관련 섹션이 생략된다.",
  "전사": {
    "레벨별": [
      { "level": 10, "name": "미식가" },
      { "level": 15, "name": "크리티컬 어택" },
      { "level": 20, "name": "상상 치료" },
      { "level": 25, "name": "강타 응원" },
      { "level": 30, "name": "전력 질주" },
      { "level": 35, "name": "투지" },
      { "level": 40, "name": "회복 의지" },
      { "level": 45, "name": "전투 태세" },
      { "level": 50, "name": "마법 유탄" },
      { "level": 55, "name": "두꺼운 피부" },
      { "level": 60, "name": "파죽지세" },
      { "level": 65, "name": "체인 스트라이커" },
      { "level": 70, "name": "광전사" },
      { "level": 75, "name": "돌격대" },
      { "level": 80, "name": "집중 공격" },
      { "level": 85, "name": "각성" },
      { "level": 90, "name": "연속 공격" },
      { "level": 95, "name": "강격" },
      { "level": 100, "name": "강타 각성" }
    ],
    "우선순위": ["힘", "기교", "행운"]
  }
}

},{}],32:[function(require,module,exports){
module.exports={
  "화염술사": [
    "스킬위력 4천 후반대",
    "연타강타합 5천대",
    "치명타 9천대 이상",
    "추가타 2천~3천대"
  ],
  "힐러": [
    "스킬위력 5000(음식+파티효과 포함)",
    "치명타 8000 내외",
    "추가타(소생 40스택 유지)",
    "연타(나머지 값)",
    "참고(다른 세팅가이드): 추가타는 구체적으로 4000 이상 권장"
  ],
  "음유시인": [
    "치명타 8000 이상",
    "연타 5000~6000",
    "강타(남는 스탯 투자)",
    "참고(다른 세팅가이드): 연강합 8500 기준(연타 5000~6000), 치명타는 8500 이하가 적정, 추가타 2600 내외, 브레이크는 기록갱신 시 다다익선"
  ],
  "악사": [
    "치명타 8000 이상",
    "스킬위력 5000 이상",
    "연강합 5000~6000",
    "추가타 4000~5000",
    "참고(다른 세팅가이드): 빠른스킬위력은 음식 버프 포함 4800 기준"
  ],
  "암흑술사": [
    "치명타 9000",
    "추가타 5000+",
    "연타 5000+"
  ],
  "빙결술사": [
    "연타 또는 강타 한쪽 6000 이상",
    "스킬위력 5000",
    "치명타 8000~10000",
    "추가타(남는 스탯)"
  ],
  "검술사": [
    "치명타 8500",
    "연타 몰빵",
    "추가타 2500~3000",
    "강타 최소화",
    "참고(다른 세팅가이드): 치명타는 최대 10000까지 확장 가능(연타강화 위주 세팅 기준)"
  ],
  "기사": [
    "치명타 8000 이상",
    "빠른스킬 4800~5000",
    "추가타 3000 전후",
    "강타는 남는 스탯에 투자(여유 스탯)"
  ],
  "수도사": [
    "치명타 8000~",
    "추가타 3000~4000",
    "연강합 6000~",
    "빠른스킬 5000"
  ],
  "대검전사": [
    "치명타 1순위",
    "강타 2순위",
    "추가타 3순위",
    "참고(다른 세팅가이드): 치명타 9000~, 추가타 4000~5000, 나머지를 강타에 몰빵 - 위 우선순위(강타 2순위)와 순서가 다르니 세팅에 따라 판단 필요"
  ],
  "마법사": [
    "빠른스킬 3000~4000",
    "치명타 8000",
    "연강합(연타+강타) 6000",
    "스킬위력·추가타는 남는 스탯에 적당히 분배"
  ],
  "듀얼블레이드": [
    "치명타 10000",
    "추가타 3000~4000",
    "연타 5000",
    "빠른스킬 3000"
  ],
  "댄서": [
    "치명타 8000 이상",
    "치명타 확보 후 연타 → 추가타 순으로 투자(연타 우선)"
  ],
  "도적": [
    "치명타 8000 이상",
    "연타 5000 이상",
    "추가타는 취향껏 자유 분배"
  ],
  "궁수": [
    "치명타 8000 이상",
    "추가타 6000~7000",
    "연타 5000"
  ],
  "전사": [
    "일반: 빠른스킬 5000, 치명타 8000, 추가타 3000~5000, 나머지는 브레이크/강타",
    "기록 갱신용(기갱): 브레이크 8000 이상 우선, 추가타(치명타·돼지 세팅 3000~3500 / 시츄 세팅 5000), 치명타"
  ],
  "격투가": [
    "치명타 9000 이상",
    "강타 5000 이상",
    "추가타 3000 이상"
  ],
  "전격술사": [
    "치명타 8000~10000",
    "추가타 3900 이상",
    "강타 5000",
    "여유 스탯은 브레이크"
  ],
  "장궁병": [
    "치명타 8000 이상",
    "추가타 4000 이상",
    "강타 7000 이상"
  ]
}

},{}],33:[function(require,module,exports){
module.exports={
  "baseItems": {
    "무기": ["숏소드", "그레이트 소드", "론 엣지소드", "라이트 핼버드", "숏보우", "라이트 롱보우", "라이트 크로스보우", "우드 완드", "스노우 오브", "라운드헤드 케인", "라운드 코일", "마블 힐링 완드", "크리스탈 스태프", "서펜트 의식용 단검", "블런트 쿼터스태프", "켈틱 류트", "꽃잎 접부채", "커브드 하프", "플랫 대거", "샤프 듀얼소드", "라이트 너클"],
    "투구": ["비늘 갑옷 투구", "가죽 갑옷 투구", "전투복 투구"],
    "상의": ["비늘 갑옷 상의", "가죽 갑옷 상의", "전투복 상의"],
    "하의": ["비늘 갑옷 하의", "가죽 갑옷 하의", "전투복 하의"],
    "장갑": ["비늘 갑옷 장갑", "가죽 갑옷 장갑", "전투복 장갑"],
    "신발": ["비늘 갑옷 신발", "가죽 갑옷 신발", "전투복 신발"],
    "목걸": ["페리도트 네크리스"],
    "반지": ["페리도트 링"]
  },
  "slotOrder": ["무기", "투구", "상의", "하의", "장갑", "신발", "목걸", "반지"],
  "sets": ["해연", "잔영"],
  "note": "실제 시세 아이템명은 \"{세트명}의 {기본템}ZZ\" 형태(예: 해연의 숏소드ZZ, 잔영의 페리도트 네크리스ZZ)로 세트명이 아이템 이름 자체에 접두사로 들어있음 - 2026-08-23 사용자가 !시세 숏소드/!시세 페리도트 네크리스 결과로 직접 확인해줌. baseItems는 두 세트가 공유하므로 세트를 새로 추가할 때 sets 배열에 이름만 추가하면 됨(품목 목록 중복 등록 불필요)"
}

},{}],34:[function(require,module,exports){
module.exports={
  "_note": "배율 계산기(!배율)용 아티팩트/버프/기타 항목. 룬이랑 똑같이 이름만 입력하면 인식됨(원본 봇 '!배율입력정보' 결과 원문). 값 형식은 룬과 동일하게 [1번째,2번째,3번째] 3단계 배열.",
  "수동스탯입력": {
    "형식": "(상시|밤축|브익)(스탯명)(수치)",
    "예시": ["상시공증10", "밤축피증5", "브익치확15"],
    "설명": { "상시": "상시 적용", "밤축": "밤축 케이스에 적용", "브익": "브익 케이스에 적용" },
    "지원스탯명": ["공증", "피증", "연피(연타피해)", "강피(강타피해)", "치확", "치피", "추확", "브익브레이크"],
    "음수허용": true,
    "음수예시": ["상시공증-5", "브익치확-12.5", "브익브레이크1300"],
    "주의사항": "브익브레이크는 내 스탯에서 1200 뺀 만큼을 입력해야 합니다",
    "_불일치_주의": "이전에 사용자가 준 '배율가이드' 매뉴얼 텍스트에는 '기본 브레이크를 1200→2500으로 변경'했고 '브익브레이크는 내 스탯에서 2500 뺀 만큼 입력'이라고 되어 있었는데, 이번 !배율입력정보 원문에는 여전히 '1200 뺀 만큼'이라고 적혀 있음 - 두 자료가 서로 다름. 어느 쪽이 최신/정확한지 추측하지 않고 그대로 기록만 해둠(둘 다 원문 그대로 보존, 계산 로직 만들 때 사용자에게 확인 필요)."
  },
  "아이템버프": {
    "광전사": { "상시": { "치확": [15, 15, 15] }, "note": "광전사 켜졌을때의 크확 15%" },
    "광전사평균": { "상시": { "치확": [9, 9, 9] }, "note": "광전사 딜지분포함 수치적인 평균크확값" },
    "맹공": { "상시": { "공증": [5, 10, 15] }, "note": "맹공0:5%, 맹공1:10%, 맹공2:15%" },
    "상이비": { "브익": { "이속증가": [50, 50, 50] }, "note": "브익 때 먹었다고 가정함" },
    "상치비": { "브익": { "치확": [100, 100, 100] }, "note": "브익 때 먹었다고 가정함" },
    "아티가호팔라딘": { "상시": { "피증": [9, 9, 9] }, "note": "팔라딘변신 기준" },
    "아티강인함": { "상시": { "치확": [1.8, 1.8, 1.8] }, "note": "" },
    "아티강타": { "상시": { "강타피해": [2, 2, 2] }, "note": "" },
    "아티기교": { "상시": { "추확": [1.8, 1.8, 1.8] }, "note": "" },
    "아티마력": { "상시": { "스주피증": [3, 3, 3] }, "note": "캐스팅차징스킬 스주피증" },
    "아티분노팔라딘": { "상시": { "공증": [9, 9, 9] }, "note": "팔라딘변신 최대스택 기준" },
    "아티분쇄": { "브익": { "무방비피해": [8, 8, 8] }, "note": "" },
    "아티수호팔라딘": { "상시": { "피증": [6, 6, 6] }, "note": "팔라딘변신 기준" },
    "아티순수": { "상시": { "공증": [2, 2, 2] }, "note": "" },
    "아티연격": { "상시": { "콤보피해": [2, 2, 2] }, "note": "" },
    "아티연타": { "상시": { "연타피해": [2, 2, 2] }, "note": "" },
    "아티영웅팔라딘": { "상시": { "공증": [5, 5, 5] }, "note": "팔라딘변신 기준" },
    "아티원소": { "상시": { "피증": [2, 2, 2] }, "note": "원소스킬 기준, 피증2%" },
    "아티은의기사": { "상시": { "공증": [2, 2, 2] }, "note": "" },
    "아티조화": { "상시": { "피증": [2, 2, 2] }, "note": "" },
    "아티확산": { "상시": {}, "note": "멀티히트 무효처리" },
    "음유궁": { "브익": { "피증": [10, 10, 10] }, "note": "브익 때 썼다고 가정함, 쿨감유틸은 미반영" },
    "인챈트몰아침": { "상시": { "연타피해": [1, 1, 1] }, "note": "" },
    "인챈트분쇄": { "상시": { "강타피해": [1, 1, 1] }, "note": "" },
    "인챈트크레센도": { "상시": { "피증": [1, 2, 3] }, "note": "크레센도0~2 : 적용피증1~3 / 직업상황/클탐상황에 맞게 자율사용" },
    "인챈트확산": { "상시": {}, "note": "멀티히트 안나면 거의 안받아서 무옵처리" },
    "추가보복": { "상시": { "공증": [5, 5, 10] }, "note": "보복 평균값 올리는 키워드, 추가보복2 하면 2스택씩 올림" },
    "파죽지세": { "브익": { "치확": [10, 10, 10] }, "note": "5초만 보는 기준" },
    "필사의일격": { "상시": { "공증": [50, 50, 50] }, "note": "공증50% 버프(10초)" }
  }
}

},{}],35:[function(require,module,exports){
module.exports={
  "_note": "배율 계산기(!배율)용 직업별 클래스 패시브 기본값. 2026-08-25 사용자가 !배율입력정보 명령어 결과를 통째로 보내줘서 그 원문을 그대로 옮김(가장 확실한 출처 - 원본 봇이 공개한 입력 기준표). 이전에 화법/암흑 2개만 있던 버전은 이 데이터로 대체됨(단, 화법은 이전에 사용자가 보내준 실제 계산 예시에 있던 '후폭풍 가동률 50% 기준' 조건 문구도 같이 살려둠 - 이번 목록에는 조건 문구가 빠져있지만 실제 예시 결과에 있었으므로 유효한 추가 정보로 보존).",
  "화법": {
    "raw": "공증 7%, 피증 14%, 치피 10%, 치확 5%",
    "stats": { "공증": 7, "피증": 14, "치피": 10, "치확": 5 },
    "condition": "후폭풍 가동률 50% 기준(사용자가 보내준 실제 계산 예시 결과에서 확인, !배율입력정보 목록 자체에는 이 조건 문구가 없음)"
  },
  "암흑": {
    "raw": "공증 14%, 강타피해 5%, 치확 10%",
    "stats": { "공증": 14, "강타피해": 5, "치확": 10 },
    "condition": ""
  },
  "힐러": {
    "raw": "공증 15%, 피증 58%, 연타피해 5%",
    "stats": { "공증": 15, "피증": 58, "연타피해": 5 },
    "condition": ""
  },
  "검술": {
    "raw": "피증 20%, 강타피해 5%, 연타피해 5%, 치확 40%, 치피 64%",
    "stats": { "피증": 20, "강타피해": 5, "연타피해": 5, "치확": 40, "치피": 64 },
    "condition": ""
  },
  "궁수": {
    "raw": "이속 증가 25%, 연타피해 5%",
    "stats": { "이속증가": 25, "연타피해": 5 },
    "condition": ""
  },
  "사제": {
    "raw": "강타피해 13%, 피증 10%",
    "stats": { "강타피해": 13, "피증": 10 },
    "condition": ""
  },
  "악사": {
    "raw": "공증 23%, 연타피해 5%",
    "stats": { "공증": 23, "연타피해": 5 },
    "condition": ""
  },
  "도적": {
    "raw": "연타피해 5%, 추확 15%",
    "stats": { "연타피해": 5, "추확": 15 },
    "condition": ""
  },
  "전사": {
    "raw": "공증 25%, 치확 10%, 무방비피해 3%",
    "stats": { "공증": 25, "치확": 10, "무방비피해": 3 },
    "condition": ""
  },
  "듀블": {
    "raw": "공증 10%, 피증 20%, 치확 15%, 추확 15%, 무방비피해 5%",
    "stats": { "공증": 10, "피증": 20, "치확": 15, "추확": 15, "무방비피해": 5 },
    "condition": ""
  },
  "석궁": {
    "raw": "치피 5%",
    "stats": { "치피": 5 },
    "condition": ""
  },
  "댄서": {
    "raw": "연타피해 5%, 피증 15%, 치확 10%, 추확 10%",
    "stats": { "연타피해": 5, "피증": 15, "치확": 10, "추확": 10 },
    "condition": ""
  },
  "댄서다수": {
    "raw": "연타피해 5%, 치확 10%, 추확 10%",
    "stats": { "연타피해": 5, "치확": 10, "추확": 10 },
    "condition": "댄서의 '다수(잡몹 등 다수 대상)' 상황 전용 패시브값으로 추정(댄서와 별도 항목으로 존재) - 정확한 구분 조건은 원문에 명시 안 됨"
  },
  "대검": {
    "raw": "강타피해 5%, 공증 40%",
    "stats": { "강타피해": 5, "공증": 40 },
    "condition": ""
  },
  "미선택": {
    "raw": "패시브 없음",
    "stats": {},
    "condition": "직업을 지정하지 않았을 때 기본값(패시브 전혀 반영 안 함)"
  },
  "_미지원_직업_참고": "이 목록(!배율입력정보)에 없는 직업 = 기사/격투가/전격술사/장궁병/빙결술사/수도사/음유시인 - 원본 봇 자체가 아직 이 직업들의 패시브를 지원하지 않는 것으로 보임(버전 히스토리의 점진적 직업 추가 이력과 일치). 이 직업들은 !배율 기능에서 '미지원'으로 명시하고 임의로 만들지 않는다."
}

},{}],36:[function(require,module,exports){
module.exports={
  "_note": "배율 계산기(!배율)용 룬 데이터베이스. 2026-08-25 사용자가 원본 봇의 '!배율입력정보' 명령어 결과 전체를 그대로 보내줘서 그 원문을 옮김 - 원본 봇이 공개한 가장 확실한 출처라 이전에 '배율가이드' 텍스트에서 옮겼던 99개짜리 구버전 파일을 이걸로 완전히 대체함(일부 수치가 더 정밀하게 갱신됨, 예: 광채 피증이 예전엔 20/20/20 이었는데 이번엔 20/22/24로 확인됨). 값은 전부 [1번째,2번째,3번째] 3단계 배열이며, 사용자 예시 2건(화염술사/암흑술사)의 !배율 결과와 대조해서 '이름 뒤에 붙는 숫자(0,1,2...)가 이 배열의 인덱스를 그대로 가리키고, 숫자 생략시 0번째값 사용'이라는 규칙을 검증 완료함(교차하는사슬/무너진경계투/금간봉인투는 숫자 생략시 0번째 값 일치, 첫번째서약1/얼음발톱풀1/별바라기풀1은 인덱스1 값과 일치). ⚠️ '밤축'(밤의 축복) 필드 리서치(2026-08-25): 밤의 축복은 시즌2 시즌스킬 '밤의 흔적' 중 하나로 15레벨에 특정 스킬 사용시 15초간 발동(60초 쿨타임)하는 트리거이며, 스킬 자체는 고유 수치가 없고(vortexgaming.io로 확인) 첫번째서약/교차하는사슬/위대함/해방처럼 '밤축' 태그가 붙은 장비 효과를 추가로 활성화만 시킴 - 상시 효과 위에 밤축 보너스가 '추가로'(가산) 붙는 것으로 보임(vortexgaming.io: 위대함이 상시 25%에 축복 활성화 시 '추가로' 40% 더 준다고 서술). 단, 사용자가 준 암흑술사 예시로 검산해보면 이 additive 해석으로도 공증 밤축 수치에 약 +15%p 정도 설명 안 되는 갭이 남음 - 마도저항 계산기의 '헬리5.4%+힐러20%'처럼 원본 봇이 밤축 계산에도 문서화 안 된 고정 가정치를 넣어뒀을 가능성이 있으나 확인 불가(추측 아님, 확인 안 된 사실로만 기록). 이 갭은 예시가 더 쌓이기 전까지 미해결로 둠. 참고: 피증 공식의 '헬리5.4%'는 사용자 확인(2026-08-25) 결과 '헬리오도트'라는 캐시/패키지 구매 가능 보석 - 원본 봇이 이 보석을 항상 착용했다고 가정하고 공식에 고정으로 넣어둔 값(사용자가 입력하는 값이 아니라 baked-in 상수).",
  "룬": {
    "가라앉은왕국": {
      "상시": {
        "공증": [
          15,
          15,
          15
        ],
        "스주피증": [
          10,
          10,
          10
        ]
      },
      "note": "유틸미적용, 궁극기 스주피증"
    },
    "갈땅": {
      "상시": {
        "추확": [
          12,
          14,
          14
        ]
      },
      "note": "각성 시 밸류는 갈땅각성 으로 입력"
    },
    "갈땅각성": {
      "상시": {
        "추확": [
          42,
          44,
          44
        ],
        "추가타시추가대미지": [
          18,
          18,
          23
        ]
      },
      "note": "각성 시 밸류"
    },
    "갈퀴발톱": {
      "상시": {
        "스주피증": [
          24,
          27,
          30
        ]
      },
      "브익": {
        "무방비피해": [
          24,
          27,
          30
        ]
      },
      "note": "브레이크 스킬 스주피증"
    },
    "거대한분노": {
      "상시": {
        "피증": [
          21,
          23,
          25
        ],
        "스킬피증": [
          12,
          12,
          12
        ]
      },
      "note": "강타 안끊긴다는 기준"
    },
    "거두는손길": {
      "상시": {
        "피증": [
          26,
          28,
          30
        ]
      },
      "note": "발동한기준"
    },
    "계승자": {
      "상시": {
        "피증": [
          13,
          15,
          17
        ],
        "스킬피증": [
          16.25,
          16.25,
          16.25
        ]
      },
      "note": "평균 2.5스택 기준, 5스택은 계승자풀 로 입력"
    },
    "계승자풀": {
      "상시": {
        "피증": [
          13,
          15,
          17
        ],
        "스킬피증": [
          32.5,
          32.5,
          32.5
        ]
      },
      "note": "5스택 기준"
    },
    "계시": {
      "상시": {
        "공증": [
          24,
          26,
          28
        ]
      },
      "note": "유틸미적용"
    },
    "고결함": {
      "밤축": {
        "피증": [
          48,
          56,
          64
        ]
      },
      "note": "유틸미적용"
    },
    "공세": {
      "상시": {
        "피증": [
          27.5,
          30,
          32
        ]
      },
      "note": "풀스택기준, 특정가동률 필요하면 제보"
    },
    "공허": {
      "상시": {
        "공증": [
          5,
          7,
          9
        ]
      },
      "note": "유틸미적용"
    },
    "광전사의면갑": {
      "상시": {
        "피증": [
          15,
          15,
          15
        ],
        "이속증가": [
          15,
          15,
          15
        ]
      },
      "note": "가동률100%기준, 피증이랑 이속만 포함"
    },
    "광채": {
      "상시": {
        "피증": [
          20,
          22,
          24
        ],
        "치피": [
          15,
          15,
          15
        ]
      },
      "note": "치피버프 트리거 충족 기준"
    },
    "교차하는사슬": {
      "상시": {
        "공증": [
          15,
          17,
          19
        ]
      },
      "밤축": {
        "연타피해": [
          11,
          11,
          11
        ],
        "추확": [
          11,
          11,
          11
        ],
        "공증": [
          11,
          11,
          11
        ]
      },
      "note": ""
    },
    "그믐달": {
      "상시": {
        "피증": [
          15,
          17,
          19
        ],
        "공증": [
          10,
          10,
          10
        ]
      },
      "note": "자원 50%미만 기준"
    },
    "금간봉인원": {
      "상시": {
        "치확": [
          16.5,
          17.8,
          19.1
        ]
      },
      "note": "0~100침식 기준"
    },
    "금간봉인투": {
      "상시": {
        "치확": [
          33,
          35.6,
          38.2
        ]
      },
      "note": "100~300침식 기준"
    },
    "긍지": {
      "상시": {
        "공증": [
          25,
          27,
          29
        ]
      },
      "note": "유틸미적용"
    },
    "기본기": {
      "상시": {
        "피증": [
          20,
          22,
          24
        ]
      },
      "note": ""
    },
    "기사단장": {
      "상시": {
        "피증": [
          5,
          7,
          9
        ]
      },
      "note": "유틸미적용"
    },
    "끓는피": {
      "상시": {
        "스킬피증": [
          24,
          25.5,
          27
        ]
      },
      "note": "가동률 100% 기준"
    },
    "날선적의": {
      "상시": {
        "공증": [
          6,
          8,
          10
        ],
        "치확": [
          6,
          6,
          6
        ],
        "추확": [
          6,
          6,
          6
        ],
        "피증": [
          6,
          6,
          6
        ],
        "이속증가": [
          -15,
          -15,
          -15
        ]
      },
      "note": "유틸미적용"
    },
    "녹슨방패": {
      "상시": {
        "피증": [
          22,
          24,
          26
        ]
      },
      "note": "유틸미적용"
    },
    "눈먼": {
      "상시": {},
      "note": "유틸 미적용"
    },
    "눈부신잔영": {
      "상시": {},
      "note": "직피미적용, 유틸미적용"
    },
    "대군주": {
      "상시": {
        "스주피증": [
          20,
          20,
          20
        ],
        "공증": [
          16,
          18,
          20
        ]
      },
      "note": "유틸미적용, 궁극기 스주피증"
    },
    "돌심장반": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "연타피해": [
          9,
          9,
          9
        ]
      },
      "note": "가동률 50% 기준, 100%로만 볼거면 돌심장풀 입력"
    },
    "돌심장풀": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "연타피해": [
          18,
          18,
          18
        ]
      },
      "note": "용문 발동상황만 따진 기준"
    },
    "두갈래뿔": {
      "상시": {
        "공증": [
          16,
          18,
          20
        ]
      },
      "note": "유틸미적용"
    },
    "두영웅": {
      "상시": {
        "피증": [
          22,
          24,
          26
        ]
      },
      "note": "직피 미적용, 격듀댄 기준"
    },
    "등대지기": {
      "상시": {
        "피증": [
          24,
          26,
          28
        ]
      },
      "note": "받피증미적용"
    },
    "맹세": {
      "상시": {
        "공증": [
          10,
          12,
          14
        ],
        "피증": [
          15,
          15,
          15
        ]
      },
      "note": "풀스택기준"
    },
    "무너진경계원": {
      "상시": {
        "추확": [
          16.5,
          17.8,
          19.1
        ]
      },
      "note": "0~100침식 기준"
    },
    "무너진경계투": {
      "상시": {
        "추확": [
          33,
          35.6,
          38.2
        ]
      },
      "note": "100~300침식 기준"
    },
    "무덤지기": {
      "상시": {
        "공증": [
          16,
          18,
          20
        ]
      },
      "note": "유틸미적용"
    },
    "무한한탐욕": {
      "상시": {
        "스주피증": [
          38,
          40,
          42
        ]
      },
      "note": "스킬 자원을 소모하는 스킬 스주피증"
    },
    "무형기타": {
      "상시": {
        "공증": [
          30,
          30,
          30
        ]
      },
      "note": "조건 모두 미충족 기준"
    },
    "무형용문": {
      "상시": {
        "스킬피증": [
          27,
          27,
          27
        ]
      },
      "note": "용문조건 기준"
    },
    "무형저주": {
      "상시": {
        "피증": [
          30,
          30,
          30
        ]
      },
      "note": "저주조건 기준, 유틸미적용"
    },
    "무형침식": {
      "상시": {},
      "note": "침식조건 기준, 직피미적용"
    },
    "바다뱀": {
      "상시": {
        "공증": [
          5,
          5,
          5
        ],
        "스주피증": [
          31,
          34,
          37
        ]
      },
      "note": "유틸미적용, 채널링 스킬 스주피증"
    },
    "바위칼날": {
      "상시": {
        "공증": [
          21,
          23.1,
          25.2
        ],
        "치확": [
          15,
          15,
          15
        ]
      },
      "note": "풀스택기준"
    },
    "백금천칭": {
      "상시": {
        "피증": [
          31.5,
          33.75,
          36
        ]
      },
      "note": "평추미적용, 1.5배 상시가동 기준"
    },
    "번개숨결반": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "강타피해": [
          9,
          9,
          9
        ]
      },
      "note": "가동률 50% 기준, 100%로만 볼거면 번개숨결풀 입력"
    },
    "번개숨결풀": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "강타피해": [
          18,
          18,
          18
        ]
      },
      "note": "용문 발동상황만 따진 기준"
    },
    "별바라기반": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "공증": [
          7,
          7,
          7
        ]
      },
      "note": "가동률 50% 기준, 100%로만 볼거면 별바라기풀 입력"
    },
    "별바라기풀": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "공증": [
          14,
          14,
          14
        ]
      },
      "note": "용문 발동상황만 따진 기준"
    },
    "복수": {
      "상시": {
        "공증": [
          25,
          27,
          29
        ]
      },
      "note": "유틸미적용, 5스택 기준"
    },
    "봉인술사": {
      "상시": {
        "스주피증": [
          25,
          28,
          31
        ]
      },
      "note": "유틸미적용, 캐스팅차징스킬 스주피증"
    },
    "부서진왕관": {
      "상시": {
        "공증": [
          12,
          13.2,
          14.4
        ],
        "강타피해": [
          13.5,
          14.1,
          15
        ]
      },
      "note": "3스택 기준"
    },
    "부패": {
      "상시": {
        "공증": [
          15,
          17,
          19
        ]
      },
      "note": "직피미적용"
    },
    "불꽃으로새긴문장": {
      "상시": {
        "피증": [
          20,
          20,
          20
        ]
      },
      "note": "가동상황기준, 직피미적용, 밤흔렙 45후 제보필요"
    },
    "비늘덮인현자": {
      "상시": {
        "공증": [
          20,
          22,
          24
        ]
      },
      "note": "유틸, 파티케어 미적용"
    },
    "빛바랜별": {
      "상시": {
        "피증": [
          31,
          33,
          35
        ]
      },
      "브익": {
        "무방비피해": [
          31,
          31,
          31
        ]
      },
      "note": ""
    },
    "빛살": {
      "상시": {
        "피증": [
          5.5,
          7.5,
          9.5
        ]
      },
      "note": "유틸 미적용"
    },
    "뼈인장": {
      "상시": {
        "스주피증": [
          53,
          58,
          63
        ]
      },
      "note": "3번스킬 스주피증"
    },
    "사슬로묶은법전": {
      "상시": {
        "피증": [
          29,
          29,
          29
        ]
      },
      "note": "도발,치유 안한 기준"
    },
    "사슬로묶은법전도발": {
      "상시": {
        "피증": [
          26,
          26,
          26
        ]
      },
      "브익": {
        "무방비피해": [
          16,
          16,
          16
        ]
      },
      "note": "도발 기준"
    },
    "사슬로묶은법전치유": {
      "상시": {
        "공증": [
          25,
          25,
          25
        ]
      },
      "note": "치유 기준"
    },
    "삼키는모래원": {
      "상시": {
        "연타피해": [
          27,
          29,
          31
        ],
        "피증": [
          8,
          8,
          8
        ]
      },
      "note": "오염~100침식, 연강2000 기준"
    },
    "삼키는모래투": {
      "상시": {
        "연타피해": [
          10,
          12,
          14
        ],
        "피증": [
          8,
          8,
          8
        ]
      },
      "note": "101~200침식, 연강2000 기준"
    },
    "서광": {
      "상시": {
        "공증": [
          20,
          22,
          24
        ]
      },
      "브익": {
        "피증": [
          20,
          20,
          20
        ]
      },
      "note": "브익스킬버프 받은 기준"
    },
    "섬세": {
      "상시": {
        "공증": [
          6,
          8,
          10
        ],
        "연타피해": [
          6,
          6,
          6
        ],
        "추확": [
          4,
          4,
          4
        ]
      },
      "note": "각성 밸류는 섬세각성 으로 입력"
    },
    "섬세각성": {
      "상시": {
        "공증": [
          12,
          14,
          16
        ],
        "연타피해": [
          12,
          12,
          12
        ],
        "추확": [
          8,
          8,
          8
        ]
      },
      "note": "각성 시 밸류"
    },
    "수호자": {
      "상시": {
        "공증": [
          24,
          26,
          28
        ],
        "스주피증": [
          20,
          20,
          20
        ]
      },
      "note": "유틸미적용, 궁극기 스주피증"
    },
    "숲길잡이": {
      "상시": {
        "피증": [
          21,
          23,
          25
        ],
        "이속증가": [
          10,
          10,
          10
        ]
      },
      "note": "상시가동 기준"
    },
    "승전": {
      "상시": {
        "피증": [
          5,
          7,
          9
        ],
        "치피": [
          22,
          22,
          22
        ]
      },
      "note": "적 20명 처치한 기준"
    },
    "신기루": {
      "상시": {
        "피증": [
          20,
          21,
          22
        ],
        "강타피해": [
          10,
          11,
          12
        ]
      },
      "note": "강타2000, 풀스택 기준"
    },
    "쐐기돌": {
      "상시": {
        "피증": [
          9,
          11,
          13
        ],
        "공증": [
          19,
          19,
          19
        ]
      },
      "note": "모든종류 룬장착, 치2000 기준"
    },
    "아귀": {
      "상시": {
        "공증": [
          15,
          17,
          19
        ]
      },
      "브익": {
        "무방비피해": [
          12,
          12,
          12
        ]
      },
      "note": "직피미적용"
    },
    "아득": {
      "상시": {
        "피증": [
          5,
          7,
          7
        ],
        "치확": [
          5,
          5,
          5
        ],
        "치피": [
          10,
          10,
          10
        ]
      },
      "note": "각성 시 밸류는 아득각성 으로 입력"
    },
    "아득각성": {
      "상시": {
        "피증": [
          5,
          7,
          7
        ],
        "치확": [
          25,
          25,
          25
        ],
        "치피": [
          60,
          60,
          72
        ]
      },
      "note": "각성 시 밸류"
    },
    "악몽": {
      "상시": {},
      "note": "직피미적용"
    },
    "암운": {
      "상시": {
        "강타피해": [
          15,
          17,
          19
        ],
        "스킬피증": [
          10,
          10,
          10
        ]
      },
      "note": "조건부 가동률 100% 기준"
    },
    "압도": {
      "상시": {
        "공증": [
          6,
          8,
          10
        ],
        "강타피해": [
          6,
          6,
          6
        ],
        "치확": [
          4,
          4,
          4
        ]
      },
      "note": "각성 밸류는 압도각성 으로 입력"
    },
    "압도각성": {
      "상시": {
        "공증": [
          12,
          14,
          16
        ],
        "강타피해": [
          12,
          12,
          12
        ],
        "치확": [
          8,
          8,
          8
        ]
      },
      "note": "각성 시 밸류"
    },
    "억눌린충동": {
      "상시": {
        "공증": [
          30,
          32,
          34
        ],
        "치피": [
          5,
          5,
          5
        ],
        "이속증가": [
          -15,
          -15,
          -15
        ]
      },
      "note": "유틸미적용"
    },
    "얼음발톱반": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "추확": [
          12.5,
          12.5,
          12.5
        ]
      },
      "note": "반 붙혔지만 용문가동률 100% 기준(무조건 100%임)"
    },
    "얼음발톱풀": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "추확": [
          12.5,
          12.5,
          12.5
        ]
      },
      "note": "용문가동률 100% 기준(무조건 100%임)"
    },
    "여신": {
      "상시": {
        "피증": [
          29,
          29,
          29
        ]
      },
      "note": "유틸미적용"
    },
    "열의": {
      "상시": {
        "피증": [
          7,
          9,
          11
        ]
      },
      "note": "공속,평타 미적용"
    },
    "영원한밤": {
      "상시": {
        "공증": [
          7,
          9,
          11
        ],
        "강타피해": [
          7,
          7,
          7
        ],
        "연타피해": [
          7,
          7,
          7
        ],
        "치확": [
          7,
          7,
          7
        ],
        "추확": [
          7,
          7,
          7
        ]
      },
      "note": "유틸미적용"
    },
    "오랜광기": {
      "상시": {
        "피증": [
          20,
          22,
          24
        ]
      },
      "note": "유틸미적용"
    },
    "오팔성배": {
      "상시": {
        "공증": [
          17.5,
          19.5,
          21.5
        ],
        "치피": [
          11,
          11,
          11
        ]
      },
      "note": "조건충족, 빠스2000, 스킬사용5회 기준"
    },
    "용사냥꾼": {
      "상시": {
        "치확": [
          10,
          10,
          10
        ],
        "치피": [
          10,
          10,
          10
        ],
        "피증": [
          5,
          5,
          5
        ]
      },
      "note": "물약버프 받은 기준, 직피미적용"
    },
    "용암비늘반": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ]
      },
      "note": "직피미적용"
    },
    "용암비늘풀": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ]
      },
      "note": "직피미적용"
    },
    "원정대": {
      "상시": {
        "공증": [
          34,
          36,
          38
        ]
      },
      "note": ""
    },
    "위대함": {
      "상시": {
        "강타피해": [
          25,
          27,
          29
        ]
      },
      "밤축": {
        "강타피해": [
          40,
          40,
          40
        ]
      },
      "note": "직피 미적용"
    },
    "위엄": {
      "상시": {
        "공증": [
          16,
          18,
          20
        ]
      },
      "브익": {
        "무방비피해": [
          32,
          32,
          32
        ]
      },
      "note": "유틸미적용"
    },
    "유폐된어둠": {
      "상시": {
        "피증": [
          10,
          10,
          10
        ]
      },
      "note": "직피미적용, 받피증미적용"
    },
    "은빛찬가": {
      "상시": {
        "공증": [
          5,
          7,
          9
        ]
      },
      "note": "유틸미적용"
    },
    "일렁": {
      "상시": {
        "추확": [
          20.15,
          22.15,
          24.15
        ]
      },
      "note": "각성 시 밸류는 일렁각성 으로 입력"
    },
    "일렁각성": {
      "상시": {
        "추확": [
          20.15,
          22.15,
          24.15
        ],
        "공격시추가대미지": [
          30,
          30,
          30
        ]
      },
      "note": "각성 시 밸류"
    },
    "잊힌맹약": {
      "상시": {
        "공증": [
          15,
          17,
          19
        ]
      },
      "note": "유틸미적용"
    },
    "작열": {
      "상시": {
        "치확": [
          18,
          18,
          18
        ]
      },
      "note": "평타관련 미적용, 빛계열 4개 기준"
    },
    "잠든땅": {
      "상시": {
        "연타피해": [
          13,
          14,
          15
        ],
        "강타피해": [
          13,
          14,
          15
        ]
      },
      "note": ""
    },
    "잠들지않는불반": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "치확": [
          12.5,
          12.5,
          12.5
        ]
      },
      "note": "반 붙혔지만 용문가동률 100% 기준(무조건 100%임)"
    },
    "잠들지않는불풀": {
      "상시": {
        "피증": [
          10,
          12,
          14
        ],
        "치확": [
          12.5,
          12.5,
          12.5
        ]
      },
      "note": "용문가동률 100% 기준(무조건 100%임)"
    },
    "장신구": {
      "상시": {
        "상시최종대미지증가": [
          0,
          1.5,
          3.0225
        ]
      },
      "note": "2초월 시 1.5% 두 번 중첩"
    },
    "잿빛장막원": {
      "상시": {
        "연타피해": [
          18,
          19.5,
          21
        ]
      },
      "note": "0~100침식 기준"
    },
    "잿빛장막투": {
      "상시": {
        "연타피해": [
          36,
          39,
          42
        ]
      },
      "note": "100~300침식 기준"
    },
    "정복자": {
      "상시": {
        "공증": [
          5,
          7,
          9
        ],
        "피증": [
          21,
          21,
          21
        ]
      },
      "note": "적 20명 처치한 기준"
    },
    "죽음": {
      "상시": {
        "공증": [
          20,
          20,
          20
        ],
        "치피": [
          20,
          20,
          20
        ]
      },
      "note": "안죽었다고 치고 상시밸류"
    },
    "창백한기수": {
      "상시": {
        "스주피증": [
          20,
          20,
          20
        ],
        "공증": [
          17,
          18,
          19
        ],
        "피증": [
          17,
          18,
          19
        ]
      },
      "note": "유틸미적용, 궁극기 스주피증"
    },
    "창섬": {
      "상시": {
        "치확": [
          20.15,
          22.15,
          24.15
        ]
      },
      "note": "각성 시 밸류는 창섬각성 으로 입력"
    },
    "창섬각성": {
      "상시": {
        "치확": [
          20.15,
          22.15,
          24.15
        ],
        "치피": [
          32,
          32,
          32
        ]
      },
      "note": "각성 시 밸류"
    },
    "첫번째서약": {
      "상시": {
        "공증": [
          15,
          17,
          19
        ]
      },
      "밤축": {
        "강타피해": [
          11,
          11,
          11
        ],
        "치확": [
          11,
          11,
          11
        ],
        "공증": [
          11,
          11,
          11
        ]
      },
      "note": ""
    },
    "초월": {
      "상시": {
        "피증": [
          15,
          15,
          15
        ],
        "치피": [
          15,
          17,
          19
        ]
      },
      "note": "둘다 상시가동 기준"
    },
    "추적자": {
      "상시": {
        "강타피해": [
          35,
          37,
          39
        ]
      },
      "note": "너프없는기준, 특정가동률 필요하면 제보"
    },
    "추적자너프": {
      "상시": {
        "강타피해": [
          15,
          17,
          19
        ]
      },
      "note": "너프가동률 100% 기준"
    },
    "침묵": {
      "상시": {
        "피증": [
          33,
          35,
          37
        ]
      },
      "note": "직피미적용"
    },
    "칼바람": {
      "상시": {
        "스주피증": [
          29,
          33,
          37
        ],
        "치피": [
          10,
          10,
          10
        ]
      },
      "note": "치피 상시가동 기준, 브레이크 스킬 스주피증"
    },
    "타오르는영광": {
      "상시": {
        "공증": [
          23.5,
          25.5,
          27.5
        ]
      },
      "note": "궁버프없는 기준, 궁사용시는 타오르는영광궁, 타오르는영광궁반 으로 입력"
    },
    "타오르는영광궁": {
      "상시": {
        "공증": [
          65.5,
          67.5,
          69.5
        ]
      },
      "note": "풀스택궁 쓴 기준"
    },
    "타오르는영광궁반": {
      "상시": {
        "공증": [
          44.5,
          46.5,
          48.5
        ]
      },
      "note": "6스택궁 쓴 기준"
    },
    "태초": {
      "상시": {
        "스킬피증": [
          20,
          22,
          24
        ]
      },
      "note": "유틸미적용"
    },
    "파괴자": {
      "상시": {
        "공증": [
          18,
          20,
          22
        ]
      },
      "브익": {
        "무방비피해": [
          48,
          48,
          48
        ]
      },
      "note": ""
    },
    "폭염": {
      "상시": {
        "피증": [
          5,
          7,
          9
        ]
      },
      "note": "직피미적용"
    },
    "해방": {
      "상시": {
        "연타피해": [
          25,
          27,
          29
        ]
      },
      "밤축": {
        "연타피해": [
          40,
          40,
          40
        ]
      },
      "note": "직피미적용"
    },
    "햇살": {
      "상시": {
        "공증": [
          16,
          18,
          20
        ]
      },
      "note": "유틸미적용"
    },
    "황동날개반": {
      "상시": {
        "피증": [
          17,
          19,
          21
        ]
      },
      "note": "가동률 50% 기준,100%로만 볼거면 황동날개풀 입력"
    },
    "황동날개풀": {
      "상시": {
        "피증": [
          24,
          26,
          28
        ]
      },
      "note": "용문 발동상황만 따진 기준"
    },
    "황혼숨결": {
      "상시": {
        "공증": [
          14,
          15,
          16
        ]
      },
      "note": "직피 미적용, 용계열2개, 스위2000 기준"
    },
    "흐릿한형상원": {
      "상시": {
        "강타피해": [
          18,
          19.5,
          21
        ]
      },
      "note": "0~100침식 기준"
    },
    "흐릿한형상투": {
      "상시": {
        "강타피해": [
          36,
          39,
          42
        ]
      },
      "note": "100~300침식 기준"
    },
    "대지를뒤덮는날개": {
      "상시": {
        "피증": [
          20,
          20,
          20
        ]
      },
      "note": "시즌3 고대(신화·무기) · 용의 문장(치확+10)·스킬 사용 속도+10 미반영"
    },
    "저물지않는낮": {
      "상시": {
        "추확": [
          19,
          19,
          19
        ]
      },
      "note": "시즌3 고대(신화·무기) · 어둠 3개↑ 시 절반, 적중 시 스킬피해 +4% 중첩 미반영"
    },
    "맹약의잔": {
      "상시": {
        "공증": [
          30,
          30,
          30
        ]
      },
      "note": "시즌3 고대(신화·방어구) · 어둠의 맹약 조건부 미반영"
    },
    "어둠이내린바다": {
      "상시": {
        "피증": [
          40,
          40,
          40
        ],
        "치피": [
          -20,
          -20,
          -20
        ]
      },
      "note": "시즌3 고대(신화·방어구)"
    },
    "태고": {
      "상시": {
        "스킬피증": [
          20,
          20,
          20
        ]
      },
      "note": "시즌3 고대(신화·방어구) · 빛·어둠·용 2/3개↑ 조건부 공증 미반영"
    },
    "고독한늑대": {
      "상시": {
        "피증": [
          19,
          19,
          19
        ]
      },
      "note": "시즌3 고대(전설·무기) · 아군 없음 조건부 피해+5%·공증+12% 미반영"
    },
    "그림자거미": {
      "상시": {
        "강타피해": [
          15,
          15,
          15
        ]
      },
      "note": "시즌3 고대(전설·무기) · 발동 독 피해 3400% 미반영"
    },
    "급속성장": {
      "상시": {
        "공증": [
          20,
          20,
          20
        ]
      },
      "note": "시즌3 고대(전설·무기) · 궁극기 게이지 회복·궁 후 피해-15% 미반영"
    },
    "돌비늘독사": {
      "상시": {
        "강타피해": [
          34,
          34,
          34
        ]
      },
      "note": "시즌3 고대(전설·무기) · 침투독 중첩·폭발 미반영"
    },
    "망령군마": {
      "상시": {
        "연타피해": [
          31,
          31,
          31
        ],
        "공증": [
          -5,
          -5,
          -5
        ],
        "치확": [
          4,
          4,
          4
        ]
      },
      "note": "시즌3 고대(전설·무기) · 거울 룬 시 효과 변경 미반영"
    },
    "무거운일격": {
      "상시": {
        "연타피해": [
          10,
          10,
          10
        ],
        "스킬피증": [
          10,
          10,
          10
        ]
      },
      "note": "시즌3 고대(전설·무기) · 충전 중첩 미반영"
    },
    "무명기사": {
      "상시": {
        "피증": [
          42,
          42,
          42
        ]
      },
      "note": "시즌3 고대(전설·무기) · 무방비 적중 시 3초 절반 미반영"
    },
    "비틀린송곳니": {
      "상시": {
        "피증": [
          12,
          12,
          12
        ],
        "추확": [
          16,
          16,
          16
        ]
      },
      "note": "시즌3 고대(전설·무기) · 충전 중첩 미반영"
    },
    "유령용": {
      "상시": {
        "스킬피증": [
          29,
          29,
          29
        ],
        "치피": [
          -5,
          -5,
          -5
        ],
        "추확": [
          3,
          3,
          3
        ]
      },
      "note": "시즌3 고대(전설·무기) · 거울 룬 시 효과 변경 미반영"
    },
    "핏빛사냥개": {
      "상시": {
        "공증": [
          24,
          24,
          24
        ],
        "치확": [
          5,
          5,
          5
        ]
      },
      "note": "시즌3 고대(전설·무기) · 충전 중첩 미반영"
    },
    "환영까마귀": {
      "상시": {
        "강타피해": [
          32,
          32,
          32
        ],
        "연타피해": [
          -5,
          -5,
          -5
        ]
      },
      "note": "시즌3 고대(전설·무기) · 스킬 사용 속도+3% 미지원"
    },
    "가시돋친수의": {
      "상시": {
        "피증": [
          15,
          15,
          15
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 치명타 3연속 조건 치피+21% 미반영"
    },
    "강철갑각": {
      "상시": {
        "피증": [
          16,
          16,
          16
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 용의 문장 중 충전 폭발 미반영"
    },
    "검호": {
      "상시": {
        "공증": [
          21,
          21,
          21
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 전투 숙련 스킬 대체·치피 중첩 미반영"
    },
    "괴력": {
      "상시": {
        "공증": [
          36,
          36,
          36
        ],
        "피증": [
          -10,
          -10,
          -10
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 단순 패시브"
    },
    "금지된계약": {
      "상시": {
        "스킬피증": [
          21,
          21,
          21
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 궁극기 스킬 레벨 30 고정 패널티 미모델"
    },
    "날뛰는불꽃": {
      "상시": {
        "공증": [
          10,
          10,
          10
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 초당 주변 피해(불씨) 미반영"
    },
    "네갈래창": {
      "상시": {
        "공증": [
          18,
          18,
          18
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 4번 스킬 4회 사용 조건 미반영"
    },
    "눈부신파멸": {
      "상시": {
        "공증": [
          22,
          22,
          22
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 적중 시 폭발(2500%) 미반영"
    },
    "명사수": {
      "상시": {
        "피증": [
          13,
          13,
          13
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 이동 속도 비례 피해 미반영"
    },
    "무게추": {
      "상시": {
        "피증": [
          36,
          36,
          36
        ],
        "공증": [
          -10,
          -10,
          -10
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 단순 패시브"
    },
    "불완전한끝": {
      "상시": {
        "공증": [
          22,
          22,
          22
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 별의 탄생 연동 추가 피해 미반영"
    },
    "불을머금은망치": {
      "상시": {
        "연타피해": [
          5,
          5,
          5
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 연마 중첩 미반영"
    },
    "산울림": {
      "상시": {
        "피증": [
          17,
          17,
          17
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 같은 스킬 5초 내 재사용 중첩 미반영"
    },
    "선봉장": {
      "상시": {
        "피증": [
          14,
          14,
          14
        ],
        "무방비피해": [
          10,
          10,
          10
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 브레이크 피해+20%·주변 처치 누적 미반영"
    },
    "섭정": {
      "상시": {
        "스킬피증": [
          7,
          7,
          7
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 재사용 대기시간 회복+15% 미지원"
    },
    "성운": {
      "상시": {
        "공증": [
          14,
          14,
          14
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 공격속도+10%·성운 중첩 미반영"
    },
    "소환사": {
      "상시": {
        "공증": [
          24,
          24,
          24
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 차원의 균열 3중첩 폭발 미반영"
    },
    "신성": {
      "상시": {
        "공증": [
          9,
          9,
          9
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 신성 중첩 미반영"
    },
    "악의": {
      "상시": {
        "피증": [
          7,
          7,
          7
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 약화 1개당 +4%(최대 20%) 미반영"
    },
    "역린": {
      "상시": {
        "피증": [
          10,
          10,
          10
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 용의 문장 조건 브레이크20·강타12·무방비12 미반영"
    },
    "영혼약탈자": {
      "상시": {
        "피증": [
          13,
          13,
          13
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 영혼 파편 발동 미반영"
    },
    "전령": {
      "상시": {
        "공증": [
          13,
          13,
          13
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 순발력 중첩 미반영"
    },
    "죄어오는한기": {
      "상시": {
        "공증": [
          14,
          14,
          14
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 침식 부여 기준, 100+ 2배 미반영"
    },
    "폭식": {
      "상시": {
        "피증": [
          9,
          9,
          9
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 처치 시 연쇄 사냥 미반영"
    },
    "하얀폭군": {
      "상시": {
        "스킬피증": [
          7,
          7,
          7
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 이속 감소/빙결 적 조건부 미반영"
    },
    "혜성": {
      "상시": {
        "공증": [
          8,
          8,
          8
        ]
      },
      "note": "시즌3 고대(전설·방어구) · 3m 이동마다 혜성 중첩 미반영"
    },
    "간교함": {
      "상시": {
        "스킬피증": [
          10,
          10,
          10
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 무방비 적중 시 3초 변경 미반영"
    },
    "결의에찬": {
      "상시": {
        "공증": [
          23,
          23,
          23
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 궁 사용 후 1500% 추가 피해 미반영"
    },
    "과격함": {
      "상시": {
        "치피": [
          10,
          10,
          10
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 격앙 상태 피해+57% 미반영"
    },
    "다섯번째계절": {
      "상시": {
        "치확": [
          4,
          4,
          4
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 살아있는 원소 강화 조건부 미반영"
    },
    "순수한어둠": {
      "상시": {
        "피증": [
          15,
          15,
          15
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 어둠 6개↑ 공증24·궁피해8 미반영"
    },
    "찬란함": {
      "상시": {
        "피증": [
          15,
          15,
          15
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 빛5개↑·용5개↑ 조건부 미반영"
    },
    "축복받은": {
      "상시": {
        "공증": [
          5,
          5,
          5
        ],
        "치확": [
          15,
          15,
          15
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 이동 속도 증가 미반영"
    },
    "흉포함": {
      "상시": {
        "피증": [
          11,
          11,
          11
        ],
        "치피": [
          11,
          11,
          11
        ]
      },
      "note": "시즌3 고대(전설·엠블럼) · 저장·분산 피해 미반영"
    }
  },
  "_meta": {
    "asOf": "2026-12-30",
    "season": 3,
    "source": "erinn.kr /runes + 위키DB 12/25 + 공식 12/17 노트 · 시즌3 고대룬 50종 반영(공개 수치 있는 것만)",
    "legacyAsOf": "2026-08-25"
  },
  "_확인중": {
    "사라진봄": "소환형(살아있는 어둠 소환) — 원소의 힘 공증12%/치피4% 조건부",
    "마지막겨울": "소환형(살아있는 빙하 소환)",
    "스치는가을": "소환형(살아있는 바람 소환)",
    "여름": "소환형(살아있는 화염 소환)",
    "부식": "효과 문구 미수록(도감에 기본 능력치만)",
    "깃털달린뱀": "효과 문구 미수록(도감에 기본 능력치만)",
    "무리군주": "효과 문구 미수록(도감에 기본 능력치만)",
    "사멸": "효과 문구 미수록(기본 능력치만)",
    "공성전차": "전투 숙련 스킬 대체(열화: 맹공)",
    "괴수사냥꾼": "전투 숙련 스킬 대체(열화: 고양감)",
    "볼록거울": "거울 룬 시스템 미구현(마력이 깃든 형상 룬 증감 2배)",
    "순은거울": "거울 룬 시스템 미구현",
    "오목거울": "거울 룬 시스템 미구현",
    "스며드는그림자": "침식 조건(100+ 2배, 300 오염) — 가동률 필요",
    "이면": "빛 룬 홀/짝 조건 분기",
    "변덕스러움": "랜덤 주사위 효과"
  },
  "_excludedAccessoryRunes": {
    "일도양단": "검술사",
    "투혼": "격투가",
    "잔상": "궁수",
    "끝없는공세": "기사",
    "대지파괴자": "대검전사",
    "가벼운몸놀림": "댄서",
    "찰나": "도적",
    "강습": "듀얼블레이드",
    "종말": "마법사",
    "얼어붙은바람": "빙결술사",
    "빛나는손길": "사제",
    "고압": "석궁사수",
    "염원": "수도사",
    "절정": "악사",
    "텅빈제단": "암흑술사",
    "환희": "음유시인",
    "유도": "장궁병",
    "무한한힘": "전격술사",
    "맹위": "전사",
    "불타는별": "화염술사",
    "영광": "힐러"
  },
  "_별칭": {
    "무형": [
      "무형기타",
      "무형용문",
      "무형저주",
      "무형침식"
    ],
    "금간봉인": [
      "금간봉인원",
      "금간봉인투"
    ],
    "돌심장": [
      "돌심장반",
      "돌심장풀"
    ],
    "무너진경계": [
      "무너진경계원",
      "무너진경계투"
    ],
    "번개숨결": [
      "번개숨결반",
      "번개숨결풀"
    ],
    "별바라기": [
      "별바라기반",
      "별바라기풀"
    ],
    "얼음발톱": [
      "얼음발톱반",
      "얼음발톱풀"
    ],
    "용암비늘": [
      "용암비늘반",
      "용암비늘풀"
    ],
    "잠들지않는불": [
      "잠들지않는불반",
      "잠들지않는불풀"
    ],
    "잿빛장막": [
      "잿빛장막원",
      "잿빛장막투"
    ],
    "황동날개": [
      "황동날개반",
      "황동날개풀"
    ],
    "흐릿한형상": [
      "흐릿한형상원",
      "흐릿한형상투"
    ]
  }
}
},{}],37:[function(require,module,exports){
module.exports={"schema":"goombabot-s3-jobs-v2","asOf":"2026-12-30","updated_at":"2026-12-30","sources":[{"id":"erinn","name":"에린넷 룬 채용 순위","asOf":"2026-12-30","url":"https://erinn.kr/runes?job=<직업>","role":"룬 채용률 %·순위·등급(전설/신화)·원형(+)·고대/신규 구분의 1차 기준"},{"id":"wikidb-meta","name":"마비노기 모바일 위키 DB — 클래스별 세팅(한국 서버 시즌3)","asOf":"2026-12-24","url":"https://mabinogimobile.nipponhashi.com/ko/meta/<slug>/","role":"시즌3 개조·세공·스탯·사이클·아티팩트, 12/17·12/23 패치, 신규 시즌 스킬 2종"},{"id":"wikidb-runes","name":"마비노기 모바일 위키 DB — 룬 일람","asOf":"2026-12-25","url":"https://mabinogimobile.nipponhashi.com/ko/runes/","role":"고대룬·원형룬·시즌3 신규 룬 구분(이름 매칭)"},{"id":"erinndata-cheatsheet","name":"황산갈매기 전직업 컨닝페이퍼 (erinndata.pages.dev/cheatsheet)","asOf":"채용률 2026-10-05 · 갱신 2026-11-10 (시즌2 최종)","url":"https://erinndata.pages.dev/cheatsheet/","role":"수아 님이 기존에 주로 참고한 자료 — 실전 세팅(콘텐츠별)·콤보·스탯 목표·펫·운용 팁·채용률 vs 제보. 시즌2 자료라 카드에서는 \"컨닝 10.05\" 라벨로만 표시"},{"id":"erinndata-report","name":"황산갈매기 주간 룬 채용률 리포트 12월 4주차 (erinndata.pages.dev/report, site-meta SG_CLASS)","asOf":"2026-12-28","url":"https://erinndata.pages.dev/report/","role":"에린넷 12/30 수치 교차 확인 (21직업·4부위 상위 3, 변동폭 d 포함)"}],"legend":{"tags":{"신규":"시즌3 신규 전설 장신구 룬(21종)","원형":"원형룬(+) — 시즌2 ★10 룬의 원형. 이름 뒤 +","고대":"고대룬 — 시즌3 신규 유일 효과"},"status":{"검증":"위키DB 신뢰도 보통/높음 + 에린넷 12/30 교차","참고(미확인)":"위키DB에 있으나 신뢰도 미확인","확인 중":"시즌3 검증 자료 없음(지어내지 않음)"},"pct":"에린넷 2026-12-30 채용률(%). 같은 이름이 두 번 나오면 별개 룬(기본/원형 등)이며 grade로 구분(등급이 같은 경우도 있음) — merged는 합산 값","cheatsheet":"cheatsheet = 황산갈매기 컨닝페이퍼(시즌2 10.05). 시즌3 수치가 아니므로 채용률 %에는 섞지 않고, 콘텐츠별·콤보·스탯·운용 팁에만 \"컨닝 10.05\" 라벨로 반영. 시즌3 12/28 리포트(sg_class_1228)와 에린넷 12/30 교차 249건 중 90.8%가 1%p 이내 일치(평균 0.32%p)."},"직업":{"전사":{"job":"전사","slug":"warrior","role":"탱커","confidence":"보통","tags":["중갑","스킬위력"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":45.0,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":16.4,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"유령 용","grade":"전설","pct":6.0,"tags":["고대"],"round_available":false},{"rank":4,"name":"바위 칼날","grade":"전설","pct":4.6,"tags":[],"round_available":true},{"rank":5,"name":"돌비늘 독사","grade":"전설","pct":4.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"환영 까마귀","grade":"전설","pct":3.7,"tags":["고대"],"round_available":false},{"rank":7,"name":"망령 군마","grade":"전설","pct":2.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"핏빛 사냥개","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":9,"name":"그림자 거미","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false},{"rank":10,"name":"창백한 기수","grade":"전설","pct":1.6,"tags":[],"round_available":true}],"merged":[{"name":"죽음","grade":"신화","pct":61.4,"tags":[],"entries":2},{"name":"유령 용","grade":"전설","pct":6.0,"tags":["고대"],"entries":1},{"name":"바위 칼날","grade":"전설","pct":4.6,"tags":[],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":4.0,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":3.7,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":2.9,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":2.5,"tags":["고대"],"entries":1},{"name":"창백한 기수","grade":"전설","pct":1.6,"tags":[],"entries":1}]},"armor":{"top":[{"rank":1,"name":"칼바람","grade":"전설","pct":67.5,"tags":[],"round_available":true},{"rank":2,"name":"위엄","grade":"전설","pct":60.9,"tags":[],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":49.7,"tags":[],"round_available":true},{"rank":4,"name":"아귀","grade":"전설","pct":27.8,"tags":[],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":25.7,"tags":[],"round_available":true},{"rank":6,"name":"첫 번째 서약","grade":"전설","pct":17.7,"tags":[],"round_available":true},{"rank":7,"name":"금 간 봉인","grade":"전설","pct":16.6,"tags":[],"round_available":true},{"rank":8,"name":"선봉장","grade":"전설","pct":15.9,"tags":["고대"],"round_available":false},{"rank":9,"name":"교차하는 사슬","grade":"전설","pct":14.3,"tags":[],"round_available":true},{"rank":10,"name":"마지막 겨울","grade":"전설","pct":11.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"칼바람","grade":"전설","pct":67.5,"tags":[],"entries":1},{"name":"위엄","grade":"전설","pct":60.9,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":49.7,"tags":[],"entries":1},{"name":"아귀","grade":"전설","pct":27.8,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":25.7,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":17.7,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":16.6,"tags":[],"entries":1},{"name":"선봉장","grade":"전설","pct":15.9,"tags":["고대"],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":14.3,"tags":[],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":11.6,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"붕괴+","grade":"전설","pct":85.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"돌격+","grade":"전설","pct":75.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"패기+","grade":"전설","pct":71.9,"tags":["원형"],"round_available":true},{"rank":4,"name":"돌격+","grade":"전설","pct":20.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"검투사+","grade":"전설","pct":16.2,"tags":["원형"],"round_available":true},{"rank":6,"name":"붕괴+","grade":"전설","pct":11.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"맹공+","grade":"전설","pct":4.5,"tags":["원형"],"round_available":true},{"rank":8,"name":"맹위","grade":"전설","pct":3.8,"tags":["신규"],"round_available":false},{"rank":9,"name":"극점+","grade":"전설","pct":2.4,"tags":["원형"],"round_available":true},{"rank":10,"name":"포효+","grade":"전설","pct":1.3,"tags":["원형"],"round_available":true}],"merged":[{"name":"붕괴+","grade":"전설","pct":96.8,"tags":["원형"],"entries":2},{"name":"돌격+","grade":"전설","pct":95.5,"tags":["원형"],"entries":2},{"name":"패기+","grade":"전설","pct":71.9,"tags":["원형"],"entries":1},{"name":"검투사+","grade":"전설","pct":16.2,"tags":["원형"],"entries":1},{"name":"맹공+","grade":"전설","pct":4.5,"tags":["원형"],"entries":1},{"name":"맹위","grade":"전설","pct":3.8,"tags":["신규"],"entries":1},{"name":"극점+","grade":"전설","pct":2.4,"tags":["원형"],"entries":1},{"name":"포효+","grade":"전설","pct":1.3,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"위대함","grade":"전설","pct":57.5,"tags":[],"round_available":true},{"rank":2,"name":"빛바랜 별","grade":"전설","pct":16.9,"tags":[],"round_available":true},{"rank":3,"name":"영원한 밤","grade":"전설","pct":5.4,"tags":[],"round_available":true},{"rank":4,"name":"다섯 번째 계절","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":5,"name":"과격한 각인","grade":"전설","pct":3.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"간교한 각인","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":7,"name":"축복받은 각인","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":8,"name":"변덕스러운 각인","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":9,"name":"결의에 찬 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":10,"name":"흉포한 각인","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"위대함","grade":"전설","pct":57.5,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":16.9,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":5.4,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.0,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.6,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"맹위","pct":3.8,"rank":8,"grade":"전설","tags":["신규"],"merged_pct":3.8,"entries":1,"skill":"연속 베기"},"new_s3_skills":[{"name":"꺼지지 않는 희망"},{"name":"격노"}],"new_s3_skills_desc":"꺼지지 않는 희망은 아군이 행동 불능이 될 때 투지와 최종 피해를 주고, 격노는 투지 최고조에서 공격력을 올립니다(마도 저항 비례).","patch_note":{"12_17":"카운터 어택의 아마란스 킥 발동 확률이 50%→15%로 줄었고, 대신 킥 대미지가 42% 오르며 사용 시 7초간 강타 피해 +10%가 붙었습니다. 패기 룬을 낀 전장의 함성의 다음 스킬 피해 증가는 70%→50%로 내려갔습니다.","12_23":null},"skill_remodel":{"code":"246","text":"개조 246","confidence":"보통","status":"검증"},"engraving":{"text":"강방이(4스 강화, 치비) 또는 강방생(궁 강화, 궁비궁).","confidence":"보통","status":"검증","s2_tags":["방해","강타","이동"],"cheatsheet_1005":[{"name":"붕괴 · 돌격 · 패기","engrave":"세공 강타 › 방해 › 이동","mod":"개조 246","note":"보스·레이드·어비스 2·3방 — 패기 뒤 다음 스킬 1회 피해 70%↑를 브레이크에 맞춤 · 딜 스킬이 전부 강타·방해 태그라 세공은 2줄에서 멈추는 게 비용 대비 가장 좋다는 계산 제보(아이라/장미)"},{"name":"붕괴 · 돌격 · 검투사","engrave":"세공 강타 › 방해 › 생존","mod":"개조 246","note":"잡몹방(어비스 1방)·지옥 쫄방·동굴 보스 몰이 반론 잡몹방은 붕괴 대신 참격(타겟 수만큼 피해 증가, 최대 +250%) — 붕괴는 체력이 낮을수록 강해지는 단일 대상용. 1번방 참격·돌격·검투사 → 보스방 직전 붕괴·돌격·패기(아이라/장미)"}]},"stats":{"text":"브레이크 8,300 · 추가타 6,800 · 치명 7,300, 강타/스위는 버림. 컨닝페이퍼: 추가타 7000~ · 치명 9000~ · 브레이크 5000.","confidence":"보통","status":"검증","s2":["일반: 빠른스킬 5000, 치명타 8000, 추가타 3000~5000, 나머지는 브레이크/강타","기록 갱신용(기갱): 브레이크 8000 이상 우선, 추가타(치명타·돼지 세팅 3000~3500 / 시츄 세팅 5000), 치명타"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~ · 브레이크 5000","[반론] 반론 스킬 위력 5,000이 먼저 — 시즌 스킬 몰아치는 검격 계수가 스킬 위력에 비례(×0.0015, 상한 5,000 → 750%)하고 딜의 15~20% · 5,000 뒤로는 브레이크 ≈ 치명타 > 추가타 ≈ 강타 > 연타"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["시츄, 노르웨이 숲 고양이, 돼지 계열 중 세팅(일반/기록갱신)에 맞게 선택(전사 V1 가이드 기준)","펫스킬 상세(전사 V1 가이드, 2026-08-14, 상댕): 시추/고양이는 방깍 3줄(태그작 약화), 돼지는 신신신(태그작 신속)"]},"cycle":{"one_liner":"1스 풀투지 > 2스 퀘이크 > 5스 밤축+강화 > 4스 > 궁 > 4스(궁 세팅은 궁 > 4스 > 궁).","confidence":"미확인","status":"참고(미확인)","s2":["운용형(고정 사이클 없음) - 투지 관리가 핵심","풀투지에서 붕괴 → 극점 → 풀투지 극점 → 붕괴 식으로 교차 사용","룬트리별로 다름: 패기/돌격/붕괴 조합은 무기룬 쿨감 고정, 1스 미사용, 유동적 운용 / 맹공/극점/붕괴 조합은 투지 사용처가 고정된 편"],"cheatsheet_combos_1005":[{"when":"10월 보스 (브레이크 뒤)","combo":"2 (퀘이크·브익) → 5 (패기) → 6 → 4 → 1 → 3 → 3 → 4 → 2 (붕괴 마지막)","note":"꿰뚫기는 피격·무방비 때 즉시 최대 차지 + 쿨 절반 반환 → 두 번째 4가 딜 차이 · 붕괴는 체력 낮을수록 세서 마지막","by":"익명"},{"when":"10월 보스 요약","combo":"브익 → 풀투지 → 5 - 4 - 6 - 4 또는 5 - 4 - 2 - 6 - 4","note":"브익 전엔 카운터 꿰뚫기","by":"라사/뽀당이 (정리)"},{"when":"10월 쫄방","combo":"1 → 5 (풀투지·도발) → 3 (몰이) → 2 → 2 (브익) → 4 (광역 꿰뚫기)","note":"차지 중인 쫄은 3에 안 끌려옴","by":"라사/뽀당이 (정리)"},{"when":"10월 허상의 정박지","combo":"석상 → 1 → 5 → 3 (검투사) → 2 → 퀘이크 → 4","note":"어비스 지옥","by":"라사/뽀당이 (정리)"},{"when":"10월 광기의 동굴","combo":"입장 → 1 → 5 → 왼쪽 이동 → 3 (검투사) → 2 → 퀘이크 → 리젠 직후 3","note":"어비스 지옥","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"드릴 30층: 3침식 + 태초, 2-1-4-5-4-2-1-3-5-4 콤보로 2밤축 클리어.","source_url":["https://erinn.kr/runes?job=전사","https://mabinogimobile.nipponhashi.com/ko/meta/warrior/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"칼바람·위엄·무너진 경계 고정 · 보스는 패기, 잡몹방은 검투사","skills_1_6":["연속 베기","블레이드 스매시","방패 치기","찌르기","전장의 함성","블레이드 임팩트"],"mods":"246|246","sg":"강타 방해 이동 강타 방해 생존","glance_1005":{"장신구":[["붕괴","96.5%"],["돌격","94.6%"],["패기","68.8%"]],"방어구":[["칼바람","84.9%"],["위엄","83.7%"],["무너진 경계","73.2%"],["아귀","63.0%"],["첫 번째 서약","44.0%"]],"무기":[["바위 칼날","32.9%"],["타오르는 영광","26.0%"]],"엠블럼":[["위대함","63.3%"],["빛바랜 별","28.8%"]]},"glance_extra_1005":{"무기":["신화 죽음 12.5%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"붕괴","pct":"96.5%"},{"name":"돌격","pct":"94.6%"},{"name":"패기","pct":"68.8%"},{"name":"검투사","pct":"26.8%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"32.9%"},{"name":"타오르는 영광","pct":"26.0%"},{"name":"죽음","pct":"12.5%"}],"엠블럼":[{"group":"엠블럼"},{"name":"위대함","pct":"63.3%"},{"name":"빛바랜 별","pct":"28.8%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"44.0%"},{"name":"교차하는 사슬","pct":"30.3%"},{"name":"무너진 경계","pct":"73.2%"},{"name":"금 간 봉인","pct":"22.7%"},{"name":"칼바람","pct":"84.9%"},{"name":"위엄","pct":"83.7%"},{"name":"아귀","pct":"63.0%"},{"name":"서광","pct":"21.9%"},{"name":"용 사냥꾼","pct":"13.6%"}]},"sets":[{"name":"붕괴 · 돌격 · 패기","mod":"개조 246","sg":"강타 방해 이동","engrave":"세공 강타 › 방해 › 이동","note":"보스·레이드·어비스 2·3방 — 패기 뒤 다음 스킬 1회 피해 70%↑를 브레이크에 맞춤 · 딜 스킬이 전부 강타·방해 태그라 세공은 2줄에서 멈추는 게 비용 대비 가장 좋다는 계산 제보(아이라/장미)","by":"익명 · 라사/뽀당이 (정리) · 데이안/오디세오 · 아이라/장미"},{"name":"붕괴 · 돌격 · 검투사","mod":"개조 246","sg":"강타 방해 생존","engrave":"세공 강타 › 방해 › 생존","note":"잡몹방(어비스 1방)·지옥 쫄방·동굴 보스 몰이 반론 잡몹방은 붕괴 대신 참격(타겟 수만큼 피해 증가, 최대 +250%) — 붕괴는 체력이 낮을수록 강해지는 단일 대상용. 1번방 참격·돌격·검투사 → 보스방 직전 붕괴·돌격·패기(아이라/장미)","by":"익명 · 라사/뽀당이 (정리) · 데이안/오디세오"}],"content_sets":[{"ct":"어비스","we":"무기 대군주 · 엠블럼 위대함","armor":["첫 번째 서약","무너진 경계","칼바람","위엄","아귀"],"note":"침식은 추가타 하나만 + 부족한 치명타는 비약으로 → 고점용 위대함 · 대군주는 궁극기 빨리 채우려고 · 극점은 꿰뚫기 상향(7.16) 뒤 안 씀","by":"익명"},{"ct":"어비스·기갱·레이드","we":"무기 바위 칼날 · 엠블럼 위대함","armor":["무너진 경계","칼바람","위엄","서광","아귀"],"note":"타오르는 영광도 1티어(딜 압축) · 기갱은 빛바랜 별 — 브레이크 딜 몰빵이라 레이드도 무난","by":"라사/뽀당이 (정리)"},{"ct":"어비스 1방 (허상·동굴 잡몹방)","we":"무기 창백한 기수 / 바위 칼날 · 엠블럼 위대함","armor":["무너진 경계","위엄","칼바람","아귀","교차하는 사슬"],"note":"장신구 붕괴·돌격·검투사로 몹몰이 · 트리거가 있으면 무기 광채","by":"데이안/오디세오"},{"ct":"어비스 2방 (허상·동굴)","we":"무기 창백한 기수 / 바위 칼날 · 엠블럼 위대함","armor":["무너진 경계","위엄","칼바람","별바라기","얼음 발톱"],"note":"장신구 붕괴·돌격·패기 · 용문장 세트 · 트리거가 있으면 광채","by":"데이안/오디세오"},{"ct":"어비스 3방 (보스)","we":"무기 타오르는 영광 / 창백한 기수 · 엠블럼 위대함 / 빛바랜 별","armor":["무너진 경계","위엄","칼바람","아귀","교차하는 사슬"],"note":"장기전은 타오르는 영광·위대함, 단기전은 창백한 기수·바위 칼날·빛바랜 별 · 아귀 자리에 흐릿한 형상도 · 동굴 3방은 타오르는 영광·빛바랜 별","by":"데이안/오디세오"},{"ct":"어비스 물길 1~3방","we":"무기 타오르는 영광 · 엠블럼 빛바랜 별","armor":["무너진 경계","위엄","칼바람","아귀","교차하는 사슬"],"note":"장신구 붕괴·돌격·패기","by":"데이안/오디세오"}],"combos":[{"old":false,"when":"10월 보스 (브레이크 뒤)","combo":"2 (퀘이크·브익) → 5 (패기) → 6 → 4 → 1 → 3 → 3 → 4 → 2 (붕괴 마지막)","note":"꿰뚫기는 피격·무방비 때 즉시 최대 차지 + 쿨 절반 반환 → 두 번째 4가 딜 차이 · 붕괴는 체력 낮을수록 세서 마지막","by":"익명"},{"old":false,"when":"10월 보스 요약","combo":"브익 → 풀투지 → 5 - 4 - 6 - 4 또는 5 - 4 - 2 - 6 - 4","note":"브익 전엔 카운터 꿰뚫기","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 쫄방","combo":"1 → 5 (풀투지·도발) → 3 (몰이) → 2 → 2 (브익) → 4 (광역 꿰뚫기)","note":"차지 중인 쫄은 3에 안 끌려옴","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 허상의 정박지","combo":"석상 → 1 → 5 → 3 (검투사) → 2 → 퀘이크 → 4","note":"어비스 지옥","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 광기의 동굴","combo":"입장 → 1 → 5 → 왼쪽 이동 → 3 (검투사) → 2 → 퀘이크 → 리젠 직후 3","note":"어비스 지옥","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 검투사 · 잡몹방","combo":"1 5 → 각 맞추고 풀투지 3 → 1 2 3 적당히","note":"풀투지 때 2 · 3 · 4","by":""},{"old":true,"when":"09.07 패기 · 보스방","combo":"1 2 3 적당히 → 풀투지 때 4 또는 2","note":"5스 쿨마다 54 · 52 · 56 연계","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~ · 브레이크 5000","by":["라사/뽀당이 (정리)"]},{"text":"[반론] 반론 스킬 위력 5,000이 먼저 — 시즌 스킬 몰아치는 검격 계수가 스킬 위력에 비례(×0.0015, 상한 5,000 → 750%)하고 딜의 15~20% · 5,000 뒤로는 브레이크 ≈ 치명타 > 추가타 ≈ 강타 > 연타","by":["아이라/장미"]}],"tips":[{"text":"칼바람·위엄·무너진 경계 고정 — 무방비에 특화된 딜탱이라, 추가타가 늘면 브레이크가 빨리 걸려 무방비 시간을 앞당김","by":["데이안/오디세오"]},{"text":"장신구는 참격·맹공 말고 다 쓸 수 있지만 보통 패기·검투사·돌격·붕괴","by":["데이안/오디세오"]},{"text":"세공은 강·방·이와 강·방·생 반반이 이상적 (3줄작이 모자라면 뜨는 대로)","by":["익명"]},{"text":"따로 정해진 콤보는 없다는 제보도 (위 콤보는 다른 제보)","by":["익명"]},{"text":"퀵슬롯: 보스방 치명타 비약 · 유탄은 냥탄/바람유탄 → 요즘은 화염유탄","by":["익명"]},{"text":"위엄은 「전투 숙련: 수호」 조건이라 전사·기사·빙결술사에서만 켜짐","by":["아이라/장미"]},{"text":"승전(처치 중첩 치명타 피해 최대 12%, 30분 유지): 광기의 동굴은 보스 입장 때 20중첩(최대), 허상의 정박지는 14중첩이라 절반, 보스만 치는 레이드는 효과 없음","by":["아이라/장미"]},{"text":"어비스 지옥3: 마도 저항이 압력(7,800)보다 1,000 모자라면 딜이 절반 — 입장 컷 7,200이면 약 0.66배라 7,800 근처까지 올리는 게 가장 큰 이득 · 지옥2는 거의 차이 없음","by":["아이라/장미"]}],"vs_reports":[{"text":"[반론] 반론 엠블럼 1위 위대함 63.3% ↔ 영원한 밤: 위대함의 강타 피해 25%는 강타 강화와 같은 칸이라 묽어지고 밤의 축복 연동 40%는 짧은 시간만 — 영원한 밤은 공격력·치명타 확률·추가타 확률·강타·연타에 고르게 붙고 오염 시간을 줄여 무너진 경계와 잘 맞음 · 빛바랜 별(신화)이 있으면 가장 높음 (다른 제보는 위대함·빛바랜 별)","by":["아이라/장미"]},{"text":"[반론] 반론 방어구 4위 아귀 63.0% ↔ 금 간 봉인: 치명타 확률이 60%대라 금 간 봉인(침식 중 치명타 확률 33%)이 계산상 더 높음 · 첫 번째 서약·교차하는 사슬도 아귀와 비슷하거나 높음","by":["아이라/장미"]}],"diff_note":"엠블럼 1위 위대함 63.3% — 계산 제보는 영원한 밤이 더 높고, 빛바랜 별(신화)이 있으면 가장 높음 · 다른 제보는 위대함·빛바랜 별","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"붕괴","v":96.8,"d":1.5,"new":false},{"r":"돌격","v":95.5,"d":1.3,"new":false},{"r":"패기","v":72.2,"d":9.5,"new":false}],"방어구":[{"r":"칼바람","v":69.1,"d":-3.6,"new":false},{"r":"위엄","v":61.2,"d":-5.9,"new":false},{"r":"무너진 경계","v":50,"d":-9.4,"new":false},{"r":"아귀","v":27.8,"d":-10.8,"new":false},{"r":"용 사냥꾼","v":26.4,"d":-1.4,"new":false}],"무기":[{"r":"죽음","v":61.4,"d":0.9,"new":false},{"r":"유령 용","v":6,"d":2.6,"new":false}],"엠블럼":[{"r":"위대함","v":58.3,"d":-3.5,"new":false},{"r":"빛바랜 별","v":17,"d":-3.7,"new":false}]},"line":"붕괴 · 돌격 · 패기 — 굳힘 (3·4위 차이 55.5%p)"},"card_digest":{"combo":"보스|브익→풀투지→5-4-6-4 · 쫄방|1→5→3→2→2→4","content":"보스·레이드·어비스2·3방 패기 / 잡몹방 검투사(개조 246·세공 강타·방해·생존)","pet":"확인 중 (시즌2: 시츄·고양이·돼지)","patch":{"12_17":"아마란스 킥 확률 50→15%·피해 +42%, 패기 다음 스킬 70→50%"}}},"대검전사":{"job":"대검전사","slug":"greatsword","role":"딜러","confidence":"보통","tags":["중갑","강타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":25.4,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":22.8,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"그림자 거미","grade":"전설","pct":11.0,"tags":["고대"],"round_available":false},{"rank":4,"name":"돌비늘 독사","grade":"전설","pct":8.8,"tags":["고대"],"round_available":false},{"rank":5,"name":"환영 까마귀","grade":"전설","pct":7.5,"tags":["고대"],"round_available":false},{"rank":6,"name":"유령 용","grade":"전설","pct":7.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"망령 군마","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":8,"name":"거대한 분노","grade":"전설","pct":2.5,"tags":[],"round_available":true},{"rank":9,"name":"부식","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"광채+","grade":"전설","pct":2.0,"tags":["원형"],"round_available":true}],"merged":[{"name":"죽음","grade":"신화","pct":48.2,"tags":[],"entries":2},{"name":"그림자 거미","grade":"전설","pct":11.0,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":8.8,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":7.5,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":7.1,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"거대한 분노","grade":"전설","pct":2.5,"tags":[],"entries":1},{"name":"부식","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"광채+","grade":"전설","pct":2.0,"tags":["원형"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"끓는 피","grade":"전설","pct":68.3,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"무너진 경계","grade":"전설","pct":61.9,"tags":[],"round_available":true},{"rank":3,"name":"용 사냥꾼","grade":"신화","pct":50.7,"tags":[],"round_available":true},{"rank":4,"name":"금 간 봉인","grade":"전설","pct":42.6,"tags":[],"round_available":true},{"rank":5,"name":"봉인술사","grade":"전설","pct":22.2,"tags":[],"round_available":true},{"rank":6,"name":"영혼 약탈자","grade":"전설","pct":21.2,"tags":["고대"],"round_available":false},{"rank":7,"name":"마지막 겨울","grade":"전설","pct":15.1,"tags":["고대"],"round_available":false},{"rank":8,"name":"여름","grade":"전설","pct":15.1,"tags":["고대"],"round_available":false},{"rank":9,"name":"이면","grade":"전설","pct":10.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"끓는 피","grade":"전설","pct":10.3,"tags":[],"round_available":true,"dup":true}],"merged":[{"name":"끓는 피","grade":"전설","pct":78.6,"tags":[],"entries":2},{"name":"무너진 경계","grade":"전설","pct":61.9,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":50.7,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":42.6,"tags":[],"entries":1},{"name":"봉인술사","grade":"전설","pct":22.2,"tags":[],"entries":1},{"name":"영혼 약탈자","grade":"전설","pct":21.2,"tags":["고대"],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":15.1,"tags":["고대"],"entries":1},{"name":"여름","grade":"전설","pct":15.1,"tags":["고대"],"entries":1},{"name":"이면","grade":"전설","pct":10.4,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"봉쇄+","grade":"전설","pct":76.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"대지 파괴자","grade":"전설","pct":70.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":3,"name":"무자비+","grade":"전설","pct":69.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"탄력+","grade":"전설","pct":24.4,"tags":["원형"],"round_available":true},{"rank":5,"name":"광전사+","grade":"전설","pct":21.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"절단+","grade":"전설","pct":18.1,"tags":["원형"],"round_available":true},{"rank":7,"name":"광전사+","grade":"전설","pct":5.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"대지 파괴자","grade":"전설","pct":4.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":9,"name":"무자비+","grade":"전설","pct":2.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"봉쇄+","grade":"전설","pct":2.0,"tags":["원형"],"round_available":true,"dup":true}],"merged":[{"name":"봉쇄+","grade":"전설","pct":78.5,"tags":["원형"],"entries":2},{"name":"대지 파괴자","grade":"전설","pct":74.2,"tags":["신규"],"entries":2},{"name":"무자비+","grade":"전설","pct":72.5,"tags":["원형"],"entries":2},{"name":"광전사+","grade":"전설","pct":26.7,"tags":["원형"],"entries":2},{"name":"탄력+","grade":"전설","pct":24.4,"tags":["원형"],"entries":1},{"name":"절단+","grade":"전설","pct":18.1,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"위대함","grade":"전설","pct":48.8,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":21.8,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":7.4,"tags":["고대"],"round_available":false},{"rank":4,"name":"과격한 각인","grade":"전설","pct":4.7,"tags":["고대"],"round_available":false},{"rank":5,"name":"빛바랜 별","grade":"전설","pct":3.4,"tags":[],"round_available":true},{"rank":6,"name":"변덕스러운 각인","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"흉포한 각인","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":8,"name":"축복받은 각인","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"간교한 각인","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"결의에 찬 각인","grade":"전설","pct":1.0,"tags":["고대"],"round_available":false}],"merged":[{"name":"위대함","grade":"전설","pct":48.8,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":21.8,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":7.4,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":4.7,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":3.4,"tags":[],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.4,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.0,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"대지 파괴자","pct":70.1,"rank":2,"grade":"전설","tags":["신규"],"merged_pct":74.2,"entries":2,"skill":"가르기"},"new_s3_skills":[{"name":"버텨내기"},{"name":"큰곰자리"}],"new_s3_skills_desc":"버텨내기는 체력을 써서 브레이크에 저항하고, 큰곰자리는 발구르기·어깨 치기 뒤 입힌 피해 일부를 모았다가 주변에 터뜨립니다.","patch_note":{"12_17":"수치 조정은 없습니다. 무자비+ 룬의 처단이 캐스팅 및 차지 스킬 피해 증가를 받지 못하던 현상만 수정됐습니다.","12_23":null},"skill_remodel":{"code":"156","text":"개조 156(어비스 456),","confidence":"보통","status":"검증"},"engraving":{"text":"강타 > 보조 > 강타쿨·보조쿨.","confidence":"보통","status":"검증","s2_tags":["강타","보조","강타/보조 쿨"],"cheatsheet_1005":[{"name":"탄력 · 광전사 · 절단","engrave":"세공 강타 › 보조 › 강타쿨·보조쿨","mod":"개조 156","note":"기본 (정리 제보) · 3줄: 강타·보조·강타쿨 또는 강타·보조·보조쿨"},{"name":"탄력 · 광전사 · 절단","engrave":"세공 강타 › 보조 › 강타쿨·보조쿨","mod":"개조 456","note":"어비스·기갱 (정리 제보) · 09.07 기본 개조"},{"name":"탄력 · 무자비 · 절단","engrave":"","mod":"","note":"어비스 잡몹방·던전 — 광전사 대신 무자비가 더 빠름 반론 영상 댓글: 예열이 필요한 룬이라 어비스 잡몹방·기갱에서는 안 씀, 일반·심층 던전·사냥터에서나 유용"}]},"stats":{"text":"추가타 7000~ · 치명 9000~(최대) · 강타 강화 4300.","confidence":"보통","status":"검증","s2":["치명타 1순위","강타 2순위","추가타 3순위","참고(다른 세팅가이드): 치명타 9000~, 추가타 4000~5000, 나머지를 강타에 몰빵 - 위 우선순위(강타 2순위)와 순서가 다르니 세팅에 따라 판단 필요"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~(최대) · 강타 강화 4300"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["노르웨이 숲 고양이(치명타+강타)","시츄(치명타+추가타)"]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["시즌2 기본 골격: 145 → 55 → 46 → 1435 및 55 반복 (심장찌르기는 브레이크 타이밍에 맞춰 차징)","발구르기(3스)가 1초 이하 남으면 기다렸다 사용, 남았어도 스사속 충분하면 2스(라이징) 먼저 써도 무방","무료 5스 / 1435 / 1425는 콜감·세공에 따른 분기(콜감 부족 시 3145, 3소 콜이면 1345 또는 1435, 그래도 부족하면 1425)","⚠️ 위 조합은 세팅·상황에 따라 갈리는 기본 골격이며 절대 고정 사이클은 아님"],"cheatsheet_combos_1005":[{"when":"10월 기본","combo":"1 4 3 1 5 → 1 4 2 5","note":"","by":"라사/뽀당이 (정리)"},{"when":"10월 심화","combo":"1 4 3 5 → 1 → 5 (공짜 바람가르기) → 1 4 5 (바람가르기) → 1 1 4 5 → 1 4 3 5 반복","note":"","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"분쇄 기교 조화 마력 마력(댓글 1건).","confidence":"미확인","status":"참고(미확인)"},"alternative":"정박지 오토: 광채 빛별 / 잠불 별바 경계 서약 승전 / 광전사 탄력 분노. 변형 장신구·엠블 다이어트로 최대 체력을 낮춰 보복 스택을 빠르게.","source_url":["https://erinn.kr/runes?job=대검전사","https://mabinogimobile.nipponhashi.com/ko/meta/greatsword/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"끓는 피·봉인술사 고정 + 침식 둘(무너진 경계·금 간 봉인) · 5번째는 용 사냥꾼이 있으면 그 자리","skills_1_6":["회전 베기","라이징 스매시","어깨 치기","가르기","대검술","필사의 일격"],"mods":"156|456|","sg":"강타쿨 보조쿨 강타 보조 강타쿨 보조쿨 강타 보조 ","glance_1005":{"장신구":[["탄력","98.8%"],["광전사","93.4%"],["절단","77.3%"]],"방어구":[["끓는 피","85.4%"],["무너진 경계","78.1%"],["금 간 봉인","75.2%"],["봉인술사","74.2%"],["첫 번째 서약","27.2%"],["무한한 탐욕","25.6%"]],"무기":[["거대한 분노","49.2%"],["암운","20.7%"]],"엠블럼":[["위대함","67.8%"]]},"glance_extra_1005":{"무기":["신화 죽음 13.8%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"탄력","pct":"98.8%"},{"name":"광전사","pct":"93.4%"},{"name":"절단","pct":"77.3%"},{"name":"봉쇄","pct":"11.1%"},{"name":"분노","pct":"10.3%"}],"무기":[{"group":"무기"},{"name":"거대한 분노","pct":"49.2%"},{"name":"암운","pct":"20.7%"},{"name":"죽음","pct":"13.8%"}],"엠블럼":[{"group":"엠블럼"},{"name":"위대함","pct":"67.8%"},{"name":"영원한 밤","pct":"24.8%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"27.2%"},{"name":"무너진 경계","pct":"78.1%"},{"name":"금 간 봉인","pct":"75.2%"},{"name":"끓는 피","pct":"85.4%"},{"name":"봉인술사","pct":"74.2%"},{"name":"무한한 탐욕","pct":"25.6%"},{"name":"승전","pct":"21.6%"},{"name":"용 사냥꾼","pct":"19.2%"}]},"sets":[{"name":"탄력 · 광전사 · 절단","mod":"개조 156","sg":"강타쿨 보조쿨 강타 보조","engrave":"세공 강타 › 보조 › 강타쿨·보조쿨","note":"기본 (정리 제보) · 3줄: 강타·보조·강타쿨 또는 강타·보조·보조쿨","by":"라사/뽀당이 (정리)"},{"name":"탄력 · 광전사 · 절단","mod":"개조 456","sg":"강타쿨 보조쿨 강타 보조","engrave":"세공 강타 › 보조 › 강타쿨·보조쿨","note":"어비스·기갱 (정리 제보) · 09.07 기본 개조","by":"라사/뽀당이 (정리)"},{"name":"탄력 · 무자비 · 절단","mod":"","sg":"","engrave":"","note":"어비스 잡몹방·던전 — 광전사 대신 무자비가 더 빠름 반론 영상 댓글: 예열이 필요한 룬이라 어비스 잡몹방·기갱에서는 안 씀, 일반·심층 던전·사냥터에서나 유용","by":"아이라/꿀준"}],"content_sets":[{"ct":"콘텐츠 무관","we":"무기 광채 · 엠블럼 위대함","armor":["끓는 피","봉인술사","무너진 경계","금 간 봉인","용 사냥꾼"],"note":"광채는 화염 2줄 펫이 있어서 — 없으면 거대한 분노 · 침식 두 개로 효과 발동 · 용 사냥꾼이 첫 번째 서약 자리","by":"아이라/꿀준"},{"ct":"어비스 지옥·기갱 (고점·수동)","we":"무기 거대한 분노 · 엠블럼 위대함","armor":["금 간 봉인","교차하는 사슬","끓는 피","봉인술사","무한한 탐욕"],"note":"대체 승전·빛살 · 신화 용 사냥꾼 0티어, 무형 1티어","by":"라사/뽀당이 (정리)"}],"combos":[{"old":false,"when":"10월 기본","combo":"1 4 3 1 5 → 1 4 2 5","note":"","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 심화","combo":"1 4 3 5 → 1 → 5 (공짜 바람가르기) → 1 4 5 (바람가르기) → 1 1 4 5 → 1 4 3 5 반복","note":"","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 초급","combo":"1 4 2 5 → 1 4 3 5","note":"결국 바람가르기 중심이라 1425·1435는 같은 계열(제보)","by":""},{"old":true,"when":"09.07 중급","combo":"1 4 3 1 5 → 1 4 3 5","note":"","by":""},{"old":true,"when":"09.07 쿨감 없을 때","combo":"1 4 3 1 5 → 1 4 2 5","note":"보조쿨 보석·쿨감 룬 유무에 따라 갈림","by":""},{"old":true,"when":"09.07 상급 · 오프닝","combo":"3 1 4 5 (심찌) → 5 5 (바람) → 6 5 (바람) → 이후 1 4 3 5 반복","note":"90초마다 중간에 145","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~(최대) · 강타 강화 4300","by":["라사/뽀당이 (정리)"]}],"tips":[],"vs_reports":[{"text":"정리 제보의 방어구에는 무너진 경계(채용률 78.1%)가 없다 — 다른 제보는 침식 두 개(무너진 경계+금 간 봉인)","by":[]}],"diff_note":"정리 제보의 방어구에는 무너진 경계(채용률 78.1%)가 없다 — 다른 제보는 침식 두 개(무너진 경계+금 간 봉인)","need":"더 필요한 제보 오토 대검 무기 — 추적자가 암운·거대한 분노보다 시간이 좋게 나오는지 (질문 제보 1건)"},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"봉쇄","v":78.5,"d":39.4,"new":false},{"r":"대지 파괴자","v":74.2,"d":33.0,"new":false},{"r":"무자비","v":72.5,"d":38.9,"new":false}],"방어구":[{"r":"끓는 피","v":78.6,"d":4.2,"new":false},{"r":"무너진 경계","v":62.6,"d":-0.4,"new":false},{"r":"용 사냥꾼","v":55.2,"d":0.4,"new":false},{"r":"금 간 봉인","v":42.8,"d":-12.6,"new":false},{"r":"봉인술사","v":22.4,"d":-28.2,"new":false}],"무기":[{"r":"죽음","v":48.2,"d":0.1,"new":false},{"r":"그림자 거미","v":11,"d":7.5,"new":false}],"엠블럼":[{"r":"위대함","v":49.4,"d":-13.8,"new":false},{"r":"영원한 밤","v":21.9,"d":4.3,"new":false}]},"line":"봉쇄 · 대지 파괴자 · 무자비 — 굳힘 (3·4위 차이 45.8%p)"},"card_digest":{"combo":"기본 1-4-3-1-5→1-4-2-5 · 심화 1-4-3-5→1→5→1-4-5→1-1-4-5→1-4-3-5 반복","content":"탄력·광전사·절단 개조 156(대안 456) · 잡몹방은 무자비·절단","pet":"확인 중 (시즌2: 시츄·고양이)","patch":{"12_17":"수치 조정 없음 · 무자비+ 처단이 캐스팅·차지 피해 증가 적용"}}},"검술사":{"job":"검술사","slug":"swordmaster","role":"딜러","confidence":"보통","tags":["중갑","연타강화"],"weapon":{"top":[{"rank":1,"name":"유령 용","grade":"전설","pct":17.6,"tags":["고대"],"round_available":false},{"rank":2,"name":"망령 군마","grade":"전설","pct":15.3,"tags":["고대"],"round_available":false},{"rank":3,"name":"죽음","grade":"신화","pct":12.3,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"타오르는 영광","grade":"전설","pct":11.1,"tags":[],"round_available":true},{"rank":5,"name":"부식","grade":"전설","pct":8.4,"tags":["고대"],"round_available":false},{"rank":6,"name":"죽음","grade":"신화","pct":7.7,"tags":[],"round_available":true,"dup":true},{"rank":7,"name":"환영 까마귀","grade":"전설","pct":6.8,"tags":["고대"],"round_available":false},{"rank":8,"name":"그림자 거미","grade":"전설","pct":4.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"돌비늘 독사","grade":"전설","pct":4.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"핏빛 사냥개","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":20.0,"tags":[],"entries":2},{"name":"유령 용","grade":"전설","pct":17.6,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":15.3,"tags":["고대"],"entries":1},{"name":"타오르는 영광","grade":"전설","pct":11.1,"tags":[],"entries":1},{"name":"부식","grade":"전설","pct":8.4,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":6.8,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":4.7,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":4.4,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":2.5,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무너진 경계","grade":"전설","pct":52.2,"tags":[],"round_available":true},{"rank":2,"name":"교차하는 사슬","grade":"전설","pct":48.7,"tags":[],"round_available":true},{"rank":3,"name":"용 사냥꾼","grade":"신화","pct":48.6,"tags":[],"round_available":true},{"rank":4,"name":"네 갈래 창","grade":"전설","pct":23.9,"tags":["고대"],"round_available":false},{"rank":5,"name":"계승자","grade":"전설","pct":20.5,"tags":[],"round_available":true},{"rank":6,"name":"이면","grade":"전설","pct":20.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"아귀","grade":"전설","pct":19.6,"tags":[],"round_available":true},{"rank":8,"name":"여름","grade":"전설","pct":18.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"마지막 겨울","grade":"전설","pct":17.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"선봉장","grade":"전설","pct":12.8,"tags":["고대"],"round_available":false}],"merged":[{"name":"무너진 경계","grade":"전설","pct":52.2,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":48.7,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":48.6,"tags":[],"entries":1},{"name":"네 갈래 창","grade":"전설","pct":23.9,"tags":["고대"],"entries":1},{"name":"계승자","grade":"전설","pct":20.5,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":20.1,"tags":["고대"],"entries":1},{"name":"아귀","grade":"전설","pct":19.6,"tags":[],"entries":1},{"name":"여름","grade":"전설","pct":18.7,"tags":["고대"],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":17.4,"tags":["고대"],"entries":1},{"name":"선봉장","grade":"전설","pct":12.8,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"평정+","grade":"전설","pct":80.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"일섬+","grade":"전설","pct":77.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"일도양단","grade":"전설","pct":61.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"일도양단","grade":"전설","pct":34.2,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"맹렬+","grade":"전설","pct":16.7,"tags":["원형"],"round_available":true},{"rank":6,"name":"평정+","grade":"전설","pct":16.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"관통+","grade":"전설","pct":2.4,"tags":["원형"],"round_available":true},{"rank":8,"name":"중검+","grade":"전설","pct":1.9,"tags":["원형"],"round_available":true},{"rank":9,"name":"일섬+","grade":"전설","pct":1.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"낙화+","grade":"전설","pct":0.9,"tags":["원형"],"round_available":true}],"merged":[{"name":"평정+","grade":"전설","pct":96.8,"tags":["원형"],"entries":2},{"name":"일도양단","grade":"전설","pct":95.3,"tags":["신규"],"entries":2},{"name":"일섬+","grade":"전설","pct":79.1,"tags":["원형"],"entries":2},{"name":"맹렬+","grade":"전설","pct":16.7,"tags":["원형"],"entries":1},{"name":"관통+","grade":"전설","pct":2.4,"tags":["원형"],"entries":1},{"name":"중검+","grade":"전설","pct":1.9,"tags":["원형"],"entries":1},{"name":"낙화+","grade":"전설","pct":0.9,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":55.8,"tags":[],"round_available":true},{"rank":2,"name":"다섯 번째 계절","grade":"전설","pct":6.8,"tags":["고대"],"round_available":false},{"rank":3,"name":"영원한 밤","grade":"전설","pct":6.4,"tags":[],"round_available":true},{"rank":4,"name":"위대함","grade":"전설","pct":5.1,"tags":[],"round_available":true},{"rank":5,"name":"빛바랜 별","grade":"전설","pct":4.9,"tags":[],"round_available":true},{"rank":6,"name":"과격한 각인","grade":"전설","pct":3.7,"tags":["고대"],"round_available":false},{"rank":7,"name":"변덕스러운 각인","grade":"전설","pct":3.2,"tags":["고대"],"round_available":false},{"rank":8,"name":"축복받은 각인","grade":"전설","pct":3.2,"tags":["고대"],"round_available":false},{"rank":9,"name":"간교한 각인","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":10,"name":"결의에 찬 각인","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":55.8,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":6.8,"tags":["고대"],"entries":1},{"name":"영원한 밤","grade":"전설","pct":6.4,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":5.1,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":4.9,"tags":[],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.7,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":3.2,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":3.2,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":2.5,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"일도양단","pct":61.1,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":95.3,"entries":2,"skill":"강철 쐐기"},"new_s3_skills":[{"name":"흘려보내기"},{"name":"독수리 강습"}],"new_s3_skills_desc":"흘려보내기는 스킬 사용 중 급소 회피를 올리고, 독수리 강습은 간파를 주기적으로 대체해 강습 중 비검을 재사용 대기 시간 없이 쓰게 합니다.","patch_note":{"12_17":"강철 쐐기·질풍 베기·간파·비검 파생기·질풍태세 돌진·검은 칼날이 모두 40%, 칼집 치기가 43%, 일섬이 60% 올랐습니다. 집중의 치명타 피해 증가는 30%→40%, 평정 룬은 집중력을 최대 30 소모해 비검 피해를 최대 120% 올리는 방식으로 바뀌었습니다.","12_23":null},"skill_remodel":{"code":"456","text":"개조 456,","confidence":"보통","status":"검증"},"engraving":{"text":"강타 > 보조 > 이동(강연이로 바꾼 제보도).","confidence":"보통","status":"검증","s2_tags":["강타","연타","이동"],"cheatsheet_1005":[{"name":"관통 · 평정 · 맹렬","engrave":"세공 강타 › 보조 › 이동","mod":"개조 456","note":"기갱·레이드·나이트메어 드릴 · 세공은 2줄 강타·보조, 3줄 강타·이동·보조(제보 2건) · 중검은 조건부 — 광기의 동굴 보스·카브락·드릴(빠른 브레이크가 필요 없을 때)은 가능, 서큐버스는 금지(브레이크가 사라짐), 그 밖의 기갱은 브레이크 때문에 어려움"},{"name":"관통 · 평정 · 일섬","engrave":"세공 강타 › 보조 › 이동","mod":"개조 456","note":"일반 사냥(오토·궁을 안 쓸 때) — 일섬은 오토 사냥 세팅에만"},{"name":"관통 · 평정 · 일섬","engrave":"세공 강타 23 · 연타 25 · 보조 6 · 이동 6 · 방해 5 · 생존 1","mod":"개조 456","note":"콘텐츠 무관 · 3줄은 강·보·이 / 강·연·보 / 강·연·이를 맞추는 중 · 나이트메어 드릴 데미안 서버 검술사 82위 정정 3줄은 강타·이동·보조 한 종류로 바뀌었다는 제보 2건"},{"name":"관통 · 평정 · 일섬","engrave":"세공 강타 › 연타·이동·보조","mod":"개조 456","note":"일섬 79.7% · 09.07 세팅"}]},"stats":{"text":"제보: 연타 강화 5,000 · 추가타 2,000~3,000.","confidence":"미확인","status":"참고(미확인)","s2":["치명타 8500","연타 몰빵","추가타 2500~3000","강타 최소화","참고(다른 세팅가이드): 치명타는 최대 10000까지 확장 가능(연타강화 위주 세팅 기준)"],"cheatsheet_1005":["연타 강화 5,000 · 추가타 2,000~3,000 · 나머지는 치명타 — 펫 치브·치추·치연은 취향(어비스는 치브, 범용은 치추·치연)"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["시츄(치명타+추가타)","노르웨이 숲 고양이(치명타+연타)","치명타+강타 조합 펫도 활용 가능"]},"cycle":{"one_liner":"관중낙: 14 34 244 반복, 궁은 찰 때.","confidence":"미확인","status":"참고(미확인)","s2":["시즌2(최신) 핵심: 모든 비검을 14로만 터는 '쐐기 검술'이 시즌2 검술 트리 중 최고 효율 - 집중 게이지(치명·스킬 강화)를 최대한 유지하며 14 반복, 평정 스택 유지에 신경쓸 것","⚠️ 시즌2 재검증 필요 (시즌1 참고): 관평일 1345·1344(집중 on) / 1445(집중 off) · 관무맹 1344 134(공짜비검) 시작, 14(비검쿨시 2)34 반복 또는 1344"],"cheatsheet_combos_1005":[{"when":"10월 오토","combo":"1 · 4 · 5 만 사용 + 클래스 특화 어시스트 끄기","note":"","by":"익명"},{"when":"10월 손컨 · 쐐기 검술","combo":"1 4 1 4 위주 · 예: 1 4 4 4 1 4 4 2 1 4 3 1 4 5","note":"2·3은 1·4가 쿨일 때만(2→4, 3→4 연계 금지) · 5는 적 스킬 시전 직전(카운터)이나 브레이크 때 · 6은 스택을 쌓고 · 관통 룬의 무작위 쿨 초기화와 조건부 5스 때문에 정해진 사이클이 줄어드는 추세","by":"익명"},{"when":"10월 운용","combo":"어시스트 2 · 3 · 5 해제 + 클래스 특화 어시스트 끄기 → 평소 자동 · 보스가 나오면 5 , 틈마다 2 로 브레이크 게이지 · 브레이크되면 5 → 1 4 4 → 6 (궁)","note":"","by":"snovv"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"보석 2줄작이면 눈부신 잔영+영원한 밤(오토).","source_url":["https://erinn.kr/runes?job=검술사","https://mabinogimobile.nipponhashi.com/ko/meta/swordmaster/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"교차하는 사슬·무너진 경계·아귀 고정 · 기갱·레이드는 타오르는 영광+해방, 오토 사냥은 눈부신 잔영(제보)","skills_1_6":["강철 쐐기","칼집 치기","질풍 베기","비검","간파","일섬"],"mods":"456","sg":"강타 연타 보조 이동","glance_1005":{"장신구":[["관통","99.2%"],["평정","95.4%"],["일섬","79.7%"]],"방어구":[["아귀","74.0%"],["교차하는 사슬","71.7%"],["무너진 경계","65.1%"],["계승자","48.0%"],["별바라기","42.6%"],["잠들지 않는 불","39.8%"]],"무기":[["타오르는 영광","53.9%"],["눈부신 잔영","26.6%"]],"엠블럼":[["해방","70.7%"]]},"glance_extra_1005":{},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"관통","pct":"99.2%"},{"name":"평정","pct":"95.4%"},{"name":"일섬","pct":"79.7%"},{"name":"맹렬","pct":"14.6%"}],"무기":[{"group":"무기"},{"name":"타오르는 영광","pct":"53.9%"},{"name":"눈부신 잔영","pct":"26.6%"}],"엠블럼":[{"group":"엠블럼"},{"name":"해방","pct":"70.7%"},{"name":"영원한 밤","pct":"15.0%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"71.7%"},{"name":"무너진 경계","pct":"65.1%"},{"name":"별바라기","pct":"42.6%"},{"name":"잠들지 않는 불","pct":"39.8%"},{"name":"아귀","pct":"74.0%"},{"name":"계승자","pct":"48.0%"},{"name":"수호자","pct":"28.0%"},{"name":"용 사냥꾼","pct":"16.5%"}]},"sets":[{"name":"관통 · 평정 · 맹렬","mod":"개조 456","sg":"강타 보조 이동","engrave":"세공 강타 › 보조 › 이동","note":"기갱·레이드·나이트메어 드릴 · 세공은 2줄 강타·보조, 3줄 강타·이동·보조(제보 2건) · 중검은 조건부 — 광기의 동굴 보스·카브락·드릴(빠른 브레이크가 필요 없을 때)은 가능, 서큐버스는 금지(브레이크가 사라짐), 그 밖의 기갱은 브레이크 때문에 어려움","by":"익명"},{"name":"관통 · 평정 · 일섬","mod":"개조 456","sg":"강타 보조 이동","engrave":"세공 강타 › 보조 › 이동","note":"일반 사냥(오토·궁을 안 쓸 때) — 일섬은 오토 사냥 세팅에만","by":"익명"},{"name":"관통 · 평정 · 일섬","mod":"개조 456","sg":"강타 연타 보조 이동 방해 생존","engrave":"세공 강타 23 · 연타 25 · 보조 6 · 이동 6 · 방해 5 · 생존 1","note":"콘텐츠 무관 · 3줄은 강·보·이 / 강·연·보 / 강·연·이를 맞추는 중 · 나이트메어 드릴 데미안 서버 검술사 82위 정정 3줄은 강타·이동·보조 한 종류로 바뀌었다는 제보 2건","by":"snovv"},{"name":"관통 · 평정 · 일섬","mod":"개조 456","sg":"강타 연타 보조 이동","engrave":"세공 강타 › 연타·이동·보조","note":"일섬 79.7% · 09.07 세팅","by":""}],"content_sets":[{"ct":"콘텐츠 무관","we":"무기 눈부신 잔영 · 엠블럼 영원한 밤","armor":["교차하는 사슬","무너진 경계","삼키는 모래","계승자","아귀"],"note":"보석이 대체로 2줄작이라 해방·타오르는 영광은 딜이 낮아 안 씀 (궁 딜은 길드 함선에서 확인)","by":"snovv"},{"ct":"일반 사냥 (오토·궁 안 씀)","we":"무기 눈부신 잔영 · 엠블럼 해방 / 백금 천칭","armor":["교차하는 사슬","무너진 경계","아귀","계승자","용 사냥꾼"],"note":"용 사냥꾼이면 엠블럼 해방 · 용 사냥꾼 대신 작열이면 백금 천칭 + 계승자 자리에 녹슨 방패(치명타 확률 100%를 맞추려고)","by":"익명"},{"ct":"기갱","we":"무기 타오르는 영광 · 엠블럼 해방 / 빛바랜 별","armor":["교차하는 사슬","무너진 경계","아귀","계승자","용 사냥꾼"],"note":"용 사냥꾼이 없으면 2침식: 5번째 금 간 봉인 · 1침식: 계승자·용 사냥꾼 자리에 별바라기+잠들지 않는 불 — 둘은 세트라 같이 쓰거나 둘 다 안 씀(별바라기만은 의미 없음)","by":"익명"},{"ct":"레이드","we":"무기 타오르는 영광 · 엠블럼 해방","armor":["교차하는 사슬","무너진 경계","아귀","계승자","용 사냥꾼"],"note":"또는 계승자·용 사냥꾼 자리에 별바라기+잠들지 않는 불(세트) · 카브락은 중검도, 서큐버스는 중검 금지","by":"익명"}],"combos":[{"old":false,"when":"10월 오토","combo":"1 · 4 · 5 만 사용 + 클래스 특화 어시스트 끄기","note":"","by":"익명"},{"old":false,"when":"10월 손컨 · 쐐기 검술","combo":"1 4 1 4 위주 · 예: 1 4 4 4 1 4 4 2 1 4 3 1 4 5","note":"2·3은 1·4가 쿨일 때만(2→4, 3→4 연계 금지) · 5는 적 스킬 시전 직전(카운터)이나 브레이크 때 · 6은 스택을 쌓고 · 관통 룬의 무작위 쿨 초기화와 조건부 5스 때문에 정해진 사이클이 줄어드는 추세","by":"익명"},{"old":false,"when":"10월 운용","combo":"어시스트 2 · 3 · 5 해제 + 클래스 특화 어시스트 끄기 → 평소 자동 · 보스가 나오면 5 , 틈마다 2 로 브레이크 게이지 · 브레이크되면 5 → 1 4 4 → 6 (궁)","note":"","by":"snovv"},{"old":true,"when":"09.07 관통·평정·일섬 기준","combo":"1 3 4 → 1 3 4 → 1 4 4 5 / 심화: 1 ( 3 캔슬) 4 → 1 ( 3 캔슬) 4 → 1 4 4 5","note":"오토 잔영 검술은 설정에서 1·4·5만 활성, 클래시 어시스트 특화 off","by":""},{"old":true,"when":"09.07 집중 / 비집중","combo":"집중 구간: 1 3 4 5 → 1 2 3 4 → (집중 2 5 이하까지 대기) → 1 4 3 4 / 비집중 구간: 1 4 → 2 → 1 4 5","note":"마지막 1434는 집중 25 이하에서 · 3스 캔슬은 상황 판단","by":""}],"stat_goal":[{"text":"연타 강화 5,000 · 추가타 2,000~3,000 · 나머지는 치명타 — 펫 치브·치추·치연은 취향(어비스는 치브, 범용은 치추·치연)","by":["익명"]}],"tips":[{"text":"지속딜은 오토와 손컨이 비슷(궁을 안 쓴다는 가정) — 검술사 딜은 궁에 몰려 있음","by":["익명"]},{"text":"치명타 확률 100%를 맞추는 게 중요","by":["익명"]},{"text":"금 간 봉인은 짧은 전투에 좋고 길어질수록 약해짐","by":["익명"]}],"vs_reports":[{"text":"무기·엠블럼은 제보가 갈린다 — 기갱·레이드·드릴은 채용률과 같은 타오르는 영광+해방, 눈부신 잔영은 궁을 쓰지 않는 오토 사냥용(제보) · 보석 2줄작이면 눈부신 잔영+영원한 밤(snovv)","by":[]},{"text":"[정정] 정정 방어구 5번째 별바라기·잠들지 않는 불은 둘 중 하나가 아니라 세트 — 같이 쓰거나 둘 다 안 씀(제보)","by":[]}],"diff_note":"무기·엠블럼은 제보가 갈린다 — 기갱·레이드·드릴은 채용률과 같은 타오르는 영광+해방, 눈부신 잔영은 궁을 쓰지 않는 오토 사냥용(제보) · 보석 2줄작이면 눈부신 잔영+영원한 밤(snovv)","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"평정","v":96.8,"d":0.9,"new":false},{"r":"일도양단","v":95.3,"d":15.0,"new":false},{"r":"일섬","v":79.1,"d":-9.4,"new":false}],"방어구":[{"r":"무너진 경계","v":53.5,"d":0.7,"new":false},{"r":"용 사냥꾼","v":50.6,"d":1.1,"new":false},{"r":"교차하는 사슬","v":49.1,"d":-8.3,"new":false},{"r":"네 갈래 창","v":23.9,"d":9.4,"new":false},{"r":"계승자","v":20.5,"d":-6.9,"new":false}],"무기":[{"r":"죽음","v":20,"d":-4.6,"new":false},{"r":"유령 용","v":17.6,"d":10.0,"new":false}],"엠블럼":[{"r":"해방","v":56.6,"d":-5.2,"new":false},{"r":"다섯 번째 계절","v":6.8,"d":3.9,"new":false}]},"line":"평정 · 일도양단 · 일섬 — 굳힘 (3·4위 차이 62.4%p)"},"card_digest":{"combo":"오토 1·4·5만 (어시스트 끄기) · 손컨 1-4-1-4 위주","content":"관통·평정·맹렬 개조 456(기갱·레이드·드릴) / 일섬 개조 456(일반 사냥)","pet":"확인 중 (시즌2: 시츄·고양이)","patch":{"12_17":"주력기 +40%대(일섬 +60%)·집중 치명 피해 30→40%·평정: 집중 최대 30 소모, 비검 피해 최대 120%"}}},"기사":{"job":"기사","slug":"knight","role":"탱커","confidence":"보통","tags":["중갑","빠른스킬"],"weapon":{"top":[{"rank":1,"name":"눈부신 잔영","grade":"전설","pct":36.1,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":12.9,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"눈부신 잔영","grade":"전설","pct":6.6,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"돌비늘 독사","grade":"전설","pct":5.7,"tags":["고대"],"round_available":false},{"rank":5,"name":"환영 까마귀","grade":"전설","pct":5.7,"tags":["고대"],"round_available":false},{"rank":6,"name":"유령 용","grade":"전설","pct":4.8,"tags":["고대"],"round_available":false},{"rank":7,"name":"그림자 거미","grade":"전설","pct":4.7,"tags":["고대"],"round_available":false},{"rank":8,"name":"죽음","grade":"신화","pct":4.3,"tags":[],"round_available":true,"dup":true},{"rank":9,"name":"망령 군마","grade":"전설","pct":4.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"두 갈래 뿔","grade":"전설","pct":2.7,"tags":[],"round_available":true}],"merged":[{"name":"눈부신 잔영","grade":"전설","pct":42.7,"tags":[],"entries":2},{"name":"죽음","grade":"신화","pct":17.2,"tags":[],"entries":2},{"name":"돌비늘 독사","grade":"전설","pct":5.7,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":5.7,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":4.8,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":4.7,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":4.1,"tags":["고대"],"entries":1},{"name":"두 갈래 뿔","grade":"전설","pct":2.7,"tags":[],"entries":1}]},"armor":{"top":[{"rank":1,"name":"작열하는 각인","grade":"전설","pct":69.9,"tags":[],"round_available":false},{"rank":2,"name":"열의+","grade":"전설","pct":51.5,"tags":["원형"],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":37.7,"tags":[],"round_available":true},{"rank":4,"name":"첫 번째 서약","grade":"전설","pct":37.0,"tags":[],"round_available":true},{"rank":5,"name":"위엄","grade":"전설","pct":31.1,"tags":[],"round_available":true},{"rank":6,"name":"용 사냥꾼","grade":"신화","pct":22.8,"tags":[],"round_available":true},{"rank":7,"name":"서광","grade":"전설","pct":11.1,"tags":[],"round_available":true},{"rank":8,"name":"이면","grade":"전설","pct":10.8,"tags":["고대"],"round_available":false},{"rank":9,"name":"사슬로 묶은 법전","grade":"신화","pct":10.6,"tags":[],"round_available":true},{"rank":10,"name":"공허","grade":"전설","pct":9.9,"tags":[],"round_available":true}],"merged":[{"name":"작열하는 각인","grade":"전설","pct":69.9,"tags":[],"entries":1},{"name":"열의+","grade":"전설","pct":51.5,"tags":["원형"],"entries":1},{"name":"무너진 경계","grade":"전설","pct":37.7,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":37.0,"tags":[],"entries":1},{"name":"위엄","grade":"전설","pct":31.1,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":22.8,"tags":[],"entries":1},{"name":"서광","grade":"전설","pct":11.1,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":10.8,"tags":["고대"],"entries":1},{"name":"사슬로 묶은 법전","grade":"신화","pct":10.6,"tags":[],"entries":1},{"name":"공허","grade":"전설","pct":9.9,"tags":[],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"용기+","grade":"전설","pct":85.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"지진+","grade":"전설","pct":70.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"끝없는 공세","grade":"전설","pct":59.2,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"돌파+","grade":"전설","pct":21.6,"tags":["원형"],"round_available":true},{"rank":5,"name":"격돌+","grade":"전설","pct":20.5,"tags":["원형"],"round_available":true},{"rank":6,"name":"끝없는 공세","grade":"전설","pct":17.5,"tags":["신규"],"round_available":false,"dup":true},{"rank":7,"name":"용기+","grade":"전설","pct":8.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"지진+","grade":"전설","pct":3.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":9,"name":"헌신+","grade":"전설","pct":2.5,"tags":["원형"],"round_available":true},{"rank":10,"name":"명예+","grade":"전설","pct":2.0,"tags":["원형"],"round_available":true}],"merged":[{"name":"용기+","grade":"전설","pct":93.7,"tags":["원형"],"entries":2},{"name":"끝없는 공세","grade":"전설","pct":76.7,"tags":["신규"],"entries":2},{"name":"지진+","grade":"전설","pct":74.1,"tags":["원형"],"entries":2},{"name":"돌파+","grade":"전설","pct":21.6,"tags":["원형"],"entries":1},{"name":"격돌+","grade":"전설","pct":20.5,"tags":["원형"],"entries":1},{"name":"헌신+","grade":"전설","pct":2.5,"tags":["원형"],"entries":1},{"name":"명예+","grade":"전설","pct":2.0,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"백금 천칭","grade":"전설","pct":64.5,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":6.3,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":3.8,"tags":["고대"],"round_available":false},{"rank":4,"name":"과격한 각인","grade":"전설","pct":3.7,"tags":["고대"],"round_available":false},{"rank":5,"name":"위대함","grade":"전설","pct":3.4,"tags":[],"round_available":true},{"rank":6,"name":"초월","grade":"전설","pct":2.7,"tags":[],"round_available":true},{"rank":7,"name":"빛바랜 별","grade":"전설","pct":2.5,"tags":[],"round_available":true},{"rank":8,"name":"간교한 각인","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":9,"name":"흉포한 각인","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":10,"name":"변덕스러운 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false}],"merged":[{"name":"백금 천칭","grade":"전설","pct":64.5,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":6.3,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.8,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.7,"tags":["고대"],"entries":1},{"name":"위대함","grade":"전설","pct":3.4,"tags":[],"entries":1},{"name":"초월","grade":"전설","pct":2.7,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":2.5,"tags":[],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"끝없는 공세","pct":59.2,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":76.7,"entries":2,"skill":"찌르기"},"new_s3_skills":[{"name":"철벽의 의지"},{"name":"사자자리의 축복"}],"new_s3_skills_desc":"철벽의 의지는 피격마다 방어력과 체력 회복을 쌓고(최대 20중첩), 사자자리의 축복은 강화 휩쓸기로 공격력·강타 피해를 올립니다.","patch_note":{"12_17":"수치 조정은 없습니다. 결의·격돌 룬을 낀 휩쓸기에 방해 태그가 붙었고(강타·보조 → 강타·보조·방해), 기사단 소집의 추가 공격이 룬의 궁극기 피해 증가를 받도록 수정됐습니다.","12_23":"기사단 소집 대미지가 156% 늘고 나머지 액티브·패시브 스킬은 5% 늘었습니다. 넥슨은 전투 편의성 개선도 이어서 하겠다고 했습니다."},"skill_remodel":{"code":"156","text":"개조 156(대안 135),","confidence":"보통","status":"검증"},"engraving":{"text":"강타 > 보조 > 연타.","confidence":"보통","status":"검증","s2_tags":["강타","보조","연타"],"cheatsheet_1005":[{"name":"돌파 · 용기 · 지진","engrave":"세공 강타 › 보조 › 연타","mod":"개조 156","note":"어비스·기갱 정배 — 시즌 스킬(소집명령)이 궁극기 취급이라 6 개조 · 135와 같거나 더 좋을 때도"},{"name":"돌파 · 용기 · 지진","engrave":"세공 강타 › 보조 › 연타","mod":"개조 135","note":"09.07 기본 개조 · 정리 제보 3줄: 강타·보조·연타"},{"name":"돌파 · 용기 · 격돌","engrave":"세공 강타 › 보조 › 연타","mod":"개조 156","note":"어비스·나이트메어 드릴 — 지진 대신 격돌로 브레이크 딜 압축 (제보 2건) · 1:1이면 지진으로 몹을 몰 필요가 없어 딜이 조금 더 높은 격돌"}]},"stats":{"text":"추가타 7000~ · 치명 9000~ · 빠른 스킬 5000.","confidence":"보통","status":"검증","s2":["치명타 8000 이상","빠른스킬 4800~5000","추가타 3000 전후","강타는 남는 스탯에 투자(여유 스탯)"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~(최대) · 빠른 스킬 5000"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["시츄(치명타+추가타) 또는 치마곰/라쿤(치명타+연타)","노르웨이 숲 고양이(치명타+연타)","치명타+강타 조합 펫도 활용 가능"]},"cycle":{"one_liner":"4스 끄고 오토, 1스는 쿨마다 직접.","confidence":"미확인","status":"참고(미확인)","s2":["⚠️ 시즌2 재검증 필요: 서약(기사단의 서약) 켜짐 시 [4-평-3-1] 반복(방패 빛날 때 평-3으로 4스 빠르게 굴리기), 안 켜졌으면 [5-평-3-1] 또는 1-평 섞기","명예 게이지를 채워 서약을 자주 발동시키는 게 핵심 - 서약 지속 중 4스 5~6회가 목표","돌파 135(지진 강화) / 156(기사단 소집) / 145(격돌) 세팅별로 갈릴 수 있음"],"cheatsheet_combos_1005":[{"when":"10월 운용","combo":"4 스는 불이 들어왔을 때만","note":"나머지는 일반 운용과 같음","by":"라사/만둣국"},{"when":"10월 오토","combo":"1 · 2 · 3 · 5 켜고 4 스 끄기 + 1 스는 쿨마다 직접 1 1 1 1","note":"오토는 1스를 뒤로 미룸 · 4스는 선후 딜레이가 길어 입장 때 54로 서약 스택 채울 때만","by":"메이븐/쌀먹두가좌"},{"when":"10월 수동","combo":"1 스 말고는 스킬 사이에 방패 강타(잔영) 넣기","note":"DPS가 조금 오름 — 방패 강타 모션 보면서 도는 대로","by":"메이븐/쌀먹두가좌"},{"when":"10월 오토 (정리)","combo":"빨강 어시스트에서 4 스 끄기","note":"09.07 제보와 같은 방향 (4스 제외)","by":"라사/뽀당이 (정리)"},{"when":"10월 운용","combo":"기사단 스킬은 1번 스킬로","note":"원문 그대로 — 스킬 사용 속도 증가로 딜이 더 오른다는 제보","by":"익명"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"풀오토 공허 기사 세팅이 공유됨.","source_url":["https://erinn.kr/runes?job=기사","https://mabinogimobile.nipponhashi.com/ko/meta/knight/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"개조 156 · 엠블럼은 1스 몰빵이 아니면 초월·영원한 밤(제보) — 채용률 1위는 백금 천칭","skills_1_6":["찌르기","파쇄","방패 돌격","휩쓸기","사기 진작","기사단 소집"],"mods":"156|135|156","sg":"강타 연타 보조 강타 연타 보조 강타 연타 보조","glance_1005":{"장신구":[["돌파","96.4%"],["지진","96.1%"],["용기","95.9%"]],"방어구":[["작열","81.1%"],["열의","67.3%"],["첫 번째 서약","55.8%"],["무너진 경계","46.7%"],["위엄","37.0%"]],"무기":[["눈부신 잔영","78.7%"]],"엠블럼":[["백금 천칭","69.9%"]]},"glance_extra_1005":{},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"돌파","pct":"96.4%"},{"name":"지진","pct":"96.1%"},{"name":"용기","pct":"95.9%"}],"무기":[{"group":"무기"},{"name":"눈부신 잔영","pct":"78.7%"},{"name":"두 갈래 뿔","pct":"10.0%"}],"엠블럼":[{"group":"엠블럼"},{"name":"백금 천칭","pct":"69.9%"},{"name":"영원한 밤","pct":"15.6%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"55.8%"},{"name":"무너진 경계","pct":"46.7%"},{"name":"금 간 봉인","pct":"30.3%"},{"name":"작열","pct":"81.1%"},{"name":"열의","pct":"67.3%"},{"name":"위엄","pct":"37.0%"},{"name":"서광","pct":"28.7%"},{"name":"공허","pct":"24.0%"},{"name":"승전","pct":"22.9%"},{"name":"용 사냥꾼","pct":"12.1%"},{"name":"사슬로 묶은 법전","pct":"10.3%"}]},"sets":[{"name":"돌파 · 용기 · 지진","mod":"개조 156","sg":"강타 연타 보조","engrave":"세공 강타 › 보조 › 연타","note":"어비스·기갱 정배 — 시즌 스킬(소집명령)이 궁극기 취급이라 6 개조 · 135와 같거나 더 좋을 때도","by":"메이븐/쌀먹두가좌 · 익명"},{"name":"돌파 · 용기 · 지진","mod":"개조 135","sg":"강타 연타 보조","engrave":"세공 강타 › 보조 › 연타","note":"09.07 기본 개조 · 정리 제보 3줄: 강타·보조·연타","by":"라사/뽀당이 (정리)"},{"name":"돌파 · 용기 · 격돌","mod":"개조 156","sg":"강타 연타 보조","engrave":"세공 강타 › 보조 › 연타","note":"어비스·나이트메어 드릴 — 지진 대신 격돌로 브레이크 딜 압축 (제보 2건) · 1:1이면 지진으로 몹을 몰 필요가 없어 딜이 조금 더 높은 격돌","by":"라사/뽀당이 (정리) · 라사/만둣국"}],"content_sets":[{"ct":"어비스·기갱·드릴 (저점 보장 · 2침식)","we":"무기 눈부신 잔영 · 엠블럼 영원한 밤 / 초월","armor":["작열","위엄","첫 번째 서약","무너진 경계","금 간 봉인"],"note":"기사는 잔영 딜 비중이 커서 백금 천칭은 죽음+1스 몰빵·찌르기 위주일 때만 효율 · 서약은 브레이크 때 밤축·기사단의 서약을 맞추려고 필수(안 넣는 유저도 있음) · 작열은 2초월 우선(라사/만둣국)","by":"메이븐/쌀먹두가좌 · 라사/만둣국"},{"ct":"어비스·기갱 (쿨 관리 · 빠른 브레이크)","we":"무기 눈부신 잔영 · 엠블럼 영원한 밤 / 초월","armor":["작열","위엄","첫 번째 서약","무너진 경계","공허"],"note":"경계 자리는 스탯에 따라 금 간 봉인도 — 보통 경계가 좋음 · 열의가 빠진 건 1스만 계속 찌를 상황이 드물어서","by":"메이븐/쌀먹두가좌"}],"combos":[{"old":false,"when":"10월 운용","combo":"4 스는 불이 들어왔을 때만","note":"나머지는 일반 운용과 같음","by":"라사/만둣국"},{"old":false,"when":"10월 오토","combo":"1 · 2 · 3 · 5 켜고 4 스 끄기 + 1 스는 쿨마다 직접 1 1 1 1","note":"오토는 1스를 뒤로 미룸 · 4스는 선후 딜레이가 길어 입장 때 54로 서약 스택 채울 때만","by":"메이븐/쌀먹두가좌"},{"old":false,"when":"10월 수동","combo":"1 스 말고는 스킬 사이에 방패 강타(잔영) 넣기","note":"DPS가 조금 오름 — 방패 강타 모션 보면서 도는 대로","by":"메이븐/쌀먹두가좌"},{"old":false,"when":"10월 오토 (정리)","combo":"빨강 어시스트에서 4 스 끄기","note":"09.07 제보와 같은 방향 (4스 제외)","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 운용","combo":"기사단 스킬은 1번 스킬로","note":"원문 그대로 — 스킬 사용 속도 증가로 딜이 더 오른다는 제보","by":"익명"},{"old":true,"when":"09.07 오토","combo":"오토 활성화 (스킬 1 · 2 · 3 · 5 , 4 스 제외)","note":"4스 제외 여부는 제보가 갈림 — '4스 끄고 오토' vs '4번도 활성화해야 함' · '1·3·5만 오토' 전언도 있음","by":""},{"old":true,"when":"09.07 수동","combo":"5 3 3 2 2 1 → 5 1 1 2 3 → 5 2 3 1 1 5","note":"제보자 본인이 수동 시 DPS가 더 떨어져 오토 권장 · 4스가 카운터 변동형이라 정형 콤보 없음(제보)","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~(최대) · 빠른 스킬 5000","by":["라사/뽀당이 (정리)"]}],"tips":[{"text":"신화 룬은 용 사냥꾼·유폐된 어둠·사슬로 묶은 법전 정도 — 채용하면 4빛을 맞추려고 2침식 영원한 밤 조합은 못 씀","by":["메이븐/쌀먹두가좌"]},{"text":"궁극기는 어비스 중보·보스방 입장 브레이크용 외에는 쓸 일이 거의 없음","by":["메이븐/쌀먹두가좌"]}],"vs_reports":[{"text":"엠블럼 1위 백금 천칭 69.9% — 제보: 죽음+1스 몰빵·찌르기 위주가 아니면 초월·영원한 밤 침식 세팅이 무난 (영원한 밤 제보 2건)","by":[]},{"text":"방어구 3위 첫 번째 서약(55.8%)이 정리 제보에는 없다 — 다른 제보는 서약 필수","by":[]}],"diff_note":"엠블럼 1위 백금 천칭 69.9% — 제보: 죽음+1스 몰빵·찌르기 위주가 아니면 초월·영원한 밤 침식 세팅이 무난 (영원한 밤 제보 2건)","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"용기","v":93.7,"d":0.1,"new":false},{"r":"끝없는 공세","v":76.7,"d":24.7,"new":false},{"r":"지진","v":74.1,"d":-12.9,"new":false}],"방어구":[{"r":"작열","v":71.5,"d":-7.1,"new":false},{"r":"열의","v":51.8,"d":-11.8,"new":false},{"r":"무너진 경계","v":37.7,"d":-9.6,"new":false},{"r":"첫 번째 서약","v":37.2,"d":-12.3,"new":false},{"r":"위엄","v":31.2,"d":-5.8,"new":false}],"무기":[{"r":"눈부신 잔영","v":42.7,"d":-14.1,"new":false},{"r":"죽음","v":17.2,"d":-1.5,"new":false}],"엠블럼":[{"r":"백금 천칭","v":65.7,"d":-9.3,"new":false},{"r":"영원한 밤","v":6.3,"d":0.3,"new":false}]},"line":"용기 · 끝없는 공세 · 지진 — 굳힘 (3·4위 차이 51.3%p)"},"card_digest":{"combo":"오토 1·2·3·5 켜고 4스 끄기, 1스는 쿨마다 · 4스는 불 들어왔을 때만","content":"돌파·용기·지진 개조 156(대안 135) · 어비스·기갱 정배","pet":"확인 중 (시즌2: 시츄·고양이·라쿤/치마곰)","patch":{"12_23":"기사단 소집 +156%, 나머지 스킬 +5%","12_17":"수치 조정 없음 · 결의·격돌 휩쓸기에 방해 태그, 소집 추가 공격에 궁극기 피해 적용"}}},"궁수":{"job":"궁수","slug":"archer","role":"딜러","confidence":"보통","tags":["경갑","연타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":45.8,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":19.4,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"바위 칼날","grade":"전설","pct":7.4,"tags":[],"round_available":true},{"rank":4,"name":"망령 군마","grade":"전설","pct":6.5,"tags":["고대"],"round_available":false},{"rank":5,"name":"타오르는 영광","grade":"전설","pct":5.4,"tags":[],"round_available":true},{"rank":6,"name":"유령 용","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"부식","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":8,"name":"그림자 거미","grade":"전설","pct":1.2,"tags":["고대"],"round_available":false},{"rank":9,"name":"비틀린 송곳니","grade":"전설","pct":1.2,"tags":["고대"],"round_available":false},{"rank":10,"name":"돌비늘 독사","grade":"전설","pct":1.1,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":65.2,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":7.4,"tags":[],"entries":1},{"name":"망령 군마","grade":"전설","pct":6.5,"tags":["고대"],"entries":1},{"name":"타오르는 영광","grade":"전설","pct":5.4,"tags":[],"entries":1},{"name":"유령 용","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":1.2,"tags":["고대"],"entries":1},{"name":"비틀린 송곳니","grade":"전설","pct":1.2,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.1,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무너진 경계","grade":"전설","pct":72.1,"tags":[],"round_available":true},{"rank":2,"name":"교차하는 사슬","grade":"전설","pct":54.5,"tags":[],"round_available":true},{"rank":3,"name":"금 간 봉인","grade":"전설","pct":40.7,"tags":[],"round_available":true},{"rank":4,"name":"빛살+","grade":"전설","pct":31.8,"tags":["원형"],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":25.0,"tags":[],"round_available":true},{"rank":6,"name":"작열하는 각인","grade":"전설","pct":21.5,"tags":[],"round_available":false},{"rank":7,"name":"뼈 인장","grade":"전설","pct":15.5,"tags":[],"round_available":true},{"rank":8,"name":"전령","grade":"전설","pct":14.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"이면","grade":"전설","pct":11.9,"tags":["고대"],"round_available":false},{"rank":10,"name":"승전","grade":"전설","pct":9.3,"tags":[],"round_available":true}],"merged":[{"name":"무너진 경계","grade":"전설","pct":72.1,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":54.5,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":40.7,"tags":[],"entries":1},{"name":"빛살+","grade":"전설","pct":31.8,"tags":["원형"],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":25.0,"tags":[],"entries":1},{"name":"작열하는 각인","grade":"전설","pct":21.5,"tags":[],"entries":1},{"name":"뼈 인장","grade":"전설","pct":15.5,"tags":[],"entries":1},{"name":"전령","grade":"전설","pct":14.5,"tags":["고대"],"entries":1},{"name":"이면","grade":"전설","pct":11.9,"tags":["고대"],"entries":1},{"name":"승전","grade":"전설","pct":9.3,"tags":[],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"매+","grade":"전설","pct":85.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"닻+","grade":"전설","pct":67.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"잔상","grade":"전설","pct":66.3,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"몰아침+","grade":"전설","pct":40.6,"tags":["원형"],"round_available":true},{"rank":5,"name":"닻+","grade":"전설","pct":10.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"매+","grade":"전설","pct":9.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"잔상","grade":"전설","pct":5.8,"tags":["신규"],"round_available":false,"dup":true},{"rank":8,"name":"나선+","grade":"전설","pct":4.0,"tags":["원형"],"round_available":true},{"rank":9,"name":"날렵함+","grade":"전설","pct":3.9,"tags":["원형"],"round_available":true},{"rank":10,"name":"치명적인 각인+","grade":"전설","pct":1.3,"tags":["원형"],"round_available":true}],"merged":[{"name":"매+","grade":"전설","pct":94.6,"tags":["원형"],"entries":2},{"name":"닻+","grade":"전설","pct":77.8,"tags":["원형"],"entries":2},{"name":"잔상","grade":"전설","pct":72.1,"tags":["신규"],"entries":2},{"name":"몰아침+","grade":"전설","pct":40.6,"tags":["원형"],"entries":1},{"name":"나선+","grade":"전설","pct":4.0,"tags":["원형"],"entries":1},{"name":"날렵함+","grade":"전설","pct":3.9,"tags":["원형"],"entries":1},{"name":"치명적인 각인+","grade":"전설","pct":1.3,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":46.3,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":25.2,"tags":[],"round_available":true},{"rank":3,"name":"고결함","grade":"전설","pct":7.2,"tags":[],"round_available":true},{"rank":4,"name":"빛바랜 별","grade":"전설","pct":4.7,"tags":[],"round_available":true},{"rank":5,"name":"다섯 번째 계절","grade":"전설","pct":4.4,"tags":["고대"],"round_available":false},{"rank":6,"name":"과격한 각인","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false},{"rank":7,"name":"변덕스러운 각인","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":8,"name":"간교한 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":9,"name":"축복받은 각인","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":10,"name":"결의에 찬 각인","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":46.3,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":25.2,"tags":[],"entries":1},{"name":"고결함","grade":"전설","pct":7.2,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":4.7,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":4.4,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":2.5,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.4,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"잔상","pct":66.3,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":72.1,"entries":2,"skill":"사이드 스텝"},"new_s3_skills":[{"name":"떨쳐내기"},{"name":"사수자리"}],"new_s3_skills_desc":"떨쳐내기는 이동 중 급소 회피와 피해 감소를 주고, 사수자리는 작열의 궤적 동안 별빛 화살을 장전했다가 종료 후 첫 공격에 일제히 쏩니다.","patch_note":{"12_17":"약점 관통의 발동 확률과 피해 증가량이 30%→25%(약점 관통+의 약화 수치 1.2%→1%), 순풍의 연타 피해 증가량이 6%→5%로 내려갔습니다. 그림자 사격의 그림자 화살에도 약점 관통이 적용됩니다.","12_23":null},"skill_remodel":{"code":"156","text":"개조 156,","confidence":"높음","status":"검증"},"engraving":{"text":"연타 > 강타 > 방해.","confidence":"높음","status":"검증","s2_tags":["연타","방해","강타"],"cheatsheet_1005":[{"name":"닻 · 매 · 몰아침","engrave":"세공 연타 › 강타 › 방해","mod":"개조 156","note":"어비스·레이드·기갱 기본 — 몰아침 리메이크(최종 피해 20%)로 딜 압축 · 2줄은 연타·강타 추천"},{"name":"닻 · 매 · 나선","engrave":"세공 연타 › 방해","mod":"개조 156","note":"오토 — 설정에서 2스 끄기 · 어비스 뺑이도 나선"},{"name":"닻 · 재빠른 · 나선","engrave":"세공 연타 › 방해","mod":"개조 156","note":"일반 사냥(사냥터·던전·알바)"}]},"stats":{"text":"추가타 7000↑ · 연타 4000 · 빠스 4000 · 브레이크 4000↑(기갱은 브레이크 5000+).","confidence":"보통","status":"검증","s2":["치명타 8000 이상","추가타 6000~7000","연타 5000"],"cheatsheet_1005":["치명타 7000↑ · 추가타 7000↑ · 연타 4000 · 빠른 스킬 4000 · 브레이크 4000↑ (기갱 위주면 연타 버리고 브레이크 5000+)","추가타 8000~8500 · 치명타 7000 · 브레이크 5000 · 빠른 스킬 4000~5000 — 추가타 → 브레이크 → 치명타 순으로 맞추기"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["시츄(치명타+추가타)","노르웨이 숲 고양이(치명타+강타)","라쿤/치마곰(치명타+연타)"]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["📌 기본 사이클\n541310 → 51310\n반복","📌 궁극기 사이클\n564 → 110 → 110 → 510\n→ 54 → 110 → 110 → 510","📌 바람결 0 시작\n564 → 110 → 110 → 510 → 110 ...","📌 바람결이 남아있거나 풀게이지\n654 → 131 → 510 → 110 ...","상황(적 위치·패턴·바람결 잔량)에 따라 1·2·3스킬을 유동적으로 섞어 쓰며, 기본 골격은 위 사이클을 유지"],"cheatsheet_combos_1005":[{"when":"10월 브레이크 사이클","combo":"6 (궁) → 브레이크 뒤 5 2 4 (버프) → 1 1 평 → 1 1 평 → 1 1 평","note":"궁 모션이 끝난 뒤 브레이크가 걸리게 · 평 = 다발","by":"익명"},{"when":"10월 몰매닻","combo":"5 2 4 → 1 3 1 평 → 1 5 1 평 → 1 3 1 평","note":"시즌 스킬로 바람결이 수시로 재충전 → 유동적으로","by":"메이븐/서툰사수"},{"when":"10월 궁 사이클","combo":"6 5 2 4 → 1 1 평 → 5 1 평 → 1 3 1 평 → 1 1 평","note":"","by":"메이븐/서툰사수"},{"when":"10월 정리","combo":"5 2 4 1 3 1 0 5 1 3 1 0 / 6 5 2 4 1 1 평 1 1 평 5 1 1 평 1 1 평 / 5 4 1 1 평 5 1 3 1 평 1","note":"0 = 평타(다발)","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"가속가속지혜조화분쇄 / 궁극궁극지혜조화분쇄 / 영웅질풍기교조화분쇄를 상황별로.","confidence":"보통","status":"검증"},"alternative":"1침식: 타영 + 빛살 작열 열의 무경 교차.","source_url":["https://erinn.kr/runes?job=궁수","https://mabinogimobile.nipponhashi.com/ko/meta/archer/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"닻·매·몰아침 + 교차하는 사슬·무너진 경계 고정 · 빛살은 일반 사냥까지 넓게(제보 2건)","skills_1_6":["애로우 리볼버","매그넘 샷","사이드 스텝","호크 샷","이스케이프 스텝","작열의 궤적"],"mods":"156|156|156","sg":"강타 연타 방해 연타 방해 연타 방해","glance_1005":{"장신구":[["닻","98.4%"],["매","90.6%"],["몰아침","82.6%"]],"방어구":[["무너진 경계","86.1%"],["교차하는 사슬","69.0%"],["빛살","47.5%"],["금 간 봉인","45.5%"],["승전","30.5%"]],"무기":[["바위 칼날","46.7%"],["타오르는 영광","31.2%"]],"엠블럼":[["영원한 밤","47.5%"],["해방","37.8%"]]},"glance_extra_1005":{"무기":["신화 죽음 15.6%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"닻","pct":"98.4%"},{"name":"매","pct":"90.6%"},{"name":"몰아침","pct":"82.6%"},{"name":"나선","pct":"11.9%"},{"name":"날렵함","pct":"11.9%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"46.7%"},{"name":"타오르는 영광","pct":"31.2%"},{"name":"죽음","pct":"15.6%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"47.5%"},{"name":"해방","pct":"37.8%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"69.0%"},{"name":"무너진 경계","pct":"86.1%"},{"name":"금 간 봉인","pct":"45.5%"},{"name":"별바라기","pct":"27.3%"},{"name":"빛살","pct":"47.5%"},{"name":"승전","pct":"30.5%"},{"name":"용 사냥꾼","pct":"11.6%"}]},"sets":[{"name":"닻 · 매 · 몰아침","mod":"개조 156","sg":"강타 연타 방해","engrave":"세공 연타 › 강타 › 방해","note":"어비스·레이드·기갱 기본 — 몰아침 리메이크(최종 피해 20%)로 딜 압축 · 2줄은 연타·강타 추천","by":"메이븐/서툰사수 · 라사/뽀당이 (정리) · 익명"},{"name":"닻 · 매 · 나선","mod":"개조 156","sg":"연타 방해","engrave":"세공 연타 › 방해","note":"오토 — 설정에서 2스 끄기 · 어비스 뺑이도 나선","by":"메이븐/서툰사수 · 칼릭스/적궁"},{"name":"닻 · 재빠른 · 나선","mod":"개조 156","sg":"연타 방해","engrave":"세공 연타 › 방해","note":"일반 사냥(사냥터·던전·알바)","by":"메이븐/서툰사수"}],"content_sets":[{"ct":"일반 사냥","we":"무기 바위 칼날 · 엠블럼 영원한 밤","armor":["교차하는 사슬","무너진 경계","숲 길잡이","빛살"],"note":"교차·경계 고정, 나머지는 스탯·펫 따라","by":"메이븐/서툰사수"},{"ct":"어비스·레이드","we":"무기 타오르는 영광 · 엠블럼 고결함","armor":["교차하는 사슬","무너진 경계","용 사냥꾼","잿빛 장막","빛살"],"note":"","by":"메이븐/서툰사수"},{"ct":"기갱","we":"무기 두 갈래 뿔 · 엠블럼 빛바랜 별","armor":["교차하는 사슬","무너진 경계","잿빛 장막","아귀","빛살"],"note":"정리 제보도 기갱은 빛바랜 별 + 금 간 봉인 자리에 잿빛 장막","by":"메이븐/서툰사수 · 라사/뽀당이 (정리)"},{"ct":"브레이크 보스·드릴","we":"무기 타오르는 영광 · 엠블럼 해방","armor":["교차하는 사슬","무너진 경계","빛살","아귀","작열"],"note":"공허·열의도 후보 · 엠블럼은 고결함·빛바랜 별·영원한 밤도 / 드릴 24층: 어시스트 1만 켜기·밤의 축복 한 번 늦추고 출발·상급 치명타 비약+산성유탄","by":"알리사/무짱 · 라사/뽀당이 (정리) · 익명"},{"ct":"기갱","we":"무기 타오르는 영광 / 죽음 / 광채","armor":["교차하는 사슬","빛살","작열","무너진 경계","아귀"],"note":"기갱에서는 바위 칼날·금 간 봉인을 잘 안 씀 반론 위 기갱 제보(두 갈래 뿔·빛바랜 별·잿빛 장막)와 무기·방어구가 다름","by":"익명"}],"combos":[{"old":false,"when":"10월 브레이크 사이클","combo":"6 (궁) → 브레이크 뒤 5 2 4 (버프) → 1 1 평 → 1 1 평 → 1 1 평","note":"궁 모션이 끝난 뒤 브레이크가 걸리게 · 평 = 다발","by":"익명"},{"old":false,"when":"10월 몰매닻","combo":"5 2 4 → 1 3 1 평 → 1 5 1 평 → 1 3 1 평","note":"시즌 스킬로 바람결이 수시로 재충전 → 유동적으로","by":"메이븐/서툰사수"},{"old":false,"when":"10월 궁 사이클","combo":"6 5 2 4 → 1 1 평 → 5 1 평 → 1 3 1 평 → 1 1 평","note":"","by":"메이븐/서툰사수"},{"old":false,"when":"10월 정리","combo":"5 2 4 1 3 1 0 5 1 3 1 0 / 6 5 2 4 1 1 평 1 1 평 5 1 1 평 1 1 평 / 5 4 1 1 평 5 1 3 1 평 1","note":"0 = 평타(다발)","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 일반","combo":"5 2 4 1 3 1 → 다발 → 5 1 3 1 → 다발","note":"5·4 쿨 기다리며 1·평타, 2는 쿨마다 · '다발' = 평타(추가타) 표기","by":""},{"old":true,"when":"09.07 궁 사이클","combo":"6 5 2 4 1 평 → 1 1 평 → 5 1 평 → 1 1 평 반복","note":"","by":""},{"old":true,"when":"09.07 일반","combo":"5 2 4 1 3 1 → 다발 → 5 → 1 3 1 → 다발","note":"","by":""},{"old":true,"when":"09.07 일반","combo":"5 ( 2 ) 4 1 3 1 평 → 5 1 3 1 평","note":"두 사이클에 한 번 2스","by":""}],"stat_goal":[{"text":"치명타 7000↑ · 추가타 7000↑ · 연타 4000 · 빠른 스킬 4000 · 브레이크 4000↑ (기갱 위주면 연타 버리고 브레이크 5000+)","by":["메이븐/서툰사수"]},{"text":"추가타 8000~8500 · 치명타 7000 · 브레이크 5000 · 빠른 스킬 4000~5000 — 추가타 → 브레이크 → 치명타 순으로 맞추기","by":["라사/뽀당이 (정리)"]}],"tips":[{"text":"일반 던전·사냥터·어비스·레이드·드릴 모두 작열+빛살 필수","by":["익명"]}],"vs_reports":[{"text":"[반론] 반론 영상 댓글: 장신구 말고 방어구 세팅은 스탯·콘텐츠에 따라 갈려 부분적으로만 참고","by":[]},{"text":"엠블럼 1위는 영원한 밤 47.5% — 제보는 콘텐츠마다 고결함·빛바랜 별·해방, 영원한 밤은 일반 사냥 세팅에만","by":[]}],"diff_note":"엠블럼 1위는 영원한 밤 47.5% — 제보는 콘텐츠마다 고결함·빛바랜 별·해방, 영원한 밤은 일반 사냥 세팅에만","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"매","v":94.6,"d":5.4,"new":false},{"r":"닻","v":77.8,"d":-11.7,"new":false},{"r":"잔상","v":72.1,"d":22.2,"new":false}],"방어구":[{"r":"무너진 경계","v":73.5,"d":-2.1,"new":false},{"r":"교차하는 사슬","v":54.7,"d":-4.5,"new":false},{"r":"금 간 봉인","v":40.7,"d":7.0,"new":false},{"r":"빛살","v":31.8,"d":-12.8,"new":false},{"r":"용 사냥꾼","v":25.8,"d":-0.4,"new":false}],"무기":[{"r":"죽음","v":65.2,"d":6.5,"new":false},{"r":"바위 칼날","v":8,"d":-1.6,"new":false}],"엠블럼":[{"r":"해방","v":46.5,"d":-1.9,"new":false},{"r":"영원한 밤","v":25.3,"d":-2.8,"new":false}]},"line":"매 · 닻 · 잔상 — 굳힘 (3·4위 차이 31.1%p)"},"card_digest":{"combo":"브레이크 6→5-2-4→1-1-평 · 몰매닻 5-2-4→1-3-1-평","content":"닻·매·몰아침 개조 156(어비스·레이드·기갱) / 닻·매·나선(오토)","pet":"확인 중 (시즌2: 시츄·고양이·라쿤/치마곰)","patch":{"12_17":"약점 관통 30→25%(약점 관통+ 1.2→1%)·순풍 연타 피해 6→5%·그림자 화살에도 약점 관통"}}},"석궁사수":{"job":"석궁사수","slug":"crossbow","role":"딜러","confidence":"보통","tags":["경갑","스킬위력"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":31.8,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":16.7,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"바위 칼날","grade":"전설","pct":14.1,"tags":[],"round_available":true},{"rank":4,"name":"망령 군마","grade":"전설","pct":11.1,"tags":["고대"],"round_available":false},{"rank":5,"name":"유령 용","grade":"전설","pct":7.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"환영 까마귀","grade":"전설","pct":3.9,"tags":["고대"],"round_available":false},{"rank":7,"name":"부식","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":8,"name":"무거운 일격","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":9,"name":"돌비늘 독사","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":10,"name":"핏빛 사냥개","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":48.5,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":14.1,"tags":[],"entries":1},{"name":"망령 군마","grade":"전설","pct":11.1,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":7.0,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":3.9,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":1.5,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무한한 탐욕","grade":"전설","pct":54.5,"tags":[],"round_available":true},{"rank":2,"name":"금 간 봉인","grade":"전설","pct":49.2,"tags":[],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":47.1,"tags":[],"round_available":true},{"rank":4,"name":"용 사냥꾼","grade":"신화","pct":42.2,"tags":[],"round_available":true},{"rank":5,"name":"교차하는 사슬","grade":"전설","pct":35.0,"tags":[],"round_available":true},{"rank":6,"name":"계승자","grade":"전설","pct":15.4,"tags":[],"round_available":true},{"rank":7,"name":"이면","grade":"전설","pct":13.5,"tags":["고대"],"round_available":false},{"rank":8,"name":"네 갈래 창","grade":"전설","pct":13.3,"tags":["고대"],"round_available":false},{"rank":9,"name":"금지된 계약","grade":"전설","pct":11.9,"tags":["고대"],"round_available":false},{"rank":10,"name":"여름","grade":"전설","pct":11.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"무한한 탐욕","grade":"전설","pct":54.5,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":49.2,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":47.1,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":42.2,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":35.0,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":15.4,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":13.5,"tags":["고대"],"entries":1},{"name":"네 갈래 창","grade":"전설","pct":13.3,"tags":["고대"],"entries":1},{"name":"금지된 계약","grade":"전설","pct":11.9,"tags":["고대"],"entries":1},{"name":"여름","grade":"전설","pct":11.6,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"산탄+","grade":"전설","pct":88.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"고압","grade":"전설","pct":62.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":3,"name":"꿰뚫음+","grade":"전설","pct":60.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"꿰뚫음+","grade":"전설","pct":27.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"화약+","grade":"전설","pct":24.5,"tags":["원형"],"round_available":true},{"rank":6,"name":"연쇄+","grade":"전설","pct":11.1,"tags":["원형"],"round_available":true},{"rank":7,"name":"반전+","grade":"전설","pct":8.3,"tags":["원형"],"round_available":true},{"rank":8,"name":"고압","grade":"전설","pct":5.4,"tags":["신규"],"round_available":false,"dup":true},{"rank":9,"name":"균열+","grade":"전설","pct":5.0,"tags":["원형"],"round_available":true},{"rank":10,"name":"산탄+","grade":"전설","pct":2.9,"tags":["원형"],"round_available":true,"dup":true}],"merged":[{"name":"산탄+","grade":"전설","pct":91.2,"tags":["원형"],"entries":2},{"name":"꿰뚫음+","grade":"전설","pct":87.7,"tags":["원형"],"entries":2},{"name":"고압","grade":"전설","pct":67.5,"tags":["신규"],"entries":2},{"name":"화약+","grade":"전설","pct":24.5,"tags":["원형"],"entries":1},{"name":"연쇄+","grade":"전설","pct":11.1,"tags":["원형"],"entries":1},{"name":"반전+","grade":"전설","pct":8.3,"tags":["원형"],"entries":1},{"name":"균열+","grade":"전설","pct":5.0,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":51.1,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":17.3,"tags":[],"round_available":true},{"rank":3,"name":"위대함","grade":"전설","pct":6.1,"tags":[],"round_available":true},{"rank":4,"name":"다섯 번째 계절","grade":"전설","pct":5.0,"tags":["고대"],"round_available":false},{"rank":5,"name":"빛바랜 별","grade":"전설","pct":3.8,"tags":[],"round_available":true},{"rank":6,"name":"과격한 각인","grade":"전설","pct":3.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"축복받은 각인","grade":"전설","pct":2.8,"tags":["고대"],"round_available":false},{"rank":8,"name":"변덕스러운 각인","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"간교한 각인","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false},{"rank":10,"name":"결의에 찬 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":51.1,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":17.3,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":6.1,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":5.0,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":3.8,"tags":[],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.1,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.8,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.0,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"고압","pct":62.1,"rank":2,"grade":"전설","tags":["신규"],"merged_pct":67.5,"entries":2,"skill":"버스터 샷"},"new_s3_skills":[{"name":"퀵 실드"},{"name":"더블 배럴"}],"new_s3_skills_desc":"퀵 실드는 이동 효과가 있는 스킬 사용 시 짧은 보호막을 만들고, 더블 배럴은 드라이빙 포스 최대 중첩이 끝날 때 확률로 엑스트라 액션을 2번 부여하며 최종 피해를 올립니다(마도 저항 비례).","patch_note":{"12_17":"밸런스 조정이 없습니다.","12_23":null},"skill_remodel":{"code":"3·4","text":"개조 3·4 필수,","confidence":"보통","status":"검증"},"engraving":{"text":"원소 > 강타 ≥ 연타.","confidence":"보통","status":"검증","s2_tags":["원소","강타","연타"],"cheatsheet_1005":[{"name":"꿰뚫음 · 화약 · 산탄","engrave":"세공 원소 › 강타 › 연타","mod":"개조 34 + 1/2/6","note":"딜 고점 — 제보 4건 모두 · 3·4 필수, 나머지는 딜 차이 작음(제보) · 3이 1보다 낫다는 제보도 · 2줄작이면 1순위 원소·강타 / 2순위 원소·연타 / 3순위 원소·이동 쿨감(라사/클롭)"},{"name":"꿰뚫음 · 균열 · 반전","engrave":"세공 원소 › 강타 › 연타","mod":"개조 24 3/6","note":"오토 편의 (정리 제보) — \"쿨이 너무 부족하다\"는 반론도 있음"}]},"stats":{"text":"추가타 7000~ · 치명 9000~ · 스킬 위력 5000.","confidence":"보통","status":"검증","s2":[],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~(최대) · 스킬 위력 5000"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":[]},"cycle":{"one_liner":"51 444 3(5) 1 2 반복, 궁: 6 444(5) 444 3(5) 1 2.","confidence":"미확인","status":"참고(미확인)","s2":["🎯 꿰화산 [146][범용성 246]\n시작 51 / 반복 444(5)132","🎯 꿰산반 [234]\n444(5)32 444(5) 112\n3스 쿨일시, 1,2 사용\n🎆궁: 444(5)444(5)32","🎯 꿰균반 [234]\n반복 4442(5)31, 모자랄 때 궁\n🎆궁: 444(5)2 444(5)2","🎯 꿰균산 [246 또는 234]\n반복 4442(5)31 산탄 쿨 돌시 53(4)1\n또는 4442(5)(2)313 4442(5)(2)113\n\n-어비스 추천 딜싸-\nYES 프록: 444 252 31 52 3(4)1 444 25 31 442 궁\nNO 프록: 444 2 31 52 31 444 2 = 31로 탄 채우고 균열 궁\n🎆궁: 444252 44425 31 52","🎯 꿰화균 [-]\n반복 4442(5)131, 모자라면 4스 2번","🎯 꿰화반 [146 또는 134]\n1 444(5) 32 444(5) 13 반복\n3스 쿨일시, 1,2 사용"],"cheatsheet_combos_1005":[{"when":"10월 꿰화산","combo":"5 1 → 4 4 4 3 ( 5 ) 2 1 반복 → 궁 뒤 4 4 4 ( 5 ) 4 4 4 3 ( 5 ) 2 1 반복","note":"(5) = 포츈볼트가 터졌을 때","by":"던컨/겨울"},{"when":"10월 꿰화산","combo":"5 - 1 - 4 4 4 ( 5 )- 3 - 2 - 1 - 4 4 4 ( 5 ) 반복 → 궁 뒤 4 4 4 ( 5 )","note":"","by":"라사/하느"},{"when":"10월 꿰균반","combo":"오토","note":"","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"지속딜: 죽음 영밤 계승자 금봉 적의 무탐 용사.","source_url":["https://erinn.kr/runes?job=석궁사수","https://mabinogimobile.nipponhashi.com/ko/meta/crossbow/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"꿰뚫음·화약·산탄, 개조 3·4 필수 · 오팔 세팅 또는 용 사냥꾼 세팅","skills_1_6":["버스터 샷","쇼크 익스플로전","슬라이딩 스텝","거스팅 볼트","스프레딩 볼트","헬 파이어"],"mods":"34126|2436","sg":"강타 연타 원소 강타 연타 원소","glance_1005":{"장신구":[["꿰뚫음","99.6%"],["산탄","86.9%"],["화약","76.4%"]],"방어구":[["무한한 탐욕","80.4%"],["무너진 경계","75.7%"],["금 간 봉인","71.5%"],["교차하는 사슬","50.6%"],["계승자","44.2%"]],"무기":[["바위 칼날","81.9%"]],"엠블럼":[["해방","41.3%"],["영원한 밤","36.3%"]]},"glance_extra_1005":{"무기":["신화 죽음 13.0%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"꿰뚫음","pct":"99.6%"},{"name":"산탄","pct":"86.9%"},{"name":"화약","pct":"76.4%"},{"name":"반전","pct":"21.6%"},{"name":"균열","pct":"13.9%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"81.9%"},{"name":"죽음","pct":"13.0%"}],"엠블럼":[{"group":"엠블럼"},{"name":"해방","pct":"41.3%"},{"name":"영원한 밤","pct":"36.3%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"50.6%"},{"name":"첫 번째 서약","pct":"37.0%"},{"name":"무너진 경계","pct":"75.7%"},{"name":"금 간 봉인","pct":"71.5%"},{"name":"무한한 탐욕","pct":"80.4%"},{"name":"계승자","pct":"44.2%"},{"name":"오팔 성배","pct":"35.0%"},{"name":"승전","pct":"21.6%"},{"name":"용 사냥꾼","pct":"16.9%"}]},"sets":[{"name":"꿰뚫음 · 화약 · 산탄","mod":"개조 34 + 1/2/6","sg":"강타 연타 원소","engrave":"세공 원소 › 강타 › 연타","note":"딜 고점 — 제보 4건 모두 · 3·4 필수, 나머지는 딜 차이 작음(제보) · 3이 1보다 낫다는 제보도 · 2줄작이면 1순위 원소·강타 / 2순위 원소·연타 / 3순위 원소·이동 쿨감(라사/클롭)","by":"던컨/겨울 · 메이븐/선학동길냥이 · 라사/하느 · 라사/뽀당이 (정리) · 라사/클롭"},{"name":"꿰뚫음 · 균열 · 반전","mod":"개조 24 3/6","sg":"강타 연타 원소","engrave":"세공 원소 › 강타 › 연타","note":"오토 편의 (정리 제보) — \"쿨이 너무 부족하다\"는 반론도 있음","by":"라사/뽀당이 (정리) · 메이븐/선학동길냥이"}],"content_sets":[{"ct":"오팔 세팅","we":"무기 바위 칼날 · 엠블럼 해방","armor":["첫 번째 서약","계승자","오팔 성배","무너진 경계","무한한 탐욕"],"note":"","by":"라사/하느"},{"ct":"용 사냥꾼 세팅","we":"무기 바위 칼날 · 엠블럼 해방","armor":["교차하는 사슬","무너진 경계","무한한 탐욕","계승자","용 사냥꾼"],"note":"","by":"라사/하느"},{"ct":"어비스 (연타 강화)","we":"무기 바위 칼날 · 엠블럼 영원한 밤","armor":["금 간 봉인","첫 번째 서약","오팔 성배","계승자","무한한 탐욕"],"note":"별바라기·얼음 발톱·교차하는 사슬 세팅에서 오팔 세팅으로 바꾸고 DPS 약 15% 증가(제보자 측정) · 함선은 영원한 밤 > 해방, 보스방은 해방+무너진 경계+치명타 비약 고민 중","by":"메이븐/선학동길냥이"}],"combos":[{"old":false,"when":"10월 꿰화산","combo":"5 1 → 4 4 4 3 ( 5 ) 2 1 반복 → 궁 뒤 4 4 4 ( 5 ) 4 4 4 3 ( 5 ) 2 1 반복","note":"(5) = 포츈볼트가 터졌을 때","by":"던컨/겨울"},{"old":false,"when":"10월 꿰화산","combo":"5 - 1 - 4 4 4 ( 5 )- 3 - 2 - 1 - 4 4 4 ( 5 ) 반복 → 궁 뒤 4 4 4 ( 5 )","note":"","by":"라사/하느"},{"old":false,"when":"10월 꿰균반","combo":"오토","note":"","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 꿰뚫음·화약·산탄 기준","combo":"오프닝 궁 → 5 → 1 → 4 4 4 ( 5 ) → 4 4 4 → 3 → ( 5 ) → 1 → 2 → 4 4 4 반복","note":"","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~(최대) · 스킬 위력 5000","by":["라사/뽀당이 (정리)"]}],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"산탄","v":91.2,"d":0.5,"new":false},{"r":"꿰뚫음","v":87.7,"d":-8.7,"new":false},{"r":"고압","v":67.5,"d":19.4,"new":false}],"방어구":[{"r":"무한한 탐욕","v":54.8,"d":-11.3,"new":false},{"r":"금 간 봉인","v":49.2,"d":-4.5,"new":false},{"r":"무너진 경계","v":47.2,"d":-12.7,"new":false},{"r":"용 사냥꾼","v":43.6,"d":0.5,"new":false},{"r":"교차하는 사슬","v":35,"d":-10.6,"new":false}],"무기":[{"r":"죽음","v":48.5,"d":1.1,"new":false},{"r":"바위 칼날","v":15.4,"d":-7.0,"new":false}],"엠블럼":[{"r":"해방","v":51.6,"d":-0.3,"new":false},{"r":"영원한 밤","v":17.4,"d":-3.3,"new":false}]},"line":"산탄 · 꿰뚫음 · 고압 — 굳힘 (3·4위 차이 42.9%p)"},"card_digest":{"combo":"꿰화산 5-1→4-4-4-3→2-1 반복 · 궁 뒤 4-4-4→4-4-4-3→2-1 반복","content":"꿰뚫음·화약·산탄 개조 3·4 필수(딜 고점) / 꿰뚫음·균열·반전(오토)","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"밸런스 조정 없음"}}},"장궁병":{"job":"장궁병","slug":"longbow","role":"딜러","confidence":"높음","tags":["경갑","강타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":35.1,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"바위 칼날","grade":"전설","pct":24.1,"tags":[],"round_available":true},{"rank":3,"name":"죽음","grade":"신화","pct":8.3,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"유령 용","grade":"전설","pct":6.7,"tags":["고대"],"round_available":false},{"rank":5,"name":"환영 까마귀","grade":"전설","pct":4.8,"tags":["고대"],"round_available":false},{"rank":6,"name":"타오르는 영광","grade":"전설","pct":4.7,"tags":[],"round_available":true},{"rank":7,"name":"망령 군마","grade":"전설","pct":3.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"돌비늘 독사","grade":"전설","pct":2.8,"tags":["고대"],"round_available":false},{"rank":9,"name":"무거운 일격","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"그림자 거미","grade":"전설","pct":1.3,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":43.4,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":24.1,"tags":[],"entries":1},{"name":"유령 용","grade":"전설","pct":6.7,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":4.8,"tags":["고대"],"entries":1},{"name":"타오르는 영광","grade":"전설","pct":4.7,"tags":[],"entries":1},{"name":"망령 군마","grade":"전설","pct":3.9,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":2.8,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.4,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":1.3,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"뼈 인장","grade":"전설","pct":80.9,"tags":[],"round_available":true},{"rank":2,"name":"무너진 경계","grade":"전설","pct":65.4,"tags":[],"round_available":true},{"rank":3,"name":"첫 번째 서약","grade":"전설","pct":50.9,"tags":[],"round_available":true},{"rank":4,"name":"용 사냥꾼","grade":"신화","pct":36.9,"tags":[],"round_available":true},{"rank":5,"name":"금 간 봉인","grade":"전설","pct":31.5,"tags":[],"round_available":true},{"rank":6,"name":"계승자","grade":"전설","pct":20.7,"tags":[],"round_available":true},{"rank":7,"name":"오팔 성배","grade":"전설","pct":20.7,"tags":[],"round_available":false},{"rank":8,"name":"이면","grade":"전설","pct":12.0,"tags":["고대"],"round_available":false},{"rank":9,"name":"여름","grade":"전설","pct":10.5,"tags":["고대"],"round_available":false},{"rank":10,"name":"금지된 계약","grade":"전설","pct":10.3,"tags":["고대"],"round_available":false}],"merged":[{"name":"뼈 인장","grade":"전설","pct":80.9,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":65.4,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":50.9,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":36.9,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":31.5,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":20.7,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":20.7,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":12.0,"tags":["고대"],"entries":1},{"name":"여름","grade":"전설","pct":10.5,"tags":["고대"],"entries":1},{"name":"금지된 계약","grade":"전설","pct":10.3,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"돌개+","grade":"전설","pct":87.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"유도","grade":"전설","pct":69.3,"tags":["신규"],"round_available":false,"dup":true},{"rank":3,"name":"비연+","grade":"전설","pct":60.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"초음파+","grade":"전설","pct":23.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"호응+","grade":"전설","pct":22.3,"tags":["원형"],"round_available":true},{"rank":6,"name":"유도","grade":"전설","pct":11.0,"tags":["신규"],"round_available":false,"dup":true},{"rank":7,"name":"비연+","grade":"전설","pct":9.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"돌개+","grade":"전설","pct":6.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":9,"name":"초음파+","grade":"전설","pct":5.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"내상+","grade":"전설","pct":0.6,"tags":["원형"],"round_available":true}],"merged":[{"name":"돌개+","grade":"전설","pct":93.8,"tags":["원형"],"entries":2},{"name":"유도","grade":"전설","pct":80.3,"tags":["신규"],"entries":2},{"name":"비연+","grade":"전설","pct":69.9,"tags":["원형"],"entries":2},{"name":"초음파+","grade":"전설","pct":28.9,"tags":["원형"],"entries":2},{"name":"호응+","grade":"전설","pct":22.3,"tags":["원형"],"entries":1},{"name":"내상+","grade":"전설","pct":0.6,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"위대함","grade":"전설","pct":49.0,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":30.7,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":4.4,"tags":["고대"],"round_available":false},{"rank":4,"name":"축복받은 각인","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":5,"name":"과격한 각인","grade":"전설","pct":2.1,"tags":["고대"],"round_available":false},{"rank":6,"name":"빛바랜 별","grade":"전설","pct":1.9,"tags":[],"round_available":true},{"rank":7,"name":"변덕스러운 각인","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":8,"name":"결의에 찬 각인","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"순수한 어둠","grade":"전설","pct":1.3,"tags":["고대"],"round_available":false},{"rank":10,"name":"초월","grade":"전설","pct":1.3,"tags":[],"round_available":true}],"merged":[{"name":"위대함","grade":"전설","pct":49.0,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":30.7,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":4.4,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":2.1,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":1.9,"tags":[],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.5,"tags":["고대"],"entries":1},{"name":"순수한 어둠","grade":"전설","pct":1.3,"tags":["고대"],"entries":1},{"name":"초월","grade":"전설","pct":1.3,"tags":[],"entries":1}]},"new_s3_accessory_rune":{"name":"유도","pct":69.3,"rank":2,"grade":"전설","tags":["신규"],"merged_pct":80.3,"entries":2,"skill":"플레임 애로우"},"new_s3_skills":[{"name":"사냥의 전율"},{"name":"셀레스티얼 애로우"}],"new_s3_skills_desc":"사냥의 전율은 드래곤 베인 사용 시 체력을 주기적으로 회복하고, 셀레스티얼 애로우는 드래곤 헌터 직후의 드래곤 베인에 추가 피해와 최종 피해 증가를 줍니다(마도 저항 비례).","patch_note":{"12_17":"대미지 수치 조정은 없습니다. 비연 룬을 낀 하트 시커가 지속 피해: 상처를 폭발시키게 됐고, 밤의 축복 발동 조건이 쉘 브레이커에서 플레임 애로우로 바뀌었습니다(드래곤 헌터는 설명만 추가).","12_23":null},"skill_remodel":{"code":"23 + 6/4","text":"개조 23 + 6/4,","confidence":"보통","status":"검증"},"engraving":{"text":"강타·방해·연타.","confidence":"보통","status":"검증","s2_tags":["방해","강타","연타"],"cheatsheet_1005":[{"name":"초음파 · 돌개 · 호응","engrave":"세공 강타·방해·연타","mod":"개조 23 6,4","note":"궁 사용 여부"}]},"stats":{"text":"시즌 스탯 5000 맞추고 나머지 치·추.","confidence":"보통","status":"검증","s2":["치명타 8000 이상","추가타 4000 이상","강타 7000 이상"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["시츄(치명타+추가타)","노르웨이 숲 고양이(치명타+강타)"]},"cycle":{"one_liner":"드릴 30층 사이클 공유(1건).","confidence":"미확인","status":"참고(미확인)","s2":["⚠️ 시즌2 재검증 필요(2025년 10월 시즌1 자료, 작성자 본인도 정확한지 확신 못한다고 밝힘): 초내돌 4321534 62223 / 비내돌 313432평353134 62223","궁극기 회전율이 전 직업 중 최상급이라 딜사이클 1바퀴에 궁극기가 자연스럽게 포함됨 - 저격 자세로 용화살 4발 충전 후 데들리 샷×3 + 드래곤 베인(잡몹 많으면 데스 스팅어 혼용)"],"cheatsheet_combos_1005":[]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":null,"source_url":["https://erinn.kr/runes?job=장궁병","https://mabinogimobile.nipponhashi.com/ko/meta/longbow/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"뼈 인장·첫 번째 서약·무너진 경계 · 엠블럼 영원한 밤","skills_1_6":["쉘 브레이커","윙 스큐어","하트 시커","크래시 샷","플레임 애로우","드래곤 헌터"],"mods":"2346","sg":"강타 연타 방해","glance_1005":{"장신구":[["돌개","98.8%"],["초음파","98.6%"],["호응","97.7%"]],"방어구":[["뼈 인장","87.8%"],["첫 번째 서약","72.8%"],["무너진 경계","71.2%"],["금 간 봉인","40.9%"],["오팔 성배","40.7%"]],"무기":[["바위 칼날","43.7%"],["타오르는 영광","38.6%"]],"엠블럼":[["영원한 밤","57.6%"],["위대함","36.4%"]]},"glance_extra_1005":{"무기":["신화 죽음 12.8%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"돌개","pct":"98.8%"},{"name":"초음파","pct":"98.6%"},{"name":"호응","pct":"97.7%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"43.7%"},{"name":"타오르는 영광","pct":"38.6%"},{"name":"죽음","pct":"12.8%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"57.6%"},{"name":"위대함","pct":"36.4%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"72.8%"},{"name":"무너진 경계","pct":"71.2%"},{"name":"금 간 봉인","pct":"40.9%"},{"name":"흐릿한 형상","pct":"36.4%"},{"name":"뼈 인장","pct":"87.8%"},{"name":"오팔 성배","pct":"40.7%"},{"name":"계승자","pct":"31.8%"},{"name":"승전","pct":"21.4%"},{"name":"용 사냥꾼","pct":"13.9%"}]},"sets":[{"name":"초음파 · 돌개 · 호응","mod":"개조 23 6,4","sg":"강타 연타 방해","engrave":"세공 강타·방해·연타","note":"궁 사용 여부","by":""}],"content_sets":[],"combos":[{"old":true,"when":"09.07 기본","combo":"1 3 5 4 3 → 4 5 3 2 1 3 4","note":"이후 궁 사용","by":""},{"old":true,"when":"09.07 기본","combo":"4 3 1 2 5","note":"이후 3스가 돌아올 때마다 최우선 · 궁은 브레이크 타이밍","by":""}],"stat_goal":[],"tips":[],"vs_reports":[],"diff_note":null,"need":"10월 제보 없음 · 09.07 세팅 유지 10월 제보 없음 — 개조 23 6,4·궁 사용 여부가 그대로인지"},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"돌개","v":93.8,"d":2.5,"new":false},{"r":"유도","v":80.3,"d":30.5,"new":false},{"r":"비연","v":69.9,"d":33.7,"new":false}],"방어구":[{"r":"뼈 인장","v":89.1,"d":-0.7,"new":false},{"r":"무너진 경계","v":65.6,"d":-5.9,"new":false},{"r":"첫 번째 서약","v":50.9,"d":-17.8,"new":false},{"r":"용 사냥꾼","v":37.6,"d":0.9,"new":false},{"r":"금 간 봉인","v":31.5,"d":1.2,"new":false}],"무기":[{"r":"죽음","v":43.4,"d":4.7,"new":false},{"r":"바위 칼날","v":24.5,"d":-8.9,"new":false}],"엠블럼":[{"r":"위대함","v":49.1,"d":0.2,"new":false},{"r":"영원한 밤","v":30.9,"d":-6.5,"new":false}]},"line":"돌개 · 유도 · 비연 — 굳힘 (3·4위 차이 41.0%p)"},"card_digest":{"combo":"드릴 30층 사이클 공유 (1건) · 컨닝 콤보 없음","content":"초음파·돌개·호응 개조 23 + 6/4","pet":"확인 중 (시즌2: 시츄·고양이)","patch":{"12_17":"수치 조정 없음 · 비연 하트 시커가 상처 폭발, 밤의 축복 조건 셸 브레이커→플레임 애로우"}}},"마법사":{"job":"마법사","slug":"mage","role":"딜러","confidence":"보통","tags":["천옷","빠른스킬"],"weapon":{"top":[{"rank":1,"name":"계시+","grade":"전설","pct":41.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":20.3,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"유령 용","grade":"전설","pct":10.0,"tags":["고대"],"round_available":false},{"rank":4,"name":"계시+","grade":"전설","pct":7.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"망령 군마","grade":"전설","pct":5.3,"tags":["고대"],"round_available":false},{"rank":6,"name":"환영 까마귀","grade":"전설","pct":3.6,"tags":["고대"],"round_available":false},{"rank":7,"name":"죽음","grade":"신화","pct":2.3,"tags":[],"round_available":true,"dup":true},{"rank":8,"name":"돌비늘 독사","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"핏빛 사냥개","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"무거운 일격","grade":"전설","pct":1.2,"tags":["고대"],"round_available":false}],"merged":[{"name":"계시+","grade":"전설","pct":49.0,"tags":["원형"],"entries":2},{"name":"죽음","grade":"신화","pct":22.6,"tags":[],"entries":2},{"name":"유령 용","grade":"전설","pct":10.0,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":5.3,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":3.6,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.5,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":1.4,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.2,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"봉인술사","grade":"전설","pct":78.5,"tags":[],"round_available":true},{"rank":2,"name":"금 간 봉인","grade":"전설","pct":59.9,"tags":[],"round_available":true},{"rank":3,"name":"무한한 탐욕","grade":"전설","pct":53.5,"tags":[],"round_available":true},{"rank":4,"name":"오팔 성배","grade":"전설","pct":31.4,"tags":[],"round_available":false},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":27.7,"tags":[],"round_available":true},{"rank":6,"name":"첫 번째 서약","grade":"전설","pct":20.4,"tags":[],"round_available":true},{"rank":7,"name":"계승자","grade":"전설","pct":19.2,"tags":[],"round_available":true},{"rank":8,"name":"무너진 경계","grade":"전설","pct":15.1,"tags":[],"round_available":true},{"rank":9,"name":"바다뱀+","grade":"전설","pct":14.7,"tags":["원형"],"round_available":true},{"rank":10,"name":"금지된 계약","grade":"전설","pct":12.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"봉인술사","grade":"전설","pct":78.5,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":59.9,"tags":[],"entries":1},{"name":"무한한 탐욕","grade":"전설","pct":53.5,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":31.4,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":27.7,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":20.4,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":19.2,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":15.1,"tags":[],"entries":1},{"name":"바다뱀+","grade":"전설","pct":14.7,"tags":["원형"],"entries":1},{"name":"금지된 계약","grade":"전설","pct":12.6,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"우레+","grade":"전설","pct":85.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"빙창+","grade":"전설","pct":69.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"종말","grade":"전설","pct":55.3,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"종말","grade":"전설","pct":36.4,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"서리가시+","grade":"전설","pct":25.3,"tags":["원형"],"round_available":true},{"rank":6,"name":"산사태+","grade":"전설","pct":6.8,"tags":["원형"],"round_available":true},{"rank":7,"name":"운석+","grade":"전설","pct":6.7,"tags":["원형"],"round_available":true},{"rank":8,"name":"우레+","grade":"전설","pct":4.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":9,"name":"증폭+","grade":"전설","pct":1.5,"tags":["원형"],"round_available":true},{"rank":10,"name":"빙창+","grade":"전설","pct":1.4,"tags":["원형"],"round_available":true,"dup":true}],"merged":[{"name":"종말","grade":"전설","pct":91.7,"tags":["신규"],"entries":2},{"name":"우레+","grade":"전설","pct":90.2,"tags":["원형"],"entries":2},{"name":"빙창+","grade":"전설","pct":70.4,"tags":["원형"],"entries":2},{"name":"서리가시+","grade":"전설","pct":25.3,"tags":["원형"],"entries":1},{"name":"산사태+","grade":"전설","pct":6.8,"tags":["원형"],"entries":1},{"name":"운석+","grade":"전설","pct":6.7,"tags":["원형"],"entries":1},{"name":"증폭+","grade":"전설","pct":1.5,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"영원한 밤","grade":"전설","pct":46.4,"tags":[],"round_available":true},{"rank":2,"name":"위대함","grade":"전설","pct":26.8,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":5.2,"tags":["고대"],"round_available":false},{"rank":4,"name":"빛바랜 별","grade":"전설","pct":3.7,"tags":[],"round_available":true},{"rank":5,"name":"해방","grade":"전설","pct":3.0,"tags":[],"round_available":true},{"rank":6,"name":"간교한 각인","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":7,"name":"변덕스러운 각인","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":8,"name":"축복받은 각인","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":9,"name":"결의에 찬 각인","grade":"전설","pct":2.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"과격한 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false}],"merged":[{"name":"영원한 밤","grade":"전설","pct":46.4,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":26.8,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":5.2,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":3.7,"tags":[],"entries":1},{"name":"해방","grade":"전설","pct":3.0,"tags":[],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":2.1,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"종말","pct":55.3,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":91.7,"entries":2,"skill":"파이어 볼"},"new_s3_skills":[{"name":"마나 플럭스"},{"name":"스타 스톰"}],"new_s3_skills_desc":"마나 플럭스는 메디테이션 발동 시 확률로 마나를 두 배 회복하고, 스타 스톰은 다크 메테오 2회마다 적을 끌어모으며 받는 최종 피해를 올리는 별빛 폭풍을 만듭니다.","patch_note":{"12_17":"볼트 마법 조합 대미지가 200% 올랐습니다. 다크 메테오는 오버 서지의 스킬 피해 증가를 받게 됐고, 스킬 사용 속도 +10%와 캐스팅 및 차지 속도 +10%가 붙었습니다.","12_23":null},"skill_remodel":{"code":"123","text":"개조 123,","confidence":"보통","status":"검증"},"engraving":{"text":"원소·방해·강타(원소강 논쟁).","confidence":"보통","status":"검증","s2_tags":["원소","방해","연타/강타/소환"],"cheatsheet_1005":[{"name":"운석 · 우레 · 서리가시","engrave":"세공 원소·방해·강타","mod":"개조 123","note":"사냥터용 — 서리가시 48.4% (영상 댓글)"},{"name":"운석 · 우레 · 빙창","engrave":"세공 원소·방해·강타","mod":"개조 123","note":"어비스·레이드는 대부분 빙창 — 50.0% (영상 댓글 · 10월 제보도 빙창 우선)"}]},"stats":{"text":"계시·봉술·5신속이면 빠스 4천, 나머지 연(강)스추 균등.","confidence":"미확인","status":"참고(미확인)","s2":["빠른스킬 3000~4000","치명타 8000","연강합(연타+강타) 6000","스킬위력·추가타는 남는 스탯에 적당히 분배"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["3반사신경 햄스터(치명타 위주)","노르웨이 숲 고양이(치명타+강타)","시츄(치명타+추가타)"]},"cycle":{"one_liner":"카브락 매우 어려움: 1브 궁+치비, 밤축마다 궁, 4번째 궁은 2브.","confidence":"미확인","status":"참고(미확인)","s2":["⚠️ 시즌2 재검증 필요(2025년 10월 시즌1 자료): 우운서(운석+우레+서리가시) 41 시작, 12345 순서대로 / 우운산(운석+우레+빙창) 41325 시작, 쿨 되는 대로","시즌2에서는 캐스팅(빠른 스킬) 속도 확보가 핵심 - 마나 회복이 캐스팅 속도에 크게 좌우됨"],"cheatsheet_combos_1005":[{"when":"10월 콘텐츠 무관","combo":"우레 없이 2 · 3 자동 → 4 로 밤의 축복 → 5 로 마나 조절","note":"빙창이 먼저 나가게 · 브레이크가 필요할 때 2번 위주로 연타","by":"저거슨"}]},"artifact":{"text":"5신속(시전 속도).","confidence":"미확인","status":"참고(미확인)"},"alternative":"원브: 계시 / 빛별 / 봉술 무탐 흐형 무경.","source_url":["https://erinn.kr/runes?job=마법사","https://mabinogimobile.nipponhashi.com/ko/meta/mage/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"봉인술사·금 간 봉인·무한한 탐욕 · 장신구 3번째는 어비스·레이드 빙창, 사냥터 서리가시","skills_1_6":["라이트닝","파이어 볼","아이스 대거","텔레키네시스","마나 스톰","마나 인피니티"],"mods":"123|123","sg":"강타 방해 원소 강타 방해 원소","glance_1005":{"장신구":[["운석","98.8%"],["우레","91.6%"],["빙창","50.0%"],["서리가시","48.4%"]],"방어구":[["봉인술사","88.2%"],["금 간 봉인","74.6%"],["무한한 탐욕","70.2%"],["계승자","49.7%"],["오팔 성배","44.2%"]],"무기":[["계시","94.6%"]],"엠블럼":[["영원한 밤","62.0%"]]},"glance_extra_1005":{},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"운석","pct":"98.8%"},{"name":"우레","pct":"91.6%"},{"name":"빙창","pct":"50.0%"},{"name":"서리가시","pct":"48.4%"}],"무기":[{"group":"무기"},{"name":"계시","pct":"94.6%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"62.0%"},{"name":"위대함","pct":"21.1%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"33.2%"},{"name":"금 간 봉인","pct":"74.6%"},{"name":"무너진 경계","pct":"36.4%"},{"name":"봉인술사","pct":"88.2%"},{"name":"무한한 탐욕","pct":"70.2%"},{"name":"계승자","pct":"49.7%"},{"name":"오팔 성배","pct":"44.2%"},{"name":"칼바람","pct":"21.7%"},{"name":"용 사냥꾼","pct":"12.4%"}]},"sets":[{"name":"운석 · 우레 · 서리가시","mod":"개조 123","sg":"강타 방해 원소","engrave":"세공 원소·방해·강타","note":"사냥터용 — 서리가시 48.4% (영상 댓글)","by":""},{"name":"운석 · 우레 · 빙창","mod":"개조 123","sg":"강타 방해 원소","engrave":"세공 원소·방해·강타","note":"어비스·레이드는 대부분 빙창 — 50.0% (영상 댓글 · 10월 제보도 빙창 우선)","by":""}],"content_sets":[],"combos":[{"old":false,"when":"10월 콘텐츠 무관","combo":"우레 없이 2 · 3 자동 → 4 로 밤의 축복 → 5 로 마나 조절","note":"빙창이 먼저 나가게 · 브레이크가 필요할 때 2번 위주로 연타","by":"저거슨"},{"old":true,"when":"09.07 기본","combo":"4 → 1 → 3 → 2 → 5","note":"","by":""}],"stat_goal":[],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"종말","v":91.7,"d":10.9,"new":false},{"r":"우레","v":90.2,"d":-0.3,"new":false},{"r":"빙창","v":70.4,"d":14.1,"new":false}],"방어구":[{"r":"봉인술사","v":81.4,"d":-3.6,"new":false},{"r":"금 간 봉인","v":60.1,"d":-7.9,"new":false},{"r":"무한한 탐욕","v":53.5,"d":-12.1,"new":false},{"r":"오팔 성배","v":31.4,"d":-3.0,"new":false},{"r":"용 사냥꾼","v":28.3,"d":1.8,"new":false}],"무기":[{"r":"계시","v":49,"d":-16,"new":false},{"r":"죽음","v":22.6,"d":9.0,"new":false}],"엠블럼":[{"r":"영원한 밤","v":46.6,"d":-8.5,"new":false},{"r":"위대함","v":26.9,"d":1.3,"new":false}]},"line":"종말 · 우레 · 빙창 — 굳힘 (3·4위 차이 44.8%p)"},"card_digest":{"combo":"11월 콘텐츠 무관: 우레 없이 2·3 자동 → 4로 밤의 축복 → 5로 마나 조절","content":"운석·우레·서리가시 개조 123(사냥터) / 운석·우레·빙창(어비스·레이드)","pet":"확인 중 (시즌2: 시츄·고양이·햄스터)","patch":{"12_17":"볼트 마법 조합 +200% · 다크 메테오에 오버 서지 적용 · 스킬 사용·캐스팅 속도 +10%"}}},"화염술사":{"job":"화염술사","slug":"firemage","role":"딜러","confidence":"높음","tags":["천옷","스킬위력"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":31.3,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"망령 군마","grade":"전설","pct":13.5,"tags":["고대"],"round_available":false},{"rank":3,"name":"죽음","grade":"신화","pct":12.0,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"유령 용","grade":"전설","pct":11.6,"tags":["고대"],"round_available":false},{"rank":5,"name":"환영 까마귀","grade":"전설","pct":6.2,"tags":["고대"],"round_available":false},{"rank":6,"name":"바위 칼날","grade":"전설","pct":5.7,"tags":[],"round_available":true},{"rank":7,"name":"돌비늘 독사","grade":"전설","pct":3.8,"tags":["고대"],"round_available":false},{"rank":8,"name":"부식","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"그림자 거미","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":10,"name":"광채+","grade":"전설","pct":1.9,"tags":["원형"],"round_available":true}],"merged":[{"name":"죽음","grade":"신화","pct":43.3,"tags":[],"entries":2},{"name":"망령 군마","grade":"전설","pct":13.5,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":11.6,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":6.2,"tags":["고대"],"entries":1},{"name":"바위 칼날","grade":"전설","pct":5.7,"tags":[],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":3.8,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"광채+","grade":"전설","pct":1.9,"tags":["원형"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"뼈 인장","grade":"전설","pct":49.2,"tags":[],"round_available":true},{"rank":2,"name":"금 간 봉인","grade":"전설","pct":42.1,"tags":[],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":41.7,"tags":[],"round_available":true},{"rank":4,"name":"용 사냥꾼","grade":"신화","pct":38.7,"tags":[],"round_available":true},{"rank":5,"name":"이면","grade":"전설","pct":19.5,"tags":["고대"],"round_available":false},{"rank":6,"name":"계승자","grade":"전설","pct":17.8,"tags":[],"round_available":true},{"rank":7,"name":"검호","grade":"전설","pct":16.6,"tags":["고대"],"round_available":false},{"rank":8,"name":"여름","grade":"전설","pct":15.6,"tags":["고대"],"round_available":false},{"rank":9,"name":"금지된 계약","grade":"전설","pct":14.3,"tags":["고대"],"round_available":false},{"rank":10,"name":"마지막 겨울","grade":"전설","pct":13.9,"tags":["고대"],"round_available":false}],"merged":[{"name":"뼈 인장","grade":"전설","pct":49.2,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":42.1,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":41.7,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":38.7,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":19.5,"tags":["고대"],"entries":1},{"name":"계승자","grade":"전설","pct":17.8,"tags":[],"entries":1},{"name":"검호","grade":"전설","pct":16.6,"tags":["고대"],"entries":1},{"name":"여름","grade":"전설","pct":15.6,"tags":["고대"],"entries":1},{"name":"금지된 계약","grade":"전설","pct":14.3,"tags":["고대"],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":13.9,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"폭격+","grade":"전설","pct":89.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"청염+","grade":"전설","pct":72.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"불타는 별","grade":"전설","pct":63.2,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"불타는 별","grade":"전설","pct":30.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"잿더미+","grade":"전설","pct":15.2,"tags":["원형"],"round_available":true},{"rank":6,"name":"청염+","grade":"전설","pct":9.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"폭격+","grade":"전설","pct":8.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"분출+","grade":"전설","pct":6.0,"tags":["원형"],"round_available":true},{"rank":9,"name":"발화+","grade":"전설","pct":0.7,"tags":["원형"],"round_available":true},{"rank":10,"name":"불씨+","grade":"전설","pct":0.4,"tags":["원형"],"round_available":true}],"merged":[{"name":"폭격+","grade":"전설","pct":98.3,"tags":["원형"],"entries":2},{"name":"불타는 별","grade":"전설","pct":93.3,"tags":["신규"],"entries":2},{"name":"청염+","grade":"전설","pct":82.7,"tags":["원형"],"entries":2},{"name":"잿더미+","grade":"전설","pct":15.2,"tags":["원형"],"entries":1},{"name":"분출+","grade":"전설","pct":6.0,"tags":["원형"],"entries":1},{"name":"발화+","grade":"전설","pct":0.7,"tags":["원형"],"entries":1},{"name":"불씨+","grade":"전설","pct":0.4,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"영원한 밤","grade":"전설","pct":41.5,"tags":[],"round_available":true},{"rank":2,"name":"위대함","grade":"전설","pct":21.8,"tags":[],"round_available":true},{"rank":3,"name":"해방","grade":"전설","pct":10.0,"tags":[],"round_available":true},{"rank":4,"name":"다섯 번째 계절","grade":"전설","pct":5.6,"tags":["고대"],"round_available":false},{"rank":5,"name":"변덕스러운 각인","grade":"전설","pct":4.3,"tags":["고대"],"round_available":false},{"rank":6,"name":"축복받은 각인","grade":"전설","pct":3.9,"tags":["고대"],"round_available":false},{"rank":7,"name":"과격한 각인","grade":"전설","pct":2.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"흉포한 각인","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"결의에 찬 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":10,"name":"간교한 각인","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false}],"merged":[{"name":"영원한 밤","grade":"전설","pct":41.5,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":21.8,"tags":[],"entries":1},{"name":"해방","grade":"전설","pct":10.0,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":5.6,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":4.3,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":3.9,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":2.9,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.7,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"불타는 별","pct":63.2,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":93.3,"entries":2,"skill":"플래시오버"},"new_s3_skills":[{"name":"온기"},{"name":"별의 용광로"}],"new_s3_skills_desc":"온기는 버닝 소울 중 이동 속도를 올리고, 별의 용광로는 작열을 별의 불길로 강화해 익스플로전에 추가 폭발을 붙입니다(마도 저항 비례).","patch_note":{"12_17":"이그나이트의 치명타 피해 증가가 10%→15%로 오르고, 스파크에 적에게 주는 피해 +10%가 붙었습니다.","12_23":null},"skill_remodel":{"code":"136","text":"개조 136(대안 123),","confidence":"보통","status":"검증"},"engraving":{"text":"원소·강타 > 연타·방해.","confidence":"보통","status":"검증","s2_tags":["원소","연타","강타"],"cheatsheet_1005":[{"name":"폭격 · 분출 · 청염","engrave":"세공 원소·강타 › 연타·방해","mod":"개조 136","note":"채용률 기준 (세 개 모두 97% 이상) · 09.07 세팅"},{"name":"폭격 · 불기둥 · 청염","engrave":"세공 원소 › 강타 › 방해","mod":"개조 123","note":"막보스 기갱용(원브컷) — 4·6에 밤의 축복이 켜져 브레이크 전까지 분출(4)을 안 쓰고 열기를 모으므로 분출 자리를 열풍·불기둥(2)으로 (영상 댓글) · 불기둥 채용률 3% 미만"}]},"stats":{"text":"추가타 4500+ · 브레이크 3000+( 기록용 브레이크 5000+), 강타 몰빵 반론.","confidence":"보통","status":"검증","s2":["스킬위력 4천 후반대","연타강타합 5천대","치명타 9천대 이상","추가타 2천~3천대"],"cheatsheet_1005":["치명타 8000 · 스킬 위력 5000 · 강타 또는 연타 5000 · 추가타 4500+ · 브레이크 3000+ (도시락 이상 음식 기준) — 기록 갱신용은 강타/연타를 내리고 브레이크 5000+","[반론] 반론 추가타를 버리고 강타 강화(뼈 인장·3스 강화)로 — 위 목표의 추가타 4500+와 갈림"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["치강·치연·치추 중 자유 (위대함=치강, 해방=치연, 영원한 밤=치추)"]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["⚠️ 2026-08-24 사용자 확인(시즌2 세팅가이드 이미지 자료): 시즌2 폭격·청염·분출(개조 136) 세팅 기준 '청폭분 사이클' A/B/C/D로 확정 - 이전(2026-08-21)에 mabilife.com 근거로 '운용형(고정 사이클 없음)'으로 정정했던 내용을 이번 자료 확인 후 다시 교체","A: 421 31115 / 3단계 진입 후 113 15 123 5113 13 / 1415 125 1115","B: 113 15 123 5113 13 / 3단계 진입","C: 1415 125 115 / 3단계 진입","D: 6 313 24 31 113 15 평13","운용: 평상시 A→B→C→B→C… 반복, 궁극기 사용 시 D→C→B→C… 반복"],"cheatsheet_combos_1005":[{"when":"10월 수동","combo":"4 스 아끼기 → 브탐에 궁(버닝 채우기) → 3 스 → 1 2 1 2 3 1 2 3 반복","note":"브탐 즈음엔 1·2도 쿨 모아 두기","by":"라사/뽀당이 (정리)"},{"when":"10월 반오토","combo":"어시스트 1 · 2 스 켜고 3 · 4 · 5 끔 → 브탐에 어시 켜고 3 스는 열기 풀일 때","note":"","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"분쇄 강인함 기교 + 순수/조화, 또는 3마력 강타 분쇄.","confidence":"미확인","status":"참고(미확인)"},"alternative":"바칼 영밤 청폭분 + 무경 금봉 뼈인장 용사 고정, 봉술/계승자.","source_url":["https://erinn.kr/runes?job=화염술사","https://mabinogimobile.nipponhashi.com/ko/meta/firemage/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"뼈 인장 고정 · 엠블럼은 펫·각성에 따라 해방/위대함(제보)","skills_1_6":["래피드 파이어","파이어스톰","플레임 캐논","플래시오버","익스플로전","인페르노"],"mods":"136|123","sg":"강타 연타 방해 원소 강타 방해 원소","glance_1005":{"장신구":[["폭격","99.5%"],["청염","99.0%"],["분출","97.7%"]],"방어구":[["뼈 인장","92.3%"],["무너진 경계","75.5%"],["금 간 봉인","69.8%"],["계승자","41.1%"],["첫 번째 서약","39.6%"]],"무기":[["바위 칼날","57.2%"],["광채","20.6%"]],"엠블럼":[["영원한 밤","47.4%"],["위대함","31.5%"]]},"glance_extra_1005":{"무기":["신화 죽음 12.8%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"폭격","pct":"99.5%"},{"name":"청염","pct":"99.0%"},{"name":"분출","pct":"97.7%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"57.2%"},{"name":"광채","pct":"20.6%"},{"name":"죽음","pct":"12.8%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"47.4%"},{"name":"위대함","pct":"31.5%"},{"name":"해방","pct":"17.0%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"39.6%"},{"name":"교차하는 사슬","pct":"34.7%"},{"name":"무너진 경계","pct":"75.5%"},{"name":"금 간 봉인","pct":"69.8%"},{"name":"별바라기","pct":"29.1%"},{"name":"뼈 인장","pct":"92.3%"},{"name":"계승자","pct":"41.1%"},{"name":"용 사냥꾼","pct":"16.5%"}]},"sets":[{"name":"폭격 · 분출 · 청염","mod":"개조 136","sg":"강타 연타 방해 원소","engrave":"세공 원소·강타 › 연타·방해","note":"채용률 기준 (세 개 모두 97% 이상) · 09.07 세팅","by":""},{"name":"폭격 · 불기둥 · 청염","mod":"개조 123","sg":"강타 방해 원소","engrave":"세공 원소 › 강타 › 방해","note":"막보스 기갱용(원브컷) — 4·6에 밤의 축복이 켜져 브레이크 전까지 분출(4)을 안 쓰고 열기를 모으므로 분출 자리를 열풍·불기둥(2)으로 (영상 댓글) · 불기둥 채용률 3% 미만","by":"라사/뽀당이 (정리)"}],"content_sets":[{"ct":"어비스·레이드 범용","we":"무기 광채 · 엠블럼 해방 / 위대함","armor":["계승자","금 간 봉인","무너진 경계","뼈 인장","교차하는 사슬"],"note":"치명타·연타 펫이면 해방 + 레벨업 카드 95 난타/100 연타 각성 + 교차하는 사슬 · 치명타·강타(추가타) 펫이면 위대함 + 95 강격/100 강타 각성 + 첫 번째 서약 · 계승자 자리는 파티에 음유시인이 있으면 무한한 탐욕, 힐러가 있으면 끓는 피 · 무기는 신화 죽음도","by":"익명"}],"combos":[{"old":false,"when":"10월 수동","combo":"4 스 아끼기 → 브탐에 궁(버닝 채우기) → 3 스 → 1 2 1 2 3 1 2 3 반복","note":"브탐 즈음엔 1·2도 쿨 모아 두기","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 반오토","combo":"어시스트 1 · 2 스 켜고 3 · 4 · 5 끔 → 브탐에 어시 켜고 3 스는 열기 풀일 때","note":"","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 버닝 사이클","combo":"4 2 1 → 3 1 1 1 5 → 버닝 3단계 → 1 1 3 → 1 5 → 1 2 (평) 3 → 5 1 1 3 → 1 (평) 3 → 버닝 종료 예고 때 3 → 종료 후 1 4 1 5 → 1 2 5 → 1 1 5 → 버닝 3단계 재진입","note":"","by":""}],"stat_goal":[{"text":"치명타 8000 · 스킬 위력 5000 · 강타 또는 연타 5000 · 추가타 4500+ · 브레이크 3000+ (도시락 이상 음식 기준) — 기록 갱신용은 강타/연타를 내리고 브레이크 5000+","by":["익명"]},{"text":"[반론] 반론 추가타를 버리고 강타 강화(뼈 인장·3스 강화)로 — 위 목표의 추가타 4500+와 갈림","by":["던컨/찬녹차"]}],"tips":[],"vs_reports":[{"text":"방어구 5번째 교차하는 사슬 ↔ 첫 번째 서약: 강타 쪽으로 바뀌어 사슬(연타 강화)보다 서약(강타 강화) — 채용률도 서약 39.6%(5위)","by":["던컨/찬녹차"]},{"text":"엠블럼: \"영원한 밤은 딜 압축이 약해 상위권에서 안 쓴다\"는 제보 — 제보 2건 모두 해방·위대함","by":[]},{"text":"장신구: 정리 제보는 분출 대신 불기둥 — 채용률은 분출 97.7% · 불기둥은 막보스 기갱 원브컷용(영상 댓글)","by":[]}],"diff_note":"엠블럼: \"영원한 밤은 딜 압축이 약해 상위권에서 안 쓴다\"는 제보 — 제보 2건 모두 해방·위대함","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"폭격","v":98.3,"d":-0.4,"new":false},{"r":"불타는 별","v":93.3,"d":24.2,"new":false},{"r":"청염","v":82.7,"d":-8.7,"new":false}],"방어구":[{"r":"뼈 인장","v":50.9,"d":-21.6,"new":false},{"r":"금 간 봉인","v":42.2,"d":-8.1,"new":false},{"r":"무너진 경계","v":42,"d":-10.4,"new":false},{"r":"용 사냥꾼","v":40.9,"d":-4.6,"new":false},{"r":"이면","v":19.5,"d":11.0,"new":false}],"무기":[{"r":"죽음","v":43.3,"d":-5.4,"new":false},{"r":"망령 군마","v":13.5,"d":7.4,"new":false}],"엠블럼":[{"r":"영원한 밤","v":42,"d":-4.5,"new":false},{"r":"위대함","v":21.9,"d":-1.4,"new":false}]},"line":"폭격 · 불타는 별 · 청염 — 굳힘 (3·4위 차이 67.4%p)"},"card_digest":{"combo":"수동 4스 아끼기→브탐에 궁→3스→1-2-1-2-3-1-2-3 반복","content":"폭격·분출·청염 개조 136(채용률 기준) / 폭격·불기둥·청염(막보스)","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"이그나이트 치명타 피해 10→15% · 스파크 피해 +10%"}}},"빙결술사":{"job":"빙결술사","slug":"frostmage","role":"딜러","confidence":"보통","tags":["천옷","스킬위력"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":30.5,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":15.2,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"유령 용","grade":"전설","pct":11.0,"tags":["고대"],"round_available":false},{"rank":4,"name":"망령 군마","grade":"전설","pct":10.4,"tags":["고대"],"round_available":false},{"rank":5,"name":"바위 칼날","grade":"전설","pct":5.6,"tags":[],"round_available":true},{"rank":6,"name":"환영 까마귀","grade":"전설","pct":4.9,"tags":["고대"],"round_available":false},{"rank":7,"name":"그림자 거미","grade":"전설","pct":3.8,"tags":["고대"],"round_available":false},{"rank":8,"name":"핏빛 사냥개","grade":"전설","pct":3.0,"tags":["고대"],"round_available":false},{"rank":9,"name":"돌비늘 독사","grade":"전설","pct":2.9,"tags":["고대"],"round_available":false},{"rank":10,"name":"비틀린 송곳니","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":45.7,"tags":[],"entries":2},{"name":"유령 용","grade":"전설","pct":11.0,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":10.4,"tags":["고대"],"entries":1},{"name":"바위 칼날","grade":"전설","pct":5.6,"tags":[],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":4.9,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":3.8,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":3.0,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":2.9,"tags":["고대"],"entries":1},{"name":"비틀린 송곳니","grade":"전설","pct":2.7,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"위엄","grade":"전설","pct":37.6,"tags":[],"round_available":true},{"rank":2,"name":"칼바람","grade":"전설","pct":36.4,"tags":[],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":32.3,"tags":[],"round_available":true},{"rank":4,"name":"용 사냥꾼","grade":"신화","pct":30.9,"tags":[],"round_available":true},{"rank":5,"name":"금 간 봉인","grade":"전설","pct":23.5,"tags":[],"round_available":true},{"rank":6,"name":"마지막 겨울","grade":"전설","pct":18.0,"tags":["고대"],"round_available":false},{"rank":7,"name":"금지된 계약","grade":"전설","pct":17.1,"tags":["고대"],"round_available":false},{"rank":8,"name":"선봉장","grade":"전설","pct":15.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"서광","grade":"전설","pct":14.0,"tags":[],"round_available":true},{"rank":10,"name":"여름","grade":"전설","pct":13.7,"tags":["고대"],"round_available":false}],"merged":[{"name":"위엄","grade":"전설","pct":37.6,"tags":[],"entries":1},{"name":"칼바람","grade":"전설","pct":36.4,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":32.3,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":30.9,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":23.5,"tags":[],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":18.0,"tags":["고대"],"entries":1},{"name":"금지된 계약","grade":"전설","pct":17.1,"tags":["고대"],"entries":1},{"name":"선봉장","grade":"전설","pct":15.7,"tags":["고대"],"entries":1},{"name":"서광","grade":"전설","pct":14.0,"tags":[],"entries":1},{"name":"여름","grade":"전설","pct":13.7,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"설원+","grade":"전설","pct":88.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"빙하+","grade":"전설","pct":63.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"얼어붙은 바람","grade":"전설","pct":59.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"빙하+","grade":"전설","pct":35.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"북풍+","grade":"전설","pct":31.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"설원+","grade":"전설","pct":6.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"얼어붙은 바람","grade":"전설","pct":5.8,"tags":["신규"],"round_available":false,"dup":true},{"rank":8,"name":"빙검+","grade":"전설","pct":4.4,"tags":["원형"],"round_available":true},{"rank":9,"name":"북풍+","grade":"전설","pct":0.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"오로라+","grade":"전설","pct":0.7,"tags":["원형"],"round_available":true}],"merged":[{"name":"빙하+","grade":"전설","pct":99.1,"tags":["원형"],"entries":2},{"name":"설원+","grade":"전설","pct":95.5,"tags":["원형"],"entries":2},{"name":"얼어붙은 바람","grade":"전설","pct":64.9,"tags":["신규"],"entries":2},{"name":"북풍+","grade":"전설","pct":31.9,"tags":["원형"],"entries":2},{"name":"빙검+","grade":"전설","pct":4.4,"tags":["원형"],"entries":1},{"name":"오로라+","grade":"전설","pct":0.7,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"영원한 밤","grade":"전설","pct":40.9,"tags":[],"round_available":true},{"rank":2,"name":"해방","grade":"전설","pct":11.9,"tags":[],"round_available":true},{"rank":3,"name":"빛바랜 별","grade":"전설","pct":11.8,"tags":[],"round_available":true},{"rank":4,"name":"위대함","grade":"전설","pct":6.4,"tags":[],"round_available":true},{"rank":5,"name":"다섯 번째 계절","grade":"전설","pct":6.2,"tags":["고대"],"round_available":false},{"rank":6,"name":"과격한 각인","grade":"전설","pct":4.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"변덕스러운 각인","grade":"전설","pct":3.1,"tags":["고대"],"round_available":false},{"rank":8,"name":"흉포한 각인","grade":"전설","pct":3.0,"tags":["고대"],"round_available":false},{"rank":9,"name":"축복받은 각인","grade":"전설","pct":2.8,"tags":["고대"],"round_available":false},{"rank":10,"name":"간교한 각인","grade":"전설","pct":2.1,"tags":["고대"],"round_available":false}],"merged":[{"name":"영원한 밤","grade":"전설","pct":40.9,"tags":[],"entries":1},{"name":"해방","grade":"전설","pct":11.9,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":11.8,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":6.4,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":6.2,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":4.3,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":3.1,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":3.0,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.8,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.1,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"얼어붙은 바람","pct":59.1,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":64.9,"entries":2,"skill":"글래시어 커터"},"new_s3_skills":[{"name":"혹한의 저주"},{"name":"별빛 분출"}],"new_s3_skills_desc":"혹한의 저주는 시간이 갈수록 강해지는 둔화 약화 효과를 걸고, 별빛 분출은 프리징 필드 위에서 간헐천을 터뜨립니다(마도 저항 비례).","patch_note":{"12_17":"북풍의 인도자 대미지가 120%, 나머지 스킬이 10% 올랐고, 흩날리는 서리의 피해 증가가 최종 피해량 증가(중첩당 4%)로 바뀌었습니다.","12_23":null},"skill_remodel":{"code":"456","text":"개조 456(대안 145),","confidence":"보통","status":"검증"},"engraving":{"text":"원소 > 소환 > 생존 > 강타.","confidence":"보통","status":"검증","s2_tags":["원소","소환","생존","강타"],"cheatsheet_1005":[{"name":"빙하 · 설원 · 북풍","engrave":"세공 원소 › 소환 › 생존 › 강타","mod":"개조 456","note":"정리 제보 · 09.07 개조와 같음"},{"name":"빙하 · 빙검 · 북풍","engrave":"세공 원소·소환 › 강타·생존","mod":"개조 145","note":"콘텐츠 무관 제보 · 빙검 13.6% 정정 145 개조 장신구는 빙하·빙검·북풍(영상 댓글 — 처음에 채용률 상위 설원으로 잘못 채움)"}]},"stats":{"text":"유행: 치7천 추7천 브7천, 기본: 치8천 추6천 브5천. 스위는 안 챙김.","confidence":"보통","status":"검증","s2":["연타 또는 강타 한쪽 6000 이상","스킬위력 5000","치명타 8000~10000","추가타(남는 스탯)"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~(최대) · 브레이크 5000 — 시즌 스킬 딜 지분이 낮아 스킬 위력을 빼는 추세"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":[]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["운용형(고정 사이클 없음) - 3스(공격력 증가, 15초) 켠 상태 유지하며 1스 빙검 우선, 브레이크(브익) 타이밍 놓치지 않기, 궁극기 쓰기 전 4스 미리 깔아두기","서리 자원을 궁 게이지·쿨감으로 전환, 북풍 6중첩 시 '북풍의 인도자' 발동","참고: '빙빙북' 세팅에서 422111로 시작하는 사례도 있음(정형화된 사이클은 아님)"],"cheatsheet_combos_1005":[{"when":"10월 오토+직접","combo":"자동 사용하되 4 ·2는 쿨마다 직접","note":"콤보 유지 + 칼바람 효과 유지","by":"알리사/아인리터"},{"when":"10월 정리","combo":"4 스 → 평 1 1 1 2 2 → 3 스(밤축) → 궁 → 1 5 1 1 1 1 1","note":"평11122로 패시브 6스택 예열·3스 서리 모으기 → 마지막에 6스택 털기 · 궁과 3스 순서는 바꿔도 됨","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"카브락 매우 어려움 솔플: 광채 영밤 2침 용사 칼바람 서약.","source_url":["https://erinn.kr/runes?job=빙결술사","https://mabinogimobile.nipponhashi.com/ko/meta/frostmage/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"위엄·칼바람·무너진 경계 · 엠블럼은 제보 모두 해방(기갱은 빛바랜 별)","skills_1_6":["크리스탈 엣지","글래시어 커터","아이스 스파이크","프리징 필드","프로즌 오브","앱솔루트 제로"],"mods":"456|145","sg":"강타 원소 생존 소환 강타 원소 생존 소환","glance_1005":{"장신구":[["빙하","99.3%"],["설원","96.7%"],["북풍","88.0%"]],"방어구":[["위엄","74.2%"],["칼바람","71.3%"],["무너진 경계","70.0%"],["금 간 봉인","62.2%"],["서광","56.3%"]],"무기":[["바위 칼날","74.5%"]],"엠블럼":[["영원한 밤","65.9%"]]},"glance_extra_1005":{"무기":["신화 죽음 12.2%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"빙하","pct":"99.3%"},{"name":"설원","pct":"96.7%"},{"name":"북풍","pct":"88.0%"},{"name":"빙검","pct":"13.6%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"74.5%"},{"name":"광채","pct":"7.5%"},{"name":"죽음","pct":"12.2%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"65.9%"},{"name":"해방","pct":"14.8%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"35.5%"},{"name":"무너진 경계","pct":"70.0%"},{"name":"금 간 봉인","pct":"62.2%"},{"name":"위엄","pct":"74.2%"},{"name":"칼바람","pct":"71.3%"},{"name":"서광","pct":"56.3%"},{"name":"용 사냥꾼","pct":"15.1%"}]},"sets":[{"name":"빙하 · 설원 · 북풍","mod":"개조 456","sg":"강타 원소 생존 소환","engrave":"세공 원소 › 소환 › 생존 › 강타","note":"정리 제보 · 09.07 개조와 같음","by":"라사/뽀당이 (정리)"},{"name":"빙하 · 빙검 · 북풍","mod":"개조 145","sg":"강타 원소 생존 소환","engrave":"세공 원소·소환 › 강타·생존","note":"콘텐츠 무관 제보 · 빙검 13.6% 정정 145 개조 장신구는 빙하·빙검·북풍(영상 댓글 — 처음에 채용률 상위 설원으로 잘못 채움)","by":"알리사/아인리터"}],"content_sets":[{"ct":"콘텐츠 무관","we":"무기 바위 칼날 · 엠블럼 해방","armor":["오팔 성배","교차하는 사슬","위엄","칼바람","용 사냥꾼"],"note":"","by":"알리사/아인리터"}],"combos":[{"old":false,"when":"10월 오토+직접","combo":"자동 사용하되 4 ·2는 쿨마다 직접","note":"콤보 유지 + 칼바람 효과 유지","by":"알리사/아인리터"},{"old":false,"when":"10월 정리","combo":"4 스 → 평 1 1 1 2 2 → 3 스(밤축) → 궁 → 1 5 1 1 1 1 1","note":"평11122로 패시브 6스택 예열·3스 서리 모으기 → 마지막에 6스택 털기 · 궁과 3스 순서는 바꿔도 됨","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 기본","combo":"4 4 4 4 반복 → 궁 차면 6","note":"풀오토 중에도 적용 가능 · 콤보 강화 유지 시 피해 +10%(제보)","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~(최대) · 브레이크 5000 — 시즌 스킬 딜 지분이 낮아 스킬 위력을 빼는 추세","by":["라사/뽀당이 (정리)"]}],"tips":[{"text":"스킬이 추가타로 맞으면 검은서리·동결 스택이 2배로 쌓인다는 제보","by":["라사/뽀당이 (정리)"]}],"vs_reports":[{"text":"엠블럼 1위 영원한 밤 65.9% — 제보 2건 모두 해방(기갱은 빛바랜 별)","by":[]}],"diff_note":"엠블럼 1위 영원한 밤 65.9% — 제보 2건 모두 해방(기갱은 빛바랜 별)","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"빙하","v":99.1,"d":0.2,"new":false},{"r":"설원","v":95.5,"d":-0.8,"new":false},{"r":"얼어붙은 바람","v":64.9,"d":6.3,"new":false}],"방어구":[{"r":"위엄","v":37.7,"d":-15.8,"new":false},{"r":"칼바람","v":36.7,"d":-15.2,"new":false},{"r":"무너진 경계","v":32.6,"d":-14.5,"new":false},{"r":"용 사냥꾼","v":31.5,"d":-1.8,"new":false},{"r":"금 간 봉인","v":23.6,"d":-12.7,"new":false}],"무기":[{"r":"죽음","v":45.7,"d":-4.0,"new":false},{"r":"유령 용","v":11,"d":4.3,"new":false}],"엠블럼":[{"r":"영원한 밤","v":41.5,"d":-9.9,"new":false},{"r":"빛바랜 별","v":12,"d":0.3,"new":false}]},"line":"빙하 · 설원 · 얼어붙은 바람 — 굳힘 (3·4위 차이 33.0%p)"},"card_digest":{"combo":"4스→평 1-1-1-2-2→3스(밤축)→궁→1-5-1-1-1-1-1 · 오토+4·2 직접","content":"빙하·설원·북풍 개조 456(정리 제보) / 빙하·빙검·북풍 개조 145","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"북풍의 인도자 +120%·나머지 +10% · 흩날리는 서리 피해 증가 → 최종 피해량(중첩당 4%)"}}},"전격술사":{"job":"전격술사","slug":"lightningmage","role":"딜러","confidence":"높음","tags":["천옷","강타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":40.3,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"계시+","grade":"전설","pct":22.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"죽음","grade":"신화","pct":12.4,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"유령 용","grade":"전설","pct":5.0,"tags":["고대"],"round_available":false},{"rank":5,"name":"타오르는 영광","grade":"전설","pct":3.1,"tags":[],"round_available":true},{"rank":6,"name":"망령 군마","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":7,"name":"환영 까마귀","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":8,"name":"급속 성장","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":9,"name":"계시+","grade":"전설","pct":1.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"돌비늘 독사","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":52.7,"tags":[],"entries":2},{"name":"계시+","grade":"전설","pct":23.5,"tags":["원형"],"entries":2},{"name":"유령 용","grade":"전설","pct":5.0,"tags":["고대"],"entries":1},{"name":"타오르는 영광","grade":"전설","pct":3.1,"tags":[],"entries":1},{"name":"망령 군마","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"급속 성장","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.4,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"금 간 봉인","grade":"전설","pct":65.0,"tags":[],"round_available":true},{"rank":2,"name":"무너진 경계","grade":"전설","pct":55.2,"tags":[],"round_available":true},{"rank":3,"name":"뼈 인장","grade":"전설","pct":48.8,"tags":[],"round_available":true},{"rank":4,"name":"봉인술사","grade":"전설","pct":44.6,"tags":[],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":34.6,"tags":[],"round_available":true},{"rank":6,"name":"바다뱀+","grade":"전설","pct":25.4,"tags":["원형"],"round_available":true},{"rank":7,"name":"계승자","grade":"전설","pct":22.7,"tags":[],"round_available":true},{"rank":8,"name":"오팔 성배","grade":"전설","pct":16.9,"tags":[],"round_available":false},{"rank":9,"name":"첫 번째 서약","grade":"전설","pct":14.4,"tags":[],"round_available":true},{"rank":10,"name":"무한한 탐욕","grade":"전설","pct":13.8,"tags":[],"round_available":true}],"merged":[{"name":"금 간 봉인","grade":"전설","pct":65.0,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":55.2,"tags":[],"entries":1},{"name":"뼈 인장","grade":"전설","pct":48.8,"tags":[],"entries":1},{"name":"봉인술사","grade":"전설","pct":44.6,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":34.6,"tags":[],"entries":1},{"name":"바다뱀+","grade":"전설","pct":25.4,"tags":["원형"],"entries":1},{"name":"계승자","grade":"전설","pct":22.7,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":16.9,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":14.4,"tags":[],"entries":1},{"name":"무한한 탐욕","grade":"전설","pct":13.8,"tags":[],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"폭풍우+","grade":"전설","pct":91.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"섬광+","grade":"전설","pct":90.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"무한한 힘","grade":"전설","pct":60.5,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"무한한 힘","grade":"전설","pct":22.2,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"도관+","grade":"전설","pct":14.4,"tags":["원형"],"round_available":true},{"rank":6,"name":"섬광+","grade":"전설","pct":5.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"폭풍우+","grade":"전설","pct":3.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"천둥+","grade":"전설","pct":2.6,"tags":["원형"],"round_available":true},{"rank":9,"name":"환기+","grade":"전설","pct":2.1,"tags":["원형"],"round_available":true},{"rank":10,"name":"방전+","grade":"전설","pct":1.6,"tags":["원형"],"round_available":true}],"merged":[{"name":"섬광+","grade":"전설","pct":95.3,"tags":["원형"],"entries":2},{"name":"폭풍우+","grade":"전설","pct":94.4,"tags":["원형"],"entries":2},{"name":"무한한 힘","grade":"전설","pct":82.7,"tags":["신규"],"entries":2},{"name":"도관+","grade":"전설","pct":14.4,"tags":["원형"],"entries":1},{"name":"천둥+","grade":"전설","pct":2.6,"tags":["원형"],"entries":1},{"name":"환기+","grade":"전설","pct":2.1,"tags":["원형"],"entries":1},{"name":"방전+","grade":"전설","pct":1.6,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"영원한 밤","grade":"전설","pct":46.8,"tags":[],"round_available":true},{"rank":2,"name":"빛바랜 별","grade":"전설","pct":26.1,"tags":[],"round_available":true},{"rank":3,"name":"위대함","grade":"전설","pct":11.9,"tags":[],"round_available":true},{"rank":4,"name":"다섯 번째 계절","grade":"전설","pct":3.1,"tags":["고대"],"round_available":false},{"rank":5,"name":"변덕스러운 각인","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":6,"name":"과격한 각인","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false},{"rank":7,"name":"결의에 찬 각인","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"축복받은 각인","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"간교한 각인","grade":"전설","pct":1.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"흉포한 각인","grade":"전설","pct":1.0,"tags":["고대"],"round_available":false}],"merged":[{"name":"영원한 밤","grade":"전설","pct":46.8,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":26.1,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":11.9,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.1,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":2.0,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.5,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.1,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.0,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"무한한 힘","pct":60.5,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":82.7,"entries":2,"skill":"갈래 번개"},"new_s3_skills":[{"name":"과전류"},{"name":"번갯불"}],"new_s3_skills_desc":"과전류는 과충전 중 채널링 스킬로 과충전 중첩을 더 쌓고, 번갯불은 차지 스킬의 차지 단계만큼 채널링 스킬에 추가 피해를 붙입니다(마도 저항 비례, 과충전 영향 없음).","patch_note":{"12_17":"밸런스 조정이 없습니다.","12_23":null},"skill_remodel":{"code":"245","text":"개조 245,","confidence":"보통","status":"검증"},"engraving":{"text":"원소 > 강타 > 보조.","confidence":"보통","status":"검증","s2_tags":["원소","강타","보조","방해","보조쿨"],"cheatsheet_1005":[{"name":"섬광 · 폭풍우 · 도관","engrave":"세공 원소 › 강타 › 보조","mod":"개조 245","note":"기본 — 낙뢰(1번)를 안 쓰는 걸 목표로 해서 2·4·5 고정"},{"name":"환기 · 섬광 · 폭풍우","engrave":"","mod":"","note":"예열 없이 바로 딜(어비스 1브컷) · 5번까지 오토로 켤 때 — 폭풍우 대신 천둥·장막도"}]},"stats":{"text":"강타 5000 · 치명 8000.","confidence":"미확인","status":"참고(미확인)","s2":["치명타 8000~10000","추가타 3900 이상","강타 5000","여유 스탯은 브레이크"],"cheatsheet_1005":["강타는 5000까지 — 프록 확률이 오른다"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":[]},"cycle":{"one_liner":"정해진 콤보 대신 19스택 궁극기를 브레이크에 맞춤.","confidence":"보통","status":"검증","s2":["⚠️ 사이클 미정립 상태(작성자 본인이 직접 밝힘, 시즌2 재검증 필요): 5 444 2 3 1로 시작, 불(과충전 트리거) 들어올 때마다 1스, 과충전 끝나기 직전에 불이면 5스","불 들어오고 안 들어오고에 따라 사이클이 크게 바뀌어서 상황 판단(센스) 비중이 큼","과충전 스택 유지가 핵심 자원 관리, 벼락(단일 폭딜)/천둥(스택)/방전(광역) 세팅별로 운용이 다름"],"cheatsheet_combos_1005":[{"when":"10월 시작","combo":"5 (과충전) → 4 4 (폭풍우 즉시) → 2 → 3 (도관 디버프)","note":"2·3을 끊지 않으면 1·4·5 마나 소모 없음·강화 프록, 1·4·5를 끝까지 쓰면 2·3 쿨 회복(시즌 스킬로 30→50%)","by":"익명"},{"when":"10월 궁극기","combo":"19스택 이상이 이상적 · 실전은 15~20스택에서 넉넉하게","note":"과충전 시간이 0.5초 남았을 때 누르면 3스택 궁 · 궁 모션 6~7초 고려","by":"익명"},{"when":"10월 궁 중","combo":"프록 5 풀차징 > 2 최대한 > 3으로 프록 찾기 > 1 · 4","note":"","by":"익명"},{"when":"10월 환기","combo":"궁 게이지 확인(비약) → 2 · 3 풀채널링 → 과충전 풀채널링 12스택 → 궁 → 15스택 딜","note":"과충전은 반드시 풀채널링(3→6→9→12)","by":"익명"},{"when":"10월 반오토","combo":"2 · 3 만 어시스트, 5 · 1 ·4는 직접","note":"일반 사냥터는 어시 끄고 평타 · 폭풍우+4번만 켜기","by":"익명"}]},"artifact":{"text":"치명 추가타 마력3, 분쇄 추가타 강타 마력2, 또는 분쇄 추가타 조화 신속2.","confidence":"미확인","status":"참고(미확인)"},"alternative":"스카스는 숲 길잡이 권장.","source_url":["https://erinn.kr/runes?job=전격술사","https://mabinogimobile.nipponhashi.com/ko/meta/lightningmage/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"섬광·폭풍우·도관, 개조 2·4·5 · 정해진 콤보 대신 19스택 궁극기·프록 고리","skills_1_6":["낙뢰","전자기 폭풍","갈래 번개","플라즈마 망토","과충전","초월"],"mods":"245|","sg":"강타 보조 원소 ","glance_1005":{"장신구":[["섬광","97.2%"],["폭풍우","89.6%"],["도관","89.4%"]],"방어구":[["봉인술사","67.1%"],["금 간 봉인","56.7%"],["무너진 경계","44.6%"],["오팔 성배","39.7%"],["무한한 탐욕","38.8%"]],"무기":[["계시","57.5%"],["타오르는 영광","22.1%"]],"엠블럼":[["영원한 밤","55.9%"],["위대함","26.3%"]]},"glance_extra_1005":{"무기":["신화 죽음 10.6%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"섬광","pct":"97.2%"},{"name":"폭풍우","pct":"89.6%"},{"name":"도관","pct":"89.4%"}],"무기":[{"group":"무기"},{"name":"계시","pct":"57.5%"},{"name":"타오르는 영광","pct":"22.1%"},{"name":"죽음","pct":"10.6%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"55.9%"},{"name":"위대함","pct":"26.3%"},{"name":"빛바랜 별","pct":"15.4%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"32.9%"},{"name":"금 간 봉인","pct":"56.7%"},{"name":"무너진 경계","pct":"44.6%"},{"name":"흐릿한 형상","pct":"31.7%"},{"name":"별바라기","pct":"30.9%"},{"name":"봉인술사","pct":"67.1%"},{"name":"오팔 성배","pct":"39.7%"},{"name":"무한한 탐욕","pct":"38.8%"},{"name":"계승자","pct":"26.7%"},{"name":"용 사냥꾼","pct":"11.8%"}]},"sets":[{"name":"섬광 · 폭풍우 · 도관","mod":"개조 245","sg":"강타 보조 원소","engrave":"세공 원소 › 강타 › 보조","note":"기본 — 낙뢰(1번)를 안 쓰는 걸 목표로 해서 2·4·5 고정","by":"익명"},{"name":"환기 · 섬광 · 폭풍우","mod":"","sg":"","engrave":"","note":"예열 없이 바로 딜(어비스 1브컷) · 5번까지 오토로 켤 때 — 폭풍우 대신 천둥·장막도","by":"익명"}],"content_sets":[],"combos":[{"old":false,"when":"10월 시작","combo":"5 (과충전) → 4 4 (폭풍우 즉시) → 2 → 3 (도관 디버프)","note":"2·3을 끊지 않으면 1·4·5 마나 소모 없음·강화 프록, 1·4·5를 끝까지 쓰면 2·3 쿨 회복(시즌 스킬로 30→50%)","by":"익명"},{"old":false,"when":"10월 궁극기","combo":"19스택 이상이 이상적 · 실전은 15~20스택에서 넉넉하게","note":"과충전 시간이 0.5초 남았을 때 누르면 3스택 궁 · 궁 모션 6~7초 고려","by":"익명"},{"old":false,"when":"10월 궁 중","combo":"프록 5 풀차징 > 2 최대한 > 3으로 프록 찾기 > 1 · 4","note":"","by":"익명"},{"old":false,"when":"10월 환기","combo":"궁 게이지 확인(비약) → 2 · 3 풀채널링 → 과충전 풀채널링 12스택 → 궁 → 15스택 딜","note":"과충전은 반드시 풀채널링(3→6→9→12)","by":"익명"},{"old":false,"when":"10월 반오토","combo":"2 · 3 만 어시스트, 5 · 1 ·4는 직접","note":"일반 사냥터는 어시 끄고 평타 · 폭풍우+4번만 켜기","by":"익명"},{"old":true,"when":"09.07 정형 콤보 없음","combo":"상황 대응형 — 그때그때 맞춰 사용(제보)","note":"고정 사이클 제보 없음","by":""}],"stat_goal":[{"text":"강타는 5000까지 — 프록 확률이 오른다","by":["익명"]}],"tips":[{"text":"밤의 축복은 과충전 10스택 이상에서 스킬을 쓰면 켜진다 — 19스택 궁과 어긋나기 쉬움","by":["익명"]}],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"섬광","v":95.3,"d":0.5,"new":false},{"r":"폭풍우","v":94.4,"d":2.5,"new":false},{"r":"무한한 힘","v":82.7,"d":24.2,"new":false}],"방어구":[{"r":"금 간 봉인","v":65.5,"d":-1.6,"new":false},{"r":"무너진 경계","v":55.6,"d":4.5,"new":false},{"r":"뼈 인장","v":49.5,"d":29.6,"new":false},{"r":"봉인술사","v":44.8,"d":-20.9,"new":false},{"r":"용 사냥꾼","v":35.7,"d":6.6,"new":false}],"무기":[{"r":"죽음","v":52.7,"d":16.3,"new":false},{"r":"계시","v":23.5,"d":-17.4,"new":false}],"엠블럼":[{"r":"영원한 밤","v":47,"d":-8.1,"new":false},{"r":"빛바랜 별","v":26.2,"d":10.0,"new":false}]},"line":"섬광 · 폭풍우 · 무한한 힘 — 굳힘 (3·4위 차이 68.1%p)"},"card_digest":{"combo":"궁 게이지 19스택 이상 목표 · 프록 5 풀차징 > 2 > 3 > 1·4","content":"섬광·폭풍우·도관 개조 245 / 환기·섬광·폭풍우(1브컷)","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"밸런스 조정 없음"}}},"힐러":{"job":"힐러","slug":"healer","role":"서포터","confidence":"높음","tags":["천옷","스킬위력"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":35.3,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":13.9,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"망령 군마","grade":"전설","pct":11.8,"tags":["고대"],"round_available":false},{"rank":4,"name":"바위 칼날","grade":"전설","pct":8.4,"tags":[],"round_available":true},{"rank":5,"name":"유령 용","grade":"전설","pct":5.4,"tags":["고대"],"round_available":false},{"rank":6,"name":"부식","grade":"전설","pct":4.0,"tags":["고대"],"round_available":false},{"rank":7,"name":"급속 성장","grade":"전설","pct":3.7,"tags":["고대"],"round_available":false},{"rank":8,"name":"무거운 일격","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":9,"name":"핏빛 사냥개","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":10,"name":"그림자 거미","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":49.2,"tags":[],"entries":2},{"name":"망령 군마","grade":"전설","pct":11.8,"tags":["고대"],"entries":1},{"name":"바위 칼날","grade":"전설","pct":8.4,"tags":[],"entries":1},{"name":"유령 용","grade":"전설","pct":5.4,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":4.0,"tags":["고대"],"entries":1},{"name":"급속 성장","grade":"전설","pct":3.7,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":1.8,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"긍지","grade":"전설","pct":49.7,"tags":[],"round_available":true},{"rank":2,"name":"교차하는 사슬","grade":"전설","pct":40.3,"tags":[],"round_available":true},{"rank":3,"name":"용 사냥꾼","grade":"신화","pct":33.8,"tags":[],"round_available":true},{"rank":4,"name":"금 간 봉인","grade":"전설","pct":33.5,"tags":[],"round_available":true},{"rank":5,"name":"무너진 경계","grade":"전설","pct":29.8,"tags":[],"round_available":true},{"rank":6,"name":"마지막 겨울","grade":"전설","pct":16.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"여름","grade":"전설","pct":14.1,"tags":["고대"],"round_available":false},{"rank":8,"name":"신성","grade":"전설","pct":13.3,"tags":["고대"],"round_available":false},{"rank":9,"name":"스치는 가을","grade":"전설","pct":12.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"이면","grade":"전설","pct":12.1,"tags":["고대"],"round_available":false}],"merged":[{"name":"긍지","grade":"전설","pct":49.7,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":40.3,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":33.8,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":33.5,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":29.8,"tags":[],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":16.1,"tags":["고대"],"entries":1},{"name":"여름","grade":"전설","pct":14.1,"tags":["고대"],"entries":1},{"name":"신성","grade":"전설","pct":13.3,"tags":["고대"],"entries":1},{"name":"스치는 가을","grade":"전설","pct":12.1,"tags":["고대"],"entries":1},{"name":"이면","grade":"전설","pct":12.1,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"가호+","grade":"전설","pct":67.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"물결+","grade":"전설","pct":66.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"영광","grade":"전설","pct":57.4,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"광륜+","grade":"전설","pct":50.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"가호+","grade":"전설","pct":27.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"물결+","grade":"전설","pct":12.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"고동침+","grade":"전설","pct":5.4,"tags":["원형"],"round_available":true},{"rank":8,"name":"영광","grade":"전설","pct":4.7,"tags":["신규"],"round_available":false,"dup":true},{"rank":9,"name":"광륜+","grade":"전설","pct":1.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"억압+","grade":"전설","pct":0.9,"tags":["원형"],"round_available":true}],"merged":[{"name":"가호+","grade":"전설","pct":94.8,"tags":["원형"],"entries":2},{"name":"물결+","grade":"전설","pct":78.5,"tags":["원형"],"entries":2},{"name":"영광","grade":"전설","pct":62.1,"tags":["신규"],"entries":2},{"name":"광륜+","grade":"전설","pct":52.8,"tags":["원형"],"entries":2},{"name":"고동침+","grade":"전설","pct":5.4,"tags":["원형"],"entries":1},{"name":"억압+","grade":"전설","pct":0.9,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":48.2,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":16.0,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":5.3,"tags":["고대"],"round_available":false},{"rank":4,"name":"과격한 각인","grade":"전설","pct":3.6,"tags":["고대"],"round_available":false},{"rank":5,"name":"간교한 각인","grade":"전설","pct":3.5,"tags":["고대"],"round_available":false},{"rank":6,"name":"결의에 찬 각인","grade":"전설","pct":3.5,"tags":["고대"],"round_available":false},{"rank":7,"name":"축복받은 각인","grade":"전설","pct":3.4,"tags":["고대"],"round_available":false},{"rank":8,"name":"태초","grade":"전설","pct":3.4,"tags":[],"round_available":true},{"rank":9,"name":"흉포한 각인","grade":"전설","pct":3.2,"tags":["고대"],"round_available":false},{"rank":10,"name":"변덕스러운 각인","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":48.2,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":16.0,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":5.3,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.6,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":3.5,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":3.5,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":3.4,"tags":["고대"],"entries":1},{"name":"태초","grade":"전설","pct":3.4,"tags":[],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":3.2,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.6,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"영광","pct":57.4,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":62.1,"entries":2,"skill":"팬텀 페인"},"new_s3_skills":[{"name":"열망"},{"name":"별부름이"}],"new_s3_skills_desc":"열망은 소생 중첩이 최대일 때 일정 시간 줄지 않게 하고, 별부름이는 전투 중 주기적으로 빛무리를 떨어뜨려 아군을 회복하거나 적에게 피해를 줍니다.","patch_note":{"12_17":"루미너스 샤드 대미지가 20%, 밤의 수호물이 50%, 나머지 스킬이 10% 올랐고, 빛의 결정을 주는 스킬에 래디언트 오브와 별부름이 추가됐습니다.","12_23":null},"skill_remodel":{"code":"345","text":"개조 345,","confidence":"높음","status":"검증"},"engraving":{"text":"연보소 > 연보보 > 연보연 > 연보강.","confidence":"높음","status":"검증","s2_tags":["보조","보조쿨","연타","강타","소환"],"cheatsheet_1005":[{"name":"광륜 · 가호 · 물결","engrave":"세공 보조·연타 › 보조쿨·소환","mod":"개조 345","note":"개조는 09.07 세팅(10월 제보에 개조 없음) · 세공은 10월 제보도 같은 쪽 — 보조 쿨감 1~2줄 + 나머지는 보조·연타·소환 피해"},{"name":"가호 · 물결 · 억압","engrave":"","mod":"","note":"나이트메어 드릴 — 평소 가호·물결·광륜에서 광륜 대신 억압"}]},"stats":{"text":"추가타 4,000 · 브레이크 3,000 · 스킬 위력 3,000.","confidence":"미확인","status":"참고(미확인)","s2":["스킬위력 5000(음식+파티효과 포함)","치명타 8000 내외","추가타(소생 40스택 유지)","연타(나머지 값)","참고(다른 세팅가이드): 추가타는 구체적으로 4000 이상 권장"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":[]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["기본: 51433 433 (반복)","5스, 4스는 콜 돌아올 때마다 3스 쓰기 전에 사용","⚠️ 시즌2 재검증 필요 (위 사이클은 이전 세션에 확보된 자료 기준, 시즌2 최신 확인 안 됨)"],"cheatsheet_combos_1005":[{"when":"10월 딜힐러","combo":"1 3 4 3 5","note":"4 → 3 순서로 자주, 5는 폭딜 때만, 쿨이 빌 때 1·2","by":"익명"}]},"artifact":{"text":"평소 순수 기교 연타3 / 나메 순수 기교 분쇄 강타 연타 / 어비스 순수 기교 강인함 분쇄 연타.","confidence":"미확인","status":"참고(미확인)"},"alternative":null,"source_url":["https://erinn.kr/runes?job=힐러","https://mabinogimobile.nipponhashi.com/ko/meta/healer/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"긍지·교차하는 사슬·무너진 경계 고정 · 엠블럼은 침식 3개 이상이면 영원한 밤, 아니면 해방(제보)","skills_1_6":["라이프 링크","팬텀 페인","생명의 고동","프로텍션","서먼 루미너스","윙 오브 엔젤"],"mods":"345","sg":"보조쿨 연타 보조 소환","glance_1005":{"장신구":[["광륜","98.4%"],["가호","96.9%"],["물결","88.8%"]],"방어구":[["긍지","84.1%"],["교차하는 사슬","74.4%"],["금 간 봉인","64.2%"],["무너진 경계","57.4%"],["승전","32.6%"]],"무기":[["바위 칼날","75.6%"]],"엠블럼":[["해방","58.9%"],["영원한 밤","31.6%"]]},"glance_extra_1005":{"무기":["신화 죽음 13.2%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"광륜","pct":"98.4%"},{"name":"가호","pct":"96.9%"},{"name":"물결","pct":"88.8%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"75.6%"},{"name":"죽음","pct":"13.2%"}],"엠블럼":[{"group":"엠블럼"},{"name":"해방","pct":"58.9%"},{"name":"영원한 밤","pct":"31.6%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"74.4%"},{"name":"금 간 봉인","pct":"64.2%"},{"name":"무너진 경계","pct":"57.4%"},{"name":"긍지","pct":"84.1%"},{"name":"승전","pct":"32.6%"},{"name":"용 사냥꾼","pct":"16.9%"}]},"sets":[{"name":"광륜 · 가호 · 물결","mod":"개조 345","sg":"보조쿨 연타 보조 소환","engrave":"세공 보조·연타 › 보조쿨·소환","note":"개조는 09.07 세팅(10월 제보에 개조 없음) · 세공은 10월 제보도 같은 쪽 — 보조 쿨감 1~2줄 + 나머지는 보조·연타·소환 피해","by":""},{"name":"가호 · 물결 · 억압","mod":"","sg":"","engrave":"","note":"나이트메어 드릴 — 평소 가호·물결·광륜에서 광륜 대신 억압","by":"익명"}],"content_sets":[{"ct":"콘텐츠 무관","we":"무기 바위 칼날 · 엠블럼 영원한 밤","armor":["긍지","별바라기","얼음 발톱","무너진 경계","금 간 봉인"],"note":"장신구 가호·광륜·물결 · 서먼 루미너스(각성 트리거)를 브레이크에 맞추기 어려움 — 1브는 되지만 2·3브는 어긋나고 힐링기도 봉인해야 함 → 높은 치명·추가타로 안정 딜·파티 유지 · 추가타가 1회에서 2회까지 늘어 추가타 투자도 방법","by":"메이븐/Deity"},{"ct":"평소","we":"엠블럼 영원한 밤 / 해방","armor":["긍지","교차하는 사슬","끓는 피","무너진 경계","금 간 봉인"],"note":"엠블럼은 침식 룬 3개 이상이면 영원한 밤, 아니면 해방(아래 익명 제보 세팅 공통) · 나이트메어 드릴은 금 간 봉인 대신 아귀","by":"익명"},{"ct":"힐 중심","we":"엠블럼 영원한 밤 / 해방","armor":["긍지","비늘 덮인 현자","교차하는 사슬","무너진 경계","별바라기"],"note":"","by":"익명"},{"ct":"오팔 성배(레이드 룬) 채용","we":"무기 바위 칼날 · 엠블럼 영원한 밤 / 해방","armor":["긍지","오팔 성배","교차하는 사슬","무너진 경계","별바라기"],"note":"","by":"익명"},{"ct":"용 사냥꾼 채용","we":"엠블럼 영원한 밤 / 해방","armor":["긍지","금 간 봉인","무너진 경계","교차하는 사슬","용 사냥꾼"],"note":"","by":"익명"},{"ct":"무형 채용","we":"엠블럼 영원한 밤 / 해방","armor":["긍지","무너진 경계","교차하는 사슬","무형","날 선 적의"],"note":"","by":"익명"}],"combos":[{"old":false,"when":"10월 딜힐러","combo":"1 3 4 3 5","note":"4 → 3 순서로 자주, 5는 폭딜 때만, 쿨이 빌 때 1·2","by":"익명"},{"old":true,"when":"09.07 브레이크","combo":"3 3 4 5 1 3","note":"","by":""},{"old":true,"when":"09.07 기본","combo":"입장 후 1 (링크) 확인 → 4 3 5 → 궁 차면 궁","note":"","by":""},{"old":true,"when":"09.07 기본","combo":"1 (링크) → 3 3 4 5 1 3 / 브레이크 때 치비 → 5 4 1 → 궁","note":"","by":""}],"stat_goal":[],"tips":[{"text":"증폭은 치명타·연타·추가타로 2줄 합이 100을 넘게","by":["익명"]},{"text":"팔라딘 아티팩트: 평소 순수·기교·연타·연타·연타 / 나이트메어 순수·기교·분쇄·강타·연타 / 어비스 순수·기교·강인함·분쇄·연타","by":["익명"]},{"text":"나이트메어 드릴 레벨업 보너스 카드는 난타 대신 강격","by":["익명"]}],"vs_reports":[{"text":"엠블럼은 제보 3건이 갈린다 — 침식 룬 3개 이상이면 영원한 밤, 아니면 해방(익명) · 영원한 밤(메이븐/Deity) · 해방 또는 태초(던컨/금일) — 채용률 해방 58.9 · 영원한 밤 31.6","by":[]},{"text":"영상 댓글: 무기 죽음이면 치확이 모자라 영원한 밤","by":[]}],"diff_note":"엠블럼은 제보 3건이 갈린다 — 침식 룬 3개 이상이면 영원한 밤, 아니면 해방(익명) · 영원한 밤(메이븐/Deity) · 해방 또는 태초(던컨/금일) — 채용률 해방 58.9 · 영원한 밤 31.6","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"가호","v":94.8,"d":1.6,"new":false},{"r":"물결","v":78.5,"d":-4.4,"new":false},{"r":"영광","v":62.1,"d":17.4,"new":false}],"방어구":[{"r":"긍지","v":51,"d":-18.5,"new":false},{"r":"교차하는 사슬","v":40.3,"d":-18.8,"new":false},{"r":"용 사냥꾼","v":34.8,"d":-0.1,"new":false},{"r":"금 간 봉인","v":33.5,"d":-11.4,"new":false},{"r":"무너진 경계","v":30,"d":-19,"new":false}],"무기":[{"r":"죽음","v":49.2,"d":-0.4,"new":false},{"r":"망령 군마","v":11.8,"d":5.5,"new":false}],"엠블럼":[{"r":"해방","v":48.5,"d":-7.6,"new":false},{"r":"영원한 밤","v":16.5,"d":-1.4,"new":false}]},"line":"가호 · 물결 · 영광 — 경합 (3·4위 차이 9.3%p)"},"card_digest":{"combo":"딜힐러 1-3-4-3-5","content":"광륜·가호·물결 개조 345 / 나메 가호·물결·억압","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"루미너스 샤드 +20%·밤의 수호물 +50%·나머지 +10% · 빛의 결정 스킬에 래디언트 오브·별부름 추가"}}},"사제":{"job":"사제","slug":"priest","role":"하이브리드","confidence":"보통","tags":["천옷","강타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":37.7,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":15.8,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"바위 칼날","grade":"전설","pct":9.0,"tags":[],"round_available":true},{"rank":4,"name":"유령 용","grade":"전설","pct":8.9,"tags":["고대"],"round_available":false},{"rank":5,"name":"환영 까마귀","grade":"전설","pct":5.1,"tags":["고대"],"round_available":false},{"rank":6,"name":"망령 군마","grade":"전설","pct":4.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"돌비늘 독사","grade":"전설","pct":2.7,"tags":["고대"],"round_available":false},{"rank":8,"name":"그림자 거미","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"비틀린 송곳니","grade":"전설","pct":2.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"계시+","grade":"전설","pct":1.7,"tags":["원형"],"round_available":true}],"merged":[{"name":"죽음","grade":"신화","pct":53.5,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":9.0,"tags":[],"entries":1},{"name":"유령 용","grade":"전설","pct":8.9,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":5.1,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":4.3,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":2.7,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":2.5,"tags":["고대"],"entries":1},{"name":"비틀린 송곳니","grade":"전설","pct":2.1,"tags":["고대"],"entries":1},{"name":"계시+","grade":"전설","pct":1.7,"tags":["원형"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"뼈 인장","grade":"전설","pct":71.6,"tags":[],"round_available":true},{"rank":2,"name":"긍지","grade":"전설","pct":64.1,"tags":[],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":53.8,"tags":[],"round_available":true},{"rank":4,"name":"칼바람","grade":"전설","pct":44.2,"tags":[],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":25.0,"tags":[],"round_available":true},{"rank":6,"name":"무한한 탐욕","grade":"전설","pct":12.9,"tags":[],"round_available":true},{"rank":7,"name":"이면","grade":"전설","pct":10.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"마지막 겨울","grade":"전설","pct":10.3,"tags":["고대"],"round_available":false},{"rank":9,"name":"오팔 성배","grade":"전설","pct":10.3,"tags":[],"round_available":false},{"rank":10,"name":"금 간 봉인","grade":"전설","pct":10.2,"tags":[],"round_available":true}],"merged":[{"name":"뼈 인장","grade":"전설","pct":71.6,"tags":[],"entries":1},{"name":"긍지","grade":"전설","pct":64.1,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":53.8,"tags":[],"entries":1},{"name":"칼바람","grade":"전설","pct":44.2,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":25.0,"tags":[],"entries":1},{"name":"무한한 탐욕","grade":"전설","pct":12.9,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":10.9,"tags":["고대"],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":10.3,"tags":["고대"],"entries":1},{"name":"오팔 성배","grade":"전설","pct":10.3,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":10.2,"tags":[],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"집행+","grade":"전설","pct":86.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"심판+","grade":"전설","pct":68.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"성전+","grade":"전설","pct":59.0,"tags":["원형"],"round_available":true},{"rank":4,"name":"빛나는 손길","grade":"전설","pct":28.2,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"심판+","grade":"전설","pct":28.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"날개+","grade":"전설","pct":10.3,"tags":["원형"],"round_available":true},{"rank":7,"name":"집행+","grade":"전설","pct":6.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"결속+","grade":"전설","pct":4.5,"tags":["원형"],"round_available":true},{"rank":9,"name":"빛나는 손길","grade":"전설","pct":1.6,"tags":["신규"],"round_available":false,"dup":true},{"rank":10,"name":"축복+","grade":"전설","pct":1.3,"tags":["원형"],"round_available":true}],"merged":[{"name":"심판+","grade":"전설","pct":96.8,"tags":["원형"],"entries":2},{"name":"집행+","grade":"전설","pct":92.3,"tags":["원형"],"entries":2},{"name":"성전+","grade":"전설","pct":59.0,"tags":["원형"],"entries":1},{"name":"빛나는 손길","grade":"전설","pct":29.8,"tags":["신규"],"entries":2},{"name":"날개+","grade":"전설","pct":10.3,"tags":["원형"],"entries":1},{"name":"결속+","grade":"전설","pct":4.5,"tags":["원형"],"entries":1},{"name":"축복+","grade":"전설","pct":1.3,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"위대함","grade":"전설","pct":64.3,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":11.8,"tags":[],"round_available":true},{"rank":3,"name":"과격한 각인","grade":"전설","pct":3.4,"tags":["고대"],"round_available":false},{"rank":4,"name":"다섯 번째 계절","grade":"전설","pct":3.4,"tags":["고대"],"round_available":false},{"rank":5,"name":"축복받은 각인","grade":"전설","pct":3.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"변덕스러운 각인","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":7,"name":"결의에 찬 각인","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":8,"name":"빛바랜 별","grade":"전설","pct":2.2,"tags":[],"round_available":true},{"rank":9,"name":"흉포한 각인","grade":"전설","pct":2.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"간교한 각인","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false}],"merged":[{"name":"위대함","grade":"전설","pct":64.3,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":11.8,"tags":[],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.4,"tags":["고대"],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.4,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":3.0,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":2.2,"tags":[],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":2.1,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.7,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"빛나는 손길","pct":28.2,"rank":4,"grade":"전설","tags":["신규"],"merged_pct":29.8,"entries":2,"skill":"디바인 윙"},"new_s3_skills":[{"name":"감응"},{"name":"이어진 운명"}],"new_s3_skills_desc":"감응은 강타 적중 시 서먼 링커로 연결된 아군의 5번 스킬 재사용 대기 시간을 줄이고, 이어진 운명은 결속을 모아 구원의 빛 사용 시 자신과 연결된 아군의 피해량을 올립니다.","patch_note":{"12_17":"구원의 빛 대미지가 100% 올랐지만 캐스팅 속도 증가를 받지 않게 됐고, 추가 공격이 룬의 궁극기 피해 증가를 받도록 수정됐습니다. 링커 강화는 치유한 아군에게 소생을 부여합니다.","12_23":null},"skill_remodel":{"code":"235","text":"개조 235(대안 135)","confidence":"보통","status":"검증"},"engraving":{"text":"공지 강>보>방 vs 보>방>강 논쟁.","confidence":"보통","status":"검증","s2_tags":["보조","강타","보조쿨","방해"],"cheatsheet_1005":[{"name":"집행 · 성전 · 심판","engrave":"세공 강타 › 보조 › 방해","mod":"개조 235","note":"집행 — 뼈 인장이 있으면 상시, 브레이크 폭딜 고점 · 집행/홀스 바꿔 쓸 때 235가 무난"},{"name":"날개 · 성전 · 심판","engrave":"세공 강타 › 보조 › 방해","mod":"개조 235 / 135","note":"홀스 — 꾸준한 지속딜·오토 최적 · 135는 뼈 인장 없이 결속 룬 홀스"}]},"stats":{"text":"추가타 5,000~6,000 유지, 추추가타는 101% 초과 필요.","confidence":"보통","status":"검증","s2":[],"cheatsheet_1005":["중요도 추가타 > 치명타 > 강타 강화 > 브레이크 > 스킬 위력","추가타 5,000 이상 유지 — 집행 3-5(저지먼트)-3 딜 압축에 5,000~6,000, 홀스도 추가타가 터져야 쿨을 돌려받음 (시즌 1은 룬으로, 시즌 2는 스탯으로)","전설 아바타·펫 있을 때: 치명타 9,000 · 추가타 6,000 · 강타 강화 3,500 · 브레이크 5,000 · 스킬 위력 3,000 (9 : 6 : 3~4 : 5)","없을 때: 브레이크 4,000, 모자라면 추가타·치명타 각 500 낮춤 (8 : 5~6 : 3 : 4)","강타 강화를 5,000까지 안 채우는 이유 — 시즌 스킬 황혼의 불꽃 공격 주기가 5천 1.5초, 3천 2.1초로 차이가 작아 브레이크에 투자"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["치명타+추가타 (연갈색 시추)","치명타+강타 (프릴 노르웨이 숲 고양이)","치명타+브레이크+스킬추가타 (살구색 아기 돼지, 어비스 기록갱신용)"]},"cycle":{"one_liner":"집행 압축: 3-5(저지먼트)-3.","confidence":"미확인","status":"참고(미확인)","s2":["세팅별(시즌2 최신에 가까움, 일부 시즌1 자료 혼재 - 재검증 권장): 빛줄기 413555 225 41355 25(쿨대로) / 홀스&날개 2413544(쿨대로) / 성심날 15 43525(쿨대로 1스, 강타 쿨감시 5스, 3스 쿨시 43) / 결수성 15415325 → 가호 → 415355","5스(딜버프) 꾸준히 사용, 홀리 스피어는 타오르는 빛 패시브로 쿨초 - 강타 판정을 많이 띄우면 즉발 쿨초"],"cheatsheet_combos_1005":[{"when":"10월 집행","combo":"5 → 4 → 1 → 3 이후 자율 · 3 스 쿨 초기화되면 3 스 계속","note":"5(프로텍션 → 2·3 쿨 초기화) · 4(성전 → 스킬 피해 20%) · 1(받는 피해 10%) · 오토도 무방","by":"라사/김류향"},{"when":"10월 홀스","combo":"5 → 4 → 1 → 2 → 3 → 5555…","note":"날개 룬이면 2스가 설치형 — 쿨마다","by":"라사/김류향"}]},"artifact":{"text":"일반 지혜 강인함 분쇄 순수 기교, 보스방 영웅 질풍. 신속은 편의.","confidence":"보통","status":"검증"},"alternative":"레이드 홀스: 광채 무탐 긍지 봉술 무경 오팔.","source_url":["https://erinn.kr/runes?job=사제","https://mabinogimobile.nipponhashi.com/ko/meta/priest/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"집행(고점)·날개(오토) 두 세팅 · 뼈 인장·긍지·칼바람","skills_1_6":["서먼 링커","디바인 윙","켈틱 크로스","생츄어리","홀리 스피어","구원의 빛"],"mods":"235|235135","sg":"강타 보조 방해 강타 보조 방해","glance_1005":{"장신구":[["심판","97.7%"],["집행","94.5%"],["성전","87.7%"]],"방어구":[["뼈 인장","88.8%"],["긍지","81.4%"],["칼바람","77.6%"],["무너진 경계","74.5%"],["무한한 탐욕","36.4%"]],"무기":[["바위 칼날","62.9%"]],"엠블럼":[["위대함","66.7%"],["영원한 밤","26.6%"]]},"glance_extra_1005":{"무기":["신화 죽음 13.9%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"심판","pct":"97.7%"},{"name":"집행","pct":"94.5%"},{"name":"성전","pct":"87.7%"},{"name":"날개","pct":"10.6%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"62.9%"},{"name":"광채","pct":"15.7%"},{"name":"죽음","pct":"13.9%"}],"엠블럼":[{"group":"엠블럼"},{"name":"위대함","pct":"66.7%"},{"name":"영원한 밤","pct":"26.6%"}],"방어구":[{"group":"방어구"},{"name":"무너진 경계","pct":"74.5%"},{"name":"금 간 봉인","pct":"27.2%"},{"name":"뼈 인장","pct":"88.8%"},{"name":"긍지","pct":"81.4%"},{"name":"칼바람","pct":"77.6%"},{"name":"무한한 탐욕","pct":"36.4%"},{"name":"오팔 성배","pct":"27.8%"},{"name":"용 사냥꾼","pct":"12.7%"}]},"sets":[{"name":"집행 · 성전 · 심판","mod":"개조 235","sg":"강타 보조 방해","engrave":"세공 강타 › 보조 › 방해","note":"집행 — 뼈 인장이 있으면 상시, 브레이크 폭딜 고점 · 집행/홀스 바꿔 쓸 때 235가 무난","by":"라사/김류향"},{"name":"날개 · 성전 · 심판","mod":"개조 235 / 135","sg":"강타 보조 방해","engrave":"세공 강타 › 보조 › 방해","note":"홀스 — 꾸준한 지속딜·오토 최적 · 135는 뼈 인장 없이 결속 룬 홀스","by":"라사/김류향"}],"content_sets":[{"ct":"집행","we":"무기 광채 / 바위 칼날","armor":["뼈 인장","칼바람","무너진 경계","긍지","무한한 탐욕"],"note":"정정 5번째는 무한한 탐욕 또는 오팔 성배 — 제보자 결론은 무한한 탐욕 > 오팔 성배(처음 제보는 오팔 성배 고정) · 무한한 탐욕: 3스 불을 보며 손컨하면 고점이 높음 / 오팔 성배: 3스 불을 신경 쓰지 않아도 딜 차이가 작음(편의) — 다만 치명타가 터져야 성능이 나오는데, 사제 고점은 광채 + 금 간 봉인 없는 세팅이라 치명타를 챙기기 어려움 · 무기 바위 칼날 = 오토·오래 싸우는 전투·무난 / 광채+ = 손컨, 상급 치명타 비약을 쓸 때 고점","by":"라사/김류향"}],"combos":[{"old":false,"when":"10월 집행","combo":"5 → 4 → 1 → 3 이후 자율 · 3 스 쿨 초기화되면 3 스 계속","note":"5(프로텍션 → 2·3 쿨 초기화) · 4(성전 → 스킬 피해 20%) · 1(받는 피해 10%) · 오토도 무방","by":"라사/김류향"},{"old":false,"when":"10월 홀스","combo":"5 → 4 → 1 → 2 → 3 → 5555…","note":"날개 룬이면 2스가 설치형 — 쿨마다","by":"라사/김류향"},{"old":true,"when":"09.07 집행 기준","combo":"5 (집행 발동) → 1 → 4 (밤축 발동) → 3 → 2 2 3 → 2 2 3 → 2 2 3","note":"중간에 5(저지먼트) 뜨면 5 사용 후 353 유도","by":""},{"old":true,"when":"09.07 간이","combo":"1 4 5 3 → 이후 오토","note":"","by":""}],"stat_goal":[{"text":"중요도 추가타 > 치명타 > 강타 강화 > 브레이크 > 스킬 위력","by":["라사/김류향"]},{"text":"추가타 5,000 이상 유지 — 집행 3-5(저지먼트)-3 딜 압축에 5,000~6,000, 홀스도 추가타가 터져야 쿨을 돌려받음 (시즌 1은 룬으로, 시즌 2는 스탯으로)","by":[]},{"text":"전설 아바타·펫 있을 때: 치명타 9,000 · 추가타 6,000 · 강타 강화 3,500 · 브레이크 5,000 · 스킬 위력 3,000 (9 : 6 : 3~4 : 5)","by":[]},{"text":"없을 때: 브레이크 4,000, 모자라면 추가타·치명타 각 500 낮춤 (8 : 5~6 : 3 : 4)","by":[]},{"text":"강타 강화를 5,000까지 안 채우는 이유 — 시즌 스킬 황혼의 불꽃 공격 주기가 5천 1.5초, 3천 2.1초로 차이가 작아 브레이크에 투자","by":[]}],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"심판","v":96.8,"d":0.1,"new":false},{"r":"집행","v":92.3,"d":-0.6,"new":false},{"r":"성전","v":59.9,"d":-8.6,"new":false}],"방어구":[{"r":"뼈 인장","v":72.9,"d":-6.9,"new":false},{"r":"긍지","v":64.7,"d":-5.9,"new":false},{"r":"무너진 경계","v":54.5,"d":-7.6,"new":false},{"r":"칼바람","v":44.3,"d":-14.0,"new":false},{"r":"용 사냥꾼","v":25.6,"d":-1.9,"new":false}],"무기":[{"r":"죽음","v":53.5,"d":-0.1,"new":false},{"r":"바위 칼날","v":9.5,"d":-8.5,"new":false}],"엠블럼":[{"r":"위대함","v":65.1,"d":-2.9,"new":false},{"r":"영원한 밤","v":11.9,"d":-3.7,"new":false}]},"line":"심판 · 집행 · 성전 — 굳힘 (3·4위 차이 30.1%p)"},"card_digest":{"combo":"집행 5→4→1→3 이후 자율 · 홀스 5→4→1→2→3→5 반복","content":"집행·성전·심판 개조 235(집행) / 날개·성전·심판(홀스)","pet":"확인 중 (시즌2: 시츄·고양이·돼지)","patch":{"12_17":"구원의 빛 +100%(캐스팅 속도 증가 미적용) · 추가 공격에 궁극기 피해 적용 · 링커 강화가 소생 부여"}}},"수도사":{"job":"수도사","slug":"monk","role":"서포터","confidence":"보통","tags":["천옷","빠른스킬"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":41.8,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":16.3,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"망령 군마","grade":"전설","pct":9.5,"tags":["고대"],"round_available":false},{"rank":4,"name":"바위 칼날","grade":"전설","pct":7.6,"tags":[],"round_available":true},{"rank":5,"name":"유령 용","grade":"전설","pct":4.7,"tags":["고대"],"round_available":false},{"rank":6,"name":"부식","grade":"전설","pct":2.8,"tags":["고대"],"round_available":false},{"rank":7,"name":"환영 까마귀","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false},{"rank":8,"name":"광채+","grade":"전설","pct":2.0,"tags":["원형"],"round_available":true},{"rank":9,"name":"그림자 거미","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false},{"rank":10,"name":"핏빛 사냥개","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":58.1,"tags":[],"entries":2},{"name":"망령 군마","grade":"전설","pct":9.5,"tags":["고대"],"entries":1},{"name":"바위 칼날","grade":"전설","pct":7.6,"tags":[],"entries":1},{"name":"유령 용","grade":"전설","pct":4.7,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":2.8,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":2.5,"tags":["고대"],"entries":1},{"name":"광채+","grade":"전설","pct":2.0,"tags":["원형"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":2.0,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":2.0,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"작열하는 각인","grade":"전설","pct":75.5,"tags":[],"round_available":false},{"rank":2,"name":"긍지","grade":"전설","pct":66.6,"tags":[],"round_available":true},{"rank":3,"name":"열의+","grade":"전설","pct":66.4,"tags":["원형"],"round_available":true},{"rank":4,"name":"금 간 봉인","grade":"전설","pct":44.0,"tags":[],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":25.5,"tags":[],"round_available":true},{"rank":6,"name":"잠든 땅","grade":"전설","pct":16.2,"tags":[],"round_available":true},{"rank":7,"name":"이면","grade":"전설","pct":9.7,"tags":["고대"],"round_available":false},{"rank":8,"name":"마지막 겨울","grade":"전설","pct":8.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"무너진 경계","grade":"전설","pct":8.5,"tags":[],"round_available":true},{"rank":10,"name":"신성","grade":"전설","pct":8.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"작열하는 각인","grade":"전설","pct":75.5,"tags":[],"entries":1},{"name":"긍지","grade":"전설","pct":66.6,"tags":[],"entries":1},{"name":"열의+","grade":"전설","pct":66.4,"tags":["원형"],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":44.0,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":25.5,"tags":[],"entries":1},{"name":"잠든 땅","grade":"전설","pct":16.2,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":9.7,"tags":["고대"],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":8.5,"tags":["고대"],"entries":1},{"name":"무너진 경계","grade":"전설","pct":8.5,"tags":[],"entries":1},{"name":"신성","grade":"전설","pct":8.4,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"등불+","grade":"전설","pct":90.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"인과+","grade":"전설","pct":68.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"염원","grade":"전설","pct":64.9,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"인과+","grade":"전설","pct":30.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"뇌정+","grade":"전설","pct":26.5,"tags":["원형"],"round_available":true},{"rank":6,"name":"염원","grade":"전설","pct":6.3,"tags":["신규"],"round_available":false,"dup":true},{"rank":7,"name":"등불+","grade":"전설","pct":5.1,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"정화+","grade":"전설","pct":2.8,"tags":["원형"],"round_available":true},{"rank":9,"name":"응보+","grade":"전설","pct":0.9,"tags":["원형"],"round_available":true},{"rank":10,"name":"광휘+","grade":"전설","pct":0.6,"tags":["원형"],"round_available":true}],"merged":[{"name":"인과+","grade":"전설","pct":99.1,"tags":["원형"],"entries":2},{"name":"등불+","grade":"전설","pct":95.2,"tags":["원형"],"entries":2},{"name":"염원","grade":"전설","pct":71.2,"tags":["신규"],"entries":2},{"name":"뇌정+","grade":"전설","pct":26.5,"tags":["원형"],"entries":1},{"name":"정화+","grade":"전설","pct":2.8,"tags":["원형"],"entries":1},{"name":"응보+","grade":"전설","pct":0.9,"tags":["원형"],"entries":1},{"name":"광휘+","grade":"전설","pct":0.6,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"백금 천칭","grade":"전설","pct":78.1,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"다섯 번째 계절","grade":"전설","pct":3.1,"tags":["고대"],"round_available":false},{"rank":3,"name":"백금 천칭","grade":"전설","pct":2.2,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"변덕스러운 각인","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":5,"name":"축복받은 각인","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":6,"name":"과격한 각인","grade":"전설","pct":2.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"고결함","grade":"전설","pct":1.6,"tags":[],"round_available":true},{"rank":8,"name":"영원한 밤","grade":"전설","pct":1.5,"tags":[],"round_available":true},{"rank":9,"name":"흉포한 각인","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false},{"rank":10,"name":"간교한 각인","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"백금 천칭","grade":"전설","pct":80.3,"tags":[],"entries":2},{"name":"다섯 번째 계절","grade":"전설","pct":3.1,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":2.1,"tags":["고대"],"entries":1},{"name":"고결함","grade":"전설","pct":1.6,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":1.5,"tags":[],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.5,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.4,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"염원","pct":64.9,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":71.2,"entries":2,"skill":"벽력타"},"new_s3_skills":[{"name":"마음가짐"},{"name":"해방"}],"new_s3_skills_desc":"마음가짐은 보호막이 유지되는 동안 받는 피해를 줄이고 아군 회복 시 신성력을 돌려주며, 해방은 신성력이 일정 수치 이상일 때 신성력 소모 스킬의 피해를 올립니다(마도 저항 비례).","patch_note":{"12_17":"업화의 소모 신성력 비례 피해량 증가가 300%→350%로 올랐습니다.","12_23":null},"skill_remodel":{"code":"123","text":"개조 123,","confidence":"보통","status":"검증"},"engraving":{"text":"보조 > 연타 > 이동(카브락 매우 어려움 연이보15 연방보5).","confidence":"보통","status":"검증","s2_tags":["보조","연타","보조쿨","이동","방해"],"cheatsheet_1005":[{"name":"인과 · 뇌정 · 등불","engrave":"세공 보조 › 연타 › 이동","mod":"개조 123","note":"정리 제보 · 09.07과 같음 · 독 장판 보스는 등불 대신 정화(10.06 방송 확인)"}]},"stats":{"text":"추가타 7000~ · 치명 9000~9500 · 빠스 5000.","confidence":"보통","status":"검증","s2":["치명타 8000~","추가타 3000~4000","연강합 6000~","빠른스킬 5000"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~9500 · 빠른 스킬 5000 · 레벨업 카드 추천 선택(방어·의지·체력) 말고 기교·공격·행운"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":[]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["세팅별(2026년 7월경, 시즌2): 업응광 52 1242 134 / 해뇌정(망각) 54 시작 후 깨달음 위주로 유동 운용(깨달음 안 터지면 123 사용, 1스는 최소 1회 써서 쿨 돌리기)","시즌2 인과+뇌정+등불(삼신기) 세팅 오프닝: 51354121","핵심은 진언(빛·힘·정화·평온) 활성/화신 유지 - 신성력 회복은 등불(300 소모)로"],"cheatsheet_combos_1005":[{"when":"10월 정리","combo":"5 → 4 → 1 → 5 → 1 → 3","note":"5 화신 → 4 진언 → 1 한 번 → 새 5번 평안 → 1 다 털고 깨달음 터진 스킬 우선","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"3가속 1지혜 1연타(분쇄는 적색 2개 필요).","confidence":"미확인","status":"참고(미확인)"},"alternative":null,"source_url":["https://erinn.kr/runes?job=수도사","https://mabinogimobile.nipponhashi.com/ko/meta/monk/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"작열·긍지·열의 · 엠블럼 백금 천칭 · 독 장판 보스는 등불 대신 정화","skills_1_6":["쇄도","벽력타","수호진","치유","화신","신념의 요새"],"mods":"123","sg":"연타 보조 이동","glance_1005":{"장신구":[["인과","98.9%"],["뇌정","97.8%"],["등불","95.9%"]],"방어구":[["작열","87.5%"],["긍지","83.5%"],["열의","83.5%"],["금 간 봉인","68.0%"],["잠든 땅","51.5%"]],"무기":[["바위 칼날","52.0%"],["광채","25.5%"]],"엠블럼":[["백금 천칭","81.5%"]]},"glance_extra_1005":{"무기":["신화 죽음 12.5%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"인과","pct":"98.9%"},{"name":"뇌정","pct":"97.8%"},{"name":"등불","pct":"95.9%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"52.0%"},{"name":"광채","pct":"25.5%"},{"name":"죽음","pct":"12.5%"}],"엠블럼":[{"group":"엠블럼"},{"name":"백금 천칭","pct":"81.5%"},{"name":"영원한 밤","pct":"11.5%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"24.8%"},{"name":"금 간 봉인","pct":"68.0%"},{"name":"작열","pct":"87.5%"},{"name":"긍지","pct":"83.5%"},{"name":"열의","pct":"83.5%"},{"name":"잠든 땅","pct":"51.5%"},{"name":"용 사냥꾼","pct":"11.9%"}]},"sets":[{"name":"인과 · 뇌정 · 등불","mod":"개조 123","sg":"연타 보조 이동","engrave":"세공 보조 › 연타 › 이동","note":"정리 제보 · 09.07과 같음 · 독 장판 보스는 등불 대신 정화(10.06 방송 확인)","by":"라사/뽀당이 (정리)"}],"content_sets":[],"combos":[{"old":false,"when":"10월 정리","combo":"5 → 4 → 1 → 5 → 1 → 3","note":"5 화신 → 4 진언 → 1 한 번 → 새 5번 평안 → 1 다 털고 깨달음 터진 스킬 우선","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 오프닝 → 오토","combo":"5 4 5 1 1 2 → 이후 오토","note":"빠른 스킬 5천 + 열의 + 패시브 공속 15%로 손보다 오토 반응이 빠르다는 제보 · 진언으로 1·2·3이 랜덤이라 고정 순서 불가","by":""},{"old":true,"when":"09.07 수동","combo":"5 4 1 1 2 3 4 반복","note":"수동 팁: 3번 뒤에 1번을 쓰면 타수 +1로 딜 상승(제보)","by":""},{"old":true,"when":"09.07 어시스트","combo":"어시스트 켜고 쿨마다 5 → 1","note":"","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~9500 · 빠른 스킬 5000 · 레벨업 카드 추천 선택(방어·의지·체력) 말고 기교·공격·행운","by":["라사/뽀당이 (정리)"]}],"tips":[],"vs_reports":[{"text":"무기 채용률은 바위 칼날 52% · 광채 25.5% — 정리 제보는 작열 때문에 광채","by":[]},{"text":"방어구 잠든 땅 51.5%는 정리 제보에 없음","by":[]}],"diff_note":"무기 채용률은 바위 칼날 52% · 광채 25.5% — 정리 제보는 작열 때문에 광채","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"인과","v":99.1,"d":0.8,"new":false},{"r":"등불","v":95.2,"d":2.3,"new":false},{"r":"염원","v":71.2,"d":21.1,"new":false}],"방어구":[{"r":"작열","v":76.3,"d":-5.1,"new":false},{"r":"열의","v":67,"d":-12.1,"new":false},{"r":"긍지","v":66.7,"d":-9.4,"new":false},{"r":"금 간 봉인","v":44.2,"d":-13.2,"new":false},{"r":"용 사냥꾼","v":25.9,"d":-4.0,"new":false}],"무기":[{"r":"죽음","v":58.1,"d":-1.1,"new":false},{"r":"망령 군마","v":9.5,"d":5.9,"new":false}],"엠블럼":[{"r":"백금 천칭","v":80.3,"d":-4.4,"new":false},{"r":"다섯 번째 계절","v":3.1,"d":1.7,"new":false}]},"line":"인과 · 등불 · 염원 — 굳힘 (3·4위 차이 44.1%p)"},"card_digest":{"combo":"5→4→1→5→1→3","content":"인과·뇌정·등불 개조 123","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"업화 신성력 비례 피해 300→350%"}}},"암흑술사":{"job":"암흑술사","slug":"darkmage","role":"딜러","confidence":"보통","tags":["천옷","연타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":32.8,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"바위 칼날","grade":"전설","pct":29.8,"tags":[],"round_available":true},{"rank":3,"name":"죽음","grade":"신화","pct":9.3,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"망령 군마","grade":"전설","pct":7.0,"tags":["고대"],"round_available":false},{"rank":5,"name":"유령 용","grade":"전설","pct":4.8,"tags":["고대"],"round_available":false},{"rank":6,"name":"부식","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":7,"name":"그림자 거미","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":8,"name":"핏빛 사냥개","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":9,"name":"무거운 일격","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false},{"rank":10,"name":"환영 까마귀","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":42.1,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":29.8,"tags":[],"entries":1},{"name":"망령 군마","grade":"전설","pct":7.0,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":4.8,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.5,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":1.5,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무너진 경계","grade":"전설","pct":71.6,"tags":[],"round_available":true},{"rank":2,"name":"봉인술사","grade":"전설","pct":63.2,"tags":[],"round_available":true},{"rank":3,"name":"교차하는 사슬","grade":"전설","pct":42.2,"tags":[],"round_available":true},{"rank":4,"name":"용 사냥꾼","grade":"신화","pct":32.7,"tags":[],"round_available":true},{"rank":5,"name":"금 간 봉인","grade":"전설","pct":26.6,"tags":[],"round_available":true},{"rank":6,"name":"첫 번째 서약","grade":"전설","pct":23.5,"tags":[],"round_available":true},{"rank":7,"name":"오팔 성배","grade":"전설","pct":21.5,"tags":[],"round_available":false},{"rank":8,"name":"계승자","grade":"전설","pct":17.0,"tags":[],"round_available":true},{"rank":9,"name":"신성","grade":"전설","pct":9.1,"tags":["고대"],"round_available":false},{"rank":10,"name":"금지된 계약","grade":"전설","pct":8.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"무너진 경계","grade":"전설","pct":71.6,"tags":[],"entries":1},{"name":"봉인술사","grade":"전설","pct":63.2,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":42.2,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":32.7,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":26.6,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":23.5,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":21.5,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":17.0,"tags":[],"entries":1},{"name":"신성","grade":"전설","pct":9.1,"tags":["고대"],"entries":1},{"name":"금지된 계약","grade":"전설","pct":8.4,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"구속+","grade":"전설","pct":90.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"광기+","grade":"전설","pct":80.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"절제+","grade":"전설","pct":63.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"텅 빈 제단","grade":"전설","pct":32.3,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"광기+","grade":"전설","pct":15.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"심연+","grade":"전설","pct":3.5,"tags":["원형"],"round_available":true},{"rank":7,"name":"구속+","grade":"전설","pct":3.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"텅 빈 제단","grade":"전설","pct":1.8,"tags":["신규"],"round_available":false,"dup":true},{"rank":9,"name":"절제+","grade":"전설","pct":1.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"속박+","grade":"전설","pct":1.0,"tags":["원형"],"round_available":true}],"merged":[{"name":"광기+","grade":"전설","pct":96.2,"tags":["원형"],"entries":2},{"name":"구속+","grade":"전설","pct":93.4,"tags":["원형"],"entries":2},{"name":"절제+","grade":"전설","pct":64.8,"tags":["원형"],"entries":2},{"name":"텅 빈 제단","grade":"전설","pct":34.1,"tags":["신규"],"entries":2},{"name":"심연+","grade":"전설","pct":3.5,"tags":["원형"],"entries":1},{"name":"속박+","grade":"전설","pct":1.0,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":66.0,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":13.5,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":3.9,"tags":["고대"],"round_available":false},{"rank":4,"name":"변덕스러운 각인","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":5,"name":"축복받은 각인","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"과격한 각인","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":7,"name":"흉포한 각인","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"결의에 찬 각인","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"백금 천칭","grade":"전설","pct":1.7,"tags":[],"round_available":true},{"rank":10,"name":"빛바랜 별","grade":"전설","pct":1.5,"tags":[],"round_available":true}],"merged":[{"name":"해방","grade":"전설","pct":66.0,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":13.5,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.9,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.0,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"백금 천칭","grade":"전설","pct":1.7,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":1.5,"tags":[],"entries":1}]},"new_s3_accessory_rune":{"name":"텅 빈 제단","pct":32.3,"rank":4,"grade":"전설","tags":["신규"],"merged_pct":34.1,"entries":2,"skill":"어둠의 손아귀"},"new_s3_skills":[{"name":"깨진 언약"},{"name":"밤의 군세"}],"new_s3_skills_desc":"깨진 언약은 빙의가 해제될 때 의식: 파멸의 예언을 1회 쓰게 하고, 밤의 군세는 어둠 사용 시 살아 있는 그림자 무리를 추가로 소환합니다(마도 저항 비례).","patch_note":{"12_17":"파멸의 예언이 주는 최종 피해량이 15%→10%, 캐스팅 속도·스킬 사용 속도가 10%→5%로 내려갔습니다. 검은 창은 구속 룬 적용 시 착취 대상 추가 피해 50%→40%, 빙의 상태 대미지 900%→765%로 하향됐고, 심연 룬의 심연의 창은 900%→1000%로 올랐습니다.","12_23":null},"skill_remodel":{"code":"135","text":"개조 135,","confidence":"보통","status":"검증"},"engraving":{"text":"방해 > 소환 > 보조(패시브 #소환).","confidence":"보통","status":"검증","s2_tags":["소환","방해","연타","보조"],"cheatsheet_1005":[{"name":"절제 · 구속 · 광기","engrave":"세공 방해 › 소환 › 보조","mod":"개조 135","note":"정리 제보 · 3줄은 방해·소환·보조 추천(또는 방해·소환·연타)"}]},"stats":{"text":"드릴: 브6 연5 치9 추5. 컨닝: 추7000~ 치9000~ 연강5000.","confidence":"보통","status":"검증","s2":["치명타 9000","추가타 5000+","연타 5000+"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~(최대) · 연타 강화 5000"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["방해 빙결 노데그(기동성 100%)","에빠래사판다(고유 스킬 밸류 좋음 · 신속 신데그 20초 또는 신속 태그 30초)","진돼지(고유 스킬 최대 초진용, 기갱용)"]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["⚠️ 시즌2 재검증 권장(정확한 시점 불명확): 제나속 43523 또는 43352 시작 → 513 53 42 513 513 42 513 513 42 6 (3스 쿨초기화 정도에 따라 변동)","핵심은 소환수 3마리 유지 + 제물의 낙인·추가타로 3스(제나속) 쿨초를 얼마나 회전시키는지가 후반 딜을 좌우함","시즌2에서 소환 방식이 개편되어 3줄 인정 소환수가 2개로 늘어 세팅 여유가 늘었다는 평가 있음"],"cheatsheet_combos_1005":[{"when":"10월 궁 스타트","combo":"6 → 5 → 5 → 3 → 1 → 3 → 3 , 이후 5 → 3 → 3 → 1 반복 · 중간중간 2 · 4","note":"4스는 쿨이 빌 때만, 쿨 돌면 바로 캔슬","by":"칼릭스/흑동"},{"when":"10월 정리","combo":"4 3 → 1 2 3 4 도는 대로 + 5 돌면 바로(황혼의 시간) → 5 3 1 난사 · 궁: 6 5 5 3 3 1","note":"","by":"라사/뽀당이 (정리)"}]},"artifact":{"text":"궁극 아티팩트가 드릴 26층에 유용.","confidence":"미확인","status":"참고(미확인)"},"alternative":"1침: 광채 해방 아귀 무경 봉술 바뱀 교차.","source_url":["https://erinn.kr/runes?job=암흑술사","https://mabinogimobile.nipponhashi.com/ko/meta/darkmage/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"무너진 경계·봉인술사 고정 · 엠블럼 해방","skills_1_6":["생명력 흡수","어둠의 손아귀","검은 창","뒤틀린 성역","혼돈의 제례","어둠"],"mods":"135","sg":"보조 방해 소환","glance_1005":{"장신구":[["절제","98.4%"],["구속","97.8%"],["광기","95.3%"]],"방어구":[["무너진 경계","93.1%"],["봉인술사","91.7%"],["교차하는 사슬","53.4%"],["오팔 성배","47.0%"],["첫 번째 서약","39.8%"],["계승자","37.3%"]],"무기":[["바위 칼날","79.8%"]],"엠블럼":[["해방","80.3%"]]},"glance_extra_1005":{},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"절제","pct":"98.4%"},{"name":"구속","pct":"97.8%"},{"name":"광기","pct":"95.3%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"79.8%"},{"name":"광채","pct":"5.9%"}],"엠블럼":[{"group":"엠블럼"},{"name":"해방","pct":"80.3%"},{"name":"영원한 밤","pct":"13.7%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"53.4%"},{"name":"첫 번째 서약","pct":"39.8%"},{"name":"무너진 경계","pct":"93.1%"},{"name":"봉인술사","pct":"91.7%"},{"name":"오팔 성배","pct":"47.0%"},{"name":"계승자","pct":"37.3%"},{"name":"바다뱀","pct":"28.7%"},{"name":"용 사냥꾼","pct":"14.6%"}]},"sets":[{"name":"절제 · 구속 · 광기","mod":"개조 135","sg":"보조 방해 소환","engrave":"세공 방해 › 소환 › 보조","note":"정리 제보 · 3줄은 방해·소환·보조 추천(또는 방해·소환·연타)","by":"라사/뽀당이 (정리)"}],"content_sets":[{"ct":"어비스·기갱·레이드 (정리)","we":"무기 바위 칼날 · 엠블럼 해방","armor":["무너진 경계","아귀","교차하는 사슬","봉인술사","바다뱀"],"note":"기갱 무기 억눌린 충동 · 밤축 귀찮으면 빛바랜 별 · 용 사냥꾼 애매 반론 다른 10월 제보(칼릭스/흑동)는 용 사냥꾼+오팔 성배가 베스트","by":"라사/뽀당이 (정리)"}],"combos":[{"old":false,"when":"10월 궁 스타트","combo":"6 → 5 → 5 → 3 → 1 → 3 → 3 , 이후 5 → 3 → 3 → 1 반복 · 중간중간 2 · 4","note":"4스는 쿨이 빌 때만, 쿨 돌면 바로 캔슬","by":"칼릭스/흑동"},{"old":false,"when":"10월 정리","combo":"4 3 → 1 2 3 4 도는 대로 + 5 돌면 바로(황혼의 시간) → 5 3 1 난사 · 궁: 6 5 5 3 3 1","note":"","by":"라사/뽀당이 (정리)"},{"old":true,"when":"09.07 기본","combo":"6 → 5 5 → 3 3 → 1 / 4 3 (빙의 돌입) → 5 → 3 → 1","note":"이후 스킬 돌리면서 광기 확인 · 제보자 수정본 반영","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~(최대) · 연타 강화 5000","by":["라사/뽀당이 (정리)"]}],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"광기","v":96.2,"d":1.2,"new":false},{"r":"구속","v":93.4,"d":-0.6,"new":false},{"r":"절제","v":64.8,"d":-16.5,"new":false}],"방어구":[{"r":"무너진 경계","v":72,"d":-6.5,"new":false},{"r":"봉인술사","v":63.5,"d":-13.9,"new":false},{"r":"교차하는 사슬","v":42.2,"d":-2.3,"new":false},{"r":"용 사냥꾼","v":34.1,"d":0.3,"new":false},{"r":"금 간 봉인","v":26.6,"d":1.6,"new":false}],"무기":[{"r":"죽음","v":42.1,"d":-0.5,"new":false},{"r":"바위 칼날","v":30.3,"d":-5.1,"new":false}],"엠블럼":[{"r":"해방","v":66.4,"d":-7.6,"new":false},{"r":"영원한 밤","v":13.5,"d":1.4,"new":false}]},"line":"광기 · 구속 · 절제 — 굳힘 (3·4위 차이 30.7%p)"},"card_digest":{"combo":"궁 스타트 6→5→5→3→1→3→3, 이후 5→3→3→1 반복 · 중간 2·4","content":"절제·구속·광기 개조 135","pet":"확인 중 (시즌2: 돼지·노데그·판다)","patch":{"12_17":"파멸의 예언 최종 피해 15→10%·캐스팅·스킬 속도 10→5% · 심연의 창 900→1000%"}}},"음유시인":{"job":"음유시인","slug":"bard","role":"서포터","confidence":"높음","tags":["경갑","연타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":24.0,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"대군주+","grade":"전설","pct":19.4,"tags":["원형"],"round_available":true},{"rank":3,"name":"죽음","grade":"신화","pct":9.9,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"망령 군마","grade":"전설","pct":8.1,"tags":["고대"],"round_available":false},{"rank":5,"name":"유령 용","grade":"전설","pct":6.9,"tags":["고대"],"round_available":false},{"rank":6,"name":"환영 까마귀","grade":"전설","pct":4.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"타오르는 영광","grade":"전설","pct":4.1,"tags":[],"round_available":true},{"rank":8,"name":"급속 성장","grade":"전설","pct":3.5,"tags":["고대"],"round_available":false},{"rank":9,"name":"돌비늘 독사","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":10,"name":"무거운 일격","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":33.9,"tags":[],"entries":2},{"name":"대군주+","grade":"전설","pct":19.4,"tags":["원형"],"entries":1},{"name":"망령 군마","grade":"전설","pct":8.1,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":6.9,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":4.3,"tags":["고대"],"entries":1},{"name":"타오르는 영광","grade":"전설","pct":4.1,"tags":[],"entries":1},{"name":"급속 성장","grade":"전설","pct":3.5,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":2.4,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"긍지","grade":"전설","pct":59.1,"tags":[],"round_available":true},{"rank":2,"name":"무너진 경계","grade":"전설","pct":46.1,"tags":[],"round_available":true},{"rank":3,"name":"교차하는 사슬","grade":"전설","pct":31.6,"tags":[],"round_available":true},{"rank":4,"name":"금 간 봉인","grade":"전설","pct":30.3,"tags":[],"round_available":true},{"rank":5,"name":"바다뱀+","grade":"전설","pct":30.2,"tags":["원형"],"round_available":true},{"rank":6,"name":"용 사냥꾼","grade":"신화","pct":23.5,"tags":[],"round_available":true},{"rank":7,"name":"칼바람","grade":"전설","pct":17.4,"tags":[],"round_available":true},{"rank":8,"name":"계승자","grade":"전설","pct":12.2,"tags":[],"round_available":true},{"rank":9,"name":"금지된 계약","grade":"전설","pct":11.9,"tags":["고대"],"round_available":false},{"rank":10,"name":"여름","grade":"전설","pct":10.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"긍지","grade":"전설","pct":59.1,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":46.1,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":31.6,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":30.3,"tags":[],"entries":1},{"name":"바다뱀+","grade":"전설","pct":30.2,"tags":["원형"],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":23.5,"tags":[],"entries":1},{"name":"칼바람","grade":"전설","pct":17.4,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":12.2,"tags":[],"entries":1},{"name":"금지된 계약","grade":"전설","pct":11.9,"tags":["고대"],"entries":1},{"name":"여름","grade":"전설","pct":10.4,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"합주+","grade":"전설","pct":78.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"환희","grade":"전설","pct":67.7,"tags":["신규"],"round_available":false,"dup":true},{"rank":3,"name":"무아+","grade":"전설","pct":55.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"즉흥+","grade":"전설","pct":28.2,"tags":["원형"],"round_available":true},{"rank":5,"name":"환희","grade":"전설","pct":18.7,"tags":["신규"],"round_available":false,"dup":true},{"rank":6,"name":"기만+","grade":"전설","pct":15.2,"tags":["원형"],"round_available":true},{"rank":7,"name":"무아+","grade":"전설","pct":12.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"변주+","grade":"전설","pct":7.1,"tags":["원형"],"round_available":true},{"rank":9,"name":"합주+","grade":"전설","pct":3.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"화음+","grade":"전설","pct":3.4,"tags":["원형"],"round_available":true}],"merged":[{"name":"환희","grade":"전설","pct":86.4,"tags":["신규"],"entries":2},{"name":"합주+","grade":"전설","pct":82.3,"tags":["원형"],"entries":2},{"name":"무아+","grade":"전설","pct":68.4,"tags":["원형"],"entries":2},{"name":"즉흥+","grade":"전설","pct":28.2,"tags":["원형"],"entries":1},{"name":"기만+","grade":"전설","pct":15.2,"tags":["원형"],"entries":1},{"name":"변주+","grade":"전설","pct":7.1,"tags":["원형"],"entries":1},{"name":"화음+","grade":"전설","pct":3.4,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":35.5,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":33.4,"tags":[],"round_available":true},{"rank":3,"name":"위대함","grade":"전설","pct":4.4,"tags":[],"round_available":true},{"rank":4,"name":"과격한 각인","grade":"전설","pct":3.6,"tags":["고대"],"round_available":false},{"rank":5,"name":"결의에 찬 각인","grade":"전설","pct":3.5,"tags":["고대"],"round_available":false},{"rank":6,"name":"다섯 번째 계절","grade":"전설","pct":3.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"빛바랜 별","grade":"전설","pct":2.9,"tags":[],"round_available":true},{"rank":8,"name":"변덕스러운 각인","grade":"전설","pct":2.8,"tags":["고대"],"round_available":false},{"rank":9,"name":"축복받은 각인","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"흉포한 각인","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":35.5,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":33.4,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":4.4,"tags":[],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.6,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":3.5,"tags":["고대"],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.1,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":2.9,"tags":[],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.8,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":2.3,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"환희","pct":67.7,"rank":2,"grade":"전설","tags":["신규"],"merged_pct":86.4,"entries":2,"skill":"멜로디 쇼크"},"new_s3_skills":[{"name":"헐레벌떡"},{"name":"파괴의 교향곡"}],"new_s3_skills_desc":"헐레벌떡은 브레이크당한 뒤 다음 스킬의 사용 속도를 올리고, 파괴의 교향곡은 타격 스킬의 피해량과 스킬 사용 속도를 마도 저항에 비례해 올립니다.","patch_note":{"12_17":"불협화음 대미지가 100% 오르고 채널링이 3초→1초로 줄었지만 재사용 대기 시간은 6초→10초로 늘고 두려움 대상 추가 피해(30%)가 사라졌습니다. 퍼포먼스 +33%(최종 피해 +5% 추가), 배틀 심포니 +75%, 나머지 스킬 +25%. 배틀 심포니의 아군 재사용 대기 시간 감소는 2초씩 5회에서 1초씩 5회로 줄었습니다.","12_23":null},"skill_remodel":{"code":"346","text":"개조 346(또는 345),","confidence":"높음","status":"검증"},"engraving":{"text":"보방강.","confidence":"높음","status":"검증","s2_tags":["방해","연타","보조","강타"],"cheatsheet_1005":[{"name":"무아 · 합주 · 기만","engrave":"세공 방해 › 보조 › 강타·연타","mod":"개조 346","note":"정리 제보 추천 — 대군주로 궁이 빨리 참 · 3줄은 방·보·강과 방·보·연을 1:1로"},{"name":"무아 · 합주 · 변주","engrave":"세공 방해 › 보조 › 강타·연타","mod":"개조 346","note":"대군주 있을 때만 · 사이클이 어려움"},{"name":"무아 · 급습 · 합주","engrave":"","mod":"","note":"나이트메어 드릴 — 상급유탄과 함께, 마도 저항 7200으로 24층 클리어(제보)"}]},"stats":{"text":"드릴 예: 브레이크7800 추타4400 연타5000 치명7800.","confidence":"미확인","status":"참고(미확인)","s2":["치명타 8000 이상","연타 5000~6000","강타(남는 스탯 투자)","참고(다른 세팅가이드): 연강합 8500 기준(연타 5000~6000), 치명타는 8500 이하가 적정, 추가타 2600 내외, 브레이크는 기록갱신 시 다다익선"],"cheatsheet_1005":["추가타 7000~ · 치명타 9000~(최대) · 연타 강화 5000"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["치명·연타·스킬 피해 펫 추천"]},"cycle":{"one_liner":"1분마다 궁, 브익 때 치비 궁무아.","confidence":"미확인","status":"참고(미확인)","s2":["⚠️ 시즌2 재검증 필요(자료 시점 혼재): 급습 24231(파랑) 또는 24213(빨강 도박) / 재치 2423513(파티 피통 보고 5→4 힐)","파란 악상(공버프)/초록 악상(힐) 관리, 브레이크 시 멜로디쇼크→승리의 세레모니(공+10%), 궁(공+30%+슈퍼아머)가 핵심"],"cheatsheet_combos_1005":[{"when":"10월 합무기","combo":"2 ( 5 ) 4 → 3 1 4 ( 5 )","note":"두 덩이를 순서대로 · 5는 있으면","by":"라사/뽀당이 (정리)"},{"when":"10월 합무변","combo":"2 4 5 → 3 1 4 이후 상황 따라","note":"","by":"라사/뽀당이 (정리)"},{"when":"10월 드릴","combo":"2 4 5 3 1 4 또는 3 1 4 2 4 5","note":"합주 뒤 남은 쿨 보고 돌리기","by":"익명"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"궁 6초 예능 세팅(S3 대비 실험).","source_url":["https://erinn.kr/runes?job=음유시인","https://mabinogimobile.nipponhashi.com/ko/meta/bard/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"무아·합주+기만 · 긍지·바다뱀 · 엠블럼은 해방/빛바랜 별(제보)","skills_1_6":["스트링 샷","멜로디 쇼크","트리플 스트로크","바즈 테일","죽은 척 하기","배틀 심포니"],"mods":"346|346|","sg":"강타 연타 보조 방해 강타 연타 보조 방해 ","glance_1005":{"장신구":[["무아","97.4%"],["합주","97.0%"],["변주","48.2%"]],"방어구":[["긍지","77.0%"],["바다뱀","66.7%"],["무너진 경계","56.5%"],["금 간 봉인","53.0%"],["교차하는 사슬","45.9%"]],"무기":[["대군주","62.7%"],["타오르는 영광","21.7%"]],"엠블럼":[["영원한 밤","43.9%"],["해방","38.9%"]]},"glance_extra_1005":{},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"무아","pct":"97.4%"},{"name":"합주","pct":"97.0%"},{"name":"변주","pct":"48.2%"},{"name":"기만","pct":"32.8%"}],"무기":[{"group":"무기"},{"name":"대군주","pct":"62.7%"},{"name":"타오르는 영광","pct":"21.7%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"43.9%"},{"name":"해방","pct":"38.9%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"45.9%"},{"name":"첫 번째 서약","pct":"22.1%"},{"name":"무너진 경계","pct":"56.5%"},{"name":"금 간 봉인","pct":"53.0%"},{"name":"잿빛 장막","pct":"25.9%"},{"name":"긍지","pct":"77.0%"},{"name":"바다뱀","pct":"66.7%"},{"name":"계승자","pct":"21.6%"},{"name":"용 사냥꾼","pct":"12.9%"}]},"sets":[{"name":"무아 · 합주 · 기만","mod":"개조 346","sg":"강타 연타 보조 방해","engrave":"세공 방해 › 보조 › 강타·연타","note":"정리 제보 추천 — 대군주로 궁이 빨리 참 · 3줄은 방·보·강과 방·보·연을 1:1로","by":"라사/뽀당이 (정리)"},{"name":"무아 · 합주 · 변주","mod":"개조 346","sg":"강타 연타 보조 방해","engrave":"세공 방해 › 보조 › 강타·연타","note":"대군주 있을 때만 · 사이클이 어려움","by":"라사/뽀당이 (정리)"},{"name":"무아 · 급습 · 합주","mod":"","sg":"","engrave":"","note":"나이트메어 드릴 — 상급유탄과 함께, 마도 저항 7200으로 24층 클리어(제보)","by":"익명"}],"content_sets":[{"ct":"어비스·기갱·레이드 (정리)","we":"무기 대군주 · 엠블럼 해방","armor":["금 간 봉인","무너진 경계","교차하는 사슬","긍지","바다뱀"],"note":"파티를 믿으면 대군주, 안 믿으면 타오르는 영광 · 어비스·밤축 귀찮으면 빛바랜 별 · 대체 계승자","by":"라사/뽀당이 (정리)"}],"combos":[{"old":false,"when":"10월 합무기","combo":"2 ( 5 ) 4 → 3 1 4 ( 5 )","note":"두 덩이를 순서대로 · 5는 있으면","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 합무변","combo":"2 4 5 → 3 1 4 이후 상황 따라","note":"","by":"라사/뽀당이 (정리)"},{"old":false,"when":"10월 드릴","combo":"2 4 5 3 1 4 또는 3 1 4 2 4 5","note":"합주 뒤 남은 쿨 보고 돌리기","by":"익명"},{"old":true,"when":"09.07 기본","combo":"2 4 (캔슬) → 3 1 4 2 5 4 → 5 5 4 (캔슬) → 3 1 2 4","note":"","by":""}],"stat_goal":[{"text":"추가타 7000~ · 치명타 9000~(최대) · 연타 강화 5000","by":["라사/뽀당이 (정리)"]}],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"환희","v":86.4,"d":29.6,"new":false},{"r":"합주","v":82.3,"d":-6.8,"new":false},{"r":"무아","v":68.4,"d":-13.0,"new":false}],"방어구":[{"r":"긍지","v":59.9,"d":-14.1,"new":false},{"r":"무너진 경계","v":46.3,"d":-8.0,"new":false},{"r":"교차하는 사슬","v":31.6,"d":-9.1,"new":false},{"r":"금 간 봉인","v":30.3,"d":-14.3,"new":false},{"r":"바다뱀","v":30.3,"d":-22.1,"new":false}],"무기":[{"r":"죽음","v":33.9,"d":7.8,"new":false},{"r":"대군주","v":21.1,"d":-16.3,"new":false}],"엠블럼":[{"r":"해방","v":35.9,"d":1.7,"new":false},{"r":"영원한 밤","v":33.9,"d":-8.1,"new":false}]},"line":"환희 · 합주 · 무아 — 굳힘 (3·4위 차이 39.6%p)"},"card_digest":{"combo":"합무기 2(5)4→3-1-4(5) · 합무변 2-4-5→3-1-4","content":"무아·합주·기만 개조 346 / 무아·합주·변주(대군주 있을 때)","pet":"확인 중 (시즌3 자료 없음)","patch":{"12_17":"불협화음 +100%(채널링 3→1초·쿨 6→10초·두려움 추가 피해 삭제) · 퍼포먼스 +33%, 배틀 심포니 +75%, 나머지 +25%"}}},"댄서":{"job":"댄서","slug":"dancer","role":"딜러","confidence":"보통","tags":["경갑","연타강화"],"weapon":{"top":[{"rank":1,"name":"바위 칼날","grade":"전설","pct":39.9,"tags":[],"round_available":true},{"rank":2,"name":"죽음","grade":"신화","pct":20.6,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"망령 군마","grade":"전설","pct":7.6,"tags":["고대"],"round_available":false},{"rank":4,"name":"죽음","grade":"신화","pct":6.1,"tags":[],"round_available":true,"dup":true},{"rank":5,"name":"부식","grade":"전설","pct":5.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"유령 용","grade":"전설","pct":4.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"환영 까마귀","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":8,"name":"그림자 거미","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":9,"name":"무거운 일격","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":10,"name":"핏빛 사냥개","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"바위 칼날","grade":"전설","pct":39.9,"tags":[],"entries":1},{"name":"죽음","grade":"신화","pct":26.7,"tags":[],"entries":2},{"name":"망령 군마","grade":"전설","pct":7.6,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":5.0,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":4.3,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":1.4,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"공허","grade":"전설","pct":73.5,"tags":[],"round_available":true},{"rank":2,"name":"계승자","grade":"전설","pct":49.4,"tags":[],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":44.9,"tags":[],"round_available":true},{"rank":4,"name":"교차하는 사슬","grade":"전설","pct":38.6,"tags":[],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":32.0,"tags":[],"round_available":true},{"rank":6,"name":"오팔 성배","grade":"전설","pct":31.5,"tags":[],"round_available":false},{"rank":7,"name":"금 간 봉인","grade":"전설","pct":22.6,"tags":[],"round_available":true},{"rank":8,"name":"첫 번째 서약","grade":"전설","pct":18.4,"tags":[],"round_available":true},{"rank":9,"name":"숲 길잡이","grade":"전설","pct":10.3,"tags":[],"round_available":true},{"rank":10,"name":"여름","grade":"전설","pct":8.9,"tags":["고대"],"round_available":false}],"merged":[{"name":"공허","grade":"전설","pct":73.5,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":49.4,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":44.9,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":38.6,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":32.0,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":31.5,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":22.6,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":18.4,"tags":[],"entries":1},{"name":"숲 길잡이","grade":"전설","pct":10.3,"tags":[],"entries":1},{"name":"여름","grade":"전설","pct":8.9,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"전환+","grade":"전설","pct":91.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"발걸음+","grade":"전설","pct":83.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"환호+","grade":"전설","pct":72.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"환호+","grade":"전설","pct":24.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"가벼운 몸놀림","grade":"전설","pct":15.0,"tags":["신규"],"round_available":false,"dup":true},{"rank":6,"name":"전환+","grade":"전설","pct":4.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"발걸음+","grade":"전설","pct":2.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"가벼운 몸놀림","grade":"전설","pct":1.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":9,"name":"갈채+","grade":"전설","pct":0.5,"tags":["원형"],"round_available":true},{"rank":10,"name":"나비+","grade":"전설","pct":0.4,"tags":["원형"],"round_available":true}],"merged":[{"name":"환호+","grade":"전설","pct":97.6,"tags":["원형"],"entries":2},{"name":"전환+","grade":"전설","pct":96.3,"tags":["원형"],"entries":2},{"name":"발걸음+","grade":"전설","pct":85.7,"tags":["원형"],"entries":2},{"name":"가벼운 몸놀림","grade":"전설","pct":16.1,"tags":["신규"],"entries":2},{"name":"갈채+","grade":"전설","pct":0.5,"tags":["원형"],"entries":1},{"name":"나비+","grade":"전설","pct":0.4,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":53.5,"tags":[],"round_available":true},{"rank":2,"name":"초월","grade":"전설","pct":14.4,"tags":[],"round_available":true},{"rank":3,"name":"영원한 밤","grade":"전설","pct":12.1,"tags":[],"round_available":true},{"rank":4,"name":"빛바랜 별","grade":"전설","pct":3.8,"tags":[],"round_available":true},{"rank":5,"name":"다섯 번째 계절","grade":"전설","pct":3.5,"tags":["고대"],"round_available":false},{"rank":6,"name":"변덕스러운 각인","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false},{"rank":7,"name":"과격한 각인","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":8,"name":"결의에 찬 각인","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":9,"name":"축복받은 각인","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false},{"rank":10,"name":"흉포한 각인","grade":"전설","pct":1.5,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":53.5,"tags":[],"entries":1},{"name":"초월","grade":"전설","pct":14.4,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":12.1,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":3.8,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.5,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.0,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.5,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.5,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"가벼운 몸놀림","pct":15.0,"rank":5,"grade":"전설","tags":["신규"],"merged_pct":16.1,"entries":2,"skill":"윈드밀"},"new_s3_skills":[{"name":"은의 날개옷"},{"name":"별바다의 물살"}],"new_s3_skills_desc":"은의 날개옷은 작은 피해를 줄이고 큰 피해에는 보호막을 만들며, 별바다의 물살은 앵콜 사용 시 주변 적을 주기적으로 공격하는 별빛 물고기를 부릅니다(마도 저항 비례).","patch_note":{"12_17":"수치 조정은 없습니다. 템포 설명이 '최종 대미지와 스킬 사용 속도 증가'로 고쳐졌을 뿐 성능은 같습니다.","12_23":null},"skill_remodel":{"code":"35+ 1/6","text":"개조 35+ 1/6,","confidence":"보통","status":"검증"},"engraving":{"text":"이동 > 연타·강타 > 보조. 오토: 이강연 135, 4스 끔.","confidence":"보통","status":"검증","s2_tags":["연타","이동","강타","보조"],"cheatsheet_1005":[{"name":"발걸음 · 전환 · 환호","engrave":"세공 이동 › 연타·강타 › 보조","mod":"개조 35 1/6","note":"세공은 10월 제보(3줄 이동·연타·강타) · 개조는 09.07"}]},"stats":{"text":"확인 중","confidence":null,"status":"확인 중","s2":["치명타 8000 이상","치명타 확보 후 연타 → 추가타 순으로 투자(연타 우선)"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["치마곰/라쿤(치명타+연타)","노르웨이 숲 고양이(치명타+강타)","시츄(치명타+추가타)"]},"cycle":{"one_liner":"드릴: 예열궁 후 템포 색에 맞춰 513/533.","confidence":"미확인","status":"참고(미확인)","s2":["⚠️ 시즌2 재검증 필요(2025년 10월 시즌1 자료): 전갈발 세팅 - 133 513 5(우아우아) / 133 531 5(우아정열) / 314 513 5(정열우아) / 314 531 5(정열정열)","1템포 마지막에 5스를 쓰면 갈채 손해가 나므로, 5스는 1템포 맨 앞으로 당기거나 0템포 중간/끝에서 2타 캔슬로 배치"],"cheatsheet_combos_1005":[{"when":"10월 운영","combo":"색 맞는 스킬 2리듬 + 5 스(애드리브) 1리듬 → 2+2+1 = 1템포","note":"파랑에서 5스, 빨강에서 3스(발걸음) 먼저 · 1·2·4스는 이동·브레이크용 · 앵콜 직전 4스로 멀어지지 않게 · 환호 4번째 터뜨릴 때 쫄몹이 있으면 나비가 퍼짐","by":"익명"}]},"artifact":{"text":"드릴은 궁극 1개 필수.","confidence":"미확인","status":"참고(미확인)"},"alternative":"오토: 죽음 해방 용사 공허 승전 침식 밤축/숲길.","source_url":["https://erinn.kr/runes?job=댄서","https://mabinogimobile.nipponhashi.com/ko/meta/dancer/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"공허·계승자·오팔 성배 · 엠블럼은 오팔 성배 계열에 맞춰 해방/초월 (빛바랜 별은 의견 갈림)","skills_1_6":["내추럴 턴","윈드밀","프론트 스텝","피루엣","애드리브","피날레"],"mods":"3516","sg":"강타 연타 보조 이동","glance_1005":{"장신구":[["전환","98.6%"],["발걸음","98.5%"],["환호","97.9%"]],"방어구":[["공허","71.5%"],["계승자","65.5%"],["오팔 성배","53.8%"],["무너진 경계","51.9%"],["교차하는 사슬","46.6%"]],"무기":[["바위 칼날","77.5%"]],"엠블럼":[["해방","44.5%"],["영원한 밤","27.7%"]]},"glance_extra_1005":{},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"전환","pct":"98.6%"},{"name":"발걸음","pct":"98.5%"},{"name":"환호","pct":"97.9%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"77.5%"},{"name":"광채","pct":"7.8%"}],"엠블럼":[{"group":"엠블럼"},{"name":"해방","pct":"44.5%"},{"name":"영원한 밤","pct":"27.7%"},{"name":"초월","pct":"20.9%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"46.6%"},{"name":"첫 번째 서약","pct":"38.1%"},{"name":"무너진 경계","pct":"51.9%"},{"name":"금 간 봉인","pct":"35.3%"},{"name":"공허","pct":"71.5%"},{"name":"계승자","pct":"65.5%"},{"name":"오팔 성배","pct":"53.8%"},{"name":"숲 길잡이","pct":"21.7%"},{"name":"용 사냥꾼","pct":"14.3%"}]},"sets":[{"name":"발걸음 · 전환 · 환호","mod":"개조 35 1/6","sg":"강타 연타 보조 이동","engrave":"세공 이동 › 연타·강타 › 보조","note":"세공은 10월 제보(3줄 이동·연타·강타) · 개조는 09.07","by":"익명"}],"content_sets":[{"ct":"일반","we":"무기 바위 칼날 · 엠블럼 해방 / 초월 / 빛바랜 별","armor":["공허","오팔 성배","계승자"],"note":"+ 침식 1개(치명·추가·연타 피해) + 밤축 강화 1개 · 엠블럼은 오팔 성배 구성에 맞춰 해방(어둠)·초월(빛)·빛바랜 별(용)","by":"익명"},{"ct":"브레이크 위주 짧은 판(뺑이)","we":"엠블럼 빛바랜 별","armor":[],"note":"반론 영상 댓글: 기갱에서도 빛바랜 별은 안 씀","by":"익명"}],"combos":[{"old":false,"when":"10월 운영","combo":"색 맞는 스킬 2리듬 + 5 스(애드리브) 1리듬 → 2+2+1 = 1템포","note":"파랑에서 5스, 빨강에서 3스(발걸음) 먼저 · 1·2·4스는 이동·브레이크용 · 앵콜 직전 4스로 멀어지지 않게 · 환호 4번째 터뜨릴 때 쫄몹이 있으면 나비가 퍼짐","by":"익명"},{"old":true,"when":"09.07 오토","combo":"2 · 4 스 끄고 오토","note":"","by":""}],"stat_goal":[],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"환호","v":97.6,"d":0.9,"new":false},{"r":"전환","v":96.3,"d":1.4,"new":false},{"r":"발걸음","v":85.7,"d":-1.6,"new":false}],"방어구":[{"r":"공허","v":74.5,"d":-1.6,"new":false},{"r":"계승자","v":49.4,"d":-11.5,"new":false},{"r":"무너진 경계","v":45.2,"d":-7.0,"new":false},{"r":"교차하는 사슬","v":38.6,"d":-6.9,"new":false},{"r":"용 사냥꾼","v":33.1,"d":-0.2,"new":false}],"무기":[{"r":"바위 칼날","v":41.2,"d":-8.1,"new":false},{"r":"죽음","v":26.7,"d":0.1,"new":false}],"엠블럼":[{"r":"해방","v":53.5,"d":-2.0,"new":false},{"r":"초월","v":14.4,"d":-1.5,"new":false}]},"line":"환호 · 전환 · 발걸음 — 굳힘 (3·4위 차이 69.6%p)"},"card_digest":{"combo":"색 맞는 스킬 2리듬 + 5스 1리듬 → 2+2+1 = 1템포","content":"발걸음·전환·환호 개조 35+ 1/6 · 세공 이동·연타·강타","pet":"확인 중 (시즌2: 시츄·고양이·라쿤/치마곰)","patch":{"12_17":"수치 조정 없음 · 템포 설명만 수정(성능 동일)"}}},"악사":{"job":"악사","slug":"musician","role":"딜러","confidence":"높음","tags":["경갑","스킬위력"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":35.6,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"바위 칼날","grade":"전설","pct":26.0,"tags":[],"round_available":true},{"rank":3,"name":"죽음","grade":"신화","pct":11.2,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"유령 용","grade":"전설","pct":6.3,"tags":["고대"],"round_available":false},{"rank":5,"name":"망령 군마","grade":"전설","pct":5.9,"tags":["고대"],"round_available":false},{"rank":6,"name":"환영 까마귀","grade":"전설","pct":2.8,"tags":["고대"],"round_available":false},{"rank":7,"name":"부식","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":8,"name":"돌비늘 독사","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":9,"name":"무거운 일격","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false},{"rank":10,"name":"비틀린 송곳니","grade":"전설","pct":1.2,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":46.8,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":26.0,"tags":[],"entries":1},{"name":"유령 용","grade":"전설","pct":6.3,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":5.9,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":2.8,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.4,"tags":["고대"],"entries":1},{"name":"비틀린 송곳니","grade":"전설","pct":1.2,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무너진 경계","grade":"전설","pct":60.9,"tags":[],"round_available":true},{"rank":2,"name":"금 간 봉인","grade":"전설","pct":56.8,"tags":[],"round_available":true},{"rank":3,"name":"칼바람","grade":"전설","pct":44.5,"tags":[],"round_available":true},{"rank":4,"name":"용 사냥꾼","grade":"신화","pct":43.2,"tags":[],"round_available":true},{"rank":5,"name":"계승자","grade":"전설","pct":36.4,"tags":[],"round_available":true},{"rank":6,"name":"교차하는 사슬","grade":"전설","pct":33.6,"tags":[],"round_available":true},{"rank":7,"name":"뼈 인장","grade":"전설","pct":21.0,"tags":[],"round_available":true},{"rank":8,"name":"이면","grade":"전설","pct":10.6,"tags":["고대"],"round_available":false},{"rank":9,"name":"오팔 성배","grade":"전설","pct":8.6,"tags":[],"round_available":false},{"rank":10,"name":"첫 번째 서약","grade":"전설","pct":8.6,"tags":[],"round_available":true}],"merged":[{"name":"무너진 경계","grade":"전설","pct":60.9,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":56.8,"tags":[],"entries":1},{"name":"칼바람","grade":"전설","pct":44.5,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":43.2,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":36.4,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":33.6,"tags":[],"entries":1},{"name":"뼈 인장","grade":"전설","pct":21.0,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":10.6,"tags":["고대"],"entries":1},{"name":"오팔 성배","grade":"전설","pct":8.6,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":8.6,"tags":[],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"순환+","grade":"전설","pct":81.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"조율+","grade":"전설","pct":78.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"절정","grade":"전설","pct":52.7,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"종장+","grade":"전설","pct":38.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"조율+","grade":"전설","pct":16.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":6,"name":"속주+","grade":"전설","pct":9.9,"tags":["원형"],"round_available":true},{"rank":7,"name":"순환+","grade":"전설","pct":7.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"매혹+","grade":"전설","pct":5.0,"tags":["원형"],"round_available":true},{"rank":9,"name":"절정","grade":"전설","pct":2.5,"tags":["신규"],"round_available":false,"dup":true},{"rank":10,"name":"종장+","grade":"전설","pct":2.5,"tags":["원형"],"round_available":true,"dup":true}],"merged":[{"name":"조율+","grade":"전설","pct":95.2,"tags":["원형"],"entries":2},{"name":"순환+","grade":"전설","pct":89.1,"tags":["원형"],"entries":2},{"name":"절정","grade":"전설","pct":55.2,"tags":["신규"],"entries":2},{"name":"종장+","grade":"전설","pct":41.3,"tags":["원형"],"entries":2},{"name":"속주+","grade":"전설","pct":9.9,"tags":["원형"],"entries":1},{"name":"매혹+","grade":"전설","pct":5.0,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"영원한 밤","grade":"전설","pct":45.6,"tags":[],"round_available":true},{"rank":2,"name":"태초","grade":"전설","pct":24.0,"tags":[],"round_available":true},{"rank":3,"name":"해방","grade":"전설","pct":11.6,"tags":[],"round_available":true},{"rank":4,"name":"초월","grade":"전설","pct":3.8,"tags":[],"round_available":true},{"rank":5,"name":"간교한 각인","grade":"전설","pct":2.4,"tags":["고대"],"round_available":false},{"rank":6,"name":"다섯 번째 계절","grade":"전설","pct":1.8,"tags":["고대"],"round_available":false},{"rank":7,"name":"축복받은 각인","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":8,"name":"변덕스러운 각인","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false},{"rank":9,"name":"과격한 각인","grade":"전설","pct":1.3,"tags":["고대"],"round_available":false},{"rank":10,"name":"빛바랜 별","grade":"전설","pct":1.3,"tags":[],"round_available":true}],"merged":[{"name":"영원한 밤","grade":"전설","pct":45.6,"tags":[],"entries":1},{"name":"태초","grade":"전설","pct":24.0,"tags":[],"entries":1},{"name":"해방","grade":"전설","pct":11.6,"tags":[],"entries":1},{"name":"초월","grade":"전설","pct":3.8,"tags":[],"entries":1},{"name":"간교한 각인","grade":"전설","pct":2.4,"tags":["고대"],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":1.8,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":1.4,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":1.3,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":1.3,"tags":[],"entries":1}]},"new_s3_accessory_rune":{"name":"절정","pct":52.7,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":55.2,"entries":2,"skill":"기교: 클라이맥스"},"new_s3_skills":[{"name":"빛의 무대"},{"name":"거장의 손놀림"}],"new_s3_skills_desc":"빛의 무대는 카덴차 중 받는 피해를 줄이고 크레센도를 주며, 거장의 손놀림은 비브라토가 발동할 때마다 공격력을 올리고(마도 저항 비례) 카덴차의 모든 연주가 비브라토를 발동시키게 합니다.","patch_note":{"12_17":"수치 조정은 없습니다. 흉성 룬의 강화된 3악장: 종언이 뼈 인장 룬의 3번 슬롯 스킬 피해 증가를, 카덴차의 추가 공격이 룬의 궁극기 피해 증가를 받도록 수정됐습니다.","12_23":"별의 소나타 세 악장이 모두 올랐고(1악장 +9%, 2악장 +28%, 3악장 +12%와 강타 태그), 흉성 룬을 끼면 1악장 +57%에 재사용 대기 시간이 15초가 됩니다. 매혹 룬을 낀 세레나데도 +14%입니다."},"skill_remodel":{"code":"345","text":"개조 345(대안 235),","confidence":"보통","status":"검증"},"engraving":{"text":"방해·강타·연타.","confidence":"보통","status":"검증","s2_tags":["방해","강타","연타","보조"],"cheatsheet_1005":[{"name":"조율 · 순환 · 종장","engrave":"세공 방해·강타·연타","mod":"개조 345","note":"현재 1순위 · 개조 345는 10월 제보도 같음 · 세공은 방해·강타·연타와 방해·강타·보조 둘 다 3줄 동급 — 스킬 태그가 전부 방해·강타·연타·보조라 후순위 피해 태그가 없음"},{"name":"조율 · 순환 · 매혹","engrave":"세공 방해·연타·보조","mod":"개조 235","note":"콘텐츠 무관"}]},"stats":{"text":"추가타 6,000 이상, 남는 스탯 추가타 > 연타 강화.","confidence":"미확인","status":"참고(미확인)","s2":["치명타 8000 이상","스킬위력 5000 이상","연강합 5000~6000","추가타 4000~5000","참고(다른 세팅가이드): 빠른스킬위력은 음식 버프 포함 4800 기준"],"cheatsheet_1005":["치명타 8천 후반~9천 초반 · 스킬 위력 4,500~4,800 · 추가타 6,000 이상 — 남는 스탯은 추가타 > 연타 강화 · 펫 시추·치연"]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["치명·스킬 위력 펫 추천 (조순매 세팅)"]},"cycle":{"one_liner":"취합 공략 오프닝 1평435 / 3415, 4스가 밤축.","confidence":"보통","status":"검증","s2":["※ 공통 핵심: 4스 전에 무드를 넘기는 것이 중요","[조속종]\n오프닝\n331435\n반복\n14353(5평)1435","[조순매 - 월식]\n3평1425\n이후\n14351425 반복","[조순매 - 일식]\n평1평2435\n이후\n14251435 반복","※ 무드 상황에 따라 평타를 섞어 사이클 조정","⚠️ 2026-08-27 사용자 제공(\"악사 가이드!! (8.27패치 이후)\" 인포그래픽): 악세서리 조율/순환/종장 세팅 기준 - 오프닝 4315→평5→평5→15 / 그 이후 반복 평평4→평5→35→15 (개조 3 4 5, 박애 스위칭 2 3 5). 위 기존 3개 사이클(조속종/조순매-월식/조순매-일식)과는 별도 자료로 원문 그대로 추가 - 어느 쪽이 최신/우선인지는 확인 안 됨(둘 다 유효할 수 있음)"],"cheatsheet_combos_1005":[{"when":"10월 궁 뒤 압축딜","combo":"6 - 5 6 5 6 5 6 연타로 내려오기 → 4 (밤의 축복) → 3 → 5 → 1 (조율 스택 유지) → 5 → 평 → 5","note":"무드를 높게 유지한 채로 · 조율·크레센도 스택을 지키는 선에서 5스를 최대한 · 궁 뒤 4스 전에 무드가 2/3 이하면 평타나 1스로 채우고 들어감 · 시작 콤보는 아래 제보와 비슷","by":"익명"},{"when":"10월 조율·순환·매혹","combo":"오프닝 3 1 평 → 반복 4 2 5 1 4 3 5 1 / 파랑이 너무 높아졌을 때 5 5 1 4 3 5 1 4 2","note":"","by":"라사/하뉻"},{"when":"10월 반복","combo":"4 3 1 5 → 평 5 평 5 → 1 4 3 5 → 평 5 평 5 → 1 4 3 5 → 평 5 평 5","note":"평타는 모데라토로 넘어가는지 보면서","by":"던컨/에스텔라그리핀"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":null,"source_url":["https://erinn.kr/runes?job=악사","https://mabinogimobile.nipponhashi.com/ko/meta/musician/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"조율·순환·종장 · 용 사냥꾼이 없으면 그 자리에 칼바람(제보) · 엠블럼 영원한 밤","skills_1_6":["연주: 아르페지오","연주: 세레나데","연주: 별의 소나타","기교: 크레센도","기교: 클라이맥스","카덴차"],"mods":"345","sg":"강타 연타 방해","glance_1005":{"장신구":[["조율","95.7%"],["종장","89.2%"],["순환","84.7%"]],"방어구":[["무너진 경계","70.1%"],["칼바람","69.9%"],["금 간 봉인","64.7%"],["교차하는 사슬","49.6%"],["계승자","48.0%"]],"무기":[["바위 칼날","77.7%"]],"엠블럼":[["영원한 밤","62.3%"],["해방","25.7%"]]},"glance_extra_1005":{"무기":["신화 죽음 12.7%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"조율","pct":"95.7%"},{"name":"종장","pct":"89.2%"},{"name":"순환","pct":"84.7%"},{"name":"속주","pct":"13.1%"},{"name":"매혹","pct":"10.2%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"77.7%"},{"name":"광채","pct":"5.0%"},{"name":"죽음","pct":"12.7%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"62.3%"},{"name":"해방","pct":"25.7%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"49.6%"},{"name":"첫 번째 서약","pct":"21.7%"},{"name":"무너진 경계","pct":"70.1%"},{"name":"금 간 봉인","pct":"64.7%"},{"name":"칼바람","pct":"69.9%"},{"name":"계승자","pct":"48.0%"},{"name":"오팔 성배","pct":"30.3%"},{"name":"뼈 인장","pct":"23.6%"},{"name":"용 사냥꾼","pct":"15.3%"}]},"sets":[{"name":"조율 · 순환 · 종장","mod":"개조 345","sg":"강타 연타 방해","engrave":"세공 방해·강타·연타","note":"현재 1순위 · 개조 345는 10월 제보도 같음 · 세공은 방해·강타·연타와 방해·강타·보조 둘 다 3줄 동급 — 스킬 태그가 전부 방해·강타·연타·보조라 후순위 피해 태그가 없음","by":"던컨/에스텔라그리핀 · 익명"},{"name":"조율 · 순환 · 매혹","mod":"개조 235","sg":"방해 연타 보조","engrave":"세공 방해·연타·보조","note":"콘텐츠 무관","by":"라사/하뉻"}],"content_sets":[{"ct":"콘텐츠 무관","we":"무기 바위 칼날 · 엠블럼 영원한 밤","armor":["용 사냥꾼","무너진 경계","오팔 성배","첫 번째 서약","계승자"],"note":"","by":"던컨/에스텔라그리핀"},{"ct":"용 사냥꾼이 없을 때","we":"무기 바위 칼날 · 엠블럼 영원한 밤 (기갱은 해방 )","armor":["계승자","첫 번째 서약","오팔 성배","칼바람","무너진 경계"],"note":"위 세팅에서 용 사냥꾼 자리만 칼바람으로","by":"익명"}],"combos":[{"old":false,"when":"10월 궁 뒤 압축딜","combo":"6 - 5 6 5 6 5 6 연타로 내려오기 → 4 (밤의 축복) → 3 → 5 → 1 (조율 스택 유지) → 5 → 평 → 5","note":"무드를 높게 유지한 채로 · 조율·크레센도 스택을 지키는 선에서 5스를 최대한 · 궁 뒤 4스 전에 무드가 2/3 이하면 평타나 1스로 채우고 들어감 · 시작 콤보는 아래 제보와 비슷","by":"익명"},{"old":false,"when":"10월 조율·순환·매혹","combo":"오프닝 3 1 평 → 반복 4 2 5 1 4 3 5 1 / 파랑이 너무 높아졌을 때 5 5 1 4 3 5 1 4 2","note":"","by":"라사/하뉻"},{"old":false,"when":"10월 반복","combo":"4 3 1 5 → 평 5 평 5 → 1 4 3 5 → 평 5 평 5 → 1 4 3 5 → 평 5 평 5","note":"평타는 모데라토로 넘어가는지 보면서","by":"던컨/에스텔라그리핀"},{"old":true,"when":"09.07 조율·순환·종장 기준","combo":"오프닝 4 3 1 5 → 2 5 → 4 1 5 5 → 4 3 5 → 1 4 5 2 5 / 반복 1 4 5 2 5 → 1 4 3 5","note":"크레센도 50스택·조율 8스택 유지 우선, 무드 조절 사이에 평타 또는 2스킬(1회) · 무드에 따라 조절 · 스킬 대격변 이후 5스킬 2회 사용으로 바뀌어 기존 사이클과 다름 · 구형 조율·순환·매혹 세팅은 오토 운용 제보","by":""}],"stat_goal":[{"text":"치명타 8천 후반~9천 초반 · 스킬 위력 4,500~4,800 · 추가타 6,000 이상 — 남는 스탯은 추가타 > 연타 강화 · 펫 시추·치연","by":["익명"]}],"tips":[],"vs_reports":[],"diff_note":null,"need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"조율","v":95.2,"d":3.1,"new":false},{"r":"순환","v":89.1,"d":5.7,"new":false},{"r":"절정","v":55.2,"d":26.4,"new":false}],"방어구":[{"r":"무너진 경계","v":61.2,"d":-9.5,"new":false},{"r":"금 간 봉인","v":56.9,"d":-5.4,"new":false},{"r":"용 사냥꾼","v":45.3,"d":7.1,"new":false},{"r":"칼바람","v":44.6,"d":-21.8,"new":false},{"r":"계승자","v":36.4,"d":-7.0,"new":false}],"무기":[{"r":"죽음","v":46.8,"d":4.9,"new":false},{"r":"바위 칼날","v":26.4,"d":-13.5,"new":false}],"엠블럼":[{"r":"영원한 밤","v":45.7,"d":-17.6,"new":false},{"r":"태초","v":24,"d":22,"new":false}]},"line":"조율 · 순환 · 절정 — 경합 (3·4위 차이 13.9%p)"},"card_digest":{"combo":"4-3-1-5 → 평5평5 → 1-4-3-5 반복 · 궁 뒤 6-5 반복→4→3→5→1→5","content":"조율·순환·종장 개조 345 · 용 사냥꾼 없으면 칼바람(제보)","pet":"시추·치연 (컨닝 10.05)","patch":{"12_23":"소나타 1·2·3악장 +9%/+28%/+12%(강타 태그), 흉성 1악장 +57%·쿨 15초, 매혹 세레나데 +14%","12_17":"흉성 3악장 종언·카덴차 추가타 → 뼈 인장/궁극기 피해 증가 적용"}}},"도적":{"job":"도적","slug":"rogue","role":"딜러","confidence":"높음","tags":["경갑","연타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":31.9,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"바위 칼날","grade":"전설","pct":27.4,"tags":[],"round_available":true},{"rank":3,"name":"죽음","grade":"신화","pct":7.8,"tags":[],"round_available":true,"dup":true},{"rank":4,"name":"망령 군마","grade":"전설","pct":7.5,"tags":["고대"],"round_available":false},{"rank":5,"name":"핏빛 사냥개","grade":"전설","pct":5.3,"tags":["고대"],"round_available":false},{"rank":6,"name":"유령 용","grade":"전설","pct":4.1,"tags":["고대"],"round_available":false},{"rank":7,"name":"부식","grade":"전설","pct":3.1,"tags":["고대"],"round_available":false},{"rank":8,"name":"두 갈래 뿔","grade":"전설","pct":2.0,"tags":[],"round_available":true},{"rank":9,"name":"그림자 거미","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":10,"name":"돌비늘 독사","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":39.7,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":27.4,"tags":[],"entries":1},{"name":"망령 군마","grade":"전설","pct":7.5,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":5.3,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":4.1,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":3.1,"tags":["고대"],"entries":1},{"name":"두 갈래 뿔","grade":"전설","pct":2.0,"tags":[],"entries":1},{"name":"그림자 거미","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.6,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"작열하는 각인","grade":"전설","pct":73.1,"tags":[],"round_available":false},{"rank":2,"name":"열의+","grade":"전설","pct":71.8,"tags":["원형"],"round_available":true},{"rank":3,"name":"무너진 경계","grade":"전설","pct":53.3,"tags":[],"round_available":true},{"rank":4,"name":"첫 번째 서약","grade":"전설","pct":42.4,"tags":[],"round_available":true},{"rank":5,"name":"용 사냥꾼","grade":"신화","pct":34.2,"tags":[],"round_available":true},{"rank":6,"name":"금 간 봉인","grade":"전설","pct":23.7,"tags":[],"round_available":true},{"rank":7,"name":"교차하는 사슬","grade":"전설","pct":13.6,"tags":[],"round_available":true},{"rank":8,"name":"성운","grade":"전설","pct":11.4,"tags":["고대"],"round_available":false},{"rank":9,"name":"검호","grade":"전설","pct":9.5,"tags":["고대"],"round_available":false},{"rank":10,"name":"이면","grade":"전설","pct":8.2,"tags":["고대"],"round_available":false}],"merged":[{"name":"작열하는 각인","grade":"전설","pct":73.1,"tags":[],"entries":1},{"name":"열의+","grade":"전설","pct":71.8,"tags":["원형"],"entries":1},{"name":"무너진 경계","grade":"전설","pct":53.3,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":42.4,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":34.2,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":23.7,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":13.6,"tags":[],"entries":1},{"name":"성운","grade":"전설","pct":11.4,"tags":["고대"],"entries":1},{"name":"검호","grade":"전설","pct":9.5,"tags":["고대"],"entries":1},{"name":"이면","grade":"전설","pct":8.2,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"덫+","grade":"전설","pct":88.2,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"폭발+","grade":"전설","pct":84.6,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"찰나","grade":"전설","pct":72.8,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"찰나","grade":"전설","pct":15.1,"tags":["신규"],"round_available":false,"dup":true},{"rank":5,"name":"땅거미+","grade":"전설","pct":13.1,"tags":["원형"],"round_available":true},{"rank":6,"name":"폭발+","grade":"전설","pct":6.9,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"덫+","grade":"전설","pct":6.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"치밀함+","grade":"전설","pct":6.1,"tags":["원형"],"round_available":true},{"rank":9,"name":"독무+","grade":"전설","pct":1.3,"tags":["원형"],"round_available":true},{"rank":10,"name":"교활함+","grade":"전설","pct":0.8,"tags":["원형"],"round_available":true}],"merged":[{"name":"덫+","grade":"전설","pct":94.6,"tags":["원형"],"entries":2},{"name":"폭발+","grade":"전설","pct":91.5,"tags":["원형"],"entries":2},{"name":"찰나","grade":"전설","pct":87.9,"tags":["신규"],"entries":2},{"name":"땅거미+","grade":"전설","pct":13.1,"tags":["원형"],"entries":1},{"name":"치밀함+","grade":"전설","pct":6.1,"tags":["원형"],"entries":1},{"name":"독무+","grade":"전설","pct":1.3,"tags":["원형"],"entries":1},{"name":"교활함+","grade":"전설","pct":0.8,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"초월","grade":"전설","pct":65.3,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":8.3,"tags":[],"round_available":true},{"rank":3,"name":"해방","grade":"전설","pct":6.1,"tags":[],"round_available":true},{"rank":4,"name":"과격한 각인","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":5,"name":"빛바랜 별","grade":"전설","pct":2.5,"tags":[],"round_available":true},{"rank":6,"name":"다섯 번째 계절","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":7,"name":"변덕스러운 각인","grade":"전설","pct":2.3,"tags":["고대"],"round_available":false},{"rank":8,"name":"백금 천칭","grade":"전설","pct":2.0,"tags":[],"round_available":true},{"rank":9,"name":"축복받은 각인","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":10,"name":"흉포한 각인","grade":"전설","pct":1.3,"tags":["고대"],"round_available":false}],"merged":[{"name":"초월","grade":"전설","pct":65.3,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":8.3,"tags":[],"entries":1},{"name":"해방","grade":"전설","pct":6.1,"tags":[],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":2.5,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.3,"tags":["고대"],"entries":1},{"name":"백금 천칭","grade":"전설","pct":2.0,"tags":[],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.3,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"찰나","pct":72.8,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":87.9,"entries":2,"skill":"스크류 대거"},"new_s3_skills":[{"name":"섀도우 리커버리"},{"name":"포이즌 트릭"}],"new_s3_skills_desc":"섀도우 리커버리는 은신 사용 시 체력을 주기적으로 회복하고, 포이즌 트릭은 스닉 어택 중 단검 스킬에 중독을 추가로 붙입니다(마도 저항 비례).","patch_note":{"12_17":"포이즌 어택에 최종 피해 +15%가 붙고, 지속 피해: 중독 대미지가 50% 올랐습니다.","12_23":"찰나 룬으로 스크류 대거를 슬라이스 앤 다이스로 바꾸면 그 스킬의 치명타 확률이 100% 증가합니다."},"skill_remodel":{"code":"134/234","text":"개조 134/234,","confidence":"높음","status":"검증"},"engraving":{"text":"방해 > 강타 > 이동·연타.","confidence":"높음","status":"검증","s2_tags":["방해","연타","소환/이동/강타"],"cheatsheet_1005":[{"name":"폭발 · 덫 · 땅거미","engrave":"세공 방해 › 강타 › 이동","mod":"개조 34 1/2","note":""}]},"stats":{"text":"가이드: 연타 5000+ 치명 9000+ 추가타 3000+, 강타·스위 불필요.","confidence":"보통","status":"검증","s2":["치명타 8000 이상","연타 5000 이상","추가타는 취향껏 자유 분배"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["치마곰/라쿤(치명타+연타)","시츄(치명타+추가타)"]},"cycle":{"one_liner":"확인 중","confidence":null,"status":"확인 중","s2":["시즌2(최신): 중독딜이 사실상 삭제되고 평타 지속딜러로 개편됨. 60렙 패시브(평타 3회시 쿨감)로 시즌 스킬이 평타 기반 랜덤 발동 - 고정 사이클보다 평타 유지+오버차지 관리가 핵심","덫(스플린터 트랩) 룬이 사실상 필수, 은신은 유틸로 활용","(시즌1, 현재는 폐기된 방식) 독무 41532평 반복 - 시즌2에서 덫 룬 채용으로 더 이상 사용되지 않음"],"cheatsheet_combos_1005":[]},"artifact":{"text":"영웅 질풍 기교 은기사 분쇄(댓글).","confidence":"미확인","status":"참고(미확인)"},"alternative":null,"source_url":["https://erinn.kr/runes?job=도적","https://mabinogimobile.nipponhashi.com/ko/meta/rogue/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"작열·열의·무너진 경계 · 엠블럼 초월","skills_1_6":["쓰로잉 봄","스크류 대거","기습","포이즌 트랩","은신","블리츠 러시"],"mods":"1234","sg":"강타 방해 이동","glance_1005":{"장신구":[["폭발","96.8%"],["덫","96.5%"],["땅거미","84.6%"]],"방어구":[["작열","79.9%"],["열의","79.5%"],["무너진 경계","51.7%"],["첫 번째 서약","50.5%"],["금 간 봉인","41.6%"]],"무기":[["바위 칼날","69.3%"]],"엠블럼":[["초월","44.7%"],["영원한 밤","28.2%"]]},"glance_extra_1005":{"무기":["신화 죽음 10.5%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"폭발","pct":"96.8%"},{"name":"덫","pct":"96.5%"},{"name":"땅거미","pct":"84.6%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"69.3%"},{"name":"두 갈래 뿔","pct":"9.1%"},{"name":"죽음","pct":"10.5%"}],"엠블럼":[{"group":"엠블럼"},{"name":"초월","pct":"44.7%"},{"name":"영원한 밤","pct":"28.2%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"50.5%"},{"name":"교차하는 사슬","pct":"30.5%"},{"name":"무너진 경계","pct":"51.7%"},{"name":"금 간 봉인","pct":"41.6%"},{"name":"작열","pct":"79.9%"},{"name":"열의","pct":"79.5%"},{"name":"용 사냥꾼","pct":"16.4%"}]},"sets":[{"name":"폭발 · 덫 · 땅거미","mod":"개조 34 1/2","sg":"강타 방해 이동","engrave":"세공 방해 › 강타 › 이동","note":"","by":""}],"content_sets":[],"combos":[{"old":true,"when":"09.07 정형 콤보 없음","combo":"시즌 스킬 추가 이후 정확히 잡힌 콤보가 없다는 제보","note":"고정 사이클 제보 없음","by":""},{"old":true,"when":"09.07 수동","combo":"4 1 5 3 2","note":"기존 콤보","by":""}],"stat_goal":[],"tips":[],"vs_reports":[],"diff_note":null,"need":"10월 제보 없음 · 09.07 세팅 유지 정해진 콤보가 아직 없음 · 엠블럼 초월 44.7%를 쓰는 이유"},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"덫","v":94.6,"d":1.8,"new":false},{"r":"폭발","v":91.5,"d":-5.1,"new":false},{"r":"찰나","v":87.9,"d":26.6,"new":false}],"방어구":[{"r":"작열","v":74.7,"d":-5.7,"new":false},{"r":"열의","v":72.3,"d":-10.6,"new":false},{"r":"무너진 경계","v":53.4,"d":-3.8,"new":false},{"r":"첫 번째 서약","v":42.4,"d":-12.5,"new":false},{"r":"용 사냥꾼","v":34.8,"d":0.2,"new":false}],"무기":[{"r":"죽음","v":39.7,"d":1.1,"new":false},{"r":"바위 칼날","v":28.3,"d":-13.4,"new":false}],"엠블럼":[{"r":"초월","v":65.6,"d":-1.1,"new":false},{"r":"영원한 밤","v":8.4,"d":-4.3,"new":false}]},"line":"덫 · 폭발 · 찰나 — 굳힘 (3·4위 차이 74.5%p)"},"card_digest":{"combo":"확인 중","content":"폭발·덫·땅거미 개조 134/234","pet":"확인 중 (시즌2: 시츄·라쿤/치마곰)","patch":{"12_23":"찰나: 슬라이스 앤 다이스 치명타 확률 +100%","12_17":"포이즌 어택 최종 피해 +15%·중독 피해 +50%"}}},"격투가":{"job":"격투가","slug":"fighter","role":"딜러","confidence":"높음","tags":["경갑","강타강화"],"weapon":{"top":[{"rank":1,"name":"죽음","grade":"신화","pct":43.7,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":19.5,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"유령 용","grade":"전설","pct":7.7,"tags":["고대"],"round_available":false},{"rank":4,"name":"타오르는 영광","grade":"전설","pct":6.1,"tags":[],"round_available":true},{"rank":5,"name":"환영 까마귀","grade":"전설","pct":4.0,"tags":["고대"],"round_available":false},{"rank":6,"name":"광채+","grade":"전설","pct":3.4,"tags":["원형"],"round_available":true},{"rank":7,"name":"돌비늘 독사","grade":"전설","pct":3.2,"tags":["고대"],"round_available":false},{"rank":8,"name":"망령 군마","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":9,"name":"그림자 거미","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":10,"name":"핏빛 사냥개","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":63.2,"tags":[],"entries":2},{"name":"유령 용","grade":"전설","pct":7.7,"tags":["고대"],"entries":1},{"name":"타오르는 영광","grade":"전설","pct":6.1,"tags":[],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":4.0,"tags":["고대"],"entries":1},{"name":"광채+","grade":"전설","pct":3.4,"tags":["원형"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":3.2,"tags":["고대"],"entries":1},{"name":"망령 군마","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"그림자 거미","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"핏빛 사냥개","grade":"전설","pct":1.4,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무너진 경계","grade":"전설","pct":72.1,"tags":[],"round_available":true},{"rank":2,"name":"금 간 봉인","grade":"전설","pct":53.5,"tags":[],"round_available":true},{"rank":3,"name":"용 사냥꾼","grade":"신화","pct":37.4,"tags":[],"round_available":true},{"rank":4,"name":"첫 번째 서약","grade":"전설","pct":34.7,"tags":[],"round_available":true},{"rank":5,"name":"계승자","grade":"전설","pct":21.3,"tags":[],"round_available":true},{"rank":6,"name":"공허","grade":"전설","pct":21.2,"tags":[],"round_available":true},{"rank":7,"name":"오팔 성배","grade":"전설","pct":17.7,"tags":[],"round_available":false},{"rank":8,"name":"교차하는 사슬","grade":"전설","pct":14.5,"tags":[],"round_available":true},{"rank":9,"name":"별바라기","grade":"전설","pct":13.3,"tags":[],"round_available":true},{"rank":10,"name":"이면","grade":"전설","pct":12.0,"tags":["고대"],"round_available":false}],"merged":[{"name":"무너진 경계","grade":"전설","pct":72.1,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":53.5,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":37.4,"tags":[],"entries":1},{"name":"첫 번째 서약","grade":"전설","pct":34.7,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":21.3,"tags":[],"entries":1},{"name":"공허","grade":"전설","pct":21.2,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":17.7,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":14.5,"tags":[],"entries":1},{"name":"별바라기","grade":"전설","pct":13.3,"tags":[],"entries":1},{"name":"이면","grade":"전설","pct":12.0,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"열혈+","grade":"전설","pct":85.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"투혼","grade":"전설","pct":83.0,"tags":["신규"],"round_available":false,"dup":true},{"rank":3,"name":"승천+","grade":"전설","pct":75.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":4,"name":"승천+","grade":"전설","pct":23.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"전진+","grade":"전설","pct":8.4,"tags":["원형"],"round_available":true},{"rank":6,"name":"투혼","grade":"전설","pct":8.0,"tags":["신규"],"round_available":false,"dup":true},{"rank":7,"name":"강격+","grade":"전설","pct":6.4,"tags":["원형"],"round_available":true},{"rank":8,"name":"약점+","grade":"전설","pct":3.3,"tags":["원형"],"round_available":true},{"rank":9,"name":"열혈+","grade":"전설","pct":2.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"순발력+","grade":"전설","pct":0.6,"tags":["원형"],"round_available":true}],"merged":[{"name":"승천+","grade":"전설","pct":98.7,"tags":["원형"],"entries":2},{"name":"투혼","grade":"전설","pct":91.0,"tags":["신규"],"entries":2},{"name":"열혈+","grade":"전설","pct":87.6,"tags":["원형"],"entries":2},{"name":"전진+","grade":"전설","pct":8.4,"tags":["원형"],"entries":1},{"name":"강격+","grade":"전설","pct":6.4,"tags":["원형"],"entries":1},{"name":"약점+","grade":"전설","pct":3.3,"tags":["원형"],"entries":1},{"name":"순발력+","grade":"전설","pct":0.6,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"영원한 밤","grade":"전설","pct":40.1,"tags":[],"round_available":true},{"rank":2,"name":"위대함","grade":"전설","pct":39.2,"tags":[],"round_available":true},{"rank":3,"name":"다섯 번째 계절","grade":"전설","pct":3.3,"tags":["고대"],"round_available":false},{"rank":4,"name":"과격한 각인","grade":"전설","pct":3.0,"tags":["고대"],"round_available":false},{"rank":5,"name":"결의에 찬 각인","grade":"전설","pct":2.5,"tags":["고대"],"round_available":false},{"rank":6,"name":"변덕스러운 각인","grade":"전설","pct":2.2,"tags":["고대"],"round_available":false},{"rank":7,"name":"흉포한 각인","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"간교한 각인","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"원정대","grade":"전설","pct":1.7,"tags":[],"round_available":false},{"rank":10,"name":"빛바랜 별","grade":"전설","pct":1.1,"tags":[],"round_available":true}],"merged":[{"name":"영원한 밤","grade":"전설","pct":40.1,"tags":[],"entries":1},{"name":"위대함","grade":"전설","pct":39.2,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":3.3,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":3.0,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":2.5,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.2,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"원정대","grade":"전설","pct":1.7,"tags":[],"entries":1},{"name":"빛바랜 별","grade":"전설","pct":1.1,"tags":[],"entries":1}]},"new_s3_accessory_rune":{"name":"투혼","pct":83.0,"rank":2,"grade":"전설","tags":["신규"],"merged_pct":91.0,"entries":2,"skill":"백 스텝"},"new_s3_skills":[{"name":"금강"},{"name":"기의 흐름"}],"new_s3_skills_desc":"금강은 백 스텝/위빙의 피해 증가가 적용될 때 짧은 보호막을 만들고, 기의 흐름은 파쇄권으로 모은 기를 히트 콤보에서 궁극기 게이지로 바꿉니다.","patch_note":{"12_17":"충격파·파쇄권·히트 콤보 15%, 차징 피스트·스크류 어퍼·스톰프 킥·섬머솔트·데들리 임팩트 14.9%, 스러스트 킥 14.8%, 버스트 펀치 14.6%, 백 스텝 14.1%로 거의 모든 스킬이 약 15% 올랐고, 파쇄권에 최종 피해 +10%가 붙었습니다.","12_23":null},"skill_remodel":{"code":"456","text":"개조 456 ≥ 245 > 145,","confidence":"높음","status":"검증"},"engraving":{"text":"강이보.","confidence":"높음","status":"검증","s2_tags":["강타","이동","강타쿨/이동쿨","방해/보조"],"cheatsheet_1005":[{"name":"승천 · 전진 · 열혈","engrave":"세공 강타·이동·보조","mod":"","note":"DPS 우선 — 허수아비 10판씩 측정에서 강격보다 평균 DPS +12.4% (개조는 제보에 없음)"},{"name":"승천 · 전진 · 강격","engrave":"세공 강타·이동·보조","mod":"개조 45 6/1","note":"수동 — 강격 50.2% · 한방딜용: 현자타임 4~5초, 시즌 스킬 히트 콤보를 굴릴 타수가 부족(10월 제보 메이븐/스로)"},{"name":"승천 · 약점 · 열혈","engrave":"세공 강타·이동·보조","mod":"개조 145","note":"오토 — 열혈 47.6 · 약점 28.5% 반론 영상 댓글: 오토용이라는 의견과, 공허와 함께 기갱 딜러 메인으로 쓴다는 의견이 갈림 · 어비스·레이드는 승천·전진·열혈을 쓴다는 댓글도"}]},"stats":{"text":"강타 5000 · 치명 8000~ · 추가타 6000~8000(120~130%) · 브레이크 3000~5000.","confidence":"보통","status":"검증","s2":["치명타 9000 이상","강타 5000 이상","추가타 3000 이상"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["시츄(치명타+추가타)","노르웨이 숲 고양이(치명타+강타)"]},"cycle":{"one_liner":"전승열 평딜 234555344..212, 궁딜 3(밤축) 5554 반복.","confidence":"보통","status":"검증","s2":["⚠️ 시즌2 재검증 필요(2025년 6월 시즌2 정식출시 전 개발단계 자료): 강격 2351 44 3141 / 무방비(브레이크) 시 2352 44 3142 / 궁극기 시 2351 2351 / 무방비+궁극기 시 2352 2352","강격&약점 세팅: 2351 444 311 / 무방비 시 2352 444 312","열혈 세팅: 525351 444 11 / 무방비 525352 444 12, 궁 시 5255 5535"],"cheatsheet_combos_1005":[{"when":"10월 열혈 기준","combo":"1 - 4 - 2 - 4 ( 4 4 ) → 5 - 2 - 5 - 3 - 5 ( 5 )- 2 반복","note":"궁극기 때 5번 쓰다가 쿨이 생기면 4번 반복 · 열혈은 1번이 1초쯤 늦어서 4-1-2-4로 운영","by":"메이븐/스로"}]},"artifact":{"text":"확인 중","confidence":null,"status":"확인 중"},"alternative":"전승강: 235344..212, 금봉 무경 필수.","source_url":["https://erinn.kr/runes?job=격투가","https://mabinogimobile.nipponhashi.com/ko/meta/fighter/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"금 간 봉인·무너진 경계·첫 번째 서약 · 장신구 3번째는 DPS면 열혈, 한방딜이면 강격(제보 측정)","skills_1_6":["차징 피스트","스러스트 킥","백 스텝","버스트 펀치: 1격","섬머솔트: 1격","오버드라이브"],"mods":"1456|145","sg":"강타 보조 이동 강타 보조 이동","glance_1005":{"장신구":[["승천","98.6%"],["전진","69.6%"],["강격","50.2%"],["열혈","47.6%"]],"방어구":[["금 간 봉인","67.4%"],["무너진 경계","67.2%"],["첫 번째 서약","58.8%"],["오팔 성배","38.3%"],["공허","35.8%"]],"무기":[["타오르는 영광","48.6%"],["광채","23.8%"]],"엠블럼":[["영원한 밤","56.2%"],["위대함","34.8%"]]},"glance_extra_1005":{"무기":["신화 죽음 11.0%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"승천","pct":"98.6%"},{"name":"전진","pct":"69.6%"},{"name":"강격","pct":"50.2%"},{"name":"열혈","pct":"47.6%"},{"name":"약점","pct":"28.5%"}],"무기":[{"group":"무기"},{"name":"타오르는 영광","pct":"48.6%"},{"name":"광채","pct":"23.8%"},{"name":"죽음","pct":"11.0%"}],"엠블럼":[{"group":"엠블럼"},{"name":"영원한 밤","pct":"56.2%"},{"name":"위대함","pct":"34.8%"}],"방어구":[{"group":"방어구"},{"name":"첫 번째 서약","pct":"58.8%"},{"name":"금 간 봉인","pct":"67.4%"},{"name":"무너진 경계","pct":"67.2%"},{"name":"흐릿한 형상","pct":"25.6%"},{"name":"별바라기","pct":"25.8%"},{"name":"오팔 성배","pct":"38.3%"},{"name":"공허","pct":"35.8%"},{"name":"계승자","pct":"31.4%"},{"name":"승전","pct":"28.6%"},{"name":"용 사냥꾼","pct":"15.4%"}]},"sets":[{"name":"승천 · 전진 · 열혈","mod":"","sg":"강타 보조 이동","engrave":"세공 강타·이동·보조","note":"DPS 우선 — 허수아비 10판씩 측정에서 강격보다 평균 DPS +12.4% (개조는 제보에 없음)","by":"메이븐/스로"},{"name":"승천 · 전진 · 강격","mod":"개조 45 6/1","sg":"강타 보조 이동","engrave":"세공 강타·이동·보조","note":"수동 — 강격 50.2% · 한방딜용: 현자타임 4~5초, 시즌 스킬 히트 콤보를 굴릴 타수가 부족(10월 제보 메이븐/스로)","by":""},{"name":"승천 · 약점 · 열혈","mod":"개조 145","sg":"강타 보조 이동","engrave":"세공 강타·이동·보조","note":"오토 — 열혈 47.6 · 약점 28.5% 반론 영상 댓글: 오토용이라는 의견과, 공허와 함께 기갱 딜러 메인으로 쓴다는 의견이 갈림 · 어비스·레이드는 승천·전진·열혈을 쓴다는 댓글도","by":""}],"content_sets":[],"combos":[{"old":false,"when":"10월 열혈 기준","combo":"1 - 4 - 2 - 4 ( 4 4 ) → 5 - 2 - 5 - 3 - 5 ( 5 )- 2 반복","note":"궁극기 때 5번 쓰다가 쿨이 생기면 4번 반복 · 열혈은 1번이 1초쯤 늦어서 4-1-2-4로 운영","by":"메이븐/스로"},{"old":true,"when":"09.07 전진·승천·강격 기준","combo":"4 ( 4 4 ) → 2 3 5 ( 5 ) 2 → 1 1","note":"궁 콤보: 2352 반복","by":""}],"stat_goal":[],"tips":[],"vs_reports":[{"text":"장신구 3번째 채용률 강격 50.2 vs 열혈 47.6 — 제보 측정은 열혈이 DPS +12.4%","by":[]}],"diff_note":"장신구 3번째 채용률 강격 50.2 vs 열혈 47.6 — 제보 측정은 열혈이 평균 DPS +12.4%","need":null},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"승천","v":98.7,"d":0.3,"new":false},{"r":"투혼","v":91,"d":19.1,"new":false},{"r":"열혈","v":87.6,"d":16.4,"new":false}],"방어구":[{"r":"무너진 경계","v":73.4,"d":1.3,"new":false},{"r":"금 간 봉인","v":53.5,"d":-11.3,"new":false},{"r":"용 사냥꾼","v":38.8,"d":2.2,"new":false},{"r":"첫 번째 서약","v":34.8,"d":-12.4,"new":false},{"r":"공허","v":21.3,"d":-3.5,"new":false}],"무기":[{"r":"죽음","v":63.2,"d":10.3,"new":false},{"r":"유령 용","v":7.7,"d":4.2,"new":false}],"엠블럼":[{"r":"영원한 밤","v":40.5,"d":-4.0,"new":false},{"r":"위대함","v":39.4,"d":-1.4,"new":false}]},"line":"승천 · 투혼 · 열혈 — 굳힘 (3·4위 차이 79.2%p)"},"card_digest":{"combo":"열혈 기준 1-4-2-4(4)->5-2-5-3-5(5)-2 반복","content":"승천·전진·열혈 개조 456(DPS 우선) / 승천·전진·강격(수동)","pet":"확인 중 (시즌2: 시츄·고양이)","patch":{"12_17":"주력 스킬 약 +15% · 파쇄권 최종 피해 +10%"}}},"듀얼블레이드":{"job":"듀얼블레이드","slug":"dualblade","role":"딜러","confidence":"보통","tags":["경갑","연타강화"],"weapon":{"top":[{"rank":1,"name":"바위 칼날","grade":"전설","pct":31.2,"tags":[],"round_available":true,"dup":true},{"rank":2,"name":"죽음","grade":"신화","pct":28.8,"tags":[],"round_available":true,"dup":true},{"rank":3,"name":"망령 군마","grade":"전설","pct":10.3,"tags":["고대"],"round_available":false},{"rank":4,"name":"죽음","grade":"신화","pct":9.0,"tags":[],"round_available":true,"dup":true},{"rank":5,"name":"유령 용","grade":"전설","pct":6.8,"tags":["고대"],"round_available":false},{"rank":6,"name":"바위 칼날","grade":"전설","pct":2.1,"tags":[],"round_available":true,"dup":true},{"rank":7,"name":"환영 까마귀","grade":"전설","pct":2.0,"tags":["고대"],"round_available":false},{"rank":8,"name":"무거운 일격","grade":"전설","pct":1.7,"tags":["고대"],"round_available":false},{"rank":9,"name":"부식","grade":"전설","pct":1.6,"tags":["고대"],"round_available":false},{"rank":10,"name":"돌비늘 독사","grade":"전설","pct":1.0,"tags":["고대"],"round_available":false}],"merged":[{"name":"죽음","grade":"신화","pct":37.8,"tags":[],"entries":2},{"name":"바위 칼날","grade":"전설","pct":33.3,"tags":[],"entries":2},{"name":"망령 군마","grade":"전설","pct":10.3,"tags":["고대"],"entries":1},{"name":"유령 용","grade":"전설","pct":6.8,"tags":["고대"],"entries":1},{"name":"환영 까마귀","grade":"전설","pct":2.0,"tags":["고대"],"entries":1},{"name":"무거운 일격","grade":"전설","pct":1.7,"tags":["고대"],"entries":1},{"name":"부식","grade":"전설","pct":1.6,"tags":["고대"],"entries":1},{"name":"돌비늘 독사","grade":"전설","pct":1.0,"tags":["고대"],"entries":1}]},"armor":{"top":[{"rank":1,"name":"무한한 탐욕","grade":"전설","pct":65.6,"tags":[],"round_available":true},{"rank":2,"name":"무너진 경계","grade":"전설","pct":58.6,"tags":[],"round_available":true},{"rank":3,"name":"용 사냥꾼","grade":"신화","pct":46.2,"tags":[],"round_available":true},{"rank":4,"name":"계승자","grade":"전설","pct":39.5,"tags":[],"round_available":true},{"rank":5,"name":"교차하는 사슬","grade":"전설","pct":27.7,"tags":[],"round_available":true},{"rank":6,"name":"오팔 성배","grade":"전설","pct":17.1,"tags":[],"round_available":false},{"rank":7,"name":"승전","grade":"전설","pct":15.4,"tags":[],"round_available":true},{"rank":8,"name":"금 간 봉인","grade":"전설","pct":14.0,"tags":[],"round_available":true},{"rank":9,"name":"마지막 겨울","grade":"전설","pct":10.6,"tags":["고대"],"round_available":false},{"rank":10,"name":"이면","grade":"전설","pct":10.6,"tags":["고대"],"round_available":false}],"merged":[{"name":"무한한 탐욕","grade":"전설","pct":65.6,"tags":[],"entries":1},{"name":"무너진 경계","grade":"전설","pct":58.6,"tags":[],"entries":1},{"name":"용 사냥꾼","grade":"신화","pct":46.2,"tags":[],"entries":1},{"name":"계승자","grade":"전설","pct":39.5,"tags":[],"entries":1},{"name":"교차하는 사슬","grade":"전설","pct":27.7,"tags":[],"entries":1},{"name":"오팔 성배","grade":"전설","pct":17.1,"tags":[],"entries":1},{"name":"승전","grade":"전설","pct":15.4,"tags":[],"entries":1},{"name":"금 간 봉인","grade":"전설","pct":14.0,"tags":[],"entries":1},{"name":"마지막 겨울","grade":"전설","pct":10.6,"tags":["고대"],"entries":1},{"name":"이면","grade":"전설","pct":10.6,"tags":["고대"],"entries":1}]},"accessory":{"top":[{"rank":1,"name":"천침+","grade":"전설","pct":90.4,"tags":["원형"],"round_available":true,"dup":true},{"rank":2,"name":"교차+","grade":"전설","pct":77.8,"tags":["원형"],"round_available":true,"dup":true},{"rank":3,"name":"강습","grade":"전설","pct":68.0,"tags":["신규"],"round_available":false,"dup":true},{"rank":4,"name":"교차+","grade":"전설","pct":19.3,"tags":["원형"],"round_available":true,"dup":true},{"rank":5,"name":"강습","grade":"전설","pct":16.0,"tags":["신규"],"round_available":false,"dup":true},{"rank":6,"name":"강화+","grade":"전설","pct":14.5,"tags":["원형"],"round_available":true,"dup":true},{"rank":7,"name":"천침+","grade":"전설","pct":6.0,"tags":["원형"],"round_available":true,"dup":true},{"rank":8,"name":"질주+","grade":"전설","pct":1.5,"tags":["원형"],"round_available":true},{"rank":9,"name":"강화+","grade":"전설","pct":0.7,"tags":["원형"],"round_available":true,"dup":true},{"rank":10,"name":"속행+","grade":"전설","pct":0.7,"tags":["원형"],"round_available":true}],"merged":[{"name":"교차+","grade":"전설","pct":97.1,"tags":["원형"],"entries":2},{"name":"천침+","grade":"전설","pct":96.4,"tags":["원형"],"entries":2},{"name":"강습","grade":"전설","pct":84.0,"tags":["신규"],"entries":2},{"name":"강화+","grade":"전설","pct":15.2,"tags":["원형"],"entries":2},{"name":"질주+","grade":"전설","pct":1.5,"tags":["원형"],"entries":1},{"name":"속행+","grade":"전설","pct":0.7,"tags":["원형"],"entries":1}]},"emblem":{"top":[{"rank":1,"name":"해방","grade":"전설","pct":53.5,"tags":[],"round_available":true},{"rank":2,"name":"영원한 밤","grade":"전설","pct":22.1,"tags":[],"round_available":true},{"rank":3,"name":"초월","grade":"전설","pct":7.0,"tags":[],"round_available":true},{"rank":4,"name":"다섯 번째 계절","grade":"전설","pct":5.0,"tags":["고대"],"round_available":false},{"rank":5,"name":"과격한 각인","grade":"전설","pct":2.9,"tags":["고대"],"round_available":false},{"rank":6,"name":"변덕스러운 각인","grade":"전설","pct":2.6,"tags":["고대"],"round_available":false},{"rank":7,"name":"축복받은 각인","grade":"전설","pct":1.9,"tags":["고대"],"round_available":false},{"rank":8,"name":"흉포한 각인","grade":"전설","pct":1.4,"tags":["고대"],"round_available":false},{"rank":9,"name":"간교한 각인","grade":"전설","pct":0.8,"tags":["고대"],"round_available":false},{"rank":10,"name":"결의에 찬 각인","grade":"전설","pct":0.7,"tags":["고대"],"round_available":false}],"merged":[{"name":"해방","grade":"전설","pct":53.5,"tags":[],"entries":1},{"name":"영원한 밤","grade":"전설","pct":22.1,"tags":[],"entries":1},{"name":"초월","grade":"전설","pct":7.0,"tags":[],"entries":1},{"name":"다섯 번째 계절","grade":"전설","pct":5.0,"tags":["고대"],"entries":1},{"name":"과격한 각인","grade":"전설","pct":2.9,"tags":["고대"],"entries":1},{"name":"변덕스러운 각인","grade":"전설","pct":2.6,"tags":["고대"],"entries":1},{"name":"축복받은 각인","grade":"전설","pct":1.9,"tags":["고대"],"entries":1},{"name":"흉포한 각인","grade":"전설","pct":1.4,"tags":["고대"],"entries":1},{"name":"간교한 각인","grade":"전설","pct":0.8,"tags":["고대"],"entries":1},{"name":"결의에 찬 각인","grade":"전설","pct":0.7,"tags":["고대"],"entries":1}]},"new_s3_accessory_rune":{"name":"강습","pct":68.0,"rank":3,"grade":"전설","tags":["신규"],"merged_pct":84.0,"entries":2,"skill":"더블 크레센트, 라이징 크레센트"},"new_s3_skills":[{"name":"강철 피부"},{"name":"살아있는 검기"}],"new_s3_skills_desc":"강철 피부는 이동 효과가 있는 스킬이 끝날 때 짧은 보호막을 만들고, 살아있는 검기는 하울링 게일/하울링 템페스트를 댄싱 블레이드/댄싱 템페스트로 바꾸며 최종 피해를 올립니다(마도 저항 비례).","patch_note":{"12_17":"밸런스 조정이 없습니다.","12_23":null},"skill_remodel":{"code":"145","text":"개조 145,","confidence":"보통","status":"검증"},"engraving":{"text":"연이강(연이보 대체, 측정 비교).","confidence":"보통","status":"검증","s2_tags":["연타","이동","강타","보조"],"cheatsheet_1005":[{"name":"천침 · 교차 · 강화","engrave":"세공 연타 › 이동·보조·강타","mod":"개조 145","note":"09.07 세팅 (장신구는 10월 제보에 없음)"}]},"stats":{"text":"연타5000 빠스4000 치명10000 추가타7000.","confidence":"보통","status":"검증","s2":["치명타 10000","추가타 3000~4000","연타 5000","빠른스킬 3000"],"cheatsheet_1005":[]},"pet":{"text":"확인 중 (시즌3 자료 없음)","status":"확인 중","s2":["연타형: 라쿤/치마곰 또는 노르웨이 숲 고양이(치명타+연타)","추가타형: 시츄(치명타+추가타)"]},"cycle":{"one_liner":"추가타 107%면 침식강화 4교차 반복, 드릴 112교차 시작.","confidence":"미확인","status":"참고(미확인)","s2":["운용형(고정 사이클 없음) - 질풍/버블 획득이 랜덤이라 정형화된 숫자 사이클이 없음","일반 규칙: 5스는 보통 0~1버블일 때 사용(버블 기댓값 3), 단 3버블 상태에서 5스 쿨이 돌면 5-5-5로 연속 사용","강화 스킬은 대부분 강화5가 최강(4스 버프 돌릴 때는 예외) - 4스(리버레이트)는 끊기지 않게 유지, 궁 돌 때마다 사용"],"cheatsheet_combos_1005":[{"when":"10월 보스","combo":"리버레이트(패시브 켜기) → 궁 → 버블 → 강 1 → 교차 → 버블 → 강 1 → 교차 → 버블 → 강 4 → 교차","note":"정정 첫 스타트는 4스가 아니라 리버레이트 패시브 켜기(제보자 정정 · 영상 댓글) · 궁으로 섬월 스택 → 강화 1스를 두 번(브레이크 타이밍에 따라 한 번) 쓴 뒤부터 강화는 무조건 4스 · 교차는 돌 때마다 최우선 · 제보자도 다른 제보와 교차 확인을 부탁","by":"데이안/도도한낫쵸"}]},"artifact":{"text":"치명타 추가타 분쇄 공격력 연타(댓글).","confidence":"미확인","status":"참고(미확인)"},"alternative":"1브 세팅: 광채 오팔 / 무탐 무경 잿빛 / 빛별 계승자.","source_url":["https://erinn.kr/runes?job=듀얼블레이드","https://mabinogimobile.nipponhashi.com/ko/meta/dualblade/","https://erinndata.pages.dev/cheatsheet/","https://erinndata.pages.dev/cheatsheet/"],"source_notes":["에린넷 룬 채용 순위 2026-12-30 집계(부위별 채용률 %) — 시즌3","위키DB 한국 서버 시즌3 세팅(최종 업데이트 2026-12-24, 에린넷 12-24·공식 노트 12-17/12-23 기반)","위키DB 룬 일람(2026-12-25) 고대/원형/시즌3 신규 구분","황산갈매기 컨닝페이퍼(erinndata.pages.dev/cheatsheet, 10.05 채용률·11.10 갱신, 시즌2) — 콘텐츠별 세팅·콤보·스탯·펫·운용 팁 (컨닝 10.05 라벨)","황산갈매기 주간 리포트 12/28(erinndata) — 에린넷 12/30 교차 확인"],"updated_at":"2026-12-30","cheatsheet":{"source_id":"erinndata-cheatsheet","as_of":"2026-10-05 채용률 · 2026-11-10 갱신 (시즌2 최종)","season":"시즌2","key":"무한한 탐욕·계승자·무너진 경계 · 5번째는 교차(추가타 확률)/오팔(치명타 피해) 취향","skills_1_6":["스플릿 슬래시","더블 크레센트","스핀 러시","하울링 게일","글라이딩 퓨리","파이널 히트"],"mods":"145","sg":"강타 연타 보조 이동","glance_1005":{"장신구":[["천침","97.8%"],["교차","95.3%"],["강화","94.0%"]],"방어구":[["무한한 탐욕","76.6%"],["무너진 경계","69.1%"],["계승자","53.4%"],["승전","43.7%"],["교차하는 사슬","41.7%"],["오팔 성배","39.7%"]],"무기":[["바위 칼날","81.9%"]],"엠블럼":[["해방","64.4%"],["영원한 밤","30.8%"]]},"glance_extra_1005":{"무기":["신화 죽음 11.7%"]},"rates_1005":{"장신구":[{"group":"장신구 10% 이상"},{"name":"천침","pct":"97.8%"},{"name":"교차","pct":"95.3%"},{"name":"강화","pct":"94.0%"}],"무기":[{"group":"무기"},{"name":"바위 칼날","pct":"81.9%"},{"name":"죽음","pct":"11.7%"}],"엠블럼":[{"group":"엠블럼"},{"name":"해방","pct":"64.4%"},{"name":"영원한 밤","pct":"30.8%"}],"방어구":[{"group":"방어구"},{"name":"교차하는 사슬","pct":"41.7%"},{"name":"첫 번째 서약","pct":"21.2%"},{"name":"무너진 경계","pct":"69.1%"},{"name":"금 간 봉인","pct":"21.8%"},{"name":"별바라기","pct":"31.4%"},{"name":"잠들지 않는 불","pct":"22.4%"},{"name":"무한한 탐욕","pct":"76.6%"},{"name":"계승자","pct":"53.4%"},{"name":"승전","pct":"43.7%"},{"name":"오팔 성배","pct":"39.7%"},{"name":"용 사냥꾼","pct":"14.5%"}]},"sets":[{"name":"천침 · 교차 · 강화","mod":"개조 145","sg":"강타 연타 보조 이동","engrave":"세공 연타 › 이동·보조·강타","note":"09.07 세팅 (장신구는 10월 제보에 없음)","by":""}],"content_sets":[],"combos":[{"old":false,"when":"10월 보스","combo":"리버레이트(패시브 켜기) → 궁 → 버블 → 강 1 → 교차 → 버블 → 강 1 → 교차 → 버블 → 강 4 → 교차","note":"정정 첫 스타트는 4스가 아니라 리버레이트 패시브 켜기(제보자 정정 · 영상 댓글) · 궁으로 섬월 스택 → 강화 1스를 두 번(브레이크 타이밍에 따라 한 번) 쓴 뒤부터 강화는 무조건 4스 · 교차는 돌 때마다 최우선 · 제보자도 다른 제보와 교차 확인을 부탁","by":"데이안/도도한낫쵸"},{"old":true,"when":"09.07 천침·교차·강화 기준","combo":"오프닝 강화 1 스 → 이후 강화 4 스 + 교차","note":"","by":""}],"stat_goal":[],"tips":[],"vs_reports":[],"diff_note":null,"need":"더 필요한 제보 장신구·개조·세공 (10월 제보는 방어구·콤보만)"},"cross_check_1228":{"source_id":"erinndata-report","as_of":"2026-12-28","parts":{"장신구":[{"r":"교차","v":97.1,"d":2.6,"new":false},{"r":"천침","v":96.4,"d":1.4,"new":false},{"r":"강습","v":84,"d":28.8,"new":false}],"방어구":[{"r":"무한한 탐욕","v":66.1,"d":-10.5,"new":false},{"r":"무너진 경계","v":59.2,"d":-7.7,"new":false},{"r":"용 사냥꾼","v":48.1,"d":3.4,"new":false},{"r":"계승자","v":39.6,"d":-11.4,"new":false},{"r":"교차하는 사슬","v":27.7,"d":-6.0,"new":false}],"무기":[{"r":"죽음","v":37.8,"d":1.3,"new":false},{"r":"바위 칼날","v":33.3,"d":-10.1,"new":false}],"엠블럼":[{"r":"해방","v":53.7,"d":-10.8,"new":false},{"r":"영원한 밤","v":22.1,"d":0.1,"new":false}]},"line":"교차 · 천침 · 강습 — 굳힘 (3·4위 차이 68.8%p)"},"card_digest":{"combo":"보스|리버레이트→궁→버블→강 1→교차→버블→강 1→교차→버블→강 4→교차","content":"천침·교차·강화 개조 145","pet":"확인 중 (시즌2: 시츄·고양이·라쿤/치마곰)","patch":{"12_17":"밸런스 조정 없음"}}}}}
},{}],38:[function(require,module,exports){
module.exports={
  "levels": [
    {
      "level": 1,
      "required": 100,
      "cumulative": 0
    },
    {
      "level": 2,
      "required": 120,
      "cumulative": 100
    },
    {
      "level": 3,
      "required": 130,
      "cumulative": 220
    },
    {
      "level": 4,
      "required": 140,
      "cumulative": 350
    },
    {
      "level": 5,
      "required": 154,
      "cumulative": 490
    },
    {
      "level": 6,
      "required": 250,
      "cumulative": 644
    },
    {
      "level": 7,
      "required": 280,
      "cumulative": 894
    },
    {
      "level": 8,
      "required": 310,
      "cumulative": 1174
    },
    {
      "level": 9,
      "required": 350,
      "cumulative": 1484
    },
    {
      "level": 10,
      "required": 450,
      "cumulative": 1834
    },
    {
      "level": 11,
      "required": 825,
      "cumulative": 2284
    },
    {
      "level": 12,
      "required": 945,
      "cumulative": 3109
    },
    {
      "level": 13,
      "required": 1065,
      "cumulative": 4054
    },
    {
      "level": 14,
      "required": 1545,
      "cumulative": 5119
    },
    {
      "level": 15,
      "required": 1725,
      "cumulative": 6664
    },
    {
      "level": 16,
      "required": 3175,
      "cumulative": 8389
    },
    {
      "level": 17,
      "required": 3450,
      "cumulative": 11564
    },
    {
      "level": 18,
      "required": 3725,
      "cumulative": 15014
    },
    {
      "level": 19,
      "required": 4875,
      "cumulative": 18739
    },
    {
      "level": 20,
      "required": 7825,
      "cumulative": 23614
    },
    {
      "level": 21,
      "required": 11340,
      "cumulative": 31439
    },
    {
      "level": 22,
      "required": 12180,
      "cumulative": 42779
    },
    {
      "level": 23,
      "required": 12670,
      "cumulative": 54959
    },
    {
      "level": 24,
      "required": 14210,
      "cumulative": 67629
    },
    {
      "level": 25,
      "required": 15925,
      "cumulative": 81839
    },
    {
      "level": 26,
      "required": 19880,
      "cumulative": 97764
    },
    {
      "level": 27,
      "required": 20480,
      "cumulative": 117644
    },
    {
      "level": 28,
      "required": 21040,
      "cumulative": 138124
    },
    {
      "level": 29,
      "required": 23280,
      "cumulative": 159164
    },
    {
      "level": 30,
      "required": 25280,
      "cumulative": 182444
    },
    {
      "level": 31,
      "required": 26960,
      "cumulative": 207724
    },
    {
      "level": 32,
      "required": 27480,
      "cumulative": 234684
    },
    {
      "level": 33,
      "required": 28040,
      "cumulative": 262164
    },
    {
      "level": 34,
      "required": 29520,
      "cumulative": 290204
    },
    {
      "level": 35,
      "required": 30040,
      "cumulative": 319724
    },
    {
      "level": 36,
      "required": 30178,
      "cumulative": 349764
    },
    {
      "level": 37,
      "required": 30342,
      "cumulative": 379942
    },
    {
      "level": 38,
      "required": 30780,
      "cumulative": 410284
    },
    {
      "level": 39,
      "required": 31687,
      "cumulative": 441064
    },
    {
      "level": 40,
      "required": 32870,
      "cumulative": 472751
    }
  ],
  "bonusMultiplier": 1.33,
  "note": "시즌3: 생활 스킬 레벨 상한 37→40 (expTable 38~40은 에린넷 생활 계산기 /calculator/life 2026-12-30, 공식 노트 미표기)"
}
},{}],39:[function(require,module,exports){
module.exports=[
  {
    "shop": "던바튼",
    "skill": "대장",
    "item": "크레센트 엣지소드",
    "scrollCount": 3,
    "expPerScroll": 381,
    "materials": [
      {
        "name": "가죽+",
        "qty": 4
      },
      {
        "name": "강철괴",
        "qty": 4
      }
    ]
  },
  {
    "shop": "던바튼",
    "skill": "목공",
    "item": "그랜드 크로스보우",
    "scrollCount": 3,
    "expPerScroll": 381,
    "materials": [
      {
        "name": "목재+",
        "qty": 4
      },
      {
        "name": "강철괴",
        "qty": 4
      }
    ]
  },
  {
    "shop": "던바튼",
    "skill": "매직",
    "item": "로터스 힐링 완드",
    "scrollCount": 3,
    "expPerScroll": 381,
    "materials": [
      {
        "name": "목재+",
        "qty": 4
      },
      {
        "name": "강철괴",
        "qty": 4
      }
    ]
  },
  {
    "shop": "반호르",
    "skill": "대장",
    "item": "론 엣지소드S",
    "scrollCount": 3,
    "expPerScroll": 426,
    "materials": [
      {
        "name": "가죽+",
        "qty": 6
      },
      {
        "name": "합금강괴",
        "qty": 6
      }
    ]
  },
  {
    "shop": "반호르",
    "skill": "목공",
    "item": "라이트 크로스보우S",
    "scrollCount": 3,
    "expPerScroll": 426,
    "materials": [
      {
        "name": "상급 목재",
        "qty": 6
      },
      {
        "name": "강철괴",
        "qty": 6
      }
    ]
  },
  {
    "shop": "반호르",
    "skill": "매직",
    "item": "마블 힐링 완드S",
    "scrollCount": 3,
    "expPerScroll": 426,
    "materials": [
      {
        "name": "상급 목재",
        "qty": 6
      },
      {
        "name": "강철괴",
        "qty": 6
      }
    ]
  },
  {
    "shop": "이멘마하",
    "skill": "중갑",
    "item": "비늘 갑옷 신발S",
    "scrollCount": 3,
    "expPerScroll": 324,
    "materials": [
      {
        "name": "가죽+",
        "qty": 4
      },
      {
        "name": "합금강괴",
        "qty": 6
      }
    ]
  },
  {
    "shop": "이멘마하",
    "skill": "경갑",
    "item": "가죽 갑옷 신발S",
    "scrollCount": 3,
    "expPerScroll": 324,
    "materials": [
      {
        "name": "상급 가죽",
        "qty": 6
      },
      {
        "name": "강철괴",
        "qty": 4
      }
    ]
  },
  {
    "shop": "이멘마하",
    "skill": "천옷",
    "item": "전투복 신발S",
    "scrollCount": 3,
    "expPerScroll": 324,
    "materials": [
      {
        "name": "상급 옷감",
        "qty": 6
      },
      {
        "name": "강철괴",
        "qty": 4
      }
    ]
  },
  {
    "shop": "콜헨",
    "skill": "중갑",
    "item": "사슬 갑옷 신발",
    "scrollCount": 3,
    "expPerScroll": 285,
    "materials": [
      {
        "name": "가죽+",
        "qty": 2
      },
      {
        "name": "강철괴",
        "qty": 4
      }
    ]
  },
  {
    "shop": "콜헨",
    "skill": "경갑",
    "item": "두꺼운 가죽 갑옷 신발",
    "scrollCount": 3,
    "expPerScroll": 285,
    "materials": [
      {
        "name": "가죽+",
        "qty": 4
      },
      {
        "name": "강철괴",
        "qty": 2
      }
    ]
  },
  {
    "shop": "콜헨",
    "skill": "천옷",
    "item": "두꺼운 전투복 신발",
    "scrollCount": 3,
    "expPerScroll": 285,
    "materials": [
      {
        "name": "옷감+",
        "qty": 4
      },
      {
        "name": "강철괴",
        "qty": 2
      }
    ]
  }
]

},{}],40:[function(require,module,exports){
module.exports={
  "123": [
    {
      "job": "마법사",
      "note": "운석/우레/서리가시, 원소방해강타"
    },
    {
      "job": "수도사",
      "note": "뇌해정, 등불/인과/뇌정, 연타보조이동방해"
    }
  ],
  "124": [
    {
      "job": "검방",
      "note": "맹돌"
    }
  ],
  "125": [
    {
      "job": "전격술사",
      "note": "천도섬"
    },
    {
      "job": "대검전사",
      "note": "마이너빌드-회반광"
    }
  ],
  "134": [
    {
      "job": "도적",
      "note": "독딜위주"
    },
    {
      "job": "힐러",
      "note": "물광서"
    },
    {
      "job": "마법사",
      "note": "단일딜"
    },
    {
      "job": "음유시인",
      "note": "무아/합주/변주, 방해보조연타강타, 변주-급습"
    }
  ],
  "135": [
    {
      "job": "화염술사",
      "note": "청"
    },
    {
      "job": "궁수"
    },
    {
      "job": "사제",
      "note": "딜, 서먼링커 사용"
    },
    {
      "job": "댄서"
    },
    {
      "job": "기사",
      "note": "돌파·맹공 세팅용, 용기/돌파/지진, 강타보조생존연타소환"
    }
  ],
  "136": [
    {
      "job": "장궁병",
      "note": "시즌0빌드"
    },
    {
      "job": "화염술사",
      "note": "분출/청염/폭격, 원소강타연타방해"
    }
  ],
  "145": [
    {
      "job": "기사",
      "note": "돌격명, 용기/돌파/격돌, 강타보조연타"
    }
  ],
  "146": [
    {
      "job": "빙결술사"
    }
  ],
  "156": [
    {
      "job": "화염술사",
      "note": "잿더미, 분출/잿더미/불기둥, 원소강타연타"
    },
    {
      "job": "격투가",
      "note": "약점"
    },
    {
      "job": "전격술사"
    },
    {
      "job": "듀얼블레이드"
    },
    {
      "job": "궁수",
      "note": "닻/매/날렵함, 강타언타방해, 오토 광역"
    },
    {
      "job": "대검전사",
      "note": "마이너빌드-회광봉"
    },
    {
      "job": "기사",
      "note": "용기/돌파/? 잔영세팅"
    }
  ],
  "234": [
    {
      "job": "석궁사수"
    },
    {
      "job": "검방",
      "note": "붕극"
    },
    {
      "job": "음유시인"
    },
    {
      "job": "도적",
      "note": "스킬 딜위주, 덫/폭발/땅거미, 방해강타연타"
    }
  ],
  "235": [
    {
      "job": "사제",
      "note": "날개사용"
    },
    {
      "job": "악사",
      "note": "흉매종, 조율/순환/매혹, 방해연타보조"
    }
  ],
  "245": [
    {
      "job": "암흑술사",
      "note": "구속/광기/절제, 소환방해연타보조"
    },
    {
      "job": "전격술사",
      "note": "섬광/도관/폭풍우, 원소강타보조방해보조쿨"
    }
  ],
  "246": [
    {
      "job": "전사",
      "note": "붕괴/극점/맹공, 강타방해이동보조생존, 궁극기"
    }
  ],
  "256": [
    {
      "job": "전격술사",
      "note": "섬광/도관/천둥"
    }
  ],
  "345": [
    {
      "job": "검술사",
      "note": "3스 자주쓸때"
    },
    {
      "job": "악사",
      "note": "조속종, 조율/속주/종장, 방해강타연타"
    },
    {
      "job": "힐러",
      "note": "물결or고동/광륜 개화, 광륜/가호/물결, 보조연타보조쿨소환"
    }
  ],
  "346": [
    {
      "job": "장궁병",
      "note": "초내돌"
    }
  ],
  "356": [
    {
      "job": "댄서",
      "note": "연구중빌드-최고점 딜 연구중, 전환/발걸음/환호, 연타이동강타보조"
    }
  ],
  "456": [
    {
      "job": "대검전사",
      "note": "회탄광, 탄력/광전사/반격, 강타보조강타쿨보조쿨"
    },
    {
      "job": "격투가",
      "note": "격파, 전진/강격/승천, 강타이동보조"
    },
    {
      "job": "검술사",
      "note": "3스 안쓸때, 관통/평정/일섬, 강타연타이동보조"
    },
    {
      "job": "빙결술사",
      "note": "빙하/북풍/설원, 원소소환생존강타"
    },
    {
      "job": "듀얼블레이드",
      "note": "천침/교차/강화, 연타이동강타보조"
    }
  ]
}

},{}],41:[function(require,module,exports){

/**
 * index.js
 * ---------
 * 빌드 엔트리 포인트.
 */

var GoombaBot = require("./core/config.js").GoombaBot;
var GoombaBotConfig = require("./core/config.js").GoombaBotConfig;

require("./commands/search.js");
require("./commands/market.js");
require("./commands/resistance.js");
require("./commands/jobguide.js");
require("./commands/maintenance.js");
require("./commands/homework.js");
require("./commands/officialnews.js");
require("./commands/scroll.js");
require("./commands/fun.js");
require("./commands/admin.js");
require("./commands/botcontrol.js");
require("./commands/bossguide.js");
require("./commands/gathering.js");
require("./commands/multiplier.js");

// Runs in the entry module after providers and router have been loaded.
GoombaBot.registerCommand("데이터상태", {
  category: "관리자", adminOnly: true,
  summary: "도감의 실시간/보관본 사용 상태 확인", usage: ["!데이터상태"],
  execute: function (chat) {
    var all = GoombaBot.catalogFallback.sources(), lines = ["도감 데이터 상태 / " + GoombaBotConfig.buildVersion];
    var found = false;
    for (var path in all) {
      if (!all.hasOwnProperty(path)) continue;
      found = true;
      lines.push(path + ": " + (all[path].source === "snapshot" ? "GitHub 보관본 / 수집 " + all[path].fetchedAt : "실시간 응답 / 확인 " + all[path].checkedAt));
    }
    if (!found) lines.push("아직 도감을 조회하지 않았습니다. !룬 태초 등을 먼저 실행하세요.");
    if (GoombaBot.provider && GoombaBot.provider.runeSourceInfo) {
      var ri = GoombaBot.provider.runeSourceInfo();
      if (ri && ri.source !== "none") lines.push("룬 데이터: " + ri.count + "건 / " + (ri.source === "embedded" ? "내장 최신본(2,148건)" : (ri.source === "live" ? "실시간 응답" : "캐시(" + ri.source + ")")));
    }
    lines.push("보관본은 수집 후 7일 이내만 신규 로딩합니다. 시세/공지/아이템 목록에는 적용하지 않습니다.");
    chat.reply(lines.join("\n"));
  }
});
var catalogOriginalDispatch = GoombaBot.dispatchCommand;
GoombaBot.dispatchCommand = function (chat) {
  GoombaBot._catalogUsed = {};
  try { return catalogOriginalDispatch(chat); }
  finally {
    var catalogNotes = GoombaBot.catalogFallback.notes();
    if (catalogNotes.length) chat.reply(catalogNotes.join("\n"));
  }
};

// ===== INITIALIZATION ================================================
if (typeof GoombaBotRuntime !== "undefined") {
  GoombaBotRuntime.dispatchCommand = GoombaBot.dispatchCommand;
  GoombaBotRuntime.dispatchTick = GoombaBot.dispatchTick;
  GoombaBotRuntime.dispatchMessage = GoombaBot.dispatchMessage;
  GoombaBotRuntime.GoombaBot = GoombaBot;
  // ⚠️ 2026-12-30-s3-v2 - 로더 모드에서는 GoombaBot.bot 이 설정되지 않아 모니터
  // (점검·공식공지·어구·심구 알림)가 bot.send 에서 조용히 실패하고 있었다.
  // BotManager 는 메신저봇R 전역이라 getCurrentBot() 으로 연결해 둔다.
  if (!GoombaBot.bot) {
    try {
      if (typeof BotManager !== "undefined" && BotManager && typeof BotManager.getCurrentBot === "function") {
        GoombaBot.bot = BotManager.getCurrentBot();
      }
    } catch (eBot) { GoombaBot.log("로더 모드 bot 연결 실패: " + eBot); }
  }
  GoombaBot.log(
    "GoombaBot(로더 모드) 갱신 완료 - 명령어 " + Object.keys(GoombaBot.commands).length +
    "개, 모니터 " + GoombaBot.monitors.length + "개"
  );
} else {
  GoombaBot.bot = BotManager.getCurrentBot();
  GoombaBot.bot.setCommandPrefix(GoombaBotConfig.commandPrefix);
  GoombaBot.bot.addListener(Event.COMMAND, GoombaBot.dispatchCommand);
  GoombaBot.bot.addListener(Event.TICK, GoombaBot.dispatchTick);

  // ⚠️ !어구감시 시작의 "다음 시간을 입력해주세요" 대화 흐름을 위해 일반 메시지도
  // 받아야 한다. 이 메신저봇R 버전에 Event.MESSAGE가 없거나 다르면 여기서 조용히
  // 실패하고, 나머지 기능(!명령어들)은 전혀 영향 없이 정상 동작한다.
  try {
    GoombaBot.bot.addListener(Event.MESSAGE, GoombaBot.dispatchMessage);
  } catch (messageListenerError) {
    GoombaBot.log("Event.MESSAGE 등록 실패(어구감시 대화형 입력 비활성) - 원인: " + messageListenerError);
  }

  GoombaBot.log(
    "GoombaBot 초기화 완료 - 명령어 " + Object.keys(GoombaBot.commands).length +
    "개, 모니터 " + GoombaBot.monitors.length + "개 등록됨 (prefix: " + GoombaBotConfig.commandPrefix + ")"
  );
}

// ===== 자체 백그라운드 타이머 (2027-01-02-s3-v2.3.3) =================================
// ⚠️ 실기기(메신저봇R)에서 Event.TICK 이 전혀 돌지 않아, 누군가 "!명령어"를 칠 때(Event.COMMAND)
// 만 dispatchTick 이 실행됐다 → 그 사이에 쌓인 공지·점검·어구 알림이 다음 명령어 입력 순간
// 한꺼번에 쏟아졌다(2027-01-02 18:49 길드방 신고: !시세 냥무기 입력 직후 신년 공지·이벤트
// 2건이 뒤늦게 도착).
// 수아 님 조건("자동 업데이트 구조만 유지")에 맞춰 loader.js 는 건드리지 않고, main.js 가
// 로드될 때마다 Java 데몬 스레드(java.util.Timer)를 하나 띄워 60초마다 dispatchTick() 을
// 직접 호출한다.
// · !로더업데이트 로 main.js 가 다시 로드되면 이전 타이머를 먼저 cancel() 하고 세대 번호
//   (_bgTimerGen)를 올려서 구 타이머/스레드가 절대 남아 돌지 않게 한다(중복 알림 방지).
// · Timer 가 실패하면 java.lang.Thread + sleep(1초씩) 폴백.
// · 모든 예외는 try/catch 로 삼켜 타이머 스레드가 한 번의 오류로 죽지 않게 한다.
(function () {
  var BG_TIMER_NAME = "GoombaBotBgTick";
  var BG_INITIAL_DELAY_MS = 20000; // 로드 후 20초 뒤 첫 틱(15~30초 범위)
  var BG_INTERVAL_MS = 60000;      // 이후 60초마다
  var BG_THREAD_SLICE_MS = 1000;   // 폴백 스레드는 1초씩 자다가 세대 번호를 확인한다

  var host = (typeof GoombaBotRuntime !== "undefined" && GoombaBotRuntime) ? GoombaBotRuntime : GoombaBot;

  // 1) 이전 로드에서 남은 타이머가 있으면 먼저 안전하게 취소한다(중복 실행 방지).
  try {
    var prev = host._bgTimer;
    if (prev) {
      if (prev.task && typeof prev.task.cancel === "function") { try { prev.task.cancel(); } catch (eTc) {} }
      if (prev.timer && typeof prev.timer.cancel === "function") { try { prev.timer.cancel(); } catch (eTl) {} }
      if (prev.timer && typeof prev.timer.purge === "function") { try { prev.timer.purge(); } catch (eTp) {} }
      if (prev.thread && typeof prev.thread.interrupt === "function") { try { prev.thread.interrupt(); } catch (eTi) {} }
    }
  } catch (eCancelPrev) {
    try { GoombaBot.log("이전 배경타이머 정리 중 오류: " + eCancelPrev); } catch (ignoreCancel) {}
  }
  var myGen = (host._bgTimerGen || 0) + 1;
  host._bgTimerGen = myGen;
  host._bgTimer = null;

  var state = {
    gen: myGen,
    mode: "none",       // "timer" | "thread" | "none"
    running: false,
    intervalMs: BG_INTERVAL_MS,
    initialDelayMs: BG_INITIAL_DELAY_MS,
    startedAt: Date.now(),
    tick: 0,            // 타이머가 dispatchTick 을 호출한 횟수
    skipped: 0,         // dispatchTick 이 재진입 락에 막혀 건너뛴 횟수
    lastAt: 0,          // 마지막으로 dispatchTick 을 부른 시각
    lastOkAt: 0,
    lastError: null,
    errCount: 0
  };
  host._bgTimerState = state;
  GoombaBot._bgTimerState = state;

  function bgIsCurrentGen() { return host._bgTimerGen === myGen; }

  function bgLog(msg) {
    try { GoombaBot.log("[배경타이머] " + msg); } catch (eLog) {}
  }

  /** 다른 스레드(Timer 스레드)에서 JS 함수를 부를 때 Rhino Context 가 없으면
   *  "No Context associated with current Thread" 로 실패할 수 있어, Context 가 있으면
   *  잠깐 enter 해서 부르고 반드시 exit 한다(Context 클래스가 없으면 그냥 부른다). */
  function bgCallWithContext(fn) {
    var entered = false;
    try {
      if (typeof Packages !== "undefined" && Packages && Packages.org && Packages.org.mozilla &&
          Packages.org.mozilla.javascript && Packages.org.mozilla.javascript.Context) {
        Packages.org.mozilla.javascript.Context.enter();
        entered = true;
      }
    } catch (eEnter) { entered = false; }
    try {
      return fn();
    } finally {
      if (entered) { try { Packages.org.mozilla.javascript.Context.exit(); } catch (eExit) {} }
    }
  }

  /** 타이머/스레드가 60초마다 부르는 실제 틱. 구 세대면 아무것도 하지 않는다. */
  function bgRunTick() {
    if (!bgIsCurrentGen()) return false;
    state.tick++;
    state.lastAt = Date.now();
    try {
      var fn = null;
      if (typeof GoombaBotRuntime !== "undefined" && GoombaBotRuntime && typeof GoombaBotRuntime.dispatchTick === "function") {
        fn = GoombaBotRuntime.dispatchTick;
      } else if (typeof GoombaBot.dispatchTick === "function") {
        fn = GoombaBot.dispatchTick;
      }
      if (!fn) throw new Error("dispatchTick 을 찾지 못했습니다");
      var didRun = bgCallWithContext(function () { return fn(); });
      if (didRun === false) state.skipped++;
      state.lastOkAt = Date.now();
      state.lastError = null;
      return true;
    } catch (eTick) {
      state.errCount++;
      state.lastError = "tick 오류: " + eTick;
      bgLog("틱 실행 중 오류(타이머는 계속 돕니다): " + eTick);
      return false;
    }
  }

  /** 진단용 한 줄(!버전 / !진단 / !틱진단에서 사용) */
  GoombaBot._bgTimerStatusLine = function () {
    var s = GoombaBot._bgTimerState || host._bgTimerState;
    if (!s) return "배경타이머: 정보 없음";
    if (!s.running || s.mode === "none") {
      return "배경타이머: OFF (" + (s.lastError ? String(s.lastError).substring(0, 120) : "시작 안 됨") + ")";
    }
    var lastDesc = s.lastAt ? (Math.max(0, Math.round((Date.now() - s.lastAt) / 1000)) + "초 전") : "아직 없음";
    return "배경타이머: ON (" + Math.round(s.intervalMs / 1000) + "s, tick=" + s.tick + ", last=" + lastDesc +
      (s.errCount ? ", err=" + s.errCount : "") + ")";
  };

  function bgStartTimer() {
    var timer = new Packages.java.util.Timer(BG_TIMER_NAME, true); // daemon 스레드
    var task = new Packages.java.util.TimerTask({
      run: function () {
        try {
          bgRunTick();
        } catch (eRun) {
          try { state.errCount++; state.lastError = "타이머 태스크 오류: " + eRun; } catch (ignoreRunError) {}
        }
      }
    });
    timer.schedule(task, BG_INITIAL_DELAY_MS, BG_INTERVAL_MS);
    host._bgTimer = { type: "timer", timer: timer, task: task, gen: myGen };
    state.mode = "timer";
    state.running = true;
    bgLog("ON (java.util.Timer, 첫 틱 " + Math.round(BG_INITIAL_DELAY_MS / 1000) + "초 뒤, 이후 " + Math.round(BG_INTERVAL_MS / 1000) + "초마다)");
  }

  function bgStartThread() {
    var runnable = new Packages.java.lang.Runnable({
      run: function () {
        try {
          var waited = 0;
          while (waited < BG_INITIAL_DELAY_MS) {
            if (!bgIsCurrentGen()) return;
            Packages.java.lang.Thread.sleep(BG_THREAD_SLICE_MS);
            waited += BG_THREAD_SLICE_MS;
          }
          while (bgIsCurrentGen()) {
            bgRunTick();
            var slept = 0;
            while (slept < BG_INTERVAL_MS && bgIsCurrentGen()) {
              Packages.java.lang.Thread.sleep(BG_THREAD_SLICE_MS);
              slept += BG_THREAD_SLICE_MS;
            }
          }
        } catch (eThread) {
          try {
            if (bgIsCurrentGen()) {
              state.errCount++;
              state.lastError = "폴백 스레드 오류: " + eThread;
              bgLog("폴백 스레드 오류: " + eThread);
            }
          } catch (ignoreThreadError) {}
        }
      }
    });
    var thread = new Packages.java.lang.Thread(runnable);
    try { thread.setDaemon(true); } catch (eDaemon) {}
    try { thread.setName(BG_TIMER_NAME); } catch (eName) {}
    thread.start();
    host._bgTimer = { type: "thread", thread: thread, gen: myGen };
    state.mode = "thread";
    state.running = true;
    bgLog("ON (Thread 폴백, 첫 틱 " + Math.round(BG_INITIAL_DELAY_MS / 1000) + "초 뒤, 이후 " + Math.round(BG_INTERVAL_MS / 1000) + "초마다)");
  }

  try {
    bgStartTimer();
  } catch (eTimer) {
    state.lastError = "Timer 실패: " + eTimer;
    bgLog("java.util.Timer 시작 실패 → Thread 폴백 시도: " + eTimer);
    try {
      bgStartThread();
    } catch (eThreadFallback) {
      state.mode = "none";
      state.running = false;
      state.errCount++;
      state.lastError = "타이머 시작 실패: " + eThreadFallback;
      bgLog("Thread 폴백도 실패: " + eThreadFallback);
    }
  }
})();




},{"./commands/admin.js":1,"./commands/bossguide.js":2,"./commands/botcontrol.js":3,"./commands/fun.js":4,"./commands/gathering.js":5,"./commands/homework.js":6,"./commands/jobguide.js":7,"./commands/maintenance.js":8,"./commands/market.js":9,"./commands/multiplier.js":10,"./commands/officialnews.js":11,"./commands/resistance.js":12,"./commands/scroll.js":13,"./commands/search.js":14,"./core/config.js":17}]},{},[41]);
