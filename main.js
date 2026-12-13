const clock = document.querySelector(".clock");
const time = document.querySelector("#time");
const date = document.querySelector("#date");
const hours = document.querySelector("#hours");
const minutes = document.querySelector("#minutes");
const seconds = document.querySelector("#seconds");
const pad = value => String(value).padStart(2, "0");

function showLocalTime(now) {
  const h = now.getHours();
  const m = now.getMinutes();
  const s = now.getSeconds();
  time.textContent = time.dateTime = [h, m, s].map(pad).join(":");

  const day = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
  if (day !== date.dateTime) {
    date.dateTime = day;
    date.textContent = now.toLocaleDateString("en-GB", {
      weekday: "long", day: "numeric", month: "short", year: "numeric"
    });
  }

  hours.setAttribute("transform", `rotate(${(h % 12) * 30 + m / 2} 20 20)`);
  minutes.setAttribute("transform", `rotate(${m * 6 + s / 10} 20 20)`);
  seconds.setAttribute("transform", `rotate(${s * 6} 20 20)`);
}

let timer;
function tick() {
  clearTimeout(timer);
  const now = new Date();
  showLocalTime(now);
  if (!document.hidden) timer = setTimeout(tick, 1000 - now.getMilliseconds());
}

tick();
clock.hidden = false;
document.addEventListener("visibilitychange", tick);

const output = document.querySelector(".demo output");
let count = 0;
function display(n) {
  count = n;
  output.textContent = n + (n === 1 ? " click" : " clicks");
}
document.querySelector("#clicker").onclick = () => display(count + 1);
document.querySelector("#reset").onclick = () => display(0);
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    document.querySelector("#install-note").textContent =
      "Offline setup is unavailable. You can still use MIRAI online.";
  });
}

const installGuide = document.querySelector("#install");
const installApp = document.querySelector("#install-app");
const nativeInstall = document.querySelector("#native-install");
let installEvent;
installApp.onclick = () => installGuide.showModal();

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installEvent = event;
  nativeInstall.hidden = false;
});

nativeInstall.onclick = async () => {
  const prompt = installEvent;
  installEvent = null;
  nativeInstall.hidden = true;
  try {
    await prompt.prompt();
    if ((await prompt.userChoice).outcome === "accepted") installGuide.close();
  } catch {
    document.querySelector("#install-note").textContent = "Use the Chrome menu steps above to install MIRAI.";
  }
};

window.addEventListener("appinstalled", () => {
  installApp.hidden = true;
  installGuide.close();
});
