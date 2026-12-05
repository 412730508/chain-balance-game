const ZONES = [
  { id: "parts", title: "關鍵零組件", desc: "晶片・感測器・電池", rule: "零組件牌 +1", color: "#45d3c2", short: "零組件" },
  { id: "assembly", title: "量產組裝", desc: "產能・模組・交付", rule: "產能牌 +1", color: "#f1b96a", short: "量產組裝" },
  { id: "market", title: "盟友與市場", desc: "合作・生態系・准入", rule: "盟友牌 +1", color: "#76a9f7", short: "盟友市場" }
];

const TYPE_LABEL = { parts: "零組件", capacity: "產能", ally: "盟友", control: "管制" };
const TYPE_GLYPH = { parts: "芯", capacity: "廠", ally: "盟", control: "制" };

const CARD_LIBRARY = {
  us: [
    { id: "us-chip", name: "飛控晶片", type: "parts", cost: 1, power: 2, copies: 2, effect: "對手本回合同區出牌：額外 +1", skill: "same-zone" },
    { id: "us-optic", name: "光電感測器", type: "parts", cost: 2, power: 3, copies: 2, effect: "翻牌後若本區落後：+1", skill: "trailing" },
    { id: "us-link", name: "加密資料鏈", type: "parts", cost: 2, power: 2, copies: 1, effect: "本區友方牌受到的管制扣分 −1", skill: "shield" },
    { id: "us-modular", name: "模組化產線", type: "capacity", cost: 2, power: 2, copies: 2, effect: "對手前一回合未在本區：+1", skill: "quiet" },
    { id: "us-precision", name: "精密組裝中心", type: "capacity", cost: 3, power: 3, copies: 2, effect: "翻牌後若本區落後：+1", skill: "trailing" },
    { id: "us-joint", name: "共同製造協議", type: "ally", cost: 2, power: 2, copies: 2, effect: "本區已有己方產能牌：+1", skill: "own-capacity" },
    { id: "us-market", name: "可信市場准入", type: "ally", cost: 1, power: 1, copies: 2, effect: "本區沒有對手盟友牌：+2", skill: "no-opponent-ally" },
    { id: "us-export", name: "出口審查", type: "control", cost: 2, power: 1, copies: 3, effect: "本區對手最高分且未免疫的牌 −2", skill: "control" }
  ],
  cn: [
    { id: "cn-flight", name: "飛控模組群", type: "parts", cost: 2, power: 3, copies: 2, effect: "對手本回合同區出牌：額外 +1", skill: "same-zone" },
    { id: "cn-image", name: "高解析成像模組", type: "parts", cost: 1, power: 2, copies: 2, effect: "翻牌後若本區落後：+1", skill: "trailing" },
    { id: "cn-battery", name: "高密度電池", type: "parts", cost: 2, power: 2, copies: 1, effect: "不能成為管制牌目標", skill: "immune" },
    { id: "cn-line", name: "高速量產線", type: "capacity", cost: 3, power: 3, copies: 2, effect: "本區已有 2 張以上己方牌：+1", skill: "own-two" },
    { id: "cn-cluster", name: "供應商聚落", type: "capacity", cost: 2, power: 2, copies: 2, effect: "翻牌後若本區落後：+1", skill: "trailing" },
    { id: "cn-domestic", name: "國內市場通路", type: "ally", cost: 1, power: 1, copies: 2, effect: "本區沒有對手盟友牌：+2", skill: "no-opponent-ally" },
    { id: "cn-standard", name: "標準合作框架", type: "ally", cost: 2, power: 2, copies: 2, effect: "本區已有己方盟友牌：+1", skill: "own-ally" },
    { id: "cn-license", name: "授權門檻", type: "control", cost: 2, power: 1, copies: 3, effect: "本區對手最高分且未免疫的牌 −2", skill: "control" }
  ]
};

