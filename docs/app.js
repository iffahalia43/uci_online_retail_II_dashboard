(function () {
  "use strict";

  const state = {
    data: null,
    countryFilter: "ALL",
    scopeFilter: "ALL",
    activeTab: "overview",
    tsMetric: "revenue",
    tsStyle: "line",
    productMetric: "revenue",
    excludeUk: false,
    mapZoom: "world",
    heatmapMetric: "revenue",
    forecastBasis: "y2011Series",
    countrySearch: "",
    staticMode: false,
    staticBundle: null
  };

  const tooltipEl = document.getElementById("tooltip");

  // ---------- Formatters ----------
  function fmtCurrency(v) {
    if (v === null || v === undefined || isNaN(v)) return "£0.00";
    return "£" + Number(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtCompactCurrency(v) {
    const num = Number(v) || 0;
    if (Math.abs(num) >= 1e6) return "£" + (num / 1e6).toFixed(2) + "M";
    if (Math.abs(num) >= 1e3) return "£" + (num / 1e3).toFixed(1) + "k";
    return "£" + num.toFixed(0);
  }

  function fmtInt(v) {
    return Math.round(Number(v) || 0).toLocaleString("en-GB");
  }

  function fmtCompactInt(v) {
    const n = Number(v) || 0;
    if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(1) + "k";
    return Math.round(n).toString();
  }

  function fmtPct(v) {
    return (Number(v) || 0).toFixed(1) + "%";
  }

  function fmtCountry(name) {
    if (name === "EIRE") return "Ireland";
    return name || "";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showTooltip(evt, title, lines) {
    const html =
      '<div class="tooltip-title">' + escapeHtml(title) + "</div>" +
      lines.map(function (l) { return "<div>" + l + "</div>"; }).join("");
    tooltipEl.innerHTML = html;
    tooltipEl.classList.remove("hidden");
    const pad = 14;
    const rect = tooltipEl.getBoundingClientRect();
    let left = evt.clientX + pad;
    let top = evt.clientY + pad;
    if (left + rect.width > window.innerWidth - 10) {
      left = evt.clientX - rect.width - pad;
    }
    if (top + rect.height > window.innerHeight - 10) {
      top = evt.clientY - rect.height - pad;
    }
    tooltipEl.style.left = Math.max(8, left) + "px";
    tooltipEl.style.top = Math.max(8, top) + "px";
  }

  function hideTooltip() {
    tooltipEl.classList.add("hidden");
  }

  function createSvg(w, h) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    return svg;
  }

  function svgEl(tag, attrs, text) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        el.setAttribute(k, String(attrs[k]));
      });
    }
    if (text !== undefined && text !== null) {
      el.textContent = String(text);
    }
    return el;
  }

  // ---------- Data Loading (Live Java API with Static GitHub Pages Fallback) ----------
  function staticBundleKey(country, scope) {
    const slug = (!country || country === "ALL") ? "ALL" : country.replace(/[^A-Za-z0-9]+/g, "_");
    return slug + "__" + (scope === "2011" ? "2011" : "ALL");
  }

  async function loadDashboard() {
    const apiUrl = "api/dashboard?country=" +
      encodeURIComponent(state.countryFilter) +
      "&scope=" + encodeURIComponent(state.scopeFilter);

    let data = null;
    if (!state.staticMode) {
      try {
        const resp = await fetch(apiUrl);
        const ctype = (resp.headers.get("content-type") || "").toLowerCase();
        if (resp.ok && ctype.indexOf("application/json") !== -1) {
          data = await resp.json();
        }
      } catch (ignored) {
      }
    }

    if (!data) {
      state.staticMode = true;
      if (!state.staticBundle) {
        const bundleResp = await fetch("dashboard_bundle.json");
        if (!bundleResp.ok) {
          throw new Error("HTTP " + bundleResp.status);
        }
        state.staticBundle = await bundleResp.json();
      }
      const key = staticBundleKey(state.countryFilter, state.scopeFilter);
      data = state.staticBundle[key] || state.staticBundle["ALL__ALL"];
    }

    state.data = data;
    syncFilterControls();
    renderAll();
  }

  function downloadStaticCsv() {
    if (!state.data) return;
    const lines = [
      "# Online Retail Analytics Summary (Filter Country=" + state.countryFilter + ", Scope=" + state.scopeFilter + ")",
      "Section,Key,Revenue_GBP,Quantity_Units,Orders,Customers,AOV_GBP"
    ];
    state.data.monthly.forEach(function (m) {
      lines.push(["Monthly", m.month, m.revenue.toFixed(2), m.quantity, m.orders, m.customers, m.aov.toFixed(2)].join(","));
    });
    state.data.countries.forEach(function (c) {
      lines.push(["Country", '"' + String(c.country).replace(/"/g, '""') + '"', c.revenue.toFixed(2), c.quantity, c.orders, c.customers, c.aov.toFixed(2)].join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "retail_analytics_summary.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function syncFilterControls() {
    const meta = state.data.meta;
    const sel = document.getElementById("country-filter");
    const current = state.countryFilter;
    sel.innerHTML = '<option value="ALL">All Countries (' + meta.countries.length + ")</option>";
    meta.countries.forEach(function (c) {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = fmtCountry(c);
      sel.appendChild(opt);
    });
    sel.value = current;

    const exportBtn = document.getElementById("export-csv-btn");
    exportBtn.href = state.staticMode ? "#export-csv" : ("api/export.csv?country=" +
      encodeURIComponent(state.countryFilter) +
      "&scope=" + encodeURIComponent(state.scopeFilter));

    const isFiltered = state.countryFilter !== "ALL" || state.scopeFilter !== "ALL";
    document.getElementById("reset-filters-btn").classList.toggle("hidden", !isFiltered);

    const banner = document.getElementById("active-filter-banner");
    if (isFiltered && state.activeTab !== "prescriptive") {
      const parts = [];
      if (state.countryFilter !== "ALL") parts.push("Country = " + fmtCountry(state.countryFilter));
      if (state.scopeFilter === "2011") parts.push("Coverage = 2011 Full Coverage Only");
      document.getElementById("filter-banner-text").textContent = parts.join(" · ");
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }

    document.getElementById("meta-rows").textContent =
      fmtInt(meta.filteredRows) + " / " + fmtInt(meta.totalDatasetRows) + " rows active";

    const p = meta.hadoopParity;
    const badge = document.getElementById("parity-badge");
    if (p.monthlyTotal > 0 && p.monthlyMatched === p.monthlyTotal && p.countryMatched === p.countryTotal) {
      badge.textContent = "Hadoop Parity: " + p.monthlyMatched + "/" + p.monthlyTotal + " mo · " + p.countryMatched + "/" + p.countryTotal + " countries";
      badge.classList.remove("warn");
    } else {
      badge.textContent = "Parity Check: " + p.monthlyMatched + "/" + p.monthlyTotal + " mo";
      badge.classList.add("warn");
    }
  }

  function renderAll() {
    if (!state.data) return;
    renderOverview();
    renderDescriptive();
    renderDiagnostic();
    renderPredictive();
    renderPrescriptive();
  }

  // ---------- TAB 0: OVERVIEW ----------
  function renderOverview() {
    const k = state.data.kpis;
    const cards = [
      { label: "Total Revenue", val: fmtCurrency(k.totalRevenue), sub: fmtInt(k.lineItems) + " clean transaction lines" },
      { label: "Total Units Sold", val: fmtInt(k.totalQuantity), sub: Number(k.basketUnits).toFixed(1) + " units avg per order" },
      { label: "Unique Orders (Invoices)", val: fmtInt(k.uniqueInvoices), sub: "Across " + k.monthCount + " active months" },
      { label: "Active Customers", val: fmtInt(k.uniqueCustomers), sub: fmtCurrency(k.revPerCustomer) + " avg spend / customer" },
      { label: "Average Spend per Order", val: fmtCurrency(k.aov), sub: "Total Revenue ÷ Orders" },
      { label: "Products & Markets", val: fmtInt(k.uniqueSkus) + " Products", sub: k.uniqueCountries + " active countries / markets" }
    ];

    document.getElementById("kpi-grid").innerHTML = cards.map(function (c, idx) {
      const cls = idx === 0 ? "kpi-card kpi-featured" : "kpi-card";
      return '<div class="' + cls + '">' +
        '<div class="kpi-top-row">' +
        '<div class="kpi-label">' + escapeHtml(c.label) + "</div>" +
        '<span class="kpi-arrow-badge">↗</span>' +
        "</div>" +
        '<div class="kpi-value">' + escapeHtml(c.val) + "</div>" +
        '<div class="kpi-sub-pill">' + escapeHtml(c.sub) + "</div>" +
        "</div>";
    }).join("");
  }

  // ---------- TAB 1: DESCRIPTIVE ----------
  function renderDescriptive() {
    renderTimeSeries();
    renderTopProducts();
    renderTopCountries();
    renderGeoMap();
    renderCountryTable();
  }

  function renderTimeSeries() {
    const container = document.getElementById("chart-timeseries");
    container.innerHTML = "";
    const rows = state.data.monthly;
    const metric = state.tsMetric;
    const style = state.tsStyle;

    const legend = document.getElementById("ts-legend");
    const metricLabel = metric === "revenue" ? "Monthly Revenue (£ GBP)" :
      metric === "quantity" ? "Monthly Units Sold" : "Monthly Unique Orders";
    legend.innerHTML = '<span class="legend-item"><span class="swatch" style="background:#1A3C2B"></span>' +
      metricLabel + "</span>";

    if (!rows.length) {
      container.innerHTML = '<p class="muted">No monthly data for the selected filter.</p>';
      return;
    }

    const W = 960, H = 310;
    const pad = { top: 22, right: 24, bottom: 52, left: 74 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const vals = rows.map(function (r) { return Number(r[metric]); });
    const maxVal = Math.max.apply(null, vals.concat([1])) * 1.12;
    const svg = createSvg(W, H);

    // Y gridlines
    for (let i = 0; i <= 5; i++) {
      const yVal = (maxVal * i) / 5;
      const y = pad.top + ch - (yVal / maxVal) * ch;
      svg.appendChild(svgEl("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0", "stroke-dasharray": i === 0 ? "" : "3 3" }));
      const labelTxt = metric === "revenue" ? fmtCompactCurrency(yVal) : fmtCompactInt(yVal);
      svg.appendChild(svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 11 }, labelTxt));
    }

    // Y Axis unit title
    svg.appendChild(svgEl("text", {
      x: 16, y: pad.top + ch / 2,
      transform: "rotate(-90 16 " + (pad.top + ch / 2) + ")",
      "text-anchor": "middle", fill: "#475569", "font-size": 11, "font-weight": 600
    }, metric === "revenue" ? "Revenue (£)" : metric === "quantity" ? "Units" : "Orders"));

    const n = rows.length;
    const stepX = cw / Math.max(1, n);

    if (style === "bar") {
      const barW = Math.max(8, Math.min(34, stepX * 0.68));
      rows.forEach(function (r, idx) {
        const v = Number(r[metric]);
        const bh = (v / maxVal) * ch;
        const x = pad.left + idx * stepX + (stepX - barW) / 2;
        const y = pad.top + ch - bh;
        const bar = svgEl("rect", { x: x, y: y, width: barW, height: Math.max(1, bh), rx: 5, fill: "#1A3C2B", opacity: 0.9, style: "cursor:pointer" });
        bar.addEventListener("mousemove", function (evt) {
          bar.setAttribute("fill", "#2E7D55");
          showTimeSeriesTooltip(evt, r);
        });
        bar.addEventListener("mouseleave", function () {
          bar.setAttribute("fill", "#1A3C2B");
          hideTooltip();
        });
        svg.appendChild(bar);
      });
    } else {
      const pts = rows.map(function (r, idx) {
        const x = pad.left + idx * stepX + stepX / 2;
        const y = pad.top + ch - (Number(r[metric]) / maxVal) * ch;
        return { x: x, y: y, r: r };
      });
      if (pts.length > 1) {
        const areaD = "M " + pts[0].x + " " + (pad.top + ch) + " " +
          pts.map(function (p) { return "L " + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ") +
          " L " + pts[pts.length - 1].x + " " + (pad.top + ch) + " Z";
        svg.appendChild(svgEl("path", { d: areaD, fill: "rgba(26, 60, 43, 0.10)" }));

        const lineD = pts.map(function (p, i) {
          return (i === 0 ? "M " : "L ") + p.x.toFixed(1) + " " + p.y.toFixed(1);
        }).join(" ");
        svg.appendChild(svgEl("path", { d: lineD, fill: "none", stroke: "#1A3C2B", "stroke-width": 2.6, "stroke-linejoin": "round" }));
      }
      pts.forEach(function (p) {
        const dot = svgEl("circle", { cx: p.x, cy: p.y, r: 4.5, fill: "#ffffff", stroke: "#1A3C2B", "stroke-width": 2.3, style: "cursor:pointer" });
        dot.addEventListener("mousemove", function (evt) {
          dot.setAttribute("r", 6.5);
          showTimeSeriesTooltip(evt, p.r);
        });
        dot.addEventListener("mouseleave", function () {
          dot.setAttribute("r", 4.5);
          hideTooltip();
        });
        svg.appendChild(dot);
      });
    }

    // X labels
    const labelEvery = n > 14 ? 2 : 1;
    rows.forEach(function (r, idx) {
      if (idx % labelEvery !== 0 && idx !== n - 1) return;
      const x = pad.left + idx * stepX + stepX / 2;
      svg.appendChild(svgEl("text", {
        x: x, y: pad.top + ch + 18,
        transform: "rotate(-30 " + x + " " + (pad.top + ch + 18) + ")",
        "text-anchor": "end", fill: "#475569", "font-size": 10.5
      }, r.month));
    });

    container.appendChild(svg);
  }

  function showTimeSeriesTooltip(evt, r) {
    const momStr = r.momPct === null ? "—" : ((r.momPct >= 0 ? "+" : "") + r.momPct.toFixed(1) + "%");
    showTooltip(evt, "Month: " + r.month, [
      "Revenue: <strong>" + fmtCurrency(r.revenue) + "</strong>",
      "MoM Change: <strong>" + momStr + "</strong>",
      "Units Sold: <strong>" + fmtInt(r.quantity) + "</strong>",
      "Orders: <strong>" + fmtInt(r.orders) + "</strong> · Customers: <strong>" + fmtInt(r.customers) + "</strong>",
      "Average Order Value: <strong>" + fmtCurrency(r.aov) + "</strong>"
    ]);
  }

  function renderTopProducts() {
    const container = document.getElementById("chart-top-products");
    container.innerHTML = "";
    const isRev = state.productMetric === "revenue";
    const list = isRev ? state.data.topProductsByRevenue : state.data.topProductsByQuantity;
    if (!list.length) {
      container.innerHTML = '<p class="muted">No products found.</p>';
      return;
    }

    const rowH = 21;
    const W = 580;
    const pad = { top: 8, right: 86, bottom: 12, left: 225 };
    const H = pad.top + pad.bottom + list.length * rowH;
    const cw = W - pad.left - pad.right;
    const maxV = Math.max.apply(null, list.map(function (p) { return isRev ? p.revenue : p.quantity; }).concat([1]));

    const svg = createSvg(W, H);
    list.forEach(function (p, i) {
      const y = pad.top + i * rowH;
      const val = isRev ? p.revenue : p.quantity;
      const bw = (val / maxV) * cw;

      const shortName = p.description.length > 26 ? p.description.slice(0, 25) + "…" : p.description;
      svg.appendChild(svgEl("text", { x: pad.left - 8, y: y + 13, "text-anchor": "end", fill: "#334155", "font-size": 10 }, "[" + p.stockCode + "] " + shortName));
      svg.appendChild(svgEl("rect", { x: pad.left, y: y + 3, width: cw, height: 14, rx: 4, fill: "#EEF2EE" }));

      const bar = svgEl("rect", { x: pad.left, y: y + 3, width: Math.max(2, bw), height: 14, rx: 4, fill: isRev ? "#1A3C2B" : "#2E7D55", style: "cursor:pointer" });
      bar.addEventListener("mousemove", function (evt) {
        showTooltip(evt, p.description + " (" + p.stockCode + ")", [
          "Revenue: <strong>" + fmtCurrency(p.revenue) + "</strong> (" + fmtPct(p.sharePct) + ")",
          "Units Sold: <strong>" + fmtInt(p.quantity) + "</strong>",
          "Orders: <strong>" + fmtInt(p.orders) + "</strong> · Avg Price: <strong>" + fmtCurrency(p.avgUnitPrice) + "</strong>"
        ]);
      });
      bar.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(bar);

      const valLabel = isRev ? fmtCompactCurrency(val) : fmtCompactInt(val) + " u";
      svg.appendChild(svgEl("text", { x: pad.left + cw + 6, y: y + 13, fill: "#111827", "font-size": 10, "font-weight": 600 }, valLabel));
    });
    container.appendChild(svg);
  }

  function renderTopCountries() {
    const container = document.getElementById("chart-top-countries");
    container.innerHTML = "";
    let list = state.data.countries.slice();
    if (state.excludeUk) {
      list = list.filter(function (c) { return c.country !== "United Kingdom"; });
    }
    list = list.slice(0, 15);
    if (!list.length) {
      container.innerHTML = '<p class="muted">No country breakdown available.</p>';
      return;
    }

    const rowH = 21;
    const W = 580;
    const pad = { top: 8, right: 105, bottom: 12, left: 145 };
    const H = pad.top + pad.bottom + list.length * rowH;
    const cw = W - pad.left - pad.right;
    const maxV = Math.max.apply(null, list.map(function (c) { return c.revenue; }).concat([1]));

    const svg = createSvg(W, H);
    list.forEach(function (c, i) {
      const y = pad.top + i * rowH;
      const bw = (c.revenue / maxV) * cw;
      svg.appendChild(svgEl("text", { x: pad.left - 8, y: y + 13, "text-anchor": "end", fill: "#334155", "font-size": 10.5, "font-weight": 600 }, fmtCountry(c.country)));
      svg.appendChild(svgEl("rect", { x: pad.left, y: y + 3, width: cw, height: 14, rx: 4, fill: "#EEF2EE" }));

      const bar = svgEl("rect", {
        x: pad.left, y: y + 3, width: Math.max(2, bw), height: 14, rx: 4,
        fill: c.country === "United Kingdom" ? "#1A3C2B" : "#2E7D55",
        style: "cursor:pointer"
      });
      bar.addEventListener("mousemove", function (evt) {
        showTooltip(evt, fmtCountry(c.country) + " (" + c.region + ")", [
          "Revenue: <strong>" + fmtCurrency(c.revenue) + "</strong> (" + fmtPct(c.sharePct) + ")",
          "Orders: <strong>" + fmtInt(c.orders) + "</strong> · Customers: <strong>" + fmtInt(c.customers) + "</strong>",
          "Average Order Value: <strong>" + fmtCurrency(c.aov) + "</strong> (Click bar to filter)"
        ]);
      });
      bar.addEventListener("mouseleave", hideTooltip);
      bar.addEventListener("click", function () {
        applyCountryFilter(c.country);
      });
      svg.appendChild(bar);

      svg.appendChild(svgEl("text", { x: pad.left + cw + 6, y: y + 13, fill: "#111827", "font-size": 10, "font-weight": 600 },
        fmtCompactCurrency(c.revenue) + " (" + c.sharePct.toFixed(1) + "%)"));
    });
    container.appendChild(svg);
  }

  // ---------- Interactive SVG Geographic Bubble Map ----------
  const CONTINENT_POLYGONS = [
    // North America
    [[-130, 68], [-100, 70], [-62, 62], [-54, 48], [-74, 40], [-82, 26], [-97, 25], [-105, 19], [-118, 33], [-125, 49]],
    // South America
    [[-80, 10], [-60, 10], [-36, -6], [-40, -22], [-58, -38], [-68, -53], [-75, -45], [-81, -5]],
    // UK & Ireland
    [[-10, 52], [-10, 55], [-6, 55], [-6, 51.5]],
    [[-6, 50], [-5.5, 58.5], [-1.5, 57.5], [1.6, 52.5], [-1.5, 50.5]],
    // Continental Europe & Scandinavia
    [[-9, 37], [-9, 43], [-2, 43.5], [-4.5, 48.5], [3, 51], [8, 54], [9, 57], [5, 61], [15, 69], [28, 70.5], [32, 60], [26, 55], [29, 46], [28, 41], [23, 37], [16, 38], [12, 44], [5, 43], [3, 41], [-5, 36]],
    // Africa
    [[-17, 15], [-6, 35.5], [11, 37], [32, 31], [43, 12], [51, 11], [40, -10], [32, -28], [20, -35], [14, -20], [9, 4], [-8, 5]],
    // Asia & Middle East
    [[28, 41], [40, 42], [55, 45], [75, 68], [135, 68], [155, 60], [140, 48], [128, 40], [120, 30], [108, 16], [103, 1.5], [98, 16], [80, 8], [72, 20], [60, 25], [55, 24], [44, 13], [35, 30]],
    // Japan
    [[130, 31], [137, 35], [142, 41], [145, 44], [141, 45], [139, 38], [132, 34]],
    // Australia
    [[114, -22], [130, -12], [143, -11], [153, -27], [148, -38], [135, -35], [115, -34]]
  ];

  function renderGeoMap() {
    const container = document.getElementById("chart-geo-map");
    container.innerHTML = "";

    const legend = document.getElementById("geo-legend");
    legend.innerHTML =
      '<span class="legend-item"><span class="swatch" style="background:#1A3C2B"></span>High Avg Order (£500+)</span>' +
      '<span class="legend-item"><span class="swatch" style="background:#2E7D55"></span>Mid Avg Order (£250–£499)</span>' +
      '<span class="legend-item"><span class="swatch" style="background:#D97706"></span>Standard Avg Order (&lt; £250)</span>' +
      '<span class="legend-item"><span class="muted">Click any bubble to filter dashboard to that country</span></span>';

    const W = 960, H = 430;
    const isEurope = state.mapZoom === "europe";
    const bounds = isEurope
      ? { minLon: -24, maxLon: 38, minLat: 33, maxLat: 67 }
      : { minLon: -130, maxLon: 158, minLat: -46, maxLat: 73 };

    function proj(lon, lat) {
      const x = ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * W;
      const y = ((bounds.maxLat - lat) / (bounds.maxLat - bounds.minLat)) * H;
      return [x, y];
    }

    const svg = createSvg(W, H);
    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#F4F8F5", rx: 8 }));

    // Subtle graticule lines
    const latStep = isEurope ? 10 : 30;
    const lonStep = isEurope ? 10 : 30;
    for (let lat = -30; lat <= 70; lat += latStep) {
      if (lat < bounds.minLat || lat > bounds.maxLat) continue;
      const py = proj(bounds.minLon, lat)[1];
      svg.appendChild(svgEl("line", { x1: 0, y1: py, x2: W, y2: py, stroke: "#E2EAE4", "stroke-width": 1 }));
    }
    for (let lon = -120; lon <= 150; lon += lonStep) {
      if (lon < bounds.minLon || lon > bounds.maxLon) continue;
      const px = proj(lon, bounds.minLat)[0];
      svg.appendChild(svgEl("line", { x1: px, y1: 0, x2: px, y2: H, stroke: "#E2EAE4", "stroke-width": 1 }));
    }

    // Draw landmasses
    CONTINENT_POLYGONS.forEach(function (poly) {
      const d = poly.map(function (pt, idx) {
        const p = proj(pt[0], pt[1]);
        return (idx === 0 ? "M " : "L ") + p[0].toFixed(1) + " " + p[1].toFixed(1);
      }).join(" ") + " Z";
      svg.appendChild(svgEl("path", { d: d, fill: "#DCE3DE", stroke: "#C6D0C9", "stroke-width": 1.1 }));
    });

    const countries = state.data.countries.filter(function (c) {
      return c.lat !== null && c.lon !== null &&
        (!isEurope || (c.lon >= bounds.minLon && c.lon <= bounds.maxLon && c.lat >= bounds.minLat && c.lat <= bounds.maxLat));
    });

    const maxRev = Math.max.apply(null, countries.map(function (c) { return c.revenue; }).concat([1]));
    // Draw smaller bubbles on top of larger ones so UK doesn't hide neighbors
    const drawOrder = countries.slice().sort(function (a, b) { return b.revenue - a.revenue; });

    drawOrder.forEach(function (c) {
      const pt = proj(c.lon, c.lat);
      const r = 4.5 + Math.sqrt(c.revenue / maxRev) * (isEurope ? 34 : 30);
      const color = c.aov >= 500 ? "#1A3C2B" : c.aov >= 250 ? "#2E7D55" : "#D97706";
      const isSelected = state.countryFilter === c.country;

      const circle = svgEl("circle", {
        cx: pt[0].toFixed(1),
        cy: pt[1].toFixed(1),
        r: r.toFixed(1),
        fill: color,
        "fill-opacity": isSelected ? 0.85 : 0.58,
        stroke: isSelected ? "#0f172a" : "#ffffff",
        "stroke-width": isSelected ? 2.5 : 1.5,
        style: "cursor:pointer"
      });

      circle.addEventListener("mousemove", function (evt) {
        circle.setAttribute("fill-opacity", "0.92");
        showTooltip(evt, fmtCountry(c.country) + " (" + c.region + ")", [
          "Revenue: <strong>" + fmtCurrency(c.revenue) + "</strong> (" + fmtPct(c.sharePct) + ")",
          "Average Order Value: <strong>" + fmtCurrency(c.aov) + "</strong> · Orders: <strong>" + fmtInt(c.orders) + "</strong>",
          "Customers: <strong>" + fmtInt(c.customers) + "</strong> · Units: <strong>" + fmtInt(c.quantity) + "</strong>",
          "<em>Click bubble to filter dashboard</em>"
        ]);
      });
      circle.addEventListener("mouseleave", function () {
        circle.setAttribute("fill-opacity", isSelected ? "0.85" : "0.58");
        hideTooltip();
      });
      circle.addEventListener("click", function () {
        applyCountryFilter(state.countryFilter === c.country ? "ALL" : c.country);
      });
      svg.appendChild(circle);

      // Label top markets in focus mode or large bubbles
      if (r >= 9 || (isEurope && c.revenue >= 8000)) {
        svg.appendChild(svgEl("text", {
          x: pt[0],
          y: pt[1] - r - 3,
          "text-anchor": "middle",
          fill: "#0f172a",
          "font-size": 10,
          "font-weight": 700,
          "pointer-events": "none"
        }, fmtCountry(c.country)));
      }
    });

    container.appendChild(svg);
  }

  function renderCountryTable() {
    const tbody = document.querySelector("#country-table tbody");
    const q = state.countrySearch.trim().toLowerCase();
    const list = state.data.countries.filter(function (c) {
      const displayName = fmtCountry(c.country).toLowerCase();
      return !q || displayName.indexOf(q) !== -1 || c.country.toLowerCase().indexOf(q) !== -1 || c.region.toLowerCase().indexOf(q) !== -1;
    });

    tbody.innerHTML = list.map(function (c, idx) {
      return "<tr>" +
        "<td>" + (idx + 1) + "</td>" +
        "<td><strong>" + escapeHtml(fmtCountry(c.country)) + "</strong></td>" +
        "<td>" + escapeHtml(c.region) + "</td>" +
        '<td class="num">' + fmtCurrency(c.revenue) + "</td>" +
        '<td class="num">' + fmtPct(c.sharePct) + "</td>" +
        '<td class="num">' + fmtInt(c.quantity) + "</td>" +
        '<td class="num">' + fmtInt(c.orders) + "</td>" +
        '<td class="num">' + fmtInt(c.customers) + "</td>" +
        '<td class="num">' + fmtCurrency(c.aov) + "</td>" +
        "</tr>";
    }).join("");
  }

  // ---------- TAB 2: DIAGNOSTIC ----------
  function renderDiagnostic() {
    renderHeatmap();
    renderCustomerSegments();
    renderPriceTiers();
  }

  function renderHeatmap() {
    const container = document.getElementById("chart-heatmap");
    const hm = state.data.heatmap;
    const metric = state.heatmapMetric;

    if (!hm.rows.length || !hm.months.length) {
      container.innerHTML = '<p class="muted">No heatmap data available.</p>';
      return;
    }

    // Use sqrt normalization for Revenue/Orders so UK doesn't wash out other countries
    let maxVal = 0;
    hm.rows.forEach(function (row) {
      row.cells.forEach(function (cell) {
        const v = Number(cell[metric]) || 0;
        if (v > maxVal) maxVal = v;
      });
    });

    document.getElementById("heatmap-legend").innerHTML =
      '<span class="legend-item">Scale: <strong>0</strong></span>' +
      '<span class="legend-item" style="gap:2px;">' +
      [0.05, 0.25, 0.5, 0.75, 0.95].map(function (t) {
        return '<span class="swatch" style="background:' + heatColor(t) + '"></span>';
      }).join("") +
      "</span>" +
      '<span class="legend-item"><strong>' +
      (metric === "revenue" ? fmtCompactCurrency(maxVal) : metric === "orders" ? fmtInt(maxVal) + " orders" : maxVal.toFixed(1) + "%") +
      "</strong> (Square-root perceptual scale)</span>";

    let html = '<table class="heatmap-table"><thead><tr><th class="row-label">Country (Top 10)</th>';
    hm.months.forEach(function (m) {
      html += "<th>" + m.slice(2) + "</th>";
    });
    html += "</tr></thead><tbody>";

    hm.rows.forEach(function (row, rIdx) {
      html += '<tr><th class="row-label">' + escapeHtml(fmtCountry(row.country)) + "</th>";
      row.cells.forEach(function (cell, cIdx) {
        const v = Number(cell[metric]) || 0;
        const norm = maxVal > 0 ? Math.sqrt(v / maxVal) : 0;
        const bg = v === 0 ? "#f8fafc" : heatColor(norm);
        const fg = norm > 0.58 ? "#ffffff" : "#0f172a";
        const display = v === 0 ? "·" :
          metric === "revenue" ? fmtCompactCurrency(v).replace("£", "") :
          metric === "orders" ? fmtInt(v) :
          v.toFixed(0) + "%";

        html += '<td class="heatmap-cell" data-r="' + rIdx + '" data-c="' + cIdx +
          '" style="background:' + bg + ";color:" + fg + '">' + display + "</td>";
      });
      html += "</tr>";
    });
    html += "</tbody></table>";
    container.innerHTML = html;

    container.querySelectorAll(".heatmap-cell").forEach(function (td) {
      const rIdx = Number(td.getAttribute("data-r"));
      const cIdx = Number(td.getAttribute("data-c"));
      const row = hm.rows[rIdx];
      const cell = row.cells[cIdx];
      const ym = hm.months[cIdx];

      td.addEventListener("mousemove", function (evt) {
        showTooltip(evt, fmtCountry(row.country) + " · " + ym, [
          "Revenue: <strong>" + fmtCurrency(cell.revenue) + "</strong>",
          "Orders: <strong>" + fmtInt(cell.orders) + "</strong> · Units: <strong>" + fmtInt(cell.quantity) + "</strong>",
          "Share of Country Total: <strong>" + fmtPct(cell.shareOfCountryPct) + "</strong>"
        ]);
      });
      td.addEventListener("mouseleave", hideTooltip);
    });
  }

  function heatColor(t) {
    // Clean soft-mint to deep forest green (#1A3C2B) ramp
    const clamped = Math.max(0, Math.min(1, t));
    const r = Math.round(234 - clamped * 208);
    const g = Math.round(244 - clamped * 184);
    const b = Math.round(238 - clamped * 195);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function renderCustomerSegments() {
    const segs = state.data.customerSegments;
    const container = document.getElementById("chart-customer-segments");
    container.innerHTML = "";
    renderGroupedPctBars(container, segs.map(function (s) {
      return {
        label: s.tier.replace(" (1 Order)", "\n(1 Order)").replace(" (2-4 Orders)", "\n(2–4)").replace(" (5-9 Orders)", "\n(5–9)").replace(" (10+)", "\n(10+)"),
        title: s.tier,
        a: s.customerPct,
        b: s.revenuePct,
        aName: "% of Customers",
        bName: "% of Revenue",
        extra: fmtInt(s.customers) + " customers · " + fmtCurrency(s.revenue)
      };
    }), "#86a895", "#1A3C2B");

    document.querySelector("#segment-table tbody").innerHTML = segs.map(function (s) {
      return "<tr>" +
        "<td><strong>" + escapeHtml(s.tier) + "</strong></td>" +
        '<td class="num">' + fmtInt(s.customers) + " (" + fmtPct(s.customerPct) + ")</td>" +
        '<td class="num">' + fmtInt(s.orders) + "</td>" +
        '<td class="num">' + fmtCurrency(s.avgSpend) + "</td>" +
        '<td class="num">' + fmtCurrency(s.aov) + "</td>" +
        "</tr>";
    }).join("");
  }

  function renderGroupedPctBars(container, items, colorA, colorB) {
    const W = 540, H = 220;
    const pad = { top: 18, right: 18, bottom: 44, left: 46 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    const maxPct = Math.max.apply(null, items.map(function (x) { return Math.max(x.a, x.b); }).concat([20])) * 1.15;

    const svg = createSvg(W, H);
    for (let i = 0; i <= 4; i++) {
      const p = (maxPct * i) / 4;
      const y = pad.top + ch - (p / maxPct) * ch;
      svg.appendChild(svgEl("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0", "stroke-dasharray": i === 0 ? "" : "3 3" }));
      svg.appendChild(svgEl("text", { x: pad.left - 6, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 10.5 }, p.toFixed(0) + "%"));
    }

    const groupW = cw / Math.max(1, items.length);
    const barW = Math.min(26, groupW * 0.30);

    items.forEach(function (it, i) {
      const gx = pad.left + i * groupW + groupW / 2;
      const hA = (it.a / maxPct) * ch;
      const hB = (it.b / maxPct) * ch;

      const rA = svgEl("rect", { x: gx - barW - 2, y: pad.top + ch - hA, width: barW, height: Math.max(1, hA), rx: 3, fill: colorA, style: "cursor:pointer" });
      const rB = svgEl("rect", { x: gx + 2, y: pad.top + ch - hB, width: barW, height: Math.max(1, hB), rx: 3, fill: colorB, style: "cursor:pointer" });

      [rA, rB].forEach(function (el) {
        el.addEventListener("mousemove", function (evt) {
          showTooltip(evt, it.title, [
            it.aName + ": <strong>" + fmtPct(it.a) + "</strong>",
            it.bName + ": <strong>" + fmtPct(it.b) + "</strong>",
            it.extra
          ]);
        });
        el.addEventListener("mouseleave", hideTooltip);
      });

      svg.appendChild(rA);
      svg.appendChild(rB);
      svg.appendChild(svgEl("text", { x: gx - barW / 2 - 2, y: pad.top + ch - hA - 4, "text-anchor": "middle", fill: "#334155", "font-size": 9.5, "font-weight": 600 }, it.a.toFixed(0) + "%"));
      svg.appendChild(svgEl("text", { x: gx + barW / 2 + 2, y: pad.top + ch - hB - 4, "text-anchor": "middle", fill: "#334155", "font-size": 9.5, "font-weight": 600 }, it.b.toFixed(0) + "%"));

      const lines = it.label.split("\n");
      lines.forEach(function (ln, li) {
        svg.appendChild(svgEl("text", { x: gx, y: pad.top + ch + 15 + li * 12, "text-anchor": "middle", fill: "#475569", "font-size": 10.5, "font-weight": 600 }, ln));
      });
    });
    container.appendChild(svg);
  }

  function renderPriceTiers() {
    const tiers = state.data.priceTiers;
    const container = document.getElementById("chart-price-tiers");
    container.innerHTML = "";

    const W = 540, H = 230;
    const pad = { top: 22, right: 50, bottom: 34, left: 48 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    const maxPct = Math.max.apply(null, tiers.map(function (t) { return t.revenuePct; }).concat([10])) * 1.18;
    const maxQty = Math.max.apply(null, tiers.map(function (t) { return t.avgQtyPerLine; }).concat([5])) * 1.18;
    const svg = createSvg(W, H);

    for (let i = 0; i <= 4; i++) {
      const p = (maxPct * i) / 4;
      const y = pad.top + ch - (p / maxPct) * ch;
      svg.appendChild(svgEl("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0", "stroke-dasharray": i === 0 ? "" : "3 3" }));
      svg.appendChild(svgEl("text", { x: pad.left - 6, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 10.5 }, p.toFixed(0) + "%"));
      const qTick = (maxQty * i) / 4;
      svg.appendChild(svgEl("text", { x: W - pad.right + 6, y: y + 4, "text-anchor": "start", fill: "#d97706", "font-size": 10.5 }, qTick.toFixed(0) + "u"));
    }

    const step = cw / Math.max(1, tiers.length);
    const bw = Math.min(52, step * 0.54);
    const linePts = [];

    tiers.forEach(function (t, i) {
      const cx = pad.left + i * step + step / 2;
      const x = cx - bw / 2;
      const bh = (t.revenuePct / maxPct) * ch;
      const y = pad.top + ch - bh;
      const bar = svgEl("rect", { x: x, y: y, width: bw, height: Math.max(2, bh), rx: 5, fill: "#1A3C2B", opacity: 0.9, style: "cursor:pointer" });
      bar.addEventListener("mousemove", function (evt) {
        showTooltip(evt, "Unit Price: " + t.tier, [
          "Revenue Share: <strong>" + fmtPct(t.revenuePct) + "</strong> (" + fmtCurrency(t.revenue) + ")",
          "Avg Qty / Line: <strong>" + t.avgQtyPerLine.toFixed(1) + " units</strong>",
          "Line Items: <strong>" + fmtInt(t.lineItems) + "</strong>"
        ]);
      });
      bar.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(bar);
      svg.appendChild(svgEl("text", { x: cx, y: y - 5, "text-anchor": "middle", fill: "#1A3C2B", "font-size": 10, "font-weight": 700 }, fmtPct(t.revenuePct)));
      svg.appendChild(svgEl("text", { x: cx, y: pad.top + ch + 18, "text-anchor": "middle", fill: "#475569", "font-size": 10.5, "font-weight": 600 }, t.tier));

      const qy = pad.top + ch - (t.avgQtyPerLine / maxQty) * ch;
      linePts.push({ x: cx, y: qy, t: t });
    });

    if (linePts.length > 1) {
      const pathD = linePts.map(function (p, i) { return (i === 0 ? "M " : "L ") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
      svg.appendChild(svgEl("path", { d: pathD, fill: "none", stroke: "#d97706", "stroke-width": 2.4, "stroke-dasharray": "4 3" }));
    }
    linePts.forEach(function (p) {
      const dot = svgEl("circle", { cx: p.x, cy: p.y, r: 4.5, fill: "#ffffff", stroke: "#d97706", "stroke-width": 2.2, style: "cursor:pointer" });
      dot.addEventListener("mousemove", function (evt) {
        showTooltip(evt, "Unit Price: " + p.t.tier, [
          "Avg Qty / Line: <strong>" + p.t.avgQtyPerLine.toFixed(1) + " units</strong>",
          "Revenue Share: <strong>" + fmtPct(p.t.revenuePct) + "</strong> (" + fmtCurrency(p.t.revenue) + ")"
        ]);
      });
      dot.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(dot);
    });

    container.appendChild(svg);

    document.querySelector("#price-tier-table tbody").innerHTML = tiers.map(function (t) {
      return "<tr>" +
        "<td><strong>" + escapeHtml(t.tier) + "</strong></td>" +
        '<td class="num">' + fmtInt(t.lineItems) + "</td>" +
        '<td class="num">' + t.avgQtyPerLine.toFixed(1) + "</td>" +
        '<td class="num">' + fmtCurrency(t.revenue) + "</td>" +
        '<td class="num"><strong>' + fmtPct(t.revenuePct) + "</strong></td>" +
        "</tr>";
    }).join("");
  }

  // ---------- TAB 3: PREDICTIVE ----------
  function renderPredictive() {
    const fm = state.data.predictive.y2011Series;
    const projTotal = fm.forecast.reduce(function (sum, f) { return sum + (Number(f.ols) || 0); }, 0);

    document.getElementById("forecast-metrics").innerHTML = [
      { k: "Projected Monthly Growth", v: (fm.slope >= 0 ? "+" : "") + fmtCompactCurrency(fm.slope) + " / mo" },
      { k: "Projected Jan–Mar 2012 Revenue", v: fmtCurrency(projTotal) }
    ].map(function (m) {
      return '<div class="model-metric-item"><span>' + m.k + "</span><strong>" + m.v + "</strong></div>";
    }).join("");

    renderForecastChart(fm);
  }

  function renderForecastChart(fm) {
    const container = document.getElementById("chart-forecast");
    container.innerHTML = "";
    if (!fm.actual.length) {
      container.innerHTML = '<p class="muted">Not enough monthly points to build forecast.</p>';
      return;
    }

    const totalPts = fm.actual.length + fm.forecast.length;
    const W = 960, H = 330;
    const pad = { top: 24, right: 28, bottom: 50, left: 76 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;

    const allVals = [];
    fm.actual.forEach(function (a) { allVals.push(a.actual, a.ols); });
    fm.forecast.forEach(function (f) { allVals.push(f.ols); });
    const maxV = Math.max.apply(null, allVals.concat([1])) * 1.1;

    const svg = createSvg(W, H);
    const stepX = cw / Math.max(1, totalPts);
    function px(idx) { return pad.left + idx * stepX + stepX / 2; }
    function py(val) { return pad.top + ch - (Math.max(0, val) / maxV) * ch; }

    // Forecast Zone shading
    const splitX = pad.left + fm.actual.length * stepX;
    svg.appendChild(svgEl("rect", { x: splitX, y: pad.top, width: W - pad.right - splitX, height: ch, fill: "#f0fdf4" }));
    svg.appendChild(svgEl("line", { x1: splitX, y1: pad.top, x2: splitX, y2: pad.top + ch, stroke: "#86efac", "stroke-dasharray": "4 4", "stroke-width": 1.5 }));
    svg.appendChild(svgEl("text", { x: splitX + 8, y: pad.top + 14, fill: "#065f46", "font-size": 10.5, "font-weight": 700 }, "Jan–Mar 2012 Projection →"));

    // Y Grid
    for (let i = 0; i <= 5; i++) {
      const v = (maxV * i) / 5;
      const y = py(v);
      svg.appendChild(svgEl("line", { x1: pad.left, y1: y, x2: W - pad.right, y2: y, stroke: "#e2e8f0", "stroke-dasharray": i === 0 ? "" : "3 3" }));
      svg.appendChild(svgEl("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#64748b", "font-size": 11 }, fmtCompactCurrency(v)));
    }

    // Linear Trend line across historical
    const olsD = fm.actual.map(function (a, i) {
      return (i === 0 ? "M " : "L ") + px(i).toFixed(1) + " " + py(a.ols).toFixed(1);
    }).join(" ");
    svg.appendChild(svgEl("path", { d: olsD, fill: "none", stroke: "#d97706", "stroke-width": 2.2, "stroke-dasharray": "6 4" }));

    // Actual Line
    const actD = fm.actual.map(function (a, i) {
      return (i === 0 ? "M " : "L ") + px(i).toFixed(1) + " " + py(a.actual).toFixed(1);
    }).join(" ");
    svg.appendChild(svgEl("path", { d: actD, fill: "none", stroke: "#1A3C2B", "stroke-width": 2.6 }));

    // Projection Line (connecting last actual to projected points)
    if (fm.forecast.length > 0) {
      const lastIdx = fm.actual.length - 1;
      const fcD = "M " + px(lastIdx).toFixed(1) + " " + py(fm.actual[lastIdx].actual).toFixed(1) + " " +
        fm.forecast.map(function (f, i) {
          return "L " + px(fm.actual.length + i).toFixed(1) + " " + py(f.ols).toFixed(1);
        }).join(" ");
      svg.appendChild(svgEl("path", { d: fcD, fill: "none", stroke: "#16a34a", "stroke-width": 2.8, "stroke-dasharray": "5 3" }));
    }

    // Dots + tooltips
    fm.actual.forEach(function (a, i) {
      const dot = svgEl("circle", { cx: px(i), cy: py(a.actual), r: 4, fill: "#ffffff", stroke: "#1A3C2B", "stroke-width": 2.2, style: "cursor:pointer" });
      dot.addEventListener("mousemove", function (evt) {
        showTooltip(evt, "Historical · " + a.month, [
          "Actual Revenue: <strong>" + fmtCurrency(a.actual) + "</strong>",
          "Linear Trend: <strong>" + fmtCurrency(a.ols) + "</strong>"
        ]);
      });
      dot.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(dot);
    });

    fm.forecast.forEach(function (f, i) {
      const idx = fm.actual.length + i;
      const dot = svgEl("circle", { cx: px(idx), cy: py(f.ols), r: 5, fill: "#16a34a", stroke: "#ffffff", "stroke-width": 2, style: "cursor:pointer" });
      dot.addEventListener("mousemove", function (evt) {
        showTooltip(evt, "Projection · " + f.month, [
          "Projected Revenue: <strong>" + fmtCurrency(f.ols) + "</strong>"
        ]);
      });
      dot.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(dot);
    });

    // X Labels
    const allMonths = fm.actual.map(function (a) { return a.month; }).concat(fm.forecast.map(function (f) { return f.month; }));
    const labelEvery = allMonths.length > 16 ? 2 : 1;
    allMonths.forEach(function (m, i) {
      if (i % labelEvery !== 0 && i < fm.actual.length) return;
      const x = px(i);
      svg.appendChild(svgEl("text", {
        x: x, y: pad.top + ch + 18,
        transform: "rotate(-28 " + x + " " + (pad.top + ch + 18) + ")",
        "text-anchor": "end",
        fill: i >= fm.actual.length ? "#16a34a" : "#475569",
        "font-size": 10.5,
        "font-weight": i >= fm.actual.length ? 700 : 400
      }, m));
    });

    container.appendChild(svg);
  }

  // ---------- TAB 4: PRESCRIPTIVE ----------
  function renderPrescriptive() {
    const pm = state.data.prescriptiveMetrics;
    const fc = state.data.predictive.y2011Series;
    const nextMonthProj = fc.forecast.length ? "£" + Math.round(fc.forecast[0].ols).toLocaleString("en-GB") : "£322,852";

    const recs = [
      {
        badge: "Top Opportunity",
        stripPct: 84,
        stripClass: "",
        title: "Grow Outside the UK",
        finding: "The UK brings in " + fmtPct(pm.ukSharePct) + " of revenue, while overseas orders average " +
          fmtCurrency(pm.nonUkAov) + " per order (led by Ireland at £97,484.93).",
        nextStep: "Offer bulk/wholesale deals and clearer shipping options for buyers in Ireland, the Netherlands, Germany, and France.",
        goal: "More overseas sales",
        focus: "Ireland & Europe"
      },
      {
        badge: "High Impact",
        stripPct: 82,
        stripClass: "emerald",
        title: "Keep Repeat & VIP Buyers",
        finding: "Repeat, loyal, and VIP customers (" + fmtPct(pm.repeatPlusCustPct) + " of buyers) make up " +
          fmtPct(pm.repeatPlusRevPct) + " of total revenue.",
        nextStep: "Send friendly reorder reminders after a customer’s first order and give extra perks or discounts to frequent buyers.",
        goal: "Higher repeat orders",
        focus: "Repeat & VIP buyers"
      },
      {
        badge: "Timing",
        stripPct: 76,
        stripClass: "amber",
        title: "Stock Up Before Busy Months",
        finding: "Sales peaked in September 2011 (" + fmtCurrency(pm.peakMonthRev) + ") and dropped in December 2011 (" +
          fmtCurrency(pm.low2011Rev) + "), with the 2011 trend pointing toward " + nextMonthProj + ".",
        nextStep: "Bring in extra stock earlier before peak months and run bundle deals during quieter months.",
        goal: "Avoid running out of stock",
        focus: "Busy vs. quiet months"
      },
      {
        badge: "Quick Win",
        stripPct: 80,
        stripClass: "emerald",
        title: "Bundle Low-Price Best-Sellers",
        finding: "Items under £5.00 make up " + fmtPct(pm.sub5RevPct) + " of total revenue, led by top sellers like PAPER CRAFT and LITTLE BIRDIE.",
        nextStep: "Group popular low-cost items into value bundles or “frequently bought together” add-ons.",
        goal: "Larger average orders",
        focus: "Best-selling low-price items"
      }
    ];

    document.getElementById("prescriptive-cards").innerHTML = recs.map(function (r) {
      return '<article class="rx-card">' +
        '<div class="rx-header">' +
        '<span class="rx-tag">' + escapeHtml(r.badge) + "</span>" +
        "</div>" +
        '<h3 class="rx-title">' + escapeHtml(r.title) + "</h3>" +
        '<div class="rx-strip"><div class="rx-strip-fill ' + r.stripClass + '" style="width:' + r.stripPct + '%"></div></div>' +
        '<div class="rx-block"><strong>Finding:</strong> ' + escapeHtml(r.finding) + "</div>" +
        '<div class="rx-block"><strong>Next Step:</strong> ' + escapeHtml(r.nextStep) + "</div>" +
        '<div class="rx-footer">' +
        '<span><strong>Goal:</strong> ' + escapeHtml(r.goal) + "</span>" +
        '<span><strong>Focus:</strong> ' + escapeHtml(r.focus) + "</span>" +
        "</div>" +
        "</article>";
    }).join("");
  }

  // ---------- Interactions & Events ----------
  const TAB_TITLES = {
    overview: "Performance Summary",
    descriptive: "1. Descriptive Analytics",
    diagnostic: "2. Diagnostic Analytics",
    predictive: "3. Predictive Analytics",
    prescriptive: "4. Prescriptive Action Plan"
  };

  function activateTab(tabName) {
    state.activeTab = tabName;
    const titleEl = document.getElementById("page-title");
    if (titleEl && TAB_TITLES[tabName]) {
      titleEl.textContent = TAB_TITLES[tabName];
    }
    const topHeader = document.getElementById("main-top-header");
    if (topHeader) {
      topHeader.classList.toggle("hidden", tabName === "prescriptive");
    }
    const banner = document.getElementById("active-filter-banner");
    if (banner) {
      const isFiltered = state.countryFilter !== "ALL" || state.scopeFilter !== "ALL";
      banner.classList.toggle("hidden", tabName === "prescriptive" || !isFiltered);
    }
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(function (panel) {
      panel.classList.toggle("active", panel.id === "tab-" + tabName);
    });
  }

  function applyCountryFilter(country) {
    state.countryFilter = country || "ALL";
    loadDashboard();
  }

  function bindSegmented(containerId, attr, onChange) {
    const wrap = document.getElementById(containerId);
    wrap.querySelectorAll(".seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        wrap.querySelectorAll(".seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        onChange(btn.getAttribute(attr));
      });
    });
  }

  function initEvents() {
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activateTab(btn.getAttribute("data-tab"));
      });
    });

    document.getElementById("country-filter").addEventListener("change", function (e) {
      applyCountryFilter(e.target.value);
    });

    bindSegmented("scope-toggle", "data-scope", function (val) {
      state.scopeFilter = val;
      loadDashboard();
    });

    function resetFilters() {
      state.countryFilter = "ALL";
      state.scopeFilter = "ALL";
      document.querySelectorAll("#scope-toggle .seg-btn").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-scope") === "ALL");
      });
      loadDashboard();
    }

    document.getElementById("reset-filters-btn").addEventListener("click", resetFilters);
    document.getElementById("banner-clear-btn").addEventListener("click", resetFilters);

    bindSegmented("ts-metric-toggle", "data-metric", function (val) {
      state.tsMetric = val;
      renderTimeSeries();
    });

    bindSegmented("ts-style-toggle", "data-style", function (val) {
      state.tsStyle = val;
      renderTimeSeries();
    });

    bindSegmented("product-metric-toggle", "data-metric", function (val) {
      state.productMetric = val;
      renderTopProducts();
    });

    document.getElementById("exclude-uk-toggle").addEventListener("change", function (e) {
      state.excludeUk = e.target.checked;
      renderTopCountries();
    });

    bindSegmented("map-zoom-toggle", "data-zoom", function (val) {
      state.mapZoom = val;
      renderGeoMap();
    });

    document.getElementById("country-search").addEventListener("input", function (e) {
      state.countrySearch = e.target.value;
      renderCountryTable();
    });

    bindSegmented("heatmap-metric-toggle", "data-metric", function (val) {
      state.heatmapMetric = val;
      renderHeatmap();
    });

    document.getElementById("export-csv-btn").addEventListener("click", function (e) {
      if (state.staticMode) {
        e.preventDefault();
        downloadStaticCsv();
      }
    });
  }

  initEvents();
  loadDashboard().catch(function (err) {
    document.getElementById("meta-rows").textContent = "Failed to load API: " + err.message;
  });
})();
