# Project MIRAI

[Visit the website](https://saicp.github.io/SaiKiran-CPN-MIRAI/) · [Open chat](https://saicp.github.io/SaiKiran-CPN-MIRAI/#chat)

**Machine Intelligence for Reasoning, Automation, and Insight**

MIRAI is Sai Kiran CP’s personal AI assistant project. Its website includes chat with voice controls and optional memory, a live local clock, an Android installation guide, and a browser demo inspired by a Python/Kivy project.

## Chat

Select **Chat with MIRAI** and sign in with Puter. Enter a question or choose a prompt, then press Send. Use Shift+Enter for a new line. To start over, select **New chat**.

The browser loads [Puter.js](https://docs.puter.com/AI/chat/) when chat opens. Puter handles authentication and sends chat requests to GPT-4.1 Mini. Each person uses their own [Puter allowance](https://docs.puter.com/user-pays-model/). Additional usage may cost money. The website needs no shared model API key.

Project MIRAI keeps the conversation in page memory. Each request includes the current question and up to six recent completed turns. Closing the panel preserves the chat until you reload, start a new chat or sign out. Avoid sending secrets. Puter and the model provider process messages under their own policies. Stopping a reply stops displaying it and may still consume allowance.

## Voice and memory

Select the sliders icon in chat to adjust **Voice & memory**. You can also select **Set preferences** from the MIRAI Memory card.

- **Ask by voice** while signed in. Start with an empty message box and tap the microphone. When speech recognition ends, MIRAI submits the completed question once and starts speaking as the answer arrives. Tap Cancel while listening to discard speech. If you already typed a draft, MIRAI appends your words for review and waits for Send. Dictation requires a [supported browser](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition).
- **Reply voice** offers Device default, Female, Male, and individual voices for the selected language. Use **Test voice**, then **Save settings**. The browser [lists voices by name and language](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice). MIRAI uses known names or explicit labels, and indicates when only a pitch adjustment is available.
- **Read typed replies aloud** controls automatic playback of answers to typed questions. Voice questions use automatic playback independently. Use **Stop reading** to silence a reply or **Read aloud** to replay it. Browser settings may restrict automatic playback, and speech services may process audio or text online.
- **Remember on this device** is off by default. Voice settings last for the page session unless you enable memory and save. When enabled, the site saves those settings, your preferred name, reply style and notes to local storage in the current browser profile. Anyone using that profile may see them. Your name, style and notes accompany each AI request. Avoid sensitive details.
- **Forget preferences** erases the saved settings. Signing out through MIRAI clears them too. To clear earlier messages from the current chat, select **New chat**. Clearing local data does not retract previously sent requests.

## Install on Android

Open the website in Chrome and tap **Install app**. If Chrome offers a native installation prompt, follow it. Otherwise use Chrome’s menu to install or add the website to your home screen. Once cached, the website shell works offline. Signing in and chatting require an internet connection.

## Site visitors

The footer shows an approximate total of browsers since the counter launched. On the published GitHub Pages site, the first visit increments a shared [CountAPI](https://countapi.mileshilliard.com/) counter. A local storage flag makes later visits read-only. Local previews and browsers that block storage only read the total. A dash means the count is unavailable.

The request uses a public counter key and omits cookies and the referrer. CountAPI receives the browser's IP address. Clearing site data or using another browser can count someone again, and anyone can modify the public counter.

## Local development

From this directory, run `python -m http.server 8000 --bind 127.0.0.1` and open [the local website](http://127.0.0.1:8000/). No build step is needed.

- `index.html`, `style.css` and `main.js` contain the homepage, clock and install flow.
- `chat.js` and `chat.css` handle chat and installation.
- `assistant.js` and `assistant.css` handle speech controls, optional memory and settings.
- `manifest.webmanifest` and `sw.js` control installation and offline caching. Only listed public static files are cached.
- Keep paths relative for GitHub Pages. If the public URL changes, update the site links and regenerate `mirai-qr.png`.
