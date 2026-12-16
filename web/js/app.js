/**
 * Red Sky 86 F1 — Enterprise Agronomic & Real-Time Cashflow Application Controller
 * Connects to FastAPI + Watchdog SSE (/api/events) for real-time disk synchronization,
 * with seamless fallback to window.REDSKY86_SNAPSHOT when opened offline via file://.
 */
(function () {
  "use strict";

  const IS_HTTP = window.location.protocol.startsWith("http");
  let STATE = window.REDSKY86_SNAPSHOT || null;
  let isLiveConnected = false;
  let activeView = "executive";
  let cashflowDebounceTimer = null;

  const charts = {
    execHarvest: null,
    execCash: null,
    cfWaterfall: null,
    cfDonut: null,
  };

  const VIEW_META = {
    executive: {
      title: "Executive Command Center",
      sub: "Real-time 100-ha production forecast, 10-zone spatial block health & commercial treasury overview",
    },
    cleaning: {
      title: "Automated Dataset Cleaning & QA Audit Studio",
      sub: "334-column raw field Excel parser, 15 automated repair rules & cell-level traceability",
    },
    cashflow: {
      title: "Real-System Commercial Cashflow & Treasury Workstation",
      sub: "Graded packout revenue, stage-timed nutrient & labor OPEX, receivable lags, sensitivity & actual ledger",
    },
    blocks: {
      title: "113-Block Agronomic Explorer & Live Field Entry",
      sub: "98 planted blocks + 15 idle reserve blocks — click any block to update measurements or plant live",
    },
    ml: {
      title: "Physics-Decomposed ML Yield Engine & Soil Lab Evidence",
      sub: "Category-separated ExtraTrees / RandomForest 5-fold validation, live predictor & DSSA lab optimization",
    },
    files: {
      title: "Real-Time File Watcher & Project Sync Manifest",
      sub: "Live SHA-256 file integrity monitor, Watchdog event stream & synchronized Master Excel exports",
    },
  };

  const PARAM_GROUPS = [
    {
      title: "1. Market Pricing & Packhouse Grading",
      fields: [
        { key: "selling_price_grade_a", label: "Grade A Fresh Price", sub: "USD / kg wholesale", step: "0.05" },
        { key: "selling_price_grade_b", label: "Grade B Process Price", sub: "USD / kg secondary", step: "0.05" },
        { key: "grade_a_share_pct", label: "Grade A Packout (%)", sub: "% of gross harvest", step: "1" },
        { key: "grade_b_share_pct", label: "Grade B Packout (%)", sub: "Remainder = shrink/cull", step: "1" },
      ],
    },
    {
      title: "2. Fertilizer & Amendment Costs",
      fields: [
        { key: "urea_cost_kg", label: "Urea (46-0-0)", sub: "USD / kg (26.5 kg/1000m2)", step: "0.02" },
        { key: "npk_cost_kg", label: "NPK 16-16-8", sub: "USD / kg (60.0 kg/1000m2)", step: "0.02" },
        { key: "dap_cost_kg", label: "DAP (18-46-0)", sub: "USD / kg (10.0 kg/1000m2)", step: "0.02" },
        { key: "kcl_cost_kg", label: "KCl Potash", sub: "USD / kg (40.0 kg/1000m2)", step: "0.02" },
        { key: "manure_cost_m3", label: "Composted Manure", sub: "USD / m3 (2.5 m3/1000m2)", step: "0.50" },
        { key: "lime_cost_kg", label: "Agri Lime (Guide)", sub: "USD / kg ($0 if Soil-Adj)", step: "0.02" },
        { key: "super_p_cost_kg", label: "Super-P (Guide)", sub: "USD / kg ($0 if Soil-Adj)", step: "0.02" },
      ],
    },
    {
      title: "3. Establishment, IPM & Field Labor",
      fields: [
        { key: "seed_nursery_ha", label: "F1 Seed & Nursery", sub: "USD / ha (0 DAT)", step: "20" },
        { key: "land_prep_mulch_drip_ha", label: "Beds, Mulch & Drip", sub: "USD / ha (0 DAT)", step: "20" },
        { key: "crop_protection_irrigation_ha", label: "IPM, Ca(NO3)2 & Water", sub: "USD / ha (3-mo active)", step: "20" },
        { key: "field_maintenance_labor_ha", label: "Field Maint. & QA Labor", sub: "USD / ha (3-mo active)", step: "20" },
      ],
    },
    {
      title: "4. Variable Harvest, Overhead & Treasury",
      fields: [
        { key: "harvest_picking_packing_kg", label: "Picking & Packing", sub: "USD / gross kg picked", step: "0.01" },
        { key: "fixed_monthly_overhead_usd", label: "Fixed Farm Overhead", sub: "USD / month (mgmt/admin)", step: "500" },
        { key: "opening_cash_usd", label: "Opening Cash Reserve", sub: "USD starting treasury", step: "10000" },
      ],
    },
  ];

  /* ---------------- Formatting Helpers ---------------- */
  const fmtNum = (v, d = 1) =>
    Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtInt = (v) => Math.round(Number(v || 0)).toLocaleString("en-US");
  const fmtUsd = (v, d = 0) => {
    const n = Number(v || 0);
    const abs = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    return n < -0.005 ? `($${abs})` : `$${abs}`;
  };

  function showToast(title, body, color = "#22c55e") {
    const stack = document.getElementById("toastStack");
    if (!stack) return;
    const el = document.createElement("div");
    el.className = "toast";
    el.style.borderLeftColor = color;
    el.innerHTML = `<strong>${title}</strong><span>${body}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 250);
    }, 4200);
  }

  function setSyncPill(mode, label) {
    const pill = document.getElementById("liveSyncPill");
    const txt = document.getElementById("liveSyncText");
    pill.classList.remove("offline", "syncing");
    if (mode === "offline") pill.classList.add("offline");
    if (mode === "syncing") pill.classList.add("syncing");
    txt.textContent = label;
  }

  /* ---------------- Navigation ---------------- */
  window.switchView = function (viewName) {
    activeView = viewName;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === viewName));
    document.querySelectorAll(".view-panel").forEach((p) => p.classList.toggle("active", p.id === `view-${viewName}`));
    const meta = VIEW_META[viewName] || VIEW_META.executive;
    document.getElementById("activeViewTitle").textContent = meta.title;
    document.getElementById("activeViewSubtitle").textContent = meta.sub;
    renderActiveCharts();
  };

  /* ---------------- Active Scale Helper ---------------- */
  function getActiveScale() {
    const ctrl = STATE.cashflow.scenario_controls;
    const dMult = ctrl.density_mode === "Double Row" ? 1.0 : 36000.0 / 48000.0;
    const sMult =
      ctrl.yield_scenario === "Conservative"
        ? (1.5 * 0.85) / 1.55
        : ctrl.yield_scenario === "Optimistic"
        ? (1.6 * 1.15) / 1.55
        : 1.0;
    return dMult * sMult;
  }

  /* ---------------- Sync Global Controls ---------------- */
  function syncHeaderControlsFromState() {
    const ctrl = STATE.cashflow.scenario_controls;
    document.getElementById("gDensity").value = ctrl.density_mode;
    document.getElementById("gScenario").value = ctrl.yield_scenario;
    document.getElementById("gFert").value = ctrl.fertilizer_regime;
    document.getElementById("gIdle").value = String(Boolean(ctrl.simulate_idle_blocks));

    document.getElementById("cfPricingMode").value = ctrl.pricing_mode;
    document.getElementById("cfPaymentTerms").value = ctrl.payment_terms;
    document.getElementById("cfHarvestCurve").value = ctrl.harvest_curve;

    // Sidebar badges
    document.getElementById("badgeAnomalies").textContent = fmtInt(STATE.data_quality.total_anomalies_repaired);
    document.getElementById("badgeBlocks").textContent = fmtInt(STATE.blocks.length);
    document.getElementById("badgeFiles").textContent = fmtInt((STATE.files_manifest || []).length);
    const netK = Math.round(STATE.cashflow.totals.net_cashflow_usd / 1000);
    document.getElementById("badgeNetCf").textContent = netK >= 0 ? `+$${fmtInt(netK)}k` : `-$${fmtInt(Math.abs(netK))}k`;

    if (!IS_HTTP) {
      document.getElementById("lnkDownloadMasterXlsx").href = "../exports/RedSky86_Master_Cashflow_Workbook.xlsx";
      document.getElementById("lnkDownloadCleanXlsx").href = "../data/cleaned/QAQC_Chili_Farm_Cleaned.xlsx";
    }
  }

  /* ---------------- Render View 1: Executive Command ---------------- */
  function renderExecutiveView() {
    const t = STATE.cashflow.totals;
    const dq = STATE.data_quality;
    const ctrl = STATE.cashflow.scenario_controls;

    const kpis = [
      {
        label: "Active Planted Area",
        tag: `${t.blocks_planted} Blocks`,
        val: `${fmtNum(t.ha_planted, 2)} ha`,
        sub: ctrl.simulate_idle_blocks ? "Includes +15 simulated idle blocks" : "15 blocks (13.27 ha) held in reserve",
        cls: "",
        accent: "",
      },
      {
        label: "Forecast Gross Harvest",
        tag: `${fmtNum(t.yield_tonnes_per_ha, 1)} t/ha`,
        val: `${fmtNum(t.gross_harvest_tonnes, 1)} t`,
        sub: `Peak ${t.peak_harvest_month}: ${fmtNum(t.peak_harvest_tonnes, 1)} t`,
        cls: "",
        accent: "accent-emerald",
      },
      {
        label: "Gross Cash Collections",
        tag: `$${fmtNum(t.blended_selling_price_kg, 2)}/kg`,
        val: fmtUsd(t.cash_inflow_usd),
        sub: `Preset: ${STATE.cashflow.active_preset}`,
        cls: t.cash_inflow_usd > 0 ? "pos" : "",
        accent: "accent-blue",
      },
      {
        label: "Full-Cycle Net Cash Flow",
        tag: `${fmtNum(t.net_margin_pct, 1)}% Margin`,
        val: fmtUsd(t.net_cashflow_usd),
        sub: `Break-Even: $${fmtNum(t.break_even_price_kg, 2)}/kg · ROI ${fmtNum(t.roi_on_cost_pct, 1)}%`,
        cls: t.net_cashflow_usd > 0 ? "pos" : t.net_cashflow_usd < 0 ? "neg" : "",
        accent: t.net_cashflow_usd >= 0 ? "accent-emerald" : "accent-red",
      },
      {
        label: "Working Capital Drawdown",
        tag: `Payback ${t.payback_month}`,
        val: fmtUsd(t.peak_working_capital_deficit_usd),
        sub: `Self-funded trough in ${t.working_capital_trough_month}`,
        cls: t.peak_working_capital_deficit_usd < 0 ? "neg" : "",
        accent: "accent-amber",
      },
      {
        label: "Soil-Test Amendment Cut",
        tag: `-${fmtNum(t.soil_avoided_pct, 1)}% Mass`,
        val: `${fmtNum(t.soil_avoided_tonnes, 1)} t`,
        sub: `Direct Spend Saved: ${fmtUsd(t.soil_savings_usd)}`,
        cls: "pos",
        accent: "accent-emerald",
      },
    ];

    document.getElementById("execKpiStrip").innerHTML = kpis
      .map(
        (k) => `<div class="kpi-card ${k.accent}">
          <div class="kpi-top"><span class="kpi-label">${k.label}</span><span class="kpi-tag">${k.tag}</span></div>
          <div class="kpi-val ${k.cls}">${k.val}</div>
          <div class="kpi-sub">${k.sub}</div>
        </div>`
      )
      .join("");

    // Spatial 10-Zone x 113-Block Map
    const scale = getActiveScale();
    const byZone = {};
    for (let z = 1; z <= 10; z++) byZone[z] = [];
    STATE.blocks.forEach((b) => {
      if (!byZone[b.zone]) byZone[b.zone] = [];
      byZone[b.zone].push(b);
    });

    document.getElementById("spatialZoneGrid").innerHTML = Object.keys(byZone)
      .map((zk) => {
        const z = Number(zk);
        const list = byZone[z];
        const cat = z % 2 === 1 ? "Cat A" : "Cat B";
        const zTonnes = list.reduce((acc, b) => acc + (b.planted ? (b.harvest_kg_base_double * scale) / 1000 : 0), 0);
        const tiles = list
          .map((b) => {
            const bTonnes = b.planted ? (b.harvest_kg_base_double * scale) / 1000 : 0;
            const cls = b.planted ? `qc-${b.qc_band}` : "idle-tile";
            const ovCls = b.is_overridden ? "overridden-tile" : "";
            const tip = b.planted
              ? `${b.block_id} (Zone ${b.zone}) | Planted ${b.planting_date} | Surv: ${b.survival_pct}% (${b.qc_band}) | Forecast: ${fmtNum(bTonnes, 1)} t`
              : `${b.block_id} (Zone ${b.zone}) | Unplanted Reserve — Click to plant or simulate`;
            return `<div class="blk-tile ${cls} ${ovCls}" title="${tip}" onclick="window.openBlockModal('${b.block_id}')">
              ${b.block_id}
              <small>${b.planted ? fmtNum(bTonnes, 1) + "t" : "Idle"}</small>
            </div>`;
          })
          .join("");
        return `<div class="zone-lane">
          <div class="zone-lane-hdr">
            <span>Zone ${z} &middot; ${cat}</span>
            <span class="zone-lane-sub">${fmtNum(zTonnes, 1)} t (${list.filter((x) => x.planted).length}/${list.length})</span>
          </div>
          <div class="block-tiles">${tiles}</div>
        </div>`;
      })
      .join("");

    // Diagnostics
    document.getElementById("execDiagnostics").innerHTML = `
      <div class="callout warn">
        <strong>Pre-Harvest Working Capital Gap (Jun&ndash;Aug 2026)</strong>
        64 of 98 planted blocks (65.3%), 1,416 m&sup3; basal manure, and establishment outlays occur before the first September harvest pick. Peak self-funded cash deficit reaches <strong>${fmtUsd(t.peak_working_capital_deficit_usd)}</strong> in <strong>${t.working_capital_trough_month}</strong>, reaching payback in <strong>${t.payback_month}</strong>.
      </div>
      <div class="callout">
        <strong>DSSA Soil Lab Optimization (${fmtNum(t.soil_avoided_tonnes, 1)} t / ${fmtUsd(t.soil_savings_usd)} Saved)</strong>
        Fields A1 &amp; A2 test at pH 7.11&ndash;7.16 and Bray-II P 155&ndash;173 ppm, justifying zero basal Lime (95.4 t) and zero Super-P (34.7 t) while preserving KCl potash and foliar Ca(NO3)2 sprays.
      </div>
      <div class="callout alert">
        <strong>Agronomic Performance Hotspots &amp; Data Integrity</strong>
        (1) Cat B Zones 8 &amp; 10 average 7.5&ndash;7.6 marketable fruits/plant; (2) Zone 1 averages 77.9% 7-DAT survival; (3) Automated ETL repaired <strong>${fmtInt(dq.total_anomalies_repaired)}</strong> raw Excel anomalies across ${dq.issue_types_detected} rules.
      </div>
    `;

    // Zone Summary Table
    const blendedP = t.blended_selling_price_kg;
    let totP = 0, totI = 0, totHa = 0, totHarv = 0, totRev = 0;
    const zRows = STATE.ml_model.zone_summary
      .map((z) => {
        const baseT = z.tot_tonnes_base * scale;
        const idleT = ctrl.simulate_idle_blocks ? z.idle_potential_tonnes * scale : 0;
        const actT = baseT + idleT;
        const actHa = z.ha + (ctrl.simulate_idle_blocks ? z.idle_ha : 0);
        const rev = actT * 1000 * blendedP;
        totP += z.blocks;
        totI += z.idle_blocks;
        totHa += actHa;
        totHarv += actT;
        totRev += rev;
        return `<tr>
          <td><strong>Zone ${z.zone}</strong></td>
          <td>${z.category.replace("_", " ")}</td>
          <td>${z.blocks}</td>
          <td>${z.idle_blocks > 0 ? `<span class="badge badge-UNVERIFIED">${z.idle_blocks} idle</span>` : "0"}</td>
          <td>${fmtNum(actHa, 2)}</td>
          <td>${fmtNum(z.surv_pct, 1)}%</td>
          <td>${fmtNum(z.mkt_fruits, 2)}</td>
          <td>${fmtNum(z.sfv_cm3, 3)}</td>
          <td>${fmtNum(z.yri_pct, 1)}%</td>
          <td><strong>${fmtNum(actT, 1)}</strong></td>
          <td><strong>${fmtUsd(rev)}</strong></td>
        </tr>`;
      })
      .join("");

    document.querySelector("#execZoneTable tbody").innerHTML =
      zRows +
      `<tr class="tot-row">
        <td>TOTAL</td><td>All 10 Zones</td><td>${totP}</td><td>${totI}</td>
        <td>${fmtNum(totHa, 2)}</td><td>87.3%</td><td>&mdash;</td><td>&mdash;</td><td>&mdash;</td>
        <td>${fmtNum(totHarv, 1)}</td><td>${fmtUsd(totRev)}</td>
      </tr>`;
  }

  /* ---------------- Render View 2: Dataset Cleaning Studio ---------------- */
  function renderCleaningView() {
    const dq = STATE.data_quality;
    const kpis = [
      { label: "Raw Cells Audited", tag: `${dq.total_raw_rows_scanned} Rows`, val: fmtInt(dq.total_raw_cells_scanned), sub: `Workbook: ${dq.source_workbook}`, accent: "accent-blue" },
      { label: "Anomalies Repaired", tag: `${dq.issue_types_detected} Rules`, val: fmtInt(dq.total_anomalies_repaired), sub: `Raw Cell Integrity: ${dq.raw_cell_integrity_pct}%`, accent: "accent-amber" },
      { label: "Orphan Spacer Rows", tag: "Quarantined", val: fmtInt(dq.orphan_rows_quarantined), sub: "Excluded from block features", accent: "accent-red" },
      { label: "Post-Clean Schema Health", tag: `${dq.valid_farm_blocks} Blocks`, val: "100.0%", sub: `${dq.planted_blocks} planted + ${dq.unplanted_blocks} idle · ${dq.live_overrides_applied} live edits`, accent: "accent-emerald" },
    ];
    document.getElementById("cleanKpiStrip").innerHTML = kpis
      .map(
        (k) => `<div class="kpi-card ${k.accent}">
          <div class="kpi-top"><span class="kpi-label">${k.label}</span><span class="kpi-tag">${k.tag}</span></div>
          <div class="kpi-val">${k.val}</div>
          <div class="kpi-sub">${k.sub}</div>
        </div>`
      )
      .join("");

    document.getElementById("cleanStageFunnel").innerHTML = dq.stage_funnel
      .map(
        (f) => `<div class="bar-metric-row">
          <span><strong>${f.dat}</strong> &middot; ${f.stage.replace(/^\d+[^\s]*\s/, "")}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${f.pct_of_farm}%"></div></div>
          <span class="mono" style="text-align:right"><strong>${f.blocks}</strong> (${f.pct_of_farm}%)</span>
        </div>`
      )
      .join("");

    document.getElementById("cleanMetaSummary").innerHTML = `
      <strong>Active Raw Source:</strong> <code>data/raw/field_qaqc/${dq.source_workbook}</code> (Sheet: <code>${dq.source_sheet}</code>)<br/>
      <strong>Last Automated Clean:</strong> <span class="mono">${dq.cleaned_at}</span> &middot; Outputs synced to <code>data/cleaned/QAQC_Chili_Farm_Cleaned.xlsx</code>
    `;

    document.querySelector("#cleanRulesTable tbody").innerHTML = dq.issue_summary
      .map(
        (r) => `<tr>
          <td class="mono"><strong>${r.issue_code}</strong></td>
          <td><span class="badge badge-${r.severity}">${r.severity}</span></td>
          <td>${r.category}</td>
          <td class="mono"><strong>${fmtInt(r.affected_cells)}</strong></td>
          <td class="mono">${fmtInt(r.affected_rows)}</td>
          <td class="text-left mono" style="font-size:0.75rem;">${r.example_cells}</td>
          <td class="text-left">${r.handling_action}</td>
        </tr>`
      )
      .join("");

    // Populate rule filter dropdown once or preserve value
    const ruleSel = document.getElementById("cleanRuleFilter");
    const prevRule = ruleSel.value || "ALL";
    ruleSel.innerHTML =
      `<option value="ALL">All ${dq.issue_summary.length} Rules</option>` +
      dq.issue_summary.map((r) => `<option value="${r.issue_code}">${r.issue_code} (${r.affected_cells})</option>`).join("");
    ruleSel.value = prevRule;

    renderCleanEventsTable();
  }

  function renderCleanEventsTable() {
    const dq = STATE.data_quality;
    const sev = document.getElementById("cleanSevFilter").value;
    const rule = document.getElementById("cleanRuleFilter").value;
    const rows = (dq.sample_events || []).filter((e) => {
      if (sev !== "ALL" && e.severity !== sev) return false;
      if (rule !== "ALL" && e.issue_code !== rule) return false;
      return true;
    });

    document.querySelector("#cleanEventsTable tbody").innerHTML = rows
      .map(
        (e) => `<tr>
          <td class="mono"><strong>${e.cell_ref}</strong></td>
          <td class="mono">${e.block_id}</td>
          <td><span class="badge badge-${e.severity}">${e.severity}</span></td>
          <td class="mono" style="font-size:0.75rem;">${e.issue_code}</td>
          <td class="text-left mono" style="font-size:0.74rem; color:#991b1b;">${e.raw_value}</td>
          <td class="text-left mono" style="font-size:0.74rem; color:#166534;">${e.clean_value}</td>
          <td class="text-left">${e.detail}</td>
        </tr>`
      )
      .join("");
  }

  /* ---------------- Render View 3: Real-System Cashflow ---------------- */
  function buildCashflowInputsUI() {
    const cf = STATE.cashflow;
    const presets = cf.presets || {};
    document.getElementById("presetCardsBar").innerHTML = Object.keys(presets)
      .map((name) => {
        const pr = presets[name];
        const isAct = cf.active_preset === name ? "active" : "";
        return `<div class="preset-card ${isAct}" data-preset="${name}">
          <strong>${name}</strong>
          <span>${pr.description}</span>
        </div>`;
      })
      .join("");

    document.querySelectorAll(".preset-card").forEach((card) => {
      card.addEventListener("click", () => applyCashflowPreset(card.dataset.preset));
    });

    const p = cf.active_parameters;
    document.getElementById("cfParamGroups").innerHTML = PARAM_GROUPS.map(
      (g) => `<div class="param-box">
        <h4>${g.title}</h4>
        ${g.fields
          .map(
            (f) => `<div class="param-row">
              <label for="cfp_${f.key}">${f.label}<small>${f.sub}</small></label>
              <input type="number" id="cfp_${f.key}" data-param="${f.key}" step="${f.step}" min="0" value="${Number(p[f.key] || 0).toFixed(2)}" />
            </div>`
          )
          .join("")}
      </div>`
    ).join("");

    document.querySelectorAll("#cfParamGroups input[data-param]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const key = inp.dataset.param;
        STATE.cashflow.active_parameters[key] = Math.max(0, parseFloat(inp.value) || 0);
        scheduleCashflowUpdate({ active_parameters: { [key]: STATE.cashflow.active_parameters[key] } });
      });
    });
  }

  function renderCashflowView() {
    const cf = STATE.cashflow;
    const t = cf.totals;
    const rows = cf.monthly_rows;

    // Update preset highlight & input values if not focused
    document.querySelectorAll(".preset-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.preset === cf.active_preset);
    });
    Object.keys(cf.active_parameters).forEach((k) => {
      const el = document.getElementById(`cfp_${k}`);
      if (el && document.activeElement !== el) {
        el.value = Number(cf.active_parameters[k] || 0).toFixed(2);
      }
    });

    const kpis = [
      { label: "Realized Cash Collections", tag: `Blended $${fmtNum(t.blended_selling_price_kg, 2)}/kg`, val: fmtUsd(t.cash_inflow_usd), sub: `${fmtNum(t.salable_harvest_tonnes, 1)} t salable (${fmtNum(t.grade_a_tonnes, 1)} t Gr-A)`, cls: t.cash_inflow_usd > 0 ? "pos" : "", accent: "accent-emerald" },
      { label: "Total Operating Outflows", tag: `$${fmtInt(t.cost_per_ha_usd)}/ha`, val: fmtUsd(t.total_outflow_usd), sub: `Soil-Test Savings: ${fmtUsd(t.soil_savings_usd)}`, cls: "", accent: "accent-blue" },
      { label: "Net Operating Cash Flow", tag: `ROI ${fmtNum(t.roi_on_cost_pct, 1)}%`, val: fmtUsd(t.net_cashflow_usd), sub: `Net Margin: ${fmtNum(t.net_margin_pct, 1)}% · $${fmtInt(t.net_profit_per_ha_usd)}/ha`, cls: t.net_cashflow_usd > 0 ? "pos" : t.net_cashflow_usd < 0 ? "neg" : "", accent: t.net_cashflow_usd >= 0 ? "accent-emerald" : "accent-red" },
      { label: "Break-Even Price & Yield", tag: `${fmtNum(t.break_even_yield_t_ha, 1)} t/ha`, val: `$${fmtNum(t.break_even_price_kg, 2)} / kg`, sub: `Current Yield: ${fmtNum(t.yield_tonnes_per_ha, 1)} t/ha`, cls: "", accent: "accent-blue" },
      { label: "Peak Working Capital Need", tag: t.working_capital_trough_month, val: fmtUsd(t.peak_working_capital_deficit_usd), sub: `Self-funded payback: ${t.payback_month}`, cls: t.peak_working_capital_deficit_usd < 0 ? "neg" : "", accent: "accent-amber" },
      { label: "Ending Treasury Balance", tag: `Open ${fmtUsd(t.opening_cash_usd)}`, val: fmtUsd(t.ending_cash_usd), sub: `Lowest Reserve: ${fmtUsd(t.min_treasury_cash_usd)}`, cls: t.ending_cash_usd >= 0 ? "pos" : "neg", accent: "accent-emerald" },
    ];
    document.getElementById("cfKpiStrip").innerHTML = kpis
      .map(
        (k) => `<div class="kpi-card ${k.accent}">
          <div class="kpi-top"><span class="kpi-label">${k.label}</span><span class="kpi-tag">${k.tag}</span></div>
          <div class="kpi-val ${k.cls}">${k.val}</div>
          <div class="kpi-sub">${k.sub}</div>
        </div>`
      )
      .join("");

    // Monthly Statement Table
    const months = rows.map((r) => r.month);
    document.querySelector("#cfStatementTable thead").innerHTML =
      `<tr><th>Cashflow Line Item</th>${months.map((m) => `<th>${m}</th>`).join("")}<th>FULL CYCLE</th></tr>`;

    const mk = (lbl, fn, totV, fmt, cls = "") =>
      `<tr class="${cls}"><td>${lbl}</td>${rows.map((r) => `<td class="mono">${fmt(fn(r))}</td>`).join("")}<td class="mono">${fmt(totV)}</td></tr>`;

    document.querySelector("#cfStatementTable tbody").innerHTML = [
      `<tr class="sec-row"><td colspan="${months.length + 2}">1. Physical Planting, Graded Packout &amp; Nutrient Schedule</td></tr>`,
      mk("Blocks Planted", (r) => r.blocks_planted, t.blocks_planted, fmtInt),
      mk("Gross Chili Harvest (Tonnes)", (r) => r.gross_harvest_kg / 1000, t.gross_harvest_tonnes, (v) => fmtNum(v, 1), "tot-row"),
      mk("Salable Packout Grade A + B (Tonnes)", (r) => r.salable_harvest_kg / 1000, t.salable_harvest_tonnes, (v) => fmtNum(v, 1)),
      mk("Applied Dry Fertilizers (Tonnes)", (r) => r.dry_fert_active_kg / 1000, t.dry_fert_active_tonnes, (v) => fmtNum(v, 1)),
      mk("Soil-Test Avoided Amendments (Tonnes)", (r) => r.soil_avoided_kg / 1000, t.soil_avoided_tonnes, (v) => fmtNum(v, 1)),
      `<tr class="sec-row"><td colspan="${months.length + 2}">2. Commercial Operating Cash Flow &amp; Working Capital Treasury (USD)</td></tr>`,
      mk("Accrued Sales Revenue", (r) => r.accrued_revenue_usd, t.accrued_revenue_usd, fmtUsd),
      mk("Realized Cash Inflow (Collections)", (r) => r.cash_inflow_usd, t.cash_inflow_usd, fmtUsd, "tot-row"),
      mk("Chemical Fertilizers Outflow", (r) => r.chem_fert_cost_usd, t.chem_fert_cost_usd, fmtUsd),
      mk("Basal Organic Manure Outflow", (r) => r.manure_cost_usd, t.manure_cost_usd, fmtUsd),
      mk("F1 Seed &amp; 25-Day Nursery Outflow", (r) => r.seed_nursery_cost_usd, t.seed_nursery_cost_usd, fmtUsd),
      mk("Land Prep, Mulch &amp; Drip Outflow", (r) => r.land_prep_cost_usd, t.land_prep_cost_usd, fmtUsd),
      mk("IPM Crop Protection, Ca(NO3)2 &amp; Water", (r) => r.crop_prot_cost_usd, t.crop_prot_cost_usd, fmtUsd),
      mk("Field Maintenance &amp; QA Scouting Labor", (r) => r.maint_labor_cost_usd, t.maint_labor_cost_usd, fmtUsd),
      mk("Harvest Picking, Grading &amp; Packing", (r) => r.harvest_labor_cost_usd, t.harvest_labor_cost_usd, fmtUsd),
      mk("Fixed Farm Management &amp; Admin Overhead", (r) => r.fixed_overhead_cost_usd, t.fixed_overhead_cost_usd, fmtUsd),
      mk("Total Cash Outflows", (r) => r.total_outflow_usd, t.total_outflow_usd, fmtUsd, "tot-row"),
      mk("Monthly Net Operating Cash Flow", (r) => r.net_cashflow_usd, t.net_cashflow_usd, fmtUsd, "tot-row"),
      mk("Self-Funded Cumulative Cash (Ex-Reserve)", (r) => r.operating_cum_cash_usd, rows[rows.length - 1].operating_cum_cash_usd, fmtUsd),
      mk("Ending Treasury Cash Balance", (r) => r.cumulative_cash_usd, t.ending_cash_usd, fmtUsd, "tot-row"),
      mk("Soil-Test Direct Cost Savings ($)", (r) => r.soil_savings_usd, t.soil_savings_usd, fmtUsd),
    ].join("");

    // Sensitivity Matrix
    const pDeltas = cf.sensitivity_price_deltas || [-20, -10, 0, 10, 20];
    document.querySelector("#cfSensitivityTable thead").innerHTML =
      `<tr><th>Yield \\ Price Shock</th>${pDeltas.map((d) => `<th>${d === 0 ? "Base Price" : (d > 0 ? `+${d}% Price` : `${d}% Price`)}</th>`).join("")}</tr>`;
    document.querySelector("#cfSensitivityTable tbody").innerHTML = (cf.sensitivity_matrix || [])
      .map(
        (row) => `<tr>
          <td><strong>${row.yield_label}</strong></td>
          ${row.cells
            .map((c) => {
              const isBase = c.yield_delta_pct === 0 && c.price_delta_pct === 0;
              const cls = isBase ? "sens-cell-base" : c.net_cash_usd >= 0 ? "sens-cell-pos" : "sens-cell-neg";
              return `<td class="mono ${cls}">${fmtUsd(c.net_cash_usd)} <small style="opacity:0.75">(${c.margin_pct}%)</small></td>`;
            })
            .join("")}
        </tr>`
      )
      .join("");

    // Ledger Table
    const txs = cf.ledger_transactions || [];
    const ldgBody = document.querySelector("#ledgerTable tbody");
    if (txs.length === 0) {
      ldgBody.innerHTML = `<tr><td colspan="6" class="text-left" style="color:var(--text-muted); padding:14px;">No actual cash vouchers recorded yet. Use the form above to log real harvest receipts or supplier invoices.</td></tr>`;
    } else {
      ldgBody.innerHTML = txs
        .map(
          (tx) => `<tr>
            <td class="mono">${tx.date}</td>
            <td><span class="badge badge-${tx.type}">${tx.type}</span></td>
            <td>${tx.category}</td>
            <td class="text-left">${tx.description}</td>
            <td class="mono"><strong>${fmtUsd(tx.amount_usd, 2)}</strong></td>
            <td><button class="btn btn-sm" onclick="window.deleteLedgerTx('${tx.id}')">&#10005;</button></td>
          </tr>`
        )
        .join("");
    }
  }

  /* ---------------- Render View 4: Block Explorer ---------------- */
  function renderBlocksView() {
    const q = (document.getElementById("fBlkSearch").value || "").trim().toLowerCase();
    const cat = document.getElementById("fBlkCat").value;
    const zone = document.getElementById("fBlkZone").value;
    const qc = document.getElementById("fBlkQc").value;
    const scale = getActiveScale();
    const blendedP = STATE.cashflow.totals.blended_selling_price_kg;

    const filtered = STATE.blocks.filter((b) => {
      if (q && !b.block_id.toLowerCase().includes(q)) return false;
      if (cat !== "ALL" && b.category !== cat) return false;
      if (zone !== "ALL" && String(b.zone) !== zone) return false;
      if (qc !== "ALL" && b.qc_band !== qc) return false;
      return true;
    });

    document.getElementById("blkShowingCount").textContent = `Showing ${filtered.length} of ${STATE.blocks.length} blocks`;
    document.querySelector("#blocksExplorerTable tbody").innerHTML = filtered
      .map((b) => {
        const kg = b.planted ? b.harvest_kg_base_double * scale : 0;
        const rev = kg * blendedP;
        const ovBadge = b.is_overridden ? `<span class="badge badge-BLUE" style="margin-left:4px;">LIVE EDIT</span>` : "";
        return `<tr class="${b.planted ? "" : "idle-row"}">
          <td class="mono"><strong>${b.block_id}</strong>${ovBadge}</td>
          <td>Zone ${b.zone}</td>
          <td>${b.category}</td>
          <td class="mono">${b.planting_date}</td>
          <td>${b.tier}</td>
          <td><span class="badge badge-${b.qc_band}">${b.qc_band}</span></td>
          <td class="mono">${b.planted ? fmtNum(b.survival_pct, 1) + "%" : "&mdash;"}</td>
          <td class="mono">${b.height_cm != null ? fmtNum(b.height_cm, 1) + " cm" : "&mdash;"}</td>
          <td class="mono">${b.planted ? fmtNum(b.mkt_fruits, 2) : "&mdash;"}</td>
          <td class="mono">${b.planted ? fmtNum(b.sfv_cm3, 3) : "&mdash;"}</td>
          <td class="mono"><strong>${fmtInt(kg)}</strong></td>
          <td class="mono">${fmtUsd(rev)}</td>
          <td class="mono" style="font-size:0.75rem;">${b.planted ? `${b.harvest_start} &rarr; ${b.harvest_end}` : "Idle Reserve"}</td>
          <td><button class="btn btn-sm" onclick="window.openBlockModal('${b.block_id}')">${b.planted ? "Edit Live" : "+ Plant Block"}</button></td>
        </tr>`;
      })
      .join("");
  }

  /* ---------------- Render View 5: ML Yield & Soil Lab ---------------- */
  function renderMlView() {
    document.querySelector("#mlCvTable tbody").innerHTML = STATE.ml_model.cv_records
      .map(
        (r) => `<tr>
          <td><strong>${r.Category.replace("_", " ")}</strong></td>
          <td class="text-left">${r.Model_Horizon}</td>
          <td class="text-left">${r.Algorithm}</td>
          <td class="mono">${r.n_Blocks}</td>
          <td class="mono"><strong>${fmtNum(r.CV_R2, 4)}</strong></td>
          <td class="mono">${fmtNum(r.CV_MAE, 2)}</td>
          <td>${r.Unit}</td>
        </tr>`
      )
      .join("");

    const renderFi = (cat, elId, altCls) => {
      const list = STATE.ml_model.fi_records.filter((x) => x.Category === cat).slice(0, 8);
      const mx = Math.max(...list.map((x) => x.Importance_Pct), 1);
      document.getElementById(elId).innerHTML = list
        .map(
          (x) => `<div class="bar-metric-row">
            <span class="mono" style="font-size:0.76rem;">${x.Feature}</span>
            <div class="bar-track"><div class="bar-fill ${altCls}" style="width:${(x.Importance_Pct / mx) * 100}%"></div></div>
            <span class="mono" style="text-align:right"><strong>${fmtNum(x.Importance_Pct, 1)}%</strong></span>
          </div>`
        )
        .join("");
    };
    renderFi("Category_A", "mlFiCatA", "");
    renderFi("Category_B", "mlFiCatB", "alt");

    document.querySelector("#mlSoilTable tbody").innerHTML = (STATE.agronomic_standards.soil_evidence || [])
      .map(
        (s) => `<tr>
          <td><strong>${s.param}</strong></td>
          <td class="mono">${s.a1}</td>
          <td class="mono">${s.a2}</td>
          <td>${s.target}</td>
          <td class="text-left">${s.action}</td>
          <td><strong>${s.saving}</strong></td>
        </tr>`
      )
      .join("");
  }

  async function runLiveBlockPredictor() {
    const obsVal = document.getElementById("simObsFruits").value;
    const payload = {
      zone: parseInt(document.getElementById("simZone").value, 10),
      density_mode: document.getElementById("simDensity").value,
      planting_doy: parseInt(document.getElementById("simDoy").value, 10) || 205,
      survival_pct: parseFloat(document.getElementById("simSurv").value) || 92.0,
      height_cm: parseFloat(document.getElementById("simHeight").value) || 33.0,
      canopy_cm: parseFloat(document.getElementById("simCanopy").value) || 18.0,
      flowering_pct: parseFloat(document.getElementById("simFlowerPct").value) || 80.0,
      observed_mkt_fruits: obsVal !== "" ? parseFloat(obsVal) : null,
    };

    const box = document.getElementById("simResultBox");
    if (IS_HTTP) {
      try {
        const resp = await fetch("/api/predict", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const res = await resp.json();
        const fin = res.financials;
        box.innerHTML = `
          <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px;">
            <div>
              <span class="badge badge-GREEN">${res.category} &middot; ${res.forecast_tier}</span>
              <div class="mono" style="font-size:1.35rem; font-weight:800; color:var(--brand-900); margin-top:6px;">
                ${fmtInt(res.block_harvest_kg_base)} kg <span style="font-size:0.85rem; font-weight:600; color:var(--text-muted);">(${fmtNum(res.block_harvest_kg_base / 1000, 2)} t / ${res.area_ha} ha)</span>
              </div>
              <div style="font-size:0.79rem; color:var(--text-secondary); margin-top:3px;">
                Mkt Fruits: <strong>${res.predicted_mkt_fruits_per_plant}</strong>/plt &times; SFV: <strong>${res.predicted_single_fruit_vol_cm3} cm&sup3;</strong> &rarr; <strong>${res.kg_per_live_plant_base} kg/plant</strong> (${fmtInt(res.live_plants)} live plants)
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.74rem; text-transform:uppercase; font-weight:700; color:var(--text-muted);">Block Net Contribution</div>
              <div class="mono" style="font-size:1.3rem; font-weight:800; color:${fin.projected_net_contribution_usd >= 0 ? "var(--emerald-text)" : "var(--red-text)"};">
                ${fmtUsd(fin.projected_net_contribution_usd)}
              </div>
              <div style="font-size:0.76rem; color:var(--text-muted);">
                Rev ${fmtUsd(fin.projected_revenue_usd)} &minus; Direct Cost ${fmtUsd(fin.projected_direct_cost_usd)} (BE $${fin.break_even_price_kg}/kg)
              </div>
            </div>
          </div>
        `;
        return;
      } catch (err) {
        console.warn("Offline fallback predictor:", err);
      }
    }

    // Offline client fallback estimate from zone summary
    const zRow = STATE.ml_model.zone_summary.find((z) => z.zone === payload.zone) || STATE.ml_model.zone_summary[0];
    const dens = payload.density_mode === "Double Row" ? 48000 : 36000;
    const ha = STATE.ml_model.meta.HA_PER_BLOCK;
    const live = ha * dens * (payload.survival_pct / 100);
    const kg = live * zRow.kg_plt_base;
    box.innerHTML = `<strong>Offline Snapshot Estimate (Zone ${payload.zone}):</strong> <span class="mono">${fmtInt(kg)} kg</span> (${fmtNum(kg / 1000, 2)} t) — Launch <code>scripts/start_realtime_app.bat</code> for live joblib ExtraTrees/RandomForest inference.`;
  }

  /* ---------------- Render View 6: Real-Time File Sync ---------------- */
  function renderFilesView() {
    const files = STATE.files_manifest || [];
    const totalBytes = files.reduce((a, f) => a + (f.size_bytes || 0), 0);
    const ev = STATE.last_event || {};

    const kpis = [
      { label: "Tracked Workspace Files", tag: "7 Directories", val: fmtInt(files.length), sub: `Total Footprint: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB`, accent: "accent-emerald" },
      { label: "Real-Time File Watcher", tag: isLiveConnected ? "SSE Connected" : "Snapshot", val: isLiveConnected ? "ACTIVE" : "OFFLINE", sub: isLiveConnected ? "Monitoring data/raw & config" : "Run start_realtime_app.bat", accent: isLiveConnected ? "accent-emerald" : "accent-amber" },
      { label: "Last Sync Trigger", tag: ev.mode || "full", val: `${ev.duration_ms || 0} ms`, sub: `${ev.trigger || "init"} @ ${STATE.synced_at || ""}`, accent: "accent-blue" },
      { label: "Live Master Excel", tag: "6 Formula Tabs", val: "SYNCED", sub: "exports/RedSky86_Master_Cashflow_Workbook.xlsx", accent: "accent-emerald" },
    ];
    document.getElementById("filesKpiStrip").innerHTML = kpis
      .map(
        (k) => `<div class="kpi-card ${k.accent}">
          <div class="kpi-top"><span class="kpi-label">${k.label}</span><span class="kpi-tag">${k.tag}</span></div>
          <div class="kpi-val">${k.val}</div>
          <div class="kpi-sub">${k.sub}</div>
        </div>`
      )
      .join("");

    document.querySelector("#syncHistoryTable tbody").innerHTML = (STATE.sync_history || [])
      .map(
        (h) => `<tr>
          <td class="mono">${h.timestamp}</td>
          <td class="mono"><strong>${h.trigger}</strong></td>
          <td><span class="badge badge-BLUE">${h.mode}</span></td>
          <td class="text-left mono" style="font-size:0.75rem;">${(h.stages || []).join(" &rarr; ")}</td>
          <td class="mono">${fmtInt(h.duration_ms)} ms</td>
        </tr>`
      )
      .join("");

    const grpSel = document.getElementById("fileGroupFilter");
    const prevGrp = grpSel.value || "ALL";
    const groups = [...new Set(files.map((f) => f.group))];
    grpSel.innerHTML =
      `<option value="ALL">All File Groups (${files.length})</option>` +
      groups.map((g) => `<option value="${g}">${g}</option>`).join("");
    grpSel.value = prevGrp;

    renderFilesManifestTable();
  }

  function renderFilesManifestTable() {
    const files = STATE.files_manifest || [];
    const grp = document.getElementById("fileGroupFilter").value;
    const list = grp === "ALL" ? files : files.filter((f) => f.group === grp);
    document.querySelector("#filesManifestTable tbody").innerHTML = list
      .map((f) => {
        const dlHref = IS_HTTP ? `/api/files/download?path=${encodeURIComponent(f.rel_path)}` : `../${f.rel_path}`;
        return `<tr>
          <td><span class="badge badge-UNVERIFIED">${f.group}</span></td>
          <td><strong>${f.name}</strong></td>
          <td class="text-left mono" style="font-size:0.75rem;">${f.rel_path}</td>
          <td class="mono">${f.size_human}</td>
          <td class="mono">${f.modified_at}</td>
          <td class="mono" style="font-size:0.74rem; color:var(--brand-700);">${f.sha256}</td>
          <td><a class="btn btn-sm" href="${dlHref}" download>&#8595; Download</a></td>
        </tr>`;
      })
      .join("");
  }

  /* ---------------- Chart.js Visuals ---------------- */
  function renderActiveCharts() {
    if (typeof Chart === "undefined" || !STATE) return;
    const rows = STATE.cashflow.monthly_rows;
    const labels = rows.map((r) => r.month);

    if (activeView === "executive") {
      if (charts.execHarvest) charts.execHarvest.destroy();
      const datasets = [
        { label: "Category A (Odd Zones)", data: rows.map((r) => +(r.catA_kg / 1000).toFixed(2)), backgroundColor: "#14533c" },
        { label: "Category B (Even Zones)", data: rows.map((r) => +(r.catB_kg / 1000).toFixed(2)), backgroundColor: "#34a078" },
      ];
      if (STATE.cashflow.scenario_controls.simulate_idle_blocks) {
        datasets.push({ label: "+15 Simulated Idle Blocks", data: rows.map((r) => +(r.idle_kg / 1000).toFixed(2)), backgroundColor: "#0284c7" });
      }
      charts.execHarvest = new Chart(document.getElementById("chartExecHarvest"), {
        type: "bar",
        data: { labels, datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: "Tonnes" } } },
        },
      });

      if (charts.execCash) charts.execCash.destroy();
      charts.execCash = new Chart(document.getElementById("chartExecCash"), {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              type: "bar",
              label: "Monthly Net Cash Flow ($)",
              data: rows.map((r) => Math.round(r.net_cashflow_usd)),
              backgroundColor: rows.map((r) => (r.net_cashflow_usd >= 0 ? "#1b6b4e" : "#dc2626")),
              borderRadius: 4,
            },
            {
              type: "line",
              label: "Treasury Cash Balance ($)",
              data: rows.map((r) => Math.round(r.cumulative_cash_usd)),
              borderColor: "#0369a1",
              backgroundColor: "#0369a1",
              borderWidth: 2.5,
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { title: { display: true, text: "USD ($)" } } },
        },
      });
    }

    if (activeView === "cashflow") {
      if (charts.cfWaterfall) charts.cfWaterfall.destroy();
      charts.cfWaterfall = new Chart(document.getElementById("chartCfWaterfall"), {
        type: "bar",
        data: {
          labels,
          datasets: [
            { type: "bar", label: "Cash Inflow ($)", data: rows.map((r) => Math.round(r.cash_inflow_usd)), backgroundColor: "#16a34a" },
            { type: "bar", label: "Cash Outflow ($)", data: rows.map((r) => -Math.round(r.total_outflow_usd)), backgroundColor: "#ef4444" },
            {
              type: "line",
              label: "Self-Funded Operating Cum. Cash ($)",
              data: rows.map((r) => Math.round(r.operating_cum_cash_usd)),
              borderColor: "#0f172a",
              borderWidth: 2.5,
              tension: 0.25,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { title: { display: true, text: "USD ($)" } } },
        },
      });

      const t = STATE.cashflow.totals;
      if (charts.cfDonut) charts.cfDonut.destroy();
      charts.cfDonut = new Chart(document.getElementById("chartCfCostDonut"), {
        type: "doughnut",
        data: {
          labels: [
            "Chemical Fertilizers",
            "Basal Manure",
            "Seed & Land Prep / Mulch",
            "IPM, Ca(NO3)2 & Water",
            "Field Maintenance Labor",
            "Harvest Picking & Packing",
            "Fixed Farm Overhead",
          ],
          datasets: [
            {
              data: [
                Math.round(t.chem_fert_cost_usd),
                Math.round(t.manure_cost_usd),
                Math.round(t.establishment_cost_usd),
                Math.round(t.crop_prot_cost_usd),
                Math.round(t.maint_labor_cost_usd),
                Math.round(t.harvest_labor_cost_usd),
                Math.round(t.fixed_overhead_cost_usd),
              ],
              backgroundColor: ["#14533c", "#2d8a68", "#0284c7", "#0ea5e9", "#d97706", "#c83e2b", "#64748b"],
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "right" } },
        },
      });
    }
  }

  /* ---------------- Full Render Cycle ---------------- */
  function renderAll() {
    if (!STATE) return;
    syncHeaderControlsFromState();
    renderExecutiveView();
    renderCleaningView();
    renderCashflowView();
    renderBlocksView();
    renderMlView();
    renderFilesView();
    renderActiveCharts();
  }

  /* ---------------- API Actions & Real-Time Sync ---------------- */
  async function postJson(url, body) {
    setSyncPill("syncing", "Syncing Pipeline & Excel...");
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) throw new Error(await resp.text());
    const newState = await resp.json();
    STATE = newState;
    renderAll();
    setSyncPill("online", `LIVE SYNC · ${(STATE.files_manifest || []).length} files`);
    return newState;
  }

  function scheduleCashflowUpdate(partialPayload) {
    if (!IS_HTTP) {
      showToast("Offline Mode", "Launch scripts/start_realtime_app.bat to persist financial changes & rebuild Excel.", "#d97706");
      return;
    }
    if (cashflowDebounceTimer) clearTimeout(cashflowDebounceTimer);
    cashflowDebounceTimer = setTimeout(async () => {
      try {
        await postJson("/api/cashflow/update", partialPayload);
      } catch (e) {
        showToast("Cashflow Sync Error", String(e), "#dc2626");
      }
    }, 320);
  }

  async function applyCashflowPreset(presetName) {
    if (!IS_HTTP) {
      const pr = STATE.cashflow.presets[presetName];
      if (pr) {
        STATE.cashflow.active_preset = presetName;
        Object.assign(STATE.cashflow.active_parameters, pr.params);
        renderAll();
      }
      return;
    }
    try {
      await postJson("/api/cashflow/update", { preset_name: presetName });
      showToast("Preset Activated", `Switched to "${presetName}" & synced Master Excel Workbook.`);
    } catch (e) {
      showToast("Error", String(e), "#dc2626");
    }
  }

  /* ---------------- Block Override Modal ---------------- */
  window.openBlockModal = function (blockId) {
    const b = STATE.blocks.find((x) => x.block_id === blockId);
    if (!b) return;
    document.getElementById("bmBlockId").value = b.block_id;
    document.getElementById("bmTitle").textContent = `Block ${b.block_id} (Zone ${b.zone} · ${b.category})`;
    document.getElementById("bmSub").textContent = b.planted
      ? `Current Tier: ${b.tier} · Active Base Forecast: ${fmtInt(b.harvest_kg_base_double)} kg`
      : "Currently Unplanted / Idle Reserve — enter a Planting Date below to bring this block into production!";
    document.getElementById("bmPlantDate").value = b.planted ? b.planting_date : "2026-10-15";
    document.getElementById("bmSurvival").value = b.planted ? b.survival_pct : 92.0;
    document.getElementById("bmHeight").value = b.height_cm != null ? b.height_cm : "";
    document.getElementById("bmCanopy").value = b.canopy_cm != null ? b.canopy_cm : "";
    document.getElementById("bmVigor").value = b.vigor_score != null ? b.vigor_score : "";
    document.getElementById("bmFloweringPct").value = b.flowering_pct != null ? b.flowering_pct : "";
    document.getElementById("bmYoungFruits").value = b.young_fruits != null ? b.young_fruits : "";
    document.getElementById("bmActualHarvest").value = b.actual_harvest_kg != null ? b.actual_harvest_kg : "";
    document.getElementById("bmIssuesNote").textContent = b.qc_issue_codes
      ? `Cleaned Raw Excel Flags on Row ${b.excel_row}: ${b.qc_issue_codes}`
      : `Raw Excel Row ${b.excel_row}: Clean record`;
    document.getElementById("blockModal").classList.add("open");
  };

  function closeBlockModal() {
    document.getElementById("blockModal").classList.remove("open");
  }

  /* ---------------- Ledger Delete ---------------- */
  window.deleteLedgerTx = async function (txId) {
    if (!IS_HTTP) return;
    setSyncPill("syncing", "Updating Ledger...");
    const resp = await fetch(`/api/ledger/${txId}`, { method: "DELETE" });
    if (resp.ok) {
      STATE = await resp.json();
      renderAll();
      setSyncPill("online", `LIVE SYNC · ${(STATE.files_manifest || []).length} files`);
      showToast("Ledger Entry Removed", "Recalculated Actual vs. Forecast cashflow.");
    }
  };

  /* ---------------- CSV Download Helper ---------------- */
  function downloadCsv(filename, rows) {
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  /* ---------------- Connect Real-Time SSE ---------------- */
  function connectRealtimeSSE() {
    if (!IS_HTTP) {
      setSyncPill("offline", "OFFLINE SNAPSHOT (Run start_realtime_app.bat)");
      return;
    }
    const es = new EventSource("/api/events");
    es.addEventListener("connected", () => {
      isLiveConnected = true;
      setSyncPill("online", `LIVE SYNC · ${(STATE.files_manifest || []).length} files`);
    });
    es.addEventListener("pipeline_started", (ev) => {
      const d = JSON.parse(ev.data || "{}");
      setSyncPill("syncing", `Syncing ${d.trigger || "files"}...`);
    });
    es.addEventListener("state_updated", (ev) => {
      const newState = JSON.parse(ev.data);
      const prevId = STATE && STATE.last_event ? STATE.last_event.id : 0;
      STATE = newState;
      renderAll();
      setSyncPill("online", `LIVE SYNC · ${(STATE.files_manifest || []).length} files`);
      if (newState.last_event && newState.last_event.id !== prevId && String(newState.last_event.trigger).startsWith("file_watcher:")) {
        showToast(
          "Real-Time Disk Change Detected",
          `${newState.last_event.trigger} → Synced pipeline & Excel in ${newState.last_event.duration_ms} ms`
        );
      }
    });
    es.addEventListener("pipeline_error", (ev) => {
      const d = JSON.parse(ev.data || "{}");
      showToast("Pipeline Error", d.error || "Unknown error", "#dc2626");
      setSyncPill("offline", "Sync Error");
    });
    es.onerror = () => {
      isLiveConnected = false;
      setSyncPill("offline", "Reconnecting Live Sync...");
    };
  }

  /* ---------------- Init Listeners ---------------- */
  async function init() {
    // Populate Zone filter 1..10
    const zSel = document.getElementById("fBlkZone");
    for (let z = 1; z <= 10; z++) {
      const opt = document.createElement("option");
      opt.value = String(z);
      opt.textContent = `Zone ${z}`;
      zSel.appendChild(opt);
    }

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => window.switchView(btn.dataset.view));
    });

    // Global Header Controls
    const onCtrlChange = () => {
      const ctrlPatch = {
        density_mode: document.getElementById("gDensity").value,
        yield_scenario: document.getElementById("gScenario").value,
        fertilizer_regime: document.getElementById("gFert").value,
        simulate_idle_blocks: document.getElementById("gIdle").value === "true",
        pricing_mode: document.getElementById("cfPricingMode").value,
        payment_terms: document.getElementById("cfPaymentTerms").value,
        harvest_curve: document.getElementById("cfHarvestCurve").value,
      };
      Object.assign(STATE.cashflow.scenario_controls, ctrlPatch);
      scheduleCashflowUpdate({ scenario_controls: ctrlPatch });
    };
    ["gDensity", "gScenario", "gFert", "gIdle", "cfPricingMode", "cfPaymentTerms", "cfHarvestCurve"].forEach((id) => {
      document.getElementById(id).addEventListener("change", onCtrlChange);
    });

    // Manual Full Sync Button
    document.getElementById("btnRunPipeline").addEventListener("click", async () => {
      if (!IS_HTTP) {
        showToast("Offline Mode", "Run scripts/start_realtime_app.bat to trigger server-side ETL & ML sync.", "#d97706");
        return;
      }
      try {
        await postJson("/api/pipeline/run?mode=full", {});
        showToast("Full System Synced", `Cleaned raw Excel, verified ML models & updated Excel in ${STATE.last_event.duration_ms} ms.`);
      } catch (e) {
        showToast("Sync Failed", String(e), "#dc2626");
      }
    });

    // Cleaning filters & Raw Workbook Dropzone
    document.getElementById("cleanSevFilter").addEventListener("change", renderCleanEventsTable);
    document.getElementById("cleanRuleFilter").addEventListener("change", renderCleanEventsTable);
    document.getElementById("fileGroupFilter").addEventListener("change", renderFilesManifestTable);

    const dz = document.getElementById("rawUploadDropzone");
    const rawInp = document.getElementById("rawWorkbookInput");
    dz.addEventListener("click", () => rawInp.click());
    rawInp.addEventListener("change", async () => {
      if (!rawInp.files || !rawInp.files[0]) return;
      if (!IS_HTTP) {
        showToast("Server Required", "Launch scripts/start_realtime_app.bat to upload & auto-clean raw workbooks.", "#d97706");
        return;
      }
      const fd = new FormData();
      fd.append("file", rawInp.files[0]);
      setSyncPill("syncing", "Cleaning Uploaded Workbook...");
      try {
        const resp = await fetch("/api/upload/raw-workbook", { method: "POST", body: fd });
        if (!resp.ok) throw new Error(await resp.text());
        STATE = await resp.json();
        renderAll();
        setSyncPill("online", `LIVE SYNC · ${(STATE.files_manifest || []).length} files`);
        showToast("Workbook Cleaned & Retrained", `Processed ${rawInp.files[0].name}: ${STATE.data_quality.total_anomalies_repaired} anomalies cleaned.`);
      } catch (e) {
        showToast("Upload Error", String(e), "#dc2626");
      }
    });

    // Block Explorer filters & Modal
    ["fBlkSearch", "fBlkCat", "fBlkZone", "fBlkQc"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderBlocksView);
    });
    document.getElementById("btnCloseBlockModal").addEventListener("click", closeBlockModal);
    document.getElementById("btnCancelBlockModal").addEventListener("click", closeBlockModal);

    document.getElementById("blockOverrideForm").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!IS_HTTP) {
        showToast("Server Required", "Launch scripts/start_realtime_app.bat to persist block edits.", "#d97706");
        return;
      }
      const bid = document.getElementById("bmBlockId").value;
      const numOrNull = (id) => {
        const v = document.getElementById(id).value;
        return v !== "" ? parseFloat(v) : null;
      };
      const payload = {
        planting_date: document.getElementById("bmPlantDate").value || null,
        verified_survival_pct: numOrNull("bmSurvival"),
        height_cm_mean: numOrNull("bmHeight"),
        canopy_avg_cm_mean: numOrNull("bmCanopy"),
        vigor_score_mean: numOrNull("bmVigor"),
        plants_flowering_pct: numOrNull("bmFloweringPct"),
        young_fruits_mean: numOrNull("bmYoungFruits"),
        cumulative_harvest_kg: numOrNull("bmActualHarvest"),
      };
      closeBlockModal();
      try {
        await postJson(`/api/blocks/${encodeURIComponent(bid)}/override`, payload);
        showToast(`Block ${bid} Updated Live`, "Saved override, retrained forecast & rebuilt Master Excel Workbook.");
      } catch (e) {
        showToast("Block Update Error", String(e), "#dc2626");
      }
    });

    document.getElementById("btnResetOverrides").addEventListener("click", async () => {
      if (!IS_HTTP) return;
      await postJson("/api/blocks/reset-overrides", {});
      showToast("Overrides Cleared", "Restored all 113 blocks to baseline cleaned field workbook.");
    });

    // Actual Cash Ledger Form
    document.getElementById("ledgerForm").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!IS_HTTP) {
        showToast("Server Required", "Launch scripts/start_realtime_app.bat to record ledger transactions.", "#d97706");
        return;
      }
      const payload = {
        date: document.getElementById("ldgDate").value,
        type: document.getElementById("ldgType").value,
        category: document.getElementById("ldgCat").value,
        description: document.getElementById("ldgDesc").value,
        amount_usd: parseFloat(document.getElementById("ldgAmt").value) || 0,
      };
      document.getElementById("ldgDesc").value = "";
      document.getElementById("ldgAmt").value = "";
      try {
        await postJson("/api/ledger/add", payload);
        showToast("Ledger Transaction Recorded", `Saved ${payload.type} ($${fmtNum(payload.amount_usd, 2)}) to config/cash_ledger.json.`);
      } catch (e) {
        showToast("Ledger Error", String(e), "#dc2626");
      }
    });

    // CSV Exports
    document.getElementById("btnExportCfCsv").addEventListener("click", () => {
      const hdr = ["Month", "Blocks_Planted", "Gross_Harvest_kg", "Salable_kg", "Dry_Fert_kg", "Cash_Inflow_USD", "Total_Outflow_USD", "Net_Cashflow_USD", "Treasury_Cash_USD"];
      const body = STATE.cashflow.monthly_rows.map((r) => [
        r.month, r.blocks_planted, r.gross_harvest_kg, r.salable_harvest_kg, r.dry_fert_active_kg,
        r.cash_inflow_usd, r.total_outflow_usd, r.net_cashflow_usd, r.cumulative_cash_usd,
      ]);
      downloadCsv("RedSky86_RealSystem_Cashflow.csv", [hdr, ...body]);
    });

    document.getElementById("btnExportBlocksCsv").addEventListener("click", () => {
      const scale = getActiveScale();
      const bp = STATE.cashflow.totals.blended_selling_price_kg;
      const hdr = ["Block_ID", "Zone", "Category", "Planting_Date", "Forecast_Tier", "QC_Band", "Survival_Pct", "Active_Harvest_kg", "Gross_Revenue_USD"];
      const body = STATE.blocks.map((b) => {
        const kg = b.planted ? +(b.harvest_kg_base_double * scale).toFixed(1) : 0;
        return [b.block_id, b.zone, b.category, b.planting_date, b.tier, b.qc_band, b.survival_pct, kg, +(kg * bp).toFixed(2)];
      });
      downloadCsv("RedSky86_113_Blocks_Forecast.csv", [hdr, ...body]);
    });

    // ML What-If Predictor
    document.getElementById("btnRunPredictor").addEventListener("click", runLiveBlockPredictor);

    // Load fresh state from API if hosted on HTTP
    if (IS_HTTP) {
      try {
        const resp = await fetch("/api/state");
        if (resp.ok) STATE = await resp.json();
      } catch (e) {
        console.warn("Using embedded snapshot:", e);
      }
    }

    buildCashflowInputsUI();
    renderAll();
    runLiveBlockPredictor();
    connectRealtimeSSE();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