const sides = {
  us: { name: "美國", className: "us", ability: "外部平衡", description: "每局一次，盟友牌額外 +2 影響力。", allowed: ["ally"] },
  cn: { name: "中國", className: "cn", ability: "內部平衡", description: "每局一次，零組件或產能牌額外 +2 影響力。", allowed: ["parts", "capacity"] }
};

const $ = (selector) => document.querySelector(selector);
const startScreen = $("#startScreen");
const gameScreen = $("#gameScreen");
const zonesEl = $("#zones");
const turnPanel = $("#turnPanel");
const resultPanel = $("#resultPanel");
const finishPanel = $("#finishPanel");
const passOverlay = $("#passOverlay");
const toastEl = $("#toast");
let state = null;
let toastTimer = null;

function shuffle(items) {
  const list = items.slice();
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function buildDeck(side) {
  return shuffle(CARD_LIBRARY[side].flatMap((card) =>
    Array.from({ length: card.copies }, (_, index) => ({ ...card, instanceId: side + "-" + card.id + "-" + index }))
  ));
}

function takeCard(deck, hand) {
  if (!deck.length) return;
  hand.push(deck.pop());
}

function startNewGame() {
  const decks = { us: buildDeck("us"), cn: buildDeck("cn") };
  const hands = { us: [], cn: [] };
  // A guaranteed one-energy card keeps the opening round moving.
  ["us", "cn"].forEach((side) => {
    const affordableIndex = decks[side].findIndex((card) => card.cost === 1);
    if (affordableIndex >= 0) hands[side].push(decks[side].splice(affordableIndex, 1)[0]);
    takeCard(decks[side], hands[side]);
    takeCard(decks[side], hands[side]);
  });
  state = {
    round: 1,
    decks,
    hands,
    played: { us: [], cn: [] },
    order: ["us", "cn"],
    choiceIndex: 0,
    choices: [],
    selectedCard: null,
    selectedZone: null,
    abilityArmed: false,
    usedAbility: { us: false, cn: false },
    lastZone: { us: null, cn: null },
    stage: "pass",
    lastRound: null,
    winner: null
  };
  startScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  render();
}

function currentSide() {
  return state.order[state.choiceIndex];
}

function sideName(side) {
  return sides[side].name;
}

function typeBonus(type, zoneId) {
  return (type === "parts" && zoneId === "parts") ||
    (type === "capacity" && zoneId === "assembly") ||
    (type === "ally" && zoneId === "market") ? 1 : 0;
}

function cardsInZone(side, zoneId) {
  return state.played[side].filter((play) => play.zone === zoneId);
}

function areaInfluence(side, zoneId) {
  const plays = cardsInZone(side, zoneId);
  const cardTotal = plays.reduce((sum, play) => sum + play.score, 0);
  const networkBonus = plays.filter((play) => play.card.type === "ally").length >= 3 ? 2 : 0;
  return cardTotal + networkBonus;
}

function areaBreakdown(side, zoneId) {
  const plays = cardsInZone(side, zoneId);
  const cardTotal = plays.reduce((sum, play) => sum + play.score, 0);
  const networkBonus = plays.filter((play) => play.card.type === "ally").length >= 3 ? 2 : 0;
  return { total: cardTotal + networkBonus, networkBonus };
}

function totalInfluence(side) {
  return ZONES.reduce((sum, zone) => sum + areaInfluence(side, zone.id), 0);
}

function chooseCard(instanceId) {
  const side = currentSide();
  const card = state.hands[side].find((item) => item.instanceId === instanceId);
  if (!card || card.cost > state.round) return;
  state.selectedCard = instanceId;
  state.abilityArmed = false;
  render();
}

function chooseZone(zoneId) {
  if (!state.selectedCard) {
    showToast("先選一張手牌");
    return;
  }
  state.selectedZone = zoneId;
  render();
}

function toggleAbility() {
  const side = currentSide();
  const card = state.hands[side].find((item) => item.instanceId === state.selectedCard);
  if (!card || state.usedAbility[side] || !sides[side].allowed.includes(card.type)) return;
  state.abilityArmed = !state.abilityArmed;
  render();
}

function showPassScreen() {
  if (!state || state.stage !== "pass") return;
  const side = currentSide();
  const emblem = $("#passEmblem");
  emblem.textContent = side === "us" ? "美" : "中";
  emblem.className = "pass-emblem" + (side === "cn" ? " china" : "");
  $("#passTitle").textContent = "輪到" + sideName(side) + "玩家";
  $("#passCopy").innerHTML = "請將裝置交給" + sideName(side) + "玩家。<br>選牌期間，請勿讓對手查看手牌。";
  $("#readyButton").textContent = sideName(side) + "玩家，開始選牌";
  passOverlay.classList.remove("hidden");
}

function beginChoice() {
  if (!state || state.stage !== "pass") return;
  state.stage = "choose";
  state.selectedCard = null;
  state.selectedZone = null;
  state.abilityArmed = false;
  passOverlay.classList.add("hidden");
  render();
}

function lockChoice() {
  const side = currentSide();
  const hand = state.hands[side];
  const cardIndex = hand.findIndex((card) => card.instanceId === state.selectedCard);
  if (cardIndex < 0 || !state.selectedZone) return;
  const card = hand.splice(cardIndex, 1)[0];
  state.choices.push({
    side,
    card,
    zone: state.selectedZone,
    factionBonus: state.abilityArmed ? 2 : 0
  });
  if (state.abilityArmed) state.usedAbility[side] = true;
  state.selectedCard = null;
  state.selectedZone = null;
  state.abilityArmed = false;
  if (state.choiceIndex === 0) {
    state.choiceIndex = 1;
    state.stage = "pass";
    render();
    showPassScreen();
  } else {
    resolveRound();
  }
}

function resolveRound() {
  const [first, second] = state.choices;
  const opposite = { [first.side]: second, [second.side]: first };
  const log = [];
  const newRecords = [];

  state.choices.forEach((choice) => {
    const base = choice.card.power + typeBonus(choice.card.type, choice.zone);
    const record = {
      side: choice.side,
      card: choice.card,
      zone: choice.zone,
      round: state.round,
      score: base + choice.factionBonus,
      base,
      extra: choice.factionBonus
    };
    state.played[choice.side].push(record);
    newRecords.push(record);
    if (choice.factionBonus) log.push(sideName(choice.side) + "使用「" + sides[choice.side].ability + "」，" + choice.card.name + "額外 +2。");
  });

  newRecords.forEach((record) => {
    const { card, side, zone } = record;
    const enemy = opposite[side];
    if (card.skill === "same-zone" && enemy.zone === zone) {
      record.score += 1;
      record.extra += 1;
      log.push(card.name + "與對手搶進同一區，額外 +1。");
    }
    if (card.skill === "quiet" && state.lastZone[enemy.side] !== zone) {
      record.score += 1;
      record.extra += 1;
      log.push(card.name + "趁對手前回合轉向，額外 +1。");
    }
    if (card.skill === "own-capacity" && cardsInZone(side, zone).some((play) => play.card.type === "capacity")) {
      record.score += 1;
      record.extra += 1;
      log.push(card.name + "與產能牌形成配合，額外 +1。");
    }
    if (card.skill === "own-two" && cardsInZone(side, zone).length >= 2) {
      record.score += 1;
      record.extra += 1;
      log.push(card.name + "接上既有布局，額外 +1。");
    }
    if (card.skill === "own-ally" && cardsInZone(side, zone).filter((play) => play.card.type === "ally" && play !== record).length > 0) {
      record.score += 1;
      record.extra += 1;
      log.push(card.name + "接上盟友網絡，額外 +1。");
    }
    if (card.skill === "no-opponent-ally" && !cardsInZone(enemy.side, zone).some((play) => play.card.type === "ally")) {
      record.score += 2;
      record.extra += 2;
      log.push(card.name + "進入對手尚未建立盟友的市場，額外 +2。");
    }
  });

  const trailingResults = newRecords
    .filter((record) => record.card.skill === "trailing")
    .map((record) => ({
      record,
      behind: areaInfluence(record.side, record.zone) <= areaInfluence(opposite[record.side].side, record.zone)
    }));
  trailingResults.forEach(({ record, behind }) => {
    if (!behind) return;
    record.score += 1;
    record.extra += 1;
    log.push(record.card.name + "翻牌後仍落後，額外 +1。");
  });

  newRecords.filter((record) => record.card.skill === "control").forEach((control) => {
    const enemySide = opposite[control.side].side;
    const enemyCards = cardsInZone(enemySide, control.zone)
      .filter((play) => play.card.skill !== "immune" && play.score > 0)
      .sort((a, b) => b.score - a.score || b.round - a.round);
    const target = enemyCards[0];
    if (!target) {
      log.push(control.card.name + "在本區沒有可管制的目標。");
      return;
    }
    const shielded = cardsInZone(enemySide, control.zone).some((play) => play.card.skill === "shield");
    const reduction = shielded ? 1 : 2;
    const before = target.score;
    target.score = Math.max(0, target.score - reduction);
    log.push(control.card.name + "使" + sideName(enemySide) + "的「" + target.card.name + "」−" + Math.min(reduction, before) + (shielded ? "（資料鏈減少 1 點）" : "") + "。");
  });

  state.lastRound = {
    choices: state.choices.map((choice) => ({
      side: choice.side,
      card: choice.card,
      zone: choice.zone,
      bonus: choice.factionBonus
    })),
    log
  };
  state.choices.forEach((choice) => { state.lastZone[choice.side] = choice.zone; });
  state.stage = state.round === 6 ? "finish" : "result";
  state.winner = state.stage === "finish" ? decideWinner() : null;
  render();
}

function decideWinner() {
  const zoneResults = ZONES.map((zone) => {
    const us = areaInfluence("us", zone.id);
    const cn = areaInfluence("cn", zone.id);
    return { id: zone.id, us, cn, winner: us === cn ? null : us > cn ? "us" : "cn" };
  });
  const wins = {
    us: zoneResults.filter((result) => result.winner === "us").length,
    cn: zoneResults.filter((result) => result.winner === "cn").length
  };
  if (wins.us >= 2) return { side: "us", zoneResults, wins, kind: "regions" };
  if (wins.cn >= 2) return { side: "cn", zoneResults, wins, kind: "regions" };
  const usTotal = totalInfluence("us");
  const cnTotal = totalInfluence("cn");
  if (usTotal > cnTotal) return { side: "us", zoneResults, wins, kind: "total" };
  if (cnTotal > usTotal) return { side: "cn", zoneResults, wins, kind: "total" };
  return { side: null, zoneResults, wins, kind: "balance" };
}

function nextRound() {
  if (!state || state.stage !== "result") return;
  state.round += 1;
  ["us", "cn"].forEach((side) => takeCard(state.decks[side], state.hands[side]));
  state.order = state.round % 2 === 1 ? ["us", "cn"] : ["cn", "us"];
  state.choiceIndex = 0;
  state.choices = [];
  state.stage = "pass";
  render();
  showPassScreen();
}

function scoreChip(side, zoneId) {
  return areaInfluence(side, zoneId);
}

function renderBoard() {
  zonesEl.innerHTML = ZONES.map((zone, index) => {
    const us = areaBreakdown("us", zone.id);
    const cn = areaBreakdown("cn", zone.id);
    const selected = state.stage === "choose" && state.selectedZone === zone.id;
    const canSelect = state.stage === "choose";
    const usCards = cardsInZone("us", zone.id);
    const cnCards = cardsInZone("cn", zone.id);
    const cardPills = (cards) => cards.length
      ? cards.map((play) => '<span class="mini-card" title="' + escapeHtml(play.card.name) + ' · ' + play.score + ' 影響力">' + escapeHtml(play.card.name) + ' <b>' + play.score + '</b></span>').join("")
      : '<span class="lane-empty">尚無布局</span>';
    return '<article class="zone' + (selected ? " selected" : "") + (canSelect ? " selectable" : "") + '" data-zone="' + zone.id + '" style="--zone-color:' + zone.color + '">'
      + '<div class="zone-head"><div><span class="zone-index">0' + (index + 1) + " / NODE</span><h3>" + zone.title + '</h3><p class="zone-desc">' + zone.desc + '</p></div>'
      + '<div class="zone-scores"><div class="score-chip us"><span>美國</span><b>' + us.total + '</b></div><div class="score-chip cn"><span>中國</span><b>' + cn.total + '</b></div></div></div>'
      + '<div class="zone-lanes"><div class="lane"><div class="lane-label"><i></i>美國　' + usCards.length + " 張" + (us.networkBonus ? "　網絡 +2" : "") + '</div><div class="lane-cards">' + cardPills(usCards) + '</div></div>'
      + '<div class="lane china"><div class="lane-label"><i></i>中國　' + cnCards.length + " 張" + (cn.networkBonus ? "　網絡 +2" : "") + '</div><div class="lane-cards">' + cardPills(cnCards) + '</div></div></div>'
      + '<div class="zone-rule">' + zone.rule + (canSelect ? "　／　點選此區" : "") + '</div></article>';
  }).join("");
  zonesEl.querySelectorAll("[data-zone]").forEach((element) => {
    element.addEventListener("click", () => chooseZone(element.dataset.zone));
  });
}

function renderStatus() {
  $("#roundLabel").innerHTML = String(state.round).padStart(2, "0") + ' <i>/ 06</i>';
  $("#roundTrack").innerHTML = Array.from({ length: 6 }, (_, i) =>
    '<span class="' + (i + 1 < state.round || (i + 1 === state.round && state.stage !== "pass") ? "done" : i + 1 === state.round ? "current" : "") + '"></span>'
  ).join("");
  const side = state.stage === "pass" || state.stage === "choose" ? currentSide() : null;
  const statusText = state.stage === "choose" ? "正在選牌" : state.stage === "pass" ? "交接後開始選牌" : state.stage === "result" ? "本回合結算" : "對局結束";
  $("#statusBar").innerHTML = (side
    ? '<div class="active-player"><i class="player-dot ' + (side === "cn" ? "china" : "") + '"></i><b>' + sideName(side) + "玩家</b><span>／ " + statusText + '</span></div>'
    : '<div class="active-player"><i class="player-dot"></i><b>' + statusText + '</b></div>')
    + '<div class="energy-meter">本回合能量 <strong class="energy-value">' + state.round + '</strong></div>'
    + '<div class="status-hint">每回合限出 1 張　／　能量不累積</div>';
}

function canUseFactionAbility(side, card) {
  return !!card && !state.usedAbility[side] && sides[side].allowed.includes(card.type);
}

function renderHand() {
  if (state.stage !== "choose") {
    turnPanel.classList.add("hidden");
    return;
  }
  turnPanel.classList.remove("hidden");
  resultPanel.classList.add("hidden");
  finishPanel.classList.add("hidden");
  const side = currentSide();
  const selectedCard = state.hands[side].find((card) => card.instanceId === state.selectedCard);
  const handCards = state.hands[side].map((card) => {
    const selected = card.instanceId === state.selectedCard;
    const disabled = card.cost > state.round;
    return '<button class="hand-card' + (selected ? " selected" : "") + '" data-card="' + card.instanceId + '" style="--card-accent:' + typeColor(card.type) + '" ' + (disabled ? "disabled" : "") + '>'
      + '<span class="card-type">' + TYPE_LABEL[card.type] + '<span class="card-quantity">能量 ' + card.cost + '</span></span>'
      + '<h3>' + escapeHtml(card.name) + '</h3><div class="card-stats">影響力 <b>' + card.power + '</b><span>　</span>出牌後常駐</div>'
      + '<div class="card-effect">' + escapeHtml(card.effect) + '</div></button>';
  }).join("");

  const abilityAvailable = canUseFactionAbility(side, selectedCard);
  const abilityText = state.usedAbility[side]
    ? "陣營能力已使用"
    : abilityAvailable
      ? sides[side].ability + "　／　此牌額外 +2 影響力"
      : sides[side].ability + "　／　選擇符合條件的牌後可使用";
  const abilityDisabled = !abilityAvailable;
  turnPanel.innerHTML = '<div class="turn-topline"><div><span class="section-kicker">YOUR MOVE</span><h2>' + sideName(side) + '玩家，選擇本回合布局</h2></div><p>手牌只有目前玩家可見</p></div>'
    + '<div class="hand">' + handCards + '</div>'
    + '<button class="ability-button' + (state.abilityArmed ? " armed" : "") + '" id="abilityToggle" ' + (abilityDisabled ? "disabled" : "") + ' aria-pressed="' + state.abilityArmed + '"><span class="ability-dot"></span><span><b>' + escapeHtml(abilityText) + '</b><small>每局限用一次；啟動後本回合生效</small></span><span class="ability-check">' + (state.abilityArmed ? "已啟動" : "使用") + '</span></button>'
    + '<p class="zone-prompt">' + (selectedCard ? "選擇要投入的區域" : "先選一張手牌，再選擇投入區域") + '</p>'
    + '<div class="zone-picker">' + ZONES.map((zone) => '<button class="zone-pick' + (state.selectedZone === zone.id ? " selected" : "") + '" data-pick-zone="' + zone.id + '">' + zone.title + '<span>　' + zone.rule + '</span></button>').join("") + '</div>'
    + '<div class="action-row"><span class="action-note">' + (selectedCard ? "已選「" + escapeHtml(selectedCard.name) + "」" + (state.abilityArmed ? "，陣營能力 +2" : "") + (state.selectedZone ? "，投入 " + zoneName(state.selectedZone) : "") : "本回合能量 " + state.round + "。灰色牌費用不足，暫時無法打出。") + '</span>'
    + '<button id="lockChoice" class="lock-button" ' + (!selectedCard || !state.selectedZone ? "disabled" : "") + '>鎖定選擇並交棒</button></div>';

  turnPanel.querySelectorAll("[data-card]").forEach((button) => button.addEventListener("click", () => chooseCard(button.dataset.card)));
  turnPanel.querySelectorAll("[data-pick-zone]").forEach((button) => button.addEventListener("click", () => chooseZone(button.dataset.pickZone)));
  $("#abilityToggle").addEventListener("click", toggleAbility);
  $("#lockChoice").addEventListener("click", lockChoice);
}

function renderResult() {
  if (state.stage !== "result" && state.stage !== "finish") {
    resultPanel.classList.add("hidden");
    finishPanel.classList.add("hidden");
    return;
  }
  turnPanel.classList.add("hidden");
  resultPanel.classList.remove("hidden");
  const choices = state.lastRound.choices;
  const details = choices.map((choice) => {
    const card = choice.card;
    const zone = zoneName(choice.zone);
    const score = state.played[choice.side].find((play) => play.round === state.round);
    return '<div class="reveal-card"><span class="reveal-side ' + (choice.side === "cn" ? "cn" : "") + '">' + sideName(choice.side) + '</span><b>' + escapeHtml(card.name) + '</b><span class="reveal-detail">' + zone + '　+' + (score ? score.score : card.power) + '</span></div>';
  }).join("");
  const log = state.lastRound.log.length
    ? '<div class="effect-log">' + state.lastRound.log.map((line) => escapeHtml(line)).join("<br>") + '</div>'
    : '<div class="effect-log">本回合沒有額外效果。</div>';
  resultPanel.innerHTML = '<div class="result-head"><h3>' + (state.stage === "finish" ? "最後一回合揭牌" : "本回合揭牌") + '</h3><span>ROUND ' + String(state.round).padStart(2, "0") + '</span></div>'
    + '<div class="reveal-row">' + details + '</div>' + log
    + (state.stage === "result" ? '<div class="next-row"><span>區域影響力已更新。下一回合能量 +1，並各抽 1 張牌。</span><button class="next-button" id="nextRound">下一回合</button></div>' : "");
  if (state.stage === "result") $("#nextRound").addEventListener("click", nextRound);

  if (state.stage === "finish") {
    finishPanel.classList.remove("hidden");
    const winner = state.winner;
    const title = winner.side ? sideName(winner.side) + "取得均衡優勢" : "相互制衡，形成均勢";
    const explanation = winner.kind === "regions"
      ? winner.wins.us + " 區對 " + winner.wins.cn + " 區。多數區域決定勝負。"
      : winner.kind === "total"
        ? "區域各取一區，總影響力 " + totalInfluence("us") + " 對 " + totalInfluence("cn") + "。"
        : "區域勝場與總影響力相同，沒有一方能單獨改變局勢。";
    const finalRows = ZONES.map((zone) => {
      const score = winner.zoneResults.find((result) => result.id === zone.id);
      return '<span class="final-score us">' + zone.short + '　美國 <b>' + score.us + '</b></span><span class="final-score cn">中國 <b>' + score.cn + '</b></span>';
    }).join("");
    finishPanel.innerHTML = '<span class="finish-kicker">BALANCE REACHED</span><h2>' + title + '</h2><p>' + explanation + '</p>'
      + '<div class="final-scores">' + finalRows + '</div>'
      + '<div class="finish-actions"><button class="next-button" id="playAgain">再玩一局</button><button class="secondary-button" id="showFinalRules">查看賽後問題</button></div>';
    $("#playAgain").addEventListener("click", startNewGame);
    $("#showFinalRules").addEventListener("click", () => openRules(true));
  } else {
    finishPanel.classList.add("hidden");
  }
}

function renderPass() {
  if (state.stage === "pass") showPassScreen();
  else passOverlay.classList.add("hidden");
}

function render() {
  if (!state) return;
  renderStatus();
  renderBoard();
  if (state.stage === "choose") renderHand();
  else if (state.stage === "result" || state.stage === "finish") renderResult();
  else {
    turnPanel.classList.add("hidden");
    resultPanel.classList.add("hidden");
    finishPanel.classList.add("hidden");
  }
  renderPass();
}

function typeColor(type) {
  return { parts: "#45d3c2", capacity: "#f1b96a", ally: "#76a9f7", control: "#f08070" }[type] || "#45d3c2";
}

function zoneName(zoneId) {
  return ZONES.find((zone) => zone.id === zoneId).title;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1800);
}

