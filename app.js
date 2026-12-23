(() => {
  const STORAGE_KEY = "express_tracker_parcels_v1";
  const PENDING_STORAGE_KEY = "express_tracker_pending_v1";
  const SNAPSHOT_STORAGE_KEY = "express_tracker_snapshots_v1";
  const MAX_SNAPSHOTS = 8;

  // DOM 元素
  const stationPinnedSection = document.getElementById("station-pinned-section");
  const stationPinnedList = document.getElementById("station-pinned-list");
  const tabTrack = document.getElementById("tab-track");
  const tabPending = document.getElementById("tab-pending");
  const trackForm = document.getElementById("track-form");
  const trackingInput = document.getElementById("tracking-input");
  const btnClearInput = document.getElementById("btn-clear-input");
  const pendingForm = document.getElementById("pending-form");
  const pendingNoteInput = document.getElementById("pending-note-input");
  const btnClearPendingInput = document.getElementById("btn-clear-pending-input");
  const btnSnapshots = document.getElementById("btn-snapshots");
  const btnDemoToggle = document.getElementById("btn-demo-toggle");
  const btnClearAll = document.getElementById("btn-clear-all");
  const demoBar = document.getElementById("demo-bar");
  const transitHeader = document.getElementById("transit-header");
  const transitCount = document.getElementById("transit-count");
  const transitList = document.getElementById("transit-list");
  const pendingSection = document.getElementById("pending-section");
  const pendingCount = document.getElementById("pending-count");
  const pendingList = document.getElementById("pending-list");
  const emptyState = document.getElementById("empty-state");

  // 详情弹窗
  const detailModal = document.getElementById("detail-modal");
  const btnCloseDetail = document.getElementById("btn-close-detail");
  const detailCarrier = document.getElementById("detail-carrier");
  const detailStatus = document.getElementById("detail-status");
  const detailModalTitle = document.getElementById("detail-modal-title");
  const detailEta = document.getElementById("detail-eta");
  const detailEtaSub = document.getElementById("detail-eta-sub");
  const detailNoteInput = document.getElementById("detail-note-input");
  const btnSaveNote = document.getElementById("btn-save-note");
  const detailTimeline = document.getElementById("detail-timeline");
  const btnMarkStation = document.getElementById("btn-mark-station");
  const btnDeleteParcel = document.getElementById("btn-delete-parcel");

  // 到达驿站弹窗
  const stationModal = document.getElementById("station-modal");
  const btnCloseStation = document.getElementById("btn-close-station");
  const btnCancelStation = document.getElementById("btn-cancel-station");
  const stationForm = document.getElementById("station-form");
  const pickupCodeInput = document.getElementById("pickup-code-input");

  // 待发货补录单号弹窗
  const bindModal = document.getElementById("bind-modal");
  const btnCloseBind = document.getElementById("btn-close-bind");
  const btnCancelBind = document.getElementById("btn-cancel-bind");
  const bindForm = document.getElementById("bind-form");
  const bindNoteInput = document.getElementById("bind-note-input");
  const bindTrackingInput = document.getElementById("bind-tracking-input");

  // 本地快照恢复弹窗
  const snapshotModal = document.getElementById("snapshot-modal");
  const btnCloseSnapshot = document.getElementById("btn-close-snapshot");
  const btnCloseSnapshotFooter = document.getElementById("btn-close-snapshot-footer");
  const btnManualSnapshot = document.getElementById("btn-manual-snapshot");
  const snapshotList = document.getElementById("snapshot-list");

  const toastEl = document.getElementById("toast");

  let parcels = loadJsonArray(STORAGE_KEY);
  let pendingItems = loadJsonArray(PENDING_STORAGE_KEY);
  let activeTrackingNo = null;
  let activePendingId = null;
  let toastTimer = null;

  // 预设演示数据（包含在途、派送中、已到驿站）
  const PRESET_PARCELS = {
    SF1482903847123: () => buildParcel("SF1482903847123", {
      carrier: "顺丰速运",
      status: "in_transit",
      statusText: "运输中",
      etaHours: 18,
      route: [
        { hoursAgo: 1, desc: "快件已到达【上海虹桥集散中心】，正在发往下一站" },
        { hoursAgo: 6, desc: "快件已离开【杭州萧山中转场】" },
        { hoursAgo: 11, desc: "顺丰速运 已收取快件（杭州市余杭区）" },
      ],
    }),
    ZTO783920194821: () => buildParcel("ZTO783920194821", {
      carrier: "中通快递",
      status: "delivering",
      statusText: "派送中",
      etaHours: 3,
      route: [
        { hoursAgo: 0.5, desc: "【市中心派送站】派件员正在为您派件，请保持电话畅通" },
        { hoursAgo: 4, desc: "快件已到达【市中心派送站】" },
        { hoursAgo: 15, desc: "快件已离开【苏州转运中心】" },
        { hoursAgo: 26, desc: "【苏州市工业园区】已揽收" },
      ],
    }),
    YT9920183746512: () => ({
      trackingNo: "YT9920183746512",
      carrier: "圆通速递",
      status: "arrived_station",
      statusText: "已到驿站",
      pickupCode: "3-2-4081",
      etaText: "",
      etaSub: "",
      note: "",
      timeline: [],
      updatedAt: Date.now(),
    }),
    YD5501928374610: () => ({
      trackingNo: "YD5501928374610",
      carrier: "韵达快递",
      status: "arrived_station",
      statusText: "已到驿站",
      pickupCode: "1-5-2093",
      etaText: "",
      etaSub: "",
      note: "",
      timeline: [],
      updatedAt: Date.now(),
    }),
  };

  function loadJsonArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function isStateEmpty(state) {
    return (
      (!state.parcels || state.parcels.length === 0) &&
      (!state.pendingItems || state.pendingItems.length === 0)
    );
  }

  function getPersistedState() {
    return {
      parcels: loadJsonArray(STORAGE_KEY),
      pendingItems: loadJsonArray(PENDING_STORAGE_KEY),
    };
  }

  function loadSnapshots() {
    return loadJsonArray(SNAPSHOT_STORAGE_KEY);
  }

  // 在覆盖/清空前自动留存一份本地快照
  function createLocalSnapshot(reason = "自动备份") {
    const current = {
      parcels: JSON.parse(JSON.stringify(parcels)),
      pendingItems: JSON.parse(JSON.stringify(pendingItems)),
    };
    if (isStateEmpty(current)) return false;

    const snapshots = loadSnapshots();
    snapshots.unshift({
      id: `snap_${Date.now()}`,
      createdAt: Date.now(),
      reason,
      parcels: current.parcels,
      pendingItems: current.pendingItems,
    });
    localStorage.setItem(
      SNAPSHOT_STORAGE_KEY,
      JSON.stringify(snapshots.slice(0, MAX_SNAPSHOTS))
    );
    return true;
  }

  // 安全写入本地存储：默认禁止空白状态意外覆盖非空持久化数据
  function persistState({ allowEmptyOverwrite = false, snapshotReason = "" } = {}) {
    const nextState = { parcels, pendingItems };
    const persisted = getPersistedState();

    if (isStateEmpty(nextState) && !isStateEmpty(persisted)) {
      if (!allowEmptyOverwrite) {
        console.warn("[StorageGuard] 已拦截空白状态覆盖非空本地数据的写入操作");
        return false;
      }
      createLocalSnapshot(snapshotReason || "清空前自动快照");
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(parcels));
    localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(pendingItems));
    CloudSyncGuard.scheduleAutoPush();
    return true;
  }

  function saveParcels(options) {
    return persistState(options);
  }

  function savePendingItems(options) {
    return persistState(options);
  }

  // =========================================================
  // 云同步防空覆盖保护层（CloudSyncGuard）
  // 1. 首次从云端拉取完成前，绝不自动推送
  // 2. 空白状态绝不自动覆盖非空的云端数据
  // 3. 云端为空但本地有数据时保留本地，并在拉取覆盖前自动留一份本地快照
  // =========================================================
  const CloudSyncGuard = {
    enabled: false,
    hasCompletedInitialPull: false,
    lastKnownCloudNonEmpty: false,
    pushTimer: null,
    remoteAdapter: null, // 后续接入云同步时注入 { pull(): Promise<State|null>, push(state): Promise<void> }

    async initialPull() {
      if (!this.enabled || !this.remoteAdapter) {
        this.hasCompletedInitialPull = true;
        return;
      }
      try {
        const cloudState = await this.remoteAdapter.pull();
        const cloudEmpty = !cloudState || isStateEmpty(cloudState);
        const localEmpty = isStateEmpty({ parcels, pendingItems });
        this.lastKnownCloudNonEmpty = !cloudEmpty;

        if (cloudEmpty && !localEmpty) {
          // 规则 3a：云端为空但本地有数据时，保留本地数据（不清空本地）
          this.hasCompletedInitialPull = true;
          await this.pushNow({ isExplicit: false });
          return;
        }

        if (!cloudEmpty) {
          // 规则 3b：拉取覆盖前，若本地有数据则自动留一份本地快照
          if (!localEmpty) {
            createLocalSnapshot("云同步覆盖前自动快照");
          }
          parcels = Array.isArray(cloudState.parcels) ? cloudState.parcels : [];
          pendingItems = Array.isArray(cloudState.pendingItems) ? cloudState.pendingItems : [];
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parcels));
          localStorage.setItem(PENDING_STORAGE_KEY, JSON.stringify(pendingItems));
          render();
        }
      } finally {
        this.hasCompletedInitialPull = true;
      }
    },

    scheduleAutoPush() {
      // 规则 1：首次从云端拉取完成前，绝不自动推送
      if (!this.enabled || !this.remoteAdapter || !this.hasCompletedInitialPull) {
        return;
      }
      clearTimeout(this.pushTimer);
      this.pushTimer = setTimeout(() => {
        this.pushNow({ isExplicit: false });
      }, 1000);
    },

    async pushNow({ isExplicit = false } = {}) {
      // 规则 1：首次拉取未完成前禁止自动推送
      if (!this.enabled || !this.remoteAdapter) return false;
      if (!this.hasCompletedInitialPull && !isExplicit) {
        console.warn("[CloudSyncGuard] 首次云拉取尚未完成，已拦截自动推送");
        return false;
      }

      const currentState = { parcels, pendingItems };
      // 规则 2：空白状态绝不自动覆盖非空的云端数据
      if (isStateEmpty(currentState) && this.lastKnownCloudNonEmpty && !isExplicit) {
        console.warn("[CloudSyncGuard] 已拦截空白状态自动覆盖非空云端数据");
        return false;
      }

      await this.remoteAdapter.push(currentState);
      this.lastKnownCloudNonEmpty = !isStateEmpty(currentState);
      return true;
    },
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 2200);
  }

  function formatTime(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function formatEta(etaHours) {
    const now = new Date();
    const target = new Date(now.getTime() + etaHours * 3600 * 1000);
    const pad = (n) => String(n).padStart(2, "0");

    const sameDay =
      now.getFullYear() === target.getFullYear() &&
      now.getMonth() === target.getMonth() &&
      now.getDate() === target.getDate();

    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const isTomorrow =
      tomorrow.getFullYear() === target.getFullYear() &&
      tomorrow.getMonth() === target.getMonth() &&
      tomorrow.getDate() === target.getDate();

    const dayLabel = sameDay
      ? "今天"
      : isTomorrow
      ? "明天"
      : `${target.getMonth() + 1}月${target.getDate()}日`;

    const startHour = target.getHours();
    const endHour = Math.min(22, startHour + 2);
    return {
      etaText: `${dayLabel} ${pad(startHour)}:00 - ${pad(endHour)}:00`,
      etaSub: etaHours < 1 ? "预计 1 小时内送达" : `距离预计送达约 ${Math.round(etaHours)} 小时`,
    };
  }

  function detectCarrier(code) {
    const upper = code.toUpperCase();
    if (upper.startsWith("SF")) return "顺丰速运";
    if (upper.startsWith("JD")) return "京东物流";
    if (upper.startsWith("YT")) return "圆通速递";
    if (upper.startsWith("ZT") || upper.startsWith("75") || upper.startsWith("78")) return "中通快递";
    if (upper.startsWith("YD") || upper.startsWith("43") || upper.startsWith("46")) return "韵达快递";
    if (upper.startsWith("ST") || upper.startsWith("77")) return "申通快递";
    if (upper.startsWith("JT")) return "极兔速递";
    if (upper.startsWith("EMS") || upper.startsWith("11")) return "邮政 EMS";
    return "快递包裹";
  }

  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) >>> 0;
    }
    return h;
  }

  function buildParcel(trackingNo, opts) {
    const now = Date.now();
    const { etaText, etaSub } = formatEta(opts.etaHours);
    return {
      trackingNo,
      carrier: opts.carrier,
      status: opts.status,
      statusText: opts.statusText,
      pickupCode: "",
      etaText,
      etaSub,
      note: "",
      timeline: opts.route.map((item) => ({
        time: formatTime(new Date(now - item.hoursAgo * 3600 * 1000)),
        desc: item.desc,
      })),
      updatedAt: now,
    };
  }

  // 根据输入单号查询（内置预设 + 智能模拟生成）
  function queryTracking(rawCode) {
    const code = rawCode.trim().toUpperCase();
    if (PRESET_PARCELS[code]) {
      return PRESET_PARCELS[code]();
    }

    const seed = hashCode(code);
    const carrier = detectCarrier(code);
    const hubs = [
      ["深圳龙华分拨中心", "广州白云转运中心"],
      ["杭州萧山中转场", "上海青浦集散中心"],
      ["武汉东西湖转运中心", "郑州航空港分拨中心"],
      ["成都双流转运中心", "重庆渝北集散中心"],
    ];
    const [origin, nextHub] = hubs[seed % hubs.length];
    const isDelivering = seed % 3 === 0;
    const etaHours = isDelivering ? 2 + (seed % 4) : 14 + (seed % 30);

    const route = isDelivering
      ? [
          { hoursAgo: 0.6, desc: `【目的地营业部】快递员正在为您派送中，请注意查收` },
          { hoursAgo: 5, desc: `快件已到达【目的地营业部】` },
          { hoursAgo: 14, desc: `快件已离开【${nextHub}】` },
          { hoursAgo: 25, desc: `${carrier} 已在【${origin}】揽收快件` },
        ]
      : [
          { hoursAgo: 1.5, desc: `快件已到达【${nextHub}】，正在分拣装车` },
          { hoursAgo: 9, desc: `快件已离开【${origin}】，正发往【${nextHub}】` },
          { hoursAgo: 16, desc: `${carrier} 已揽收快件` },
        ];

    return buildParcel(code, {
      carrier,
      status: isDelivering ? "delivering" : "in_transit",
      statusText: isDelivering ? "派送中" : "运输中",
      etaHours,
      route,
    });
  }

  // 渲染页面
  function render() {
    const stationParcels = parcels.filter((p) => p.status === "arrived_station");
    const transitParcels = parcels.filter((p) => p.status !== "arrived_station");

    // 1. 置顶驿站区域：严格仅显示单号和取件号，不显示任何其他信息
    if (stationParcels.length > 0) {
      stationPinnedSection.classList.remove("hidden");
      stationPinnedList.innerHTML = "";
      stationParcels.forEach((p) => {
        const card = document.createElement("div");
        card.className = "station-card";

        const info = document.createElement("div");
        info.className = "station-card-info";

        const noEl = document.createElement("div");
        noEl.className = "station-tracking-no";
        noEl.textContent = p.trackingNo;

        const codeEl = document.createElement("div");
        codeEl.className = "station-pickup-code";
        codeEl.textContent = p.pickupCode;
        codeEl.title = "点击复制取件号";
        codeEl.addEventListener("click", () => copyText(p.pickupCode, `已复制取件号 ${p.pickupCode}`));

        info.appendChild(noEl);
        info.appendChild(codeEl);

        const actions = document.createElement("div");
        actions.className = "station-card-actions";

        const doneBtn = document.createElement("button");
        doneBtn.type = "button";
        doneBtn.className = "station-done-btn";
        doneBtn.title = "已取件";
        doneBtn.setAttribute("aria-label", `标记 ${p.trackingNo} 已取件`);
        doneBtn.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        `;
        doneBtn.addEventListener("click", () => {
          parcels = parcels.filter((item) => item.trackingNo !== p.trackingNo);
          saveParcels({ allowEmptyOverwrite: true, snapshotReason: "取件核销前自动快照" });
          render();
          showToast("已确认取件");
        });

        actions.appendChild(doneBtn);
        card.appendChild(info);
        card.appendChild(actions);
        stationPinnedList.appendChild(card);
      });
    } else {
      stationPinnedSection.classList.add("hidden");
      stationPinnedList.innerHTML = "";
    }

    // 2. 在途快递列表
    transitCount.textContent = String(transitParcels.length);
    transitList.innerHTML = "";

    const hasAnyVisible = transitParcels.length > 0 || pendingItems.length > 0;
    if (transitParcels.length === 0) {
      transitHeader.classList.add("hidden");
    } else {
      transitHeader.classList.remove("hidden");
      transitParcels.forEach((p) => {
        const card = document.createElement("article");
        card.className = "parcel-card";
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.setAttribute("aria-label", `查看 ${p.trackingNo} 详细信息`);

        const latest = p.timeline[0];
        card.innerHTML = `
          <div class="parcel-top">
            <div class="parcel-meta">
              <span class="carrier-tag">${escapeHtml(p.carrier)}</span>
              <span class="parcel-no">${escapeHtml(p.trackingNo)}</span>
            </div>
            <span class="status-pill ${p.status === "delivering" ? "delivering" : ""}">${escapeHtml(p.statusText)}</span>
          </div>
          ${p.note ? `<div class="parcel-note">${escapeHtml(p.note)}</div>` : ""}
          <div class="parcel-eta-row">
            <span class="parcel-eta-label">预计到达</span>
            <span class="parcel-eta-time">${escapeHtml(p.etaText)}</span>
          </div>
          ${
            latest
              ? `<div class="parcel-latest">${escapeHtml(latest.desc)}</div>
                 <div class="parcel-latest-time">${escapeHtml(latest.time)}</div>`
              : ""
          }
        `;

        card.addEventListener("click", () => openDetailModal(p.trackingNo));
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openDetailModal(p.trackingNo);
          }
        });

        transitList.appendChild(card);
      });
    }

    // 3. 待发货列表（已购买未发货，仅记备注，之后补录单号）
    pendingCount.textContent = String(pendingItems.length);
    pendingList.innerHTML = "";

    if (pendingItems.length > 0) {
      pendingSection.classList.remove("hidden");
      pendingItems.forEach((item) => {
        const card = document.createElement("div");
        card.className = "pending-card";

        card.innerHTML = `
          <div class="pending-info">
            <div class="pending-title-row">
              <span class="pending-badge">待发货</span>
              <span class="pending-note">${escapeHtml(item.note)}</span>
            </div>
            <div class="pending-time">记录于 ${escapeHtml(formatTime(new Date(item.createdAt)))}</div>
          </div>
          <div class="pending-actions">
            <button type="button" class="bind-btn">填单号</button>
            <button type="button" class="icon-delete-btn" title="删除" aria-label="删除待发货记录">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 6h18"/>
                <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
              </svg>
            </button>
          </div>
        `;

        card.querySelector(".bind-btn").addEventListener("click", () => openBindModal(item.id));
        card.querySelector(".icon-delete-btn").addEventListener("click", () => {
          pendingItems = pendingItems.filter((p) => p.id !== item.id);
          savePendingItems({ allowEmptyOverwrite: true, snapshotReason: "删除待发货前自动快照" });
          render();
          showToast("已删除待发货记录");
        });

        pendingList.appendChild(card);
      });
    } else {
      pendingSection.classList.add("hidden");
    }

    // 空状态：仅当在途和待发货都为空且没有置顶驿站件时，或在途与待发货都为空时展示
    emptyState.classList.toggle("hidden", hasAnyVisible || stationParcels.length > 0);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      showToast(successMsg);
    }
  }

  // 打开在途快递详情弹窗
  function openDetailModal(trackingNo) {
    const parcel = parcels.find((p) => p.trackingNo === trackingNo);
    if (!parcel || parcel.status === "arrived_station") return;

    activeTrackingNo = trackingNo;
    detailCarrier.textContent = parcel.carrier;
    detailStatus.textContent = parcel.statusText;
    detailStatus.className = `status-pill ${parcel.status === "delivering" ? "delivering" : ""}`;
    detailModalTitle.textContent = parcel.trackingNo;
    detailEta.textContent = parcel.etaText;
    detailEtaSub.textContent = parcel.etaSub;
    detailNoteInput.value = parcel.note || "";

    detailTimeline.innerHTML = "";
    parcel.timeline.forEach((node) => {
      const li = document.createElement("li");
      li.className = "timeline-item";
      li.innerHTML = `
        <span class="timeline-dot"></span>
        <div class="timeline-desc">${escapeHtml(node.desc)}</div>
        <div class="timeline-time">${escapeHtml(node.time)}</div>
      `;
      detailTimeline.appendChild(li);
    });

    detailModal.classList.remove("hidden");
  }

  function closeDetailModal() {
    detailModal.classList.add("hidden");
  }

  function openStationModal() {
    if (!activeTrackingNo) return;
    pickupCodeInput.value = "";
    stationModal.classList.remove("hidden");
    setTimeout(() => pickupCodeInput.focus(), 50);
  }

  function closeStationModal() {
    stationModal.classList.add("hidden");
  }

  function openBindModal(pendingId) {
    const item = pendingItems.find((p) => p.id === pendingId);
    if (!item) return;
    activePendingId = pendingId;
    bindNoteInput.value = item.note;
    bindTrackingInput.value = "";
    bindModal.classList.remove("hidden");
    setTimeout(() => bindTrackingInput.focus(), 50);
  }

  function closeBindModal() {
    bindModal.classList.add("hidden");
    activePendingId = null;
  }

  function renderSnapshots() {
    const snapshots = loadSnapshots();
    snapshotList.innerHTML = "";
    if (snapshots.length === 0) {
      snapshotList.innerHTML = `<div class="snapshot-empty">暂无本地快照。清空、删空或云拉取覆盖前会自动生成快照，你也可以点击下方手动备份。</div>`;
      return;
    }

    snapshots.forEach((snap) => {
      const row = document.createElement("div");
      row.className = "snapshot-item";
      const parcelCount = Array.isArray(snap.parcels) ? snap.parcels.length : 0;
      const pendCount = Array.isArray(snap.pendingItems) ? snap.pendingItems.length : 0;
      row.innerHTML = `
        <div class="snapshot-meta">
          <div class="snapshot-reason">${escapeHtml(snap.reason)}（${parcelCount} 条快递 / ${pendCount} 条待发货）</div>
          <div class="snapshot-time">${escapeHtml(formatTime(new Date(snap.createdAt)))}</div>
        </div>
        <button type="button" class="bind-btn">恢复</button>
      `;
      row.querySelector(".bind-btn").addEventListener("click", () => {
        if (!isStateEmpty({ parcels, pendingItems })) {
          createLocalSnapshot("恢复快照前自动备份");
        }
        parcels = JSON.parse(JSON.stringify(snap.parcels || []));
        pendingItems = JSON.parse(JSON.stringify(snap.pendingItems || []));
        persistState({ allowEmptyOverwrite: true });
        render();
        closeSnapshotModal();
        showToast("已从本地快照恢复数据");
      });
      snapshotList.appendChild(row);
    });
  }

  function openSnapshotModal() {
    renderSnapshots();
    snapshotModal.classList.remove("hidden");
  }

  function closeSnapshotModal() {
    snapshotModal.classList.add("hidden");
  }

  function switchInputMode(mode) {
    const isTrack = mode === "track";
    tabTrack.classList.toggle("active", isTrack);
    tabTrack.setAttribute("aria-selected", String(isTrack));
    tabPending.classList.toggle("active", !isTrack);
    tabPending.setAttribute("aria-selected", String(!isTrack));
    trackForm.classList.toggle("hidden", !isTrack);
    pendingForm.classList.toggle("hidden", isTrack);
    if (isTrack) {
      trackingInput.focus();
    } else {
      pendingNoteInput.focus();
    }
  }

  // 查询并保存（可选带入待发货商品的备注）
  function handleSearch(code, carriedNote = "") {
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      showToast("请输入有效的快递单号");
      return false;
    }

    const existingIndex = parcels.findIndex((p) => p.trackingNo === cleaned);
    if (existingIndex !== -1) {
      const existing = parcels[existingIndex];
      if (carriedNote && !existing.note && existing.status !== "arrived_station") {
        existing.note = carriedNote;
        saveParcels();
        render();
      }
      if (existing.status === "arrived_station") {
        showToast("该快递已到驿站，已置顶显示单号和取件号");
      } else {
        openDetailModal(existing.trackingNo);
      }
      return true;
    }

    const parcel = queryTracking(cleaned);
    if (carriedNote && parcel.status !== "arrived_station") {
      parcel.note = carriedNote;
    }
    parcels.unshift(parcel);
    saveParcels();
    render();

    trackingInput.value = "";
    btnClearInput.classList.add("hidden");

    if (parcel.status === "arrived_station") {
      showToast("已到驿站，已置顶显示单号与取件号");
    } else {
      showToast("查询成功并已保存");
      openDetailModal(parcel.trackingNo);
    }
    return true;
  }

  // 事件绑定
  tabTrack.addEventListener("click", () => switchInputMode("track"));
  tabPending.addEventListener("click", () => switchInputMode("pending"));

  trackForm.addEventListener("submit", (e) => {
    e.preventDefault();
    handleSearch(trackingInput.value);
  });

  pendingForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const note = pendingNoteInput.value.trim();
    if (!note) {
      showToast("请输入商品备注");
      return;
    }
    pendingItems.unshift({
      id: `pending_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      note,
      createdAt: Date.now(),
    });
    savePendingItems();
    render();
    pendingNoteInput.value = "";
    btnClearPendingInput.classList.add("hidden");
    showToast("已记入待发货列表");
  });

  trackingInput.addEventListener("input", () => {
    btnClearInput.classList.toggle("hidden", !trackingInput.value);
  });

  btnClearInput.addEventListener("click", () => {
    trackingInput.value = "";
    btnClearInput.classList.add("hidden");
    trackingInput.focus();
  });

  pendingNoteInput.addEventListener("input", () => {
    btnClearPendingInput.classList.toggle("hidden", !pendingNoteInput.value);
  });

  btnClearPendingInput.addEventListener("click", () => {
    pendingNoteInput.value = "";
    btnClearPendingInput.classList.add("hidden");
    pendingNoteInput.focus();
  });

  btnDemoToggle.addEventListener("click", () => {
    demoBar.classList.toggle("hidden");
  });

  demoBar.addEventListener("click", (e) => {
    const chip = e.target.closest(".demo-chip");
    if (!chip) return;
    const code = chip.dataset.code;
    switchInputMode("track");
    trackingInput.value = code;
    btnClearInput.classList.remove("hidden");
    handleSearch(code);
  });

  btnClearAll.addEventListener("click", () => {
    if (parcels.length === 0 && pendingItems.length === 0) {
      showToast("当前没有已保存的记录");
      return;
    }
    if (confirm("确定清空所有已保存的快递与待发货记录吗？（清空前会自动留一份本地快照）")) {
      createLocalSnapshot("清空全部前自动快照");
      parcels = [];
      pendingItems = [];
      persistState({ allowEmptyOverwrite: true });
      CloudSyncGuard.pushNow({ isExplicit: true });
      render();
      showToast("已清空所有记录（可在快照中恢复）");
    }
  });

  btnCloseDetail.addEventListener("click", closeDetailModal);
  detailModal.addEventListener("click", (e) => {
    if (e.target === detailModal) closeDetailModal();
  });

  btnSaveNote.addEventListener("click", () => {
    if (!activeTrackingNo) return;
    const parcel = parcels.find((p) => p.trackingNo === activeTrackingNo);
    if (!parcel) return;
    parcel.note = detailNoteInput.value.trim();
    saveParcels();
    render();
    showToast("备注已保存");
  });

  btnMarkStation.addEventListener("click", () => {
    closeDetailModal();
    openStationModal();
  });

  btnDeleteParcel.addEventListener("click", () => {
    if (!activeTrackingNo) return;
    parcels = parcels.filter((p) => p.trackingNo !== activeTrackingNo);
    saveParcels({ allowEmptyOverwrite: true, snapshotReason: "删除快递前自动快照" });
    closeDetailModal();
    render();
    showToast("已删除该快递记录");
  });

  btnCloseStation.addEventListener("click", closeStationModal);
  btnCancelStation.addEventListener("click", closeStationModal);
  stationModal.addEventListener("click", (e) => {
    if (e.target === stationModal) closeStationModal();
  });

  stationForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!activeTrackingNo) return;
    const code = pickupCodeInput.value.trim();
    if (!code) return;

    const parcel = parcels.find((p) => p.trackingNo === activeTrackingNo);
    if (!parcel) return;

    // 转为已到驿站状态：清空其他展示信息，仅保留单号和取件号
    parcel.status = "arrived_station";
    parcel.statusText = "已到驿站";
    parcel.pickupCode = code;
    parcel.etaText = "";
    parcel.etaSub = "";
    parcel.timeline = [];
    parcel.updatedAt = Date.now();

    saveParcels();
    closeStationModal();
    render();
    showToast("已置顶显示单号和取件号");
  });

  btnCloseBind.addEventListener("click", closeBindModal);
  btnCancelBind.addEventListener("click", closeBindModal);
  bindModal.addEventListener("click", (e) => {
    if (e.target === bindModal) closeBindModal();
  });

  bindForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!activePendingId) return;
    const note = bindNoteInput.value.trim();
    const trackingNo = bindTrackingInput.value.trim();
    if (!trackingNo) return;

    const ok = handleSearch(trackingNo, note);
    if (ok) {
      pendingItems = pendingItems.filter((p) => p.id !== activePendingId);
      savePendingItems();
      closeBindModal();
      render();
    }
  });

  btnSnapshots.addEventListener("click", openSnapshotModal);
  btnCloseSnapshot.addEventListener("click", closeSnapshotModal);
  btnCloseSnapshotFooter.addEventListener("click", closeSnapshotModal);
  snapshotModal.addEventListener("click", (e) => {
    if (e.target === snapshotModal) closeSnapshotModal();
  });
  btnManualSnapshot.addEventListener("click", () => {
    if (createLocalSnapshot("手动备份快照")) {
      renderSnapshots();
      showToast("已保存本地快照");
    } else {
      showToast("当前无数据可备份");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDetailModal();
      closeStationModal();
      closeBindModal();
      closeSnapshotModal();
    }
  });

  // 首次进入若为空，默认展开测试单号条，方便用户直接体验
  if (parcels.length === 0 && pendingItems.length === 0) {
    demoBar.classList.remove("hidden");
  }

  render();
  CloudSyncGuard.initialPull();
})();
