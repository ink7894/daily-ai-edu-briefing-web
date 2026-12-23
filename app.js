(() => {
  const state = {
    issues: [],
    currentId: null,
    archiveFilter: "all",
    currentMarkdown: "",
    mermaidLoaded: false,
    mermaidCounter: 0
  };

  const els = {
    html: document.documentElement,
    metaTheme: document.getElementById("meta-theme-color"),
    btnHome: document.getElementById("btn-home"),
    btnArchive: document.getElementById("btn-archive"),
    archiveCount: document.getElementById("archive-count"),
    btnFont: document.getElementById("btn-font"),
    btnTheme: document.getElementById("btn-theme"),
    iconMoon: document.getElementById("icon-moon"),
    iconSun: document.getElementById("icon-sun"),
    issueDate: document.getElementById("issue-date"),
    issueReadtime: document.getElementById("issue-readtime"),
    issueTitle: document.getElementById("issue-title"),
    issueSummary: document.getElementById("issue-summary"),
    topicChips: document.getElementById("topic-chips"),
    companionBar: document.getElementById("companion-bar"),
    articleContent: document.getElementById("article-content"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    prevDate: document.getElementById("prev-date"),
    nextDate: document.getElementById("next-date"),
    btnTop: document.getElementById("btn-top"),
    archiveBackdrop: document.getElementById("archive-backdrop"),
    archiveDrawer: document.getElementById("archive-drawer"),
    drawerSub: document.getElementById("drawer-sub"),
    btnCloseArchive: document.getElementById("btn-close-archive"),
    archiveSearch: document.getElementById("archive-search"),
    archiveTabs: document.getElementById("archive-tabs"),
    archiveList: document.getElementById("archive-list"),
    diagramModal: document.getElementById("diagram-modal"),
    modalBody: document.getElementById("modal-diagram-body"),
    btnCloseModal: document.getElementById("btn-close-modal")
  };

  const FONT_STEPS = ["sm", "md", "lg"];

  function applyTheme(theme) {
    els.html.setAttribute("data-theme", theme);
    localStorage.setItem("briefing_theme", theme);
    const isDark = theme === "dark";
    els.iconMoon.classList.toggle("hidden", isDark);
    els.iconSun.classList.toggle("hidden", !isDark);
    els.metaTheme.setAttribute("content", isDark ? "#10141A" : "#F8F7F4");
  }

  function applyFont(size) {
    els.html.setAttribute("data-font", size);
    localStorage.setItem("briefing_font", size);
  }

  function initPreferences() {
    const savedTheme = localStorage.getItem("briefing_theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(savedTheme || (prefersDark ? "dark" : "light"));

    const savedFont = localStorage.getItem("briefing_font") || "md";
    applyFont(FONT_STEPS.includes(savedFont) ? savedFont : "md");
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadMermaidScript() {
    if (window.mermaid) return Promise.resolve(window.mermaid);
    if (state.mermaidLoading) return state.mermaidLoading;

    state.mermaidLoading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "./vendor/mermaid.min.js";
      script.async = true;
      script.onload = () => resolve(window.mermaid);
      script.onerror = () => reject(new Error("Mermaid 脚本加载失败"));
      document.body.appendChild(script);
    });
    return state.mermaidLoading;
  }

  async function renderMermaidBlocks() {
    const blocks = els.articleContent.querySelectorAll("code.language-mermaid");
    if (!blocks.length) return;

    try {
      const mermaid = await loadMermaidScript();
      const isDark = els.html.getAttribute("data-theme") === "dark";
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: isDark ? "dark" : "neutral",
        fontFamily: "-apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif"
      });

      for (const codeEl of blocks) {
        const preEl = codeEl.parentElement;
        const graphCode = codeEl.textContent.trim();
        const card = document.createElement("div");
        card.className = "mermaid-card";
        card.innerHTML = `
          <div class="mermaid-toolbar">
            <span>图示</span>
            <span class="mermaid-zoom-tag">点此放大</span>
          </div>
          <div class="mermaid-stage"></div>
        `;
        const stage = card.querySelector(".mermaid-stage");
        const id = `mmd-${++state.mermaidCounter}`;

        try {
          const { svg } = await mermaid.render(id, graphCode);
          stage.innerHTML = svg;
          card.addEventListener("click", () => openDiagramModal(svg));
        } catch (err) {
          stage.innerHTML = `<pre><code>${escapeHtml(graphCode)}</code></pre>`;
          console.warn("Mermaid render fallback:", err);
        }

        preEl.replaceWith(card);
      }
    } catch (err) {
      console.warn(err);
    }
  }

  function openDiagramModal(svgHtml) {
    els.modalBody.innerHTML = svgHtml;
    els.diagramModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeDiagramModal() {
    els.diagramModal.classList.add("hidden");
    els.modalBody.innerHTML = "";
    document.body.style.overflow = "";
  }

  function stripLeadingTitleAndIntro(md) {
    const lines = md.replace(/\r\n/g, "\n").split("\n");
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    if (i < lines.length && lines[i].startsWith("# ")) {
      i++;
    }
    while (i < lines.length && !lines[i].trim()) i++;

    // If the next paragraph is the 2-sentence intro (before first --- or ##), skip it from body since hero already shows it
    let introLines = [];
    let j = i;
    while (j < lines.length && lines[j].trim() && !lines[j].startsWith("## ") && !lines[j].startsWith("---")) {
      introLines.push(lines[j]);
      j++;
    }
    if (introLines.length > 0) {
      i = j;
      while (i < lines.length && (!lines[i].trim() || lines[i].trim() === "---")) {
        i++;
      }
    }
    return lines.slice(i).join("\n");
  }

  function enhanceArticleDom() {
    // Wrap tables for horizontal mobile scrolling
    els.articleContent.querySelectorAll("table").forEach((table) => {
      const wrap = document.createElement("div");
      wrap.className = "table-wrap";
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    // External links open safely in new tab
    els.articleContent.querySelectorAll("a[href]").forEach((a) => {
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
    });

    // Build clickable jump chips from H2 sections
    const h2s = Array.from(els.articleContent.querySelectorAll("h2"));
    els.topicChips.innerHTML = "";
    h2s.forEach((h2, idx) => {
      const anchorId = `section-${idx + 1}`;
      h2.id = anchorId;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "topic-chip";
      const cleanLabel = h2.textContent.replace(/^[一二三四五六七八九十\d]+[、.．]\s*/, "");
      chip.textContent = cleanLabel.length > 22 ? cleanLabel.slice(0, 22) + "…" : cleanLabel;
      chip.addEventListener("click", () => {
        h2.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      els.topicChips.appendChild(chip);
    });
  }

  function normalizeMarkdownBold(md) {
    const placeholders = [];
    const stash = (match) => {
      const token = `\u0000CODE_${placeholders.length}\u0000`;
      placeholders.push(match);
      return token;
    };
    let safe = md.replace(/```[\s\S]*?```/g, stash);
    safe = safe.replace(/`[^`\n]+`/g, stash);
    safe = safe.replace(/\*\*([^\n*]+?)\*\*/g, (m, inner) => {
      if (!inner.trim()) return m;
      return `<strong>${inner}</strong>`;
    });
    return safe.replace(/\u0000CODE_(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)]);
  }

  async function renderMarkdown(md) {
    const bodyMd = normalizeMarkdownBold(stripLeadingTitleAndIntro(md));
    if (window.marked) {
      window.marked.setOptions({ gfm: true, breaks: false });
      els.articleContent.innerHTML = window.marked.parse(bodyMd);
    } else {
      els.articleContent.innerHTML = `<pre>${escapeHtml(bodyMd)}</pre>`;
    }
    enhanceArticleDom();
    await renderMermaidBlocks();
  }

  function formatPagerLabel(item) {
    return item.type === "weekly-ranking" ? `${item.date} · 榜单周报` : item.date;
  }

  function updatePager(currentIndex) {
    // issues are sorted newest-first (index 0 is latest)
    const older = state.issues[currentIndex + 1];
    const newer = state.issues[currentIndex - 1];

    if (older) {
      els.btnPrev.classList.remove("hidden");
      els.prevDate.textContent = formatPagerLabel(older);
      els.btnPrev.onclick = () => selectIssue(older.id, true);
    } else {
      els.btnPrev.classList.add("hidden");
    }

    if (newer) {
      els.btnNext.classList.remove("hidden");
      els.nextDate.textContent = formatPagerLabel(newer);
      els.btnNext.onclick = () => selectIssue(newer.id, true);
    } else {
      els.btnNext.classList.add("hidden");
    }
  }

  function renderCompanionBar(issue) {
    const companion = state.issues.find(
      (item) => item.date === issue.date && item.id !== issue.id
    );
    if (!companion) {
      els.companionBar.classList.add("hidden");
      els.companionBar.innerHTML = "";
      return;
    }

    els.companionBar.classList.remove("hidden");
    const isGoingWeekly = companion.type === "weekly-ranking";
    const label = isGoingWeekly
      ? "同日独立周报：查看本期 AI 榜单周报 →"
      : "同日每日简报：返回当日 AI 前沿简报 →";

    els.companionBar.innerHTML = "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "companion-btn";
    btn.textContent = label;
    btn.addEventListener("click", () => selectIssue(companion.id, true));
    els.companionBar.appendChild(btn);
  }

  function resolveIssueIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get("id");
    if (requestedId) {
      const hit = state.issues.find((i) => i.id === requestedId);
      if (hit) return hit.id;
    }
    const requestedDate = params.get("date");
    if (requestedDate) {
      const exact = state.issues.find((i) => i.id === requestedDate);
      if (exact) return exact.id;
      const byDate =
        state.issues.find((i) => i.date === requestedDate && i.type === "daily") ||
        state.issues.find((i) => i.date === requestedDate);
      if (byDate) return byDate.id;
    }
    return state.issues.length ? state.issues[0].id : null;
  }

  async function selectIssue(issueId, pushUrl = false) {
    const idx = state.issues.findIndex((item) => item.id === issueId || item.date === issueId);
    if (idx === -1) return;

    const issue = state.issues[idx];
    const isWeekly = issue.type === "weekly-ranking";
    state.currentId = issue.id;

    if (pushUrl) {
      const url = new URL(window.location.href);
      if (isWeekly) {
        url.searchParams.set("id", issue.id);
        url.searchParams.delete("date");
      } else {
        url.searchParams.set("date", issue.date);
        url.searchParams.delete("id");
      }
      window.history.pushState({ id: issue.id }, "", url);
    }

    document.title = isWeekly ? `${issue.date}｜AI 榜单周报` : `${issue.date}｜每日 AI 简报`;
    els.issueDate.textContent = isWeekly ? `${issue.date} · 榜单周报` : issue.date;
    els.issueDate.classList.toggle("date-pill-weekly", isWeekly);
    els.issueReadtime.textContent = `约 ${issue.readingMinutes || (isWeekly ? 3 : 6)} 分钟`;
    els.issueTitle.textContent = issue.headline || issue.title;
    els.issueSummary.textContent = issue.summary || "";

    renderCompanionBar(issue);
    updatePager(idx);
    renderArchiveList(els.archiveSearch.value);

    try {
      const res = await fetch(`./${issue.path}?t=${Date.now()}`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const md = await res.text();
      state.currentMarkdown = md;
      await renderMarkdown(md);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      els.articleContent.innerHTML = `<div class="empty-state">加载 ${escapeHtml(issue.date)} 内容失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function renderArchiveList(keyword = "") {
    const q = keyword.trim().toLowerCase();
    const filtered = state.issues.filter((item) => {
      if (state.archiveFilter !== "all" && item.type !== state.archiveFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${item.date} ${item.typeLabel || ""} ${item.title} ${item.headline} ${item.summary} ${(item.headings || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });

    if (!filtered.length) {
      els.archiveList.innerHTML = `<div class="empty-state">没有找到匹配的内容</div>`;
      return;
    }

    els.archiveList.innerHTML = "";
    filtered.forEach((item) => {
      const isWeekly = item.type === "weekly-ranking";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `archive-item${item.id === state.currentId ? " active" : ""}`;
      const typeTag = isWeekly ? `<span class="archive-tag-weekly">榜单周报</span> · ` : "";
      btn.innerHTML = `
        <div class="archive-item-date">${escapeHtml(item.date)} · ${typeTag}约 ${item.readingMinutes || (isWeekly ? 3 : 6)} 分钟</div>
        <div class="archive-item-title">${escapeHtml(item.headline || item.title)}</div>
      `;
      btn.addEventListener("click", () => {
        closeArchive();
        selectIssue(item.id, true);
      });
      els.archiveList.appendChild(btn);
    });
  }

  function openArchive() {
    els.archiveBackdrop.classList.remove("hidden");
    els.archiveDrawer.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeArchive() {
    els.archiveBackdrop.classList.add("hidden");
    els.archiveDrawer.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function bindEvents() {
    els.btnHome.addEventListener("click", () => {
      if (state.issues.length) selectIssue(state.issues[0].id, true);
    });

    els.btnArchive.addEventListener("click", openArchive);
    els.btnCloseArchive.addEventListener("click", closeArchive);
    els.archiveBackdrop.addEventListener("click", closeArchive);

    els.archiveSearch.addEventListener("input", (e) => {
      renderArchiveList(e.target.value);
    });

    if (els.archiveTabs) {
      els.archiveTabs.addEventListener("click", (e) => {
        const tab = e.target.closest(".drawer-tab");
        if (!tab) return;
        const filter = tab.getAttribute("data-filter") || "all";
        state.archiveFilter = filter;
        els.archiveTabs.querySelectorAll(".drawer-tab").forEach((btn) => {
          const active = btn === tab;
          btn.classList.toggle("active", active);
          btn.setAttribute("aria-selected", active ? "true" : "false");
        });
        renderArchiveList(els.archiveSearch.value);
      });
    }

    els.btnFont.addEventListener("click", () => {
      const cur = els.html.getAttribute("data-font") || "md";
      const next = FONT_STEPS[(FONT_STEPS.indexOf(cur) + 1) % FONT_STEPS.length];
      applyFont(next);
    });

    els.btnTheme.addEventListener("click", async () => {
      const cur = els.html.getAttribute("data-theme") || "light";
      applyTheme(cur === "dark" ? "light" : "dark");
      if (state.currentMarkdown) {
        await renderMarkdown(state.currentMarkdown);
      }
    });

    els.btnTop.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.btnCloseModal.addEventListener("click", closeDiagramModal);
    els.diagramModal.addEventListener("click", (e) => {
      if (e.target === els.diagramModal) closeDiagramModal();
    });

    window.addEventListener("popstate", () => {
      const targetId = resolveIssueIdFromUrl();
      if (targetId) {
        selectIssue(targetId, false);
      }
    });
  }

  async function init() {
    initPreferences();
    bindEvents();

    if ("serviceWorker" in navigator) {
      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    try {
      const res = await fetch(`./data/index.json?t=${Date.now()}`, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.issues = (Array.isArray(data.issues) ? data.issues : []).map((item) => ({
        ...item,
        id: item.id || item.date,
        type: item.type || "daily",
        typeLabel: item.typeLabel || (item.type === "weekly-ranking" ? "AI 榜单周报" : "每日简报")
      }));

      els.archiveCount.textContent = String(state.issues.length);
      const weeklyCount = state.issues.filter((i) => i.type === "weekly-ranking").length;
      els.drawerSub.textContent = weeklyCount > 0
        ? `共 ${state.issues.length} 期（含 ${weeklyCount} 期榜单周报）`
        : `共 ${state.issues.length} 期`;

      if (!state.issues.length) {
        els.issueDate.textContent = "暂无内容";
        els.issueTitle.textContent = "还没有发布简报";
        els.articleContent.innerHTML = `<div class="empty-state">请先运行自动任务生成第一期简报。</div>`;
        return;
      }

      const targetId = resolveIssueIdFromUrl();
      if (targetId) {
        await selectIssue(targetId, false);
      }
    } catch (err) {
      els.issueDate.textContent = "加载异常";
      els.issueTitle.textContent = "无法读取简报索引";
      els.articleContent.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
  }

  init();
})();
