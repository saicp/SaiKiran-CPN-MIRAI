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
          notes: clean("notes", 220), language: clean("language", 16),
          voice: clean("voice", 512) || "default", auto: saved.auto === true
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
    refreshVoices(preferences.voice || "default");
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
    const voice = {
      language: el("voice-lang").value,
      voice: el("voice-type").value,
      auto: el("auto-speak").checked
    };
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

  // Web Speech has no standard gender field. Match labelled voices first,
  // then common named voices. Keep every installed voice selectable by name.
  const voiceType = el("voice-type");
  const language = el("voice-lang");
  const normalize = lang => lang.replaceAll("_", "-").toLowerCase();
  const voiceKey = voice => "device:" + (voice.voiceURI || voice.name) + ":" + voice.lang;
  const femaleNames = new Set([
    "zira", "hazel", "samantha", "karen", "victoria", "moira", "tessa", "susan", "aria", "jenny",
    "sara", "sonia", "libby", "neerja", "heera", "swara", "kalpana", "lekha", "ava", "allison",
    "serena", "veena", "amelie", "hortense", "helena", "kyoko", "nanami", "denise", "elvira",
    "sapna", "sobhana", "pallavi", "shruti", "स्वरा", "ಸಪ್ನಾ", "ശോഭന", "பல்லவி", "శ్రుతి", "七海"
  ]);
  const maleNames = new Set([
    "david", "mark", "george", "daniel", "alex", "fred", "tom", "aaron", "guy", "ryan", "ravi",
    "prabhat", "madhur", "rishi", "hemant", "oliver", "james", "richard", "paul", "pablo", "jorge",
    "thomas", "ichiro", "keita", "henri", "alvaro", "álvaro", "gagan", "midhun", "valluvar", "mohan",
    "मधुर", "ಗಗನ್", "മിഥുൻ", "வள்ளுவர்", "మోహన్", "圭太"
  ]);
  function voiceKind(voice) {
    const name = voice.name.toLowerCase().replaceAll("_", " ");
    if (/\b(female|woman|feminine)\b/.test(name)) return "female";
    if (/\b(male|man|masculine)\b/.test(name)) return "male";
    for (const word of name.split(/[^\p{L}\p{M}]+/u)) {
      if (femaleNames.has(word)) return "female";
      if (maleNames.has(word)) return "male";
    }
    return "";
  }

  function availableVoices(lang) {
    if (!canSpeak) return [];
    const target = normalize(lang);
    const base = target.split("-")[0];
    const rank = voice => 4 * (normalize(voice.lang) === target) +
      (voice.default ? 2 : 0) + (voice.localService ? 1 : 0);
    return synth.getVoices()
      .filter(voice => normalize(voice.lang).split("-")[0] === base)
      .sort((a, b) => rank(b) - rank(a));
  }

  function resolveVoice(lang, type) {
    const voices = availableVoices(lang);
    if (type === "female" || type === "male") {
      const match = voices.find(v => voiceKind(v) === type);
      if (match) return { voice: match, pitch: 1, hint: match.name };
      const lower = type === "male";
      return {
        pitch: lower ? 0.82 : 1.16,
        hint: "No matching voice identified. Trying a " + (lower ? "lower" : "higher") + " pitch on the default voice."
      };
    }
    const voice = voices.find(v => voiceKey(v) === type);
    return {
      voice, pitch: 1,
      hint: voice?.name || (type?.startsWith("device:") ? "Saved voice unavailable. Using the device default." : "")
    };
  }

  function describeVoice() {
    el("voice-choice").textContent = resolveVoice(language.value || navigator.language, voiceType.value).hint;
  }

  function refreshVoices(selected) {
    const group = el("device-voices");
    const voices = availableVoices(language.value || navigator.language);
    group.replaceChildren(...voices.map(v => new Option(v.name, voiceKey(v))));
    group.hidden = !voices.length;
    if (selected.startsWith("device:") && !voices.some(v => voiceKey(v) === selected)) {
      group.append(new Option("Saved voice (unavailable)", selected));
      group.hidden = false;
    }
    voiceType.value = selected;
    if (!voiceType.value) voiceType.value = "default";
    describeVoice();
  }

  voiceType.disabled = !canSpeak;
  language.onchange = () => {
    stopSpeaking();
    refreshVoices(voiceType.value.startsWith("device:") ? "default" : voiceType.value);
  };
  voiceType.onchange = () => {
    stopSpeaking();
    describeVoice();
  };
  if (canSpeak) {
    synth.getVoices();
    synth.addEventListener?.("voiceschanged", () => {
      if (settings.open) refreshVoices(voiceType.value);
    });
  }

  function stopSpeaking() {
    if (!playback) return;
    const { button, original, finished } = playback;
    playback = null;
    button.textContent = original;
    button.hidden = !finished;
    button.setAttribute("aria-pressed", "false");
    synth.cancel();
  }

  // Feed a single utterance at a time so cancellation also discards queued text.
  function startPlayback(button, lang, type) {
    stopSpeaking();
    const session = { button, original: button.textContent, pending: "", finished: false };
    playback = session;
    button.hidden = false;
    button.textContent = "Stop reading";
    button.setAttribute("aria-pressed", "true");
    const choice = resolveVoice(lang, type);
    function failed(event) {
      if (session !== playback) return;
      stopSpeaking();
      const hint = event?.error === "not-allowed"
        ? "Automatic audio was blocked. Tap Read aloud to play this reply."
        : "Couldn’t play audio. Try another voice or check your device’s speech settings.";
      if (settings.open) el("settings-status").textContent = hint;
      else notify(hint);
    }
    function next() {
      if (session !== playback || session.utterance) return;
      const text = session.pending.trimStart();
      if (!text) {
        if (session.finished) stopSpeaking();
        return;
      }

      // Speak full sentences as they arrive. Split long passages at a word
      // boundary instead of waiting for an entire paragraph or reading tokens.
      const boundary = /[.!?।。！？]+["’”')\]]*(?=\s|$)|\n/u.exec(text);
      let end = boundary ? boundary.index + boundary[0].length : text.length;
      if (end > 180) {
        const space = text.lastIndexOf(" ", 180);
        end = space > 70 ? space : 180;
      } else if (!boundary && !session.finished) {
        return;
      }
      session.pending = text.slice(end);
      try {
        const utterance = new SpeechSynthesisUtterance(text.slice(0, end).trim());
        if (choice.voice) utterance.voice = choice.voice;
        utterance.lang = choice.voice?.lang || lang;
        utterance.pitch = choice.pitch;
        utterance.onend = () => {
          if (session.utterance !== utterance) return;
          session.utterance = null;
          next();
        };
        utterance.onerror = failed;
        session.utterance = utterance;
        synth.speak(utterance);
      } catch {
        failed();
      }
    }
    return (chunk, done = false) => {
      if (session !== playback) return;
      session.pending += chunk;
      session.finished = done;
      next();
    };
  }

  function playText(text, button, lang, type) {
    if (playback?.button === button) return stopSpeaking();
    if (!canSpeak || recording) return;
    startPlayback(button, lang || navigator.language, type)(text, true);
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
    const sample = samples[lang.split("-")[0]] || "Hello, I’m Mirai. How can I help?";
    playText(sample, el("preview-voice"), lang, el("voice-type").value);
  };

  function prepareReply(body, fromVoice) {
    if (!canSpeak) return null;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "read-reply";
    button.textContent = "Read aloud";
    button.hidden = true;
    body.after(button);
    const visible = () => el("chat").open && !settings.open && !document.hidden;
    // Create the stream once. Stopping it must silence every later chunk.
    const stream = fromVoice && visible()
      ? startPlayback(button, preferences.language || navigator.language, preferences.voice)
      : null;
    button.onclick = stopSpeaking;
    return {
      append(chunk) {
        if (stream && visible()) stream(chunk);
      },
      finish(answer) {
        stream?.("", true);
        button.hidden = false;
        button.onclick = () => playText(answer, button, preferences.language, preferences.voice);
        if (!fromVoice && preferences.auto && visible()) button.click();
      },
      cancel() {
        if (playback?.button === button) stopSpeaking();
        button.remove();
      }
    };
  }

  function listening(value) {
    question.readOnly = value;
    mic.setAttribute("aria-pressed", String(value));
    label(mic, value ? "Finish question" : "Ask by voice");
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
        if (recording === speech) notify(question.value.trim()
          ? "Listening… I’ll add this to your draft."
          : "Listening… Your question will send when you finish.");
      };
      speech.onspeechend = () => {
        if (recording === speech) speech.stop();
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
        if (!el("chat").open || settings.open || document.hidden) return;
        const previous = question.value.trimEnd();
        const draft = [previous, transcript].filter(Boolean).join(" ");
        setDraft(draft.slice(0, question.maxLength), true);
        // Only a complete, voice-only question can go straight to the model.
        if (draft.length > question.maxLength) {
          notify("Draft truncated to 4,000 characters. Check the ending before sending.");
        } else if (previous) {
          notify("Added to your draft. Press Send when ready.");
        } else if (el("send").disabled) {
          notify("Your question is ready. Connect and sign in, then press Send.");
        } else {
          el("composer").requestSubmit();
        }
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
    context, prepareReply, stopAll, clearPreferences,
    get listening() { return !!recording; },
    showVoiceHelp() {
      if (SpeechInput) {
        notify("Tap the microphone and ask a question. I’ll answer aloud when you finish.");
        mic.focus();
      } else question.focus();
    }
  };
}
