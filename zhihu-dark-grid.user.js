// ==UserScript==
// @name         知乎暗色网格首页
// @namespace    https://github.com/Elijah-Neverdie/zhihu-dark-grid
// @version      3.6.25
// @description  去顶栏九宫格工具栏；文章页暗色全宽；评论藏图只留小按钮；悬停预览可滚轮缩放；藏图记忆；启动无闪
// @author       Elijah-Neverdie
// @homepageURL  https://github.com/Elijah-Neverdie/zhihu-dark-grid
// @supportURL   https://github.com/Elijah-Neverdie/zhihu-dark-grid/issues
// @updateURL    https://raw.githubusercontent.com/Elijah-Neverdie/zhihu-dark-grid/master/zhihu-dark-grid.user.js
// @downloadURL  https://raw.githubusercontent.com/Elijah-Neverdie/zhihu-dark-grid/master/zhihu-dark-grid.user.js
// @match        https://www.zhihu.com/*
// @match        https://zhuanlan.zhihu.com/*
// @run-at       document-start
// @inject-into  page
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @connect      www.zhihu.com
// @connect      zhuanlan.zhihu.com
// @connect      api.zhihu.com
// @connect      127.0.0.1
// 架构：样式/网格核心已抽至 dark-grid-shared.user.js，供 Quora 子插件 @require；知乎脚本将逐步迁移至共享核心。
// ==/UserScript==

(function () {
  "use strict";

  const isHome = () => {
    if (location.hostname.includes("zhuanlan")) return false;
    const p = location.pathname.replace(/\/+$/, "") || "/";
    if (
      p.startsWith("/notifications") ||
      p.startsWith("/messages") ||
      p.startsWith("/inbox") ||
      p.startsWith("/creator") ||
      p.startsWith("/people") ||
      p.startsWith("/question") ||
      p.startsWith("/answer") ||
      p.startsWith("/pin") ||
      p.startsWith("/collection") ||
      p.startsWith("/settings") ||
      p.startsWith("/search") ||
      p === "/hot" ||
      p.startsWith("/hot/")
    ) {
      return false;
    }
    return p === "/" || p === "/follow" || p.startsWith("/follow/");
  };

  const isArticlePage = () => {
    if (location.hostname.includes("zhuanlan")) {
      return /^\/p\//.test(location.pathname);
    }
    const p = location.pathname.replace(/\/+$/, "") || "/";
    return p.startsWith("/question") || p.startsWith("/answer") || /^\/pin\/\d+/.test(p);
  };

  // document-start：首页盖一层无文字骨架屏，直到信息流首批卡片渲染完成；文章页直接套原站暗色主题
  const ART_CLASS = "zh-dg-art";
  const BOOT_ID = "zh-dg-boot";
  // 旧版「图片」开关留下的值不再参与排版，读到就清掉，避免以后误用。
  const IMG_LAYOUT_KEY = "zh-dg-img-layout";
  const IMG_PAIR_GAP = 12;

  function forgetImgLayoutPref() {
    try {
      localStorage.removeItem(IMG_LAYOUT_KEY);
    } catch (_) {}
    document.documentElement.removeAttribute("data-zh-img-layout");
  }

  function bootColsGuess() {
    let n = 0;
    try {
      n = Math.round(Number(localStorage.getItem("zh-dg-cols")));
    } catch (_) {}
    if (!(n >= 3 && n <= 8)) {
      n = Math.floor(((window.innerWidth || 1400) - 300) / 294);
    }
    return Math.min(8, Math.max(3, n || 4));
  }

  function removeBootShield(immediate) {
    document.documentElement.classList.remove("zh-dg-boot-home");
    const el = document.getElementById(BOOT_ID);
    if (!el) return;
    if (immediate) {
      el.remove();
      return;
    }
    el.classList.add("is-out");
    setTimeout(() => el.remove(), 220);
  }

  function whenRoot(fn) {
    if (document.documentElement) {
      fn();
      return;
    }
    const mo = new MutationObserver(() => {
      if (!document.documentElement) return;
      mo.disconnect();
      fn();
    });
    mo.observe(document, { childList: true });
  }

  whenRoot(function installBootShield() {
    const home = isHome();
    const article = isArticlePage();
    if (!home && !article) return;
    const root = document.documentElement;
    if (article) {
      root.classList.add(ART_CLASS);
      forgetImgLayoutPref();
      if (getHideImgs()) root.classList.add("zh-dg-hide-imgs");
      if (!root.hasAttribute("data-theme")) root.setAttribute("data-theme", "dark");
    }
    if (document.getElementById("zh-dg-boot-style")) return;
    const st = document.createElement("style");
    st.id = "zh-dg-boot-style";
    st.textContent = `
html.zh-dg-boot-home,html.zh-dg-boot-home body,html.zh-dg-art,html.zh-dg-art body{background:#141414!important;color:#e8e8e8!important}
#zh-dg-boot{
  position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#141414;
  display:flex;gap:14px;padding:10px 20px;box-sizing:border-box;overflow:hidden;opacity:1;transition:opacity .2s ease
}
#zh-dg-boot.is-out{opacity:0;pointer-events:none}
#zh-dg-boot .b-cols{flex:1 1 auto;min-width:0;display:flex;gap:10px;align-items:flex-start}
#zh-dg-boot .b-col{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:10px}
#zh-dg-boot .b-card,#zh-dg-boot .b-sq,#zh-dg-boot .b-hot{
  border-radius:10px;background:linear-gradient(90deg,#1e1e1e 0%,#2a2a2a 50%,#1e1e1e 100%);
  background-size:200% 100%;animation:zhDgBootShimmer 1.2s linear infinite
}
#zh-dg-boot .b-col:nth-child(odd) .b-card:nth-child(1){height:230px}
#zh-dg-boot .b-col:nth-child(odd) .b-card:nth-child(2){height:150px}
#zh-dg-boot .b-col:nth-child(odd) .b-card:nth-child(3){height:260px}
#zh-dg-boot .b-col:nth-child(odd) .b-card:nth-child(4){height:190px}
#zh-dg-boot .b-col:nth-child(even) .b-card:nth-child(1){height:170px}
#zh-dg-boot .b-col:nth-child(even) .b-card:nth-child(2){height:250px}
#zh-dg-boot .b-col:nth-child(even) .b-card:nth-child(3){height:140px}
#zh-dg-boot .b-col:nth-child(even) .b-card:nth-child(4){height:240px}
#zh-dg-boot .b-side{flex:0 0 240px;width:240px;display:flex;flex-direction:column;gap:10px}
#zh-dg-boot .b-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:10px;border-radius:12px;background:#1e1e1e}
#zh-dg-boot .b-sq{aspect-ratio:1;width:90%;justify-self:center}
#zh-dg-boot .b-hot{height:320px;border-radius:12px}
@keyframes zhDgBootShimmer{from{background-position:200% 0}to{background-position:-200% 0}}
@media(max-width:900px){#zh-dg-boot .b-side{display:none}}
`;
    root.appendChild(st);

    if (home) {
      root.classList.add("zh-dg-boot-home");
      const cols = bootColsGuess();
      const ov = document.createElement("div");
      ov.id = BOOT_ID;
      let h = '<div class="b-cols">';
      for (let i = 0; i < cols; i++) h += '<div class="b-col"><i class="b-card"></i><i class="b-card"></i><i class="b-card"></i><i class="b-card"></i></div>';
      h += '</div><div class="b-side"><div class="b-grid">';
      for (let i = 0; i < 9; i++) h += '<i class="b-sq"></i>';
      h += '</div><i class="b-hot"></i></div>';
      ov.innerHTML = h;
      root.appendChild(ov);
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (!isHome()) {
          clearInterval(iv);
          removeBootShield(true);
          return;
        }
        const ready = document.querySelector("#zh-dg-grid .zh-dg-card");
        if (ready || Date.now() - t0 > 9000) {
          clearInterval(iv);
          removeBootShield(false);
        }
      }, 50);
    }
  });

  const feedKind = () => {
    const p = location.pathname.replace(/\/+$/, "") || "/";
    if (p === "/follow" || p.startsWith("/follow/")) return "follow";
    return "recommend";
  };

  const feedKindFromUrl = (url) => {
    const s = String(url || "");
    // 关注页实际走 /api/v3/moments，不是 topstory/follow
    if (/\/api\/v3\/moments(?:\?|$)/i.test(s) || /topstory\/follow/i.test(s)) return "follow";
    if (/topstory\/hot/i.test(s)) return "hot";
    return "recommend";
  };

  function isFeedApiUrl(url) {
    const s = String(url || "");
    if (/\/api\/v3\/moments(?:\?|$)/i.test(s)) return true;
    return /api\/v3\/feed\/topstory\/(recommend|follow|hot)/i.test(s);
  }

  function flattenFeedPayload(json) {
    if (!json || !Array.isArray(json.data)) return [];
    const out = [];
    for (const entry of json.data) {
      if (!entry) continue;
      if (entry.type === "feed_group" && Array.isArray(entry.list)) {
        for (const sub of entry.list) if (sub) out.push(sub);
      } else {
        out.push(entry);
      }
    }
    return out;
  }

  const feedState = {
    nextUrl: null,
    sessionToken: null,
    afterId: null,
    page: 1,
    ended: false,
    loading: false,
    intercepted: 0,
  };

  function dbg(payload) {
    try {
      if (typeof GM_xmlhttpRequest === "function") {
        GM_xmlhttpRequest({
          method: "POST",
          url: "http://127.0.0.1:8767/",
          headers: { "Content-Type": "application/json" },
          data: JSON.stringify({ ...payload, href: location.href, t: Date.now() }),
          anonymous: true,
        });
      }
    } catch (_) {}
  }

  function getXsrf() {
    const m = document.cookie.match(/(?:^|;\s*)_xsrf=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function remember(json, requestUrl) {
    if (!json || typeof json !== "object") return;
    const urlKind = feedKindFromUrl(requestUrl);
    const cur = feedKind();
    if (urlKind !== cur && urlKind !== "hot") return;
    feedState.intercepted += 1;
    if (json.paging?.next) feedState.nextUrl = json.paging.next;
    if (json.paging?.is_end) feedState.ended = true;
    try {
      const u = new URL(requestUrl || feedState.nextUrl || "", location.origin);
      const st = u.searchParams.get("session_token");
      const after = u.searchParams.get("after_id");
      const pn = u.searchParams.get("page_number");
      if (st) feedState.sessionToken = st;
      if (after != null) feedState.afterId = after;
      if (pn) feedState.page = Number(pn) || feedState.page;
    } catch (_) {}
    const flat = flattenFeedPayload(json);
    if (flat.length) {
      window.dispatchEvent(new CustomEvent("zh-dg-data", { detail: { data: flat, paging: json.paging } }));
    }
  }

  const _fetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : input && input.url;
    const p = _fetch(input, init);
    if (url && isFeedApiUrl(url)) {
      p.then((res) => {
        res
          .clone()
          .json()
          .then((j) => remember(j, String(url)))
          .catch(() => {});
      }).catch(() => {});
    }
    return p;
  };
  const _open = XMLHttpRequest.prototype.open;
  const _send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__zhUrl = url;
    return _open.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (this.__zhUrl && isFeedApiUrl(this.__zhUrl)) {
      this.addEventListener("load", () => {
        try {
          remember(JSON.parse(this.responseText), String(this.__zhUrl));
        } catch (_) {}
      });
    }
    return _send.apply(this, arguments);
  };

  function buildNextUrl() {
    if (feedState.nextUrl) return feedState.nextUrl;
    const kind = feedKind();
    if (kind === "follow") {
      const u = new URL("https://www.zhihu.com/api/v3/moments");
      u.searchParams.set("desktop", "true");
      u.searchParams.set("limit", "10");
      return u.toString();
    }
    const u = new URL("https://www.zhihu.com/api/v3/feed/topstory/recommend");
    u.searchParams.set("desktop", "true");
    u.searchParams.set("limit", "10");
    u.searchParams.set("action", "down");
    u.searchParams.set("page_number", String((feedState.page || 1) + 1));
    if (feedState.sessionToken) u.searchParams.set("session_token", feedState.sessionToken);
    u.searchParams.set(
      "after_id",
      String(feedState.afterId != null ? feedState.afterId : Math.max((window.__ZH_DG_COUNT__ || 6) - 1, 5))
    );
    return u.toString();
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign(
      {
        Accept: "application/json, text/plain, */*",
        "X-Requested-With": "fetch",
      },
      options.headers || {}
    );
    const xsrf = getXsrf();
    if (xsrf) {
      headers["X-Xsrftoken"] = xsrf;
      headers["x-xsrftoken"] = xsrf;
    }
    const method = (options.method || "GET").toUpperCase();
    try {
      const res = await _fetch(url, {
        credentials: "include",
        ...options,
        headers,
      });
      const raw = await res.text();
      let json = null;
      try {
        json = raw ? JSON.parse(raw) : null;
      } catch (_) {}
      if (!res.ok) {
        const msg =
          (json && (json.error?.message || json.message || json.msg)) ||
          "HTTP " + res.status;
        throw new Error(msg);
      }
      return json != null ? json : raw;
    } catch (err) {
      // 跨域 api.zhihu.com 等：回退 GM
      if (typeof GM_xmlhttpRequest !== "function") throw err;
      return await new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method,
          url: String(url),
          headers,
          data: options.body,
          anonymous: false,
          onload: (r) => {
            let json = null;
            try {
              json = r.responseText ? JSON.parse(r.responseText) : null;
            } catch (_) {}
            if (r.status >= 200 && r.status < 300) {
              resolve(json != null ? json : r.responseText);
              return;
            }
            reject(
              new Error(
                (json && (json.error?.message || json.message || json.msg)) ||
                  "HTTP " + r.status
              )
            );
          },
          onerror: () => reject(err),
        });
      });
    }
  }

  async function fetchMore() {
    if (feedState.loading || feedState.ended) {
      return { ok: false, reason: feedState.ended ? "ended" : "loading" };
    }
    feedState.loading = true;
    try {
      const url = buildNextUrl();
      const json = await apiFetch(url);
      remember(json, url);
      feedState.page = (feedState.page || 1) + 1;
      dbg({ event: "fetchMore", dataLen: json.data?.length, totalHint: window.__ZH_DG_COUNT__ });
      return { ok: true, json };
    } catch (e) {
      dbg({ event: "fetchMoreError", error: String(e && e.message || e) });
      return { ok: false, reason: String(e && e.message || e) };
    } finally {
      feedState.loading = false;
    }
  }

  function articleImageLayoutCss() {
    const roots = [".Post-RichTextContainer", ".RichContent-inner", ".QuestionRichText", ".PinItem .RichText"];
    const rich = [".Post-RichText", ".RichContent-inner .RichText", ".QuestionRichText .RichText", ".PinItem .RichText"];
    const chromeSkip =
      ":not(:where(.LinkCard, .RichText-LinkCard, .Comments-container, .CommentList, .CommentItem, .CommentContent, .Popover, .Modal-wrapper, .Avatar, .ztext-math, .Formula, [data-eeimg='1'], [data-draft-type='link-card']) *)";
    const notFormula = ":not(.ztext-math):not(.Formula-image):not([eeimg])";
    const figureTail = "figure:has(> img, > a > img, > picture > img)" + chromeSkip;
    const imgTail = "figure img" + chromeSkip + notFormula;
    const join = (list, tail) => list.map((root) => `html.zh-dg-art ${root}${tail ? " " + tail : ""}`).join(",\n");
    return `
/* 文内图片默认原大环绕；宽图由脚本缩到正文 2/3，或与下一张并排铺满 */
${join(rich)}{display:flow-root!important}
${join(roots, "p")},
${join(roots, "li")},
${join(roots, "blockquote")}{overflow:visible!important}
${join(roots, figureTail)}{
  float:left!important;clear:left!important;display:block!important;width:fit-content!important;
  max-width:100%!important;height:auto!important;margin:0.2em 1.15em 0.65em 0!important;
  shape-outside:margin-box
}
${join(roots, imgTail)}{
  display:block!important;width:auto!important;max-width:100%!important;height:auto!important;
  float:none!important;object-fit:contain
}
html.zh-dg-art .zh-dg-img-pair{
  display:flex;align-items:flex-start;justify-content:flex-start;gap:${IMG_PAIR_GAP}px;
  width:100%;clear:both;box-sizing:border-box;margin:0.45em 0 0.35em;float:none!important
}
html.zh-dg-art .zh-dg-img-pair-after{display:block;clear:both;width:100%;margin:0.35em 0 0.8em}
html.zh-dg-art .zh-dg-img-pair-cell{flex:0 0 auto;min-width:0;max-width:100%}
${join(roots, ".zh-dg-img-pair figure")}{
  float:none!important;clear:none!important;shape-outside:none!important;
  width:100%!important;max-width:100%!important;margin:0!important
}
${join(roots, ".zh-dg-img-pair .zh-dg-img-pair-cell")}{
  float:none!important;clear:none!important;min-width:0;max-width:100%
}
html.zh-dg-art .zh-dg-img-pair{width:100%!important;max-width:100%!important}
${join(roots, ".zh-dg-img-pair img")}{
  display:block!important;width:100%!important;max-width:100%!important;height:auto!important;
  float:none!important;margin:0!important;object-fit:contain
}
`;
  }

  const CSS = `
body.zh-dg-v2,body.zh-dg-v2 #root{background:#141414!important;color:#e8e8e8!important}
body.zh-dg-v2{
  --dg-card:#1e1e1e;--dg-card2:#262626;--dg-line:rgba(255,255,255,.08);
  --dg-text:#e8e8e8;--dg-sub:#a3a3a3;--dg-mute:#737373;--dg-accent:#9a9a9a;
  --dg-elev:#242424;--dg-max:100%;--dg-side:280px;--dg-img-sat:1;overflow-x:hidden!important;
  --dg-gap:10px;--dg-pad:10px;--dg-pad-x:10px;--dg-pad-y:10px;
  --dg-title:15px;--dg-excerpt:13px;--dg-excerpt-text:13.5px;--dg-full:14px;
  --dg-ico:28px;--dg-ico-svg:15px;--dg-kind:7px;--dg-ico-gap:1px;--dg-foot-pad:6px;
  --dg-hot-title:13px;--dg-hot-meta:11px;--dg-widget-title:14px;--dg-side:260px;
  --dg-overlay:#3a3a3a;--dg-overlay-2:#424242;--dg-overlay-3:#4c4c4c;
  --dg-overlay-line:rgba(255,255,255,.14);--dg-overlay-hover:rgba(255,255,255,.1);
  --dg-overlay-link:#e0e0e0;--dg-overlay-link-hover:#ffffff;
  --dg-overlay-body:#f0f0f0;--dg-overlay-sub:#b0b0b0;--dg-overlay-mute:#8a8a8a
}
/* 首页：整栏顶栏移除，信息流置顶 */
body.zh-dg-v2 .AppHeader,body.zh-dg-v2 header[role=banner]{
  display:none!important;visibility:hidden!important;height:0!important;min-height:0!important;
  max-height:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;
  position:fixed!important;left:-9999px!important;top:0!important;z-index:-1!important
}
body.zh-dg-v2 .AppHeader-inner,
body.zh-dg-v2 .AppHeader > div,
body.zh-dg-v2 header[role=banner] > div{
  max-width:none!important;width:100%!important;min-height:52px!important;margin:0!important;
  padding-left:20px!important;padding-right:20px!important;box-sizing:border-box!important;
  pointer-events:auto!important;position:relative!important;z-index:1!important;
  display:flex!important;align-items:center!important;flex-wrap:nowrap!important
}
body.zh-dg-v2 .AppHeader [class*="Topstory-tab"],
body.zh-dg-v2 .AppHeader [class*="Tabs"],
body.zh-dg-v2 .AppHeader nav,
body.zh-dg-v2 .AppHeader [role="navigation"]{
  min-height:32px!important;flex-shrink:0!important;white-space:nowrap!important
}
/* 隐藏不需要的顶栏 Tab：热榜 / 专栏 / 圈子 */
body.zh-dg-v2 .zh-dg-hide-nav-tab,
body.zh-dg-v2 .AppHeader a[href="/hot"],
body.zh-dg-v2 .AppHeader a[href^="/hot/"],
body.zh-dg-v2 .AppHeader a[href*="column-square"],
body.zh-dg-v2 .AppHeader a[href*="/ring"],
body.zh-dg-v2 .AppHeader a[href*="/pub/"]{
  display:none!important;visibility:hidden!important;pointer-events:none!important;
  width:0!important;height:0!important;margin:0!important;padding:0!important;overflow:hidden!important
}
body.zh-dg-v2 .App{min-height:100vh!important;display:flex!important;flex-direction:column!important}
body.zh-dg-v2 .App-main{flex:1 1 auto!important;min-height:0!important}
/* 移除左上角「知乎」字样 / Logo（不要误伤带 svg 的其它入口） */
body.zh-dg-v2 .AppHeader-logo,
body.zh-dg-v2 a.AppHeader-logoLink,
body.zh-dg-v2 .AppHeader .ZhihuLogo,
body.zh-dg-v2 .AppHeader a[aria-label="知乎"],
body.zh-dg-v2 .AppHeader a[aria-label="知乎首页"],
body.zh-dg-v2 .zh-dg-hide-logo{display:none!important}
/* 移除顶栏「直答」入口 */
body.zh-dg-v2 .zh-dg-hide-zhida,
body.zh-dg-v2 .AppHeader a[href*="zhida.zhihu.com"],
body.zh-dg-v2 .AppHeader a[href*="zhida.ai"],
body.zh-dg-v2 header[role=banner] a[href*="zhida.zhihu.com"],
body.zh-dg-v2 header[role=banner] a[href*="zhida.ai"]{
  display:none!important;visibility:hidden!important;pointer-events:none!important;
  width:0!important;height:0!important;margin:0!important;padding:0!important;overflow:hidden!important;border:0!important
}
/* 确保头像 / 个人入口可点；去掉误加在头像上的方块底 */
body.zh-dg-v2 .AppHeader .AppHeader-profileEntry,
body.zh-dg-v2 .AppHeader .AppHeader-userInfo,
body.zh-dg-v2 .AppHeader .AppHeader-profile,
body.zh-dg-v2 .AppHeader button:has(img.Avatar),
body.zh-dg-v2 .AppHeader a:has(img.Avatar),
body.zh-dg-v2 .AppHeader .Avatar,
body.zh-dg-v2 .AppHeader img.Avatar,
body.zh-dg-v2 header[role=banner] button:has(img.Avatar),
body.zh-dg-v2 header[role=banner] a:has(img.Avatar){
  pointer-events:auto!important;cursor:pointer!important;
  position:relative!important;z-index:20!important;opacity:1!important;visibility:visible!important
}
body.zh-dg-v2 .AppHeader button:has(img.Avatar),
body.zh-dg-v2 .AppHeader a:has(img.Avatar),
body.zh-dg-v2 .AppHeader .AppHeader-profileEntry,
body.zh-dg-v2 .AppHeader .AppHeader-profileEntry.Button,
body.zh-dg-v2 .AppHeader .AppHeader-profileEntry.Button--primary,
body.zh-dg-v2 .AppHeader .AppHeader-profileEntry.Button--blue,
body.zh-dg-v2 header[role=banner] button:has(img.Avatar){
  background:transparent!important;border:0!important;box-shadow:none!important;
  border-radius:50%!important;padding:0!important;margin:0!important;
  min-width:0!important;min-height:0!important;width:auto!important;height:auto!important;
  overflow:visible!important
}
body.zh-dg-v2 .AppHeader .Avatar,
body.zh-dg-v2 .AppHeader img.Avatar,
body.zh-dg-v2 .AppHeader button:has(img.Avatar) img,
body.zh-dg-v2 header[role=banner] img.Avatar{
  border-radius:50%!important;width:32px!important;height:32px!important;
  object-fit:cover!important;display:block!important;
  max-width:32px!important;max-height:32px!important;
  background:transparent!important;box-shadow:none!important
}
/* 顶栏内 Popover 包装勿盖住头像；打开的菜单仍浮在上面 */
body.zh-dg-v2 .AppHeader .Popover{z-index:auto!important;position:relative!important}
body.zh-dg-v2 .AppHeader .Popover-content{
  z-index:300001!important
}
/* 恢复顶栏消息/私信等 SVG、图标可见性（深色主题下原 fill 常变成「消失」） */
body.zh-dg-v2 .AppHeader svg,
body.zh-dg-v2 header[role=banner] svg{
  color:#d4d4d4!important;fill:currentColor!important;opacity:1!important;visibility:visible!important;
  width:auto!important;height:auto!important;max-width:28px;max-height:28px
}
body.zh-dg-v2 .AppHeader svg [fill]:not([fill="none"]),
body.zh-dg-v2 header[role=banner] svg [fill]:not([fill="none"]){fill:currentColor!important}
body.zh-dg-v2 .AppHeader svg [stroke]:not([stroke="none"]),
body.zh-dg-v2 header[role=banner] svg [stroke]:not([stroke="none"]){stroke:currentColor!important}
body.zh-dg-v2 .AppHeader img,
body.zh-dg-v2 header[role=banner] img{
  opacity:1!important;visibility:visible!important;display:inline-block!important
}
body.zh-dg-v2 .AppHeader .CssSvgIcon,
body.zh-dg-v2 .AppHeader .Zi,
body.zh-dg-v2 .AppHeader [class*="Icon"]{
  color:#d4d4d4!important;opacity:1!important;visibility:visible!important
}
/* 隐藏私信未读角标（仅首页改造态） */
body.zh-dg-v2 .Messages-count,
body.zh-dg-v2 .css-ybodb,
body.zh-dg-v2 .zh-dg-hide-msg-badge{
  display:none!important;visibility:hidden!important;opacity:0!important;
  width:0!important;height:0!important;min-width:0!important;max-width:0!important;
  padding:0!important;margin:0!important;overflow:hidden!important;font-size:0!important;
  border:0!important;pointer-events:none!important
}
/* 常见伪元素角标 */
body.zh-dg-v2 a[href*="/messages"]::before,
body.zh-dg-v2 a[href*="/messages"]::after,
body.zh-dg-v2 button[aria-label*="私信"]::before,
body.zh-dg-v2 button[aria-label*="私信"]::after{content:none!important;display:none!important}
body.zh-dg-v2 #zh-dg-actions,body.zh-dg-v2 #zh-dg-guess{display:none!important}
body.zh-dg-v2 .SearchBar-input,body.zh-dg-v2 .SearchBar input{
  background:var(--dg-elev)!important;border:1px solid var(--dg-line)!important;border-radius:999px!important;color:var(--dg-text)!important;box-shadow:none!important
}
/* 搜索框与右侧「+」留出间距 */
body.zh-dg-v2 .AppHeader .SearchBar,
body.zh-dg-v2 header[role=banner] .SearchBar{
  margin-right:18px!important
}
body.zh-dg-v2 .AppHeader .SearchBar + *,
body.zh-dg-v2 header[role=banner] .SearchBar + *{
  margin-left:4px!important
}
body.zh-dg-v2 .Button--primary,body.zh-dg-v2 .Button--blue{
  background:#3a3a3a!important;border-color:#4a4a4a!important;color:#fff!important;border-radius:10px!important
}
/* 顶栏提问「+」不要被撑成大方块，且与搜索拉开 */
body.zh-dg-v2 .AppHeader .Button--primary:has(svg):not(:has(img.Avatar)),
body.zh-dg-v2 .AppHeader .Button--blue:has(svg):not(:has(img.Avatar)),
body.zh-dg-v2 .AppHeader button[aria-label*="提问"],
body.zh-dg-v2 .AppHeader a[aria-label*="提问"],
body.zh-dg-v2 .AppHeader .AskButton,
body.zh-dg-v2 .AppHeader [class*="AskQuestion"]{
  margin-left:12px!important;flex-shrink:0!important;
  width:34px!important;height:34px!important;min-width:34px!important;
  padding:0!important;border-radius:50%!important;
  display:inline-flex!important;align-items:center!important;justify-content:center!important
}
/* 原站信息流 / 侧栏移出文档流 */
body.zh-dg-v2 .Topstory-container,body.zh-dg-v2 .GlobalSideBar,body.zh-dg-v2 .Topstory-sideBar,
body.zh-dg-v2 .Footer,body.zh-dg-v2 footer,body.zh-dg-v2 .CornerButtons,body.zh-dg-v2 .Adboard,
body.zh-dg-v2 .Topstory,body.zh-dg-v2 .Topstory-mainColumn,body.zh-dg-v2 .TopstoryMain,
body.zh-dg-v2 .App-main .Sticky,body.zh-dg-v2 .App-main [class*="GlobalSideBar"],
body.zh-dg-v2 .App-main [class*="Topstory-side"],body.zh-dg-v2 .App-main [class*="SideBar"]:not(#zh-dg-side),
body.zh-dg-v2 .App-main [class*="Sidebar"]:not(#zh-dg-side),
body.zh-dg-v2 #root [class*="GlobalSideBar"]:not(#zh-dg-side),
body.zh-dg-v2 #root [class*="Topstory-side"]:not(#zh-dg-side){
  position:fixed!important;left:-10000px!important;top:0!important;width:1px!important;height:1px!important;
  max-height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;
  margin:0!important;padding:0!important;border:0!important
}
/* 首页改造态：App-main 内只留自建 layout（消息/通知浮层一般挂在 body，不受影响） */
body.zh-dg-v2 .App-main > *:not(#zh-dg-layout){
  position:fixed!important;left:-10000px!important;top:0!important;width:1px!important;height:1px!important;
  max-height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;
  margin:0!important;padding:0!important;border:0!important;visibility:hidden!important
}
body.zh-dg-v2 .App-main > #zh-dg-layout{
  position:relative!important;left:auto!important;top:auto!important;width:auto!important;height:auto!important;
  max-height:none!important;overflow:visible!important;opacity:1!important;pointer-events:auto!important;
  visibility:visible!important;margin:12px auto 48px!important
}
body.zh-dg-v2 #root,body.zh-dg-v2 .App,body.zh-dg-v2 .App-main,body.zh-dg-v2 .App-mainColumn{
  min-height:0!important;height:auto!important;max-height:none!important
}
/* 消息 / 私信 / 通知浮层压过网格 */
body.zh-dg-v2 .AppHeader [class*="Popover"],
body.zh-dg-v2 .AppHeader .Popover,
body.zh-dg-v2 [class*="Notification"],
body.zh-dg-v2 [class*="Messages"],
body.zh-dg-v2 [class*="Inbox"],
body.zh-dg-v2 [class*="PushNotifications"]{
  z-index:300500!important
}
/* 抓取容器：零尺寸，避免内部原站 DOM 把页面撑高 */
body.zh-dg-v2 #zh-dg-scraper{
  position:fixed!important;left:0!important;top:0!important;width:360px!important;height:120px!important;
  overflow:hidden!important;opacity:0!important;pointer-events:none!important;z-index:-1!important;
  contain:none!important;margin:0!important;padding:0!important;border:0!important
}
body.zh-dg-v2 #zh-dg-scraper *{pointer-events:none!important}
/* 主区 + 侧栏：flex 双栏强分离（避免 fixed 侧栏在浮层 transform 下叠到网格上） */
#zh-dg-layout{
  display:flex;align-items:flex-start;gap:var(--dg-layout-gap,16px);width:100%;max-width:var(--dg-max);
  margin:0 auto;padding:0 20px 48px;box-sizing:border-box
}
#zh-dg-shell{
  flex:1 1 auto;min-width:0;width:auto;max-width:none;margin:0;padding:0;
  display:block;box-sizing:border-box
}
#zh-dg-main{min-width:0;width:100%}
#zh-dg-status{display:none!important}
body.zh-dg-v2 .App{padding-top:0!important;margin-top:0!important}
body.zh-dg-v2 .App-main{margin-top:0!important;padding-top:0!important}
body.zh-dg-v2 div:has(> header.AppHeader),
body.zh-dg-v2 div:has(> header.AppHeader) + div,
body.zh-dg-v2 .zh-dg-gapfix{display:none!important}
body.zh-dg-v2 .App-main > #zh-dg-layout{margin-top:0!important;padding-top:10px!important}
/* 按原始顺序从左到右分列；同列内上下紧贴，藏图只收高度、不换列 */
#zh-dg-grid,.zh-dg-skel{
  display:flex;align-items:flex-start;gap:var(--dg-gap,14px);
}
.zh-dg-col{
  flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:var(--dg-gap,10px);
}
.zh-dg-card{
  display:block;width:100%;margin:0;min-width:0;
  background:var(--dg-card);border:1px solid var(--dg-line);border-radius:var(--dg-radius,10px);
  overflow:hidden;box-sizing:border-box;
  transition:border-color .15s ease
}
.zh-dg-card:hover{border-color:rgba(255,255,255,.22)}
.zh-dg-card.is-expanded{border-color:rgba(255,255,255,.35);overflow:visible}
.zh-dg-card .hd{padding:var(--dg-pad-y,10px) var(--dg-pad-x,10px) 0}
.zh-dg-card a.title{
  color:var(--dg-text)!important;text-decoration:none!important;
  font-size:var(--dg-title,15px);font-weight:650;
  line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden
}
.zh-dg-card.is-expanded a.title{-webkit-line-clamp:unset;display:block}
.zh-dg-body{padding:6px var(--dg-pad-x,10px) 0;cursor:pointer}
.zh-dg-media{
  width:100%;border-radius:8px;overflow:hidden;background:#111;margin-bottom:6px;
  aspect-ratio:16/10;max-height:220px;
  transition:max-height .2s ease,opacity .2s ease,margin .2s ease,padding .2s ease
}
.zh-dg-media img{width:100%;height:100%;object-fit:cover;display:block;
  filter:saturate(var(--dg-img-sat,1));transition:filter .2s ease
}
.zh-dg-card.has-img .zh-dg-media{aspect-ratio:auto;max-height:220px}
.zh-dg-card.has-img .zh-dg-media img{height:auto;max-height:220px;object-fit:cover}
/* 纯文本：扁平底座，少内边距，多显示行 */
.zh-dg-textblock{
  margin:0;padding:8px 8px 8px 10px;border-radius:8px;
  background:rgba(255,255,255,.04);border:0;position:relative;min-height:0;
  border-left:2px solid rgba(180,180,180,.45)
}
.zh-dg-excerpt-wrap{position:relative;margin:0}
.zh-dg-excerpt{
  margin:0;padding:0;font-size:var(--dg-excerpt,13px);line-height:1.55;color:var(--dg-sub);
  display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden;letter-spacing:.15px
}
.zh-dg-card.is-text .zh-dg-excerpt{-webkit-line-clamp:9;color:#d2d2d2;font-size:var(--dg-excerpt-text,13.5px)}
.zh-dg-card.has-img .zh-dg-excerpt{-webkit-line-clamp:4}
/* 长文指示：底部渐隐 + 居中省略点，替代大块留白 */
.zh-dg-more{
  position:absolute;left:0;right:0;bottom:0;height:22px;pointer-events:none;
  background:linear-gradient(180deg,rgba(30,30,30,0),var(--dg-card) 88%)
}
.zh-dg-card.is-text .zh-dg-more{
  background:linear-gradient(180deg,rgba(255,255,255,0),rgba(255,255,255,.04) 40%,var(--dg-card) 92%)
}
.zh-dg-more::after{
  content:"···";position:absolute;left:50%;bottom:0;transform:translateX(-50%);
  color:var(--dg-mute);font-size:11px;letter-spacing:3px;line-height:1
}
.zh-dg-full{
  display:none;margin-top:6px;padding:10px var(--dg-pad-x,10px);border-radius:8px;
  background:rgba(0,0,0,.28);border:1px solid var(--dg-line);
  color:var(--dg-sub);font-size:var(--dg-full,14px);line-height:1.7;max-height:520px;overflow:auto
}
.zh-dg-card.is-expanded .zh-dg-full{display:block}
.zh-dg-card.is-expanded .zh-dg-excerpt-wrap,.zh-dg-card.is-expanded .zh-dg-textblock{display:none}
.zh-dg-full img,.zh-dg-full video{
  max-width:100%!important;height:auto!important;border-radius:8px;
  filter:saturate(var(--dg-img-sat,1));transition:filter .2s ease
}
.zh-dg-full p{margin:0 0 .8em}
.zh-dg-foot{
  display:flex;align-items:center;gap:0;padding:2px var(--dg-foot-pad,6px) 6px;
  color:var(--dg-mute);font-size:12px;position:relative;overflow:hidden;min-width:0
}
.zh-dg-icons{
  display:flex;align-items:center;flex-wrap:nowrap;gap:var(--dg-ico-gap,2px);
  width:100%;min-width:0;max-width:100%;overflow:hidden;box-sizing:border-box
}
.zh-dg-kind{
  flex:0 0 var(--dg-kind,8px);width:var(--dg-kind,8px);height:var(--dg-kind,8px);
  border-radius:50%;margin:0 4px 0 2px;box-shadow:0 0 0 1px rgba(0,0,0,.35)
}
.zh-dg-kind[data-kind="answer"]{background:#4ea1ff}
.zh-dg-kind[data-kind="article"]{background:#3dd68c}
.zh-dg-kind[data-kind="question"]{background:#f5a623}
.zh-dg-kind[data-kind="pin"]{background:#b388ff}
.zh-dg-kind[data-kind="zvideo"]{background:#ff6b6b}
.zh-dg-kind[data-kind="unknown"],.zh-dg-kind:not([data-kind]){background:#737373}
.zh-dg-ico{
  appearance:none;border:0;background:transparent;color:#a8a8a8;cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;
  width:var(--dg-ico,32px);height:var(--dg-ico,32px);padding:0;
  border-radius:calc(var(--dg-ico,32px) * .25);
  flex:1 1 0;min-width:0;max-width:var(--dg-ico,32px);
  font-size:15px;line-height:1;user-select:none;box-sizing:border-box
}
.zh-dg-ico:hover{background:rgba(255,255,255,.1);color:#f0f0f0}
.zh-dg-ico.is-on{color:#ffffff}
.zh-dg-ico svg{
  width:var(--dg-ico-svg,16px);height:var(--dg-ico-svg,16px);
  display:block;fill:currentColor;flex-shrink:0
}
/* 原站操作栏：勿再搬进 slot（会打断 React）；点击时临时浮起 */
.zh-dg-native-slot{display:none!important}
body.zh-dg-v2 #zh-dg-scraper.zh-dg-scraper-live{
  left:0!important;top:0!important;width:100vw!important;height:100vh!important;
  opacity:1!important;overflow:visible!important;z-index:300400!important;
  pointer-events:none!important;contain:none!important
}
body.zh-dg-v2 .zh-dg-native-live{
  position:fixed!important;z-index:300500!important;opacity:1!important;
  pointer-events:auto!important;visibility:visible!important;
  display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;
  background:var(--dg-overlay-2,#323232)!important;border:1px solid var(--dg-overlay-line,rgba(255,255,255,.14))!important;
  border-radius:10px!important;padding:6px 8px!important;box-shadow:0 12px 32px rgba(0,0,0,.55)!important;
  max-width:min(92vw,520px)!important;overflow:visible!important
}
body.zh-dg-v2 .zh-dg-native-live button,
body.zh-dg-v2 .zh-dg-native-live a,
body.zh-dg-v2 .zh-dg-native-live .Button{
  pointer-events:auto!important;color:#e8e8e8!important
}
body.zh-dg-v2 #zh-dg-scraper .zh-dg-native-live,
body.zh-dg-v2 #zh-dg-scraper .zh-dg-native-live *{
  pointer-events:auto!important;visibility:visible!important
}
/* 弹出层：收藏夹 / 分享 / 更多菜单 / 消息 / 评论（勿用过宽选择器误伤顶栏） */
body.zh-dg-v2 .Modal-wrapper,
body.zh-dg-v2 .Modal,
body.zh-dg-v2 body > .Popover,
body.zh-dg-v2 body > div > .Popover,
body.zh-dg-v2 .Menu.Menu--top,
body.zh-dg-v2 [class*="ShareMenu"],
body.zh-dg-v2 [class*="Favlist"],
body.zh-dg-v2 [class*="favlist"],
body.zh-dg-v2 [class*="CollectionDialog"],
body.zh-dg-v2 [class*="Modal-content"]{
  z-index:300000!important
}
body.zh-dg-v2 body > .Popover .Popover-content,
body.zh-dg-v2 .Menu.Menu--top,
body.zh-dg-v2 [class*="ShareMenu"],
body.zh-dg-v2 .AppHeader .Popover-content,
body.zh-dg-v2 .AppHeader [class*="Popover-content"],
body.zh-dg-v2 .PushNotifications,
body.zh-dg-v2 .NotificationList,
body.zh-dg-v2 .Messages-content,
body.zh-dg-v2 [class*="Messages-content"],
body.zh-dg-v2 [class*="Notifications-content"],
body.zh-dg-v2 .Popover-content:has(.PushNotifications),
body.zh-dg-v2 .Popover-content:has([class*="PushNotifications"]),
body.zh-dg-v2 .Popover-content:has(.NotificationList),
body.zh-dg-v2 .Popover-content:has([class*="NotificationList"]){
  background:var(--dg-overlay)!important;border:1px solid var(--dg-overlay-line)!important;
  color:var(--dg-text)!important;box-shadow:0 12px 40px rgba(0,0,0,.55)!important;
  border-radius:12px!important
}
/* 面板根容器（排除 item/tab/header 等子块） */
body.zh-dg-v2 [class*="PushNotifications"]:not([class*="item"]):not([class*="Item"]):not([class*="tab"]):not([class*="Tab"]):not([class*="header"]):not([class*="Header"]):not([class*="footer"]):not([class*="Footer"]):not([class*="count"]),
body.zh-dg-v2 [class*="NotificationList"]:not([class*="Item"]):not([class*="item"]):not([class*="Date"]){
  background:var(--dg-overlay)!important;color:var(--dg-text)!important;
  border-color:var(--dg-overlay-line)!important
}
/* 消息 / 通知面板分区 */
body.zh-dg-v2 .PushNotifications-header,
body.zh-dg-v2 [class*="PushNotifications-header"],
body.zh-dg-v2 .Messages-header,
body.zh-dg-v2 [class*="Messages-header"],
body.zh-dg-v2 .Notifications-footer,
body.zh-dg-v2 .Messages-footer,
body.zh-dg-v2 [class*="Notifications-footer"],
body.zh-dg-v2 [class*="Messages-footer"],
body.zh-dg-v2 .PushNotifications-footer,
body.zh-dg-v2 [class*="PushNotifications-footer"]{
  background:var(--dg-overlay-2)!important;border-color:var(--dg-overlay-line)!important;
  color:var(--dg-sub)!important
}
body.zh-dg-v2 .PushNotifications-item,
body.zh-dg-v2 [class*="PushNotifications-item"],
body.zh-dg-v2 .NotificationList-Item,
body.zh-dg-v2 [class*="NotificationList-Item"],
body.zh-dg-v2 .Messages-item,
body.zh-dg-v2 [class*="Messages-item"]{
  background:transparent!important;color:var(--dg-text)!important;
  border-color:rgba(255,255,255,.06)!important
}
body.zh-dg-v2 .PushNotifications-item:hover,
body.zh-dg-v2 [class*="PushNotifications-item"]:hover,
body.zh-dg-v2 .NotificationList-Item:hover,
body.zh-dg-v2 [class*="NotificationList-Item"]:hover,
body.zh-dg-v2 .Messages-item:hover,
body.zh-dg-v2 [class*="Messages-item"]:hover{
  background:var(--dg-overlay-hover)!important
}
body.zh-dg-v2 .PushNotifications-item a,
body.zh-dg-v2 [class*="PushNotifications-item"] a,
body.zh-dg-v2 .NotificationList-Item a,
body.zh-dg-v2 [class*="NotificationList-Item"] a,
body.zh-dg-v2 .NotificationList-Item-link,
body.zh-dg-v2 [class*="NotificationList-Item-link"]{
  color:var(--dg-text)!important
}
body.zh-dg-v2 .PushNotifications-item a:hover,
body.zh-dg-v2 [class*="PushNotifications-item"] a:hover,
body.zh-dg-v2 .NotificationList-Item a:hover,
body.zh-dg-v2 [class*="NotificationList-Item"] a:hover{
  color:var(--dg-overlay-link-hover)!important
}
body.zh-dg-v2 .PushNotifications-tab,
body.zh-dg-v2 [class*="PushNotifications-tab"],
body.zh-dg-v2 .Messages-tab,
body.zh-dg-v2 [class*="Messages-tab"]{
  color:var(--dg-mute)!important;background:transparent!important
}
body.zh-dg-v2 .PushNotifications-tab.is-active,
body.zh-dg-v2 [class*="PushNotifications-tab"].is-active,
body.zh-dg-v2 .Messages-tab.is-active,
body.zh-dg-v2 [class*="Messages-tab"].is-active{
  color:var(--dg-text)!important
}
body.zh-dg-v2 .PushNotifications time,
body.zh-dg-v2 [class*="PushNotifications"] time,
body.zh-dg-v2 .NotificationList time,
body.zh-dg-v2 [class*="NotificationList"] time,
body.zh-dg-v2 .PushNotifications [class*="time"],
body.zh-dg-v2 [class*="NotificationList"] [class*="time"],
body.zh-dg-v2 [class*="NotificationList"] [class*="meta"]{
  color:var(--dg-mute)!important
}
/* Modal：评论回复等 — 遮罩压暗 + 圆角仅作用于内层面板 */
body.zh-dg-v2 .Modal-wrapper,
body.zh-dg-v2 [class*="Modal-wrapper"]{
  background:rgba(0,0,0,.78)!important;
  backdrop-filter:none!important
}
body.zh-dg-v2 .Modal-backdrop,
body.zh-dg-v2 [class*="Modal-backdrop"]{
  background:rgba(0,0,0,.78)!important
}
body.zh-dg-v2 .Modal-wrapper .Modal,
body.zh-dg-v2 .Modal-wrapper > .Modal,
body.zh-dg-v2 .Modal-wrapper > div,
body.zh-dg-v2 [class*="Modal-wrapper"] [class*="Modal-modal"],
body.zh-dg-v2 [class*="Modal-wrapper"] [role="dialog"]{
  background:transparent!important;border:0!important;box-shadow:none!important;
  border-radius:0!important;overflow:visible!important
}
body.zh-dg-v2 .Modal-wrapper .zh-dg-painted,
body.zh-dg-v2 [class*="Modal-wrapper"] > .zh-dg-painted,
body.zh-dg-v2 [class*="Modal-wrapper"] [class*="Modal-modal"].zh-dg-painted,
body.zh-dg-v2 [class*="Modal-wrapper"] .Modal.zh-dg-painted,
body.zh-dg-v2 [class*="Modal-wrapper"] [role="dialog"].zh-dg-painted{
  background:transparent!important;background-image:none!important
}
/* 评论浮层：比压暗后的页面略亮一档灰 */
body.zh-dg-v2 .zh-dg-comment-overlay,
body.zh-dg-v2.zh-dg-overlay-open .Modal-wrapper .Modal-inner,
body.zh-dg-v2.zh-dg-overlay-open .Modal-wrapper [class*="Modal-inner"],
body.zh-dg-v2.zh-dg-overlay-open .Modal-wrapper .Modal-content,
body.zh-dg-v2.zh-dg-overlay-open .Modal-wrapper [class*="Modal-content"],
body.zh-dg-v2.zh-dg-overlay-open body > .Popover .Popover-content,
body.zh-dg-v2.zh-dg-overlay-open body > .Popover [class*="Popover-content"]{
  background:var(--dg-overlay)!important;color:var(--dg-overlay-body)!important
}
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"],
body.zh-dg-v2 .zh-dg-comment-overlay .CommentItemV2,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="NestComment"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentsV2"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentList"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentBox"],
body.zh-dg-v2 .zh-dg-comment-overlay .Card{
  background:transparent!important;color:var(--dg-overlay-body)!important;
  border-color:rgba(255,255,255,.06)!important;box-shadow:none!important
}
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"].is-active,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"]:hover,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"][class*="highlight"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"][class*="Highlight"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"][class*="active"],
body.zh-dg-v2 .zh-dg-comment-overlay .zh-dg-painted{
  background:var(--dg-overlay-3)!important;color:var(--dg-overlay-body)!important
}
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] [class*="content"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] p,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="RichText"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentContent"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] span,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] div{
  color:var(--dg-overlay-body)!important
}
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] [class*="meta"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] [class*="time"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] button,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="CommentItem"] [class*="reply"]{
  color:var(--dg-overlay-sub)!important
}
body.zh-dg-v2 .zh-dg-comment-overlay a,
body.zh-dg-v2 .zh-dg-comment-overlay [class*="AuthorInfo"],
body.zh-dg-v2 .zh-dg-comment-overlay [class*="UserLink"]{
  color:var(--dg-overlay-link)!important
}
body.zh-dg-v2 .zh-dg-comment-overlay a:hover{
  color:var(--dg-overlay-link-hover)!important
}
body.zh-dg-v2.zh-dg-overlay-open #zh-dg-layout{
  filter:brightness(.48);transition:filter .2s ease
}
body.zh-dg-v2 .Modal-wrapper .Modal-inner,
body.zh-dg-v2 .Modal-wrapper [class*="Modal-inner"],
body.zh-dg-v2 .Modal-wrapper .Modal-content,
body.zh-dg-v2 .Modal-wrapper [class*="Modal-content"]{
  background:var(--dg-overlay)!important;color:var(--dg-text)!important;
  border:1px solid var(--dg-overlay-line)!important;
  box-shadow:0 20px 56px rgba(0,0,0,.72)!important;
  border-radius:12px!important;overflow:hidden!important;
  clip-path:inset(0 round 12px)!important;isolation:isolate!important
}
body.zh-dg-v2 .Modal-inner > *,
body.zh-dg-v2 [class*="Modal-inner"] > *,
body.zh-dg-v2 .Modal-wrapper [class*="Modal-content"] > *{
  border-radius:0!important
}
body.zh-dg-v2 .Modal-header,
body.zh-dg-v2 .Modal-title,
body.zh-dg-v2 [class*="Modal-header"],
body.zh-dg-v2 [class*="Modal-title"],
body.zh-dg-v2 .CommentTopbar,
body.zh-dg-v2 [class*="CommentTopbar"]{
  background:var(--dg-overlay-2)!important;color:var(--dg-text)!important;
  border-color:var(--dg-overlay-line)!important
}
body.zh-dg-v2 .Modal-closeButton,
body.zh-dg-v2 [class*="Modal-close"],
body.zh-dg-v2 button[aria-label="关闭"]{
  color:var(--dg-sub)!important
}
body.zh-dg-v2 .Modal-closeButton:hover,
body.zh-dg-v2 [class*="Modal-close"]:hover,
body.zh-dg-v2 button[aria-label="关闭"]:hover{
  color:var(--dg-text)!important;background:var(--dg-overlay-hover)!important
}
/* 评论弹层内卡片 / 条目：去掉白底 */
body.zh-dg-v2 .Modal-wrapper .Card,
body.zh-dg-v2 .Modal-wrapper .CommentsV2,
body.zh-dg-v2 .Modal-wrapper .CommentItemV2,
body.zh-dg-v2 .Modal-wrapper .NestComment,
body.zh-dg-v2 .Modal-wrapper [class*="CommentsV2"],
body.zh-dg-v2 .Modal-wrapper [class*="CommentItem"],
body.zh-dg-v2 .Modal-wrapper [class*="NestComment"],
body.zh-dg-v2 .Modal-wrapper [class*="CommentList"],
body.zh-dg-v2 .Modal-wrapper [class*="CommentBox"],
body.zh-dg-v2 [role="dialog"] .Card,
body.zh-dg-v2 [role="dialog"] [class*="CommentItem"],
body.zh-dg-v2 [role="dialog"] [class*="NestComment"],
body.zh-dg-v2 [role="dialog"] [class*="CommentsV2"],
body.zh-dg-v2 body > .Popover:has(.CommentTopbar) .Card,
body.zh-dg-v2 body > .Popover:has([class*="CommentTopbar"]) .Card,
body.zh-dg-v2 body > .Popover:has(.CommentTopbar) [class*="CommentItem"],
body.zh-dg-v2 body > .Popover:has([class*="CommentTopbar"]) [class*="CommentItem"],
body.zh-dg-v2 body > .Popover:has(.CommentTopbar) [class*="CommentsV2"],
body.zh-dg-v2 body > div:has(> .CommentTopbar) .CommentItemV2,
body.zh-dg-v2 body > div:has(> .CommentTopbar) [class*="CommentItem"],
body.zh-dg-v2 body > div:has(> [class*="CommentTopbar"]) .CommentItemV2,
body.zh-dg-v2 body > div:has(> [class*="CommentTopbar"]) [class*="CommentItem"]{
  background:var(--dg-overlay)!important;color:var(--dg-text)!important;
  border-color:rgba(255,255,255,.06)!important;box-shadow:none!important
}
/* 嵌套评论抽屉（「返回评论」）— 不一定在 Modal-wrapper 内 */
body.zh-dg-v2 [role="dialog"]:has(.CommentTopbar),
body.zh-dg-v2 [role="dialog"]:has([class*="CommentTopbar"]),
body.zh-dg-v2 body > .Popover:has(.CommentTopbar),
body.zh-dg-v2 body > .Popover:has([class*="CommentTopbar"]),
body.zh-dg-v2 body > div:has(> .CommentTopbar):not(#zh-dg-layout):not(#zh-dg-shell):not(#zh-dg-scraper),
body.zh-dg-v2 body > div:has(> [class*="CommentTopbar"]):not(#zh-dg-layout):not(#zh-dg-shell):not(#zh-dg-scraper){
  background:rgba(0,0,0,.78)!important
}
body.zh-dg-v2 body > .Popover:has(.CommentTopbar) .Popover-content,
body.zh-dg-v2 body > .Popover:has([class*="CommentTopbar"]) .Popover-content,
body.zh-dg-v2 [role="dialog"]:has(.CommentTopbar),
body.zh-dg-v2 [role="dialog"]:has([class*="CommentTopbar"]),
body.zh-dg-v2 body > div:has(> .CommentTopbar):not(#zh-dg-layout) > div:has(.CommentTopbar),
body.zh-dg-v2 body > div:has(> [class*="CommentTopbar"]):not(#zh-dg-layout) > div:has([class*="CommentTopbar"]){
  background:var(--dg-overlay)!important;color:var(--dg-text)!important;
  border:1px solid var(--dg-overlay-line)!important;
  border-radius:12px!important;overflow:hidden!important;
  box-shadow:0 20px 56px rgba(0,0,0,.72)!important
}
body.zh-dg-v2 .CommentsV2,
body.zh-dg-v2 [class*="CommentsV2"],
body.zh-dg-v2 [class*="CommentList"],
body.zh-dg-v2 [class*="CommentScroller"],
body.zh-dg-v2 [class*="CommentBox"],
body.zh-dg-v2 [class*="NestComment"]{
  background:var(--dg-overlay)!important;color:var(--dg-text)!important
}
body.zh-dg-v2 .Modal-wrapper .CommentItemV2-meta,
body.zh-dg-v2 .Modal-wrapper [class*="CommentItem"] [class*="meta"],
body.zh-dg-v2 .Modal-wrapper .CommentItemV2-time,
body.zh-dg-v2 .Modal-wrapper .CommentItemV2-reply,
body.zh-dg-v2 .Modal-wrapper [class*="CommentItem"] button,
body.zh-dg-v2 [role="dialog"] [class*="CommentItem"] [class*="meta"],
body.zh-dg-v2 [role="dialog"] [class*="CommentItem"] button,
body.zh-dg-v2 body > .Popover [class*="CommentItem"] [class*="meta"],
body.zh-dg-v2 body > .Popover [class*="CommentItem"] button{
  color:var(--dg-mute)!important
}
body.zh-dg-v2 .Modal-wrapper a,
body.zh-dg-v2 [role="dialog"] a,
body.zh-dg-v2 body > .Popover:has(.CommentTopbar) a,
body.zh-dg-v2 body > .Popover:has([class*="CommentTopbar"]) a{
  color:var(--dg-overlay-link)!important
}
body.zh-dg-v2 .Modal-wrapper a:hover,
body.zh-dg-v2 [role="dialog"] a:hover,
body.zh-dg-v2 body > .Popover:has(.CommentTopbar) a:hover,
body.zh-dg-v2 body > .Popover:has([class*="CommentTopbar"]) a:hover{
  color:var(--dg-overlay-link-hover)!important
}
body.zh-dg-v2 .Modal-wrapper .AuthorInfo-name,
body.zh-dg-v2 .Modal-wrapper [class*="AuthorInfo"],
body.zh-dg-v2 .Modal-wrapper [class*="UserLink"],
body.zh-dg-v2 [role="dialog"] [class*="AuthorInfo"],
body.zh-dg-v2 [role="dialog"] [class*="UserLink"]{
  color:var(--dg-text)!important
}
body.zh-dg-v2 .Modal-wrapper textarea,
body.zh-dg-v2 .Modal-wrapper input,
body.zh-dg-v2 .Modal-wrapper .Input,
body.zh-dg-v2 .Modal-wrapper [class*="Input"],
body.zh-dg-v2 [role="dialog"] textarea,
body.zh-dg-v2 [role="dialog"] input{
  background:var(--dg-elev)!important;color:var(--dg-text)!important;
  border:1px solid var(--dg-line)!important
}
body.zh-dg-v2 .Modal-wrapper .zh-dg-painted,
body.zh-dg-v2 [class*="Modal-wrapper"] .zh-dg-painted,
body.zh-dg-v2 [role="dialog"] .zh-dg-painted,
body.zh-dg-v2 body > .Popover .zh-dg-painted,
body.zh-dg-v2 body > div:has(.CommentTopbar) .zh-dg-painted,
body.zh-dg-v2 body > div:has([class*="CommentTopbar"]) .zh-dg-painted,
body.zh-dg-v2 .Popover-content .zh-dg-painted,
body.zh-dg-v2 [class*="PushNotifications"] .zh-dg-painted,
body.zh-dg-v2 [class*="NotificationList"] .zh-dg-painted{
  background:var(--dg-overlay-2)!important;color:var(--dg-overlay-body)!important
}
/* 「…」子菜单悬停高亮 */
body.zh-dg-v2 .Menu-item:hover,
body.zh-dg-v2 .Menu-item:focus,
body.zh-dg-v2 [class*="Menu-item"]:hover,
body.zh-dg-v2 [class*="Menu-item"]:focus,
body.zh-dg-v2 body > .Popover .Popover-content button:hover,
body.zh-dg-v2 body > .Popover .Popover-content a:hover,
body.zh-dg-v2 body > .Popover [role="menuitem"]:hover,
body.zh-dg-v2 body > .Popover [role="option"]:hover{
  background:rgba(255,255,255,.12)!important;color:#fff!important
}
.zh-dg-comments{
  display:none;margin:0 12px 12px;padding:10px 12px;border-radius:12px;
  background:rgba(0,0,0,.28);border:1px solid var(--dg-line);max-height:420px;overflow:auto
}
.zh-dg-card.is-comments .zh-dg-comments{display:block}
.zh-dg-ccompose{display:flex;flex-direction:column;gap:8px;margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,.06)}
.zh-dg-ccompose textarea{
  width:100%;min-height:64px;resize:vertical;box-sizing:border-box;border-radius:10px;
  border:1px solid var(--dg-line);background:var(--dg-elev);color:var(--dg-text);
  padding:8px 10px;font-size:13px;line-height:1.5;outline:none
}
.zh-dg-ccompose textarea:focus{border-color:rgba(255,255,255,.28)}
.zh-dg-ccompose .row{display:flex;align-items:center;gap:8px}
.zh-dg-ccompose .hint{flex:1;font-size:11px;color:var(--dg-mute);min-height:16px}
.zh-dg-ccompose .send{
  appearance:none;border:0;border-radius:8px;background:#3f3f3f;color:#fff;
  padding:6px 12px;font-size:12px;cursor:pointer
}
.zh-dg-ccompose .send:disabled{opacity:.5;cursor:not-allowed}
.zh-dg-ccompose .cancel{appearance:none;border:0;background:transparent;color:var(--dg-mute);cursor:pointer;font-size:12px;padding:6px}
.zh-dg-clist{display:flex;flex-direction:column}
.zh-dg-citem{padding:10px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:12px;line-height:1.55}
.zh-dg-citem:last-child{border-bottom:0}
.zh-dg-citem .an{color:var(--dg-text);font-weight:600;margin-right:6px}
.zh-dg-citem .ct{color:var(--dg-sub);white-space:pre-wrap;word-break:break-word}
.zh-dg-citem .meta{display:flex;align-items:center;gap:10px;margin-top:6px}
.zh-dg-citem .meta button{
  appearance:none;border:0;background:transparent;color:var(--dg-mute);cursor:pointer;font-size:11px;padding:0
}
.zh-dg-citem .meta button:hover{color:#d4d4d4}
.zh-dg-creplies{margin:8px 0 0 12px;padding-left:10px;border-left:2px solid rgba(255,255,255,.08)}
.zh-dg-creplies .zh-dg-citem{padding:6px 0;border-bottom:0}
.zh-dg-cloading,.zh-dg-cempty,.zh-dg-cend{color:var(--dg-mute);font-size:12px;padding:8px 0;text-align:center}
.zh-dg-csentinel{height:1px;width:100%}
/* Q 键：收起图片，0.2s 高度动画（勿用 display:none，否则无法过渡） */
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-media{
  max-height:0!important;min-height:0!important;height:0!important;
  opacity:0!important;margin:0!important;padding:0!important;border:0!important;
  aspect-ratio:unset!important;overflow:hidden!important;
  transition:max-height .2s ease,opacity .2s ease,margin .2s ease
}
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-media img,
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-media picture,
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-media video{
  max-height:0!important;opacity:0!important
}
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-full img,
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-full video,
body.zh-dg-hide-imgs #zh-dg-grid .zh-dg-full picture{
  max-height:0!important;opacity:0!important;margin:0!important;
  transition:max-height .2s ease,opacity .2s ease,margin .2s ease;overflow:hidden!important
}
body.zh-dg-hide-imgs .zh-dg-skel-media{
  max-height:0!important;opacity:0!important;margin:0!important;
  transition:max-height .2s ease,opacity .2s ease
}
/* 列底加载条：默认极矮，仅 loading 时展开，避免误当成「缺卡」空洞 */
.zh-dg-pending{
  display:block;width:100%;box-sizing:border-box;min-height:6px;height:6px;
  margin:0;border-radius:6px;overflow:hidden;
  background:transparent;border:0;position:relative;flex:0 0 auto;pointer-events:none;opacity:.35
}
.zh-dg-pending::after{content:none}
.zh-dg-pending.is-loading{
  min-height:48px;height:48px;opacity:1;border:1px solid rgba(255,255,255,.14);
  background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.03))
}
.zh-dg-pending.is-loading::after{
  content:"";position:absolute;inset:0;
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.08),transparent);
  background-size:200% 100%;opacity:1;animation:zhDgShimmer 1.1s linear infinite
}
.zh-dg-pending.is-hidden{display:none!important}
@keyframes zhDgShimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
#zh-dg-side{
  position:sticky!important;top:var(--dg-side-top,88px)!important;
  flex:0 0 var(--dg-side)!important;width:var(--dg-side)!important;
  max-width:var(--dg-side)!important;min-width:0!important;
  display:flex!important;flex-direction:column;gap:12px;
  max-height:calc(100vh - var(--dg-side-top, 88px) - 16px);overflow:auto;
  z-index:2!important;box-sizing:border-box;pointer-events:auto;
  align-self:flex-start
}
.zh-dg-widget{
  background:var(--dg-card)!important;border:1px solid var(--dg-line)!important;
  border-radius:12px;padding:var(--dg-side-pad,14px);opacity:1!important
}
.zh-dg-widget h3{margin:0 0 10px;font-size:var(--dg-widget-title,15px)}
.zh-dg-banner{display:none}
.zh-dg-sbtn{display:block;width:100%;height:36px;border-radius:8px;border:0;text-align:center;line-height:36px;text-decoration:none!important;margin-bottom:8px;font-size:13px;box-sizing:border-box}
.zh-dg-sbtn.primary{background:#3a3a3a;color:#fff!important}
.zh-dg-sbtn.ghost{background:var(--dg-elev);color:var(--dg-sub)!important;border:1px solid var(--dg-line)}
.zh-dg-follow{display:flex;gap:10px;align-items:center;padding:8px 0}
.zh-dg-follow .meta{flex:1;min-width:0}
.zh-dg-follow .name{font-size:13px}
.zh-dg-follow .desc{font-size:12px;color:var(--dg-mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.zh-dg-follow button{border:0;background:#3a3a3a;color:#fff;border-radius:8px;padding:6px 10px;font-size:12px}
.zh-dg-hotlist{display:flex;flex-direction:column;gap:0;margin:0 0 8px}
.zh-dg-hotitem{
  display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:8px;align-items:start;
  padding:7px 6px;border-radius:8px;text-decoration:none!important;color:inherit!important
}
.zh-dg-hotitem:hover{background:rgba(255,255,255,.05)}
.zh-dg-hotitem .rank{
  font-size:13px;font-weight:700;color:var(--dg-mute);line-height:1.35;text-align:right;font-variant-numeric:tabular-nums
}
.zh-dg-hotitem:nth-child(1) .rank{color:#ff6b6b}
.zh-dg-hotitem:nth-child(2) .rank{color:#f5a623}
.zh-dg-hotitem:nth-child(3) .rank{color:#e6c35c}
.zh-dg-hotitem .ht{
  font-size:var(--dg-hot-title,13px);line-height:1.35;color:var(--dg-text);
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-width:0
}
.zh-dg-hotitem .hm{
  justify-self:end;align-self:start;margin:0;padding:1px 0 0;
  font-size:var(--dg-hot-meta,11px);color:var(--dg-mute);white-space:nowrap;line-height:1.35;
  font-variant-numeric:tabular-nums
}
.zh-dg-hotitem .hm:empty{visibility:hidden}
.zh-dg-hotempty{font-size:12px;color:var(--dg-mute);padding:4px 0 8px}
#zh-dg-sentinel{height:32px;width:100%}
/* 侧栏九宫格工具栏 */
.zh-dg-navpad{padding:10px!important;position:relative!important}
.zh-dg-navgrid{
  display:grid;grid-template-columns:repeat(3,1fr);gap:8px;position:relative
}
.zh-dg-navbtn{
  appearance:none;border:1px solid var(--dg-line);background:var(--dg-elev);color:#d4d4d4;
  border-radius:12px;aspect-ratio:1;width:90%;justify-self:center;min-height:0;padding:0;margin:0;
  display:inline-flex;align-items:center;justify-content:center;cursor:pointer;
  text-decoration:none!important;position:relative;transition:background .15s,border-color .15s,color .15s
}
.zh-dg-navbtn:hover{background:#323232;border-color:rgba(255,255,255,.2);color:#fff}
.zh-dg-navbtn.is-on{border-color:rgba(255,255,255,.35);color:#fff;background:#303030}
.zh-dg-navbtn svg{width:23px;height:23px;display:block;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.zh-dg-navbtn .zh-dg-navnum{
  font-size:17px;font-weight:700;line-height:1;color:inherit;font-variant-numeric:tabular-nums
}
.zh-dg-navbtn .zh-dg-navbadge{
  position:absolute;min-width:16px;height:16px;padding:0 4px;border-radius:999px;
  background:#e25555;color:#fff;font-size:10px;font-weight:700;line-height:16px;text-align:center;
  left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;
  box-shadow:0 0 0 2px var(--dg-elev)
}
.zh-dg-navbtn.has-badge svg{opacity:.22}
.zh-dg-navbtn.has-badge .zh-dg-navnum{opacity:.22}
.zh-dg-searchpop{
  display:none;position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:5;
  background:var(--dg-card);border:1px solid var(--dg-line);border-radius:12px;padding:8px;
  box-shadow:0 12px 28px rgba(0,0,0,.45)
}
.zh-dg-searchpop.is-open{display:block;animation:zhDgSearchIn .18s ease}
@keyframes zhDgSearchIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
.zh-dg-searchpop input{
  width:100%;box-sizing:border-box;border-radius:8px;border:1px solid var(--dg-line);
  background:#1a1a1a;color:#eee;padding:8px 10px;font-size:13px;outline:none
}
.zh-dg-searchpop input:focus{border-color:rgba(255,255,255,.28)}
/* 侧栏消息面板：九宫格内嵌回复/私信/点赞 */
.zh-dg-navpad.is-inbox .zh-dg-navgrid{display:none!important}
.zh-dg-navpad.is-inbox .zh-dg-searchpop{display:none!important}
.zh-dg-inbox{display:none;flex-direction:column;gap:8px;min-height:220px}
.zh-dg-navpad.is-inbox .zh-dg-inbox{display:flex}
.zh-dg-inbox-hd{display:flex;align-items:center;gap:6px}
.zh-dg-inbox-back{
  appearance:none;border:1px solid var(--dg-line);background:var(--dg-elev);color:#ddd;
  border-radius:8px;width:28px;height:28px;padding:0;cursor:pointer;flex:none;font-size:14px;line-height:1
}
.zh-dg-inbox-back:hover{background:#323232;color:#fff}
.zh-dg-inbox-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;flex:1}
.zh-dg-inbox-tabs button{
  appearance:none;border:1px solid var(--dg-line);background:var(--dg-elev);color:#cfcfcf;
  border-radius:8px;padding:6px 4px;font-size:12px;cursor:pointer;position:relative;line-height:1.2
}
.zh-dg-inbox-tabs button.is-on{background:#303030;border-color:rgba(255,255,255,.3);color:#fff}
.zh-dg-inbox-tabs button .zh-dg-inbox-badge{
  display:none;position:absolute;top:-5px;right:-4px;min-width:14px;height:14px;padding:0 3px;
  border-radius:999px;background:#e25555;color:#fff;font-size:9px;font-weight:700;line-height:14px;text-align:center
}
.zh-dg-inbox-tabs button .zh-dg-inbox-badge.is-on{display:inline-block}
.zh-dg-inbox-list{
  max-height:min(58vh,520px);overflow:auto;border:1px solid var(--dg-line);border-radius:10px;
  background:#1a1a1a;padding:4px;position:relative;min-height:240px
}
.zh-dg-inbox-list.is-native-dock{overflow:hidden;padding:0;background:transparent;border-color:transparent}
/* 原站消息/私信浮层停靠到侧栏消息列表位置 */
body.zh-dg-v2.zh-dg-inbox-dock .zh-dg-inbox-parked,
body.zh-dg-v2.zh-dg-inbox-dock .Popover-content.zh-dg-inbox-parked,
body.zh-dg-v2.zh-dg-inbox-dock [class*="Popover-content"].zh-dg-inbox-parked{
  position:fixed!important;z-index:10060!important;max-width:none!important;max-height:none!important;
  margin:0!important;transform:none!important;box-shadow:0 12px 28px rgba(0,0,0,.5)!important;
  border-radius:10px!important;overflow:auto!important
}
body.zh-dg-v2.zh-dg-inbox-dock .zh-dg-inbox-parked .Popover-arrow,
body.zh-dg-v2.zh-dg-inbox-dock .Popover-content.zh-dg-inbox-parked + .Popover-arrow{display:none!important}
.zh-dg-inbox-item{
  display:block;padding:8px 8px;border-radius:8px;color:#e6e6e6!important;text-decoration:none!important;
  border-bottom:1px solid rgba(255,255,255,.06)
}
.zh-dg-inbox-item:last-child{border-bottom:0}
.zh-dg-inbox-item:hover{background:#262626}
.zh-dg-inbox-item.is-unread{background:rgba(194,165,139,.08)}
.zh-dg-inbox-item .t{font-size:12px;line-height:1.45;color:#ececec}
.zh-dg-inbox-item .s{font-size:11px;line-height:1.4;color:#9a9a9a;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.zh-dg-inbox-item .m{font-size:10px;color:#737373;margin-top:4px}
.zh-dg-inbox-empty,.zh-dg-inbox-err{padding:18px 10px;text-align:center;color:#8a8a8a;font-size:12px;line-height:1.5}
.zh-dg-inbox-err a{color:#d7c4b0!important}
.zh-dg-navpad.is-inbox ~ .zh-dg-widget #zh-dg-hotlist{max-height:28vh;overflow:auto}
/* 空网格无文字加载动画 */
#zh-dg-grid:empty::before,
#zh-dg-grid.is-booting::before{
  content:"";display:block;width:100%;height:120px;border-radius:12px;
  background:linear-gradient(90deg,rgba(255,255,255,.04),rgba(255,255,255,.1),rgba(255,255,255,.04));
  background-size:200% 100%;animation:zhDgShimmer 1.1s linear infinite
}
@media(max-width:900px){
  #zh-dg-layout{padding:0 20px 48px}
  #zh-dg-side{display:none!important}
}
/* —— 文章 / 回答 / 专栏页：套原站暗色主题 + 去顶栏 / 去侧栏 / 正文全宽 —— */
html.zh-dg-art,html.zh-dg-art body,html.zh-dg-art #root,html.zh-dg-art .App,html.zh-dg-art .App-main{
  background:#141414!important;color:#e0e0e0
}
html.zh-dg-art .AppHeader,
html.zh-dg-art header[role=banner],
html.zh-dg-art div:has(> header.AppHeader),
html.zh-dg-art div:has(> header.AppHeader) + div,
html.zh-dg-art .ColumnPageHeader-Wrapper,
html.zh-dg-art .PageHeader,
html.zh-dg-art .CornerButtons,
html.zh-dg-art .CornerButtonsGroup,
html.zh-dg-art .Question-sideColumn,
html.zh-dg-art .HotSearchCard,
html.zh-dg-art .AuthorCard,
html.zh-dg-art .AppBanner,
html.zh-dg-art .Post-content > div > div:has(.AuthorCard),
html.zh-dg-art .Post-content > div > div:has(.HotSearchCard),
html.zh-dg-art .zh-dg-hide-extra,
html.zh-dg-art .App-main ~ footer,
html.zh-dg-art .App > footer{display:none!important}
html.zh-dg-art .App-main{margin:0!important;padding:0!important;min-height:0!important}
html.zh-dg-art .App{padding-top:0!important;margin-top:0!important}

/* 专栏：左右分栏拆掉，主栏撑满整页宽 */
html.zh-dg-art .Post-content div:has(article.Post-Main){
  width:100%!important;max-width:none!important;min-width:0!important;margin-left:0!important;margin-right:0!important;
  padding-left:0!important;padding-right:0!important;box-sizing:border-box!important;
  background:transparent!important;box-shadow:none!important;border:0!important
}
html.zh-dg-art .Post-content div:has(article.Post-Main) > div:not(:has(article.Post-Main)){
  max-width:none!important;margin-left:0!important;margin-right:0!important;
  padding-left:clamp(16px,4vw,72px)!important;padding-right:clamp(16px,4vw,72px)!important;box-sizing:border-box!important
}
html.zh-dg-art .Post-content div:has(article.Post-Main) > div:not(:has(article.Post-Main)):has(img):not(:has(.Comments-container)){
  max-width:min(100%,960px)!important
}
html.zh-dg-art article.Post-Main{
  width:100%!important;max-width:none!important;box-sizing:border-box!important;
  padding:20px clamp(16px,4vw,72px) 0!important
}
html.zh-dg-art .Post-Title,html.zh-dg-art h1.Post-Title{
  color:#8a8a8a!important;font-size:15px!important;line-height:1.45!important;font-weight:600!important
}
html.zh-dg-art .Post-Title *,html.zh-dg-art h1.Post-Title *{color:inherit!important;font-size:inherit!important}
html.zh-dg-art .Post-RichTextContainer .RichText,
html.zh-dg-art .Post-RichTextContainer{
  font-size:17px!important;line-height:1.85!important;color:#dcdcdc!important;max-width:none!important
}
html.zh-dg-art .Post-RichTextContainer img,
html.zh-dg-art .Post-RichTextContainer figure{max-width:100%!important;height:auto!important;text-align:center}
html.zh-dg-art .Post-RichTextContainer figure img{max-width:100%!important;max-height:85vh!important;width:auto!important;height:auto!important;object-fit:contain}
html.zh-dg-art .Post-Sub,html.zh-dg-art .Recommendations-Main,html.zh-dg-art .Post-NormalSub{
  background:transparent!important;max-width:none!important;width:100%!important;box-sizing:border-box!important
}
html.zh-dg-art .Recommendations-Main > *{
  max-width:none!important;padding-left:clamp(16px,4vw,72px)!important;padding-right:clamp(16px,4vw,72px)!important;box-sizing:border-box!important
}

/* 问题 / 回答页：拆掉右栏，回答列表撑满 */
html.zh-dg-art .QuestionPage{
  padding:0 clamp(12px,3vw,56px)!important;width:100%!important;max-width:none!important;box-sizing:border-box!important
}
html.zh-dg-art .QuestionPage div:has(.Question-mainColumn),
html.zh-dg-art .Question-mainColumn{
  width:100%!important;max-width:none!important;min-width:0!important;margin-left:0!important;margin-right:0!important;
  padding-left:0!important;padding-right:0!important;box-sizing:border-box!important
}
html.zh-dg-art .QuestionHeader{
  background:#1b1b1b!important;margin:0 calc(-1 * clamp(12px,3vw,56px))!important;
  padding-left:clamp(12px,3vw,56px)!important;padding-right:clamp(12px,3vw,56px)!important;box-sizing:border-box!important
}
html.zh-dg-art .QuestionHeader-content,
html.zh-dg-art .QuestionHeader-footer-inner{
  width:auto!important;max-width:none!important;margin:0!important;padding-left:0!important;padding-right:0!important;
  box-sizing:border-box!important
}
html.zh-dg-art .QuestionHeader-footer{background:#1b1b1b!important;margin:0 calc(-1 * clamp(12px,3vw,56px))!important;padding:0 clamp(12px,3vw,56px)!important;box-sizing:border-box!important}
html.zh-dg-art .QuestionHeader-main{flex:1 1 auto!important;width:auto!important;max-width:none!important}
html.zh-dg-art .QuestionHeader-footer-main{
  width:auto!important;max-width:none!important;zoom:.75
}
html.zh-dg-art .QuestionHeader-title,html.zh-dg-art h1.QuestionHeader-title{
  color:#8a8a8a!important;font-size:16px!important;line-height:1.45!important;font-weight:600!important
}
html.zh-dg-art .QuestionHeader-title *,html.zh-dg-art h1.QuestionHeader-title *{color:inherit!important;font-size:inherit!important}
html.zh-dg-art .Card,
html.zh-dg-art .List-item,
html.zh-dg-art .AnswersNavWrapper,
html.zh-dg-art .ContentItem-actions,
html.zh-dg-art .ContentItem-actions.is-fixed,
html.zh-dg-art .CollapsedAnswers-bar,
html.zh-dg-art .Sticky{
  background-color:#1e1e1e!important;border-color:rgba(255,255,255,.08)!important;box-shadow:none!important
}
html.zh-dg-art .ContentItem-actions.is-fixed{background-color:#232323!important}
html.zh-dg-art .AnswersNavWrapper .List-item{border-bottom:1px solid rgba(255,255,255,.06)}
html.zh-dg-art .RichContent-inner .RichText,
html.zh-dg-art .RichContent-inner{font-size:16px!important;line-height:1.8!important;color:#dcdcdc!important;max-width:none!important}
html.zh-dg-art .RichContent-inner img,html.zh-dg-art .RichContent-inner figure{max-width:100%!important;height:auto!important}
html.zh-dg-art .QuestionHeader-tags,html.zh-dg-art .QuestionHeader-topics{display:none!important}
html.zh-dg-art{
  --dg-br:#c2a58b;--dg-br-dim:#a8957f;--dg-br-line:rgba(176,137,104,.3);--dg-br-fill:rgba(176,137,104,.08);--dg-br-solid:#5a4132;--dg-br-solid-hi:#6a4e3b;
  --dg-overlay:#2a2a2a;--dg-overlay-2:#323232;--dg-overlay-3:#3c3c3c;--dg-overlay-line:rgba(255,255,255,.12);--dg-overlay-hover:rgba(255,255,255,.08);
  --dg-overlay-link:#d7c4b0;--dg-overlay-link-hover:#ecd9c8;--dg-overlay-body:#ececec;--dg-overlay-sub:#b8b8b8;--dg-overlay-mute:#8e8e8e;
  --dg-text:#e8e8e8;--dg-sub:#a3a3a3;--dg-mute:#737373
}
html.zh-dg-art .Button--blue:not(.Button--primary),
html.zh-dg-art .VoteButton,
html.zh-dg-art .VoteButton--up{
  color:var(--dg-br)!important;background-color:var(--dg-br-fill)!important;border-color:var(--dg-br-line)!important;box-shadow:none!important
}
html.zh-dg-art .Button--primary.Button--blue,
html.zh-dg-art .FollowButton.Button--primary{
  color:#ecd9c8!important;background-color:var(--dg-br-solid)!important;border-color:var(--dg-br-solid)!important;box-shadow:none!important
}
html.zh-dg-art .Button--blue:not(.Button--primary):hover,
html.zh-dg-art .VoteButton:hover{background-color:rgba(176,137,104,.16)!important;color:#d8bda4!important}
html.zh-dg-art .Button--primary.Button--blue:hover,
html.zh-dg-art .FollowButton.Button--primary:hover{background-color:var(--dg-br-solid-hi)!important;border-color:var(--dg-br-solid-hi)!important}
html.zh-dg-art .Button--blue svg,html.zh-dg-art .VoteButton svg{fill:currentColor!important}
html.zh-dg-art .QuestionHeader .Button--grey{
  color:var(--dg-br-dim)!important;background-color:transparent!important;border-color:var(--dg-br-line)!important
}
html.zh-dg-art .QuestionHeader .Button--plain,
html.zh-dg-art .QuestionHeaderActions .Button{color:var(--dg-br-dim)!important}
html.zh-dg-art .QuestionHeader .Button--plain:hover,
html.zh-dg-art .QuestionHeader .Button--grey:hover{color:var(--dg-br)!important}
html.zh-dg-art a{color:inherit}
/* 回答页评论：父评/子评统一亮字；排序头与输入框去掉白底 */
html.zh-dg-art .Comments-container,
html.zh-dg-art [class*="Comments-container"],
html.zh-dg-art [class*="CommentList"],
html.zh-dg-art [class*="CommentScroller"],
html.zh-dg-art [class*="CommentItem"],
html.zh-dg-art [class*="NestComment"],
html.zh-dg-art [class*="CommentBox"],
html.zh-dg-art .CommentContent,
html.zh-dg-art [class*="CommentContent"]{
  color:#ececec!important;background-color:transparent!important
}
html.zh-dg-art .CommentContent,
html.zh-dg-art [class*="CommentContent"],
html.zh-dg-art [class*="CommentItem"] .RichText,
html.zh-dg-art [class*="NestComment"] .RichText,
html.zh-dg-art [class*="CommentItem"] p,
html.zh-dg-art [class*="NestComment"] p,
html.zh-dg-art [class*="CommentItem"] span,
html.zh-dg-art [class*="NestComment"] span,
html.zh-dg-art [class*="CommentItem"] div,
html.zh-dg-art [class*="NestComment"] div{
  color:#ececec!important
}
html.zh-dg-art [class*="CommentItem"] [class*="meta"],
html.zh-dg-art [class*="CommentItem"] [class*="meta"] *,
html.zh-dg-art [class*="CommentItem"] [class*="Meta"],
html.zh-dg-art [class*="CommentItem"] [class*="Meta"] *,
html.zh-dg-art [class*="CommentItem"] [class*="time"],
html.zh-dg-art [class*="CommentItem"] [class*="time"] *,
html.zh-dg-art [class*="CommentItem"] [class*="Time"],
html.zh-dg-art [class*="CommentItem"] [class*="Time"] *,
html.zh-dg-art [class*="CommentItem"] button,
html.zh-dg-art [class*="NestComment"] button{
  color:#b8b8b8!important
}
html.zh-dg-art [class*="CommentItem"] [class*="hot"],
html.zh-dg-art [class*="CommentItem"] [class*="hot"] *,
html.zh-dg-art [class*="CommentItem"] [class*="Hot"],
html.zh-dg-art [class*="CommentItem"] [class*="Hot"] *{
  color:#c2a58b!important
}
html.zh-dg-art .Comments-container [class*="Tab"],
html.zh-dg-art .Comments-container [class*="tab"],
html.zh-dg-art [class*="Comments-container"] button{
  background:transparent!important;color:#c2a58b!important;border-color:rgba(176,137,104,.3)!important;box-shadow:none!important
}
html.zh-dg-art .Comments-container button[class*="active"],
html.zh-dg-art .Comments-container [aria-pressed="true"],
html.zh-dg-art [class*="Comments-container"] button[class*="active"]{
  background:rgba(176,137,104,.16)!important;color:#ecd9c8!important
}
html.zh-dg-art .Comments-container .InputLike,
html.zh-dg-art .Comments-container .Editable,
html.zh-dg-art .Comments-container textarea,
html.zh-dg-art .Comments-container [class*="Input"],
html.zh-dg-art [class*="CommentBox"] .Editable,
html.zh-dg-art [class*="CommentBox"] textarea{
  background:#232323!important;color:#ececec!important;border-color:rgba(176,137,104,.28)!important;caret-color:#c2a58b!important
}
/* 评论区悬浮输入条：外框/底板暗色，内层输入框保持可读 */
html.zh-dg-art .Comments-container div:has(.InputLike),
html.zh-dg-art .Comments-container div:has(.Editable),
html.zh-dg-art [class*="Comments-container"] div:has(.InputLike),
html.zh-dg-art [class*="Comments-container"] div:has(.Editable),
html.zh-dg-art .RichContent div:has(.InputLike),
html.zh-dg-art .ContentItem div:has(.InputLike),
html.zh-dg-art .AnswerItem div:has(.InputLike),
html.zh-dg-art div:has(> .InputLike.Editable),
html.zh-dg-art .zh-dg-comment-composer{
  background:#1e1e1e!important;background-color:#1e1e1e!important;background-image:none!important;
  border-color:rgba(255,255,255,.08)!important;box-shadow:none!important
}
html.zh-dg-art .zh-dg-comment-composer .InputLike,
html.zh-dg-art .zh-dg-comment-composer .Editable,
html.zh-dg-art .zh-dg-comment-composer textarea,
html.zh-dg-art .Comments-container div:has(.InputLike) .InputLike,
html.zh-dg-art .Comments-container div:has(.Editable) .Editable{
  background:#232323!important;color:#ececec!important;border-color:rgba(176,137,104,.28)!important
}
/* 中央评论弹层：不依赖 Modal-wrapper 祖先（部分场景内容面板独立定位） */
html.zh-dg-art .Modal-wrapper,
html.zh-dg-art [class*="Modal-wrapper"],
html.zh-dg-art .Modal-backdrop,
html.zh-dg-art [class*="Modal-backdrop"]{background:rgba(0,0,0,.78)!important}
/* 圆角外缘父壳必须透明，避免白角露边 */
html.zh-dg-art div:has(> .Modal-content),
html.zh-dg-art div:has(> [class*="Modal-content"]),
body.zh-dg-v2 div:has(> .Modal-content),
body.zh-dg-v2 div:has(> [class*="Modal-content"]){
  background:transparent!important;background-color:transparent!important;background-image:none!important;
  border:0!important;outline:0!important;box-shadow:none!important;
  border-radius:12px!important;overflow:hidden!important;clip-path:inset(0 round 12px)!important
}
html.zh-dg-art .Modal-inner,
html.zh-dg-art [class*="Modal-inner"],
html.zh-dg-art .Modal-content,
html.zh-dg-art [class*="Modal-content"],
html.zh-dg-art .zh-dg-comment-overlay,
body.zh-dg-v2 .Modal-content,
body.zh-dg-v2 [class*="Modal-content"]{
  background:#2a2a2a!important;background-color:#2a2a2a!important;color:#ececec!important;
  border:0!important;outline:0!important;box-shadow:0 18px 48px rgba(0,0,0,.88)!important;
  border-radius:12px!important;overflow:hidden!important;clip-path:inset(0 round 12px)!important;
  isolation:isolate!important
}
/* 评论更紧凑 + 回复入口收成信息行右侧芯片 */
html.zh-dg-art .Modal-content .CommentContent,
html.zh-dg-art [class*="Modal-content"] .CommentContent,
html.zh-dg-art .zh-dg-comment-overlay .CommentContent,
html.zh-dg-art .Comments-container .CommentContent,
html.zh-dg-art [class*="Comments-container"] .CommentContent{
  line-height:1.35!important;margin:2px 0 0!important;padding:0!important
}
html.zh-dg-art .Modal-content .CommentContent + div,
html.zh-dg-art [class*="Modal-content"] .CommentContent + div,
html.zh-dg-art .zh-dg-comment-overlay .CommentContent + div,
html.zh-dg-art .Comments-container .CommentContent + div{
  margin-top:2px!important;padding-top:0!important;padding-bottom:0!important
}
html.zh-dg-art .zh-dg-comment-block{margin:0 0 6px!important;padding:0 12px!important}
/* 源按钮视觉隐藏但仍可程序点击（display:none 会导致二次收起失效） */
html.zh-dg-art .zh-dg-reply-expand-src,
body.zh-dg-v2 .zh-dg-reply-expand-src{
  position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;
  overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important;
  opacity:0!important;pointer-events:none!important
}
/* 日期/地区原位不动；展开芯片紧跟其后，不右对齐到行尾 */
html.zh-dg-art .zh-dg-comment-datehost{
  display:inline-flex!important;align-items:center!important;flex-wrap:nowrap!important;gap:6px!important
}
html.zh-dg-art .Modal-content button.zh-dg-reply-chip,
html.zh-dg-art [class*="Modal-content"] button.zh-dg-reply-chip,
html.zh-dg-art .zh-dg-comment-overlay button.zh-dg-reply-chip,
html.zh-dg-art .zh-dg-reply-chip,
body.zh-dg-v2 .zh-dg-reply-chip{
  margin:0!important;flex:0 0 auto!important;border:0!important;background:transparent!important;
  color:#c2a58b!important;font-size:12px!important;line-height:1.2!important;padding:0!important;
  cursor:pointer!important;box-shadow:none!important;opacity:1!important;
  display:inline-flex!important;align-items:center!important;gap:3px!important;vertical-align:middle!important
}
html.zh-dg-art .Modal-content button.zh-dg-reply-chip:hover,
html.zh-dg-art .zh-dg-reply-chip:hover,
body.zh-dg-v2 .zh-dg-reply-chip:hover{color:#ecd9c8!important}
html.zh-dg-art .zh-dg-reply-chip .zh-dg-tri,
body.zh-dg-v2 .zh-dg-reply-chip .zh-dg-tri{
  width:12px!important;height:12px!important;flex:none!important;display:block!important;
  fill:currentColor!important;stroke:none!important;transition:transform .16s ease;transform-origin:50% 55%
}
html.zh-dg-art .zh-dg-reply-chip.is-open .zh-dg-tri,
body.zh-dg-v2 .zh-dg-reply-chip.is-open .zh-dg-tri{transform:rotate(180deg)}
html.zh-dg-art .Modal-content > *,
html.zh-dg-art [class*="Modal-content"] > *,
html.zh-dg-art .Modal-content div,
html.zh-dg-art [class*="Modal-content"] div,
html.zh-dg-art .Modal-content section,
html.zh-dg-art [class*="Modal-content"] section,
html.zh-dg-art .Modal-content .Card,
html.zh-dg-art [class*="Modal-content"] [class*="Comments"],
html.zh-dg-art [class*="Modal-content"] [class*="Comment"],
html.zh-dg-art .zh-dg-comment-overlay,
html.zh-dg-art .zh-dg-comment-overlay div,
html.zh-dg-art .zh-dg-comment-overlay [class*="Comment"]{
  background:#2a2a2a!important;background-color:#2a2a2a!important;background-image:none!important;
  color:#ececec!important;border-color:rgba(255,255,255,.06)!important;box-shadow:none!important
}
html.zh-dg-art .Modal-content .CommentContent,
html.zh-dg-art [class*="Modal-content"] .CommentContent,
html.zh-dg-art [class*="Modal-content"] [class*="CommentContent"],
html.zh-dg-art [class*="Modal-content"] [class*="CommentItem"],
html.zh-dg-art [class*="Modal-content"] [class*="CommentItem"] *,
html.zh-dg-art [class*="Modal-content"] [class*="NestComment"] *,
html.zh-dg-art .zh-dg-comment-overlay .CommentContent,
html.zh-dg-art .zh-dg-comment-overlay [class*="CommentContent"],
html.zh-dg-art .zh-dg-comment-overlay [class*="CommentItem"] *,
html.zh-dg-art .zh-dg-comment-overlay [class*="NestComment"] *{
  color:#ececec!important
}
html.zh-dg-art .Modal-content button,
html.zh-dg-art [class*="Modal-content"] button,
html.zh-dg-art [class*="Modal-content"] [class*="meta"],
html.zh-dg-art [class*="Modal-content"] [class*="time"],
html.zh-dg-art .zh-dg-comment-overlay button,
html.zh-dg-art .zh-dg-comment-overlay [class*="meta"],
html.zh-dg-art .zh-dg-comment-overlay [class*="time"]{
  color:#b8b8b8!important;background:transparent!important;border-color:rgba(176,137,104,.3)!important
}
html.zh-dg-art .Modal-content button[class*="active"],
html.zh-dg-art [class*="Modal-content"] button[class*="active"],
html.zh-dg-art [class*="Modal-content"] [aria-pressed="true"],
html.zh-dg-art .zh-dg-comment-overlay button[class*="active"]{
  background:rgba(176,137,104,.16)!important;color:#ecd9c8!important
}
html.zh-dg-art .Modal-content textarea,
html.zh-dg-art .Modal-content input,
html.zh-dg-art .Modal-content .Input,
html.zh-dg-art .Modal-content [class*="Input"],
html.zh-dg-art .Modal-content .Editable,
html.zh-dg-art .Modal-content .InputLike,
html.zh-dg-art [class*="Modal-content"] textarea,
html.zh-dg-art [class*="Modal-content"] .Editable,
html.zh-dg-art [class*="Modal-content"] .InputLike,
html.zh-dg-art .zh-dg-comment-overlay textarea,
html.zh-dg-art .zh-dg-comment-overlay .Editable,
html.zh-dg-art .zh-dg-comment-overlay .InputLike{
  background:#232323!important;color:#ececec!important;border-color:rgba(176,137,104,.28)!important;caret-color:#c2a58b!important
}
html.zh-dg-art .Modal-content a,
html.zh-dg-art [class*="Modal-content"] a,
html.zh-dg-art .zh-dg-comment-overlay a{color:#d7c4b0!important}
/* 写回答：表单、工具栏、创作助手与周边底板统一暗色 */
html.zh-dg-art .AnswerFormPortalContainer,
html.zh-dg-art [class*="AnswerFormPortal"],
html.zh-dg-art [class*="AnswerForm"],
html.zh-dg-art [class*="AnswerEditor"],
html.zh-dg-art [class*="QuestionAnswers-answerForm"],
html.zh-dg-art .Editable-toolbar,
html.zh-dg-art [class*="Editable-toolbar"],
html.zh-dg-art [class*="EditorToolbar"],
html.zh-dg-art [class*="CreationAssistant"],
html.zh-dg-art [class*="CreatorAssistant"],
html.zh-dg-art [class*="CreationHub"],
html.zh-dg-art aside:has([class*="Creation"]),
html.zh-dg-art div:has(> .Editable-toolbar),
html.zh-dg-art div:has(> [class*="Editable-toolbar"]){
  background:#1e1e1e!important;color:#e8e8e8!important;border-color:rgba(255,255,255,.08)!important;box-shadow:none!important
}
html.zh-dg-art .Editable-toolbar button,
html.zh-dg-art [class*="Editable-toolbar"] button,
html.zh-dg-art [class*="EditorToolbar"] button,
html.zh-dg-art .Editable-toolbar [class*="Button"],
html.zh-dg-art [class*="Editable-toolbar"] [class*="Button"]{
  background:transparent!important;color:#d2d2d2!important;border-color:transparent!important;opacity:1!important
}
html.zh-dg-art .Editable-toolbar svg,
html.zh-dg-art [class*="Editable-toolbar"] svg,
html.zh-dg-art [class*="EditorToolbar"] svg,
html.zh-dg-art .Editable-toolbar path,
html.zh-dg-art [class*="Editable-toolbar"] path{
  fill:#d2d2d2!important;color:#d2d2d2!important;stroke:#d2d2d2!important;opacity:1!important
}
html.zh-dg-art .Editable-toolbar button:hover,
html.zh-dg-art [class*="Editable-toolbar"] button:hover{
  background:rgba(176,137,104,.14)!important;color:#ecd9c8!important
}
html.zh-dg-art .AnswerForm .Editable,
html.zh-dg-art [class*="AnswerForm"] .Editable,
html.zh-dg-art [class*="AnswerForm"] .DraftEditor-root,
html.zh-dg-art [class*="AnswerForm"] .public-DraftEditor-content,
html.zh-dg-art [class*="AnswerEditor"] .Editable{
  background:#1a1a1a!important;color:#e8e8e8!important;caret-color:#c2a58b!important
}
html.zh-dg-art .AnswerFormPortalContainer,
html.zh-dg-art div:has(> .AnswerFormPortalContainer){
  background:#141414!important
}
/* 头像悬停资料卡：跟文章页同一套暗色，避免白底浅字 */
html.zh-dg-art .HoverCard,
html.zh-dg-art [class*="HoverCard"],
html.zh-dg-art .Popover-content,
html.zh-dg-art [class*="Popover-content"],
body.zh-dg-v2 .HoverCard,
body.zh-dg-v2 [class*="HoverCard"]{
  background:#1e1e1e!important;color:#ececec!important;
  border-color:rgba(255,255,255,.14)!important;
  box-shadow:0 16px 40px rgba(0,0,0,.55)!important
}
html.zh-dg-art .HoverCard div,
html.zh-dg-art [class*="HoverCard"] div,
html.zh-dg-art .Popover-content div,
html.zh-dg-art [class*="Popover-content"] div,
body.zh-dg-v2 .HoverCard div,
body.zh-dg-v2 [class*="HoverCard"] div{
  background-color:transparent!important;color:#e6e6e6!important
}
html.zh-dg-art .Popover-content [class*="name"],
html.zh-dg-art .Popover-content [class*="Name"],
html.zh-dg-art [class*="HoverCard"] [class*="name"],
html.zh-dg-art [class*="HoverCard"] [class*="Name"],
body.zh-dg-v2 [class*="HoverCard"] [class*="name"],
body.zh-dg-v2 [class*="HoverCard"] [class*="Name"]{
  color:#f7f7f7!important
}
html.zh-dg-art .Popover-content *,
html.zh-dg-art [class*="HoverCard"] *,
html.zh-dg-art [class*="Popover-content"] *,
body.zh-dg-v2 [class*="HoverCard"] *{
  color:#e8e8e8!important
}
html.zh-dg-art .Popover-content *:not(.Button--primary):not(img),
html.zh-dg-art [class*="HoverCard"] *:not(.Button--primary):not(img),
html.zh-dg-art [class*="Popover-content"] *:not(.Button--primary):not(img),
body.zh-dg-v2 [class*="HoverCard"] *:not(.Button--primary):not(img){
  background-color:transparent!important
}
html.zh-dg-art .Popover-content .Button--primary,
html.zh-dg-art .Popover-content .Button--primary *,
html.zh-dg-art [class*="HoverCard"] .Button--primary,
html.zh-dg-art [class*="HoverCard"] .Button--primary *,
html.zh-dg-art .Popover-content .FollowButton,
html.zh-dg-art .Popover-content .FollowButton *{
  color:#ecd9c8!important;background-color:var(--dg-br-solid)!important;border-color:var(--dg-br-solid)!important
}
html.zh-dg-art .Popover-content button:not(.Button--primary),
html.zh-dg-art [class*="HoverCard"] button:not(.Button--primary),
body.zh-dg-v2 [class*="HoverCard"] button:not(.Button--primary){
  background:transparent!important;color:#f2f2f2!important;
  border:1px solid rgba(255,255,255,.28)!important
}
/* 问题页话题实体卡（电影/书籍等浅灰底） */
html.zh-dg-art .VotableTopicCard,
html.zh-dg-art .QuestionHeaderTopicMeta,
html.zh-dg-art .QuestionHeader a:has(.topicMetaTitle),
html.zh-dg-art a:has(.topicMetaTitle){
  background:#232323!important;background-color:#232323!important;
  border-color:rgba(255,255,255,.1)!important;color:#e8e8e8!important;box-shadow:none!important
}
html.zh-dg-art .topicMetaTitle,
html.zh-dg-art a:has(.topicMetaTitle) .topicMetaTitle{color:#f0f0f0!important}
html.zh-dg-art a:has(.topicMetaTitle) div,
html.zh-dg-art a:has(.topicMetaTitle) span,
html.zh-dg-art .VotableTopicCard div,
html.zh-dg-art .VotableTopicCard span{color:#cfcfcf!important}
html.zh-dg-art a:has(.topicMetaTitle) button,
html.zh-dg-art .VotableTopicCard button,
html.zh-dg-art .QuestionHeaderTopicMeta button{
  background:#2a2a2a!important;border-color:rgba(255,255,255,.14)!important;color:#ddd!important
}
/* 所属专栏卡（悬停/内嵌）：白底黑字改暗色，保留棕色订阅 */
html.zh-dg-art .zh-dg-belong-col,
html.zh-dg-art .zh-dg-topic-card{
  background:#1e1e1e!important;background-color:#1e1e1e!important;background-image:none!important;
  color:#e8e8e8!important;border-color:rgba(255,255,255,.12)!important;
  box-shadow:0 12px 32px rgba(0,0,0,.45)!important
}
html.zh-dg-art .zh-dg-belong-col *:not(.Button--primary):not(img):not(svg):not(path),
html.zh-dg-art .zh-dg-topic-card *:not(.Button--primary):not(img):not(svg):not(path){
  color:#e6e6e6!important;border-color:rgba(255,255,255,.1)!important;
  background-image:none!important
}
html.zh-dg-art .zh-dg-belong-col div:not(:has(.Button--primary)):not(:has(button.Button--primary)),
html.zh-dg-art .zh-dg-belong-col section,
html.zh-dg-art .zh-dg-belong-col aside{
  background-color:transparent!important
}
html.zh-dg-art .zh-dg-belong-col .Button--primary,
html.zh-dg-art .zh-dg-belong-col .Button--primary *,
html.zh-dg-art .zh-dg-belong-col button.Button--primary{
  color:#ecd9c8!important;background-color:var(--dg-br-solid)!important;border-color:var(--dg-br-solid)!important
}
/* 赞同栏上方常见内嵌专栏卡：浅底盒子兜底 */
html.zh-dg-art .RichContent > div:has(button.Button--primary):has(img),
html.zh-dg-art .ContentItem > div:has(button.Button--primary):has(img),
html.zh-dg-art .AnswerItem > div:has(button.Button--primary):has(img),
html.zh-dg-art div:has(> .ContentItem-actions) > div:has(button.Button--primary):has(img){
  background:#1e1e1e!important;background-color:#1e1e1e!important;color:#e8e8e8!important;
  border-color:rgba(255,255,255,.12)!important;box-shadow:none!important
}
.zh-dg-img-name{display:none}
${articleImageLayoutCss()}
/* 藏图：拆掉环绕/并排，图片名嵌在正文里；预览层挂在页面上，按原图像素显示 */
html.zh-dg-hide-imgs.zh-dg-art .Post-RichTextContainer figure,
html.zh-dg-hide-imgs.zh-dg-art .Post-RichText figure,
html.zh-dg-hide-imgs.zh-dg-art .RichContent-inner figure,
html.zh-dg-hide-imgs.zh-dg-art .RichContent-inner .RichText figure,
html.zh-dg-hide-imgs.zh-dg-art .QuestionRichText figure,
html.zh-dg-hide-imgs.zh-dg-art .PinItem .RichText figure,
html.zh-dg-hide-imgs.zh-dg-art .zh-dg-img-pair,
html.zh-dg-hide-imgs.zh-dg-art .zh-dg-img-pair-cell{
  float:none!important;clear:none!important;shape-outside:none!important;
  width:auto!important;max-width:100%!important;height:auto!important;margin:0!important
}
html.zh-dg-hide-imgs.zh-dg-art .zh-dg-img-gone[data-zh-dg-gone],
html.zh-dg-hide-imgs.zh-dg-art [class*="CommentItem"] .zh-dg-img-gone[data-zh-dg-gone],
html.zh-dg-hide-imgs.zh-dg-art [class*="CommentContent"] .zh-dg-img-gone[data-zh-dg-gone],
html.zh-dg-hide-imgs.zh-dg-art [class*="NestComment"] .zh-dg-img-gone[data-zh-dg-gone]{
  display:none!important;float:none!important;clear:none!important;width:0!important;height:0!important;
  min-width:0!important;min-height:0!important;max-width:0!important;max-height:0!important;
  margin:0!important;padding:0!important;border:0!important;border-radius:0!important;
  background:none!important;background-image:none!important;
  box-shadow:none!important;shape-outside:none!important;overflow:hidden!important
}
html.zh-dg-hide-imgs.zh-dg-art .Post-RichText img.zh-dg-collapsed:not(.ztext-math):not(.Formula-image):not(.zh-dg-pop-img),
html.zh-dg-hide-imgs.zh-dg-art .Post-RichTextContainer figure img.zh-dg-collapsed:not(.ztext-math):not(.Formula-image):not(.zh-dg-pop-img),
html.zh-dg-hide-imgs.zh-dg-art .RichContent-inner .RichText img.zh-dg-collapsed:not(.ztext-math):not(.Formula-image):not(.zh-dg-pop-img),
html.zh-dg-hide-imgs.zh-dg-art .QuestionRichText img.zh-dg-collapsed:not(.ztext-math):not(.Formula-image):not(.zh-dg-pop-img),
html.zh-dg-hide-imgs.zh-dg-art .PinItem .RichText img.zh-dg-collapsed:not(.ztext-math):not(.Formula-image):not(.zh-dg-pop-img),
html.zh-dg-hide-imgs.zh-dg-art [class*="CommentItem"] img.zh-dg-collapsed,
html.zh-dg-hide-imgs.zh-dg-art [class*="CommentContent"] img.zh-dg-collapsed,
html.zh-dg-hide-imgs.zh-dg-art [class*="NestComment"] img.zh-dg-collapsed,
html.zh-dg-hide-imgs.zh-dg-art [class*="Comment"] img.zh-dg-collapsed:not(.zh-dg-pop-img),
html.zh-dg-hide-imgs.zh-dg-art img.Avatar,
html.zh-dg-hide-imgs.zh-dg-art .Avatar img,
html.zh-dg-hide-imgs.zh-dg-art [class*="Avatar"] img:not(.zh-dg-pop-img){
  display:none!important;width:0!important;height:0!important;margin:0!important;pointer-events:none!important
}
html.zh-dg-hide-imgs.zh-dg-art .zh-dg-img-name{
  display:inline-block!important;position:static!important;float:none!important;
  width:auto!important;max-width:max-content!important;height:auto!important;min-height:0!important;
  margin:0 0.2em!important;padding:0 0.2em!important;border-radius:4px;cursor:zoom-in;
  background:#2a2a2a!important;color:#f3f3f3!important;border:1px solid rgba(255,255,255,.16);
  font-size:inherit;line-height:inherit;vertical-align:baseline;pointer-events:auto;white-space:nowrap;
  box-shadow:none!important
}
#zh-dg-img-pop{
  display:none;position:fixed;z-index:2147483646;left:50%;top:50%;transform:translate(-50%,-50%);
  margin:0;padding:0;border:0;background:transparent;box-shadow:0 12px 32px rgba(0,0,0,.55);
  pointer-events:none;line-height:0
}
#zh-dg-img-pop .zh-dg-pop-img{
  display:block!important;width:auto!important;height:auto!important;
  max-width:50vw!important;max-height:50vh!important;
  float:none!important;margin:0!important;object-fit:contain
}`;

  function injectCss() {
    if (injectCss._done) return;
    injectCss._done = true;
    if (typeof GM_addStyle === "function") GM_addStyle(CSS);
    else {
      const s = document.createElement("style");
      s.id = "zh-dg-main-style";
      s.textContent = CSS;
      document.documentElement.appendChild(s);
    }
  }
  // document-start 尽早注入主样式，缩短原站闪现
  if (isHome() || isArticlePage()) whenRoot(injectCss);

  const rendered = new Set();
  const orderList = []; // 原始纵向顺序
  let SEEN = new WeakSet();
  const store = new Map(); // key -> item meta
  const COL_W = 280;
  const COL_GAP = 14;
  const COL_MIN = 3;
  const COL_MAX = 8;
  const COL_KEY = "zh-dg-cols";
  let colCount = 0;

  function clampCols(n) {
    const v = Math.round(Number(n));
    if (!Number.isFinite(v)) return null;
    return Math.min(COL_MAX, Math.max(COL_MIN, v));
  }

  function getPreferredCols() {
    try {
      const v = clampCols(localStorage.getItem(COL_KEY));
      if (v != null) return v;
    } catch (_) {}
    return null;
  }

  function setPreferredCols(n) {
    const v = clampCols(n);
    if (v == null) return null;
    try {
      localStorage.setItem(COL_KEY, String(v));
    } catch (_) {}
    return v;
  }

  function calcColCount() {
    const preferred = getPreferredCols();
    if (preferred != null) return preferred;
    const grid = document.getElementById("zh-dg-grid");
    const w = grid?.clientWidth || 0;
    if (w < 40) return Math.max(COL_MIN, colCount || COL_MIN);
    return clampCols(Math.floor((w + COL_GAP) / (COL_W + COL_GAP))) || COL_MIN;
  }

  function px(n) {
    return `${Math.round(n * 10) / 10}px`;
  }

  /** 按列数 + devicePixelRatio 缩放字号 / 侧栏 / 图标，避免窄卡溢出 */
  function applyDensity(cols) {
    const n = clampCols(cols) || colCount || COL_MIN;
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
    // 高 PPI 略放大，抵消物理像素更密带来的偏小感
    const ppiBoost = 1 + (dpr - 1) * 0.06;
    const t = (n - COL_MIN) / (COL_MAX - COL_MIN); // 0..1 越密越大

    const title = (15.2 - t * 3.2) * ppiBoost;
    const excerpt = (13 - t * 1.8) * ppiBoost;
    const excerptText = (13.5 - t * 1.8) * ppiBoost;
    const full = (13.8 - t * 1.4) * ppiBoost;
    const gap = 10 - t * 4;
    const padX = 10 - t * 3;
    const padY = 10 - t * 3;
    const radius = 10 - t * 2;
    // 侧栏保底可读宽度（约 220~260）
    const side = Math.round(260 - t * 40);
    const sidePad = 12 - t * 3;
    const hotTitle = (13 - t * 1.2) * ppiBoost;
    const hotMeta = (11 - t * 0.8) * ppiBoost;
    const widgetTitle = (14 - t * 1.4) * ppiBoost;
    const layoutGap = 14 - t * 4;
    const kind = Math.max(6, 7 - t * 1);
    const footPad = Math.max(3, 6 - t * 2);
    const icoGap = Math.max(0, 1 - t);

    // 估算单卡可用宽度，保证 7 个图标 + 色点不溢出
    const layout = document.getElementById("zh-dg-layout");
    const layoutW = layout?.clientWidth || window.innerWidth || 1400;
    const gridAvail = Math.max(240, layoutW - side - layoutGap - 40);
    const cardW = Math.max(96, (gridAvail - gap * (n - 1)) / n);
    const iconsBudget = Math.max(70, cardW - footPad * 2 - kind - 8);
    const ico = Math.max(16, Math.min(32, Math.floor(iconsBudget / 7)));
    const icoSvg = Math.max(11, Math.min(16, Math.round(ico * 0.52)));

    const vars = {
      "--dg-title": px(title),
      "--dg-excerpt": px(excerpt),
      "--dg-excerpt-text": px(excerptText),
      "--dg-full": px(full),
      "--dg-gap": px(gap),
      "--dg-pad": px(padX),
      "--dg-pad-x": px(padX),
      "--dg-pad-y": px(padY),
      "--dg-radius": px(radius),
      "--dg-side": px(side),
      "--dg-side-pad": px(sidePad),
      "--dg-hot-title": px(hotTitle),
      "--dg-hot-meta": px(hotMeta),
      "--dg-widget-title": px(widgetTitle),
      "--dg-layout-gap": px(layoutGap),
      "--dg-kind": px(kind),
      "--dg-foot-pad": px(footPad),
      "--dg-ico-gap": px(icoGap),
      "--dg-ico": px(ico),
      "--dg-ico-svg": px(icoSvg),
    };
    const roots = [document.documentElement, document.body].filter(Boolean);
    roots.forEach((root) => {
      root.setAttribute("data-zh-dg-cols", String(n));
      Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    });
  }

  function applyColCount(n, announce) {
    const v = setPreferredCols(n);
    if (v == null) return;
    ensureColumns(v);
    updateColNumBadge();
    if (announce) setStatus(`列数：${v}`);
  }

  function findHeaderAvatarHit() {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return null;
    const img =
      header.querySelector("img.Avatar") ||
      header.querySelector(".Avatar img") ||
      header.querySelector("img[class*='Avatar']");
    if (!img) return null;
    return (
      img.closest("button, a, [role='button'], .AppHeader-profileEntry, .AppHeader-userInfo, .AppHeader-profile") ||
      img
    );
  }

  function bindAvatarColWheel() {
    const hit = findHeaderAvatarHit();
    if (!hit) return;
    if (hit.dataset.zhDgColWheel === "1") return;
    hit.dataset.zhDgColWheel = "1";
    hit.title = (hit.title ? hit.title + " · " : "") + `悬停滚轮切换列数 ${COL_MIN}~${COL_MAX}`;
    hit.addEventListener(
      "wheel",
      (ev) => {
        if (!isHome() || !bootUi._active) return;
        ev.preventDefault();
        ev.stopPropagation();
        const cur = getPreferredCols() || colCount || calcColCount();
        // 滚轮向下 → 列数减少（卡片变宽）；向上 → 列数增加
        const next = clampCols(cur + (ev.deltaY > 0 ? -1 : 1));
        if (next == null || next === cur) {
          setStatus(`列数已是 ${cur}（范围 ${COL_MIN}~${COL_MAX}）`);
          return;
        }
        applyColCount(next);
      },
      { passive: false }
    );
  }

  function cardElByKey(root, key) {
    return [...root.querySelectorAll(".zh-dg-card")].find((el) => el.getAttribute("data-key") === key) || null;
  }

  function ensureColumns(n) {
    const grid = document.getElementById("zh-dg-grid");
    if (!grid) return [];
    const needRebuild =
      colCount !== n ||
      grid.children.length !== n ||
      ![...grid.children].every((c) => c.classList.contains("zh-dg-col"));
    if (!needRebuild) {
      applyDensity(n);
      ensurePendingSlots();
      return [...grid.children];
    }

    const cards = orderList.map((k) => cardElByKey(grid, k)).filter(Boolean);
    grid.innerHTML = "";
    for (let i = 0; i < n; i++) {
      const col = document.createElement("div");
      col.className = "zh-dg-col";
      grid.appendChild(col);
    }
    const cols = [...grid.children];
    // 重建时按最短列贪心重排，减少高低差
    cards.forEach((card) => appendToShortestCol(cols, card));
    colCount = n;
    applyDensity(n);
    ensurePendingSlots();
    queueFillColumns("rebuild");
    return cols;
  }

  function colCardsHeight(col) {
    if (!col) return 0;
    let h = 0;
    let n = 0;
    col.querySelectorAll(":scope > .zh-dg-card").forEach((c) => {
      h += c.offsetHeight || 0;
      n += 1;
    });
    if (n > 1) {
      const gap = parseFloat(getComputedStyle(col).gap) || 10;
      h += gap * (n - 1);
    }
    return h;
  }

  function shortestCol(cols) {
    let best = cols[0];
    let bestH = Infinity;
    for (const col of cols) {
      const h = colCardsHeight(col);
      if (h < bestH) {
        bestH = h;
        best = col;
      }
    }
    return best;
  }

  function appendToCol(col, el) {
    if (!col || !el) return;
    const pending = col.querySelector(":scope > .zh-dg-pending");
    if (pending) col.insertBefore(el, pending);
    else col.appendChild(el);
  }

  function appendToShortestCol(cols, el) {
    if (!cols?.length || !el) return null;
    const col = shortestCol(cols);
    appendToCol(col, el);
    return col;
  }

  function colLastCardBottom(col) {
    const cards = col.querySelectorAll(":scope > .zh-dg-card");
    if (!cards.length) {
      const r = col.getBoundingClientRect();
      return r.top + window.scrollY;
    }
    const last = cards[cards.length - 1];
    return last.getBoundingClientRect().bottom + window.scrollY;
  }

  /** 视口内有列底缺口，或列间高度差过大时需要补载 */
  function columnsNeedFill(edgePx = 220) {
    const cols = [...document.querySelectorAll("#zh-dg-grid > .zh-dg-col")];
    if (!cols.length) return true;
    if (!rendered.size) return true;
    const viewBottom = window.scrollY + window.innerHeight;
    let maxB = 0;
    let minB = Infinity;
    for (const col of cols) {
      const b = colLastCardBottom(col);
      maxB = Math.max(maxB, b);
      minB = Math.min(minB, b);
      if (b < viewBottom - edgePx) return true;
    }
    if (maxB - minB > 420) return true;
    return false;
  }

  let fillQueued = false;
  let fillRunning = false;
  function queueFillColumns(reason) {
    if (fillQueued || fillRunning) return;
    fillQueued = true;
    requestAnimationFrame(() => {
      fillQueued = false;
      fillColumnsIfNeeded(reason);
    });
  }

  async function fillColumnsIfNeeded(reason) {
    if (!isHome() || !bootUi._active || fillRunning) return;
    if (feedState.ended) return;
    fillRunning = true;
    try {
      let guard = 0;
      while (
        guard < 10 &&
        isHome() &&
        bootUi._active &&
        !feedState.ended &&
        columnsNeedFill()
      ) {
        guard += 1;
        const before = rendered.size;
        await loadMore("fill-" + (reason || "auto") + "-" + guard);
        // 等布局落地再测高度
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (rendered.size <= before && !feedState.nextUrl) break;
        if (!columnsNeedFill()) break;
      }
    } finally {
      fillRunning = false;
    }
  }

  function ensurePendingSlots() {
    const cols = [...document.querySelectorAll("#zh-dg-grid > .zh-dg-col")];
    if (!cols.length) return;
    const show = !feedState.ended;
    cols.forEach((col) => {
      let slot = col.querySelector(":scope > .zh-dg-pending");
      if (!slot) {
        slot = document.createElement("div");
        slot.className = "zh-dg-pending";
        slot.setAttribute("aria-hidden", "true");
        col.appendChild(slot);
      } else if (slot !== col.lastElementChild) {
        col.appendChild(slot);
      }
      slot.style.minHeight = "";
      slot.classList.toggle("is-hidden", !show);
    });
  }

  function layoutCols() {
    const n = calcColCount();
    ensureColumns(n);
    applyDensity(n);
    queueFillColumns("layout");
  }

  function hideUnwantedNavTabs() {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return;
    const hideHref = (href) =>
      /^\/hot(?:\/|$|\?)/.test(href) ||
      /column-square/.test(href) ||
      /\/ring(?:\/|$|\?)/.test(href) ||
      /^\/pub(?:\/|$|\?)/.test(href);
    header.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      const txt = (a.textContent || "").replace(/\s+/g, "").trim();
      if (hideHref(href) || /^(热榜|专栏|圈子)$/.test(txt)) {
        a.classList.add("zh-dg-hide-nav-tab");
        try {
          a.style.setProperty("display", "none", "important");
        } catch (_) {}
      }
    });
  }

  function hideHeaderLogo() {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return;
    header.querySelectorAll("a").forEach((a) => {
      const label = (a.getAttribute("aria-label") || "").trim();
      const txt = (a.textContent || "").replace(/\s+/g, "").trim();
      // 只隐藏明确的品牌入口，避免把带 svg 的消息/私信链接误藏
      if (label === "知乎" || label === "知乎首页" || txt === "知乎") {
        a.classList.add("zh-dg-hide-logo");
      }
    });
  }

  function hideZhidaEntry() {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return;

    const mark = (el) => {
      if (!el || el.nodeType !== 1) return;
      el.classList.add("zh-dg-hide-zhida");
      try {
        el.style.setProperty("display", "none", "important");
      } catch (_) {}
    };

    header.querySelectorAll("a[href*='zhida'], a[href*='zhida.ai']").forEach(mark);

    header.querySelectorAll("a, button, div, span").forEach((el) => {
      const aria = (el.getAttribute("aria-label") || "").replace(/\s+/g, "");
      if (aria === "直答" || aria.includes("知乎直答")) {
        mark(el.closest("a, button") || el);
        return;
      }
      const direct = [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.replace(/\s+/g, ""))
        .join("");
      if (direct !== "直答") return;
      // 向上找到整颗胶囊按钮（含图标 +「直答」）
      let p = el;
      for (let i = 0; i < 6 && p && p !== header; i++) {
        const t = (p.textContent || "").replace(/\s+/g, "");
        if (
          (p.matches?.("a, button") || p.getAttribute?.("role") === "button") &&
          t.includes("直答") &&
          t.length <= 12
        ) {
          mark(p);
          return;
        }
        if (t === "直答" || (t.includes("直答") && t.length <= 8 && p.querySelector?.("svg, img"))) {
          mark(p);
          return;
        }
        p = p.parentElement;
      }
    });
  }

  function ensureLayout() {
    let layout = document.getElementById("zh-dg-layout");
    const host = document.querySelector(".App-main") || document.body;
    const shell = document.getElementById("zh-dg-shell");
    if (!layout) {
      layout = document.createElement("div");
      layout.id = "zh-dg-layout";
      if (shell?.parentElement) {
        shell.parentElement.insertBefore(layout, shell);
        layout.appendChild(shell);
      } else {
        host.prepend(layout);
      }
    } else if (host !== document.body && layout.parentElement !== host && !host.contains(layout)) {
      host.prepend(layout);
    }
    return layout;
  }

  function placeSideBelowHeader() {
    const side = document.getElementById("zh-dg-side");
    if (!side) return;
    const layout = ensureLayout();
    if (side.parentElement !== layout) layout.appendChild(side);
    // 顶栏已移除：侧栏贴顶
    const topPx = "12px";
    document.documentElement.style.setProperty("--dg-side-top", topPx);
    document.body?.style.setProperty("--dg-side-top", topPx);
    ["position", "right", "left", "top", "max-height", "z-index", "transform"].forEach((k) => {
      side.style.removeProperty(k);
    });
  }

  function isNativeSidebarLike(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === "zh-dg-side" || el.closest("#zh-dg-layout, #zh-dg-scraper")) return false;
    if (el.closest(".Modal-wrapper, [class*='Modal-wrapper'], [role='dialog'], .Popover-content, [class*='Popover-content']")) {
      return false;
    }
    const t = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (t.length > 400 || t.length < 8) return false;
    const hitCreator = t.includes("创作中心") && (t.includes("进入创作中心") || t.includes("草稿"));
    const hitHot = (t.includes("热榜") || t.includes("热门榜单")) && /\d+\s*万热度|\d+\s*热度/.test(t);
    return hitCreator || hitHot;
  }

  function purgeStraySidebars(scraper) {
    if (!scraper) return;
    const roots = [document.body, document.querySelector(".App-main"), document.querySelector("#root")].filter(Boolean);
    roots.forEach((root) => {
      root.querySelectorAll("div.Card, section, aside, div[class*='SideBar'], div[class*='Sidebar']").forEach((el) => {
        if (!isNativeSidebarLike(el)) return;
        const r = el.getBoundingClientRect?.();
        if (r && r.width > 420) return;
        if (!scraper.contains(el)) {
          try {
            scraper.appendChild(el);
          } catch (_) {}
        }
      });
    });
  }

  function parkNativeSidebars(scraper) {
    if (!scraper) return;
    const sels = [
      ".Topstory-container",
      ".GlobalSideBar",
      ".Topstory-sideBar",
      ".Footer",
      "footer",
      ".Topstory",
      ".Topstory-mainColumn",
      ".TopstoryMain",
      ".CornerButtons",
      ".Adboard",
      ".App-main .Sticky",
      '.App-main [class*="GlobalSideBar"]',
      '.App-main [class*="Topstory-side"]',
      '.App-main [class*="SideBar"]',
      '.App-main [class*="Sidebar"]',
    ];
    sels.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (!el || el.id === "zh-dg-side") return;
        if (el.closest("#zh-dg-layout, #zh-dg-shell, #zh-dg-side, #zh-dg-scraper")) return;
        if (el.closest?.(".Popover-content, [class*='Popover-content'], [role='dialog'], [role='menu']")) return;
        if (!scraper.contains(el)) {
          try {
            scraper.appendChild(el);
          } catch (_) {}
        }
      });
    });
    purgeStraySidebars(scraper);
    // 原站晚注入的「创作中心 / 热榜」卡片（无稳定 class）
    const main = document.querySelector(".App-main");
    if (!main) return;
    main.querySelectorAll("div.Card, section, aside").forEach((el) => {
      if (!el || el.closest("#zh-dg-layout, #zh-dg-shell, #zh-dg-side, #zh-dg-scraper")) return;
      if (el.closest?.(".Popover-content, [class*='Popover-content'], [role='dialog']")) return;
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (t.length > 400) return;
      const hitCreator = t.includes("创作中心") && (t.includes("进入创作中心") || t.includes("草稿"));
      const hitHot = t.includes("热榜") && /\d+\s*万热度|\d+\s*热度/.test(t);
      if (!hitCreator && !hitHot) return;
      const r = el.getBoundingClientRect?.();
      if (r && (r.width > 420 || r.height < 40)) return;
      try {
        scraper.appendChild(el);
      } catch (_) {}
    });
  }

  function ensureScraper() {
    let scraper = document.getElementById("zh-dg-scraper");
    if (!scraper) {
      scraper = document.createElement("div");
      scraper.id = "zh-dg-scraper";
      document.body.appendChild(scraper);
    }
    // 只挪走信息流/侧栏/页脚，绝不吞掉消息/通知浮层
    parkNativeSidebars(scraper);
    return scraper;
  }

  function isHeaderOverlayOpen() {
    const nodes = document.querySelectorAll(
      [
        ".Popover-content",
        "[class*='Popover-content']",
        "[class*='Notification']",
        "[class*='PushNotification']",
        "[class*='Messages-']",
        "[class*='Inbox']",
        "[role='menu']",
        "[role='dialog']",
        "[role='listbox']",
      ].join(",")
    );
    for (const el of nodes) {
      if (!el || el.closest?.("#zh-dg-scraper")) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) return true;
    }
    return false;
  }

  function isProtectedOverlayEl(el) {
    if (!el || !el.closest) return false;
    return !!el.closest(
      [
        ".Popover",
        "[class*='Popover']",
        "[class*='Notification']",
        "[class*='PushNotification']",
        "[class*='Messages']",
        "[class*='Inbox']",
        "[class*='Menu']",
        "[role='menu']",
        "[role='dialog']",
        "[role='listbox']",
        "#zh-dg-layout",
        "#zh-dg-shell",
        "#zh-dg-side",
      ].join(",")
    );
  }

  function removeAvatarBlockSquare() {
    // 消息/私信浮层打开时绝不动 DOM，否则会闪一下黑框后整层被删掉
    if (isHeaderOverlayOpen()) return;

    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return;

    const imgs = [
      ...header.querySelectorAll("img.Avatar, .Avatar img, img[class*='Avatar']"),
    ];
    if (!imgs.length) return;

    const keep = (el) => {
      if (!el || el.nodeType !== 1) return true;
      if (el === header || el === document.body || el === document.documentElement) return true;
      if (el.id === "zh-dg-shell" || el.id === "zh-dg-layout" || el.id === "zh-dg-main" || el.id === "root") return true;
      if (el.closest?.("#zh-dg-grid, #zh-dg-main")) return true;
      if (isProtectedOverlayEl(el)) return true;
      const t = (el.textContent || "").replace(/\s+/g, "");
      if (/^(消息|私信|创作中心)$/.test(t) || (t.length <= 6 && /消息|私信|创作/.test(t))) return true;
      if (el.closest?.("a[href*='messages'], a[href*='inbox'], a[href*='creator'], a[href*='notifications']")) {
        return true;
      }
      return false;
    };

    const kill = (el) => {
      if (!el || keep(el)) return false;
      if (el.id === "zh-dg-side" || el.closest?.("#zh-dg-side")) {
        placeSideBelowHeader();
        return true;
      }
      // 只处理明确的空遮挡块，避免误删交互层
      const t = (el.textContent || "").replace(/\s+/g, "");
      if (t.length > 0) return false;
      if (el.querySelector?.("a, button, input, img, svg, [role='button']")) return false;
      try {
        el.setAttribute("data-zh-dg-killed", "avatar-block");
        el.remove();
        return true;
      } catch (_) {
        try {
          el.style.setProperty("display", "none", "important");
          el.style.setProperty("pointer-events", "none", "important");
          return true;
        } catch (__) {
          return false;
        }
      }
    };

    imgs.forEach((img) => {
      const ir = img.getBoundingClientRect();
      if (ir.width < 10 || ir.height < 10) return;

      const pts = [
        [0.22, 0.22],
        [0.35, 0.28],
        [0.5, 0.3],
        [0.28, 0.45],
        [0.45, 0.4],
      ];
      pts.forEach(([fx, fy]) => {
        const x = ir.left + ir.width * fx;
        const y = ir.top + ir.height * fy;
        const topEl = document.elementFromPoint(x, y);
        if (!topEl) return;
        if (topEl === img || img.contains(topEl) || topEl.contains?.(img)) return;
        if (isProtectedOverlayEl(topEl)) return;
        const wrap = img.closest("button, a, [role='button']");
        if (wrap && wrap.contains(topEl)) return;
        let cur = topEl;
        for (let i = 0; i < 4 && cur && cur !== header; i++) {
          if (keep(cur) || cur.contains?.(img)) break;
          const r = cur.getBoundingClientRect?.();
          if (!r) break;
          const overlapW = Math.min(r.right, ir.right) - Math.max(r.left, ir.left);
          const overlapH = Math.min(r.bottom, ir.bottom) - Math.max(r.top, ir.top);
          if (overlapW > ir.width * 0.35 && overlapH > ir.height * 0.35) {
            if (kill(cur)) return;
          }
          cur = cur.parentElement;
        }
      });
    });

    placeSideBelowHeader();
  }

  function classifyHeaderEntry(el) {
    if (!el || el.nodeType !== 1) return null;
    // 浮层内的点赞/回复条目不要当成顶栏入口
    if (isProtectedOverlayEl(el) && !el.closest?.(".AppHeader-userInfo, .AppHeader-profile")) {
      // 仍允许识别顶栏上的入口按钮本身
      const inTriggerOnly = el.closest?.("header, .AppHeader");
      if (!inTriggerOnly || el.closest?.(".Popover-content, [class*='Popover-content'], [role='menu'], [role='dialog']")) {
        return null;
      }
    }

    const a = el.closest?.("a") || (el.tagName === "A" ? el : null);
    const href = (a && a.href) || "";
    const aria = (el.getAttribute?.("aria-label") || a?.getAttribute?.("aria-label") || "").replace(/\s+/g, "");
    // 只用 aria / 短文本，避免把「xxx赞同了你」误判成消息入口
    const direct = [...(el.childNodes || [])]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent.replace(/\s+/g, ""))
      .join("");
    const lab = aria || direct;

    if (/\/notifications(?:\/|$|\?)/i.test(href) || aria === "消息" || lab === "消息" || lab === "通知") {
      return { kind: "notifications", href: "https://www.zhihu.com/notifications" };
    }
    if (/\/messages(?:\/|$|\?)|\/inbox(?:\/|$|\?)/i.test(href) || aria === "私信" || lab === "私信") {
      return { kind: "messages", href: "https://www.zhihu.com/messages" };
    }
    if (/\/creator(?:\/|$|\?)/i.test(href) || aria === "创作中心" || lab === "创作中心") {
      return { kind: "creator", href: "https://www.zhihu.com/creator" };
    }
    return null;
  }

  function ensureHeaderShortcuts() {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return;

    // 只恢复可点，绝不改写原站 href（改写会破坏消息下拉，变成闪一下就没）
    header.querySelectorAll("a, button, [role='button']").forEach((el) => {
      if (el.closest?.(".Popover-content, [class*='Popover-content'], [role='menu'], [role='dialog']")) return;
      const info = classifyHeaderEntry(el);
      if (!info) return;
      el.classList.remove("zh-dg-hide-msg-badge", "zh-dg-hide-zhida", "zh-dg-hide-logo");
      try {
        el.style.setProperty("pointer-events", "auto", "important");
        el.style.setProperty("visibility", "visible", "important");
        el.style.setProperty("opacity", "1", "important");
        el.style.setProperty("cursor", "pointer", "important");
      } catch (_) {}
    });

    if (header.dataset.zhDgNavBound === "1") return;
    header.dataset.zhDgNavBound = "1";

    header.addEventListener(
      "click",
      (ev) => {
        const tabA = ev.target.closest?.("a[href]");
        if (tabA && header.contains(tabA)) {
          const href = tabA.getAttribute("href") || "";
          if (/\/follow(?:\/|$|\?)/i.test(href) || href === "/" || href === "https://www.zhihu.com/" || href.endsWith("zhihu.com/")) {
            setTimeout(() => {
              if (!isHome() || !bootUi._active) return;
              const kind = feedKind();
              if (kind !== bootUi._feedKind) {
                bootUi._feedKind = kind;
                resetFeedGrid("tab");
                ensureScraper();
                sync();
                loadMore("tab");
              }
            }, 350);
          }
        }

        // 点赞/回复列表在浮层内：完全放行，不要 teardown、不要拦截
        if (
          ev.target.closest?.(
            ".Popover-content, [class*='Popover-content'], [role='menu'], [role='dialog'], [class*='Notification'], [class*='Messages-']"
          )
        ) {
          return;
        }

        const hit = ev.target.closest("a, button, [role='button']");
        if (!hit || !header.contains(hit)) return;
        const info = classifyHeaderEntry(hit);
        if (!info) return;

        // 仅当真正离开首页路由时才卸载；/ ↔ /follow 切换不算离开
        const maybeTeardown = () => {
          if (!isHome()) {
            if (document.body?.classList.contains("zh-dg-v2") || document.getElementById("zh-dg-shell")) {
              teardownUi();
            }
          }
        };
        setTimeout(maybeTeardown, 0);
        setTimeout(maybeTeardown, 300);
        setTimeout(maybeTeardown, 800);

        if (ev.ctrlKey || ev.metaKey) {
          // 保留原站行为；若无链接则新开对应页
          const a = hit.closest("a");
          if (!a || !a.href || /javascript:/i.test(a.href)) {
            ev.preventDefault();
            window.open(info.href, "_blank", "noopener");
          }
        }
      },
      true
    );
  }

  function fixHeaderProfileClick() {
    // 浮层打开时只恢复头像可点，不做破坏性清理
    if (isHeaderOverlayOpen()) {
      const header =
        document.querySelector(".AppHeader") ||
        document.querySelector("header[role=banner]") ||
        document.querySelector("header");
      header?.querySelectorAll("img.Avatar, .Avatar img").forEach((img) => {
        try {
          img.style.setProperty("pointer-events", "auto", "important");
          const hit = img.closest("button, a, [role='button']");
          if (hit) hit.style.setProperty("pointer-events", "auto", "important");
        } catch (_) {}
      });
      return;
    }
    removeAvatarBlockSquare();

    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return;

    const unlock = (el) => {
      if (!el || el.nodeType !== 1) return;
      el.classList.remove("zh-dg-hide-msg-badge");
      try {
        el.style.removeProperty("pointer-events");
        el.style.removeProperty("display");
        el.style.removeProperty("visibility");
        el.style.removeProperty("opacity");
        el.style.setProperty("pointer-events", "auto", "important");
        el.style.setProperty("cursor", "pointer", "important");
      } catch (_) {}
    };

    const clearSquare = (el) => {
      if (!el || el.nodeType !== 1) return;
      try {
        el.style.setProperty("background", "transparent", "important");
        el.style.setProperty("background-color", "transparent", "important");
        el.style.setProperty("border", "0", "important");
        el.style.setProperty("box-shadow", "none", "important");
        el.style.setProperty("border-radius", "50%", "important");
        el.style.setProperty("padding", "0", "important");
        el.style.setProperty("overflow", "visible", "important");
      } catch (_) {}
    };

    header.querySelectorAll("img.Avatar, .Avatar img, img[class*='Avatar']").forEach((img) => {
      unlock(img);
      try {
        img.style.setProperty("border-radius", "50%", "important");
        img.style.setProperty("width", "32px", "important");
        img.style.setProperty("height", "32px", "important");
        img.style.setProperty("object-fit", "cover", "important");
        img.style.setProperty("display", "block", "important");
        img.style.setProperty("position", "relative", "important");
        img.style.setProperty("z-index", "30", "important");
      } catch (_) {}
      const hit =
        img.closest("button, a, [role='button'], .AppHeader-profileEntry, .AppHeader-userInfo") ||
        img.parentElement;
      unlock(hit);
      clearSquare(hit);
      if (hit) {
        hit.style.setProperty("z-index", "30", "important");
        hit.style.setProperty("position", "relative", "important");
      }
    });

    // 搜索框与「+」间距
    const sb = header.querySelector(".SearchBar");
    if (sb) {
      sb.style.setProperty("margin-right", "18px", "important");
      const next = sb.nextElementSibling;
      if (next) next.style.setProperty("margin-left", "8px", "important");
    }
  }

  function killMsgBadgeEl(el) {
    if (!el || el.nodeType !== 1) return;
    el.classList.add("zh-dg-hide-msg-badge");
    try {
      el.style.setProperty("display", "none", "important");
      el.style.setProperty("visibility", "hidden", "important");
      el.style.setProperty("opacity", "0", "important");
      el.style.setProperty("pointer-events", "none", "important");
    } catch (_) {}
  }

  function isDigitBadgeText(t) {
    return /^(\d{1,3}\+?|99\+)$/.test(String(t || "").trim());
  }

  function isRedish(bg) {
    const m = String(bg || "").match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!m) return /#(f{2}|e[0-9a-f]|ff)[0-9a-f]{0,2}[0-4]/i.test(bg || "");
    const r = +m[1],
      g = +m[2],
      b = +m[3];
    return r >= 180 && g <= 120 && b <= 120;
  }

  function hideMessageBadge() {
    if (isHeaderOverlayOpen()) return;
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header") ||
      document.body;
    if (!header) return;

    header.querySelectorAll(".Messages-count, .css-ybodb").forEach(killMsgBadgeEl);

    // 找到「私信」文案，向上找入口容器，再清其中角标
    const labelNodes = [];
    header.querySelectorAll("a, button, span, div, p, label").forEach((el) => {
      const aria = el.getAttribute("aria-label") || "";
      if (aria.includes("私信")) labelNodes.push(el);
      // 自身直接文本为「私信」
      const direct = [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.replace(/\s+/g, ""))
        .join("");
      if (direct === "私信") labelNodes.push(el);
      if (el.childElementCount === 0 && (el.textContent || "").replace(/\s+/g, "") === "私信") {
        labelNodes.push(el);
      }
    });

    const boxes = new Set();
    labelNodes.forEach((el) => {
      let p = el;
      for (let i = 0; i < 8 && p && p !== header; i++) {
        boxes.add(p);
        // 优先停在可点击入口
        if (p.matches?.("a, button, [role='button']")) break;
        p = p.parentElement;
      }
    });

    // href 含 messages 的入口
    header.querySelectorAll("a[href*='messages'], a[href*='inbox'], a[href*='Message']").forEach((a) => boxes.add(a));

    boxes.forEach((box) => {
      box.querySelectorAll("*").forEach((node) => {
        if (node.closest?.("svg")) return;
        if (node.querySelector?.("svg, img, a, button")) return;
        const full = (node.textContent || "").replace(/\s+/g, "");
        if (full.includes("私信") || full.includes("消息") || full.includes("创作")) return;

        const rect = node.getBoundingClientRect?.();
        const w = rect?.width || 0;
        const h = rect?.height || 0;
        if (w > 36 || h > 36) return;

        let st;
        try {
          st = getComputedStyle(node);
        } catch (_) {
          return;
        }

        const digit = isDigitBadgeText(full);
        const abs = st.position === "absolute" || st.position === "fixed";
        const red = isRedish(st.backgroundColor) || isRedish(st.borderColor);
        // 纯数字小块，或绝对定位的小红点/带数字角标
        if (digit || (abs && (digit || red || (w >= 6 && h >= 6 && w <= 24 && h <= 24 && red)))) {
          killMsgBadgeEl(node);
        }
      });
    });

    try {
      const total =
        (inboxState?.counts?.reply || 0) +
        (inboxState?.counts?.msg || 0) +
        (inboxState?.counts?.like || 0);
      let next = document.title
        .replace(/^\(\d+\s*封私信[，,]\s*/u, "(")
        .replace(/^\(\d+\s*封私信\)\s*/u, "");
      // 侧栏未读已清零时，同步去掉标题「(N 条消息)」
      if (total <= 0) next = next.replace(/^\(\d+\s*条消息\)\s*/u, "");
      if (next !== document.title) document.title = next;
    } catch (_) {}
  }

  // 仅在首页改造态清理角标
  function watchMessageBadge() {
    if (watchMessageBadge._on) return;
    watchMessageBadge._on = true;
    const run = () => {
      if (!isHome() || !document.body?.classList.contains("zh-dg-v2")) return;
      try {
        // 消息浮层打开时：只保证入口可点，禁止清 DOM / 卸页面
        if (isHeaderOverlayOpen()) {
          ensureHeaderShortcuts();
          ensureScraper();
          placeSideBelowHeader();
          return;
        }
        hideZhidaEntry();
        hideMessageBadge();
        fixHeaderProfileClick();
        ensureHeaderShortcuts();
      } catch (_) {}
    };
    run();
    watchMessageBadge._timer = setInterval(run, 800);
    const startObs = () => {
      const root = document.querySelector(".AppHeader") || document.body || document.documentElement;
      if (!root || watchMessageBadge._obs) return;
      watchMessageBadge._obs = new MutationObserver(() => {
        clearTimeout(watchMessageBadge._t);
        watchMessageBadge._t = setTimeout(run, 50);
      });
      watchMessageBadge._obs.observe(root, { childList: true, subtree: true, characterData: true });
    };
    if (document.body) startObs();
    else document.addEventListener("DOMContentLoaded", startObs, { once: true });
  }

  function stopWatchMessageBadge() {
    if (watchMessageBadge._timer) {
      clearInterval(watchMessageBadge._timer);
      watchMessageBadge._timer = null;
    }
    if (watchMessageBadge._obs) {
      watchMessageBadge._obs.disconnect();
      watchMessageBadge._obs = null;
    }
    watchMessageBadge._on = false;
  }

  // 浮层内残留白底（哈希 class）→ 刷成主题色
  const OVERLAY_ROOT_SEL = [
    ".Modal-wrapper",
    ".Modal-inner",
    ".Modal-content",
    '[role="dialog"]',
    ".Popover-content",
    '[class*="Popover-content"]',
    ".HoverCard",
    '[class*="HoverCard"]',
    '[class*="PushNotifications"]',
    '[class*="NotificationList"]',
    '[class*="Messages-content"]',
    '[class*="Notifications-content"]',
  ].join(",");

  function parseRgb(color) {
    if (!color || color === "transparent" || color === "rgba(0, 0, 0, 0)") return null;
    const m = String(color).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] != null ? +m[4] : 1 };
  }

  function isLightSurface(rgb) {
    if (!rgb || rgb.a < 0.2) return false;
    const { r, g, b } = rgb;
    // 近白 / 浅灰底
    if (r >= 232 && g >= 232 && b >= 232) return true;
    if (r >= 248 && g >= 248 && b >= 248) return true;
    if (r >= 190 && g >= 190 && b >= 190 && Math.max(r, g, b) - Math.min(r, g, b) <= 22) return true;
    return false;
  }

  function isDarkText(rgb) {
    if (!rgb || rgb.a < 0.35) return false;
    return rgb.r < 90 && rgb.g < 90 && rgb.b < 90;
  }

  function findModalPanel(wrapper) {
    if (!wrapper) return null;
    // Prefer the solid content panel (comment list etc.), not a full-screen transparent shell.
    const content = wrapper.querySelector(".Modal-content, [class*='Modal-content']");
    if (content && isVisibleOverlayEl(content)) return content;
    const inner = wrapper.querySelector(".Modal-inner, [class*='Modal-inner']");
    if (inner && isVisibleOverlayEl(inner)) {
      const nested = inner.querySelector(".Modal-content, [class*='Modal-content'], [class*='CommentsV2'], .CommentTopbar, [class*='CommentTopbar']");
      if (nested) {
        let el = nested;
        while (el && el !== inner) {
          const r = el.getBoundingClientRect();
          if (r.width > 240 && r.width < window.innerWidth * 0.92 && r.height > 160) return el;
          el = el.parentElement;
        }
      }
      return inner;
    }
    const topbar = wrapper.querySelector(".CommentTopbar, [class*='CommentTopbar']");
    if (topbar) {
      let el = topbar.parentElement;
      while (el && el !== wrapper) {
        const r = el.getBoundingClientRect();
        if (r.width > 240 && r.width < window.innerWidth * 0.92 && r.height > 160) return el;
        el = el.parentElement;
      }
    }
    let best = null;
    let bestArea = Infinity;
    wrapper.querySelectorAll('[role="dialog"], [class*="Modal-modal"], [class*="Modal-content"]').forEach((el) => {
      if (!isVisibleOverlayEl(el)) return;
      const r = el.getBoundingClientRect();
      const area = r.width * r.height;
      if (r.width > 240 && r.width < window.innerWidth * 0.92 && area < bestArea) {
        best = el;
        bestArea = area;
      }
    });
    return best;
  }

  function clearModalShellBg(wrapper, panel) {
    if (!wrapper || !panel) return;
    let node = panel.parentElement;
    let first = true;
    while (node && node !== wrapper) {
      node.style.setProperty("background", "transparent", "important");
      node.style.setProperty("background-color", "transparent", "important");
      node.style.setProperty("background-image", "none", "important");
      node.style.setProperty("box-shadow", "none", "important");
      node.style.setProperty("border", "none", "important");
      // 紧贴面板的父壳保持同样圆角并裁切，避免白角；更外层再摊平
      if (first) {
        node.style.setProperty("border-radius", "12px", "important");
        node.style.setProperty("overflow", "hidden", "important");
        first = false;
      } else {
        node.style.setProperty("border-radius", "0", "important");
      }
      node = node.parentElement;
    }
    panel.classList.add("zh-dg-comment-overlay");
    panel.style.setProperty("background", "#2a2a2a", "important");
    panel.style.setProperty("background-color", "#2a2a2a", "important");
    panel.style.setProperty("color", "var(--dg-overlay-body)", "important");
    panel.style.setProperty("border-radius", "12px", "important");
    panel.style.setProperty("overflow", "hidden", "important");
    panel.style.setProperty("clip-path", "inset(0 round 12px)", "important");
    panel.style.setProperty("border", "1px solid rgba(255,255,255,.08)", "important");
    panel.style.setProperty("box-shadow", "0 20px 56px rgba(0,0,0,.72)", "important");
  }

  function tuneModalOverlay() {
    document.querySelectorAll(".Modal-wrapper, [class*='Modal-wrapper']").forEach((wrapper) => {
      // wrapper itself may report 0x0 while the content panel is fixed & visible
      const panel = findModalPanel(wrapper) || wrapper.querySelector(".Modal-content, [class*='Modal-content']");
      if (panel && isVisibleOverlayEl(panel)) {
        wrapper.style.setProperty("background", "rgba(0,0,0,.78)", "important");
        clearModalShellBg(wrapper, panel);
        paintOverlaySurfaces(panel);
      } else if (isVisibleOverlayEl(wrapper)) {
        wrapper.style.setProperty("background", "rgba(0,0,0,.78)", "important");
        const p2 = findModalPanel(wrapper);
        if (p2) clearModalShellBg(wrapper, p2);
      }
    });
    document.querySelectorAll(".Modal-content, [class*='Modal-content']").forEach((panel) => {
      if (!isVisibleOverlayEl(panel)) return;
      if (!panel.closest?.(".Modal-wrapper, [class*='Modal-wrapper'], [role='dialog']") && !/评论|Comment/.test(panel.textContent || "")) {
        return;
      }
      panel.classList.add("zh-dg-comment-overlay");
      panel.style.setProperty("background", "#2a2a2a", "important");
      panel.style.setProperty("background-color", "#2a2a2a", "important");
      panel.style.setProperty("color", "#ececec", "important");
      panel.style.setProperty("border-radius", "12px", "important");
      panel.style.setProperty("overflow", "hidden", "important");
      panel.style.setProperty("clip-path", "inset(0 round 12px)", "important");
      const shell = panel.parentElement;
      if (shell) {
        shell.style.setProperty("background", "transparent", "important");
        shell.style.setProperty("background-color", "transparent", "important");
        shell.style.setProperty("background-image", "none", "important");
        shell.style.setProperty("border-radius", "12px", "important");
        shell.style.setProperty("overflow", "hidden", "important");
        shell.style.setProperty("clip-path", "inset(0 round 12px)", "important");
        shell.style.setProperty("box-shadow", "none", "important");
        shell.style.setProperty("border", "none", "important");
        shell.style.setProperty("outline", "none", "important");
      }
      panel.style.setProperty("border", "none", "important");
      panel.style.setProperty("outline", "none", "important");
      panel.querySelectorAll("div, section, header, form, aside").forEach((el) => {
        let st;
        try {
          st = getComputedStyle(el);
        } catch (_) {
          return;
        }
        const bg = parseRgb(st.backgroundColor);
        if (isLightSurface(bg)) {
          el.style.setProperty("background", "#2a2a2a", "important");
          el.style.setProperty("background-color", "#2a2a2a", "important");
          el.style.setProperty("background-image", "none", "important");
          el.style.setProperty("color", "#ececec", "important");
        }
      });
      paintOverlaySurfaces(panel);
      compactReplyExpanders(panel);
    });
  }

  const REPLY_TRI_SVG =
    '<svg class="zh-dg-tri" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.2 4.1h7.6L6 9.4 2.2 4.1z"/></svg>';

  function cleanUiText(text) {
    return String(text || "")
      .replace(/[\u200b\u200c\u200d\ufeff\u00a0]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function replyExpandMatch(text) {
    // 原站按钮文案常夹零宽字符；不要用 $ 锚定，避免尾部图标/空白导致匹配失败
    return cleanUiText(text).match(/^(?:展开其他|查看全部|展开)\s*(\d+)\s*条回复/);
  }

  function replyCollapseMatch(text) {
    const t = cleanUiText(text);
    // 勿把「收起评论 / 收起全文」当成巢评收起
    if (!t || /收起评论|收起全文|收起消息|收起通知/.test(t)) return false;
    return (
      /^(收起|收起回复|收起其他回复)$/.test(t) ||
      /^收起(其他)?(\s*\d+\s*条)?回复/.test(t) ||
      /^收起其他/.test(t)
    );
  }

  function replyToggleLabelMatch(text) {
    return !!(replyExpandMatch(text) || replyCollapseMatch(text) || /展开其他|查看全部/.test(cleanUiText(text)));
  }

  function isVisibleReplySurface(el) {
    if (!el || el.nodeType !== 1 || !document.contains(el)) return false;
    try {
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 40 && r.height > 40;
    } catch (_) {
      return false;
    }
  }

  function findOpenReplyDrilldownPanel() {
    // 原站「评论回复」钻取浮层：标题叶子节点常为纯文案「评论回复」
    const nodes = document.querySelectorAll("button, a, span, div, h1, h2, h3, header");
    for (const el of nodes) {
      const raw = el.textContent || "";
      if (raw.length > 24) continue;
      if (cleanUiText(raw) !== "评论回复") continue;
      const panel =
        el.closest(
          '.Modal-content, [class*="Modal-content"], [role="dialog"], .Popover-content, [class*="Popover-content"], .Modal-inner, [class*="Modal-inner"]'
        ) || el.parentElement;
      if (panel && isVisibleReplySurface(panel)) return panel;
    }
    return null;
  }

  function bindReplyFloatToChip(chip) {
    if (!chip) return null;
    const panel = findOpenReplyDrilldownPanel();
    if (panel) {
      chip._zhDgFloatEl = panel;
      chip.dataset.zhDgReplyUi = "float";
      return panel;
    }
    return null;
  }

  function clearReplyFloatOnChip(chip) {
    if (!chip) return;
    try {
      delete chip._zhDgFloatEl;
    } catch (_) {
      chip._zhDgFloatEl = null;
    }
    try {
      delete chip.dataset.zhDgReplyUi;
    } catch (_) {
      chip.dataset.zhDgReplyUi = "";
    }
  }

  function isChipReplyFloatOpen(chip) {
    if (!chip?._zhDgFloatEl) return false;
    if (isVisibleReplySurface(chip._zhDgFloatEl)) return true;
    // 空白处收起后原站卸掉浮层：清掉引用，避免三角卡在开态
    clearReplyFloatOnChip(chip);
    return false;
  }

  function paintReplyChip(chip, count, open) {
    if (!chip) return;
    if (count) chip.dataset.count = String(count);
    const n = chip.dataset.count || count || "";
    const wantOpen = !!open;
    const same =
      chip.classList.contains("is-open") === wantOpen &&
      chip.getAttribute("aria-expanded") === (wantOpen ? "true" : "false") &&
      chip.querySelector(".zh-dg-reply-num")?.textContent === String(n) &&
      !!chip.querySelector(".zh-dg-tri");
    if (same) return;
    chip.classList.toggle("is-open", wantOpen);
    chip.setAttribute("aria-expanded", wantOpen ? "true" : "false");
    chip.setAttribute("title", wantOpen ? "收起回复" : "展开回复");
    chip.innerHTML = `<span class="zh-dg-reply-num">${esc(String(n))}</span>${REPLY_TRI_SVG}`;
  }

  function commentBlockOf(el) {
    return (
      el?.closest?.(".zh-dg-comment-block") ||
      el?.closest?.("[class*='CommentItem'], [class*='NestComment']") ||
      el?.parentElement ||
      null
    );
  }

  function isNestedUnderCommentBlock(btn, block) {
    if (!btn || !block) return false;
    // 按钮若落在「块内更深的 CommentItem / NestComment」里，则属于子评，不能当成当前块的展开源
    const nestedHost = btn.closest?.("[class*='CommentItem'], [class*='NestComment'], [class*='ChildComment']");
    return !!(nestedHost && nestedHost !== block && block.contains(nestedHost));
  }

  function replyToggleCandidates(block, chip) {
    if (!block) return [];
    return [...block.querySelectorAll("button")].filter((b) => {
      if (b === chip || b.classList.contains("zh-dg-reply-chip")) return false;
      if (isNestedUnderCommentBlock(b, block)) return false;
      return true;
    });
  }

  function findCollapseControlInBlock(block, chip) {
    if (!block) return null;
    // 下方展开后「收起」常落在 NestComment 内；展开源过滤会把它挡掉，收起查找需放宽
    const nodes = [...block.querySelectorAll("button, a, [role='button']")];
    return (
      nodes.find((el) => {
        if (el === chip || el.classList?.contains("zh-dg-reply-chip")) return false;
        const t = cleanUiText(el.textContent);
        if (!t || t.length > 16) return false;
        return replyCollapseMatch(t);
      }) || null
    );
  }

  function findReplyToggleBtn(chip, preferCollapse) {
    // 勿用 [class*='Comment']：会误匹配到整个 Comments-container，点到别人的展开按钮
    const block = commentBlockOf(chip);
    const buttons = replyToggleCandidates(block, chip);
    const linked = chip._zhDgSrcBtn && document.contains(chip._zhDgSrcBtn) ? chip._zhDgSrcBtn : null;
    const linkedOk = linked && !isNestedUnderCommentBlock(linked, block) && replyToggleLabelMatch(linked.textContent);

    if (preferCollapse) {
      const collapse = buttons.find((b) => replyCollapseMatch(b.textContent));
      if (collapse) return collapse;
      const collapseLoose = findCollapseControlInBlock(block, chip);
      if (collapseLoose) return collapseLoose;
      if (linked && document.contains(linked) && replyCollapseMatch(linked.textContent)) return linked;
      // 已展开且源按钮仍写「展开…」时，原站常靠再点同一按钮收起
      if (linked && document.contains(linked) && replyToggleLabelMatch(linked.textContent)) return linked;
    }

    if (linkedOk) return linked;

    const expand = buttons.find((b) => !!replyExpandMatch(b.textContent));
    if (expand) return expand;
    const loose = buttons.find((b) => replyToggleLabelMatch(b.textContent));
    if (loose) return loose;
    // 源按钮被 React 重建后可能暂时不在 block 直系候选里：回退到同块内带标记的隐藏源
    const marked = buttons.find((b) => b.classList.contains("zh-dg-reply-expand-src") || b.dataset.zhDgReplyCompact === "1");
    return marked || null;
  }

  function clickNativeReplyToggle(target) {
    if (!target || !document.contains(target)) return false;
    try {
      // 源按钮被 clip 隐藏时，临时恢复可点样式再原生 click()；React 更吃这一套
      const prevPointer = target.style.getPropertyValue("pointer-events");
      const prevPriority = target.style.getPropertyPriority("pointer-events");
      target.classList.remove("zh-dg-reply-expand-src");
      target.style.setProperty("pointer-events", "auto", "important");
      target.style.setProperty("opacity", "0.01", "important");
      target.style.setProperty("position", "fixed", "important");
      target.style.setProperty("left", "0", "important");
      target.style.setProperty("top", "0", "important");
      target.style.setProperty("width", "2px", "important");
      target.style.setProperty("height", "2px", "important");
      target.style.setProperty("clip", "auto", "important");
      target.style.setProperty("overflow", "visible", "important");
      target.style.setProperty("z-index", "2147483646", "important");
      try {
        target.click();
      } finally {
        target.classList.add("zh-dg-reply-expand-src");
        ["opacity", "position", "left", "top", "width", "height", "clip", "overflow", "z-index"].forEach((p) => {
          try {
            target.style.removeProperty(p);
          } catch (_) {}
        });
        if (prevPointer) target.style.setProperty("pointer-events", prevPointer, prevPriority || "");
        else target.style.removeProperty("pointer-events");
      }
      return true;
    } catch (_) {
      try {
        target.classList.add("zh-dg-reply-expand-src");
        target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
        return true;
      } catch (_) {
        return false;
      }
    }
  }

  function isReplyExpanded(srcBtn, chip) {
    // 浮窗钻取开着 → 一定算展开；关掉后清标记并继续用下方巢评启发式
    if (chip?._zhDgFloatEl || chip?.dataset?.zhDgReplyUi === "float") {
      if (isChipReplyFloatOpen(chip)) return true;
    }
    if (srcBtn && document.contains(srcBtn)) {
      const t = cleanUiText(srcBtn.textContent);
      if (replyCollapseMatch(t)) return true;
    }
    const block = commentBlockOf(chip) || srcBtn?.parentElement;
    if (!block) return !!chip?.classList.contains("is-open");
    if (findCollapseControlInBlock(block, chip)) return true;
    // 展开后常见：源按钮仍写「展开…」但后面已挂上嵌套回复节点
    const after = srcBtn?.nextElementSibling;
    if (after && /Nest|nest|Child|child|Reply/.test(after.className || "") && after.childElementCount > 0) {
      if (chip) chip.dataset.zhDgReplyUi = "inline";
      return true;
    }
    // 只认当前块的直接子级巢评容器，避免误把别的评论的巢评当成已展开
    const directNest = [...(block.children || [])].find((el) =>
      /Nest|nest|ChildComment|child-comment|ReplyList|reply-list/i.test(el.className || "")
    );
    if (directNest && directNest.childElementCount > 0) {
      if (chip) chip.dataset.zhDgReplyUi = "inline";
      return true;
    }
    if (srcBtn && document.contains(srcBtn) && replyExpandMatch(srcBtn.textContent)) return false;
    return false;
  }

  function findReplyMeta(main) {
    if (!main) return null;
    return (
      [...main.querySelectorAll("div")].find((d) => {
        const t = cleanUiText(d.textContent);
        return (
          d.querySelector("button") &&
          (/\d{4}-\d{2}-\d{2}/.test(t) || /^\d{1,2}-\d{1,2}/.test(t) || /热评|回复/.test(t)) &&
          t.length < 80
        );
      }) || main.querySelector(".CommentContent + div")
    );
  }

  function findReplyDateHost(meta) {
    return (
      [...meta.children].find((c) => {
        const t = cleanUiText(c.textContent);
        const hasDate = /\d{4}-\d{2}-\d{2}/.test(t) || /^\d{1,2}-\d{1,2}/.test(t);
        const isAction = /回复/.test(t) && !!c.querySelector("button");
        return hasDate && !isAction;
      }) ||
      meta.querySelector("span")?.parentElement ||
      meta.firstElementChild ||
      meta
    );
  }

  function linkReplyChip(chip, btn) {
    if (!chip || !btn) return;
    chip._zhDgSrcBtn = btn;
    btn._zhDgChip = chip;
    btn.dataset.zhDgReplyCompact = "1";
    btn.classList.add("zh-dg-reply-expand-src");
  }

  function clearReplyCompactMark(btn) {
    if (!btn) return;
    try {
      delete btn.dataset.zhDgReplyCompact;
    } catch (_) {
      btn.dataset.zhDgReplyCompact = "";
    }
    btn.classList.remove("zh-dg-reply-expand-src");
    try {
      delete btn._zhDgChip;
    } catch (_) {
      btn._zhDgChip = null;
    }
  }

  function syncReplyChipAfterToggle(chip) {
    if (!chip || !document.contains(chip)) return;
    if (chip.dataset.zhDgReplyUi === "float" || chip._zhDgFloatEl) {
      const still = isChipReplyFloatOpen(chip);
      if (!still) bindReplyFloatToChip(chip);
    } else if (chip.classList.contains("is-open") || chip.dataset.zhDgReplyUi === "inline") {
      // 可能已切到浮窗钻取
      bindReplyFloatToChip(chip);
    }
    const wantCollapseHint = chip.classList.contains("is-open") || !!chip._zhDgFloatEl;
    const src = findReplyToggleBtn(chip, wantCollapseHint) || chip._zhDgSrcBtn;
    if (src && document.contains(src)) linkReplyChip(chip, src);
    paintReplyChip(chip, chip.dataset.count, isReplyExpanded(src, chip));
  }

  function syncOpenReplyChips() {
    document.querySelectorAll(".zh-dg-reply-chip.is-open, .zh-dg-reply-chip[data-zh-dg-reply-ui]").forEach((chip) => {
      syncReplyChipAfterToggle(chip);
    });
  }

  function onReplyChipClick(ev) {
    const chip = ev.target?.closest?.(".zh-dg-reply-chip");
    if (!chip || !document.contains(chip)) return;
    ev.preventDefault();
    ev.stopPropagation();
    const block = commentBlockOf(chip);
    let open = chip.classList.contains("is-open") || isChipReplyFloatOpen(chip);
    let target = findReplyToggleBtn(chip, open);
    if (!target && block) {
      // SPA 刚换了按钮节点：先就地重扫再找一次，避免必须切页才能恢复
      compactReplyExpanders(block);
      open = chip.classList.contains("is-open") || isChipReplyFloatOpen(chip);
      target = findReplyToggleBtn(chip, open);
    }
    if (!target) return;
    if (replyToggleLabelMatch(target.textContent) || target.classList.contains("zh-dg-reply-expand-src")) {
      linkReplyChip(chip, target);
    }
    if (!clickNativeReplyToggle(target)) return;
    // 乐观翻转；原站异步切换后再按真实状态校正
    paintReplyChip(chip, chip.dataset.count, !open);
    const sync = () => {
      if (!open) {
        // 展开后：识别浮窗钻取 vs 下方巢评
        if (!bindReplyFloatToChip(chip)) {
          const src = chip._zhDgSrcBtn;
          const blockNow = commentBlockOf(chip);
          const nest =
            (src &&
              src.nextElementSibling &&
              /Nest|nest|Child|child|Reply/.test(src.nextElementSibling.className || "") &&
              src.nextElementSibling.childElementCount > 0) ||
            !!(blockNow && findCollapseControlInBlock(blockNow, chip)) ||
            [...(blockNow?.children || [])].some(
              (el) =>
                /Nest|nest|ChildComment|child-comment|ReplyList|reply-list/i.test(el.className || "") &&
                el.childElementCount > 0
            );
          if (nest) chip.dataset.zhDgReplyUi = "inline";
        }
      } else {
        // 收起意图：若浮层还在，再试点一次收起控件；否则清浮层标记
        if (isChipReplyFloatOpen(chip)) {
          const again = findReplyToggleBtn(chip, true);
          if (again && again !== target) clickNativeReplyToggle(again);
        } else {
          clearReplyFloatOnChip(chip);
        }
        // 下方展开：若仍开着，补点 Nest 内「收起」
        const blockNow = commentBlockOf(chip);
        if (blockNow && isReplyExpanded(chip._zhDgSrcBtn, chip)) {
          const collapse = findCollapseControlInBlock(blockNow, chip);
          if (collapse && collapse !== target) clickNativeReplyToggle(collapse);
        }
      }
      syncReplyChipAfterToggle(chip);
    };
    setTimeout(sync, 80);
    setTimeout(sync, 280);
    setTimeout(sync, 700);
    setTimeout(sync, 1400);
  }

  function onDocClickSyncReplyChips(ev) {
    if (ev.target?.closest?.(".zh-dg-reply-chip")) return;
    // 原站先处理空白处关浮层，再校正三角方向
    setTimeout(syncOpenReplyChips, 0);
    setTimeout(syncOpenReplyChips, 160);
    setTimeout(syncOpenReplyChips, 480);
  }

  if (!window.__zhDgReplyChipClickBound) {
    window.__zhDgReplyChipClickBound = true;
    document.addEventListener("click", onReplyChipClick, true);
    document.addEventListener("click", onDocClickSyncReplyChips, false);
  }

  function compactOneReplyBtn(btn) {
    if (!btn || btn.classList.contains("zh-dg-reply-chip")) return;
    const mLive = replyExpandMatch(btn.textContent);
    const isCollapse = replyCollapseMatch(btn.textContent);
    const marked = btn.dataset.zhDgReplyCompact === "1";

    if (marked) {
      const chip = btn._zhDgChip;
      const chipAlive = !!(chip && document.contains(chip));
      // 芯片被 React 摘掉、或 expandos 丢失时，不能 early-return，否则源按钮一直隐藏且无从点击
      if (chipAlive && chip._zhDgSrcBtn === btn) {
        if (mLive) chip.dataset.count = mLive[1];
        else if (!isCollapse && !replyToggleLabelMatch(btn.textContent)) {
          clearReplyCompactMark(btn);
          return;
        }
        paintReplyChip(chip, chip.dataset.count, isReplyExpanded(btn, chip));
        return;
      }
      clearReplyCompactMark(btn);
    }

    if (!mLive && !isCollapse) return;
    // 「收起」态也要能重建芯片：没有计数时沿用旧 chip / 源按钮上的 count
    const main = btn.previousElementSibling;
    if (!main) return;
    const meta = findReplyMeta(main);
    if (!meta) return;

    const block = btn.parentElement;
    if (block) {
      block.classList.add("zh-dg-comment-block");
      try {
        if (getComputedStyle(block).position === "static") {
          block.style.setProperty("position", "relative");
        }
      } catch (_) {}
    }
    const dateHost = findReplyDateHost(meta);
    dateHost.classList.add("zh-dg-comment-datehost");
    let chip =
      dateHost.querySelector(":scope > .zh-dg-reply-chip") ||
      dateHost.querySelector(".zh-dg-reply-chip") ||
      meta.querySelector(".zh-dg-reply-chip") ||
      (btn._zhDgChip && document.contains(btn._zhDgChip) ? btn._zhDgChip : null);
    if (chip && chip._zhDgSrcBtn && chip._zhDgSrcBtn !== btn && document.contains(chip._zhDgSrcBtn)) {
      const otherBlock = commentBlockOf(chip._zhDgSrcBtn);
      if (otherBlock && otherBlock !== block) chip = null;
    }
    const count = (mLive && mLive[1]) || chip?.dataset?.count || btn.dataset.zhDgReplyCount || "";
    if (!count && !isCollapse) return;
    if (!chip) {
      chip = document.createElement("button");
      chip.type = "button";
      chip.className = "zh-dg-reply-chip";
      if (count) chip.dataset.count = count;
      dateHost.appendChild(chip);
    } else if (chip.parentElement !== dateHost) {
      dateHost.appendChild(chip);
    }
    if (count) {
      chip.dataset.count = count;
      btn.dataset.zhDgReplyCount = count;
    }
    linkReplyChip(chip, btn);
    paintReplyChip(chip, chip.dataset.count || count, isReplyExpanded(btn, chip));
  }

  function compactReplyExpanders(root) {
    const scope = root && root.querySelectorAll ? root : document;
    scope.querySelectorAll("button").forEach((btn) => compactOneReplyBtn(btn));

    // 收起后原「展开」按钮可能被重建：把悬空芯片重新挂上源按钮（不再无条件整页刷 innerHTML）
    scope.querySelectorAll(".zh-dg-reply-chip").forEach((chip) => {
      if (!document.contains(chip)) return;
      let src = chip._zhDgSrcBtn && document.contains(chip._zhDgSrcBtn) ? chip._zhDgSrcBtn : null;
      if (!src || !replyToggleLabelMatch(src.textContent)) {
        src = findReplyToggleBtn(chip, chip.classList.contains("is-open"));
      }
      if (src) linkReplyChip(chip, src);
      paintReplyChip(chip, chip.dataset.count, isReplyExpanded(src, chip));
    });
  }

  function findCommentOverlayPanels() {
    const panels = new Set();
    const topbars = document.querySelectorAll(".CommentTopbar, [class*='CommentTopbar']");
    topbars.forEach((tb) => {
      if (tb.closest("#zh-dg-layout, #zh-dg-shell, #zh-dg-scraper")) return;
      let el = tb.parentElement;
      while (el && el !== document.body) {
        const r = el.getBoundingClientRect();
        if (r.width > 300 && r.height > 240 && r.width < window.innerWidth * 0.96) {
          panels.add(el);
          break;
        }
        el = el.parentElement;
      }
    });
    return [...panels];
  }

  function isMutedText(rgb) {
    if (!rgb || rgb.a < 0.35) return false;
    return rgb.r < 140 && rgb.g < 140 && rgb.b < 140;
  }

  function fixOverlayReadable(el, st) {
    const bg = parseRgb(st.backgroundColor);
    const fg = parseRgb(st.color);
    if (isLightSurface(bg)) {
      el.classList.add("zh-dg-painted");
      el.style.setProperty("background-color", "var(--dg-overlay-2)", "important");
      el.style.setProperty("background-image", "none", "important");
      el.style.setProperty("color", "var(--dg-overlay-body)", "important");
      const bc = parseRgb(st.borderColor);
      if (bc && bc.r > 200 && bc.g > 200 && bc.b > 200) {
        el.style.setProperty("border-color", "rgba(255,255,255,.08)", "important");
      }
      return;
    }
    if (bg && bg.a > 0.25 && bg.r < 120 && bg.g < 120 && bg.b < 120) {
      if (!fg || isDarkText(fg) || isMutedText(fg)) {
        el.style.setProperty("color", "var(--dg-overlay-body)", "important");
      }
    }
  }

  function markCommentOverlayPanels() {
    document.querySelectorAll(".zh-dg-comment-overlay").forEach((el) => {
      el.classList.remove("zh-dg-comment-overlay");
    });
    findCommentOverlayPanels().forEach((panel) => {
      panel.classList.add("zh-dg-comment-overlay");
      panel.style.setProperty("background", "var(--dg-overlay)", "important");
      panel.style.setProperty("color", "var(--dg-overlay-body)", "important");
    });
    document.querySelectorAll(".Modal-wrapper .Modal-inner, .Modal-wrapper [class*='Modal-inner'], .Modal-wrapper [class*='Modal-content']").forEach((el) => {
      if (!isVisibleOverlayEl(el)) return;
      if (el.querySelector(".CommentTopbar, [class*='CommentTopbar'], [class*='CommentsV2']")) {
        el.classList.add("zh-dg-comment-overlay");
      }
    });
  }

  function tuneCommentOverlay() {
    markCommentOverlayPanels();
    findCommentOverlayPanels().forEach((panel) => {
      panel.style.setProperty("background", "var(--dg-overlay)", "important");
      panel.style.setProperty("color", "var(--dg-overlay-body)", "important");
      panel.style.setProperty("border-radius", "12px", "important");
      panel.style.setProperty("overflow", "hidden", "important");
      panel.style.setProperty("border", "1px solid rgba(255,255,255,.08)", "important");
      let p = panel.parentElement;
      while (p && p !== document.body) {
        const r = p.getBoundingClientRect();
        if (r.width > window.innerWidth * 0.82 && r.height > window.innerHeight * 0.45) {
          p.style.setProperty("background", "rgba(0,0,0,.78)", "important");
          break;
        }
        p = p.parentElement;
      }
      paintOverlaySurfaces(panel);
    });
    document.querySelectorAll("body > .Popover, body > div > .Popover").forEach((pop) => {
      if (!pop.querySelector(".CommentTopbar, [class*='CommentTopbar']")) return;
      if (!isVisibleOverlayEl(pop)) return;
      pop.style.setProperty("background", "rgba(0,0,0,.78)", "important");
      const content = pop.querySelector(".Popover-content, [class*='Popover-content']");
      if (content) {
        content.classList.add("zh-dg-comment-overlay");
        content.style.setProperty("background", "var(--dg-overlay)", "important");
        content.style.setProperty("color", "var(--dg-overlay-body)", "important");
        content.style.setProperty("border-radius", "12px", "important");
        content.style.setProperty("overflow", "hidden", "important");
        paintOverlaySurfaces(content);
      }
    });
  }

  function paintOverlaySurfaces(root) {
    if (!root || root.nodeType !== 1) return;
    let nodes;
    if (root.matches?.(".Modal-wrapper, [class*='Modal-wrapper']")) {
      const panel = findModalPanel(root);
      if (!panel) return;
      clearModalShellBg(root, panel);
      nodes = [panel, ...panel.querySelectorAll("*")];
    } else {
      nodes = [root, ...root.querySelectorAll("*")];
    }
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el || el.nodeType !== 1) continue;
      const tag = el.tagName;
      if (tag === "IMG" || tag === "SVG" || tag === "PATH" || tag === "CANVAS" || tag === "VIDEO" || tag === "IFRAME") {
        continue;
      }
      if (el.closest?.("svg")) continue;
      let st;
      try {
        st = getComputedStyle(el);
      } catch (_) {
        continue;
      }
      const bg = parseRgb(st.backgroundColor);
      if (isLightSurface(bg)) {
        fixOverlayReadable(el, st);
      } else if (el.closest?.(".zh-dg-comment-overlay, .Modal-wrapper, [class*='Modal-wrapper'], [role='dialog'], .Popover-content")) {
        fixOverlayReadable(el, st);
      }
    }
  }

  function isVisibleOverlayEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest?.("#zh-dg-scraper, #zh-dg-layout, #zh-dg-shell, #zh-dg-side")) return false;
    let st;
    try {
      st = getComputedStyle(el);
    } catch (_) {
      return false;
    }
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 48 || r.height < 48) return false;
    if (r.bottom < 8 || r.top > window.innerHeight - 8) return false;
    if (r.right < 8 || r.left > window.innerWidth - 8) return false;
    if (r.left < -200 || r.top < -200) return false;
    return true;
  }

  function isOpenPopoverPanel(el) {
    if (!el || el.nodeType !== 1) return false;
    if (!el.matches?.(".Popover-content, [class*='Popover-content']")) return false;
    const pop = el.closest(".Popover, [class*='Popover']");
    if (!pop || pop.closest?.("#zh-dg-scraper")) return false;
    const trigger = pop.querySelector('[aria-expanded="true"], .is-active, .active');
    if (!trigger && pop.closest(".AppHeader, header")) {
      const r = el.getBoundingClientRect();
      if (r.top < 40 || r.height < 140) return false;
    }
    return isVisibleOverlayEl(el);
  }

  function isOpenModalShell(el) {
    if (!el || el.nodeType !== 1) return false;
    if (!el.matches?.(".Modal-wrapper, [class*='Modal-wrapper']")) return false;
    return isVisibleOverlayEl(el);
  }

  function isOpenDialogPanel(el) {
    if (!el || el.nodeType !== 1) return false;
    if (!el.matches?.('.Modal-inner, [class*="Modal-inner"], .Modal-content, [class*="Modal-content"], [role="dialog"]')) {
      return false;
    }
    if (el.closest?.("#zh-dg-scraper, .AppHeader")) return false;
    return isVisibleOverlayEl(el);
  }

  function syncOverlayOpenClass() {
    const body = document.body;
    if (!body || !isHome() || !body.classList.contains("zh-dg-v2")) {
      body?.classList.remove("zh-dg-overlay-open");
      return;
    }
    let open = false;
    document.querySelectorAll(".Modal-wrapper, [class*='Modal-wrapper']").forEach((el) => {
      if (!open && isOpenModalShell(el)) {
        const r = el.getBoundingClientRect();
        if (r.width > window.innerWidth * 0.45 && r.height > window.innerHeight * 0.25) open = true;
      }
    });
    if (!open) {
      document.querySelectorAll(
        '.Modal-inner, [class*="Modal-inner"], .Modal-content, [class*="Modal-content"], [role="dialog"]'
      ).forEach((el) => {
        if (!open && isOpenDialogPanel(el)) {
          const r = el.getBoundingClientRect();
          if (r.height > 160 && r.width > 200) open = true;
        }
      });
    }
    if (!open) {
      document.querySelectorAll(
        '[class*="PushNotifications"], .NotificationList, [class*="NotificationList"], .Popover-content, [class*="Popover-content"]'
      ).forEach((el) => {
        if (!open && isOpenPopoverPanel(el)) {
          const r = el.getBoundingClientRect();
          if (r.height > 180 && r.width > 240) open = true;
        }
      });
    }
    body.classList.toggle("zh-dg-overlay-open", open);
  }

  function scanOverlayTheme() {
    const home = isHome() && !!document.body?.classList.contains("zh-dg-v2");
    const art = isArticlePage() && document.documentElement.classList.contains(ART_CLASS);
    if (!home && !art) {
      document.body?.classList.remove("zh-dg-overlay-open");
      return;
    }
    try {
      if (home) syncOverlayOpenClass();
      tuneModalOverlay();
      tuneCommentOverlay();
      if (home) purgeStraySidebars(document.getElementById("zh-dg-scraper"));
      document.querySelectorAll(OVERLAY_ROOT_SEL).forEach(paintOverlaySurfaces);
      findCommentOverlayPanels().forEach(paintOverlaySurfaces);
      document
        .querySelectorAll(
          ".Modal-wrapper .Modal-content, .Modal-wrapper [class*='Modal-content'], .Modal-wrapper .Modal-content > div, .AnswerFormPortalContainer, [class*='AnswerForm'], .Editable-toolbar, [class*='Editable-toolbar']"
        )
        .forEach(paintOverlaySurfaces);
      compactReplyExpanders(document);
      tuneCommentComposer();
      paintBelongAndTopicCards();
    } catch (_) {}
  }

  function tuneCommentComposer() {
    document.querySelectorAll(".InputLike.Editable, .Editable.InputLike, .Comments-container textarea, [class*='Comments-container'] textarea").forEach((el) => {
      let node = el.parentElement;
      for (let i = 0; i < 7 && node && node !== document.body; i++) {
        let st;
        try {
          st = getComputedStyle(node);
        } catch (_) {
          break;
        }
        const bg = parseRgb(st.backgroundColor);
        const rect = node.getBoundingClientRect();
        if (rect.width > 240 && rect.height > 36 && rect.height < 240 && isLightSurface(bg)) {
          node.classList.add("zh-dg-comment-composer");
          node.style.setProperty("background", "#1e1e1e", "important");
          node.style.setProperty("background-color", "#1e1e1e", "important");
          node.style.setProperty("background-image", "none", "important");
          node.style.setProperty("box-shadow", "none", "important");
          node.style.setProperty("border-color", "rgba(255,255,255,.08)", "important");
        }
        node = node.parentElement;
      }
      try {
        el.style.setProperty("background", "#232323", "important");
        el.style.setProperty("background-color", "#232323", "important");
        el.style.setProperty("color", "#ececec", "important");
      } catch (_) {}
    });
  }

  function paintDarkCardShell(el, cls) {
    if (!el || el.nodeType !== 1) return;
    if (cls) el.classList.add(cls);
    el.style.setProperty("background", "#1e1e1e", "important");
    el.style.setProperty("background-color", "#1e1e1e", "important");
    el.style.setProperty("background-image", "none", "important");
    el.style.setProperty("color", "#e8e8e8", "important");
    el.style.setProperty("border-color", "rgba(255,255,255,.12)", "important");
    el.querySelectorAll("div,span,p,a,h1,h2,h3,h4,section,li,strong,em").forEach((node) => {
      if (node.closest?.("button.Button--primary, .Button--primary, img, svg")) return;
      let st;
      try {
        st = getComputedStyle(node);
      } catch (_) {
        return;
      }
      const bg = parseRgb(st.backgroundColor);
      if (isLightSurface(bg)) {
        node.style.setProperty("background", "transparent", "important");
        node.style.setProperty("background-color", "transparent", "important");
        node.style.setProperty("background-image", "none", "important");
      }
      const fg = parseRgb(st.color);
      if (isDarkText(fg) || (fg && fg.r < 140 && fg.g < 140 && fg.b < 140)) {
        node.style.setProperty("color", "#e6e6e6", "important");
      }
    });
    el.querySelectorAll("button.Button--primary, .Button--primary").forEach((btn) => {
      btn.style.setProperty("background-color", "var(--dg-br-solid, #5a4132)", "important");
      btn.style.setProperty("border-color", "var(--dg-br-solid, #5a4132)", "important");
      btn.style.setProperty("color", "#ecd9c8", "important");
    });
  }

  function paintBelongAndTopicCards() {
    if (!document.documentElement.classList.contains(ART_CLASS)) return;
    document.querySelectorAll("a:has(.topicMetaTitle), .VotableTopicCard, .QuestionHeaderTopicMeta").forEach((el) => {
      paintDarkCardShell(el, "zh-dg-topic-card");
    });
    // 浅底实体链接（无 topicMetaTitle 类时按文案兜底）
    document.querySelectorAll(".QuestionHeader a").forEach((el) => {
      const t = (el.textContent || "").replace(/\s+/g, " ");
      if (!/知友推荐|人评价/.test(t)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 240 || r.height < 48 || r.height > 160) return;
      paintDarkCardShell(el, "zh-dg-topic-card");
    });

    const maxW = Math.max(960, (window.innerWidth || 1400) - 24);
    const paintBelongShell = (el) => {
      if (!el || el.nodeType !== 1) return;
      paintDarkCardShell(el, "zh-dg-belong-col");
      try {
        paintOverlaySurfaces(el);
      } catch (_) {}
    };
    const isBelongCardBox = (el) => {
      if (!el || el.nodeType !== 1) return false;
      const r = el.getBoundingClientRect();
      // 全宽主题下卡片可到 1000px+；高度约一行信息卡
      if (r.width < 240 || r.width > maxW + 40) return false;
      if (r.height < 72 || r.height > 360) return false;
      const t = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (!/所属专栏/.test(t)) return false;
      if (!/(订阅|最热内容|篇内容)/.test(t)) return false;
      // 排除整篇回答外壳：只留卡片自身文案量
      if (t.length > 900) return false;
      return true;
    };

    // 从「所属专栏」文本节点向上找合适尺寸的卡片壳（避免整篇回答 textContent 过长被误过滤）
    const starts = [];
    try {
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          return /所属专栏/.test(n.nodeValue || "") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      while (tw.nextNode()) {
        const p = tw.currentNode.parentElement;
        if (p) starts.push(p);
      }
    } catch (_) {}

    const painted = new Set();
    starts.forEach((start) => {
      let best = null;
      let light = null;
      let n = start;
      for (let i = 0; i < 14 && n && n !== document.body; i++) {
        if (isBelongCardBox(n)) {
          best = n;
          let st;
          try {
            st = getComputedStyle(n);
          } catch (_) {
            st = null;
          }
          if (st && isLightSurface(parseRgb(st.backgroundColor))) {
            light = n;
            break;
          }
        }
        n = n.parentElement;
      }
      const target = light || best;
      if (!target || painted.has(target)) return;
      painted.add(target);
      // 若自身不是浅底，再向上补一层浅底祖先（仍限制在卡片高度内）
      let shell = target;
      let p = target.parentElement;
      for (let i = 0; i < 4 && p; i++) {
        const r = p.getBoundingClientRect();
        if (r.height > 380 || r.width > maxW + 40) break;
        let st;
        try {
          st = getComputedStyle(p);
        } catch (_) {
          break;
        }
        if (isLightSurface(parseRgb(st.backgroundColor))) {
          shell = p;
          break;
        }
        p = p.parentElement;
      }
      paintBelongShell(shell);
    });

    // 赞同栏正上方的浅底兄弟节点（内嵌所属专栏常贴在 ContentItem-actions 前）
    document.querySelectorAll(".ContentItem-actions, [class*='ContentItem-actions'], .ContentItem-time, [class*='ContentItem-time']").forEach((act) => {
      const cand = [];
      let prev = act.previousElementSibling;
      for (let i = 0; i < 3 && prev; i++) {
        cand.push(prev);
        prev = prev.previousElementSibling;
      }
      const parent = act.parentElement;
      if (parent) {
        [...parent.children].forEach((ch) => {
          if (ch !== act) cand.push(ch);
        });
      }
      cand.forEach((el) => {
        if (painted.has(el)) return;
        const t = (el.textContent || "").replace(/\s+/g, " ");
        if (!/所属专栏/.test(t)) return;
        if (!isBelongCardBox(el)) {
          // 尺寸略宽也刷：只要浅底 + 关键词
          const r = el.getBoundingClientRect();
          if (r.height < 70 || r.height > 380) return;
          if (!/(订阅|最热内容|篇内容)/.test(t) || t.length > 900) return;
        }
        let st;
        try {
          st = getComputedStyle(el);
        } catch (_) {
          return;
        }
        if (isLightSurface(parseRgb(st.backgroundColor)) || /所属专栏/.test(t.slice(0, 120))) {
          painted.add(el);
          paintBelongShell(el);
        }
      });
    });

    document.querySelectorAll(".HoverCard, [class*='HoverCard'], .Popover-content, [class*='Popover-content']").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 200 || r.height < 80) return;
      const t = el.textContent || "";
      if (!/所属专栏|最热内容|篇内容/.test(t) && !/订阅/.test(t)) return;
      let st;
      try {
        st = getComputedStyle(el);
      } catch (_) {
        return;
      }
      if (isLightSurface(parseRgb(st.backgroundColor)) || /所属专栏/.test(t)) {
        paintBelongShell(el);
      }
    });
  }

  function watchOverlayTheme() {
    if (watchOverlayTheme._on) return;
    watchOverlayTheme._on = true;
    scanOverlayTheme();
    watchOverlayTheme._timer = setInterval(scanOverlayTheme, 700);
    const startObs = () => {
      if (watchOverlayTheme._obs || !document.documentElement) return;
      watchOverlayTheme._obs = new MutationObserver(() => {
        clearTimeout(watchOverlayTheme._t);
        watchOverlayTheme._t = setTimeout(scanOverlayTheme, 60);
      });
      watchOverlayTheme._obs.observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.body) startObs();
    else document.addEventListener("DOMContentLoaded", startObs, { once: true });
  }

  function stopWatchOverlayTheme() {
    if (watchOverlayTheme._timer) {
      clearInterval(watchOverlayTheme._timer);
      watchOverlayTheme._timer = null;
    }
    if (watchOverlayTheme._obs) {
      watchOverlayTheme._obs.disconnect();
      watchOverlayTheme._obs = null;
    }
    if (watchOverlayTheme._t) {
      clearTimeout(watchOverlayTheme._t);
      watchOverlayTheme._t = null;
    }
    watchOverlayTheme._on = false;
    document.body?.classList.remove("zh-dg-overlay-open");
  }

  function text(el) {
    return (el?.textContent || "").replace(/\s+/g, " ").trim();
  }
  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function fmt(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return n == null ? "" : String(n);
    if (num >= 10000) return (num / 10000).toFixed(num >= 100000 ? 0 : 1).replace(/\.0$/, "") + " 万";
    return String(num);
  }
  function strip(html) {
    const d = document.createElement("div");
    d.innerHTML = html || "";
    return text(d);
  }

  /** 把 API 资源 URL 改写成浏览器可打开的前端页 */
  function toWebUrl(raw, kind, id, questionId) {
    const s = String(raw || "").trim();
    const qid = questionId != null ? String(questionId) : "";
    const oid = id != null ? String(id) : "";

    // 已是前端页
    if (/^https?:\/\/(www\.)?zhihu\.com\/(question|pin|zvideo|people)\//i.test(s)) return s;
    if (/^https?:\/\/zhuanlan\.zhihu\.com\/p\//i.test(s)) return s;

    // api.zhihu.com / www.zhihu.com/api 资源路径
    let m;
    if ((m = s.match(/\/articles\/(\d+)/i))) return `https://zhuanlan.zhihu.com/p/${m[1]}`;
    if ((m = s.match(/\/answers\/(\d+)/i))) {
      if (qid) return `https://www.zhihu.com/question/${qid}/answer/${m[1]}`;
      return `https://www.zhihu.com/answer/${m[1]}`;
    }
    if ((m = s.match(/\/questions\/(\d+)/i))) return `https://www.zhihu.com/question/${m[1]}`;
    if ((m = s.match(/\/pins\/(\d+)/i))) return `https://www.zhihu.com/pin/${m[1]}`;
    if ((m = s.match(/\/zvideos\/(\d+)/i))) return `https://www.zhihu.com/zvideo/${m[1]}`;

    // 按类型兜底
    if (kind === "article" && oid) return `https://zhuanlan.zhihu.com/p/${oid}`;
    if (kind === "answer" && oid) {
      return qid
        ? `https://www.zhihu.com/question/${qid}/answer/${oid}`
        : `https://www.zhihu.com/answer/${oid}`;
    }
    if (kind === "question" && oid) return `https://www.zhihu.com/question/${oid}`;
    if (kind === "pin" && oid) return `https://www.zhihu.com/pin/${oid}`;
    if (kind === "zvideo" && oid) return `https://www.zhihu.com/zvideo/${oid}`;

    // 仍含 api.zhihu.com 则丢弃，避免 403
    if (/api\.zhihu\.com/i.test(s)) return "";
    return s;
  }

  function fromApi(entry) {
    if (!entry || entry.type === "feed_advert") return null;
    const t = entry.target || entry;
    if (!t || typeof t !== "object") return null;

    let kind = t.type || "";
    let id = t.id;
    let title = "";
    let href = "";
    let excerpt = "";
    let img = "";
    let votes = 0;
    let comments = 0;
    let contentHtml = "";

    if (kind === "pin") {
      kind = "pin";
      id = t.id;
      href = toWebUrl(t.url, "pin", t.id);
      const pinText = Array.isArray(t.content)
        ? t.content.map((c) => c?.content || "").filter(Boolean).join("\n")
        : t.excerpt || t.content_html || "";
      excerpt = strip(pinText);
      title = excerpt.slice(0, 80) || "想法";
      contentHtml = t.content_html || pinText;
      votes = t.like_count || t.reaction_count || 0;
      comments = t.comment_count || 0;
      img = t.images?.[0]?.url || t.images?.[0] || "";
    } else if (kind === "answer" || t.question) {
      kind = "answer";
      title = t.question?.title || t.title || "";
      href = toWebUrl(t.url, "answer", t.id, t.question?.id);
      excerpt = strip(t.excerpt || t.content || "");
      contentHtml = t.content || "";
      votes = t.voteup_count || 0;
      comments = t.comment_count || 0;
      img = t.thumbnail || t.image_url || "";
      id = t.id;
    } else if (kind === "article") {
      title = t.title || "";
      href = toWebUrl(t.url, "article", t.id);
      excerpt = strip(t.excerpt || t.content || "");
      contentHtml = t.content || "";
      votes = t.voteup_count || 0;
      comments = t.comment_count || 0;
      img = t.image_url || t.thumbnail || t.title_image || "";
    } else if (kind === "question") {
      title = t.title || "";
      href = toWebUrl(t.url, "question", t.id);
      excerpt = strip(t.excerpt || "");
      comments = t.answer_count || 0;
      votes = t.follower_count || 0;
    } else if (kind === "zvideo") {
      title = t.title || "";
      href = toWebUrl(t.url, "zvideo", t.id);
      excerpt = strip(t.description || t.excerpt || "");
      img = t.image_url || t.thumbnail || "";
      votes = t.voteup_count || 0;
      comments = t.comment_count || 0;
    } else {
      title = t.title || t.question?.title || "";
      href = toWebUrl(t.url, kind, t.id, t.question?.id);
      excerpt = strip(t.excerpt || t.content || "");
      img = t.thumbnail || t.image_url || "";
      kind = kind || "unknown";
    }
    if (!img && entry.common_card?.cover) img = entry.common_card.cover;
    title = String(title || "").trim();
    if (!title && entry.action_text) title = String(entry.action_text).trim();
    if (!title && entry.action_text_tpl && Array.isArray(entry.actors) && entry.actors.length) {
      const names = entry.actors.map((a) => a?.name || "").filter(Boolean).join("、");
      title = String(entry.action_text_tpl).replace(/\{\}/g, names).trim();
    }
    if (!title) return null;
    href = toWebUrl(href, kind, id, t.question?.id) || href;
    const key = (href || "") + "|" + title;
    const rel = t.relationship || {};
    const voting = Number(rel.voting);
    return {
      key,
      kind,
      id,
      title,
      href: href || location.href,
      img,
      excerpt: excerpt.slice(0, 360),
      votes,
      comments,
      contentHtml,
      voted: voting === 1 || !!rel.vote_up,
      votedDown: voting === -1 || !!rel.vote_down,
      liked: !!(rel.is_thanked || rel.liked || rel.is_liked),
      collected: !!rel.is_favorited,
    };
  }

  function fromDom() {
    const scope = document.getElementById("zh-dg-scraper") || document;
    const out = [];
    scope.querySelectorAll(".Card.TopstoryItem, .TopstoryItem").forEach((node) => {
      if (SEEN.has(node) || node.classList.contains("TopstoryItem--advertCard")) return;
      const title = text(node.querySelector(".ContentItem-title, h2"));
      if (!title) return;
      const a =
        node.querySelector(".ContentItem-title a, h2 a, a[href*='/question/'], a[href*='zhuanlan']") ||
        node.querySelector("a");
      const href = a?.href || location.href;
      let img = "";
      for (const im of node.querySelectorAll("img")) {
        const src = im.getAttribute("data-actualsrc") || im.src || "";
        if (src && !src.startsWith("data:") && !/avatar|icon|svg/i.test(src)) {
          img = src;
          break;
        }
      }
      const excerpt = text(node.querySelector(".RichContent-inner, .RichText"))
        .replace(/阅读全文|展开全文|收起/g, "")
        .slice(0, 360);
      let kind = "unknown";
      let id = null;
      const mAns = href.match(/answer\/(\d+)/);
      const mArt = href.match(/zhuanlan\.zhihu\.com\/p\/(\d+)/) || href.match(/\/p\/(\d+)/);
      const mZv = href.match(/zvideo\/(\d+)/);
      const mQ = href.match(/question\/(\d+)/);
      if (mAns) {
        kind = "answer";
        id = mAns[1];
      } else if (mArt) {
        kind = "article";
        id = mArt[1];
      } else if (mZv) {
        kind = "zvideo";
        id = mZv[1];
      } else if (mQ) {
        kind = "question";
        id = mQ[1];
      }
      const all = text(node);
      const v = all.match(/([\d.]+ ?万?)?\s*赞同/);
      const c = all.match(/([\d.]+ ?万?)?\s*条?评论/);
      SEEN.add(node);
      out.push({
        key: href + "|" + title,
        kind,
        id,
        title,
        href,
        img,
        excerpt,
        votes: v && v[1] ? v[1] : 0,
        comments: c && c[1] ? c[1] : 0,
        contentHtml: "",
        voted: false,
        sourceEl: node,
      });
    });
    return out;
  }

  const ACTION_BAR_SEL =
    ".ContentItem-actions, .RichContent-actions, [class*='ContentItem-actions'], [class*='RichContent-actions']";

  function findCardByKey(key) {
    return [...document.querySelectorAll("#zh-dg-grid .zh-dg-card")].find(
      (c) => c.getAttribute("data-key") === key
    );
  }

  function findActionBar(root) {
    if (!root || !root.querySelector) return null;
    return (
      root.querySelector(ACTION_BAR_SEL) ||
      root.querySelector(".VoteButton")?.closest?.("div, section, footer") ||
      null
    );
  }

  function findSourceEl(item) {
    if (!item) return null;
    if (item.sourceEl && document.contains(item.sourceEl)) return item.sourceEl;
    const scope = document.getElementById("zh-dg-scraper") || document;
    const nodes = scope.querySelectorAll(".Card.TopstoryItem, .TopstoryItem, .ContentItem");
    for (const node of nodes) {
      if (node.classList.contains("TopstoryItem--advertCard")) continue;
      if (item.id) {
        const id = String(item.id);
        if (item.kind === "answer" && node.querySelector(`a[href*="/answer/${id}"]`)) return node;
        if (item.kind === "article" && node.querySelector(`a[href*="/p/${id}"]`)) return node;
        if (item.kind === "zvideo" && node.querySelector(`a[href*="/zvideo/${id}"]`)) return node;
        if (item.kind === "question" && node.querySelector(`a[href*="/question/${id}"]`)) return node;
      }
      if (item.href) {
        try {
          const path = new URL(item.href, location.origin).pathname;
          if (path.length > 3 && node.querySelector(`a[href*="${path}"]`)) return node;
        } catch (_) {}
      }
      const title = text(node.querySelector(".ContentItem-title, h2"));
      if (title && item.title && title === item.title) return node;
    }
    return null;
  }

  function harvestSourceEls() {
    const scope = document.getElementById("zh-dg-scraper") || document;
    scope.querySelectorAll(".Card.TopstoryItem, .TopstoryItem").forEach((node) => {
      if (node.classList.contains("TopstoryItem--advertCard")) return;
      const title = text(node.querySelector(".ContentItem-title, h2"));
      if (!title) return;
      const a =
        node.querySelector(".ContentItem-title a, h2 a, a[href*='/question/'], a[href*='zhuanlan']") ||
        node.querySelector("a");
      const href = a?.href || location.href;
      const key = href + "|" + title;
      let item = store.get(key);
      if (!item) {
        const mAns = href.match(/answer\/(\d+)/);
        const mArt = href.match(/\/p\/(\d+)/);
        const mZv = href.match(/zvideo\/(\d+)/);
        const id = (mAns && mAns[1]) || (mArt && mArt[1]) || (mZv && mZv[1]);
        if (id) {
          for (const it of store.values()) {
            if (String(it.id) === id) {
              item = it;
              break;
            }
          }
        }
      }
      if (!item) {
        for (const it of store.values()) {
          if (it.title === title) {
            item = it;
            break;
          }
        }
      }
      if (item) item.sourceEl = node;
    });
  }

  const ICO = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5l7 12H5L12 5z"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19L5 7h14l-7 12z"/></svg>',
    comment: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 012 2v9a2 2 0 01-2 2H9l-5 4v-4H4a2 2 0 01-2-2V6a2 2 0 012-2z"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 18.9 6.2 21l1.1-6.5L2.6 9.8l6.5-.9L12 3z"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.2-4.4-9.5-8.2C.4 9.6 2.1 6 5.5 6c1.9 0 3.3 1.1 4.1 2.2C10.4 7.1 11.8 6 13.7 6c3.4 0 5.1 3.6 3 6.8C19.2 16.6 12 21 12 21z"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6h-2V7.4l-7.3 7.3-1.4-1.4L16.6 6H14V4zM5 6h6v2H7v10h10v-4h2v6H5V6z"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/></svg>',
  };

  const KIND_LABEL = {
    answer: "回答",
    article: "文章",
    question: "问题",
    pin: "想法",
    zvideo: "视频",
    unknown: "其他",
  };

  function footIconsHTML(item) {
    const upOn = item?.voted ? " is-on" : "";
    const downOn = item?.votedDown ? " is-on" : "";
    const likeOn = item?.liked ? " is-on" : "";
    const colOn = item?.collected ? " is-on" : "";
    const kind = KIND_LABEL[item?.kind] ? item.kind : "unknown";
    const kindLab = KIND_LABEL[kind] || "其他";
    return `<div class="zh-dg-icons">
      <span class="zh-dg-kind" data-kind="${esc(kind)}" title="${esc(kindLab)}" aria-label="类型：${esc(kindLab)}"></span>
      <button type="button" class="zh-dg-ico${upOn}" data-proxy="vote-up" title="赞同" aria-label="赞同">${ICO.up}</button>
      <button type="button" class="zh-dg-ico${downOn}" data-proxy="vote-down" title="反对" aria-label="反对">${ICO.down}</button>
      <button type="button" class="zh-dg-ico" data-proxy="comment" title="评论" aria-label="评论">${ICO.comment}</button>
      <button type="button" class="zh-dg-ico${colOn}" data-proxy="collect" title="收藏" aria-label="收藏">${ICO.star}</button>
      <button type="button" class="zh-dg-ico${likeOn}" data-proxy="like" title="喜欢" aria-label="喜欢">${ICO.heart}</button>
      <button type="button" class="zh-dg-ico" data-proxy="share" title="分享" aria-label="分享">${ICO.share}</button>
      <button type="button" class="zh-dg-ico" data-proxy="more" title="更多" aria-label="更多">${ICO.more}</button>
    </div>`;
  }

  function findNativeBtn(bar, kind) {
    if (!bar) return null;
    const btns = [...bar.querySelectorAll("button, a, [role='button'], .Button")];
    const meta = (btn) => {
      const lab = [
        btn.getAttribute("aria-label") || "",
        btn.getAttribute("title") || "",
        btn.getAttribute("data-tooltip") || "",
        btn.textContent || "",
      ]
        .join(" ")
        .replace(/\s+/g, "");
      const cls = String(btn.className || "");
      return lab + " " + cls;
    };
    const matchers = {
      "vote-up": (s) =>
        /VoteButton--up|VoteButton-up|is-active.*up/i.test(s) ||
        (/赞同|upvote|VoteUp/i.test(s) && !/反对|downvote/i.test(s)),
      "vote-down": (s) =>
        /VoteButton--down|VoteButton-down/i.test(s) || /反对|downvote|VoteDown/i.test(s),
      comment: (s) => /评论|Comment/i.test(s) && !/关闭评论|收起评论/.test(s),
      collect: (s) => /收藏|Fav|Bookmark|Collect|Star/i.test(s),
      like: (s) => /喜欢|感谢|Heart|Like|Thanks|Reaction/i.test(s),
      share: (s) => /分享|Share/i.test(s),
      more: (s) => /更多|Options|ActionMenu|MoreButton|Popover|ellipsis/i.test(s) || /⋯|…|\.\.\./.test(s),
    };
    const fn = matchers[kind];
    if (!fn) return null;
    let hit = btns.find((b) => fn(meta(b)));
    if (hit) return hit;
    // SVG-only 按钮：看父级 aria
    hit = btns.find((b) => {
      const p = b.closest("[aria-label], [title]");
      return p && fn(meta(p));
    });
    if (hit) return hit;
    if (kind === "more" && btns.length) return btns[btns.length - 1];
    if (kind === "vote-up") {
      hit = bar.querySelector(".VoteButton--up, button.VoteButton:first-of-type, .VoteButton");
      if (hit && !/down/i.test(hit.className)) return hit;
    }
    if (kind === "vote-down") {
      hit = bar.querySelector(".VoteButton--down");
      if (hit) return hit;
      const votes = [...bar.querySelectorAll(".VoteButton")];
      if (votes.length >= 2) return votes[1];
    }
    return null;
  }

  function restoreNativeBar(item) {
    if (!item) return;
    const bar = item._nativeBar;
    const ph = item._actionsPh;
    if (!bar || !document.contains(bar)) return;
    // 若曾误搬到卡片 slot，尽量塞回原站占位
    if (ph && ph.parentNode && !ph.parentNode.contains(bar)) {
      try {
        ph.parentNode.insertBefore(bar, ph);
        ph.remove();
      } catch (_) {}
      item._actionsPh = null;
    }
    clearNativeLive(bar);
  }

  function clearNativeLive(bar) {
    if (!bar) return;
    bar.classList.remove("zh-dg-native-live");
    if (bar._zhDgPrevStyle != null) {
      bar.style.cssText = bar._zhDgPrevStyle;
      bar._zhDgPrevStyle = null;
    }
    const scraper = document.getElementById("zh-dg-scraper");
    scraper?.classList.remove("zh-dg-scraper-live");
  }

  function floatNativeBar(bar, proxyBtn) {
    if (!bar) return;
    const scraper = document.getElementById("zh-dg-scraper");
    scraper?.classList.add("zh-dg-scraper-live");
    if (bar._zhDgPrevStyle == null) bar._zhDgPrevStyle = bar.style.cssText;
    const r = (proxyBtn || document.body).getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left), window.innerWidth - 280);
    const top = Math.min(Math.max(8, r.bottom + 6), window.innerHeight - 56);
    bar.classList.add("zh-dg-native-live");
    bar.style.setProperty("left", left + "px", "important");
    bar.style.setProperty("top", top + "px", "important");
  }

  function ensureNativeBar(item) {
    if (!item) return null;
    const src = findSourceEl(item);
    if (src) item.sourceEl = src;
    restoreNativeBar(item);
    let bar = (src && findActionBar(src)) || item._nativeBar;
    if (bar && !document.contains(bar)) bar = null;
    if (!bar && src) {
      // 尝试点开「阅读全文」以挂载操作栏
      const more = src.querySelector(
        ".ContentItem-more, .RichContent-more, button.ContentItem-expandButton, .Button.ContentItem-rightButton"
      );
      if (more) {
        try {
          more.click();
        } catch (_) {}
        bar = findActionBar(src);
      }
    }
    if (bar) item._nativeBar = bar;
    return bar;
  }

  function parkNativeActions(card, item) {
    if (!card || !item) return false;
    // 不再把操作栏搬进卡片（会打断 React 事件）；只建立引用
    const bar = ensureNativeBar(item);
    return !!bar;
  }

  function linkNativeActions() {
    harvestSourceEls();
    for (const [key, item] of store) {
      const card = findCardByKey(key);
      if (!card) continue;
      // 把误搬进 slot 的栏迁回
      const slot = card.querySelector("[data-native-slot]");
      const stranded = slot?.querySelector?.(ACTION_BAR_SEL);
      if (stranded && item) {
        item._nativeBar = stranded;
        restoreNativeBar(item);
        const src = findSourceEl(item);
        if (src && item._nativeBar && !src.contains(item._nativeBar)) {
          const host =
            src.querySelector(".RichContent, .ContentItem, .Card") || src;
          try {
            host.appendChild(item._nativeBar);
          } catch (_) {}
        }
      }
      parkNativeActions(card, item);
    }
  }

  function dispatchRealClick(el) {
    if (!el) return false;
    try {
      el.focus?.({ preventScroll: true });
    } catch (_) {}
    const opts = { bubbles: true, cancelable: true, view: window };
    try {
      el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      el.dispatchEvent(new PointerEvent("pointerup", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
      el.dispatchEvent(new MouseEvent("click", opts));
      return true;
    } catch (_) {
      try {
        el.click();
        return true;
      } catch (__) {
        return false;
      }
    }
  }

  async function proxyNativeAct(card, item, kind, proxyBtn) {
    if (kind === "comment") {
      const open = !card.classList.contains("is-comments");
      card.classList.toggle("is-comments", open);
      proxyBtn?.classList.toggle("is-on", open);
      if (open) await openComments(card, item);
      return;
    }

    // 赞 / 踩 / 喜欢 / 收藏：走 API，避免假亮图标
    if (kind === "vote-up") {
      await setVote(item, item.voted ? "neutral" : "up", card);
      return;
    }
    if (kind === "vote-down") {
      await setVote(item, item.votedDown ? "neutral" : "down", card);
      return;
    }
    if (kind === "like") {
      await toggleThank(item, proxyBtn);
      return;
    }
    if (kind === "collect") {
      await quickCollect(item, proxyBtn);
      return;
    }
    if (kind === "share") {
      try {
        await navigator.clipboard.writeText(item.href || location.href);
        setStatus("已复制分享链接");
      } catch (_) {
        window.open(item.href, "_blank", "noopener");
        setStatus("已打开原文（可手动分享）");
      }
      return;
    }
    if (kind === "more") {
      // 「更多」依赖原站菜单：浮起真实操作栏供用户点选
      const bar = ensureNativeBar(item);
      if (!bar) {
        window.open(item.href, "_blank", "noopener");
        setStatus("已打开原文");
        return;
      }
      floatNativeBar(bar, proxyBtn);
      setStatus("已唤起原站操作栏，请点击其中的菜单项");
      const onDoc = (ev) => {
        if (
          ev.target.closest?.(
            ".zh-dg-native-live, .Popover-content, [class*='Popover'], .Menu, [class*='Favlist'], [class*='Modal'], [data-proxy='more']"
          )
        ) {
          return;
        }
        clearNativeLive(bar);
        document.removeEventListener("click", onDoc, true);
      };
      setTimeout(() => document.addEventListener("click", onDoc, true), 0);
      return;
    }
  }

  function syncVoteIcons(card, item) {
    if (!card) return;
    card.querySelector('[data-proxy="vote-up"]')?.classList.toggle("is-on", !!item.voted);
    card.querySelector('[data-proxy="vote-down"]')?.classList.toggle("is-on", !!item.votedDown);
  }

  function votersUrl(item) {
    if (item.kind === "article") return `https://www.zhihu.com/api/v4/articles/${item.id}/voters`;
    if (item.kind === "zvideo") return `https://www.zhihu.com/api/v4/zvideos/${item.id}/voters`;
    return `https://www.zhihu.com/api/v4/answers/${item.id}/voters`;
  }

  async function setVote(item, type, card) {
    if (!item?.id || !["answer", "article", "zvideo"].includes(item.kind)) {
      setStatus("当前类型暂不支持投票");
      return;
    }
    const prevUp = !!item.voted;
    const prevDown = !!item.votedDown;
    try {
      await apiFetch(votersUrl(item), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      item.voted = type === "up";
      item.votedDown = type === "down";
      let n = Number(item.votes);
      if (Number.isFinite(n)) {
        if (prevUp && type !== "up") n -= 1;
        if (!prevUp && type === "up") n += 1;
        item.votes = Math.max(0, n);
      }
      syncVoteIcons(card, item);
      setStatus(
        type === "up" ? "已赞同" : type === "down" ? "已反对" : prevUp ? "已取消赞同" : "已取消反对"
      );
    } catch (e) {
      setStatus("投票失败：" + (e && e.message || e));
    }
  }

  async function toggleThank(item, btn) {
    if (!item?.id || !["answer", "article", "zvideo"].includes(item.kind)) {
      setStatus("当前类型暂不支持喜欢");
      return;
    }
    const paths =
      item.kind === "article"
        ? [
            `https://www.zhihu.com/api/v4/articles/${item.id}/likers`,
            `https://www.zhihu.com/api/v4/articles/${item.id}/thankers`,
          ]
        : item.kind === "zvideo"
          ? [`https://www.zhihu.com/api/v4/zvideos/${item.id}/likers`]
          : [
              `https://www.zhihu.com/api/v4/answers/${item.id}/thankers`,
              `https://www.zhihu.com/api/v4/answers/${item.id}/likers`,
            ];
    const wantOn = !item.liked;
    let lastErr = "";
    for (const url of paths) {
      try {
        await apiFetch(url, {
          method: wantOn ? "POST" : "DELETE",
          headers: { "Content-Type": "application/json" },
          body: wantOn ? "{}" : undefined,
        });
        item.liked = wantOn;
        btn?.classList.toggle("is-on", wantOn);
        setStatus(wantOn ? "已喜欢" : "已取消喜欢");
        return;
      } catch (e) {
        lastErr = String(e && e.message || e);
      }
    }
    // reaction 备用
    try {
      const resType = item.kind === "article" ? "article" : item.kind === "zvideo" ? "zvideo" : "answer";
      await apiFetch("https://www.zhihu.com/api/v4/zreaction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content_type: resType,
          content_id: String(item.id),
          action: wantOn ? "like" : "cancel_like",
        }),
      });
      item.liked = wantOn;
      btn?.classList.toggle("is-on", wantOn);
      setStatus(wantOn ? "已喜欢" : "已取消喜欢");
    } catch (e) {
      setStatus("喜欢失败：" + (lastErr || e.message || e));
    }
  }

  async function quickCollect(item, btn) {
    if (!item?.id) {
      setStatus("无法收藏：缺少内容 ID");
      return;
    }
    const contentType =
      item.kind === "article" ? "article" : item.kind === "zvideo" ? "zvideo" : "answer";
    try {
      const list = await apiFetch(
        "https://www.zhihu.com/api/v4/collections/all?offset=0&limit=20"
      );
      const cols = list?.data || [];
      if (!cols.length) {
        setStatus("没有可用收藏夹，请先在知乎创建收藏夹");
        return;
      }
      const fav = cols.find((c) => c.is_default) || cols[0];
      const favId = fav.id || fav.collection?.id;
      if (!favId) throw new Error("收藏夹 ID 无效");

      const attempts = [
        {
          url: `https://www.zhihu.com/api/v4/collections/${favId}/contents`,
          body: { content_id: Number(item.id) || item.id, content_type: contentType },
        },
        {
          url: `https://www.zhihu.com/api/v4/collections/contents/${contentType}s/${item.id}`,
          body: { action: "add_collection", collection_id: favId },
        },
        {
          url: `https://www.zhihu.com/api/v4/favlists/${favId}/items`,
          body: { content_id: String(item.id), content_type: contentType },
        },
      ];
      let lastErr = "";
      for (const a of attempts) {
        try {
          await apiFetch(a.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(a.body),
          });
          item.collected = true;
          btn?.classList.add("is-on");
          setStatus(`已收藏到「${fav.title || fav.name || "收藏夹"}」`);
          return;
        } catch (e) {
          lastErr = String(e && e.message || e);
        }
      }
      throw new Error(lastErr || "收藏接口失败");
    } catch (e) {
      // 退回：浮起原站收藏按钮供手点
      const bar = ensureNativeBar(item);
      const native = findNativeBtn(bar, "collect");
      if (bar && native) {
        floatNativeBar(bar, btn);
        setStatus("API 收藏失败，已唤起原站收藏栏：" + (e && e.message || e));
        return;
      }
      setStatus("收藏失败：" + (e && e.message || e));
    }
  }

  async function toggleVote(item, btn) {
    const card = btn?.closest?.(".zh-dg-card") || findCardByKey(item.key);
    await setVote(item, item.voted ? "neutral" : "up", card);
    if (btn && btn.classList?.contains("zh-dg-ico") === false) {
      btn.classList?.toggle?.("is-on", !!item.voted);
    }
  }

  function cardHTML(item) {
    const isText = !item.img;
    const classes = ["zh-dg-card", isText ? "is-text" : "has-img"].join(" ");
    const excerpt = item.excerpt || (isText ? "点击展开查看完整内容" : "");
    const excerptBlock = excerpt
      ? `<div class="zh-dg-excerpt-wrap"><p class="zh-dg-excerpt">${esc(excerpt)}</p><span class="zh-dg-more" aria-hidden="true"></span></div>`
      : "";
    const bodyInner = isText
      ? `<div class="zh-dg-textblock">${excerptBlock}</div>`
      : `<div class="zh-dg-media"><img src="${esc(item.img)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>${excerptBlock}`;
    return `<article class="${classes}" data-key="${esc(item.key)}" data-kind="${esc(item.kind || "")}" data-id="${esc(item.id || "")}">
      <div class="hd"><a class="title" href="${esc(item.href)}" target="_blank" rel="noopener">${esc(item.title)}</a></div>
      <div class="zh-dg-body" data-act="expand">
        ${bodyInner}
        <div class="zh-dg-full" data-full></div>
      </div>
      <div class="zh-dg-foot">${footIconsHTML(item)}</div>
      <div class="zh-dg-comments" data-comments><div class="zh-dg-cloading">加载评论中…</div></div>
    </article>`;
  }

  function setStatus(msg) {
    // 状态栏已隐藏；仅写调试通道
    dbg({ event: "status", msg: String(msg || "") });
  }

  function resetFeedGrid(reason) {
    rendered.clear();
    orderList.length = 0;
    store.clear();
    colCount = 0;
    SEEN = new WeakSet();
    feedState.nextUrl = null;
    feedState.sessionToken = null;
    feedState.afterId = null;
    feedState.page = 1;
    feedState.ended = false;
    feedState.loading = false;
    feedState.intercepted = 0;
    const gridEl = document.getElementById("zh-dg-grid");
    if (gridEl) gridEl.innerHTML = "";
    window.__ZH_DG_COUNT__ = 0;
    const tab = feedKind() === "follow" ? "关注" : "推荐";
    setStatus(`切换至${tab}流…${reason ? " · " + reason : ""}`);
    dbg({ event: "resetFeedGrid", reason, kind: feedKind() });
  }

  function setLoading(on) {
    ensurePendingSlots();
    document.querySelectorAll("#zh-dg-grid .zh-dg-pending").forEach((el) => {
      el.classList.toggle("is-loading", !!on);
    });
  }

  function render(items) {
    const grid = document.getElementById("zh-dg-grid");
    if (!grid) return 0;
    const fresh = items.filter((it) => it && !rendered.has(it.key));
    if (!fresh.length) return 0;
    const cols = ensureColumns(calcColCount());
    fresh.forEach((it) => {
      rendered.add(it.key);
      store.set(it.key, it);
      orderList.push(it.key);
      const wrap = document.createElement("div");
      wrap.innerHTML = cardHTML(it);
      const card = wrap.firstElementChild;
      if (card) {
        appendToShortestCol(cols, card);
        parkNativeActions(card, it);
      }
    });
    // API 先到、DOM 后到：补挂原站操作栏
    queueMicrotask(() => linkNativeActions());
    setTimeout(linkNativeActions, 400);
    setTimeout(linkNativeActions, 1200);
    window.__ZH_DG_COUNT__ = rendered.size;
    document.getElementById("zh-dg-grid")?.classList.toggle("is-booting", rendered.size === 0);
    setStatus(`已加载 ${rendered.size} 条`);
    queueFillColumns("render");
    return fresh.length;
  }

  const NAV_SVG = {
    follow:
      '<svg viewBox="0 0 24 24"><path d="M16 11a3 3 0 1 0-2.8-4M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M3.5 19a4.5 4.5 0 0 1 9 0"/><path d="M13 19a4.5 4.5 0 0 1 7.5-3.2"/></svg>',
    recommend:
      '<svg viewBox="0 0 24 24"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5z"/></svg>',
    search:
      '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16.2 16.2 4.3 4.3"/></svg>',
    add: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    noti: '<svg viewBox="0 0 24 24"><path d="M6 16h12v-5a6 6 0 1 0-12 0v5z"/><path d="M10 19a2 2 0 0 0 4 0"/><path d="M12 3v1.2"/></svg>',
    msg: '<svg viewBox="0 0 24 24"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-4 3.2V6.5z"/></svg>',
    creator:
      '<svg viewBox="0 0 24 24"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m13.5 8.5 3 3"/></svg>',
    me: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 19a6.5 6.5 0 0 1 13 0"/></svg>',
  };

  function sidePanelHTML() {
    const cols = getPreferredCols() || colCount || 5;
    const kind = feedKind();
    return `
      <div class="zh-dg-widget zh-dg-navpad" id="zh-dg-navpad">
        <div class="zh-dg-navgrid" id="zh-dg-navgrid">
          <a class="zh-dg-navbtn${kind === "follow" ? " is-on" : ""}" data-nav="follow" href="https://www.zhihu.com/follow" title="关注">${NAV_SVG.follow}</a>
          <a class="zh-dg-navbtn${kind === "recommend" ? " is-on" : ""}" data-nav="recommend" href="https://www.zhihu.com/" title="推荐">${NAV_SVG.recommend}</a>
          <button type="button" class="zh-dg-navbtn" data-nav="search" title="搜索">${NAV_SVG.search}</button>
          <button type="button" class="zh-dg-navbtn" data-nav="add" title="添加">${NAV_SVG.add}</button>
          <button type="button" class="zh-dg-navbtn" data-nav="noti" title="消息（回复/私信/点赞）">${NAV_SVG.noti}<span class="zh-dg-navbadge" data-badge="noti" hidden></span></button>
          <a class="zh-dg-navbtn" data-nav="creator" href="https://www.zhihu.com/creator" title="创作中心">${NAV_SVG.creator}</a>
          <button type="button" class="zh-dg-navbtn" data-nav="me" title="个人">${NAV_SVG.me}</button>
          <button type="button" class="zh-dg-navbtn" data-nav="cols" title="列数 ${COL_MIN}~${COL_MAX}（滚轮也可调）"><span class="zh-dg-navnum" data-colnum>${cols}</span></button>
          <button type="button" class="zh-dg-navbtn" data-nav="hotjump" title="热榜">${NAV_SVG.msg}</button>
        </div>
        <div class="zh-dg-inbox" id="zh-dg-inbox" hidden>
          <div class="zh-dg-inbox-hd">
            <button type="button" class="zh-dg-inbox-back" data-inbox-back title="返回九宫格">←</button>
            <div class="zh-dg-inbox-tabs">
              <button type="button" data-inbox-tab="reply" class="is-on">回复<span class="zh-dg-inbox-badge" data-inbox-badge="reply"></span></button>
              <button type="button" data-inbox-tab="msg">私信<span class="zh-dg-inbox-badge" data-inbox-badge="msg"></span></button>
              <button type="button" data-inbox-tab="like">点赞<span class="zh-dg-inbox-badge" data-inbox-badge="like"></span></button>
            </div>
          </div>
          <div class="zh-dg-inbox-list" id="zh-dg-inbox-list"><div class="zh-dg-inbox-empty">加载中…</div></div>
        </div>
        <div class="zh-dg-searchpop" id="zh-dg-searchpop">
          <input type="search" id="zh-dg-search-input" placeholder="搜索知乎" autocomplete="off" />
        </div>
      </div>
      <div class="zh-dg-widget">
        <div class="zh-dg-hotlist" id="zh-dg-hotlist"><div class="zh-dg-hotempty"></div></div>
      </div>`;
  }

  function updateColNumBadge() {
    const n = getPreferredCols() || colCount || calcColCount();
    document.querySelectorAll("[data-colnum]").forEach((el) => {
      el.textContent = String(n);
    });
  }

  function setNavBadge(kind, raw) {
    const el = document.querySelector(`[data-badge="${kind}"]`);
    const btn = el?.closest?.(".zh-dg-navbtn");
    if (!el || !btn) return;
    const t = String(raw || "").trim();
    if (!t || t === "0") {
      el.hidden = true;
      el.textContent = "";
      btn.classList.remove("has-badge");
      return;
    }
    el.hidden = false;
    el.textContent = t.length > 3 ? "99+" : t;
    btn.classList.add("has-badge");
  }

  function setInboxTabBadge(kind, n) {
    const el = document.querySelector(`[data-inbox-badge="${kind}"]`);
    if (!el) return;
    const num = Number(n) || 0;
    if (num <= 0) {
      el.textContent = "";
      el.classList.remove("is-on");
      return;
    }
    el.textContent = num > 99 ? "99+" : String(num);
    el.classList.add("is-on");
  }

  const inboxState = {
    open: false,
    tab: "reply",
    counts: { reply: 0, msg: 0, like: 0 },
    cache: { reply: null, msg: null, like: null },
    suppressUntil: { reply: 0, msg: 0, like: 0 },
    loading: false,
    // 当前停靠的原站浮层类型：msg | noti | null（用于 reply↔like 复用，避免反复开关）
    nativeKind: null,
    // 切换世代号：快速连点时丢弃过期的 activate
    activateGen: 0,
    // 已验证可用的已读端点（按 like/comment），避免每次多端点轰炸触发真人验证
    markReadUrl: { like: "", comment: "" },
    markReadAt: { like: 0, comment: 0, msg: 0 },
    meFetchAt: 0,
    meFetchInflight: null,
  };

  function fmtInboxCount(n) {
    const num = Number(n) || 0;
    if (num <= 0) return "";
    return num > 99 ? "99+" : String(num);
  }

  function syncDocumentUnreadTitle() {
    const total =
      (inboxState.counts.reply || 0) + (inboxState.counts.msg || 0) + (inboxState.counts.like || 0);
    try {
      let t = String(document.title || "")
        .replace(/^\(\d+\s*条消息\)\s*/u, "")
        .replace(/^\(\d+\s*封私信[，,]\s*/u, "(")
        .replace(/^\(\d+\s*封私信\)\s*/u, "");
      if (total > 0) t = `(${total} 条消息) ` + t;
      if (t !== document.title) document.title = t;
    } catch (_) {}
  }

  function applyInboxCounts(counts) {
    inboxState.counts = {
      reply: Number(counts?.reply) || 0,
      msg: Number(counts?.msg) || 0,
      like: Number(counts?.like) || 0,
    };
    const total = inboxState.counts.reply + inboxState.counts.msg + inboxState.counts.like;
    setNavBadge("noti", fmtInboxCount(total));
    setInboxTabBadge("reply", inboxState.counts.reply);
    setInboxTabBadge("msg", inboxState.counts.msg);
    setInboxTabBadge("like", inboxState.counts.like);
    syncDocumentUnreadTitle();
  }

  function clearLocalCategoryCount(tab) {
    if (tab === "like") inboxState.counts.like = 0;
    else if (tab === "reply") inboxState.counts.reply = 0;
    else if (tab === "msg") inboxState.counts.msg = 0;
    else return;
    // 已读请求刚发出时，短时间内忽略 /me 把角标又刷回来
    inboxState.suppressUntil[tab] = Date.now() + 10000;
    applyInboxCounts(inboxState.counts);
  }

  async function fetchInboxCounts(force) {
    const now = Date.now();
    // 节流：默认 12s 内复用结果，避免切换标签反复打 /api/v4/me 触发风控
    if (!force && inboxState.meFetchInflight) return inboxState.meFetchInflight;
    if (!force && now - (inboxState.meFetchAt || 0) < 12000) return inboxState.counts;
    const run = (async () => {
      try {
        const me = await apiFetch("https://www.zhihu.com/api/v4/me");
        inboxState.meFetchAt = Date.now();
        const next = {
          reply: Number(me?.default_notifications_count) || 0,
          msg: Number(me?.messages_count) || 0,
          like: Number(me?.vote_thank_notifications_count) || 0,
        };
        const t = Date.now();
        ["reply", "msg", "like"].forEach((k) => {
          if ((inboxState.suppressUntil?.[k] || 0) > t && next[k] > 0) next[k] = 0;
        });
        applyInboxCounts(next);
        return inboxState.counts;
      } catch (_) {
        // 回退：仅读顶栏角标，不再递归触发 /me
        syncNativeBadgesToNav(false);
        return inboxState.counts;
      } finally {
        inboxState.meFetchInflight = null;
      }
    })();
    inboxState.meFetchInflight = run;
    return run;
  }

  function syncNativeBadgesToNav(fetchMe) {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) {
      if (fetchMe !== false) fetchInboxCounts().catch(() => {});
      return;
    }
    let noti = "";
    let msg = "";
    header.querySelectorAll("a, button, [role='button']").forEach((el) => {
      const aria = (el.getAttribute("aria-label") || "") + (el.getAttribute("title") || "");
      const href = el.getAttribute("href") || "";
      const badge =
        el.querySelector(".Messages-count, .css-ybodb, [class*='Badge'], [class*='count']") ||
        [...el.querySelectorAll("span, em, i")].find((n) => isDigitBadgeText(n.textContent));
      const val = badge ? String(badge.textContent || "").trim() : "";
      if (!val || !isDigitBadgeText(val)) return;
      if (/消息|通知|notification/i.test(aria) || /\/notifications/.test(href)) noti = val;
      if (/私信|message|inbox/i.test(aria) || /\/messages|\/inbox/.test(href)) msg = val;
    });
    // 顶栏有数字时先合成一个总数；最终以 /api/v4/me 为准
    if (noti || msg) {
      const a = parseInt(String(noti).replace(/\D/g, ""), 10) || 0;
      const b = parseInt(String(msg).replace(/\D/g, ""), 10) || 0;
      if (!inboxState.counts.reply && !inboxState.counts.msg && !inboxState.counts.like) {
        setNavBadge("noti", fmtInboxCount(a + b));
      }
    }
    // 默认不再每次顶栏扫描都打 /me；启动/侧栏初始化可显式传 true
    if (fetchMe === true) fetchInboxCounts().catch(() => {});
  }

  function isApiOnlyZhihuUrl(href) {
    const s = String(href || "");
    return /zhihu\.com\/api\//i.test(s) || /^https?:\/\/api\.zhihu\.com\//i.test(s);
  }

  function absoluteZhihuUrl(href) {
    if (!href) return "";
    let s = String(href).trim();
    if (!s) return "";
    // 评论 API 不能当网页打开 → 转成可跳转的评论锚点页（由后续 resolve 再精确定位）
    const apiCmt = s.match(/\/(?:api\/v4\/)?comments?\/(\d+)/i) || s.match(/comment_v5\/(?:comment\/)?(\d+)/i);
    if (apiCmt && isApiOnlyZhihuUrl(s)) {
      return `https://www.zhihu.com/comment/${apiCmt[1]}`;
    }
    if (isApiOnlyZhihuUrl(s)) return "";
    if (/^https?:\/\//i.test(s)) return s.replace(/^http:/i, "https:");
    if (s.startsWith("//")) return "https:" + s;
    if (s.startsWith("/")) return "https://www.zhihu.com" + s;
    if (/^zhihu:\/\//i.test(s)) {
      // 粗略映射常见 deep link
      const mAns = s.match(/answer\/(\d+)/i);
      const mQ = s.match(/question\/(\d+)/i);
      const mC = s.match(/comment\/list\/answer\/(\d+)/i);
      const mCmt = s.match(/comments?\/(\d+)/i);
      if (mC && mQ) {
        const base = `https://www.zhihu.com/question/${mQ[1]}/answer/${mC[1]}`;
        return mCmt ? `${base}?comment_id=${mCmt[1]}` : base;
      }
      if (mAns && mQ) {
        const base = `https://www.zhihu.com/question/${mQ[1]}/answer/${mAns[1]}`;
        return mCmt ? `${base}?comment_id=${mCmt[1]}` : base;
      }
      if (mAns) return mCmt ? `https://www.zhihu.com/answer/${mAns[1]}?comment_id=${mCmt[1]}` : `https://www.zhihu.com/answer/${mAns[1]}`;
      if (mQ) return `https://www.zhihu.com/question/${mQ[1]}`;
      if (mCmt) return `https://www.zhihu.com/comment/${mCmt[1]}`;
      const mPeople = s.match(/people\/([^/?#]+)/i);
      if (mPeople) return `https://www.zhihu.com/people/${mPeople[1]}`;
      return "https://www.zhihu.com/notifications";
    }
    return s;
  }

  function pickInboxLink(item) {
    const c = item?.content || {};
    const t = item?.target || item?.target_source || {};
    const candidates = [
      c.target_link,
      c.link,
      c.url,
      t.target_link,
      t.link,
      t.url,
      item?.target_link,
      item?.url,
    ];
    for (const cand of candidates) {
      const u = absoluteZhihuUrl(cand);
      if (u && !isApiOnlyZhihuUrl(u)) return u;
    }
    // 尝试从对象字段拼回答页
    const answerId =
      t.answer_id ||
      t.id ||
      c.answer_id ||
      c.target?.id ||
      item?.answer_id ||
      (t.type === "answer" ? t.id : "") ||
      (item?.resource_type === "answer" ? item?.resource_id : "");
    const qid = t.question?.id || t.question_id || c.question_id || item?.question_id;
    const cid = item?.comment_id || item?.id || c.comment_id;
    if (qid && answerId && /^\d+$/.test(String(answerId))) {
      return `https://www.zhihu.com/question/${qid}/answer/${answerId}${cid ? `?comment_id=${cid}` : ""}`;
    }
    if (answerId && /^\d+$/.test(String(answerId)) && (t.type === "answer" || item?.resource_type === "answer")) {
      return `https://www.zhihu.com/answer/${answerId}${cid ? `?comment_id=${cid}` : ""}`;
    }
    const articleId = t.article_id || (t.type === "article" ? t.id : "") || item?.article_id;
    if (articleId && /^\d+$/.test(String(articleId))) {
      return `https://zhuanlan.zhihu.com/p/${articleId}${cid ? `?comment_id=${cid}` : ""}`;
    }
    if (cid && /^\d+$/.test(String(cid))) return `https://www.zhihu.com/comment/${cid}`;
    const token = item?.author?.member?.url_token || item?.author?.url_token || c.author?.url_token;
    if (token) return `https://www.zhihu.com/people/${token}`;
    return "https://www.zhihu.com/notifications";
  }

  async function resolveCommentWebUrl(commentId) {
    const id = String(commentId || "").replace(/\D/g, "");
    if (!id) return "";
    const endpoints = [
      `https://www.zhihu.com/api/v4/comment_v5/comment/${id}`,
      `https://api.zhihu.com/comment_v5/comment/${id}`,
      `https://www.zhihu.com/api/v4/comments/${id}`,
    ];
    for (const url of endpoints) {
      try {
        const j = await apiFetch(url);
        if (!j || typeof j !== "object") continue;
        const answerId =
          j.answer_id || j.answer?.id || j.object?.id || (j.resource_type === "answer" ? j.resource_id : "");
        const qid = j.question_id || j.question?.id || j.answer?.question?.id || j.object?.question?.id;
        const articleId =
          j.article_id || j.article?.id || (j.resource_type === "article" ? j.resource_id : "");
        if (articleId) return `https://zhuanlan.zhihu.com/p/${articleId}?comment_id=${id}`;
        if (qid && answerId) return `https://www.zhihu.com/question/${qid}/answer/${answerId}?comment_id=${id}`;
        if (answerId) return `https://www.zhihu.com/answer/${answerId}?comment_id=${id}`;
      } catch (_) {}
    }
    return `https://www.zhihu.com/comment/${id}`;
  }

  function normalizeInboxItems(tab, json) {
    const rows = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
    const out = [];
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") continue;
      if (tab === "msg") {
        const p = raw.participant || raw.participant_ids || raw.peer || raw.other || raw.member || {};
        const name = p.name || raw.name || raw.title || cText(raw.content) || "私信会话";
        const preview =
          raw.content?.preview ||
          raw.snippet ||
          raw.last_message?.content ||
          raw.message?.content ||
          raw.content?.text ||
          raw.text ||
          "";
        const id = raw.id || raw.hash_id || p.url_token || p.id || "";
        const href = absoluteZhihuUrl(
          raw.url ||
            raw.target_link ||
            (id ? `https://www.zhihu.com/messages/${id}` : "https://www.zhihu.com/messages")
        );
        out.push({
          title: String(name).trim() || "私信",
          sub: String(preview || "").replace(/\s+/g, " ").trim(),
          meta: raw.updated_time || raw.created_time || raw.created || "",
          href,
          unread: !!(raw.unread_count || raw.is_unread || raw.unread),
        });
        continue;
      }
      const content = raw.content || {};
      const actors = content.actors || raw.operators || [];
      const actorName = actors[0]?.name || raw.head?.author?.name || "";
      const title =
        content.title ||
        [actorName, content.verb || content.action_name || ""].filter(Boolean).join(" ") ||
        content.sub_title ||
        raw.detail_title ||
        "通知";
      const sub =
        content.text ||
        content.excerpt ||
        content.headline ||
        raw.target_source?.text ||
        raw.target?.title ||
        content.target?.title ||
        "";
      out.push({
        title: String(title).replace(/\s+/g, " ").trim(),
        sub: String(sub || "")
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim(),
        meta: raw.created || raw.created_time || raw.create_time || raw.updated_time || "",
        href: pickInboxLink(raw),
        unread: raw.is_read === false || raw.is_unread === true,
      });
    }
    return out;
  }

  function cText(v) {
    if (v == null) return "";
    if (typeof v === "string") return v;
    if (typeof v === "object") return v.text || v.preview || v.title || "";
    return String(v);
  }

  function fmtInboxTime(v) {
    const n = Number(v);
    if (!n) return "";
    const ms = n > 1e12 ? n : n * 1000;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (x) => String(x).padStart(2, "0");
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function apiFetchFirst(urls) {
    let lastErr = null;
    for (const url of urls) {
      try {
        const json = await apiFetch(url);
        if (json && (Array.isArray(json.data) || Array.isArray(json) || json.msg || json.paging)) {
          return { url, json };
        }
        if (json) return { url, json };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error("全部接口失败");
  }

  function sleepMs(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function clearInboxParkedStyles() {
    document.querySelectorAll(".zh-dg-inbox-parked").forEach((el) => {
      el.classList.remove("zh-dg-inbox-parked");
      ["position", "left", "top", "width", "height", "z-index", "max-width", "max-height", "margin", "transform"].forEach(
        (k) => {
          try {
            el.style.removeProperty(k);
          } catch (_) {}
        }
      );
    });
    document.getElementById("zh-dg-inbox-list")?.classList.remove("is-native-dock");
    document.body.classList.remove("zh-dg-inbox-dock");
  }

  function findOpenNativeInboxShell(kind) {
    const nodes = [
      ...document.querySelectorAll(
        ".Popover-content, [class*='Popover-content'], .PushNotifications, [class*='PushNotifications'], [class*='Messages-content'], [class*='Messages'], [class*='NotificationList']"
      ),
    ];
    let best = null;
    let bestArea = 0;
    for (const el of nodes) {
      if (el.closest?.("#zh-dg-side, #zh-dg-layout, #zh-dg-scraper")) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 180 || r.height < 80) continue;
      const text = (el.textContent || "").replace(/\s+/g, " ");
      const cls = String(el.className || "");
      const isMsg =
        /Messages|Inbox|私信/.test(cls) || (/私信|发消息/.test(text) && r.height > 120);
      const isNoti =
        /PushNotification|NotificationList|Notification/.test(cls) ||
        /赞同|喜欢|评论|回复|通知/.test(text);
      if (kind === "msg" && !isMsg && !/messages|inbox/i.test(cls)) continue;
      if (kind === "noti" && !isNoti) continue;
      if (kind === "any" && !isMsg && !isNoti) continue;
      const area = r.width * r.height;
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    }
    if (!best) return null;
    return best.closest?.(".Popover-content, [class*='Popover-content']") || best;
  }

  function parkNativePanelToInbox(kind) {
    const host = document.getElementById("zh-dg-inbox-list");
    if (!host) return false;
    const shell = findOpenNativeInboxShell(kind || "any");
    if (!shell) return false;
    document.body.classList.add("zh-dg-inbox-dock");
    host.classList.add("is-native-dock");
    // 已停靠同一浮层时只刷新几何，避免反复清空宿主造成闪烁
    if (!shell.classList.contains("zh-dg-inbox-parked") || host.childElementCount) {
      host.innerHTML = "";
    }
    const rect = host.getBoundingClientRect();
    shell.classList.add("zh-dg-inbox-parked");
    shell.style.setProperty("position", "fixed", "important");
    shell.style.setProperty("left", `${Math.round(rect.left)}px`, "important");
    shell.style.setProperty("top", `${Math.round(rect.top)}px`, "important");
    shell.style.setProperty("width", `${Math.round(rect.width)}px`, "important");
    shell.style.setProperty("height", `${Math.round(Math.max(rect.height, 260))}px`, "important");
    shell.style.setProperty("z-index", "10060", "important");
    shell.style.setProperty("max-width", "none", "important");
    shell.style.setProperty("max-height", "none", "important");
    shell.style.setProperty("margin", "0", "important");
    shell.style.setProperty("transform", "none", "important");
    inboxState.nativeKind = kind === "msg" ? "msg" : kind === "noti" ? "noti" : inboxState.nativeKind;
    return true;
  }

  function findNativeNotiTab(tab) {
    const roots = [
      ...document.querySelectorAll(
        ".PushNotifications, [class*='PushNotifications'], .Popover-content, [class*='Popover-content'], [class*='NotificationList'], [class*='Notifications']"
      ),
    ];
    const re =
      tab === "like"
        ? /赞同|喜欢|感谢|点赞|收藏/
        : tab === "reply"
          ? /评论|回复|提及|转发|@/
          : null;
    if (!re) return null;
    for (const root of roots) {
      if (root.closest?.("#zh-dg-side")) continue;
      const cands = [...root.querySelectorAll("button, a, [role='tab'], div, span")];
      const hit = cands.find((el) => {
        if (el.closest?.("#zh-dg-side")) return false;
        const t = (
          (el.getAttribute("aria-label") || "") +
          " " +
          (el.getAttribute("title") || "") +
          " " +
          (el.textContent || "")
        )
          .replace(/\s+/g, " ")
          .trim();
        if (!t || t.length > 24) return false;
        if (!re.test(t)) return false;
        // 避免点到列表正文
        const r = el.getBoundingClientRect();
        return r.width > 24 && r.width < 220 && r.height > 16 && r.height < 64;
      });
      if (hit) return hit.closest("button, a, [role='tab']") || hit;
    }
    return null;
  }

  async function markCategoryReadViaApi(tab) {
    if (tab === "msg") return false;
    // 移动端分类：like=赞同喜欢，comment=评论转发@（zhihu-plus-plus）
    const entry = tab === "like" ? "like" : "comment";
    const now = Date.now();
    // 同分类 20s 内不重复打已读（原站点标签点击通常已够用）
    if (now - (inboxState.markReadAt[entry] || 0) < 20000) return true;
    const xsrf = getXsrf();
    const headers = {
      Accept: "application/json, text/plain, */*",
      "Content-Type": "application/json",
      "X-Requested-With": "fetch",
    };
    if (xsrf) {
      headers["X-Xsrftoken"] = xsrf;
      headers["x-xsrftoken"] = xsrf;
    }
    const typeKey = tab === "like" ? "vote_thank" : "default";
    const remembered = inboxState.markReadUrl[entry];
    // 单请求串行：禁止多端点并行竞速（易触发真人验证）
    const attempts = [];
    if (remembered) {
      attempts.push({ url: remembered, body: remembered.includes("mark_read") ? { entry: typeKey } : null });
    }
    attempts.push(
      {
        url: `https://api.zhihu.com/notifications/v3/timeline/entry/${entry}/actions/readall`,
        body: null,
      },
      {
        url: "https://www.zhihu.com/api/v4/notifications/v2/mark_read",
        body: { entry: typeKey },
      }
    );
    const seen = new Set();
    const unique = attempts.filter((a) => {
      const k = a.url + JSON.stringify(a.body);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    for (const a of unique) {
      try {
        const opts = { method: "POST", headers: { ...headers } };
        opts.body = a.body != null ? JSON.stringify(a.body) : "{}";
        await apiFetch(a.url, opts);
        inboxState.markReadUrl[entry] = a.url;
        inboxState.markReadAt[entry] = Date.now();
        return true;
      } catch (_) {}
    }
    return false;
  }

  async function markCategoryReadAndRefresh(tab) {
    if (tab === "msg") {
      clearLocalCategoryCount("msg");
      setTimeout(() => fetchInboxCounts().catch(() => {}), 1200);
      return;
    }
    // 乐观清角标立刻生效；只打一次已读，不再失败重炸 + 双次 /me
    clearLocalCategoryCount(tab);
    try {
      await markCategoryReadViaApi(tab);
    } catch (_) {}
    setTimeout(() => fetchInboxCounts().catch(() => {}), 1500);
  }

  function clickNativeNotiSubTab(tab) {
    const nativeTab = findNativeNotiTab(tab);
    if (!nativeTab) return false;
    try {
      nativeTab.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
    } catch (_) {
      try {
        nativeTab.click();
      } catch (__) {
        return false;
      }
    }
    return true;
  }

  async function waitForNativeShell(kind, timeoutMs, intervalMs) {
    const limit = Math.max(80, Number(timeoutMs) || 600);
    const step = Math.max(16, Number(intervalMs) || 40);
    const start = Date.now();
    let shell = findOpenNativeInboxShell(kind);
    while (!shell && Date.now() - start < limit) {
      await sleepMs(step);
      shell = findOpenNativeInboxShell(kind);
    }
    return shell;
  }

  function scheduleInboxParkRetries(kind) {
    const k = kind === "msg" ? "msg" : "noti";
    const canPark = () =>
      inboxState.open && (inboxState.nativeKind == null || inboxState.nativeKind === k);
    setTimeout(() => {
      if (!canPark()) return;
      if (parkNativePanelToInbox(k)) inboxState.nativeKind = k;
    }, 180);
    setTimeout(() => {
      if (!canPark()) return;
      if (parkNativePanelToInbox(k)) inboxState.nativeKind = k;
    }, 480);
    // 角标刷新交给 markCategoryReadAndRefresh / 节流后的 /me，这里不再额外打一枪
  }

  async function ensureNativeShellOpen(kind, gen) {
    const open = findOpenNativeInboxShell(kind);
    if (open) return open;
    const other = kind === "msg" ? "noti" : "msg";
    if (findOpenNativeInboxShell(other)) {
      clickNativeHeader(other);
      await sleepMs(40);
      if (gen !== inboxState.activateGen) return null;
    }
    clickNativeHeader(kind);
    return waitForNativeShell(kind, 640, 40);
  }

  async function activateNativeInboxTab(tab) {
    const gen = ++inboxState.activateGen;
    const wantKind = tab === "msg" ? "msg" : "noti";
    const list = document.getElementById("zh-dg-inbox-list");
    document.body.classList.add("zh-dg-inbox-dock");

    // 快路径：通知浮层已开时，reply↔like 只点原站子标签，不再关开浮层
    if (wantKind === "noti") {
      const existing = findOpenNativeInboxShell("noti");
      if (existing) {
        inboxState.nativeKind = "noti";
        parkNativePanelToInbox("noti");
        clickNativeNotiSubTab(tab);
        markCategoryReadAndRefresh(tab).catch(() => {});
        scheduleInboxParkRetries("noti");
        return;
      }
    } else if (findOpenNativeInboxShell("msg")) {
      inboxState.nativeKind = "msg";
      parkNativePanelToInbox("msg");
      clearLocalCategoryCount("msg");
      scheduleInboxParkRetries("msg");
      setTimeout(() => fetchInboxCounts().catch(() => {}), 1500);
      return;
    }

    // 跨浮层（消息↔私信）才清停靠并重开
    if (inboxState.nativeKind && inboxState.nativeKind !== wantKind) {
      clearInboxParkedStyles();
      document.body.classList.add("zh-dg-inbox-dock");
    }
    inboxState.nativeKind = null;
    if (list) list.innerHTML = `<div class="zh-dg-inbox-empty">正在打开原站消息…</div>`;

    const shell = await ensureNativeShellOpen(wantKind, gen);
    if (gen !== inboxState.activateGen) return;

    if (wantKind === "noti") {
      if (shell) {
        clickNativeNotiSubTab(tab);
        await sleepMs(48);
        if (gen !== inboxState.activateGen) return;
      }
      const parked = parkNativePanelToInbox("noti");
      if (parked) inboxState.nativeKind = "noti";
      // 已读走后台，不挡停靠后的体感
      markCategoryReadAndRefresh(tab).catch(() => {});
    } else {
      const parked = parkNativePanelToInbox("msg");
      if (parked) inboxState.nativeKind = "msg";
      clearLocalCategoryCount("msg");
      setTimeout(() => fetchInboxCounts().catch(() => {}), 1500);
    }

    scheduleInboxParkRetries(wantKind);

    // 短等待兜底：浮层仍未出现才走自定义列表（不再固定睡 700ms）
    if (!findOpenNativeInboxShell(wantKind)) {
      await waitForNativeShell(wantKind, 280, 40);
      if (gen !== inboxState.activateGen) return;
      if (parkNativePanelToInbox(wantKind)) {
        inboxState.nativeKind = wantKind;
      } else if (gen === inboxState.activateGen) {
        inboxState.nativeKind = null;
        await loadInboxTabFallback(tab);
      }
    }
  }

  async function loadInboxTabFallback(tab) {
    const list = document.getElementById("zh-dg-inbox-list");
    if (!list) return;
    list.classList.remove("is-native-dock");
    list.innerHTML = `<div class="zh-dg-inbox-empty">加载中…</div>`;
    inboxState.loading = true;
    try {
      let urls = [];
      if (tab === "reply") {
        urls = [
          "https://www.zhihu.com/api/v4/notifications/v2/recent?limit=20&include=data%5B*%5D.content%2Cexcerpt%2Cheadline",
          "https://api.zhihu.com/notifications/v3/timeline/entry/comment?limit=20",
        ];
      } else if (tab === "like") {
        urls = [
          "https://api.zhihu.com/notifications/v3/timeline/entry/like?limit=20",
          "https://www.zhihu.com/api/v3/notifications?type=vote_thank&limit=20",
        ];
      } else {
        urls = [
          "https://www.zhihu.com/api/v4/inbox?limit=20",
          "https://api.zhihu.com/messages?limit=20",
        ];
      }
      const { json } = await apiFetchFirst(urls);
      let items = normalizeInboxItems(tab, json);
      if (tab === "like" && items.length) {
        const filtered = items.filter((it) => /赞同|喜欢|感谢|收藏|认可/.test(it.title + it.sub));
        if (filtered.length) items = filtered;
      }
      if (tab === "reply" && items.length) {
        const filtered = items.filter((it) => !/赞同了|喜欢了|感谢了/.test(it.title));
        if (filtered.length) items = filtered;
      }
      inboxState.cache[tab] = items;
      renderInboxList(tab, items);
      await markCategoryReadAndRefresh(tab);
    } catch (e) {
      const more = tab === "msg" ? "https://www.zhihu.com/messages" : "https://www.zhihu.com/notifications";
      list.innerHTML = `<div class="zh-dg-inbox-err">加载失败：${esc(String(e && e.message || e))}<br/><a href="${more}" target="_blank" rel="noopener">打开原站页面</a></div>`;
    } finally {
      inboxState.loading = false;
    }
  }

  async function loadInboxTab(tab, force) {
    const list = document.getElementById("zh-dg-inbox-list");
    if (!list) return;
    inboxState.tab = tab;
    inboxState.loading = true;
    try {
      await activateNativeInboxTab(tab);
    } finally {
      inboxState.loading = false;
    }
  }

  function renderInboxList(tab, items) {
    const list = document.getElementById("zh-dg-inbox-list");
    if (!list) return;
    list.classList.remove("is-native-dock");
    if (!items || !items.length) {
      const more =
        tab === "msg" ? "https://www.zhihu.com/messages" : "https://www.zhihu.com/notifications";
      list.innerHTML = `<div class="zh-dg-inbox-empty">暂无内容<br/><a href="${more}" target="_blank" rel="noopener" style="color:#d7c4b0">去原站看看</a></div>`;
      return;
    }
    list.innerHTML = items
      .map((it) => {
        const meta = fmtInboxTime(it.meta);
        return `<a class="zh-dg-inbox-item${it.unread ? " is-unread" : ""}" href="${esc(it.href)}" target="_blank" rel="noopener">
          <div class="t">${esc(it.title)}</div>
          ${it.sub ? `<div class="s">${esc(it.sub)}</div>` : ""}
          ${meta ? `<div class="m">${esc(meta)}</div>` : ""}
        </a>`;
      })
      .join("");
  }

  function commentIdFromHref(href) {
    const s = String(href || "");
    const m =
      s.match(/[?&#]comment_id=(\d+)/i) ||
      s.match(/\/comment\/(\d+)(?:\/|$|\?)/i) ||
      s.match(/\/api\/v4\/comments\/(\d+)/i) ||
      s.match(/comment_v5\/(?:comment\/)?(\d+)/i);
    return m ? m[1] : "";
  }

  function needsCommentResolve(href) {
    const s = String(href || "");
    if (!s) return false;
    if (isApiOnlyZhihuUrl(s)) return true;
    // 短链 /comment/id 需解析到回答/文章页，否则常无法准确进入
    if (/zhihu\.com\/comment\/\d+/i.test(s) && !/\/answer\/|zhuanlan\.zhihu\.com\/p\//i.test(s)) return true;
    return false;
  }

  async function openResolvedZhihuHref(href, openInNewTab) {
    let next = absoluteZhihuUrl(href) || String(href || "");
    const cid = commentIdFromHref(next) || commentIdFromHref(href);
    if (cid && needsCommentResolve(next)) {
      try {
        const resolved = await resolveCommentWebUrl(cid);
        if (resolved) next = resolved;
      } catch (_) {}
    }
    if (!next) next = "https://www.zhihu.com/notifications";
    if (openInNewTab) window.open(next, "_blank", "noopener");
    else location.href = next;
    return next;
  }

  function bindInboxLinkFix() {
    if (bindInboxLinkFix._on) return;
    bindInboxLinkFix._on = true;
    document.addEventListener(
      "click",
      (ev) => {
        if (ev.defaultPrevented) return;
        if (ev.button != null && ev.button !== 0) return;
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        const a = ev.target?.closest?.("a[href]");
        if (!a) return;
        // 侧栏消息列表 / 停靠的原站通知面板
        const inInbox =
          a.classList.contains("zh-dg-inbox-item") ||
          a.closest?.("#zh-dg-inbox, .zh-dg-inbox-parked, [class*='PushNotifications'], [class*='NotificationList']");
        if (!inInbox) return;
        const href = a.getAttribute("href") || a.href || "";
        if (!needsCommentResolve(href) && !isApiOnlyZhihuUrl(href)) return;
        ev.preventDefault();
        ev.stopPropagation();
        openResolvedZhihuHref(href, true).catch(() => {
          window.open(absoluteZhihuUrl(href) || "https://www.zhihu.com/notifications", "_blank", "noopener");
        });
      },
      true
    );
  }

  function openInboxPanel(tab) {
    const pad = document.getElementById("zh-dg-navpad");
    const box = document.getElementById("zh-dg-inbox");
    if (!pad || !box) return;
    bindInboxLinkFix();
    inboxState.open = true;
    inboxState.tab = tab || inboxState.tab || "reply";
    pad.classList.add("is-inbox");
    box.hidden = false;
    pad.querySelectorAll("[data-inbox-tab]").forEach((btn) => {
      btn.classList.toggle("is-on", btn.getAttribute("data-inbox-tab") === inboxState.tab);
    });
    document.getElementById("zh-dg-searchpop")?.classList.remove("is-open");
    fetchInboxCounts().catch(() => {});
    if (!inboxState._parkTimer) {
      inboxState._parkTimer = setInterval(() => {
        if (!inboxState.open) return;
        const kind = inboxState.tab === "msg" ? "msg" : "noti";
        if (parkNativePanelToInbox(kind)) inboxState.nativeKind = kind;
      }, 500);
    }
    loadInboxTab(inboxState.tab, true);
  }

  function closeInboxPanel() {
    const pad = document.getElementById("zh-dg-navpad");
    const box = document.getElementById("zh-dg-inbox");
    inboxState.activateGen += 1;
    // 关闭对应原站浮层
    if (findOpenNativeInboxShell("noti")) clickNativeHeader("noti");
    if (findOpenNativeInboxShell("msg")) clickNativeHeader("msg");
    clearInboxParkedStyles();
    inboxState.nativeKind = null;
    if (inboxState._parkTimer) {
      clearInterval(inboxState._parkTimer);
      inboxState._parkTimer = null;
    }
    if (pad) pad.classList.remove("is-inbox");
    if (box) box.hidden = true;
    inboxState.open = false;
    setTimeout(() => fetchInboxCounts().catch(() => {}), 600);
  }

  function clickNativeHeader(kind) {
    const header =
      document.querySelector(".AppHeader") ||
      document.querySelector("header[role=banner]") ||
      document.querySelector("header");
    if (!header) return false;
    const nodes = [...header.querySelectorAll("a, button, [role='button']")];
    const hit = nodes.find((el) => {
      const info = classifyHeaderEntry(el);
      if (kind === "noti") return info?.kind === "notifications";
      if (kind === "msg") return info?.kind === "messages";
      if (kind === "me") {
        return (
          el.matches?.("button:has(img.Avatar), a:has(img.Avatar), .AppHeader-profileEntry") ||
          !!el.querySelector?.("img.Avatar")
        );
      }
      if (kind === "add") {
        const aria = el.getAttribute("aria-label") || "";
        return /提问|写文章|发想法/.test(aria) || el.classList.contains("AskButton");
      }
      return false;
    });
    if (!hit) return false;
    // 顶栏被藏起：临时允许点击以唤起原站浮层
    try {
      hit.style.setProperty("pointer-events", "auto", "important");
      hit.click();
    } catch (_) {
      return false;
    }
    return true;
  }

  function bindSideNav() {
    const grid = document.getElementById("zh-dg-navgrid");
    const pad = document.getElementById("zh-dg-navpad");
    if (!grid || grid.dataset.bound === "1") return;
    grid.dataset.bound = "1";
    bindInboxLinkFix();
    const pop = document.getElementById("zh-dg-searchpop");
    const input = document.getElementById("zh-dg-search-input");

    grid.addEventListener("click", (ev) => {
      const btn = ev.target.closest?.("[data-nav]");
      if (!btn || !grid.contains(btn)) return;
      const nav = btn.getAttribute("data-nav");
      if (nav === "search") {
        ev.preventDefault();
        closeInboxPanel();
        const open = !pop?.classList.contains("is-open");
        pop?.classList.toggle("is-open", open);
        if (open) setTimeout(() => input?.focus(), 30);
        return;
      }
      if (nav === "add") {
        ev.preventDefault();
        if (!clickNativeHeader("add")) location.href = "https://www.zhihu.com/question/waiting";
        return;
      }
      if (nav === "noti") {
        ev.preventDefault();
        ev.stopPropagation();
        openInboxPanel("reply");
        return;
      }
      if (nav === "hotjump") {
        ev.preventDefault();
        closeInboxPanel();
        document.getElementById("zh-dg-hotlist")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      if (nav === "me") {
        ev.preventDefault();
        if (!clickNativeHeader("me")) location.href = "https://www.zhihu.com/people";
        return;
      }
      if (nav === "cols") {
        ev.preventDefault();
        const cur = getPreferredCols() || colCount || calcColCount();
        const next = cur >= COL_MAX ? COL_MIN : cur + 1;
        applyColCount(next, false);
        updateColNumBadge();
        return;
      }
      if (nav === "follow" || nav === "recommend") {
        // 交由原链接跳转；路由监听会重置网格
        pop?.classList.remove("is-open");
        closeInboxPanel();
      }
    });

    pad?.addEventListener("click", (ev) => {
      const back = ev.target.closest?.("[data-inbox-back]");
      if (back) {
        ev.preventDefault();
        closeInboxPanel();
        return;
      }
      const tabBtn = ev.target.closest?.("[data-inbox-tab]");
      if (tabBtn) {
        ev.preventDefault();
        const tab = tabBtn.getAttribute("data-inbox-tab") || "reply";
        inboxState.tab = tab;
        pad.querySelectorAll("[data-inbox-tab]").forEach((b) => {
          b.classList.toggle("is-on", b === tabBtn);
        });
        loadInboxTab(tab, false);
      }
    });

    const colsBtn = grid.querySelector('[data-nav="cols"]');
    colsBtn?.addEventListener(
      "wheel",
      (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const cur = getPreferredCols() || colCount || calcColCount();
        const next = clampCols(cur + (ev.deltaY > 0 ? -1 : 1));
        if (next == null || next === cur) return;
        applyColCount(next, false);
        updateColNumBadge();
      },
      { passive: false }
    );

    input?.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter") return;
      const q = String(input.value || "").trim();
      if (!q) return;
      location.href = `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(q)}`;
    });

    document.addEventListener(
      "click",
      (ev) => {
        if (!pop?.classList.contains("is-open")) return;
        if (ev.target.closest?.("#zh-dg-searchpop, [data-nav='search']")) return;
        pop.classList.remove("is-open");
      },
      true
    );

    if (!bindSideNav._countTimer) {
      bindSideNav._countTimer = setInterval(() => {
        if (!isHome() || !document.body?.classList.contains("zh-dg-v2")) return;
        fetchInboxCounts().catch(() => {});
      }, 90000);
      fetchInboxCounts().catch(() => {});
    }
  }

  function ensureSidePanel() {
    const all = [...document.querySelectorAll("#zh-dg-side")];
    let side = all[0] || null;
    all.slice(1).forEach((el) => el.remove());
    const layout = ensureLayout();
    if (!side) {
      side = document.createElement("aside");
      side.id = "zh-dg-side";
      side.innerHTML = sidePanelHTML();
      layout.appendChild(side);
      loadHotList();
    } else if (side.parentElement !== layout) {
      layout.appendChild(side);
    }
    if (!side.querySelector("#zh-dg-navgrid") || !side.querySelector("#zh-dg-hotlist") || !side.querySelector("#zh-dg-inbox")) {
      side.innerHTML = sidePanelHTML();
      loadHotList();
    }
    bindSideNav();
    updateColNumBadge();
    syncNativeBadgesToNav(false);
    fetchInboxCounts(true).catch(() => {});
    placeSideBelowHeader();
    return side;
  }

  function ensureShell() {
    document.getElementById("zh-dg-actions")?.remove();
    document.getElementById("zh-dg-guess")?.remove();
    // 顶栏仍保留在 DOM 供角标/浮层代理，但视觉已隐藏
    hideHeaderLogo();
    hideZhidaEntry();
    hideUnwantedNavTabs();
    hideMessageBadge();
    ensureHeaderShortcuts();

    if (document.getElementById("zh-dg-shell")) {
      document.body.classList.add("zh-dg-v2");
      document.getElementById("zh-dg-loading")?.remove();
      ensureLayout();
      ensureSidePanel();
      const hot = document.getElementById("zh-dg-hotlist");
      if (hot && !hot.querySelector(".zh-dg-hotitem")) loadHotList();
      ensureScraper();
      placeSideBelowHeader();
      layoutCols();
      syncNativeBadgesToNav();
      return;
    }
    document.body.classList.add("zh-dg-v2");

    const layout = document.createElement("div");
    layout.id = "zh-dg-layout";
    const shell = document.createElement("div");
    shell.id = "zh-dg-shell";
    shell.innerHTML = `<div id="zh-dg-main">
      <div id="zh-dg-status" hidden></div>
      <div id="zh-dg-grid" class="is-booting"></div>
      <div id="zh-dg-sentinel"></div>
    </div>`;
    layout.appendChild(shell);

    const host = document.querySelector(".App-main") || document.body;
    host.prepend(layout);
    ensureSidePanel();
    ensureScraper();
    bindCardEvents(shell);
    requestAnimationFrame(() => {
      placeSideBelowHeader();
      layoutCols();
      syncNativeBadgesToNav();
    });
  }

  function parseHotItem(entry, idx) {
    const t = entry?.target || entry || {};
    const title =
      t.title_area?.text ||
      t.title ||
      t.question?.title ||
      entry?.title ||
      "";
    if (!title) return null;
    let href = toWebUrl(t.link?.url || t.url || t.question?.url || "", "question", t.id);
    if (!href && t.id) href = `https://www.zhihu.com/question/${t.id}`;
    const heat =
      entry?.detail_text ||
      t.metrics_area?.text ||
      t.hot_text ||
      "";
    return {
      rank: idx + 1,
      title: String(title).trim(),
      href: href || "https://www.zhihu.com/hot",
      heat: String(heat || "").trim(),
    };
  }

  async function loadHotList() {
    const box = document.getElementById("zh-dg-hotlist");
    if (!box) return;
    try {
      const urls = [
        "https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=10&desktop=true",
        "https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=10",
      ];
      let list = [];
      let lastErr = "";
      for (const url of urls) {
        try {
          const j = await apiFetch(url);
          list = (j.data || []).map(parseHotItem).filter(Boolean);
          if (list.length) break;
        } catch (e) {
          lastErr = String(e && e.message || e);
        }
      }
      if (!list.length) {
        box.innerHTML = `<div class="zh-dg-hotempty">热榜加载失败${lastErr ? "：" + esc(lastErr) : ""}</div>`;
        return;
      }
      box.innerHTML = list
        .map((it) => {
          const heat = String(it.heat || "")
            .replace(/\s*热度\s*$/, "")
            .trim();
          return `<a class="zh-dg-hotitem" href="${esc(it.href)}" target="_blank" rel="noopener" title="${esc(it.title)}">
            <span class="rank">${it.rank}</span>
            <span class="ht">${esc(it.title)}</span>
            <span class="hm">${esc(heat || "")}</span>
          </a>`;
        })
        .join("");
    } catch (e) {
      box.innerHTML = `<div class="zh-dg-hotempty">热榜加载失败：${esc(String(e && e.message || e))}</div>`;
    }
  }

  async function loadFullContent(item) {
    if (item.contentHtml) return item.contentHtml;
    if (!item.id) return `<p>${esc(item.excerpt || "暂无正文")}</p>`;
    try {
      if (item.kind === "answer") {
        const j = await apiFetch(
          `https://www.zhihu.com/api/v4/answers/${item.id}?include=content,voteup_count,comment_count`
        );
        item.contentHtml = j.content || "";
        if (j.voteup_count != null) item.votes = j.voteup_count;
        if (j.comment_count != null) item.comments = j.comment_count;
      } else if (item.kind === "article") {
        const j = await apiFetch(
          `https://www.zhihu.com/api/v4/articles/${item.id}?include=content,voteup_count,comment_count`
        );
        item.contentHtml = j.content || "";
        if (j.voteup_count != null) item.votes = j.voteup_count;
        if (j.comment_count != null) item.comments = j.comment_count;
      } else {
        item.contentHtml = `<p>${esc(item.excerpt || "此类内容请点标题打开原页")}</p>`;
      }
    } catch (e) {
      item.contentHtml = `<p>${esc(item.excerpt || "正文加载失败，请点标题打开")}</p><p class="zh-dg-cloading">${esc(String(e && e.message || e))}</p>`;
    }
    return item.contentHtml;
  }

  function kindToCommentResource(kind) {
    if (kind === "article") return "articles";
    if (kind === "zvideo") return "zvideos";
    if (kind === "answer") return "answers";
    return "answers";
  }

  function commentCandidateUrls(item) {
    const id = item.id;
    const kind = item.kind || "answer";
    const v5 = (res) =>
      `https://www.zhihu.com/api/v4/comment_v5/${res}/${id}/root_comment?order_by=score&limit=20&offset=`;
    const v4 = (res) =>
      `https://www.zhihu.com/api/v4/${res}/${id}/root_comments?order=normal&limit=20&offset=0&status=open`;
    if (kind === "article") return [{ url: v5("articles"), res: "articles" }, { url: v4("articles"), res: "articles" }];
    if (kind === "zvideo") return [{ url: v5("zvideos"), res: "zvideos" }, { url: v4("zvideos"), res: "zvideos" }];
    if (kind === "answer") return [{ url: v5("answers"), res: "answers" }, { url: v4("answers"), res: "answers" }];
    return [
      { url: v5("answers"), res: "answers" },
      { url: v5("zvideos"), res: "zvideos" },
      { url: v5("articles"), res: "articles" },
      { url: v4("answers"), res: "answers" },
    ];
  }

  function parseCommentRow(c) {
    const author =
      c.author?.name ||
      c.author?.member?.name ||
      c.author?.user?.name ||
      "用户";
    const content = strip(c.content || c.comment_content || c.text || "");
    const children = Array.isArray(c.child_comments) ? c.child_comments.map(parseCommentRow) : [];
    return {
      id: String(c.id || ""),
      author,
      content,
      like: c.like_count || c.vote_count || 0,
      childCount: c.child_comment_count || children.length || 0,
      childNext: c.child_comment_next_offset || "",
      children,
      repliesOpen: children.length > 0,
    };
  }

  function ensureCommentState(item) {
    if (!item.cmt) {
      item.cmt = {
        resource: kindToCommentResource(item.kind),
        next: null,
        ended: false,
        loading: false,
        rows: [],
        replyTo: null,
        inited: false,
      };
    }
    return item.cmt;
  }

  async function fetchCommentPage(item, url) {
    const j = await apiFetch(url);
    const list = Array.isArray(j?.data) ? j.data.map(parseCommentRow) : [];
    return {
      list,
      next: j?.paging?.next || null,
      ended: !!(j?.paging?.is_end || !j?.paging?.next),
    };
  }

  async function initComments(item) {
    const st = ensureCommentState(item);
    if (st.inited && st.rows.length) return { ok: true };
    const cands = commentCandidateUrls(item);
    let lastErr = "";
    for (const c of cands) {
      try {
        const page = await fetchCommentPage(item, c.url);
        if (!page.list.length && !page.ended && !page.next) {
          lastErr = "接口返回空列表";
          continue;
        }
        st.resource = c.res;
        st.rows = page.list;
        st.next = page.next;
        st.ended = page.ended || (!page.next && page.list.length > 0);
        if (!page.list.length && !page.next) st.ended = true;
        st.inited = true;
        return { ok: true };
      } catch (e) {
        lastErr = String(e && e.message || e);
      }
    }
    return { ok: false, error: lastErr || "评论加载失败" };
  }

  async function loadMoreComments(item) {
    const st = ensureCommentState(item);
    if (st.loading || st.ended || !st.next) return;
    st.loading = true;
    try {
      const page = await fetchCommentPage(item, st.next);
      const seen = new Set(st.rows.map((r) => r.id));
      for (const row of page.list) {
        if (!seen.has(row.id)) st.rows.push(row);
      }
      st.next = page.next;
      st.ended = page.ended || !page.next;
    } finally {
      st.loading = false;
    }
  }

  async function loadChildComments(item, rootComment) {
    if (!rootComment?.id) return;
    const offset = rootComment.childNext || "";
    const url = `https://www.zhihu.com/api/v4/comment_v5/comment/${rootComment.id}/child_comment?order_by=ts&limit=20&offset=${encodeURIComponent(offset)}`;
    const j = await apiFetch(url);
    const list = Array.isArray(j?.data) ? j.data.map(parseCommentRow) : [];
    const seen = new Set(rootComment.children.map((c) => c.id));
    for (const row of list) {
      if (!seen.has(row.id)) rootComment.children.push(row);
    }
    rootComment.childNext = "";
    try {
      if (j?.paging?.next) {
        const u = new URL(j.paging.next);
        rootComment.childNext = u.searchParams.get("offset") || "";
      }
    } catch (_) {}
    if (j?.paging?.is_end || !j?.paging?.next) rootComment.childNext = "";
  }

  async function submitComment(item, content, replyToId) {
    const text = String(content || "").trim();
    if (!text) throw new Error("请输入评论内容");
    const res = ensureCommentState(item).resource || kindToCommentResource(item.kind);
    const bodies = [];
    if (replyToId) {
      bodies.push({ content: text, reply_comment_id: replyToId });
      bodies.push({ content: text, comment_id: replyToId });
      bodies.push({ content: `<p>${text}</p>`, reply_comment_id: replyToId });
    } else {
      bodies.push({ content: text });
      bodies.push({ content: `<p>${text}</p>` });
    }
    const urls = [
      `https://www.zhihu.com/api/v4/comment_v5/${res}/${item.id}/comment`,
      `https://www.zhihu.com/api/v4/${res}/${item.id}/comments`,
    ];
    let lastErr = "";
    for (const url of urls) {
      for (const body of bodies) {
        try {
          const j = await apiFetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          return j;
        } catch (e) {
          lastErr = String(e && e.message || e);
        }
      }
    }
    throw new Error(lastErr || "发送失败");
  }

  function renderCommentItem(c, depth = 0) {
    const canToggleReplies =
      depth === 0 &&
      ((c.childCount || 0) > 0 || (c.children?.length || 0) > 0 || !!c.childNext);
    const replies =
      depth === 0 && c.repliesOpen && c.children?.length
        ? `<div class="zh-dg-creplies">${c.children.map((ch) => renderCommentItem(ch, 1)).join("")}</div>`
        : "";
    let replyBtn = "";
    if (canToggleReplies) {
      const label = c.repliesOpen ? "收起回复" : "展开更多回复";
      replyBtn = `<button type="button" data-act="cmt-child" data-cid="${esc(c.id)}">${label}</button>`;
    }
    return `<div class="zh-dg-citem" data-cid="${esc(c.id)}">
      <div><span class="an">${esc(c.author)}</span><span class="ct">${esc(c.content)}</span></div>
      <div class="meta">
        <button type="button" data-act="cmt-reply" data-cid="${esc(c.id)}" data-author="${esc(c.author)}">回复</button>
        ${replyBtn}
      </div>
      ${replies}
    </div>`;
  }

  function renderCommentsPanel(item) {
    const st = ensureCommentState(item);
    const replyHint = st.replyTo
      ? `回复 @${st.replyTo.author}`
      : "写评论…";
    const listHtml = st.rows.length
      ? st.rows.map((c) => renderCommentItem(c)).join("")
      : `<div class="zh-dg-cempty">暂无评论，来抢沙发</div>`;
    const foot = st.ended
      ? `<div class="zh-dg-cend">已加载全部评论</div>`
      : `<div class="zh-dg-cloading" data-cmt-loading style="display:${st.loading ? "block" : "none"}">加载更多评论…</div>
         <div class="zh-dg-csentinel" data-cmt-sentinel></div>`;
    return `<div class="zh-dg-ccompose" data-ccompose>
      <textarea data-cmt-input placeholder="${esc(replyHint)}"></textarea>
      <div class="row">
        <span class="hint" data-cmt-hint>${st.replyTo ? esc("回复 @" + st.replyTo.author) : ""}</span>
        ${st.replyTo ? `<button type="button" class="cancel" data-act="cmt-cancel">取消回复</button>` : ""}
        <button type="button" class="send" data-act="cmt-send">发送</button>
      </div>
    </div>
    <div class="zh-dg-clist" data-clist>${listHtml}</div>
    ${foot}`;
  }

  function bindCommentScroll(card, item) {
    const box = card.querySelector("[data-comments]");
    const sen = box?.querySelector("[data-cmt-sentinel]");
    if (!box || !sen) return;
    if (box.__zhCmtIo) box.__zhCmtIo.disconnect();
    const io = new IntersectionObserver(
      async (ents) => {
        if (!ents.some((e) => e.isIntersecting)) return;
        const st = ensureCommentState(item);
        if (st.loading || st.ended || !st.next) return;
        const tip = box.querySelector("[data-cmt-loading]");
        if (tip) tip.style.display = "block";
        await loadMoreComments(item);
        const input = box.querySelector("[data-cmt-input]");
        const keep = input?.value || "";
        const reply = st.replyTo;
        box.innerHTML = renderCommentsPanel(item);
        const input2 = box.querySelector("[data-cmt-input]");
        if (input2) input2.value = keep;
        st.replyTo = reply;
        bindCommentScroll(card, item);
      },
      { root: box, rootMargin: "80px 0px", threshold: 0.01 }
    );
    io.observe(sen);
    box.__zhCmtIo = io;
  }

  async function openComments(card, item) {
    const box = card.querySelector("[data-comments]");
    box.innerHTML = `<div class="zh-dg-cloading">加载评论中…</div>`;
    const r = await initComments(item);
    if (!r.ok && !ensureCommentState(item).rows.length) {
      const tip =
        Number(item.comments) > 0
          ? `评论加载失败${r.error ? "：" + r.error : ""}（显示有 ${fmt(item.comments)} 条）`
          : "暂无评论";
      box.innerHTML = `<div class="zh-dg-cempty">${esc(tip)}</div>`;
      return;
    }
    box.innerHTML = renderCommentsPanel(item);
    bindCommentScroll(card, item);
    // 打开后预取几页，尽量一次看全
    let guard = 0;
    while (!ensureCommentState(item).ended && ensureCommentState(item).next && guard < 8) {
      await loadMoreComments(item);
      guard += 1;
      box.innerHTML = renderCommentsPanel(item);
      bindCommentScroll(card, item);
    }
  }

  function bindCardEvents(root) {
    root.addEventListener("click", async (ev) => {
      const actEl = ev.target.closest("[data-act]");
      const card = ev.target.closest(".zh-dg-card");
      if (!card) return;
      const key = card.getAttribute("data-key");
      const item = store.get(key);
      if (!item) return;

      // 标题保持默认新标签打开
      if (ev.target.closest("a.title")) return;

      // 统一图标栏：代理到原站按钮 / 卡片内评论
      const proxyBtn = ev.target.closest("[data-proxy]");
      if (proxyBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        const kind = proxyBtn.getAttribute("data-proxy");
        await proxyNativeAct(card, item, kind, proxyBtn);
        return;
      }

      // 评论区内交互不触发展开正文
      if (ev.target.closest("[data-comments]")) {
        ev.stopPropagation();
        const act = actEl?.getAttribute("data-act");
        const box = card.querySelector("[data-comments]");
        const st = ensureCommentState(item);

        if (act === "cmt-cancel") {
          st.replyTo = null;
          const input = box.querySelector("[data-cmt-input]");
          const keep = input?.value || "";
          box.innerHTML = renderCommentsPanel(item);
          const input2 = box.querySelector("[data-cmt-input]");
          if (input2) input2.value = keep;
          bindCommentScroll(card, item);
          return;
        }

        if (act === "cmt-reply") {
          st.replyTo = {
            id: actEl.getAttribute("data-cid"),
            author: actEl.getAttribute("data-author") || "用户",
          };
          const input = box.querySelector("[data-cmt-input]");
          const keep = input?.value || "";
          box.innerHTML = renderCommentsPanel(item);
          const input2 = box.querySelector("[data-cmt-input]");
          if (input2) {
            input2.value = keep;
            input2.focus();
          }
          bindCommentScroll(card, item);
          return;
        }

        if (act === "cmt-child") {
          const cid = actEl.getAttribute("data-cid");
          const rootC = st.rows.find((r) => r.id === cid);
          if (!rootC) return;
          // 已展开 → 收起
          if (rootC.repliesOpen) {
            rootC.repliesOpen = false;
            const input = box.querySelector("[data-cmt-input]");
            const keep = input?.value || "";
            box.innerHTML = renderCommentsPanel(item);
            const input2 = box.querySelector("[data-cmt-input]");
            if (input2) input2.value = keep;
            bindCommentScroll(card, item);
            return;
          }
          // 收起 → 展开（必要时再拉子评论）
          actEl.textContent = "加载中…";
          try {
            const needMore =
              !!rootC.childNext ||
              (rootC.childCount || 0) > (rootC.children?.length || 0) ||
              !(rootC.children?.length);
            if (needMore) await loadChildComments(item, rootC);
            rootC.repliesOpen = true;
            const input = box.querySelector("[data-cmt-input]");
            const keep = input?.value || "";
            box.innerHTML = renderCommentsPanel(item);
            const input2 = box.querySelector("[data-cmt-input]");
            if (input2) input2.value = keep;
            bindCommentScroll(card, item);
          } catch (e) {
            actEl.textContent = "展开失败，重试";
            setStatus("子评论加载失败：" + (e && e.message || e));
          }
          return;
        }

        if (act === "cmt-send") {
          const input = box.querySelector("[data-cmt-input]");
          const btn = actEl;
          const content = input?.value || "";
          btn.disabled = true;
          btn.textContent = "发送中…";
          try {
            await submitComment(item, content, st.replyTo?.id || null);
            st.replyTo = null;
            st.inited = false;
            st.rows = [];
            st.next = null;
            st.ended = false;
            const n = Number(item.comments);
            if (Number.isFinite(n)) item.comments = n + 1;
            const label = card.querySelector("[data-cmt-label]");
            if (label) label.textContent = `${fmt(item.comments)} 评论`;
            await openComments(card, item);
            setStatus("评论已发送");
          } catch (e) {
            btn.disabled = false;
            btn.textContent = "发送";
            const hint = box.querySelector("[data-cmt-hint]");
            if (hint) hint.textContent = "发送失败：" + (e && e.message || e);
            setStatus("评论失败：" + (e && e.message || e));
          }
          return;
        }
        return;
      }

      const act = actEl?.getAttribute("data-act");

      if (act === "vote") {
        ev.preventDefault();
        ev.stopPropagation();
        await toggleVote(item, actEl);
        return;
      }

      if (act === "comments") {
        ev.preventDefault();
        ev.stopPropagation();
        const open = !card.classList.contains("is-comments");
        card.classList.toggle("is-comments", open);
        actEl.classList.toggle("is-on", open);
        if (open) await openComments(card, item);
        return;
      }

      if (act === "expand" || ev.target.closest(".zh-dg-body")) {
        // 点击内容：当前卡片展开/收起全文
        ev.preventDefault();
        const willOpen = !card.classList.contains("is-expanded");
        if (willOpen) {
          const full = card.querySelector("[data-full]");
          full.innerHTML = `<div class="zh-dg-cloading">加载正文中…</div>`;
          card.classList.add("is-expanded");
          const html = await loadFullContent(item);
          full.innerHTML = html || `<p>${esc(item.excerpt || "")}</p>`;
        } else {
          card.classList.remove("is-expanded");
        }
      }
    });
  }

  let loading = false;
  async function loadMore(reason) {
    if (!isHome() || loading) return;
    loading = true;
    setLoading(true);
    setStatus(`已加载 ${rendered.size} 条 · 正在加载更多…`);
    try {
      const r = await fetchMore();
      if (r.ok && r.json) {
        render(flattenFeedPayload(r.json).map(fromApi).filter(Boolean));
      }
      render(fromDom());
      dbg({ event: "loadMore", reason, total: rendered.size });
    } finally {
      loading = false;
      setLoading(false);
      ensurePendingSlots();
      // fill 循环内部已在测缺口；其它入口触发补齐
      if (!String(reason || "").startsWith("fill-")) queueFillColumns(reason || "load");
    }
  }

  function teardownUi() {
    stopWatchMessageBadge();
    stopWatchOverlayTheme();
    if (bootUi._mo) {
      bootUi._mo.disconnect();
      bootUi._mo = null;
    }
    if (bootUi._bootTimer) {
      clearInterval(bootUi._bootTimer);
      bootUi._bootTimer = null;
    }
    if (bootUi._headerTimer) {
      clearInterval(bootUi._headerTimer);
      bootUi._headerTimer = null;
    }
    if (bootUi._linkTimer) {
      clearInterval(bootUi._linkTimer);
      bootUi._linkTimer = null;
    }
    if (bootUi._io) {
      bootUi._io.disconnect();
      bootUi._io = null;
    }

    document.body?.classList.remove("zh-dg-v2", "zh-dg-hide-imgs");
    removeBootShield(true);

    // 直接丢掉藏起的信息流 DOM，不要塞回 App-main（否则消息/个人页 React 会冲突错乱）
    document.getElementById("zh-dg-scraper")?.remove();
    document.getElementById("zh-dg-layout")?.remove();
    document.getElementById("zh-dg-shell")?.remove();
    document.getElementById("zh-dg-side")?.remove();

    rendered.clear();
    orderList.length = 0;
    store.clear();
    colCount = 0;
    bootUi._active = false;
    bootUi._feedKind = null;
  }

  function fixTopGap() {
    const layout = document.getElementById("zh-dg-layout");
    if (!layout) return;
    const top = layout.getBoundingClientRect().top + window.scrollY;
    if (top <= 24) return;
    let el = layout;
    while (el && el !== document.body) {
      for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) {
        if (sib.id === "zh-dg-boot" || sib.id === "zh-dg-scraper") continue;
        const cs = getComputedStyle(sib);
        if (cs.display === "none" || cs.position === "fixed" || cs.position === "absolute") continue;
        if (sib.offsetHeight > 0 && sib.offsetHeight <= 200 && !(sib.textContent || "").trim()) {
          sib.classList.add("zh-dg-gapfix");
        }
      }
      el = el.parentElement;
      if (el && el !== document.body && el !== layout) {
        const cs = getComputedStyle(el);
        if (parseFloat(cs.paddingTop) > 0) el.style.setProperty("padding-top", "0", "important");
        if (parseFloat(cs.marginTop) > 0) el.style.setProperty("margin-top", "0", "important");
      }
    }
  }

  function sync() {
    if (!isHome()) {
      teardownUi();
      return;
    }
    ensureShell();
    fixTopGap();
    ensureScraper();
    ensureSidePanel();
    placeSideBelowHeader();
    harvestSourceEls();
    render(fromDom());
    linkNativeActions();
    ensurePendingSlots();
  }

  const IMG_SAT_KEY = "zh-dg-img-sat";
  const IMG_HIDE_KEY = "zh-dg-hide-imgs";
  const IMG_SAT_STEPS = [1, 0.5, 0];

  function getImgSat() {
    try {
      const v = Number(localStorage.getItem(IMG_SAT_KEY));
      if (v === 1 || v === 0.5 || v === 0) return v;
    } catch (_) {}
    return 1;
  }

  function getHideImgs() {
    try {
      return localStorage.getItem(IMG_HIDE_KEY) === "1";
    } catch (_) {}
    return false;
  }

  function setHideImgs(on) {
    try {
      localStorage.setItem(IMG_HIDE_KEY, on ? "1" : "0");
    } catch (_) {}
    document.documentElement.classList.toggle("zh-dg-hide-imgs", !!on);
    document.body?.classList.toggle("zh-dg-hide-imgs", !!on);
  }

  function bindImgHideKey() {
    if (bindImgHideKey.done) return;
    bindImgHideKey.done = true;
    bindImagePreview();
    window.addEventListener(
      "keydown",
      (ev) => {
        const home = isHome() && bootUi._active;
        const article = isArticlePage();
        if (!home && !article) return;
        if (ev.key !== "q" && ev.key !== "Q") return;
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const t = ev.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(t.tagName))) return;
        ev.preventDefault();
        if (ev.shiftKey) {
          if (!home) return;
          const next = cycleImgSat();
          const label = next === 1 ? "原色 100%" : next === 0.5 ? "半饱和 50%" : "灰度 0%";
          setStatus("图片饱和度：" + label + "（Shift+Q 切换）");
          return;
        }
        const on = !getHideImgs();
        setHideImgs(on);
        if (article) layoutArticleImages();
        const sat = getImgSat();
        const satHint = sat === 1 ? "" : sat === 0.5 ? " · 半饱和" : " · 灰度";
        setStatus(on ? "已隐藏图片（再按 Q 显示）" + satHint : "已显示图片" + satHint);
      },
      true
    );
  }

  function applyImgSat(v) {
    const sat = v === 0.5 || v === 0 || v === 1 ? v : 1;
    const root = document.body || document.documentElement;
    root.style.setProperty("--dg-img-sat", String(sat));
    if (document.body && document.documentElement !== document.body) {
      document.documentElement.style.setProperty("--dg-img-sat", String(sat));
    }
  }

  function cycleImgSat() {
    const cur = getImgSat();
    const i = IMG_SAT_STEPS.indexOf(cur);
    const next = IMG_SAT_STEPS[(i < 0 ? 0 : i + 1) % IMG_SAT_STEPS.length];
    try {
      localStorage.setItem(IMG_SAT_KEY, String(next));
    } catch (_) {}
    applyImgSat(next);
    return next;
  }

  function inArticleChrome(el) {
    return !!(
      el &&
      el.closest(
        ".Avatar, .ztext-math, .Formula, [data-eeimg='1'], .Comments-container, .CommentList, .CommentItem, .CommentContent, .Popover, .Modal-wrapper, .LinkCard, .RichText-LinkCard, [data-draft-type='link-card']"
      )
    );
  }

  function isContentImage(img) {
    if (!img || img.tagName !== "IMG") return false;
    if (img.classList.contains("zh-dg-preview-img") || img.classList.contains("zh-dg-pop-img") || img.closest(".zh-dg-img-preview, .zh-dg-img-pop")) return false;
    if (img.matches(".Avatar, .ztext-math, .Formula-image, [eeimg]")) return false;
    if (inArticleChrome(img)) return false;
    const cls = typeof img.className === "string" ? img.className : "";
    if (/origin_image|content_image|zh-lightbox|ztext-gif/.test(cls)) return true;
    if (
      img.hasAttribute("data-rawwidth") ||
      img.hasAttribute("data-original") ||
      img.hasAttribute("data-actualsrc") ||
      img.hasAttribute("data-original-src")
    ) {
      return true;
    }
    if (img.closest("figure")) return true;
    const hinted = Number(img.getAttribute("width") || 0);
    if (hinted >= 160) return true;
    const parent = img.parentElement;
    if (parent && /^(P|A|DIV|PICTURE)$/.test(parent.tagName) && !textWithoutImageNames(parent)) return true;
    return false;
  }

  function sourcePixelSize(img, axis) {
    const natural = axis === "h" ? img.naturalHeight : img.naturalWidth;
    const rawAttr = axis === "h" ? "data-rawheight" : "data-rawwidth";
    const src = String(img.currentSrc || img.getAttribute("src") || "").trim();
    const lazyHold =
      img.classList.contains("lazy") &&
      /^data:/i.test(src) &&
      (img.hasAttribute("data-actualsrc") || img.hasAttribute("data-original") || img.hasAttribute("data-original-src"));
    if (!lazyHold && img.complete && natural > 1) return natural;
    const raw = Number(img.getAttribute(rawAttr));
    if (raw > 1) return raw;
    return 0;
  }

  function sourcePixelWidth(img) {
    return sourcePixelSize(img, "w");
  }

  function textWithoutImageNames(el) {
    if (!el || el.nodeType !== 1) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".zh-dg-img-name, img, br, figcaption").forEach((n) => n.remove());
    return String(clone.textContent || "").replace(/\s+/g, "");
  }

  function clearSized(el) {
    if (!el || el.nodeType !== 1) return;
    ["display", "width", "height", "max-width", "max-height", "margin", "margin-left", "margin-right", "float", "clear", "shape-outside", "flex"].forEach((prop) => {
      el.style.removeProperty(prop);
    });
    el.removeAttribute("data-zh-dg-sized");
  }

  function hasContentImage(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.matches("img")) return isContentImage(node);
    return [...node.querySelectorAll("img")].some(isContentImage);
  }

  // 整块配图（figure 或只含图的段落）。句子里的小图、公式、链接卡片缩略图不算。
  function isLayoutFigure(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.hasAttribute("data-zh-dg-pair") || node.classList.contains("zh-dg-img-pair-cell")) return false;
    if (inArticleChrome(node)) return false;
    if (node.matches("img")) {
      if (!isContentImage(node)) return false;
      const parent = node.parentElement;
      if (parent && parent.matches("p, li, h1, h2, h3, h4, h5, h6, span, em, strong, a, blockquote")) return false;
      return true;
    }
    if (!hasContentImage(node)) return false;
    if (node.matches("figure")) return [...node.querySelectorAll("img")].some(isContentImage);
    const clone = node.cloneNode(true);
    clone.querySelectorAll("img, br, figcaption, noscript, picture, source, svg, .zh-dg-img-name").forEach((n) => n.remove());
    clone.querySelectorAll("a").forEach((a) => {
      if (!String(a.textContent || "").trim()) a.remove();
    });
    return !String(clone.textContent || "").replace(/\s+/g, "");
  }

  function primaryImage(node) {
    if (!node) return null;
    if (node.matches && node.matches("img")) return isContentImage(node) ? node : null;
    return [...node.querySelectorAll("img")].find(isContentImage) || null;
  }

  function blockPixelSize(node) {
    const img = primaryImage(node);
    if (!img) return { w: 0, h: 0 };
    return { w: sourcePixelWidth(img), h: sourcePixelSize(img, "h") };
  }

  // 空格、换行、不间断空格、零宽字符都不算正文。
  function isBlankText(value) {
    return !String(value || "").replace(/[\s\u00a0\u200b\u200c\u200d\u2060\ufeff\u180e\u2028\u2029\u202f\u205f\u3000\u3164]+/g, "");
  }

  // 只跳过看不见的分隔。注释一律跳过；hr、svg、embed 和普通图片不算空行。
  // SVG / MathML 在 HTML 里的 tagName 是小写，不能只用大写名单。
  function isWhitespaceElement(el) {
    const ns = el.namespaceURI || "";
    if (ns === "http://www.w3.org/2000/svg" || ns === "http://www.w3.org/1998/Math/MathML") return false;
    if (/^(hr|img|video|iframe|audio|canvas|embed|object|picture|table|input)$/.test((el.localName || "").toLowerCase())) return false;
    for (const child of el.childNodes) {
      if (child.nodeType === 8) continue;
      if (child.nodeType === 3) {
        if (!isBlankText(child.textContent)) return false;
        continue;
      }
      if (child.nodeType !== 1) continue;
      if (child.matches("br, wbr")) continue;
      if (!isWhitespaceElement(child)) return false;
    }
    return true;
  }

  // 两张配图之间的空行、空标签、<br> 不应当被当成“后面是文字”。
  function isSkippableGap(node) {
    if (!node) return false;
    if (node.nodeType === 8) return true;
    if (node.nodeType === 3) return isBlankText(node.textContent);
    if (node.nodeType !== 1) return true;
    if (node.matches("br, wbr")) return true;
    if (node.hasAttribute("data-zh-dg-pair") || node.classList.contains("zh-dg-img-pair-cell")) return false;
    if (inArticleChrome(node)) return false;
    if (isLayoutFigure(node)) return false;
    return isWhitespaceElement(node);
  }

  function nextAfter(nodes, index) {
    let i = index + 1;
    while (i < nodes.length && isSkippableGap(nodes[i])) i += 1;
    if (i >= nodes.length) return { kind: "end" };
    if (nodes[i].nodeType === 1 && isLayoutFigure(nodes[i])) return { kind: "image", node: nodes[i], index: i };
    return { kind: "text", node: nodes[i], index: i };
  }

  function unwrapPair(pair) {
    const parent = pair.parentNode;
    if (!parent) return;
    const after = pair.nextElementSibling && pair.nextElementSibling.classList.contains("zh-dg-img-pair-after") ? pair.nextElementSibling : null;
    const cells = [...pair.querySelectorAll(":scope > .zh-dg-img-pair-cell")];
    const frag = document.createDocumentFragment();
    const aKids = cells[0] ? [...cells[0].childNodes] : [];
    const bKids = cells[1] ? [...cells[1].childNodes] : [];
    const mid = after ? [...after.childNodes] : [];
    aKids.forEach((node) => frag.appendChild(node));
    mid.forEach((node) => frag.appendChild(node));
    bKids.forEach((node) => frag.appendChild(node));
    parent.insertBefore(frag, pair);
    pair.remove();
    after?.remove();
  }

  function clearPairs(scope) {
    const root = scope || document;
    [...root.querySelectorAll("[data-zh-dg-pair]")].reverse().forEach(unwrapPair);
  }

  function flattenPairs(root) {
    const out = [];
    const kids = [...root.childNodes];
    for (let i = 0; i < kids.length; i += 1) {
      const node = kids[i];
      if (node.nodeType === 1 && node.hasAttribute("data-zh-dg-pair")) {
        const cells = [...node.querySelectorAll(":scope > .zh-dg-img-pair-cell")];
        const aKids = cells[0] ? [...cells[0].childNodes] : [];
        const bKids = cells[1] ? [...cells[1].childNodes] : [];
        const after = kids[i + 1];
        const mid = after && after.nodeType === 1 && after.classList.contains("zh-dg-img-pair-after") ? [...after.childNodes] : [];
        aKids.forEach((child) => out.push(child));
        mid.forEach((child) => out.push(child));
        bKids.forEach((child) => out.push(child));
        if (after && after.nodeType === 1 && after.classList.contains("zh-dg-img-pair-after")) i += 1;
      } else out.push(node);
    }
    return out;
  }

  function wrapPx(size, contentW) {
    if (!(size.w > 0)) return contentW;
    if (size.w > contentW / 2) return Math.min(size.w, (contentW * 2) / 3);
    return Math.min(size.w, contentW);
  }

  function isPlainTextBlock(node) {
    if (!node || node.nodeType !== 1) return false;
    const ns = node.namespaceURI || "";
    if (ns === "http://www.w3.org/2000/svg" || ns === "http://www.w3.org/1998/Math/MathML") return false;
    if (/^(hr|img|svg|math|video|iframe|audio|canvas|embed|object|picture|table|input)$/.test((node.localName || "").toLowerCase())) return false;
    if (node.querySelector("img, svg, math, video, iframe, audio, canvas, embed, object, hr, picture, table")) return false;
    return true;
  }

  // 夹在两图之间的文字如果只够排在第一张右侧，第二张会贴在第一张下面，看起来仍是连续图片。
  function textFitsBeside(text, size, contentW, root) {
    const dispW = wrapPx(size, contentW);
    const dispH = size.w > 1 && size.h > 1 ? dispW * (size.h / size.w) : dispW * 0.62;
    let fontPx = 17;
    let lineH = fontPx * 1.85;
    if (root) {
      const cs = getComputedStyle(root);
      const parsed = parseFloat(cs.fontSize);
      if (parsed > 0) fontPx = parsed;
      const parsedLine = parseFloat(cs.lineHeight);
      lineH = parsedLine > 0 ? parsedLine : fontPx * 1.85;
    }
    const side = contentW - dispW - fontPx * 1.15;
    if (side < fontPx * 4) return false;
    const clean = String(text || "").replace(/\s+/g, "");
    if (!clean) return true;
    const lines = Math.ceil(clean.length / Math.max(1, side / fontPx));
    return lines * lineH <= dispH + lineH * 0.35;
  }

  function pairWidths(aSize, bSize, contentW) {
    const avail = Math.max(40, contentW - IMG_PAIR_GAP);
    const ar1 = aSize.h > 1 && aSize.w > 1 ? aSize.w / aSize.h : 1;
    const ar2 = bSize.h > 1 && bSize.w > 1 ? bSize.w / bSize.h : 1;
    const w1 = avail * ar1 / (ar1 + ar2);
    return { w1, w2: Math.max(1, avail - w1) };
  }

  function styleWrap(node, maxPx) {
    const cap = Math.max(1, Math.round(maxPx));
    node.style.setProperty("float", "left", "important");
    node.style.setProperty("clear", "left", "important");
    node.style.setProperty("display", "block", "important");
    node.style.setProperty("width", "fit-content", "important");
    node.style.setProperty("max-width", cap + "px", "important");
    node.style.setProperty("height", "auto", "important");
    node.style.setProperty("margin", "0.2em 1.15em 0.65em 0", "important");
    node.style.setProperty("shape-outside", "margin-box", "important");
    node.setAttribute("data-zh-dg-sized", "1");
    const img = primaryImage(node);
    if (!img) return;
    img.style.setProperty("display", "block", "important");
    img.style.setProperty("width", "auto", "important");
    img.style.setProperty("max-width", "100%", "important");
    img.style.setProperty("height", "auto", "important");
    img.style.setProperty("float", "none", "important");
    img.setAttribute("data-zh-dg-sized", "1");
  }

  function mountPair(a, b, widths) {
    if (!a.parentNode) return null;
    const pair = document.createElement("div");
    pair.className = "zh-dg-img-pair";
    pair.setAttribute("data-zh-dg-pair", "1");
    const cellA = document.createElement("div");
    const cellB = document.createElement("div");
    cellA.className = "zh-dg-img-pair-cell";
    cellB.className = "zh-dg-img-pair-cell";
    cellA.style.setProperty("width", Math.round(widths.w1) + "px", "important");
    cellB.style.setProperty("width", Math.round(widths.w2) + "px", "important");
    a.parentNode.insertBefore(pair, a);
    pair.append(cellA, cellB);
    cellA.appendChild(a);
    cellB.appendChild(b);
    [a, b].forEach((node) => {
      clearSized(node);
      node.style.setProperty("float", "none", "important");
      node.style.setProperty("width", "100%", "important");
      node.style.setProperty("max-width", "100%", "important");
      node.style.setProperty("margin", "0", "important");
      const img = primaryImage(node);
      if (!img) return;
      img.style.setProperty("display", "block", "important");
      img.style.setProperty("width", "100%", "important");
      img.style.setProperty("max-width", "100%", "important");
      img.style.setProperty("height", "auto", "important");
      img.style.setProperty("float", "none", "important");
      img.setAttribute("data-zh-dg-sized", "1");
    });
    return pair;
  }

  function placeAfterPair(pair, between) {
    if (!pair || !between.length) return;
    let after = pair.nextElementSibling;
    if (!after || !after.classList.contains("zh-dg-img-pair-after")) {
      after = document.createElement("div");
      after.className = "zh-dg-img-pair-after";
      pair.parentNode.insertBefore(after, pair.nextSibling);
    }
    between.forEach((node) => after.appendChild(node));
  }

  function layoutSequence(root) {
    const contentW = root.clientWidth || root.getBoundingClientRect().width;
    if (!(contentW > 40)) return;
    const nodes = flattenPairs(root);
    const half = contentW / 2;
    const twoThirds = contentW * (2 / 3);
    const figureAt = [];
    for (let i = 0; i < nodes.length; i += 1) {
      if (nodes[i].nodeType === 1 && isLayoutFigure(nodes[i])) figureAt.push(i);
    }
    const consumed = new Set();
    const plan = [];
    for (let f = 0; f < figureAt.length; f += 1) {
      const i = figureAt[f];
      const node = nodes[i];
      if (consumed.has(node)) continue;
      const size = blockPixelSize(node);
      const nextAt = f + 1 < figureAt.length ? figureAt[f + 1] : -1;
      if (nextAt >= 0 && size.w > half) {
        const between = nodes.slice(i + 1, nextAt);
        const meaningful = between.filter((item) => !isSkippableGap(item));
        const textual = meaningful.every(isPlainTextBlock);
        const text = meaningful.map((item) => item.textContent || "").join("");
        if (!meaningful.length || (textual && textFitsBeside(text, size, contentW, root))) {
          plan.push({
            type: "pair",
            a: node,
            b: nodes[nextAt],
            between,
            widths: pairWidths(size, blockPixelSize(nodes[nextAt]), contentW),
          });
          consumed.add(nodes[nextAt]);
          continue;
        }
      }
      const follow = nextAfter(nodes, i);
      if (size.w > half && follow.kind === "text") {
        plan.push({ type: "wide", node, px: Math.min(size.w || twoThirds, twoThirds) });
        continue;
      }
      plan.push({ type: "native", node, px: size.w > 0 ? Math.min(size.w, contentW) : contentW });
    }
    const existing = [...root.querySelectorAll(":scope > [data-zh-dg-pair]")];
    const wanted = plan.filter((item) => item.type === "pair");
    const samePairs =
      existing.length === wanted.length &&
      wanted.every((item, idx) => {
        const cells = [...existing[idx].children];
        return cells[0] && cells[0].firstElementChild === item.a && cells[1] && cells[1].firstElementChild === item.b;
      });
    if (!samePairs) {
      existing.slice().reverse().forEach(unwrapPair);
      plan.forEach((item) => {
        if (item.type !== "pair") return;
        const pair = mountPair(item.a, item.b, item.widths);
        placeAfterPair(pair, item.between || []);
      });
    } else {
      wanted.forEach((item, idx) => {
        const cells = [...existing[idx].children];
        if (cells[0]) cells[0].style.setProperty("width", Math.round(item.widths.w1) + "px", "important");
        if (cells[1]) cells[1].style.setProperty("width", Math.round(item.widths.w2) + "px", "important");
      });
    }
    plan.forEach((item) => {
      if (item.type !== "pair") styleWrap(item.node, item.px);
    });
  }

  function layoutAuto(root) {
    layoutSequence(root);
    [...root.children].forEach((child) => {
      if (child.hasAttribute("data-zh-dg-pair") || child.classList.contains("zh-dg-img-pair-after") || isLayoutFigure(child)) return;
      if (child.matches("div, blockquote, ul, ol, li") && child.querySelector("figure, img.origin_image, img.content_image, img.ztext-gif, img.zh-lightbox-thumb")) {
        layoutSequence(child);
      }
    });
  }

  function articleRichRoots() {
    const sel = [
      ".Post-RichTextContainer .RichText",
      ".Post-RichText",
      ".RichContent-inner .RichText",
      ".QuestionRichText .RichText",
      ".PinItem .RichText",
    ].join(",");
    const all = [...document.querySelectorAll(sel)].filter((el) => !inArticleChrome(el));
    return all.filter((el) => !all.some((other) => other !== el && el.contains(other)));
  }

  const IMG_OBS_OPTS = {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["src", "data-actualsrc", "data-original", "data-original-src"],
  };

  function imagePreviewSrc(img) {
    const original = img.getAttribute("data-original") || img.getAttribute("data-actualsrc") || img.getAttribute("data-original-src") || "";
    if (original) return original;
    return img.currentSrc || img.getAttribute("src") || "";
  }

  function readableImageLabel(text) {
    const t = String(text || "").replace(/\s+/g, " ").trim();
    if (!t || t.length > 28) return "";
    if (/^(v2-|https?:|data:)/i.test(t)) return "";
    if (/^[a-f0-9_-]{8,}$/i.test(t)) return "";
    return t;
  }

  function imageShortName(img, index) {
    const alt = readableImageLabel(img.getAttribute("alt"));
    if (alt) return alt;
    const cap = img.closest("figure")?.querySelector("figcaption");
    const capText = readableImageLabel(cap?.textContent);
    if (capText) return capText;
    return "图片 " + index;
  }

  function isHideablePicture(img) {
    if (!img || img.tagName !== "IMG" || img.classList.contains("zh-dg-preview-img") || img.classList.contains("zh-dg-pop-img")) return false;
    if (img.closest(".zh-dg-img-preview, .zh-dg-img-pop, .Avatar, .ztext-math, .Formula, [data-eeimg='1'], .LinkCard, .RichText-LinkCard")) return false;
    if (img.matches(".Avatar, .ztext-math, .Formula-image, [eeimg]")) return false;
    if (isContentImage(img)) return true;
    return !!img.closest(".Comments-container, .CommentList, .CommentItem, .CommentContent, [class*='CommentItem'], [class*='CommentContent'], [class*='NestComment']");
  }

  function inCommentImage(img) {
    return !!img.closest(".Comments-container, .CommentList, .CommentItem, .CommentContent, [class*='CommentItem'], [class*='CommentContent'], [class*='NestComment']");
  }

  function isCommentRoot(el) {
    if (!el || el.nodeType !== 1) return false;
    const cls = typeof el.className === "string" ? el.className : "";
    return /CommentItem|CommentContent|Comments-container|CommentList|NestComment|CommentTopbar/.test(cls);
  }

  function commentImageCard(img) {
    let el = img;
    while (el.parentElement) {
      const parent = el.parentElement;
      if (!parent || parent === document.body || isCommentRoot(parent)) break;
      if (textWithoutImageNames(parent)) break;
      const holdsOther = [...parent.children].some((child) => {
        if (child === el || child.classList.contains("zh-dg-img-name") || child.classList.contains("zh-dg-img-gone")) return false;
        if (child.matches("img, picture, figure, br, source, noscript, svg")) return false;
        if (!textWithoutImageNames(child)) return false;
        return true;
      });
      if (holdsOther) break;
      el = parent;
    }
    return el;
  }

  function ensureImgId(img) {
    if (!img.dataset.zhDgId) {
      ensureImgId.n = (ensureImgId.n || 0) + 1;
      img.dataset.zhDgId = "i" + ensureImgId.n;
    }
    return img.dataset.zhDgId;
  }

  function intrinsicSize(img) {
    const w = Number(img.getAttribute("data-rawwidth")) || img.naturalWidth || 0;
    const h = Number(img.getAttribute("data-rawheight")) || img.naturalHeight || 0;
    return { w: w > 1 ? Math.round(w) : 0, h: h > 1 ? Math.round(h) : 0 };
  }

  function imageBlock(img) {
    const fig = img.closest("figure");
    if (fig) return fig;
    const para = img.closest("p, li, h1, h2, h3, h4, h5, h6, blockquote, td");
    if (para) return textWithoutImageNames(para) ? null : para;
    let el = img;
    while (el.parentElement) {
      const parent = el.parentElement;
      if (parent.matches("p, li, h1, h2, h3, h4, h5, h6, blockquote, td")) break;
      if (parent.matches(".RichText, .Post-RichText, .ztext") || parent.classList.contains("RichText")) break;
      const only = [...parent.childNodes].filter((n) => {
        if (n.nodeType === 3) return !isBlankText(n.textContent);
        if (n.nodeType !== 1) return false;
        return !n.classList.contains("zh-dg-img-name");
      });
      if (only.length !== 1 || only[0] !== el) break;
      el = parent;
    }
    return el;
  }

  function siblingText(start, dir) {
    let el = start;
    while (el) {
      el = dir < 0 ? el.previousElementSibling : el.nextElementSibling;
      if (!el) return null;
      if (el.classList.contains("zh-dg-img-name") || el.classList.contains("zh-dg-img-gone")) continue;
      if (el.matches("figure, picture")) continue;
      if (isSkippableGap(el)) continue;
      if (el.matches("p, li, h1, h2, h3, h4, h5, h6, blockquote, td")) return el;
      if (el.matches("div, ul, ol")) {
        const all = [...el.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote, td")].filter((node) => !node.classList.contains("zh-dg-img-gone"));
        if (all.length) return dir < 0 ? all[all.length - 1] : all[0];
      }
      return null;
    }
    return null;
  }

  function samePlace(label, parent, before) {
    return !!label && label.parentElement === parent && label.nextSibling === before;
  }

  function hideImageBox(img) {
    if (inCommentImage(img)) return;
    const block = imageBlock(img);
    if (!block || block === img || block === document.body || block === document.documentElement) return;
    const fig = img.closest("figure");
    const cap = fig ? String(fig.querySelector("figcaption")?.textContent || "").replace(/\s+/g, " ").trim() : "";
    if (cap.length > 28 && fig) {
      fig.classList.remove("zh-dg-img-gone");
      fig.removeAttribute("data-zh-dg-gone");
      fig.classList.add("zh-dg-img-caption");
      clearSized(fig);
      return;
    }
    if (!block.classList.contains("zh-dg-img-gone")) {
      clearSized(block);
      block.classList.add("zh-dg-img-gone");
      block.setAttribute("data-zh-dg-gone", "1");
    }
  }

  function embedHiddenLabel(img, index) {
    if (!isHideablePicture(img)) return;
    img.classList.add("zh-dg-collapsed");
    const id = ensureImgId(img);
    let label = document.querySelector('.zh-dg-img-name[data-zh-dg-for="' + id + '"]');
    if (!label) {
      label = document.createElement("span");
      label.className = "zh-dg-img-name";
      label.tabIndex = 0;
      label.setAttribute("data-zh-dg-for", id);
      const text = document.createElement("span");
      text.className = "zh-dg-img-name-text";
      label.appendChild(text);
    }
    const name = imageShortName(img, index);
    const text = label.querySelector(".zh-dg-img-name-text");
    if (text && text.textContent !== name) text.textContent = name;
    const src = imagePreviewSrc(img);
    if (src && label.getAttribute("data-zh-src") !== src) label.setAttribute("data-zh-src", src);
    const size = intrinsicSize(img);
    if (size.w && label.getAttribute("data-zh-w") !== String(size.w)) label.setAttribute("data-zh-w", String(size.w));
    if (size.h && label.getAttribute("data-zh-h") !== String(size.h)) label.setAttribute("data-zh-h", String(size.h));
    label.setAttribute("role", "button");
    label.setAttribute("aria-label", name);

    const slotOf = (node) => {
      const parent = node.parentElement;
      if (parent && parent.matches("a, picture, span") && !textWithoutImageNames(parent)) return parent;
      return node;
    };

    if (inCommentImage(img)) {
      const card = commentImageCard(img);
      if (card && card !== img && card.parentElement && !isCommentRoot(card)) {
        if (!samePlace(label, card.parentElement, card)) card.parentElement.insertBefore(label, card);
        if (!card.classList.contains("zh-dg-img-gone")) {
          clearSized(card);
          card.classList.add("zh-dg-img-gone");
          card.setAttribute("data-zh-dg-gone", "1");
        }
      } else {
        const slot = slotOf(img);
        if (slot.parentElement && !samePlace(label, slot.parentElement, slot)) slot.parentElement.insertBefore(label, slot);
      }
      return;
    }

    const block = imageBlock(img);
    if (!block) {
      const slot = slotOf(img);
      if (slot.parentElement && !samePlace(label, slot.parentElement, slot)) slot.parentElement.insertBefore(label, slot);
      return;
    }
    const prev = siblingText(block, -1);
    if (prev) {
      if (label.parentElement !== prev || prev.lastElementChild !== label) prev.appendChild(label);
    } else {
      const next = siblingText(block, 1);
      if (next) {
        const before = [...next.childNodes].find((n) => !(n.nodeType === 1 && n.classList && n.classList.contains("zh-dg-img-name")));
        if (!samePlace(label, next, before || null)) next.insertBefore(label, before || null);
      } else if (block.parentElement && !samePlace(label, block.parentElement, block)) {
        block.parentElement.insertBefore(label, block);
      }
    }
    hideImageBox(img);
  }

  function embedHiddenLabels() {
    if (!isArticlePage()) return;
    let n = 0;
    document.querySelectorAll("img").forEach((img) => {
      if (!isHideablePicture(img)) return;
      n += 1;
      embedHiddenLabel(img, n);
    });
  }

  let previewZoomPct = 100;
  let previewFor = null;

  function hideImagePreview() {
    const pop = document.getElementById("zh-dg-img-pop");
    if (pop) pop.style.display = "none";
    previewZoomPct = 100;
    previewFor = null;
  }

  function previewBaseSize(label) {
    const pop = document.getElementById("zh-dg-img-pop");
    const pv = pop && pop.querySelector("img");
    const iw = Number(label.getAttribute("data-zh-w")) || (pv && pv.naturalWidth) || 0;
    const ih = Number(label.getAttribute("data-zh-h")) || (pv && pv.naturalHeight) || 0;
    if (!(iw > 1) || !(ih > 1)) return null;
    const fit = Math.min(1, (window.innerWidth * 0.5) / iw, (window.innerHeight * 0.5) / ih);
    return { w: iw * fit, h: ih * fit };
  }

  function applyPreviewZoom(label) {
    const base = label && previewBaseSize(label);
    const pop = document.getElementById("zh-dg-img-pop");
    const pv = pop && pop.querySelector("img");
    if (!base || !pv) return;
    let w = base.w * (previewZoomPct / 100);
    let h = base.h * (previewZoomPct / 100);
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const cap = Math.min(1, vw / w, vh / h);
    w = Math.max(1, Math.round(w * cap));
    h = Math.max(1, Math.round(h * cap));
    const ws = w + "px";
    const hs = h + "px";
    pv.style.setProperty("width", ws, "important");
    pv.style.setProperty("height", hs, "important");
    pv.style.setProperty("max-width", ws, "important");
    pv.style.setProperty("max-height", hs, "important");
  }

  function ensurePreviewPopover() {
    let pop = document.getElementById("zh-dg-img-pop");
    if (pop) return pop;
    pop = document.createElement("div");
    pop.id = "zh-dg-img-pop";
    const pv = document.createElement("img");
    pv.className = "zh-dg-pop-img";
    pv.alt = "";
    pop.appendChild(pv);
    document.documentElement.appendChild(pop);
    return pop;
  }

  function showImagePreview(label) {
    if (!label || !getHideImgs() || !isArticlePage()) return;
    const src = label.getAttribute("data-zh-src");
    if (!src) return;
    const pop = ensurePreviewPopover();
    const pv = pop.querySelector("img");
    if (previewFor !== label) {
      previewZoomPct = 100;
      previewFor = label;
    }
    if (pv.getAttribute("src") !== src) pv.setAttribute("src", src);
    pop.style.display = "block";
    applyPreviewZoom(label);
    if (!previewBaseSize(label)) {
      pv.addEventListener(
        "load",
        () => {
          if (previewFor === label) applyPreviewZoom(label);
        },
        { once: true }
      );
    }
  }

  function bindImagePreview() {
    if (bindImagePreview.done) return;
    bindImagePreview.done = true;
    const labelOf = (node) => (node && node.closest ? node.closest(".zh-dg-img-name") : null);
    document.addEventListener(
      "mouseover",
      (ev) => {
        const label = labelOf(ev.target);
        if (!label) return;
        showImagePreview(label);
      },
      true
    );
    document.addEventListener(
      "mouseout",
      (ev) => {
        const label = labelOf(ev.target);
        if (!label) return;
        const next = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest(".zh-dg-img-name") : null;
        if (next === label) return;
        hideImagePreview();
      },
      true
    );
    document.addEventListener("focusin", (ev) => {
      const label = labelOf(ev.target);
      if (!label) return;
      showImagePreview(label);
    });
    document.addEventListener("focusout", (ev) => {
      if (labelOf(ev.target)) hideImagePreview();
    });
    document.addEventListener(
      "wheel",
      (ev) => {
        const label = labelOf(ev.target);
        if (!label || previewFor !== label) return;
        const pop = document.getElementById("zh-dg-img-pop");
        if (!pop || pop.style.display === "none") return;
        if (!ev.deltaY) return;
        ev.preventDefault();
        ev.stopPropagation();
        const dir = ev.deltaY < 0 ? 1 : -1;
        previewZoomPct = Math.min(200, Math.max(25, previewZoomPct + dir * 5));
        applyPreviewZoom(label);
      },
      { capture: true, passive: false }
    );
    window.addEventListener("resize", () => {
      if (previewFor && getHideImgs()) applyPreviewZoom(previewFor);
    });
  }

  function clearHiddenImageEmbeds() {
    hideImagePreview();
    document.querySelectorAll(".zh-dg-img-name").forEach((el) => el.remove());
    document.querySelectorAll(".zh-dg-img-gone, .zh-dg-img-caption").forEach((el) => {
      el.classList.remove("zh-dg-img-gone", "zh-dg-img-caption");
      el.removeAttribute("data-zh-dg-gone");
    });
    document.querySelectorAll("img.zh-dg-collapsed").forEach((img) => img.classList.remove("zh-dg-collapsed"));
  }

  function layoutArticleImages() {
    if (!isArticlePage() || layoutArticleImages._lock) return;
    layoutArticleImages._lock = true;
    const mo = bootArticleUi._imgMo;
    if (mo) mo.disconnect();
    try {
      forgetImgLayoutPref();
      removeImgLayoutControl();
      if (getHideImgs()) {
        clearPairs(document);
        document.querySelectorAll("figure, img").forEach((el) => {
          if (el.closest(".zh-dg-img-pop")) return;
          clearSized(el);
        });
        embedHiddenLabels();
      } else {
        clearHiddenImageEmbeds();
        articleRichRoots().forEach((root) => layoutAuto(root));
      }
    } finally {
      layoutArticleImages._lock = false;
      if (mo && document.documentElement) mo.observe(document.documentElement, IMG_OBS_OPTS);
    }
  }

  function watchArticleImages() {
    if (bootArticleUi._imgMo) return;
    const mo = new MutationObserver(() => {
      if (layoutArticleImages._lock) return;
      clearTimeout(bootArticleUi._imgT);
      bootArticleUi._imgT = setTimeout(() => {
        if (isArticlePage()) layoutArticleImages();
      }, 60);
    });
    bootArticleUi._imgMo = mo;
    mo.observe(document.documentElement, IMG_OBS_OPTS);
  }

  function stopArticleImageWatch() {
    clearTimeout(bootArticleUi._imgT);
    if (bootArticleUi._imgMo) {
      bootArticleUi._imgMo.disconnect();
      bootArticleUi._imgMo = null;
    }
    bootArticleUi._imgWatch = false;
  }

  function onArticleImgLoad(ev) {
    const img = ev.target;
    if (!img || img.tagName !== "IMG" || !isArticlePage() || !isContentImage(img)) return;
    layoutArticleImages();
  }

  function bindArticleImgLoad() {
    if (bindArticleImgLoad.done) return;
    bindArticleImgLoad.done = true;
    document.addEventListener("load", onArticleImgLoad, true);
  }

  function removeImgLayoutControl() {
    document.getElementById("zh-dg-img-layout")?.remove();
    document.getElementById("zh-dg-img-layout-spacer")?.remove();
  }

  function scrubArticleExtras() {
    const kill = (el) => {
      if (!el || el.nodeType !== 1) return;
      el.classList.add("zh-dg-hide-extra");
    };
    document.querySelectorAll(".HotSearchCard, .AuthorCard, [class*='HotSearch'], [class*='AuthorCard']").forEach((el) => {
      kill(el.closest(".Card") || el);
    });
    document.querySelectorAll(".Card-header, .Card-headerText, h2, h3").forEach((el) => {
      const t = (el.textContent || "").replace(/\s+/g, "").trim();
      if (t.length > 20) return;
      if (/^(关于作者|大家都在搜|大家正在搜)/.test(t)) kill(el.closest(".Card") || el.parentElement);
    });
  }

  function enterArticleTheme() {
    const root = document.documentElement;
    root.classList.add(ART_CLASS);
    forgetImgLayoutPref();
    if (root.getAttribute("data-theme") !== "dark") root.setAttribute("data-theme", "dark");
    if (!enterArticleTheme._mo) {
      enterArticleTheme._mo = new MutationObserver(() => {
        if (root.classList.contains(ART_CLASS) && root.getAttribute("data-theme") !== "dark") {
          root.setAttribute("data-theme", "dark");
        }
      });
      enterArticleTheme._mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    }
  }

  function leaveArticleTheme() {
    const root = document.documentElement;
    if (enterArticleTheme._mo) {
      enterArticleTheme._mo.disconnect();
      enterArticleTheme._mo = null;
    }
    if (root.classList.contains(ART_CLASS)) {
      root.classList.remove(ART_CLASS);
      root.removeAttribute("data-theme");
    }
    root.removeAttribute("data-zh-img-layout");
    stopArticleImageWatch();
    clearPairs(document);
    document.querySelectorAll("[data-zh-dg-sized]").forEach(clearSized);
    removeImgLayoutControl();
    document.body?.classList.remove("zh-dg-article");
    root.classList.remove("zh-dg-boot-article");
  }

  function bootArticleUi() {
    if (!isArticlePage()) {
      leaveArticleTheme();
      return;
    }
    injectCss();
    enterArticleTheme();
    document.body?.classList.add("zh-dg-article");
    forgetImgLayoutPref();
    removeImgLayoutControl();
    setHideImgs(getHideImgs());
    bindImgHideKey();
    scrubArticleExtras();
    watchOverlayTheme();
    if (!bootArticleUi._imgWatch && document.body) {
      bootArticleUi._imgWatch = true;
      bindArticleImgLoad();
      watchArticleImages();
      layoutArticleImages();
      if (!bootArticleUi._resize) {
        bootArticleUi._resize = true;
        window.addEventListener("resize", () => {
          if (!isArticlePage()) return;
          clearTimeout(bootArticleUi._resizeT);
          bootArticleUi._resizeT = setTimeout(layoutArticleImages, 120);
        });
      }
    }
    if (!bootArticleUi._timer) {
      bootArticleUi._timer = setInterval(() => {
        if (!isArticlePage()) {
          clearInterval(bootArticleUi._timer);
          bootArticleUi._timer = null;
          leaveArticleTheme();
          return;
        }
        scrubArticleExtras();
        removeImgLayoutControl();
        layoutArticleImages();
        try {
          scanOverlayTheme();
        } catch (_) {}
      }, 1200);
    }
  }

  function bootUi(forceRefresh) {
    if (!isHome()) {
      teardownUi();
      if (isArticlePage()) bootArticleUi();
      return;
    }
    leaveArticleTheme();
    const kind = feedKind();
    if (bootUi._active) {
      if (forceRefresh || kind !== bootUi._feedKind) {
        bootUi._feedKind = kind;
        resetFeedGrid(forceRefresh ? "route" : "feed");
        sync();
        loadMore("switch");
      } else {
        sync();
      }
      return;
    }
    bootUi._active = true;
    bootUi._feedKind = kind;
    injectCss();
    setHideImgs(getHideImgs());
    applyImgSat(getImgSat());
    ensureShell();
    sync();
    watchMessageBadge();
    watchOverlayTheme();
    dbg({ event: "boot-v3" });

    if (!bootUi._listenersBound) {
      bootUi._listenersBound = true;

      window.addEventListener("zh-dg-data", (ev) => {
        if (!isHome() || !bootUi._active) return;
        render((ev.detail?.data || []).map(fromApi).filter(Boolean));
        linkNativeActions();
      });

      window.addEventListener(
        "scroll",
        () => {
          if (!isHome() || !bootUi._active) return;
          if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1600) {
            loadMore("scroll");
          } else if (columnsNeedFill(260)) {
            queueFillColumns("scroll-gap");
          }
        },
        { passive: true }
      );

      bindImgHideKey();

      window.addEventListener("resize", () => {
        if (!isHome() || !bootUi._active) return;
        clearTimeout(layoutCols._t);
        layoutCols._t = setTimeout(layoutCols, 120);
      });
    }

    // 原站懒渲染操作栏 / React 重建时重新挂到卡片
    const moScrape = new MutationObserver(() => {
      if (!isHome() || !bootUi._active) return;
      clearTimeout(moScrape._t);
      moScrape._t = setTimeout(linkNativeActions, 200);
    });
    const watchScraper = () => {
      if (!isHome() || !bootUi._active) return;
      const sc = document.getElementById("zh-dg-scraper");
      if (sc) moScrape.observe(sc, { childList: true, subtree: true });
      else setTimeout(watchScraper, 300);
    };
    watchScraper();
    bootUi._linkTimer = setInterval(() => {
      if (isHome() && bootUi._active) linkNativeActions();
    }, 3000);

    const io = new IntersectionObserver(
      (ents) => {
        if (!isHome() || !bootUi._active) return;
        if (ents.some((e) => e.isIntersecting)) loadMore("sentinel");
      },
      { rootMargin: "1600px 0px" }
    );
    bootUi._io = io;
    const watch = () => {
      if (!isHome() || !bootUi._active) return;
      const s = document.getElementById("zh-dg-sentinel");
      if (s) io.observe(s);
      else setTimeout(watch, 200);
    };
    watch();

    let n = 0;
    bootUi._bootTimer = setInterval(() => {
      if (!isHome() || !bootUi._active) return;
      sync();
      hideZhidaEntry();
      hideUnwantedNavTabs();
      hideMessageBadge();
      fixHeaderProfileClick();
      if ([2, 4, 8].includes(n)) loadMore("boot-" + n);
      n += 1;
      if (n > 30) {
        clearInterval(bootUi._bootTimer);
        bootUi._bootTimer = null;
      }
    }, 600);

    bootUi._headerTimer = setInterval(() => {
      if (!isHome() || !bootUi._active) return;
      hideZhidaEntry();
      hideUnwantedNavTabs();
      hideMessageBadge();
      ensureHeaderShortcuts();
      bindSideNav();
      syncNativeBadgesToNav();
      updateColNumBadge();
    }, 2000);

    bootUi._mo = new MutationObserver(() => {
      if (!isHome()) {
        teardownUi();
        if (isArticlePage()) bootArticleUi();
        return;
      }
      clearTimeout(bootUi._t);
      bootUi._t = setTimeout(sync, 180);
    });
    bootUi._mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  // SPA 路由：离开首页立即恢复原站，回到首页再启用；关注/推荐切换时重置网格
  let lastRoute = location.pathname + location.hostname;
  let lastFeedKind = feedKind();
  function checkRoute() {
    const p = location.pathname + location.hostname;
    const kind = feedKind();
    const feedSwitched = kind !== lastFeedKind;
    if (p === lastRoute && !feedSwitched) {
      if (!isHome() && (document.body?.classList.contains("zh-dg-v2") || document.getElementById("zh-dg-shell"))) {
        teardownUi();
      }
      if (isArticlePage()) bootArticleUi();
      return;
    }
    lastRoute = p;
    lastFeedKind = kind;
    if (isHome()) bootUi(feedSwitched);
    else {
      teardownUi();
      if (isArticlePage()) bootArticleUi();
      else {
        leaveArticleTheme();
        removeBootShield(true);
      }
    }
  }
  const _pushState = history.pushState.bind(history);
  const _replaceState = history.replaceState.bind(history);
  history.pushState = function () {
    const ret = _pushState(...arguments);
    queueMicrotask(checkRoute);
    return ret;
  };
  history.replaceState = function () {
    const ret = _replaceState(...arguments);
    queueMicrotask(checkRoute);
    return ret;
  };
  window.addEventListener("popstate", () => queueMicrotask(checkRoute));
  setInterval(checkRoute, 400);

  function startWhenReady() {
    if (isHome()) bootUi();
    else if (isArticlePage()) bootArticleUi();
    else teardownUi();
  }
  if (document.body) startWhenReady();
  else {
    const obs = new MutationObserver(() => {
      if (!document.body) return;
      obs.disconnect();
      startWhenReady();
    });
    obs.observe(document, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", startWhenReady, { once: true });
  }
})();
