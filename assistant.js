"use strict";

function setupAssistant(setDraft, update) {
  const el = id => document.getElementById(id);
  const storageKey = "mirai.preferences.v1";
  const settings = el("preferences");
  const remember = el("remember");
  const question = el("question");
  const mic = el("mic");
  const SpeechInput = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  const canSpeak = !!(synth && window.SpeechSynthesisUtterance);
  let recording = null;
  let playback = null;
  let preferences = {};

  function notify(text = "") {
    el("voice-status").textContent = text;
    el("voice-feedback").hidden = !text;
  }

  function label(button, text) {
    button.title = text;
    button.setAttribute("aria-label", text);
  }

  function refreshGreeting() {
    const name = preferences.nickname;
    el("greeting").textContent = name ? "Hi, " + name + ". What’s on your mind?" : "What’s on your mind?";
    el("preferences-btn").classList.toggle("remembering", !!preferences.remember);
  }

  function loadPreferences() {
    preferences = {};
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved?.remember === true) {
        const clean = (key, size) => typeof saved[key] === "string" ? saved[key].slice(0, size) : "";
        preferences = {
          remember: true, nickname: clean("nickname", 48), style: clean("style", 40),
          notes: clean("notes", 220), language: clean("language", 16), auto: saved.auto === true
        };
      }
    } catch {
      // Storage may be blocked. Voice controls still work in memory.
    }
    refreshGreeting();
  }

  function clearPreferences() {
    const saved = preferences.remember;
    preferences = {};
    refreshGreeting();
    try {
      localStorage.removeItem(storageKey);
      return true;
    } catch {
      return !saved;
    }
  }

  function context() {
    const { remember, nickname, style, notes } = preferences;
    if (!remember || !(nickname || style || notes)) return [];
    // Keep user-entered notes out of the privileged system prompt.
    return [{
      role: "user",
      content: "My optional preferences for your replies are " + JSON.stringify({ nickname, style, notes })
    }];
  }

  function fillSettings() {
    remember.checked = !!preferences.remember;
    el("profile").hidden = !remember.checked;
    el("forget").hidden = !remember.checked;
    el("nickname").value = preferences.nickname || "";
    el("style-choice").value = preferences.style || "";
    el("notes").value = preferences.notes || "";
    el("voice-lang").value = preferences.language || "";
    el("auto-speak").checked = canSpeak && !!preferences.auto;
    el("settings-status").textContent = "";
  }

  function openSettings() {
    stopAll();
    fillSettings();
    settings.showModal();
    settings.querySelector(".settings-body").scrollTop = 0;
  }

  el("preferences-btn").onclick = el("try-memory").onclick = openSettings;
  remember.onchange = () => {
    el("profile").hidden = !remember.checked;
    if (remember.checked) el("nickname").focus();
  };
  el("forget").onclick = () => {
    stopSpeaking();
    const cleared = clearPreferences();
    fillSettings();
    el("settings-status").textContent = cleared
      ? "Preferences erased. Start a new chat to clear earlier messages too."
      : "Couldn’t clear storage. Clear this site’s data in your browser.";
  };
  el("preference-form").onsubmit = event => {
    event.preventDefault();
    const voice = { language: el("voice-lang").value, auto: el("auto-speak").checked };
    if (remember.checked) {
      const next = {
        ...voice, remember: true, nickname: el("nickname").value.trim(),
        style: el("style-choice").value, notes: el("notes").value.trim()
      };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        preferences = next;
      } catch {
        el("settings-status").textContent = "Saving is blocked. Allow site storage or switch off memory.";
        return;
      }
    } else {
      if (!clearPreferences()) {
        el("settings-status").textContent = "Couldn’t clear storage. Check your browser settings.";
        return;
      }
      preferences = voice;
    }
    refreshGreeting();
    settings.close();
  };
  settings.addEventListener("close", () => {
    // The close event can arrive after playback has begun back in the chat.
    if (settings.open) return;
    if (playback?.button === el("preview-voice")) stopSpeaking();
    fillSettings();
  });
  window.addEventListener("storage", event => {
    if (event.key === storageKey || event.key === null) {
      stopAll();
      loadPreferences();
      if (settings.open) fillSettings();
    }
  });
  loadPreferences();

  function stopSpeaking() {
    if (!playback) return;
    const { button, original } = playback;
    playback = null;
    button.textContent = original;
    button.setAttribute("aria-pressed", "false");
    synth.cancel();
  }

  function speak(text, button, language) {
    const same = playback?.button === button;
    stopSpeaking();
    if (same || !canSpeak || recording) return;
    const session = { button, original: button.textContent };
    playback = session;
    button.textContent = "Stop reading";
    button.setAttribute("aria-pressed", "true");
    const failed = () => {
      if (session !== playback) return;
      stopSpeaking();
      const hint = "Couldn’t play audio. Try another voice language or check your device’s speech settings.";
      if (settings.open) el("settings-status").textContent = hint;
      else notify(hint);
    };
    // Keep each utterance short enough for mobile speech engines.
    const parts = text.trim().split(/(?<=[.!?。！？])\s+|\n+/u);
    function next() {
      if (session !== playback) return;
      if (!parts.length) return stopSpeaking();
      let phrase = parts.shift();
      if (phrase.length > 180) {
        const boundary = phrase.lastIndexOf(" ", 180);
        const end = boundary > 70 ? boundary : 180;
        parts.unshift(phrase.slice(end).trim());
        phrase = phrase.slice(0, end);
      }
      try {
        const utterance = new SpeechSynthesisUtterance(phrase);
        utterance.lang = language || navigator.language || "en";
        utterance.onend = next;
        utterance.onerror = failed;
        session.utterance = utterance;
        synth.speak(utterance);
      } catch {
        failed();
      }
    }
    next();
  }

  el("preview-voice").disabled = el("auto-speak").disabled = !canSpeak;
  if (!canSpeak) el("voice-help").textContent = "This browser doesn’t support spoken replies.";
  el("preview-voice").onclick = () => {
    const lang = el("voice-lang").value || navigator.language;
    const samples = {
      hi: "नमस्ते, मैं मिराई हूँ।", ta: "வணக்கம், நான் மிராய்.", te: "నమస్కారం, నేను మిరాయ్.",
      kn: "ನಮಸ್ಕಾರ, ನಾನು ಮಿರಾಯ್.", ml: "നമസ്കാരം, ഞാൻ മിറായ് ആണ്.",
      fr: "Bonjour, je suis Miraï.", es: "Hola, soy Mirai.", ja: "こんにちは、ミライです。"
    };
    speak(samples[lang.split("-")[0]] || "Hello, I’m Mirai. How can I help?", el("preview-voice"), lang);
  };

  function addPlayback(body, answer) {
    if (!canSpeak) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "read-reply";
    button.textContent = "Read aloud";
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => speak(answer, button, preferences.language);
    body.after(button);
    if (preferences.auto && el("chat").open && !settings.open && !document.hidden) button.click();
  }

  function listening(value) {
    question.readOnly = value;
    mic.setAttribute("aria-pressed", String(value));
    label(mic, value ? "Finish dictation" : "Dictate message");
    el("cancel-dictation").hidden = !value;
    update();
  }

  function cancelInput() {
    if (!recording) return;
    const old = recording;
    recording = null;
    listening(false);
    notify();
    old.abort();
  }

  el("cancel-dictation").onclick = cancelInput;
  if (!SpeechInput) {
    mic.hidden = true;
    el("mic-notice").textContent = "Dictation isn’t available here. Try the microphone on your keyboard.";
  }

  mic.onclick = () => {
    if (recording) {
      recording.stop();
      return;
    }
    stopSpeaking();
    try {
      const speech = new SpeechInput();
      recording = speech;
      speech.lang = preferences.language || navigator.language || "en";
      speech.interimResults = true;
      speech.continuous = false;
      let transcript = "";
      listening(true);
      notify("Starting microphone…");
      speech.onstart = () => {
        if (recording === speech) notify("Listening… Tap the microphone to finish.");
      };
      speech.onresult = event => {
        if (recording !== speech) return;
        const results = Array.from(event.results);
        transcript = results.filter(result => result.isFinal).map(result => result[0].transcript).join(" ").trim();
        notify(results.map(result => result[0].transcript).join(" ") || "Listening…");
      };
      speech.onerror = event => {
        if (recording !== speech) return;
        recording = null;
        listening(false);
        const errors = {
          "not-allowed": "Microphone access was denied. Allow it in site settings or type instead.",
          "service-not-allowed": "Your browser blocked dictation. Try keyboard voice input.",
          "no-speech": "No speech detected. Tap the microphone and try again.",
          "audio-capture": "Microphone unavailable. Check your input device.",
          "language-not-supported": "Try a different voice language in settings.",
          network: "Speech service unavailable. Check your connection or type instead."
        };
        notify(errors[event.error] || "Dictation ended. Your draft is unchanged.");
      };
      speech.onend = () => {
        if (recording !== speech) return;
        recording = null;
        listening(false);
        if (!transcript) return notify("No speech detected. Please try again.");
        const draft = [question.value.trimEnd(), transcript].filter(Boolean).join(" ");
        setDraft(draft.slice(0, question.maxLength));
        notify(draft.length > question.maxLength
          ? "Draft truncated to 4,000 characters. Check the ending before sending."
          : "Review your words, then press Send.");
      };
      speech.start();
    } catch {
      recording = null;
      listening(false);
      notify("Dictation couldn’t start. Check microphone permissions or type your message.");
    }
  };

  function stopAll() {
    cancelInput();
    stopSpeaking();
    notify();
  }
  window.addEventListener("pagehide", stopAll);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopAll();
  });

  return {
    context, addPlayback, stopAll, clearPreferences,
    get listening() { return !!recording; },
    showVoiceHelp() {
      if (SpeechInput) {
        notify("Tap the microphone, speak, then review your draft before sending.");
        mic.focus();
      } else question.focus();
    }
  };
}
