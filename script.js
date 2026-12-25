const ASSETS = {
  background: { src: "assets/background.png" },
  players: [
    { name: "Sally",  src: "assets/Sally.png", color: "#ff595e" },
    { name: "Casper", src: "assets/Casper.png", color: "#2e9bea" },
    { name: "Gilbert",  src: "assets/Gilbert.png", color: "#8ac926" }
  ],
  targets: [ // picked at random; each is worth POINTS
    { src: "", color: "#ffcf33", sides: 5 },  // star
    { src: "", color: "#4ee6d0", sides: 4 },  // gem
    { src: "", color: "#ff6fb5", sides: 6 }   // jewel
  ]
};
const ROUND = 20, POINTS = 2;
const NAMES = ["Stars", "Gems", "Jewels"], PRIZES = ["Chicken", "Fish", "Special Treat"];
let counts, hits, mice, mouseT, onDone;

const $ = id => document.getElementById(id);
const canvas = $("game"), ctx = canvas.getContext("2d");
const W = 900, H = 506, GROUND = H - 60, SPEED = 280;

function load(a) {
  if (a.src) { const i = new Image(); i.onload = () => a.img = i; i.src = a.src; }
}
[ASSETS.background, ...ASSETS.players, ...ASSETS.targets].forEach(load);

function drawBuddy(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.beginPath(); c.roundRect(x, y, w, h, w * .35); c.fill();
  c.fillStyle = "#fff";
  c.fillRect(x + w * .42, y + h * .22, w * .18, h * .22);
  c.fillRect(x + w * .70, y + h * .22, w * .18, h * .22);
  c.fillStyle = "#1d1535";
  c.fillRect(x + w * .50, y + h * .30, w * .10, h * .12);
  c.fillRect(x + w * .78, y + h * .30, w * .10, h * .12);
}

let state = "landing", chosen = 0, score, time, player, items, plats, pops;
let spawnT, platT, scroll = 0, clock = 0, last = performance.now();
const keys = {};

// ----- Character select -----
ASSETS.players.forEach((p, i) => {
  const temp = document.createElement("canvas");
  temp.width = temp.height = 240;
  drawBuddy(temp.getContext("2d"), p.color, 30, 12, 180, 216);
  const b = document.createElement("button");
  b.className = "card";
  b.innerHTML = `<img alt="" src="${p.src || temp.toDataURL()}">${p.name}`;
  b.querySelector("img").onerror = e => { e.target.onerror = null; e.target.src = temp.toDataURL(); };
  b.onclick = () => choose(i);
  $("cards").append(b);
});
function choose(i) {
  chosen = (i + 3) % 3;
  [...$("cards").children].forEach((c, n) => c.classList.toggle("on", n === chosen));
}
function show(id) {
  ["select", "rules", "message", "roulette"].forEach(s => $(s).classList.toggle("hidden", s !== id));
}

function showRules() { state = "rules"; show("rules"); }

