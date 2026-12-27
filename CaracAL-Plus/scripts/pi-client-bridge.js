(() => {
  const BUTTON_ID = "pi-hub-button";
  const MENU_ID = "pi-tools-menu";
  let lastDashboardRequestId = "";
  const OVERLAY_ID = "pi-tools-overlay";
  const NOTICE_ID = "pi-tools-notice";

  const GAME_ACTIONS = [
    { label: "Merchant Dashboard", fn: "openMerchantPanel" },
    { label: "Party / Merchant Trio", fn: "openMerchantTrioDashboardPanel" },
    { label: "Trio Dashboard", fn: "openTrioPanel" },
    { label: "Merchant Options", fn: "openMerchantConfigPanel" },
    { label: "Trio Options", fn: "openMerchantTrioOptionsPanel" },
    { label: "Combat Options", fn: "openTrioOptionsPanel" },
    { label: "Merchant Activity Log", fn: "openMerchantLogPanel" },
    { label: "Loot Rules", fn: "openMerchantLootPanel" },
    { label: "Upgrade Rules", fn: "openMerchantUpgradePanel" },
    { label: "Trio Runtime Control", fn: "openMerchantTrioRuntimePanel" },
    { label: "Trio Hunt Panel", fn: "openMerchantTrioHuntPanel" },
    { label: "Gear Tiers", fn: "openGearTiersWindow" },
  ];

  function style(element, values) {
    Object.assign(element.style, values);
    return element;
  }

  function makeButton(label, onClick, disabled = false) {
    const button = style(document.createElement("button"), {
      display: "block",
      width: "100%",
      boxSizing: "border-box",
      margin: "4px 0",
      padding: "7px 9px",
      cursor: disabled ? "not-allowed" : "pointer",
      border: "1px solid #666",
      borderRadius: "4px",
      background: disabled ? "#252525" : "#353535",
      color: disabled ? "#888" : "#fff",
      textAlign: "left",
      font: "13px system-ui, sans-serif",
    });
    button.type = "button";
    button.textContent = label;
    button.disabled = disabled;
    if (!disabled) button.addEventListener("click", onClick);
    return button;
  }

  function showNotice(message) {
    document.getElementById(NOTICE_ID)?.remove();
    const notice = style(document.createElement("div"), {
      position: "fixed",
      left: "8px",
      top: "52px",
      zIndex: "2147483647",
      maxWidth: "360px",
      padding: "8px 10px",
      border: "1px solid #777",
      borderRadius: "4px",
      background: "rgba(32, 32, 32, .96)",
      color: "#fff",
      font: "12px system-ui, sans-serif",
      boxShadow: "0 2px 8px rgba(0,0,0,.35)",
    });
    notice.id = NOTICE_ID;
    notice.textContent = message;
    document.body.appendChild(notice);
    window.setTimeout(() => notice.remove(), 4500);
  }

  function closeOverlay() {
    document.getElementById(OVERLAY_ID)?.remove();
  }

  function openOverlay(title, source, frameTitle) {
    closeOverlay();
    const overlay = style(document.createElement("div"), {
      position: "fixed",
      inset: "0",
      zIndex: "2147483646",
      display: "flex",
      flexDirection: "column",
      background: "#111",
    });
    overlay.id = OVERLAY_ID;

    const toolbar = style(document.createElement("div"), {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "44px",
      padding: "6px 10px",
      boxSizing: "border-box",
      background: "#202020",
      color: "#eee",
      font: "14px system-ui, sans-serif",
    });

    const close = makeButton("Back to Game", closeOverlay);
    style(close, { width: "auto", margin: "0" });

    const label = document.createElement("span");
    label.textContent = title;
    toolbar.append(close, label);

    const frame = style(document.createElement("iframe"), {
      flex: "1 1 auto",
      width: "100%",
      border: "0",
      background: "#fff",
    });
    frame.title = frameTitle;
    frame.src = source;

    overlay.append(toolbar, frame);
    document.body.appendChild(overlay);
  }

  function openHub() {
    openOverlay("Character Hub (this server)", "/_alhub/hub", "Adventure Land Character Hub");
  }

  function openMonitor() {
    const site = window.CARACAL_SITE || {};
    const isPublic = site.monitorHost && window.location.hostname === site.clientHost;
    const monitorUrl = new URL(isPublic ? "https://" + site.monitorHost + "/" : window.location.href);
    if (!isPublic) monitorUrl.port = String(site.monitorPort || 9024);
    monitorUrl.pathname = "/";
    monitorUrl.search = "";
    monitorUrl.hash = "";
    openOverlay("Headless Character Monitor", monitorUrl.toString(), "Headless character monitor");
  }

  function invokeGameAction(action, options = {}) {
    const fn = window[action.fn];
    if (typeof fn !== "function") {
      if (options.retry && (options.attempt || 0) < 120) {
        if ((options.attempt || 0) === 0) {
          showNotice("Opening " + action.label + " after its CODE modules finish loading...");
        }
        window.setTimeout(() => invokeGameAction(action, {
          ...options,
          attempt: (options.attempt || 0) + 1,
        }), 250);
        return;
      }
      showNotice(action.label + " is available after the game character and its CODE modules finish loading.");
      return;
    }
    try {
      fn();
      document.getElementById(MENU_ID)?.remove();
    } catch (error) {
      showNotice(action.label + " failed: " + (error && error.message ? error.message : error));
      console.error("Tools action failed", action.fn, error);
    }
  }

  function isTrustedPiMonitorMessage(event) {
    if (event.source !== window.parent) return false;
    try {
      const origin = new URL(event.origin);
      return origin.hostname === window.location.hostname ||
        !!window.CARACAL_SITE?.monitorHost && origin.hostname === window.CARACAL_SITE.monitorHost;
    } catch (_) {
      return false;
    }
  }

  window.addEventListener("message", (event) => {
    if (!isTrustedPiMonitorMessage(event)) return;
    const data = event.data;
    if (!data || data.type !== "pi-open-script-dashboard") return;
    if (data.requestId && data.requestId === lastDashboardRequestId) return;
    if (data.requestId) lastDashboardRequestId = data.requestId;
    const action = GAME_ACTIONS.find((candidate) => candidate.fn === data.action);
    if (!action) {
      showNotice("Unknown dashboard action.");
      return;
    }
    invokeGameAction(action, { retry: true });
  });

  /** One line of the menu: an icon or nothing at the left, and a dot at the right when the panel can be opened. */
  function menuLine(label, onClick, { icon = "", dot = false, disabled = false } = {}) {
    const line = makeButton("", onClick, disabled);
    style(line, { display: "flex", alignItems: "center", gap: "9px", margin: "0", padding: "7px 9px", border: "0", borderRadius: "6px", background: "none", color: disabled ? "#7d899c" : "#e8edf6" });
    if (!disabled) {
      line.addEventListener("mouseenter", () => { line.style.background = "rgba(148,163,196,.16)"; });
      line.addEventListener("mouseleave", () => { line.style.background = "none"; });
    }
    if (icon) line.append(style(Object.assign(document.createElement("span"), { textContent: icon }), { width: "18px", textAlign: "center" }));
    line.append(style(Object.assign(document.createElement("span"), { textContent: label }), { flex: "1" }));
    if (dot) line.append(style(document.createElement("span"), { width: "7px", height: "7px", borderRadius: "50%", background: "#46c67a" }));
    return line;
  }

  function openToolsMenu() {
    const current = document.getElementById(MENU_ID);
    if (current) {
      current.remove();
      return;
    }
    const menu = style(document.createElement("div"), {
      position: "fixed", top: "48px", left: "8px", zIndex: "2147483645", width: "240px", maxHeight: "calc(100vh - 58px)", overflowY: "auto", padding: "6px", boxSizing: "border-box",
      border: "1px solid rgba(148,163,196,.3)", borderRadius: "10px", background: "#131a25", color: "#e8edf6", boxShadow: "0 10px 34px rgba(0,0,0,.55)", font: "13px system-ui, sans-serif",
    });
    menu.id = MENU_ID;
    const divider = () => style(document.createElement("div"), { height: "1px", margin: "6px 0", background: "rgba(148,163,196,.22)" });
    const heading = (text) => style(Object.assign(document.createElement("div"), { textContent: text }), { padding: "3px 9px 4px", color: "#93a0b6", font: "12px system-ui, sans-serif" });
    menu.append(menuLine("Headless Monitor", openMonitor, { icon: "🖥" }), menuLine("Character Hub", openHub, { icon: "👥" }), divider(), heading("Active Panels"));
    const ready = GAME_ACTIONS.filter((action) => typeof window[action.fn] === "function"), waiting = GAME_ACTIONS.filter((action) => !ready.includes(action));
    menu.append(...ready.map((action) => menuLine(action.label, () => invokeGameAction(action), { dot: true })));
    if (!ready.length) menu.append(style(heading("None yet. They appear when a character's CODE has loaded."), { lineHeight: "1.4" }));
    if (waiting.length) {
      const more = document.createElement("details"), summary = style(Object.assign(document.createElement("summary"), { textContent: `Other character panels (${waiting.length})` }), { padding: "7px 9px", color: "#93a0b6", cursor: "pointer" });
      more.append(summary, ...waiting.map((action) => menuLine(action.label, () => {}, { disabled: true })));
      menu.append(divider(), more);
    }
    document.body.appendChild(menu);
  }

  function mountButton() {
    if (!document.body || document.getElementById(BUTTON_ID)) return;
    const button = style(document.createElement("button"), {
      position: "fixed", top: "8px", left: "8px", zIndex: "2147483645", cursor: "pointer", border: "1px solid rgba(148,163,196,.34)", borderRadius: "8px", padding: "7px 12px",
      background: "#131a25", color: "#f0c35c", font: "600 13.5px system-ui, sans-serif", boxShadow: "0 3px 12px rgba(0,0,0,.4)",
    });
    button.id = BUTTON_ID;
    button.type = "button";
    button.textContent = "✦ CaracAL+";
    button.title = "Open CaracAL+ tools, Hub, and custom Adventure Land panels";
    button.addEventListener("click", openToolsMenu);
    document.body.appendChild(button);
  }

  document.addEventListener("pointerdown", (event) => { if (!event.target.closest?.("#" + MENU_ID + ", #" + BUTTON_ID)) document.getElementById(MENU_ID)?.remove(); });
  document.addEventListener("DOMContentLoaded", mountButton);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      document.getElementById(MENU_ID)?.remove();
      closeOverlay();
    }
  });
  mountButton();
  window.setInterval(mountButton, 1000);
})();
