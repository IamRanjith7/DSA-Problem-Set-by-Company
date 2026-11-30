(() => {
  const PRESETS = {
    faang: ["facebook", "google", "amazon", "apple", "netflix", "microsoft", "uber", "nvidia"],
    core: ["facebook", "google", "amazon", "microsoft", "bloomberg"],
    systems: [
      "apple",
      "nvidia",
      "snowflake",
      "citadel",
      "databricks",
      "openai",
      "netflix",
      "cisco",
      "qualcomm",
      "dropbox",
    ],
    graph: ["uber", "anduril", "tiktok", "waymo", "lyft"],
    highroi: ["linkedin", "airbnb", "pinterest", "snapchat", "oracle"],
    finance: ["goldman-sachs", "de-shaw", "visa", "salesforce", "jpmorgan", "capital-one"],
  };

  const TIMELINE_LABELS = {
    "30d": { short: "30d", title: "Last 30 Days", phrase: "Last 30 days" },
    "3m": { short: "3m", title: "Last 3 Months", phrase: "Last 3 months" },
    "6m": { short: "6m", title: "Last 6 Months", phrase: "Last 6 months" },
    all: { short: "All", title: "All-Time", phrase: "All-time" },
  };

  const PAGE_SIZE = 100;
  const SOLVED_STORAGE_KEY = "lc_explorer_solved_v1";
  const THEME_STORAGE_KEY = "lc_explorer_theme_v1";

  const state = {
    dataset: null,
    companyBySlug: new Map(),
    selectedCompanies: new Set(["facebook"]),
    activePreset: null,
    bucket: "dsa",
    timeline: "6m",
    companySearch: "",
    matchAllSelected: false,
    seniorFocus: false,
    problemSearch: "",
    difficulty: "ALL",
    topic: "",
    access: "ALL",
    solvedFilter: "ALL",
    sortBy: "frequency_desc",
    page: 1,
    solvedSlugs: new Set(),
  };

  const els = {
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    openSidebarBtn: document.getElementById("openSidebarBtn"),
    closeSidebarBtn: document.getElementById("closeSidebarBtn"),
    brandSub: document.getElementById("brandSub"),
    companySearch: document.getElementById("companySearch"),
    presetButtons: Array.from(document.querySelectorAll(".preset-btn")),
    presetAll: document.getElementById("presetAll"),
    presetClear: document.getElementById("presetClear"),
    selectedCountLabel: document.getElementById("selectedCountLabel"),
    matchModeToggle: document.getElementById("matchModeToggle"),
    companyList: document.getElementById("companyList"),
    nonLcToggleBtn: document.getElementById("nonLcToggleBtn"),
    nonLcBtnLabel: document.getElementById("nonLcBtnLabel"),
    nonLcDrawer: document.getElementById("nonLcDrawer"),
    bucketDsaBtn: document.getElementById("bucketDsaBtn"),
    bucketNonDsaBtn: document.getElementById("bucketNonDsaBtn"),
    activeHeading: document.getElementById("activeHeading"),
    activeSubheading: document.getElementById("activeSubheading"),
    statsPills: document.getElementById("statsPills"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    problemSearch: document.getElementById("problemSearch"),
    timelineButtons: Array.from(document.querySelectorAll(".timeline-pills .pill")),
    diffButtons: Array.from(document.querySelectorAll(".difficulty-pills .pill")),
    seniorFocusBtn: document.getElementById("seniorFocusBtn"),
    topicFilter: document.getElementById("topicFilter"),
    accessFilter: document.getElementById("accessFilter"),
    solvedFilter: document.getElementById("solvedFilter"),
    sortSelect: document.getElementById("sortSelect"),
    activeCompanyChips: document.getElementById("activeCompanyChips"),
    sparseBanner: document.getElementById("sparseBanner"),
    sparseBannerText: document.getElementById("sparseBannerText"),
    switchAllTimeBtn: document.getElementById("switchAllTimeBtn"),
    practicalBanner: document.getElementById("practicalBanner"),
    practicalBannerText: document.getElementById("practicalBannerText"),
    freqHeader: document.getElementById("freqHeader"),
    problemsBody: document.getElementById("problemsBody"),
    emptyState: document.getElementById("emptyState"),
    emptyMessage: document.getElementById("emptyMessage"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    paginationInfo: document.getElementById("paginationInfo"),
    datasetMetaInfo: document.getElementById("datasetMetaInfo"),
    prevPageBtn: document.getElementById("prevPageBtn"),
    nextPageBtn: document.getElementById("nextPageBtn"),
    pageIndicator: document.getElementById("pageIndicator"),
  };

  function loadLocalPrefs() {
    try {
      const savedSolved = JSON.parse(localStorage.getItem(SOLVED_STORAGE_KEY) || "[]");
      if (Array.isArray(savedSolved)) {
        state.solvedSlugs = new Set(savedSolved);
      }
    } catch (_) {}

    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "light" || savedTheme === "dark") {
        applyTheme(savedTheme);
      } else {
        const prefersLight =
          window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
        applyTheme(prefersLight ? "light" : "dark");
      }
    } catch (_) {
      applyTheme("dark");
    }
  }

  function saveSolved() {
    try {
      localStorage.setItem(SOLVED_STORAGE_KEY, JSON.stringify([...state.solvedSlugs]));
    } catch (_) {}
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    els.themeToggleBtn.textContent = theme === "dark" ? "☀ Light Mode" : "☾ Dark Mode";
    els.themeToggleBtn.setAttribute("aria-pressed", String(theme === "light"));
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (_) {}
  }

  function toggleSidebar(open) {
    els.sidebar.classList.toggle("open", open);
    els.sidebarBackdrop.classList.toggle("hidden", !open);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getCompanyEntries(company, timeline = state.timeline) {
    if (!company || !company.timelines) return [];
    return company.timelines[timeline] || [];
  }

  function getCompanyCount(company, timeline = state.timeline, bucket = state.bucket) {
    if (!company) return 0;
    const bucketCounts = company.counts && company.counts[bucket];
    if (bucketCounts && typeof bucketCounts[timeline] === "number") {
      return bucketCounts[timeline];
    }
    return getCompanyEntries(company, timeline).filter((e) => {
      const p = state.dataset.problems[e.slug];
      return p && p.bucket === bucket;
    }).length;
  }

  function populateTopicFilter() {
    const topics = new Set();
    for (const p of Object.values(state.dataset.problems)) {
      if (p.bucket !== state.bucket) continue;
      for (const t of p.topics || []) {
        topics.add(t);
      }
    }
    const prev = state.topic;
    els.topicFilter.innerHTML = '<option value="">All Topics</option>';
    const sortedTopics = [...topics].sort((a, b) => a.localeCompare(b));
    for (const topic of sortedTopics) {
      const opt = document.createElement("option");
      opt.value = topic;
      opt.textContent = topic;
      els.topicFilter.appendChild(opt);
    }
    if (topics.has(prev)) {
      els.topicFilter.value = prev;
    } else {
      state.topic = "";
      els.topicFilter.value = "";
    }
  }

  function buildIndexes(data) {
    for (const company of data.companies) {
      state.companyBySlug.set(company.slug, company);
    }

    els.presetAll.textContent = `All (${data.companies.length})`;
    els.bucketDsaBtn.textContent = `DSA (${data.meta.dsaUniqueCount ?? ""})`;
    els.bucketNonDsaBtn.textContent = `NON-DSA (${data.meta.nonDsaUniqueCount ?? ""})`;

    const noLc = data.meta.noLcPracticalCompanies || [];
    els.nonLcBtnLabel.textContent = `Practical / Non-LC Loops (${noLc.length})`;
    els.nonLcDrawer.innerHTML = noLc
      .map(
        (item) => `
        <div class="non-lc-item">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(item.note)}</span>
        </div>
      `
      )
      .join("");

    if (data.meta.generatedAt) {
      const dt = new Date(data.meta.generatedAt);
      const label = Number.isNaN(dt.getTime())
        ? data.meta.generatedAt
        : dt.toLocaleDateString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          });
      els.datasetMetaInfo.textContent = `Dataset based on companies updated till ${label}`;
    }

    populateTopicFilter();

    if (!state.companyBySlug.has("facebook") && data.companies.length > 0) {
      state.selectedCompanies = new Set([data.companies[0].slug]);
    }
  }

  function renderSidebar() {
    const tl = TIMELINE_LABELS[state.timeline] || TIMELINE_LABELS["6m"];
    const totalCompanies = state.dataset.companies.length;
    els.brandSub.textContent = `${totalCompanies} Companies · ${tl.title}`;

    for (const btn of els.presetButtons) {
      btn.classList.toggle("active", btn.dataset.preset === state.activePreset);
    }

    const q = state.companySearch.trim().toLowerCase();
    const companies = state.dataset.companies.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)
    );

    els.selectedCountLabel.textContent = `${state.selectedCompanies.size} of ${totalCompanies} selected`;

    const frag = document.createDocumentFragment();
    for (const company of companies) {
      const isSelected = state.selectedCompanies.has(company.slug);
      const count = getCompanyCount(company, state.timeline, state.bucket);
      const li = document.createElement("li");
      li.className = `company-item${isSelected ? " selected" : ""}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", String(isSelected));
      li.dataset.slug = company.slug;

      const practicalBadge = company.practicalLoop
        ? '<span class="practical-tag" title="Practical / Multi-Part Loop — LeetCode frequency alone is insufficient">Practical</span>'
        : "";

      li.innerHTML = `
        <span class="company-left">
          <input class="company-checkbox" type="checkbox" ${isSelected ? "checked" : ""} tabindex="-1" aria-hidden="true" />
          <span class="company-name">${escapeHtml(company.name)}</span>
        </span>
        <span class="company-right">
          ${practicalBadge}
          <span class="company-count">${count}</span>
        </span>
      `;
      frag.appendChild(li);
    }

    els.companyList.innerHTML = "";
    els.companyList.appendChild(frag);
  }

  function renderActiveChips() {
    if (state.selectedCompanies.size === 0 || state.selectedCompanies.size > 10) {
      els.activeCompanyChips.innerHTML = "";
      return;
    }
    const frag = document.createDocumentFragment();
    for (const slug of state.selectedCompanies) {
      const c = state.companyBySlug.get(slug);
      if (!c) continue;
      const chip = document.createElement("span");
      chip.className = "company-chip";
      chip.innerHTML = `
        <span>${escapeHtml(c.name)}</span>
        <button type="button" data-remove-slug="${escapeHtml(slug)}" aria-label="Remove ${escapeHtml(c.name)}">✕</button>
      `;
      frag.appendChild(chip);
    }
    els.activeCompanyChips.innerHTML = "";
    els.activeCompanyChips.appendChild(frag);
  }

  function renderBanners() {
    const selected = [...state.selectedCompanies];
    const tl = TIMELINE_LABELS[state.timeline] || TIMELINE_LABELS["6m"];

    // Sparse (<5) inline fallback banner for non-All-Time windows
    if (state.timeline !== "all" && selected.length > 0) {
      const sparse = [];
      for (const slug of selected) {
        const c = state.companyBySlug.get(slug);
        if (!c) continue;
        const curCount = getCompanyCount(c, state.timeline, state.bucket);
        const allCount = getCompanyCount(c, "all", state.bucket);
        if (curCount < 5 && allCount > curCount) {
          sparse.push({ name: c.name, curCount, allCount });
        }
      }
      if (sparse.length > 0) {
        if (sparse.length === 1) {
          const s = sparse[0];
          els.sparseBannerText.textContent = `${s.name} has only ${s.curCount} ${state.bucket.toUpperCase()} problem${s.curCount === 1 ? "" : "s"} in ${tl.title} (${s.allCount} in All-Time).`;
        } else {
          const names = sparse.slice(0, 4).map((s) => s.name).join(", ");
          const more = sparse.length > 4 ? ` +${sparse.length - 4} more` : "";
          els.sparseBannerText.textContent = `${sparse.length} selected companies (${names}${more}) have < 5 problems in ${tl.title}.`;
        }
        els.sparseBanner.classList.remove("hidden");
      } else {
        els.sparseBanner.classList.add("hidden");
      }
    } else {
      els.sparseBanner.classList.add("hidden");
    }

    // Practical / Multi-Part Loop notice
    const practicalSelected = selected
      .map((s) => state.companyBySlug.get(s))
      .filter((c) => c && c.practicalLoop);
    if (practicalSelected.length > 0 && state.bucket === "dsa") {
      const names = practicalSelected.map((c) => c.name).join(", ");
      els.practicalBannerText.textContent = `Practical / Multi-Part Loop (${names}): LeetCode frequency alone is insufficient for these loops—pair with practical debugging, concurrency, or multi-part design prep.`;
      els.practicalBanner.classList.remove("hidden");
    } else {
      els.practicalBanner.classList.add("hidden");
    }
  }

  function getMatchingProblems() {
    const selected = [...state.selectedCompanies];
    if (selected.length === 0) return [];

    const maxFreqByProblem = new Map();
    const bestTeByProblem = new Map();
    const maxF3mByProblem = new Map();
    const matchedCompaniesByProblem = new Map();

    for (const cSlug of selected) {
      const company = state.companyBySlug.get(cSlug);
      if (!company) continue;
      for (const entry of getCompanyEntries(company, state.timeline)) {
        const p = state.dataset.problems[entry.slug];
        if (!p || p.bucket !== state.bucket) continue;

        const te = typeof entry.timesEncountered === "number" ? entry.timesEncountered : null;
        const teBucket = entry.teBucket || null;
        const f3m = typeof entry.f3m === "number" ? entry.f3m : 0;

        if (!matchedCompaniesByProblem.has(entry.slug)) {
          matchedCompaniesByProblem.set(entry.slug, []);
          maxFreqByProblem.set(entry.slug, entry.frequency);
          bestTeByProblem.set(entry.slug, te !== null ? { count: te, bucket: teBucket, freq: entry.frequency } : null);
          maxF3mByProblem.set(entry.slug, f3m);
        } else {
          if (entry.frequency > maxFreqByProblem.get(entry.slug)) {
            maxFreqByProblem.set(entry.slug, entry.frequency);
          }
          const prevBest = bestTeByProblem.get(entry.slug);
          if (
            te !== null &&
            (prevBest === null || entry.frequency > prevBest.freq || (entry.frequency === prevBest.freq && te > prevBest.count))
          ) {
            bestTeByProblem.set(entry.slug, { count: te, bucket: teBucket, freq: entry.frequency });
          }
          if (f3m > maxF3mByProblem.get(entry.slug)) {
            maxF3mByProblem.set(entry.slug, f3m);
          }
        }

        matchedCompaniesByProblem.get(entry.slug).push({
          slug: company.slug,
          name: company.name,
          frequency: entry.frequency,
          timesEncountered: te,
          teBucket,
        });
      }
    }

    const search = state.problemSearch.trim().toLowerCase();
    const diffRank = { Easy: 1, Medium: 2, Hard: 3 };
    const rows = [];

    for (const [pSlug, matchedCompanies] of matchedCompaniesByProblem.entries()) {
      if (state.matchAllSelected && matchedCompanies.length < selected.length) {
        continue;
      }
      const p = state.dataset.problems[pSlug];
      if (!p) continue;

      if (state.seniorFocus) {
        if (p.difficulty === "Easy") continue;
        if ((maxF3mByProblem.get(pSlug) || 0) < 40) continue;
      }

      if (state.difficulty !== "ALL" && p.difficulty !== state.difficulty) continue;
      if (state.access === "FREE" && p.paidOnly) continue;
      if (state.access === "PAID" && !p.paidOnly) continue;
      if (state.topic && !(p.topics || []).includes(state.topic)) continue;

      const isSolved = state.solvedSlugs.has(pSlug);
      if (state.solvedFilter === "SOLVED" && !isSolved) continue;
      if (state.solvedFilter === "UNSOLVED" && isSolved) continue;

      if (search) {
        const hay = `${p.id} ${p.title} ${p.category || ""} ${(p.topics || []).join(" ")}`.toLowerCase();
        if (!hay.includes(search)) continue;
      }

      matchedCompanies.sort((a, b) => {
        if (b.frequency !== a.frequency) return b.frequency - a.frequency;
        return (b.timesEncountered ?? -1) - (a.timesEncountered ?? -1);
      });

      const bestTe = bestTeByProblem.get(pSlug);
      rows.push({
        problem: p,
        frequency: maxFreqByProblem.get(pSlug) || 0,
        timesEncountered: bestTe ? bestTe.count : null,
        teBucket: bestTe ? bestTe.bucket : null,
        matchedCompanies,
        isSolved,
      });
    }

    rows.sort((a, b) => {
      switch (state.sortBy) {
        case "encounters_desc": {
          const ta = a.timesEncountered ?? -1;
          const tb = b.timesEncountered ?? -1;
          if (tb !== ta) return tb - ta;
          return b.frequency - a.frequency;
        }
        case "companies_desc":
          if (b.matchedCompanies.length !== a.matchedCompanies.length) {
            return b.matchedCompanies.length - a.matchedCompanies.length;
          }
          if (b.frequency !== a.frequency) return b.frequency - a.frequency;
          return (b.timesEncountered ?? -1) - (a.timesEncountered ?? -1);
        case "ac_desc":
          return (b.problem.acRate ?? -1) - (a.problem.acRate ?? -1);
        case "difficulty_asc":
          if (diffRank[a.problem.difficulty] !== diffRank[b.problem.difficulty]) {
            return diffRank[a.problem.difficulty] - diffRank[b.problem.difficulty];
          }
          return b.frequency - a.frequency || (b.timesEncountered ?? -1) - (a.timesEncountered ?? -1);
        case "id_asc":
          return (parseInt(a.problem.id, 10) || 999999) - (parseInt(b.problem.id, 10) || 999999);
        case "frequency_desc":
        default: {
          if (b.frequency !== a.frequency) return b.frequency - a.frequency;
          const ta = a.timesEncountered ?? -1;
          const tb = b.timesEncountered ?? -1;
          if (tb !== ta) return tb - ta;
          if (b.matchedCompanies.length !== a.matchedCompanies.length) {
            return b.matchedCompanies.length - a.matchedCompanies.length;
          }
          return (parseInt(a.problem.id, 10) || 999999) - (parseInt(b.problem.id, 10) || 999999);
        }
      }
    });

    return rows;
  }

  function renderMain() {
    const tl = TIMELINE_LABELS[state.timeline] || TIMELINE_LABELS["6m"];
    els.freqHeader.textContent = `Frequency (${tl.short})`;

    const totalCompanies = state.dataset.companies.length;
    const selected = [...state.selectedCompanies];
    const bucketLabel = state.bucket === "dsa" ? "DSA" : "NON-DSA (SQL / JS / Shell / Pandas)";
    const seniorNote = state.seniorFocus ? " · Senior Focus (Med/Hard, 3m ≥ 40%)" : "";

    if (selected.length === 0) {
      els.activeHeading.textContent = "No companies selected";
      els.activeSubheading.textContent = "Toggle one or more companies in the left panel";
    } else if (selected.length === 1) {
      const c = state.companyBySlug.get(selected[0]);
      els.activeHeading.textContent = c ? c.name : selected[0];
      els.activeSubheading.textContent = `${bucketLabel} · ${tl.phrase}${seniorNote}`;
    } else if (selected.length === totalCompanies) {
      els.activeHeading.textContent = `All ${totalCompanies} Companies`;
      els.activeSubheading.textContent = state.matchAllSelected
        ? `${bucketLabel} in every selected company (${tl.phrase.toLowerCase()})${seniorNote}`
        : `Combined ${bucketLabel} across all ${totalCompanies} companies (${tl.phrase.toLowerCase()})${seniorNote}`;
    } else {
      els.activeHeading.textContent = `${selected.length} Companies Selected`;
      els.activeSubheading.textContent = state.matchAllSelected
        ? `Intersection (${bucketLabel}, ${tl.phrase.toLowerCase()})${seniorNote}`
        : `Union (${bucketLabel}, ${tl.phrase.toLowerCase()})${seniorNote}`;
    }

    renderActiveChips();
    renderBanners();

    const rows = getMatchingProblems();
    let easy = 0;
    let medium = 0;
    let hard = 0;
    let maxTe = 1;
    for (const r of rows) {
      if (r.problem.difficulty === "Easy") easy++;
      else if (r.problem.difficulty === "Medium") medium++;
      else if (r.problem.difficulty === "Hard") hard++;
      if (r.timesEncountered != null && r.timesEncountered > maxTe) {
        maxTe = r.timesEncountered;
      }
    }

    els.statsPills.innerHTML = `
      <span class="stat-pill">Total: <strong>${rows.length}</strong></span>
      <span class="stat-pill easy">Easy: ${easy}</span>
      <span class="stat-pill medium">Med: ${medium}</span>
      <span class="stat-pill hard">Hard: ${hard}</span>
    `;

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    const startIdx = (state.page - 1) * PAGE_SIZE;
    const pageRows = rows.slice(startIdx, startIdx + PAGE_SIZE);

    if (rows.length === 0) {
      els.problemsBody.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      els.emptyMessage.textContent =
        selected.length === 0
          ? `Select at least one company on the left to view its ${tl.phrase.toLowerCase()} problems.`
          : "No problems match your current filters.";
    } else {
      els.emptyState.classList.add("hidden");
      const frag = document.createDocumentFragment();
      for (const row of pageRows) {
        const p = row.problem;
        const tr = document.createElement("tr");
        if (row.isSolved) tr.className = "is-solved";

        const topicsHtml = (p.topics || [])
          .slice(0, 4)
          .map((t) => `<span class="topic-tag">${escapeHtml(t)}</span>`)
          .join("");

        const showCompanies = row.matchedCompanies.slice(0, 3);
        const extraCount = row.matchedCompanies.length - showCompanies.length;
        const tooltipText = row.matchedCompanies
          .map((c) => {
            if (state.timeline !== "30d" && c.timesEncountered != null) {
              const bTxt = c.teBucket ? ` (${c.teBucket})` : "";
              return `${c.name}: ${c.frequency.toFixed(1)}% · ${c.timesEncountered}${bTxt}`;
            }
            return `${c.name}: ${c.frequency.toFixed(1)}%`;
          })
          .join("\n");

        const companyBadgesHtml =
          showCompanies
            .map((c) => {
              const hasCount = state.timeline !== "30d" && c.timesEncountered != null;
              const bPart = c.teBucket && state.timeline !== "3m" ? ` · ${c.teBucket}` : "";
              const numLabel = hasCount
                ? `<span class="c-num">${c.timesEncountered}${escapeHtml(bPart)}</span>`
                : `<span class="c-num">${c.frequency.toFixed(0)}%</span>`;
              const titleAttr = hasCount
                ? `${c.name}: ${c.frequency.toFixed(1)}% · ${c.timesEncountered} (${c.teBucket || state.timeline})`
                : `${c.name}: ${c.frequency.toFixed(1)}%`;
              return `<span class="company-mini" title="${escapeHtml(titleAttr)}">${escapeHtml(c.name)} ${numLabel}</span>`;
            })
            .join("") +
          (extraCount > 0
            ? `<span class="company-mini" title="${escapeHtml(tooltipText)}">+${extraCount}</span>`
            : "");

        const acText = p.acRate != null ? `${p.acRate.toFixed(1)}%` : "—";
        const barWidth = Math.max(0, Math.min(100, row.frequency));
        const hasAbs = state.timeline !== "30d" && row.timesEncountered != null;
        const bucketSuffix = row.teBucket ? ` (${row.teBucket})` : "";
        const tePill = hasAbs
          ? `<span class="te-pill">${row.timesEncountered}${escapeHtml(bucketSuffix)}</span>`
          : "";

        const catBadge =
          p.category && p.category !== "Algorithms"
            ? `<span class="cat-badge">${escapeHtml(p.category)}</span>`
            : "";

        tr.innerHTML = `
          <td class="col-done">
            <input type="checkbox" class="solved-check" data-slug="${escapeHtml(p.slug)}" ${row.isSolved ? "checked" : ""} aria-label="Mark ${escapeHtml(p.title)} solved" />
          </td>
          <td class="col-id">${escapeHtml(p.id)}</td>
          <td class="col-title">
            <div class="title-row">
              <a class="problem-link" href="https://leetcode.com/problems/${encodeURIComponent(p.slug)}/" target="_blank" rel="noopener noreferrer">${escapeHtml(p.title)}</a>
              ${p.paidOnly ? '<span class="lock-badge">Premium</span>' : ""}
              ${catBadge}
            </div>
            ${topicsHtml ? `<div class="topic-row">${topicsHtml}</div>` : ""}
          </td>
          <td class="col-diff"><span class="diff-badge ${escapeHtml(p.difficulty)}">${escapeHtml(p.difficulty)}</span></td>
          <td class="col-ac">${acText}</td>
          <td class="col-freq" title="${escapeHtml(tooltipText)}">
            <div class="freq-cell">
              <div class="freq-bar-track"><div class="freq-bar-fill" style="width:${barWidth}%"></div></div>
              <span class="freq-val">${row.frequency.toFixed(1)}%</span>
              ${tePill}
            </div>
          </td>
          <td class="col-companies" title="${escapeHtml(tooltipText)}">
            <div class="company-badges">${companyBadgesHtml}</div>
          </td>
        `;
        frag.appendChild(tr);
      }
      els.problemsBody.innerHTML = "";
      els.problemsBody.appendChild(frag);
    }

    const from = rows.length === 0 ? 0 : startIdx + 1;
    const to = Math.min(rows.length, startIdx + pageRows.length);
    els.paginationInfo.textContent = `Showing ${from}–${to} of ${rows.length} problems`;
    els.pageIndicator.textContent = `Page ${state.page} / ${totalPages}`;
    els.prevPageBtn.disabled = state.page <= 1;
    els.nextPageBtn.disabled = state.page >= totalPages;
  }

  function setTimeline(timeline) {
    state.timeline = timeline;
    for (const b of els.timelineButtons) {
      b.classList.toggle("active", b.dataset.timeline === timeline);
    }
    state.page = 1;
    renderSidebar();
    renderMain();
  }

  function wireEvents() {
    els.openSidebarBtn.addEventListener("click", () => toggleSidebar(true));
    els.closeSidebarBtn.addEventListener("click", () => toggleSidebar(false));
    els.sidebarBackdrop.addEventListener("click", () => toggleSidebar(false));

    els.themeToggleBtn.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") || "dark";
      applyTheme(cur === "dark" ? "light" : "dark");
    });

    els.nonLcToggleBtn.addEventListener("click", () => {
      const open = els.nonLcDrawer.classList.toggle("hidden");
      els.nonLcToggleBtn.setAttribute("aria-expanded", String(!open));
    });

    for (const tab of [els.bucketDsaBtn, els.bucketNonDsaBtn]) {
      tab.addEventListener("click", () => {
        const nextBucket = tab.dataset.bucket;
        if (nextBucket === state.bucket) return;
        state.bucket = nextBucket;
        els.bucketDsaBtn.classList.toggle("active", nextBucket === "dsa");
        els.bucketNonDsaBtn.classList.toggle("active", nextBucket === "non-dsa");
        els.bucketDsaBtn.setAttribute("aria-selected", String(nextBucket === "dsa"));
        els.bucketNonDsaBtn.setAttribute("aria-selected", String(nextBucket === "non-dsa"));
        state.page = 1;
        populateTopicFilter();
        renderSidebar();
        renderMain();
      });
    }

    els.companySearch.addEventListener("input", (e) => {
      state.companySearch = e.target.value;
      renderSidebar();
    });

    els.companyList.addEventListener("click", (e) => {
      const item = e.target.closest(".company-item");
      if (!item) return;
      const slug = item.dataset.slug;
      state.activePreset = null;
      if (state.selectedCompanies.has(slug)) {
        state.selectedCompanies.delete(slug);
      } else {
        state.selectedCompanies.add(slug);
      }
      state.page = 1;
      renderSidebar();
      renderMain();
    });

    els.activeCompanyChips.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-slug]");
      if (!btn) return;
      state.activePreset = null;
      state.selectedCompanies.delete(btn.dataset.removeSlug);
      state.page = 1;
      renderSidebar();
      renderMain();
    });

    for (const btn of els.presetButtons) {
      btn.addEventListener("click", () => {
        const key = btn.dataset.preset;
        const slugs = PRESETS[key] || [];
        state.activePreset = key;
        state.selectedCompanies = new Set(slugs.filter((s) => state.companyBySlug.has(s)));
        state.page = 1;
        renderSidebar();
        renderMain();
      });
    }

    els.presetAll.addEventListener("click", () => {
      state.activePreset = null;
      state.selectedCompanies = new Set(state.dataset.companies.map((c) => c.slug));
      state.page = 1;
      renderSidebar();
      renderMain();
    });

    els.presetClear.addEventListener("click", () => {
      state.activePreset = null;
      state.selectedCompanies.clear();
      state.page = 1;
      renderSidebar();
      renderMain();
    });

    els.matchModeToggle.addEventListener("change", (e) => {
      state.matchAllSelected = e.target.checked;
      state.page = 1;
      renderMain();
    });

    els.problemSearch.addEventListener("input", (e) => {
      state.problemSearch = e.target.value;
      state.page = 1;
      renderMain();
    });

    for (const btn of els.timelineButtons) {
      btn.addEventListener("click", () => setTimeline(btn.dataset.timeline));
    }

    els.switchAllTimeBtn.addEventListener("click", () => setTimeline("all"));

    for (const btn of els.diffButtons) {
      btn.addEventListener("click", () => {
        for (const b of els.diffButtons) b.classList.remove("active");
        btn.classList.add("active");
        state.difficulty = btn.dataset.diff;
        state.page = 1;
        renderMain();
      });
    }

    els.seniorFocusBtn.addEventListener("click", () => {
      state.seniorFocus = !state.seniorFocus;
      els.seniorFocusBtn.classList.toggle("active", state.seniorFocus);
      els.seniorFocusBtn.setAttribute("aria-pressed", String(state.seniorFocus));

      const easyBtn = els.diffButtons.find((b) => b.dataset.diff === "Easy");
      if (easyBtn) {
        easyBtn.disabled = state.seniorFocus;
        if (state.seniorFocus && state.difficulty === "Easy") {
          state.difficulty = "ALL";
          for (const b of els.diffButtons) {
            b.classList.toggle("active", b.dataset.diff === "ALL");
          }
        }
      }
      state.page = 1;
      renderMain();
    });

    els.topicFilter.addEventListener("change", (e) => {
      state.topic = e.target.value;
      state.page = 1;
      renderMain();
    });

    els.accessFilter.addEventListener("change", (e) => {
      state.access = e.target.value;
      state.page = 1;
      renderMain();
    });

    els.solvedFilter.addEventListener("change", (e) => {
      state.solvedFilter = e.target.value;
      state.page = 1;
      renderMain();
    });

    els.sortSelect.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      state.page = 1;
      renderMain();
    });

    els.problemsBody.addEventListener("change", (e) => {
      if (!e.target.classList.contains("solved-check")) return;
      const slug = e.target.dataset.slug;
      if (e.target.checked) {
        state.solvedSlugs.add(slug);
      } else {
        state.solvedSlugs.delete(slug);
      }
      saveSolved();
      const row = e.target.closest("tr");
      if (row) row.classList.toggle("is-solved", e.target.checked);
    });

    els.resetFiltersBtn.addEventListener("click", () => {
      state.problemSearch = "";
      state.difficulty = "ALL";
      state.seniorFocus = false;
      state.topic = "";
      state.access = "ALL";
      state.solvedFilter = "ALL";
      state.matchAllSelected = false;
      els.problemSearch.value = "";
      els.topicFilter.value = "";
      els.accessFilter.value = "ALL";
      els.solvedFilter.value = "ALL";
      els.matchModeToggle.checked = false;
      els.seniorFocusBtn.classList.remove("active");
      els.seniorFocusBtn.setAttribute("aria-pressed", "false");
      for (const b of els.diffButtons) {
        b.disabled = false;
        b.classList.toggle("active", b.dataset.diff === "ALL");
      }
      if (state.selectedCompanies.size === 0 && state.dataset.companies.length > 0) {
        state.selectedCompanies.add(state.dataset.companies[0].slug);
      }
      state.page = 1;
      renderSidebar();
      renderMain();
    });

    els.prevPageBtn.addEventListener("click", () => {
      if (state.page > 1) {
        state.page--;
        renderMain();
      }
    });

    els.nextPageBtn.addEventListener("click", () => {
      state.page++;
      renderMain();
    });
  }

  async function init() {
    loadLocalPrefs();
    wireEvents();
    try {
      const resp = await fetch("./data/companies.json?v=20261130c");
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.dataset = await resp.json();
      buildIndexes(state.dataset);
      renderSidebar();
      renderMain();
    } catch (err) {
      els.activeHeading.textContent = "Failed to load dataset";
      els.activeSubheading.textContent = String(err);
      els.emptyState.classList.remove("hidden");
      els.emptyMessage.textContent =
        "Could not load ./data/companies.json. Serve this folder over HTTP (or GitHub Pages).";
    }
  }

  init();
})();