// ----- Game -----
function reset() {
  score = 0; time = ROUND; spawnT = 0; platT = 0;
  player = { x: 120, y: GROUND - 72, w: 60, h: 72, vy: 0, ground: true };
  items = []; plats = []; pops = [];
  counts = [0, 0, 0]; hits = 0; mice = []; mouseT = .6;
  for (let x = 330; x < W; x += 210) cluster(x);
}
function cluster(x) {
  const heights = [40, 130, 130, 200, 200];
  const lift = heights[Math.random() * heights.length | 0];
  const arc = Math.random() < .4 && lift > 40;
  const type = ASSETS.targets[Math.random() * ASSETS.targets.length | 0];
  for (let n = 0; n < 4; n++)
    items.push({ x: x + n * 36, y: GROUND - lift - (arc && (n === 1 || n === 2) ? 30 : 0), type });
}
function start() {
  reset(); state = "play"; show("");
  document.activeElement.blur();
  for (const k in keys) keys[k] = false;
}
function update(dt) {
  time -= dt;
  if (time <= 0) { time = 0; return finish(); }
  scroll += SPEED * dt;

  player.x += ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * 360 * dt;
  player.x = Math.max(8, Math.min(W - player.w - 8, player.x));
  if (!player.ground && keys.ArrowDown) player.vy += 1400 * dt;

  const before = player.y + player.h;
  player.vy += 1550 * dt;
  player.y += player.vy * dt;
  player.ground = false;
  const land = top => { player.y = top - player.h; player.vy = 0; player.ground = true; player.boosted = false; };
  if (player.vy >= 0 && !keys.ArrowDown) for (const p of plats)
    if (player.x + player.w > p.x && player.x < p.x + p.w && before <= p.y + 8 && player.y + player.h >= p.y) land(p.y);
  if (player.y + player.h >= GROUND) land(GROUND);

  if ((spawnT -= dt) <= 0) { cluster(W + 20); spawnT = .35; }
  if ((platT -= dt) <= 0) {
    plats.push({
      x: W + 20 + Math.random() * 120,               // random spacing
      y: GROUND - 70 - Math.random() * 170,          // random height
      w: 70 + Math.random() * 50                     // 70 to 120 px long
    });
    platT = .5 + Math.random() * .5;
  }
  plats.forEach(p => p.x -= SPEED * dt);
  plats = plats.filter(p => p.x + p.w > 0);

  items = items.filter(t => {
    t.x -= SPEED * dt;
    const hit = t.x + 15 > player.x && t.x - 15 < player.x + player.w &&
                t.y + 15 > player.y && t.y - 15 < player.y + player.h;
    if (hit) { score += POINTS; counts[ASSETS.targets.indexOf(t.type)]++;
      pops.push({ x: t.x, y: t.y, life: .6, text: "+2" }); }
    return !hit && t.x > -30;
  });
  if ((mouseT -= dt) <= 0) {
    mice.push({ x: W + 30, y: GROUND - (Math.random() < .7 ? 12 : 125) });
    mouseT = .6 + Math.random() * .4;
  }
  mice = mice.filter(m => {
    m.x -= (SPEED + 70) * dt;
    const hit = m.x + 16 > player.x && m.x - 16 < player.x + player.w &&
                m.y + 9 > player.y && m.y - 9 < player.y + player.h;
    if (hit) { hits++; score = Math.max(0, score - 2); pops.push({ x: m.x, y: m.y, life: .6, text: "-2" }); }
    return !hit && m.x > -30;
  });
  pops.forEach(p => { p.life -= dt; p.y -= 60 * dt; });
  pops = pops.filter(p => p.life > 0);
}

