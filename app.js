(() => {
  const STORAGE_KEY = "express_tracker_parcels_v1";
  const PENDING_STORAGE_KEY = "express_tracker_pending_v1";
  const SNAPSHOT_STORAGE_KEY = "express_tracker_snapshots_v1";
  const MAX_SNAPSHOTS = 8;

  // DOM 元素
  const stationPinnedSection = document.getElementById("station-pinned-section");
  const stationPinnedList = document.getElementById("station-pinned-list");
  const tabTrack = document.getElementById("tab-track");
  const tabSms = document.getElementById("tab-sms");
  const tabPending = document.getElementById("tab-pending");
  const trackForm = document.getElementById("track-form");
  const trackingInput = document.getElementById("tracking-input");
  const trackingNoteInput = document.getElementById("tracking-note-input");
  const trackingEtaInput = document.getElementById("tracking-eta-input");
  const btnClearInput = document.getElementById("btn-clear-input");
  const smsForm = document.getElementById("sms-form");
  const smsInput = document.getElementById("sms-input");
  const pendingForm = document.getElementById("pending-form");
  const pendingNoteInput = document.getElementById("pending-note-input");
  const btnClearPendingInput = document.getElementById("btn-clear-pending-input");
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
  const linkKuaidi100 = document.getElementById("link-kuaidi100");
  const linkBaidu = document.getElementById("link-baidu");
  const btnCopyNo = document.getElementById("btn-copy-no");
  const detailEtaInput = document.getElementById("detail-eta-input");
  const detailNoteInput = document.getElementById("detail-note-input");
  const detailProgressInput = document.getElementById("detail-progress-input");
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

  const toastEl = document.getElementById("toast");

  let parcels = loadJsonArray(STORAGE_KEY);
  let pendingItems = loadJsonArray(PENDING_STORAGE_KEY);
  let activeTrackingNo = null;
  let activePendingId = null;
  let toastTimer = null;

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
    }, 2400);
  }

  function formatTime(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  // 根据真实常见快递单号规则识别快递公司（不做虚假轨迹生成）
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

  // 解析菜鸟驿站 / 兔喜 / 丰巢 / 妈妈驿站等取件短信
  function parsePickupSms(text) {
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned) return null;

    // 1. 提取取件码：支持 "3-2-4081"、"12-3-509"、"A-2-108"、"取件码 829104"、"凭 682910" 等常见格式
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

    // 2. 提取单号（完整单号或尾号）
    let trackingNo = "";
    const fullNoMatch = cleaned.match(/\b((?:SF|YT|ZT|ZTO|YD|ST|STO|JD|JT|EMS|DPK)?\d{10,18})\b/i);
    if (fullNoMatch) {
      trackingNo = fullNoMatch[1].toUpperCase();
    } else {
      const tailMatch = cleaned.match(/(?:单号|尾号|运单号?)\s*[:：为是]?\s*(\d{4,8})/);
      if (tailMatch) {
        const tail = tailMatch[1];
        // 如果已保存的在途单号里正好有该尾号，自动关联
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

    // 2. 在途快递列表（只显示真实保存的信息，无任何假数据）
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

        card.innerHTML = `
          <div class="parcel-top">
            <div class="parcel-meta">
              <span class="carrier-tag">${escapeHtml(p.carrier || detectCarrier(p.trackingNo))}</span>
              <span class="parcel-no">${escapeHtml(p.trackingNo)}</span>
            </div>
            <span class="status-pill">在途中</span>
          </div>
          ${p.note ? `<div class="parcel-note">${escapeHtml(p.note)}</div>` : ""}
          <div class="parcel-eta-row">
            <span class="parcel-eta-label">预计到达</span>
            <span class="parcel-eta-time">${escapeHtml(p.etaText || "点击查真实物流后填入")}</span>
          </div>
          ${p.progress ? `<div class="parcel-latest">${escapeHtml(p.progress)}</div>` : ""}
          <div class="parcel-latest-time">保存于 ${escapeHtml(formatTime(new Date(p.updatedAt || Date.now())))} · 点击查真实物流</div>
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
    detailStatus.textContent = "在途中";
    detailModalTitle.textContent = parcel.trackingNo;

    const urls = getRealLookupUrls(parcel.trackingNo);
    linkKuaidi100.href = urls.kuaidi100;
    linkBaidu.href = urls.baidu;

    detailEtaInput.value = parcel.etaText || "";
    detailNoteInput.value = parcel.note || "";
    detailProgressInput.value = parcel.progress || "";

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

  // 保存真实快递单号并打开详情（支持一键跳转官方查真实物流）
  function saveTracking(rawCode, { note = "", etaText = "" } = {}) {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      showToast("请输入有效的快递单号");
      return false;
    }

    const existing = parcels.find((p) => p.trackingNo === cleaned);
    if (existing) {
      if (existing.status === "arrived_station") {
        showToast("该快递已到驿站，已置顶显示单号和取件号");
      } else {
        if (note && !existing.note) existing.note = note;
        if (etaText && !existing.etaText) existing.etaText = etaText;
        saveParcels();
        render();
        openDetailModal(existing.trackingNo);
      }
      return true;
    }

    const parcel = {
      trackingNo: cleaned,
      carrier: detectCarrier(cleaned),
      status: "in_transit",
      pickupCode: "",
      etaText: etaText.trim(),
      note: note.trim(),
      progress: "",
      updatedAt: Date.now(),
    };

    parcels.unshift(parcel);
    saveParcels();
    render();
    showToast("已保存，可点击上方按钮查真实物流");
    openDetailModal(parcel.trackingNo);
    return true;
  }

  // 事件绑定
  tabTrack.addEventListener("click", () => switchInputMode("track"));
  tabSms.addEventListener("click", () => switchInputMode("sms"));
  tabPending.addEventListener("click", () => switchInputMode("pending"));

  trackForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const ok = saveTracking(trackingInput.value, {
      note: trackingNoteInput.value,
      etaText: trackingEtaInput.value,
    });
    if (ok) {
      trackingInput.value = "";
      trackingNoteInput.value = "";
      trackingEtaInput.value = "";
      btnClearInput.classList.add("hidden");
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
      existing.progress = "";
      existing.updatedAt = Date.now();
    } else {
      parcels.unshift({
        trackingNo: parsed.trackingNo,
        carrier: "",
        status: "arrived_station",
        pickupCode: parsed.pickupCode,
        etaText: "",
        note: "",
        progress: "",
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

  btnCopyNo.addEventListener("click", () => {
    if (!activeTrackingNo) return;
    copyText(activeTrackingNo, `已复制单号 ${activeTrackingNo}`);
  });

  btnSaveDetail.addEventListener("click", () => {
    if (!activeTrackingNo) return;
    const parcel = parcels.find((p) => p.trackingNo === activeTrackingNo);
    if (!parcel) return;
    parcel.etaText = detailEtaInput.value.trim();
    parcel.note = detailNoteInput.value.trim();
    parcel.progress = detailProgressInput.value.trim();
    parcel.updatedAt = Date.now();
    saveParcels();
    render();
    closeDetailModal();
    showToast("已保存修改");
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
    parcel.pickupCode = code;
    parcel.etaText = "";
    parcel.progress = "";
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
    const etaText = bindEtaInput.value.trim();
    if (!trackingNo) return;

    const ok = saveTracking(trackingNo, { note, etaText });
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

  render();
  CloudSyncGuard.initialPull();
})();
