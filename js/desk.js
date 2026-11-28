import { start, turn } from "./clerk.js";

const NUMBER = "923283229321";
const SESSION_KEY = "saltanat-desk";

export function mountDesk() {
  const dock = document.querySelector("#wa-dock");
  const panel = document.querySelector("#wa-desk");
  const log = document.querySelector("#wa-log");
  const form = document.querySelector("#wa-form");
  const input = document.querySelector("#wa-input");
  const chips = document.querySelector("#wa-chips");
  const launcher = document.querySelector(".wa-launcher");
  const closer = document.querySelector(".wa-close");
  if (!dock || !panel || !log || !form || !input || !chips || !launcher) return;

  const agent = (document.querySelector('meta[name="saltanat-agent"]') || {}).content || "";
  let session = load();
  let sending = false;

  function load() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (saved && saved.state && saved.sessionId) return saved;
    } catch (error) {
      sessionStorage.removeItem(SESSION_KEY);
    }
    return { sessionId: crypto.randomUUID(), state: null, bubbles: [], chips: [], handoff: null };
  }

  function persist() {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function setOpen(open) {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      if (!session.state) void greet();
      else restore();
      window.setTimeout(function () { input.focus(); }, 0);
    }
  }

  async function greet() {
    const remote = await askAgent("");
    if (remote) {
      session.state = remote.state || session.state;
      paint(remote.speech, false);
      return;
    }
    const opened = start();
    session.state = opened.state;
    paint(opened.speech, false);
  }

  async function send(text) {
    const value = text.trim();
    if (!value || sending) return;
    sending = true;
    input.value = "";
    addBubble(value, "user", true);
    const remote = await askAgent(value);
    if (remote && remote.speech) {
      if (remote.state) session.state = remote.state;
      paint(remote.speech, true);
    } else if (session.state) {
      const local = turn(session.state, value, "web");
      session.state = local.state;
      paint(local.speech, true);
    }
    sending = false;
    input.focus();
  }

  async function askAgent(message) {
    if (!agent.trim()) return null;
    try {
      const response = await fetch(agent.replace(/\/$/, "") + "/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.sessionId, message: message })
      });
      if (!response.ok) return null;
      const body = await response.json();
      if (!body || !body.speech) return null;
      return body;
    } catch (error) {
      return null;
    }
  }

  function paint(speech, keepLog) {
    if (!keepLog) {
      log.replaceChildren();
      session.bubbles = [];
    }
    speech.messages.forEach(function (message) { addBubble(message, "desk", true); });
    session.chips = speech.chips || [];
    session.handoff = speech.complete ? speech.handoff : null;
    drawChips();
    drawHandoff();
    persist();
    log.scrollTop = log.scrollHeight;
  }

  function restore() {
    log.replaceChildren();
    (session.bubbles || []).forEach(function (bubble) { addBubble(bubble.text, bubble.who, false); });
    drawChips();
    drawHandoff();
    log.scrollTop = log.scrollHeight;
  }

  function drawChips() {
    chips.replaceChildren();
    (session.chips || []).forEach(function (chip) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "wa-chip";
      button.textContent = chip.label;
      button.addEventListener("click", function () { void send(chip.send); });
      chips.append(button);
    });
  }

  function drawHandoff() {
    const old = log.querySelector(".wa-handoff");
    if (old) old.remove();
    if (!session.handoff) return;
    const link = document.createElement("a");
    link.className = "btn btn-gold wa-handoff";
    link.href = "https://wa.me/" + NUMBER + "?text=" + encodeURIComponent(session.handoff);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "واٹس ایپ پر بھیجیں";
    log.append(link);
  }

  function addBubble(text, who, record) {
    const item = document.createElement("p");
    item.className = "wa-bubble wa-" + who;
    if (who === "desk") {
      item.lang = "ur";
      item.dir = "rtl";
    }
    item.textContent = text;
    log.append(item);
    if (record) {
      session.bubbles = session.bubbles || [];
      session.bubbles.push({ who: who, text: text });
      if (session.bubbles.length > 40) session.bubbles.shift();
    }
  }

  document.querySelectorAll("[data-open-desk]").forEach(function (button) {
    button.addEventListener("click", function () { setOpen(true); });
  });
  launcher.addEventListener("click", function () {
    setOpen(panel.hidden);
  });
  if (closer) closer.addEventListener("click", function () { setOpen(false); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !panel.hidden) setOpen(false);
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    void send(input.value);
  });
}