// ----- Drawing -----
function drawBackground() {   // see-through gray-white, so the page image shows behind
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "rgba(236, 238, 242, 0.6)";
  ctx.fillRect(0, 0, W, H);
}
function drawItem(t) {
  const y = t.y + Math.sin(clock * 6 + t.x / 40) * 4;
  if (t.type.img) return ctx.drawImage(t.type.img, t.x - 16, y - 16, 32, 32);
  const n = t.type.sides;
  ctx.save();
  ctx.shadowColor = t.type.color; ctx.shadowBlur = 14;
  ctx.fillStyle = t.type.color; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? (n === 5 ? 8 : 12) : 16, a = i * Math.PI / n - Math.PI / 2;
    ctx.lineTo(t.x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawMouse(m, ctx = $("game").getContext("2d")) {
  const dot = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(m.x + x, m.y + y, r, 0, Math.PI * 2); ctx.fill(); };
  ctx.strokeStyle = "#ffb3c1"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(m.x + 12, m.y + 3); ctx.quadraticCurveTo(m.x + 26, m.y - 8, m.x + 32, m.y + 4); ctx.stroke();
  dot(0, 0, 11, "#7d7891"); dot(7, 1, 9, "#7d7891"); dot(-10, 2, 7, "#7d7891");
  dot(-6, -9, 6, "#ffb3c1"); dot(-12, 0, 2, "#1d1535"); dot(-17, 3, 2, "#ff6f91");
}
function tally() { return NAMES.map((n, i) => `${n} ${counts[i]}`).join("   "); }
function render() {
  drawBackground();
  if (state === "intro" || state === "landing") return;
  ctx.fillStyle = "#0b6b3a"; ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = "#ffffff";
  for (let x = -(scroll % 60); x < W; x += 60) ctx.fillRect(x, GROUND, 40, 10);
  ctx.fillStyle = "#c1121f";
  plats.forEach(p => ctx.fillRect(p.x, p.y, p.w, 28));
  items.forEach(drawItem);
  mice.forEach(m => drawMouse(m));
  const p = ASSETS.players[chosen];
  if (p.img) ctx.drawImage(p.img, player.x, player.y, player.w, player.h);
  else drawBuddy(ctx, p.color, player.x, player.y, player.w, player.h);
  ctx.font = "bold 22px 'Comic Sans MS', cursive"; ctx.textAlign = "center"; ctx.fillStyle = "#1d1535";
  pops.forEach(o => ctx.fillText(o.text, o.x, o.y));
  if (state !== "play") return;
  ctx.fillStyle = "#0b6b3a"; ctx.fillRect(12, 12, W - 24, 38);
  ctx.fillStyle = "#ffcf33"; ctx.textAlign = "left"; ctx.fillText(`${tally()}     Total points: ${score}`, 24, 39);
  ctx.textAlign = "right"; ctx.fillText(`${Math.ceil(time)}s`, W - 24, 39);
}

// ----- Result + roulette -----
let picked, options, angle, velocity, wheelState;
const COLORS = ["#c1121f", "#0b6b3a", "#d4941e"];

function finish() {
  state = "message";
  const most = Math.max(...counts);
  const top = PRIZES.filter((p, i) => counts[i] === most);
  if (top.length === 1) return congratulate(top[0]);
  message("It's a tie!", `${tally()}. Spin the roulette to pick your prize.`);
  setTimeout(() => spinWheel("Spin for your prize", top, congratulate), 3500);
}
function message(big, detail = "") {
  state = "message";
  $("big").textContent = big;
  $("final").textContent = detail;
  $("bigMouse").classList.add("hidden");
  $("again").classList.add("hidden");
  $("doneImg").classList.add("hidden");
  show("message");
}
function menuPopup(detail) {
  message("👏All done!👏", detail);
  $("doneImg").classList.remove("hidden");
  state = "end";
  $("again").classList.remove("hidden");
}
function congratulate(prize) {
  const i = PRIZES.indexOf(prize);
  message(`Congratulations! You got ${counts[i]} of ${NAMES[i]}!`, `Your prize: ${prize}`);
  setTimeout(() => afterResult(prize), 5000); // step 2: wait 5 seconds
}
function afterResult(prize) {
  if (hits >= 1) {
    const penalty = hits >= 6 ? "no play" : "no treat";
    const mouseWord = hits === 1 ? "mouse" : "mice";
    message(`But you hit ${hits} ${mouseWord}...`, `Penalty is.... ${penalty}!🙀🙀🙀`);
    setTimeout(() => menuPopup(`Prize: ${prize}. Penalty: ${penalty}.`), 4000);
  } else {
    message("Go forth and eat to your fullest");
    const c = $("bigMouse").getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 180, 96);
    c.setTransform(3, 0, 0, 3, 70, 54);
    drawMouse({ x: 0, y: 0 }, c);
    $("bigMouse").classList.remove("hidden");
    setTimeout(() => menuPopup(`Prize: ${prize}`), 4000);
  }
}
function spinWheel(title, list, done) {
  state = "wheel"; wheelState = "ready"; angle = 0; velocity = 0;
  options = list; onDone = done;
  $("wheelTitle").textContent = title;
  $("spin").textContent = "Spin (Enter)";
  show("roulette"); drawWheel();
}
function drawWheel() {
  const c = $("wheel").getContext("2d");
  c.clearRect(0, 0, 400, 400);
  const step = Math.PI * 2 / options.length;
  options.forEach((label, i) => {
    const a = angle + i * step;
    c.fillStyle = COLORS[i];
    c.beginPath(); c.moveTo(200, 200); c.arc(200, 200, 185, a, a + step); c.fill();
    c.save(); c.translate(200, 200); c.rotate(a + step / 2);
    c.fillStyle = "#fff"; c.font = "bold 22px 'Comic Sans MS', cursive"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(label, 108, 0); c.restore();
  });
  c.fillStyle = "#fff8ea"; // pointer
  c.beginPath(); c.moveTo(175, 0); c.lineTo(225, 0); c.lineTo(200, 48); c.fill();
}
function pressWheel() {
  if (wheelState === "ready") {
    wheelState = "spinning"; velocity = 11 + Math.random() * 3;
    $("spin").textContent = "Stop (Enter)";
  } else if (wheelState === "spinning") {
    wheelState = "stopping"; velocity *= .7 + Math.random() * .5;
    $("spin").textContent = "Stopping...";
  } else if (wheelState === "done") {
    onDone(picked);
  }
}
function spinStep(dt) {
  if (wheelState !== "spinning" && wheelState !== "stopping") return;
  angle += velocity * dt;
  if (wheelState === "stopping") velocity -= Math.max(1.2, velocity * .9) * dt;
  if (velocity <= 0) {
    wheelState = "done";
    const turn = Math.PI * 2;
    const at = ((-Math.PI / 2 - angle) % turn + turn) % turn;
    $("wheelTitle").textContent = `You got: ${(picked = options[Math.floor(at / (turn / options.length))])}!`;
    $("spin").textContent = "Continue (Enter)";
  }
  drawWheel();
}

function jump() {
  player.vy = -640;
  player.ground = false;
}
function superJump() {   // Up arrow or second Space
  if (player.boosted) return;
  player.boosted = true;
  player.vy = -800;
  player.ground = false;
}