function openRules(fromEnd) {
  $("#rulesModal").classList.remove("hidden");
  if (fromEnd) {
    const note = $(".rules-note");
    note.textContent = "賽後討論：集中布局帶來哪些效率？盟友合作讓出了什麼？管制發生時，對手還有哪些替代路徑？這是課堂討論模型，牌面分數不代表真實國家能力或戰略預測。";
  }
}

function closeRules() {
  $("#rulesModal").classList.add("hidden");
}

$("#startGame").addEventListener("click", startNewGame);
$("#openRules").addEventListener("click", () => openRules(false));
$("#rulesButton").addEventListener("click", () => openRules(false));
$("#closeRules").addEventListener("click", closeRules);
$("#rulesModal").addEventListener("click", (event) => {
  if (event.target.id === "rulesModal") closeRules();
});
$("#readyButton").addEventListener("click", beginChoice);
$("#returnButton").addEventListener("click", () => {
  if (confirm("要結束這局並返回主畫面嗎？")) {
    state = null;
    passOverlay.classList.add("hidden");
    gameScreen.classList.add("hidden");
    startScreen.classList.remove("hidden");
  }
});
$("#resetButton").addEventListener("click", () => {
  if (confirm("重新開始會清除目前對局，確定嗎？")) startNewGame();
});
$("#homeButton").addEventListener("click", () => {
  if (confirm("要結束這局並返回主畫面嗎？")) {
    state = null;
    gameScreen.classList.add("hidden");
    startScreen.classList.remove("hidden");
  }
});
