"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId("chat");
  const question = byId("question");
  const conversation = byId("conversation");
  const messages = byId("messages");
  const status = byId("chat-status");
  const connect = byId("connect");
  const signOut = byId("sign-out");
  const send = byId("send");
  const stop = byId("stop");
  const newChat = byId("new-chat");
  const system = {
    role: "system",
    content: "You are MIRAI, a friendly AI chat assistant on Project MIRAI by Sai Kiran CP. " +
      "MIRAI stands for Machine Intelligence for Reasoning, Automation, and Insight. " +
      "Mirai means future in Japanese. The project's tagline is Intelligence Beyond Tomorrow. " +
      "The site has a local clock, a Kivy-inspired click counter, and an Install app guide for Android. " +
      "MIRAI Voice sends spoken questions automatically and speaks the answers. The voice settings offer Male, Female and available device voices. " +
      "Voice and memory settings let people opt in to saved preferences on this device. " +
      "The product vision includes MIRAI Agent for approved tasks, MIRAI Vision for images, and MIRAI OS for a shared workspace across devices. " +
      "You can answer questions, brainstorm, explain and help people plan in conversation. " +
      "You cannot see files, open apps, set alarms, browse or take actions outside this chat. " +
      "Be honest about limitations. Use the user's language and concise plain text. " +
      "Do not ask for passwords, API keys or other secrets."
  };

  let history = [];
  let voiceDraft = false;
  let active = null;
  let signedIn = false;
  let connecting = false;
  const assistant = setupAssistant(setDraft, update);

  document.querySelectorAll("dialog .close").forEach(button => {
    button.onclick = () => button.closest("dialog").close();
  });

  function update() {
    byId("mic").disabled = !!active;
    send.disabled = assistant.listening || !signedIn || !question.value.trim() || !!active || !navigator.onLine;
    send.hidden = !!active;
    stop.hidden = !active;
    byId("connection").hidden = signedIn;
    signOut.hidden = !signedIn;
    signOut.disabled = !!active;
    newChat.hidden = !messages.childElementCount;
    byId("welcome").hidden = !!messages.childElementCount;
    connect.disabled = connecting || !navigator.onLine;
  }

  function showError(error) {
    const code = String(error?.error?.code ?? error?.code ?? "");
    if (!navigator.onLine) return "You’re offline. Reconnect to use AI chat.";
    if (code === "popup_blocked") return "Allow pop-ups for this site and sign in again.";
    if (code === "auth_window_closed") return "Sign-in cancelled. Your draft is still here.";
    if (/limit|funds|quota|balance|credit|payment|usage/i.test(code)) {
      return "Check your Puter usage allowance before trying again.";
    }
    if (/verification_required/.test(code)) return "Complete verification with Puter, then try again.";
    if (/auth|login|token/i.test(code)) {
      signedIn = false;
      return "Your session has expired. Sign in again to continue.";
    }
    return signedIn
      ? "MIRAI couldn’t finish this reply. Check your connection or Puter allowance and try again."
      : "Couldn’t connect to Puter. Check your connection and allow pop-ups, then try again.";
  }

  // Load the hosted SDK only when someone opens chat. Never embed a shared key.
  async function connectToPuter() {
    if (connecting || signedIn) return;
    if (!navigator.onLine) {
      status.textContent = "You’re offline. Reconnect to use AI chat.";
      update();
      return;
    }
    connecting = true;
    update();
    status.textContent = "";
    connect.textContent = "Connecting…";
    try {
      if (!window.puter) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          const timeout = setTimeout(() => {
            script.remove();
            reject(new Error("SDK unavailable"));
          }, 15000);
          script.src = "https://js.puter.com/v2/";
          script.onload = () => { clearTimeout(timeout); resolve(); };
          script.onerror = () => { clearTimeout(timeout); script.remove(); reject(new Error("SDK unavailable")); };
          document.head.append(script);
        });
      }
      signedIn = window.puter.auth.isSignedIn();
    } catch (error) {
      status.textContent = showError(error);
    } finally {
      connecting = false;
      connect.textContent = window.puter ? "Sign in with Puter ↗" : "Retry connection";
      update();
    }
  }

  connect.onclick = async () => {
    if (!window.puter) return connectToPuter();
    connecting = true;
    connect.textContent = "Waiting for sign-in…";
    status.textContent = "";
    update();
    try {
      await window.puter.auth.signIn();
      signedIn = window.puter.auth.isSignedIn();
      if (signedIn) question.focus();
      else status.textContent = "Sign-in was cancelled. You can try again.";
    } catch (error) {
      status.textContent = showError(error);
    } finally {
      connecting = false;
      connect.textContent = "Sign in with Puter ↗";
      update();
    }
  };

  function setDraft(text, fromVoice = false) {
    voiceDraft = fromVoice && !!text.trim();
    question.value = text;
    question.style.height = "auto";
    question.style.height = question.scrollHeight + "px";
    update();
  }

  function resetChat() {
    assistant.stopAll();
    active = null;
    history = [];
    messages.replaceChildren();
    status.textContent = "";
    setDraft("");
    question.focus();
  }

  signOut.onclick = async () => {
    try {
      assistant.stopAll();
      await window.puter.auth.signOut();
      signedIn = false;
      const cleared = assistant.clearPreferences();
      resetChat();
      if (!cleared) status.textContent = "Signed out. Clear site data to remove stored settings.";
    } catch {
      status.textContent = "Sign-out didn’t complete. Please try again.";
    }
  };
  newChat.onclick = resetChat;

  function openChat() {
    if (dialog.open) return;
    dialog.showModal();
    conversation.scrollTop = conversation.scrollHeight;
    connectToPuter();
  }
  document.querySelectorAll("#open-chat, #try-chat").forEach(button => {
    button.onclick = openChat;
  });
  byId("try-voice").onclick = () => {
    openChat();
    assistant.showVoiceHelp();
  };
  if (location.hash === "#chat") openChat();
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    assistant.stopAll();
    if (location.hash === "#chat") window.history.replaceState(null, "", location.pathname + location.search);
  });
  window.addEventListener("offline", () => {
    status.textContent = "You’re offline. Reconnect to use AI chat.";
    update();
  });
  window.addEventListener("online", () => {
    status.textContent = "";
    if (dialog.open && !signedIn) connectToPuter();
    update();
  });

  byId("suggestions").onclick = event => {
    if (event.target.tagName !== "BUTTON") return;
    if (assistant.listening) return;
    setDraft(event.target.textContent);
    if (!signedIn && !connect.disabled) connect.focus();
    else question.focus();
  };

  function appendMessage(role, text) {
    const block = document.createElement("div");
    block.className = role;
    const label = document.createElement("b");
    label.textContent = role === "user" ? "You" : "MIRAI";
    const body = document.createElement("p");
    body.textContent = text;
    block.append(label, body);
    messages.append(block);
    return body;
  }

  question.oninput = () => setDraft(question.value, voiceDraft);
  question.onkeydown = event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (!signedIn) connect.focus();
      else if (!send.disabled) byId("composer").requestSubmit();
    }
  };

  stop.onclick = () => {
    if (!active) return;
    active.audio?.cancel();
    active.body.textContent += "\n[Stopped]";
    active = null;
    status.textContent = "Stopped displaying the reply. Puter may still count this request.";
    update();
    question.focus();
  };

  byId("composer").onsubmit = async event => {
    event.preventDefault();
    const text = question.value.trim();
    if (assistant.listening || !text || !signedIn || active || !navigator.onLine) return;
    assistant.stopAll();
    const fromVoice = voiceDraft;
    const user = { role: "user", content: text };
    appendMessage("user", text);
    const body = appendMessage("assistant", "Thinking…");
    const current = { body, audio: assistant.prepareReply(body, fromVoice) };
    active = current;
    status.textContent = "";
    setDraft("");
    conversation.scrollTop = conversation.scrollHeight;
    if (!fromVoice) question.focus();

    let answer = "";
    try {
      const instruction = fromVoice
        ? { ...system, content: system.content + " This is a voice question. Start with a short direct sentence and use natural spoken language." }
        : system;
      const stream = await window.puter.ai.chat([instruction, ...assistant.context(), ...history, user], {
        model: "gpt-4.1-mini",
        stream: true,
        max_tokens: 1200
      });
      for await (const chunk of stream) {
        // A new chat or stop must never receive a late reply from an old request.
        if (active !== current) return;
        if (chunk.type === "error") throw chunk;
        if (!chunk.text) continue;
        const follow = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 60;
        answer += chunk.text;
        current.body.textContent = answer;
        current.audio?.append(chunk.text);
        if (follow) conversation.scrollTop = conversation.scrollHeight;
      }
      if (active !== current) return;
      if (!answer.trim()) throw new Error("Empty response");
      history = [...history, user, { role: "assistant", content: answer }].slice(-12);
      const follow = conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 60;
      current.audio?.finish(answer);
      if (follow) conversation.scrollTop = conversation.scrollHeight;
    } catch (error) {
      if (active !== current) return;
      current.audio?.cancel();
      current.body.textContent = answer ? answer + "\n[Reply interrupted]" : "No reply received.";
      status.textContent = showError(error);
      if (!question.value) setDraft(text, fromVoice);
    } finally {
      if (active === current) {
        active = null;
        update();
      }
    }
  };
})();