// ----- Input + loop -----
addEventListener("keydown", e => {
  if (state === "extra" || e.target.closest?.("#audiobar")) return;
  if (["Space", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  const enter = e.key === "Enter";
  if (state === "landing") {
    if (enter) openMenu();
  } else if (state === "credits") {
    if (enter) goHome();
  } else if (state === "select") {
    if (e.code === "ArrowLeft") choose(chosen - 1);
    if (e.code === "ArrowRight") choose(chosen + 1);
    if (["1", "2", "3"].includes(e.key)) choose(e.key - 1);
    if (enter) showRules();
  } else if (state === "rules") {
    if (enter) start();
  } else if (state === "play") {
    if (e.code === "Space") player.ground ? jump() : superJump();
    if (e.code === "ArrowUp") superJump();
  } else if (state === "wheel" && enter) pressWheel();
  else if (state === "end" && enter) again();
});
addEventListener("keyup", e => keys[e.code] = false);
function again() {          // "Press Enter" opens the end credits
  state = "credits";
  $("credits").classList.remove("hidden");
}
function goHome() { location.reload(); }
function openMenu() {      // intro: background, then canvas, then welcome, then menu
  state = "intro";
  $("audiobar").classList.remove("hidden");
  $("music").volume = 0.5;
  $("music").play().catch(() => {});
  $("landing").classList.add("hidden");
  show("");
  const STEP = 3000;       // 3 seconds between transitions
  document.body.classList.add("bg-in");
  setTimeout(() => document.body.classList.add("game-in"), STEP);
  setTimeout(() => $("welcome").classList.remove("hidden"), STEP * 2);
  setTimeout(() => {
    $("welcome").classList.add("hidden");
    state = "select";
    show("select");
  }, STEP * 3);
}
$("again").onclick = again;
$("start").onclick = showRules;
$("play").onclick = start;
$("enter").onclick = openMenu;
$("home").onclick = goHome;
if (ASSETS.background.src) document.body.style.setProperty("--bg", `url("${new URL(ASSETS.background.src, location.href)}")`);
const GLITTER = ["#ff3b3b", "#ffe066", "#ffffff"];
for (let n = 0; n < 170; n++) {
  const dot = document.createElement("i"), size = 3 + Math.random() * 6;
  dot.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${size}px;height:${size}px;background:${GLITTER[n % 3]};animation-delay:${-Math.random() * 3}s`;
  document.querySelectorAll(".glitter").forEach(box => box.append(dot.cloneNode()));
}
$("spin").onclick = pressWheel;

function loop(now) {
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000));
  last = now; clock += dt;
  if (state === "play") update(dt);
  if (state === "wheel") spinStep(dt);
  render();
  requestAnimationFrame(loop);
}
choose(0); reset(); requestAnimationFrame(loop);
function resize() {
  const k = Math.min(innerWidth / 900, innerHeight / 506) * .98;
  document.querySelector(".game").style.transform = `translate(-50%, -50%) scale(${k})`;
}
addEventListener("resize", resize);
resize();

// ----- Music controls -----
const music = $("music");
function label() { $("playPause").textContent = music.paused ? "▶ Play" : "⏸ Pause"; }
music.onplay = music.onpause = label;
$("playPause").onclick = e => {
  music.paused ? music.play().catch(() => {}) : music.pause();
  if (e.detail) e.currentTarget.blur(); // keeps Enter and Space for the game
};
$("volume").oninput = e => music.volume = e.target.value;
$("volume").onchange = e => e.target.blur();

$("stopMusic").onclick = e => {
  music.pause();
  music.currentTime = 0;   // next Play starts from the beginning
  resumeMusic = false;     // don't restart after a video
  if (e.detail) e.currentTarget.blur();
};

// ----- End screen picture placeholder -----
function placeholder() {
  $("doneImg").onerror = null;
  $("doneImg").src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" rx="16" fill="#c1121f"/><text x="160" y="106" fill="#fff" font-size="20" text-anchor="middle">Image placeholder</text></svg>');
}
$("doneImg").onerror = placeholder;
if ($("doneImg").complete && !$("doneImg").naturalWidth) placeholder();

// ----- Extra content -----
$("extraBtn").onclick = () => {
  state = "extra";
  $("credits").classList.add("hidden");
  $("extra").classList.remove("hidden");
};
$("home2").onclick = goHome;
let resumeMusic = false;
const videos = [...document.querySelectorAll("video")];
videos.forEach(v => {
  v.onplay = () => {
    videos.forEach(o => o !== v && o.pause()); // one video at a time
    if (!music.paused) { resumeMusic = true; music.pause(); }
  };
  v.onpause = v.onended = () => setTimeout(() => {
    if (resumeMusic && videos.every(o => o.paused || o.ended)) { resumeMusic = false; music.play().catch(() => {}); }
  }, 100);
});
