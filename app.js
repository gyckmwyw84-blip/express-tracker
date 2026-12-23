(() => {
  const STORAGE_KEY = "express_tracker_parcels_v1";
  const PENDING_STORAGE_KEY = "express_tracker_pending_v1";
  const SNAPSHOT_STORAGE_KEY = "express_tracker_snapshots_v1";
  const DEFAULT_SF_PHONE_KEY = "express_tracker_default_sf_phone_v1";
  const RECEIVE_REGION_KEY = "express_tracker_receive_region_v1";
  const MAX_SNAPSHOTS = 8;

  // 快递鸟后端代理地址（密钥保存在 Netlify 环境变量中，绝不暴露在前端代码）
  const TRACK_API_URL = "https://gyckmwyw84-express-tracker.netlify.app/.netlify/functions/track";

  // DOM 元素
  const stationPinnedSection = document.getElementById("station-pinned-section");
  const stationPinnedList = document.getElementById("station-pinned-list");
  const tabTrack = document.getElementById("tab-track");
  const tabSms = document.getElementById("tab-sms");
  const tabPending = document.getElementById("tab-pending");
  const trackForm = document.getElementById("track-form");
  const btnTrackSubmit = document.getElementById("btn-track-submit");
  const trackingInput = document.getElementById("tracking-input");
  const trackingNoteInput = document.getElementById("tracking-note-input");
  const trackingPhoneInput = document.getElementById("tracking-phone-input");
  const btnClearInput = document.getElementById("btn-clear-input");
  const smsForm = document.getElementById("sms-form");
  const smsInput = document.getElementById("sms-input");
  const pendingForm = document.getElementById("pending-form");
  const pendingNoteInput = document.getElementById("pending-note-input");
  const btnClearPendingInput = document.getElementById("btn-clear-pending-input");
  const btnPrefs = document.getElementById("btn-prefs");
  const prefsLabel = document.getElementById("prefs-label");
  const btnSnapshots = document.getElementById("btn-snapshots");
  const btnClearAll = document.getElementById("btn-clear-all");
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
  const detailApiNotice = document.getElementById("detail-api-notice");
  const btnRefreshReal = document.getElementById("btn-refresh-real");
  const linkKuaidi100 = document.getElementById("link-kuaidi100");
  const linkBaidu = document.getElementById("link-baidu");
  const btnCopyNo = document.getElementById("btn-copy-no");
  const detailTimelineSection = document.getElementById("detail-timeline-section");
  const detailTimeline = document.getElementById("detail-timeline");
  const detailEtaInput = document.getElementById("detail-eta-input");
  const detailNoteInput = document.getElementById("detail-note-input");
  const detailPhoneInput = document.getElementById("detail-phone-input");
  const btnSaveDetail = document.getElementById("btn-save-detail");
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
  const bindEtaInput = document.getElementById("bind-eta-input");

  // 本地快照恢复弹窗
  const snapshotModal = document.getElementById("snapshot-modal");
  const btnCloseSnapshot = document.getElementById("btn-close-snapshot");
  const btnCloseSnapshotFooter = document.getElementById("btn-close-snapshot-footer");
  const btnManualSnapshot = document.getElementById("btn-manual-snapshot");
  const snapshotList = document.getElementById("snapshot-list");

  // 收件地设置弹窗
  const prefsModal = document.getElementById("prefs-modal");
  const btnClosePrefs = document.getElementById("btn-close-prefs");
  const btnCancelPrefs = document.getElementById("btn-cancel-prefs");
  const prefsForm = document.getElementById("prefs-form");
  const prefsProvinceInput = document.getElementById("prefs-province-input");
  const prefsCityInput = document.getElementById("prefs-city-input");
  const prefsPhoneInput = document.getElementById("prefs-phone-input");

  const toastEl = document.getElementById("toast");

  let parcels = loadJsonArray(STORAGE_KEY);
  let pendingItems = loadJsonArray(PENDING_STORAGE_KEY);
  let defaultSfPhone = localStorage.getItem(DEFAULT_SF_PHONE_KEY) || "";
  let receiveRegion = loadReceiveRegion();
  let activeTrackingNo = null;
  let activePendingId = null;
  let toastTimer = null;
  let isAutoRefreshing = false;
  let queuedAutoRefresh = false;

  function loadReceiveRegion() {
    try {
      const raw = localStorage.getItem(RECEIVE_REGION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return {
        province: parsed?.province || "",
        city: parsed?.city || "",
      };
    } catch {
      return { province: "", city: "" };
    }
  }

  function updatePrefsLabel() {
    if (receiveRegion.city) {
      prefsLabel.textContent = receiveRegion.city;
    } else {
      prefsLabel.textContent = "设置收件地";
    }
  }

  if (defaultSfPhone) {
    trackingPhoneInput.value = defaultSfPhone;
  }
  updatePrefsLabel();

  function rememberSfPhone(phone) {
    const cleaned = String(phone || "").trim();
    if (/^\d{4}$/.test(cleaned)) {
      defaultSfPhone = cleaned;
      localStorage.setItem(DEFAULT_SF_PHONE_KEY, cleaned);
    }
  }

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

  // 云同步防空覆盖保护层
  const CloudSyncGuard = {
    enabled: false,
    hasCompletedInitialPull: false,
    lastKnownCloudNonEmpty: false,
    pushTimer: null,
    remoteAdapter: null,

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
          this.hasCompletedInitialPull = true;
          await this.pushNow({ isExplicit: false });
          return;
        }

        if (!cloudEmpty) {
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
      if (!this.enabled || !this.remoteAdapter || !this.hasCompletedInitialPull) return;
      clearTimeout(this.pushTimer);
      this.pushTimer = setTimeout(() => {
        this.pushNow({ isExplicit: false });
      }, 1000);
    },

    async pushNow({ isExplicit = false } = {}) {
      if (!this.enabled || !this.remoteAdapter) return false;
      if (!this.hasCompletedInitialPull && !isExplicit) return false;

      const currentState = { parcels, pendingItems };
      if (isStateEmpty(currentState) && this.lastKnownCloudNonEmpty && !isExplicit) {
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
    }, 2600);
  }

  function formatTime(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function detectCarrier(code) {
    const upper = code.toUpperCase();
    if (upper.startsWith("SF")) return "顺丰速运";
    if (upper.startsWith("JD")) return "京东物流";
    if (upper.startsWith("YT")) return "圆通速递";
    if (upper.startsWith("ZT") || upper.startsWith("75") || upper.startsWith("78") || upper.startsWith("73")) return "中通快递";
    if (upper.startsWith("YD") || upper.startsWith("43") || upper.startsWith("46")) return "韵达快递";
    if (upper.startsWith("ST") || upper.startsWith("77")) return "申通快递";
    if (upper.startsWith("JT")) return "极兔速递";
    if (upper.startsWith("EMS") || upper.startsWith("11") || upper.startsWith("98")) return "邮政 EMS";
    if (upper.startsWith("DPK") || upper.startsWith("DP")) return "德邦快递";
    return "快递包裹";
  }

  function getRealLookupUrls(trackingNo) {
    const encoded = encodeURIComponent(trackingNo);
    return {
      kuaidi100: `https://m.kuaidi100.com/result.jsp?nu=${encoded}`,
      baidu: `https://www.baidu.com/s?wd=${encoded}`,
    };
  }

  // 调用 Netlify 后端代理查询快递鸟真实物流（绝不编造假数据）
  async function fetchRealTracking(trackingNo, customerName = "") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(TRACK_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          trackingNo,
          customerName,
          receiveProvince: receiveRegion.province,
          receiveCity: receiveRegion.city,
        }),
        signal: controller.signal,
      });
      const data = await res.json();
      return data;
    } catch {
      return {
        ok: false,
        error: "暂未连接到快递鸟代理接口（当前网络可能无法直连 Netlify，或认证仍在审核中），可先点下方「快递100 / 百度查件」查看实时物流",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // 解析菜鸟驿站 / 兔喜 / 丰巢 / 妈妈驿站等取件短信
  function parsePickupSms(text) {
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) return null;

    let pickupCode = "";
    const shelfMatch = cleaned.match(/(?:取件码|取货码|提货码|凭|编号|货架号)?\s*[:：]?\s*([A-Za-z]?\d{1,3}-\d{1,3}-\d{2,5})/i);
    if (shelfMatch) {
      pickupCode = shelfMatch[1].toUpperCase();
    } else {
      const codeMatch = cleaned.match(/(?:取件码|取货码|提货码|验证码|取件密码|凭码|凭)\s*[:：为是]?\s*([A-Za-z0-9-]{4,12})/i);
      if (codeMatch) {
        pickupCode = codeMatch[1].toUpperCase();
      }
    }

    if (!pickupCode) return null;

    let trackingNo = "";
    const fullNoMatch = cleaned.match(/\b((?:SF|YT|ZT|ZTO|YD|ST|STO|JD|JT|EMS|DPK)?\d{10,18})\b/i);
    if (fullNoMatch) {
      trackingNo = fullNoMatch[1].toUpperCase();
    } else {
      const tailMatch = cleaned.match(/(?:单号|尾号|运单号?)\s*[:：为是]?\s*(\d{4,8})/);
      if (tailMatch) {
        const tail = tailMatch[1];
        const matched = parcels.find((p) => p.trackingNo.endsWith(tail));
        trackingNo = matched ? matched.trackingNo : `尾号 ${tail}`;
      } else {
        trackingNo = "驿站包裹";
      }
    }

    return { trackingNo, pickupCode };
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

        const latest = Array.isArray(p.timeline) && p.timeline.length > 0 ? p.timeline[0] : null;
        card.innerHTML = `
          <div class="parcel-top">
            <div class="parcel-meta">
              <span class="carrier-tag">${escapeHtml(p.carrier || detectCarrier(p.trackingNo))}</span>
              <span class="parcel-no">${escapeHtml(p.trackingNo)}</span>
            </div>
            <span class="status-pill ${p.status === "delivering" ? "delivering" : ""}">${escapeHtml(p.statusText || "在途中")}</span>
          </div>
          ${p.note ? `<div class="parcel-note">${escapeHtml(p.note)}</div>` : ""}
          <div class="parcel-eta-row">
            <span class="parcel-eta-label">预计到达</span>
            <span class="parcel-eta-time">${escapeHtml(p.etaText || "待物流更新")}</span>
          </div>
          ${
            latest
              ? `<div class="parcel-latest">${escapeHtml(latest.desc)}</div>
                 <div class="parcel-latest-time">${escapeHtml(latest.time)}</div>`
              : `<div class="parcel-latest-time">保存于 ${escapeHtml(formatTime(new Date(p.updatedAt || Date.now())))} · 点击查看/刷新真实物流</div>`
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

    // 3. 待发货列表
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

    emptyState.classList.toggle("hidden", hasAnyVisible || stationParcels.length > 0);
  }

  function openDetailModal(trackingNo) {
    const parcel = parcels.find((p) => p.trackingNo === trackingNo);
    if (!parcel || parcel.status === "arrived_station") return;

    activeTrackingNo = trackingNo;
    detailCarrier.textContent = parcel.carrier || detectCarrier(parcel.trackingNo);
    detailStatus.textContent = parcel.statusText || "在途中";
    detailStatus.className = `status-pill ${parcel.status === "delivering" ? "delivering" : ""}`;
    detailModalTitle.textContent = parcel.trackingNo;

    const urls = getRealLookupUrls(parcel.trackingNo);
    linkKuaidi100.href = urls.kuaidi100;
    linkBaidu.href = urls.baidu;

    if (parcel.apiNotice) {
      detailApiNotice.textContent = parcel.apiNotice;
      detailApiNotice.classList.remove("hidden");
    } else {
      detailApiNotice.classList.add("hidden");
    }

    const timeline = Array.isArray(parcel.timeline) ? parcel.timeline : [];
    if (timeline.length > 0) {
      detailTimelineSection.classList.remove("hidden");
      detailTimeline.innerHTML = "";
      timeline.forEach((node) => {
        const li = document.createElement("li");
        li.className = "timeline-item";
        li.innerHTML = `
          <span class="timeline-dot"></span>
          <div class="timeline-desc">${escapeHtml(node.desc)}</div>
          <div class="timeline-time">${escapeHtml(node.time)}</div>
        `;
        detailTimeline.appendChild(li);
      });
    } else {
      detailTimelineSection.classList.add("hidden");
      detailTimeline.innerHTML = "";
    }

    detailEtaInput.value = parcel.etaText || "";
    detailNoteInput.value = parcel.note || "";
    detailPhoneInput.value = parcel.customerName || (parcel.trackingNo.startsWith("SF") ? defaultSfPhone : "");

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
    bindEtaInput.value = "";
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

  function openPrefsModal() {
    prefsProvinceInput.value = receiveRegion.province || "";
    prefsCityInput.value = receiveRegion.city || "";
    prefsPhoneInput.value = defaultSfPhone || "";
    prefsModal.classList.remove("hidden");
    setTimeout(() => prefsProvinceInput.focus(), 50);
  }

  function closePrefsModal() {
    prefsModal.classList.add("hidden");
  }

  function switchInputMode(mode) {
    const modes = [
      { key: "track", tab: tabTrack, form: trackForm, focusEl: trackingInput },
      { key: "sms", tab: tabSms, form: smsForm, focusEl: smsInput },
      { key: "pending", tab: tabPending, form: pendingForm, focusEl: pendingNoteInput },
    ];
    modes.forEach(({ key, tab, form, focusEl }) => {
      const active = key === mode;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
      form.classList.toggle("hidden", !active);
      if (active) focusEl.focus();
    });
  }

  function applyRealResultToParcel(parcel, apiRes) {
    if (apiRes && apiRes.ok) {
      parcel.carrier = apiRes.carrier || parcel.carrier || detectCarrier(parcel.trackingNo);
      parcel.statusText = apiRes.statusText || "在途中";
      parcel.timeline = Array.isArray(apiRes.timeline) ? apiRes.timeline : [];
      if (apiRes.etaText) parcel.etaText = apiRes.etaText;
      parcel.apiNotice = parcel.timeline.length === 0 ? "快递鸟已返回，但该单号暂无物流轨迹" : "";
      if (apiRes.status === "arrived_station" && apiRes.pickupCode) {
        parcel.status = "arrived_station";
        parcel.pickupCode = apiRes.pickupCode;
        parcel.etaText = "";
        parcel.timeline = [];
        parcel.apiNotice = "";
      } else {
        parcel.status = apiRes.status === "delivering" ? "delivering" : "in_transit";
      }
    } else {
      parcel.apiNotice = apiRes?.error || "暂未拉取到真实物流";
    }
    parcel.updatedAt = Date.now();
  }

  // 查询真实物流并保存
  async function queryAndSaveTracking(rawCode, { note = "", etaText = "", customerName = "" } = {}) {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      showToast("请输入有效的快递单号");
      return false;
    }

    let parcel = parcels.find((p) => p.trackingNo === cleaned);
    if (parcel && parcel.status === "arrived_station") {
      showToast("该快递已到驿站，已置顶显示单号和取件号");
      return true;
    }

    const phone = customerName.trim() || (cleaned.startsWith("SF") ? defaultSfPhone : "");
    if (phone) rememberSfPhone(phone);
    const apiRes = await fetchRealTracking(cleaned, phone);

    if (!parcel) {
      parcel = {
        trackingNo: cleaned,
        carrier: detectCarrier(cleaned),
        status: "in_transit",
        statusText: "在途中",
        pickupCode: "",
        etaText: etaText.trim(),
        note: note.trim(),
        customerName: phone,
        timeline: [],
        apiNotice: "",
        updatedAt: Date.now(),
      };
      parcels.unshift(parcel);
    } else {
      if (note.trim()) parcel.note = note.trim();
      if (etaText.trim()) parcel.etaText = etaText.trim();
      if (phone) parcel.customerName = phone;
    }

    applyRealResultToParcel(parcel, apiRes);
    saveParcels();
    render();

    if (parcel.status === "arrived_station") {
      showToast(`已到达驿站，自动置顶取件号 ${parcel.pickupCode}`);
    } else {
      showToast(apiRes?.ok ? "已获取真实物流并保存" : "单号已保存（等待接口生效后可一键刷新）");
      openDetailModal(parcel.trackingNo);
    }
    return true;
  }

  // 事件绑定
  tabTrack.addEventListener("click", () => switchInputMode("track"));
  tabSms.addEventListener("click", () => switchInputMode("sms"));
  tabPending.addEventListener("click", () => switchInputMode("pending"));

  trackForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    btnTrackSubmit.disabled = true;
    btnTrackSubmit.textContent = "查询中...";
    try {
      const ok = await queryAndSaveTracking(trackingInput.value, {
        note: trackingNoteInput.value,
        customerName: trackingPhoneInput.value,
      });
      if (ok) {
        trackingInput.value = "";
        trackingNoteInput.value = "";
        trackingPhoneInput.value = defaultSfPhone;
        btnClearInput.classList.add("hidden");
      }
    } finally {
      btnTrackSubmit.disabled = false;
      btnTrackSubmit.textContent = "查询并保存";
    }
  });

  smsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const parsed = parsePickupSms(smsInput.value);
    if (!parsed) {
      showToast("未识别到取件码，请确认短信里包含取件号（如 3-2-4081）");
      return;
    }

    const existing = parcels.find((p) => p.trackingNo === parsed.trackingNo);
    if (existing) {
      existing.status = "arrived_station";
      existing.pickupCode = parsed.pickupCode;
      existing.etaText = "";
      existing.timeline = [];
      existing.apiNotice = "";
      existing.updatedAt = Date.now();
    } else {
      parcels.unshift({
        trackingNo: parsed.trackingNo,
        carrier: "",
        status: "arrived_station",
        statusText: "已到驿站",
        pickupCode: parsed.pickupCode,
        etaText: "",
        note: "",
        customerName: "",
        timeline: [],
        apiNotice: "",
        updatedAt: Date.now(),
      });
    }

    saveParcels();
    render();
    smsInput.value = "";
    showToast(`已置顶取件号 ${parsed.pickupCode}`);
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

  btnRefreshReal.addEventListener("click", async () => {
    if (!activeTrackingNo) return;
    const parcel = parcels.find((p) => p.trackingNo === activeTrackingNo);
    if (!parcel) return;

    btnRefreshReal.disabled = true;
    btnRefreshReal.textContent = "刷新中...";
    try {
      const phone = detailPhoneInput.value.trim() || (parcel.trackingNo.startsWith("SF") ? defaultSfPhone : "");
      if (phone) rememberSfPhone(phone);
      parcel.customerName = phone;
      const apiRes = await fetchRealTracking(parcel.trackingNo, parcel.customerName);
      applyRealResultToParcel(parcel, apiRes);
      saveParcels();
      render();
      if (parcel.status === "arrived_station") {
        closeDetailModal();
        showToast(`已到达驿站，自动置顶取件号 ${parcel.pickupCode}`);
      } else {
        openDetailModal(parcel.trackingNo);
        showToast(apiRes?.ok ? "已刷新真实物流" : "暂未获取到最新轨迹");
      }
    } finally {
      btnRefreshReal.disabled = false;
      btnRefreshReal.textContent = "刷新真实物流";
    }
  });

  btnCopyNo.addEventListener("click", () => {
    if (!activeTrackingNo) return;
    copyText(activeTrackingNo, `已复制单号 ${activeTrackingNo}`);
  });

  btnSaveDetail.addEventListener("click", async () => {
    if (!activeTrackingNo) return;
    const parcel = parcels.find((p) => p.trackingNo === activeTrackingNo);
    if (!parcel) return;
    const prevPhone = parcel.customerName || "";
    const nextPhone = detailPhoneInput.value.trim();
    if (nextPhone) rememberSfPhone(nextPhone);

    parcel.etaText = detailEtaInput.value.trim();
    parcel.note = detailNoteInput.value.trim();
    parcel.customerName = nextPhone;
    parcel.updatedAt = Date.now();
    saveParcels();
    render();

    // 如果刚补充了顺丰手机号后 4 位，自动顺手刷新一次真实物流
    if (nextPhone && nextPhone !== prevPhone) {
      btnRefreshReal.click();
    } else {
      closeDetailModal();
      showToast("已保存修改");
    }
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

    parcel.status = "arrived_station";
    parcel.statusText = "已到驿站";
    parcel.pickupCode = code;
    parcel.etaText = "";
    parcel.timeline = [];
    parcel.apiNotice = "";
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

  bindForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activePendingId) return;
    const note = bindNoteInput.value.trim();
    const trackingNo = bindTrackingInput.value.trim();
    const etaText = bindEtaInput.value.trim();
    if (!trackingNo) return;

    const ok = await queryAndSaveTracking(trackingNo, { note, etaText });
    if (ok) {
      pendingItems = pendingItems.filter((p) => p.id !== activePendingId);
      savePendingItems();
      closeBindModal();
      render();
    }
  });

  btnPrefs.addEventListener("click", openPrefsModal);
  btnClosePrefs.addEventListener("click", closePrefsModal);
  btnCancelPrefs.addEventListener("click", closePrefsModal);
  prefsModal.addEventListener("click", (e) => {
    if (e.target === prefsModal) closePrefsModal();
  });
  prefsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    receiveRegion = {
      province: prefsProvinceInput.value.trim(),
      city: prefsCityInput.value.trim(),
    };
    localStorage.setItem(RECEIVE_REGION_KEY, JSON.stringify(receiveRegion));
    if (prefsPhoneInput.value.trim()) {
      rememberSfPhone(prefsPhoneInput.value.trim());
      trackingPhoneInput.value = defaultSfPhone;
    }
    updatePrefsLabel();
    closePrefsModal();
    showToast("已保存收件地，正在刷新精准到达时间...");
    autoRefreshAllTransit();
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
      closePrefsModal();
    }
  });

  // 打开页面自动刷新所有在途快递的真实物流
  async function autoRefreshAllTransit() {
    if (isAutoRefreshing) {
      queuedAutoRefresh = true;
      return;
    }
    const targets = parcels.filter((p) => p.status !== "arrived_station");
    if (targets.length === 0) return;

    isAutoRefreshing = true;
    queuedAutoRefresh = false;
    transitCount.textContent = `${targets.length} · 刷新中`;
    let updatedAny = false;
    let newlyArrivedCount = 0;

    try {
      await Promise.all(
        targets.map(async (parcel) => {
          const phone = parcel.customerName || (parcel.trackingNo.startsWith("SF") ? defaultSfPhone : "");
          if (phone && !parcel.customerName) parcel.customerName = phone;
          const apiRes = await fetchRealTracking(parcel.trackingNo, phone);
          if (apiRes && apiRes.ok) {
            updatedAny = true;
            const wasStation = parcel.status === "arrived_station";
            applyRealResultToParcel(parcel, apiRes);
            if (!wasStation && parcel.status === "arrived_station") {
              newlyArrivedCount += 1;
            }
          } else if (apiRes && apiRes.error) {
            parcel.apiNotice = apiRes.error;
          }
        })
      );
      saveParcels();
      render();
      if (newlyArrivedCount > 0) {
        showToast(`有 ${newlyArrivedCount} 个包裹已到驿站，已自动置顶`);
      } else if (updatedAny) {
        showToast("已自动刷新最新真实物流");
      }
    } finally {
      isAutoRefreshing = false;
      render();
      if (queuedAutoRefresh) {
        queuedAutoRefresh = false;
        autoRefreshAllTransit();
      }
    }
  }

  render();
  CloudSyncGuard.initialPull().then(() => {
    autoRefreshAllTransit();
  });
})();
