"use strict";

const byId = id => document.getElementById(id);
const sum = values => values.reduce((total, value) => total + value, 0);
const seats = [0, 1, 2, 3];
const suits = ["♠", "♥", "♣", "♦"];
const storageKey = "table-de-whist-v1";

const fixed = (name, count, win, lose) => ({
  name, count, win: [["Simple", win]], lose: [["Simple", lose]]
});
const emballage = (target, wins, losses) => ({
  name: `Emballage ${target} plis`, count: 2,
  win: [...wins.map((points, index) => [`${target + index} plis`, points]), ["Double", 26]],
  lose: losses.map((points, index) => [`${target - index - 1} plis`, points])
});
const solo = (target, wins, losses) => ({
  name: `Seul ${target} plis`, count: 1,
  win: wins.map((points, index) => [`${target + index} plis`, points]),
  lose: losses.map((points, index) => [`${target - index - 1} plis`, points])
});
const misere = (name, points) => ({
  name, count: 1,
  win: [["1 joueur", points, 1], ["2 joueurs", points, 2]],
  lose: [["1 joueur", points, 1], ["2 joueurs", points, 2]],
  mixed: true
});
const contracts = {
  e8: emballage(8, [8, 11, 14, 17, 20], [8, 11, 14, 17, 20, 23]),
  e9: emballage(9, [11, 14, 17, 20], [11, 14, 17, 20, 23]),
  s6: solo(6, [12, 15, 21], [12, 15, 18]),
  trou: { ...fixed("Trou", 2, 13, 13), win: [["Simple", 13], ["Double", 26]] },
  e10: emballage(10, [14, 17, 20], [14, 17, 20, 23, 26]),
  s7: solo(7, [15, 21], [15, 18, 21]),
  e11: emballage(11, [17, 20], [17, 20, 23]),
  pm: misere("Petite misère", 18),
  e12: emballage(12, [20], [20, 23, 26]),
  s8: solo(8, [21], [21, 24, 27]),
  e13: emballage(13, [26], [26, 29, 32]),
  a9: fixed("Abondance 9", 1, 30, 30),
  gm: misere("Grande misère", 36),
  a10: fixed("Abondance 10", 1, 42, 42),
  a11: fixed("Abondance 11", 1, 60, 60),
  gme: misere("Grande misère étalée", 80),
  pc: fixed("Petit chelem", 1, 120, 120),
  gc: fixed("Grand chelem", 1, 200, 200),
  manual: { name: "Saisie manuelle" }
};
const arbitration = new Set(["e11", "e12", "e13", "gm", "a10", "a11", "gme", "pc", "gc"]);

function defaultState() {
  return { names: seats.map(i => `Joueur ${i + 1}`), first: 0, rounds: [] };
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (data?.names?.length === 4 && data.names.every(name => typeof name === "string")
      && seats.includes(data.first) && Array.isArray(data.rounds)
      && data.rounds.every(round => round && seats.includes(round.first)
        && typeof round.title === "string" && round.points?.length === 4
        && round.points.every(Number.isSafeInteger) && sum(round.points) === 0)) return data;
  } catch {
    // A fresh sheet is available if browser storage cannot be read.
  }
  return defaultState();
}

let state = load();

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    byId("storage-status").textContent = "Partie sauvegardée sur cet appareil.";
  } catch {
    byId("storage-status").textContent = "Sauvegarde indisponible dans ce navigateur.";
  }
}

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}

// Six units per point keep halves and thirds exact.
function formatPoints(units, signed = false) {
  const absolute = Math.abs(units);
  const whole = Math.floor(absolute / 6);
  const fraction = ["", "⅙", "⅓", "½", "⅔", "⅚"][absolute % 6];
  const sign = units < 0 ? "−" : units > 0 && signed ? "+" : "";
  return sign + (whole || !fraction ? whole : "") + fraction;
}

function balancedTransfer(selected, pointsPerPlayer, won) {
  const units = pointsPerPlayer * 6 * (won ? 1 : -1);
  const share = -(units * selected.length) / (4 - selected.length);
  return seats.map(seat => selected.includes(seat) ? units : share);
}

function renderSheet() {
  const totals = seats.map(seat => sum(state.rounds.map(round => round.points[seat])));
  byId("players").replaceChildren(...seats.map(seat => {
    const player = element("div", undefined, seat === state.first ? "player active" : "player");
    const name = element("span", undefined, "player-name");
    const suit = element("span", suits[seat], "suit");
    suit.setAttribute("aria-hidden", "true");
    name.append(suit, state.names[seat]);
    player.append(name, element("strong", formatPoints(totals[seat], true), "score"));
    return player;
  }));
  byId("next").textContent = `Premier à parler · ${state.names[state.first]}`;
  byId("order").textContent = seats.map(i => state.names[(state.first + i) % 4]).join(" → ");
  byId("round-number").textContent = `Manche ${state.rounds.length + 1}`;

  const history = state.rounds.map((round, index) => {
    const item = element("details", undefined, "log");
    item.append(element("summary", `${index + 1}. ${round.title}`));
    item.append(element("p", `Premier à parler · ${state.names[round.first]}`, "hint"));
    const changes = element("p", undefined, "changes");
    changes.append(...seats.map(seat => element("span",
      `${state.names[seat]} ${formatPoints(round.points[seat], true)}`)));
    item.append(changes);
    return item;
  }).reverse();
  byId("history").replaceChildren(...(history.length ? history : [
    element("p", "Les manches enregistrées apparaîtront ici.", "empty")
  ]));
  byId("undo").hidden = !history.length;
}

function radioChoices(container, name, options, selectFirst = true) {
  byId(container).replaceChildren(...options.map(([label, value, points], index) => {
    const choice = element("label", undefined, "pick choice");
    const input = element("input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.checked = selectFirst && index === 0;
    choice.append(input, element("span", label));
    if (points !== undefined) {
      choice.append(element("strong", signedPoints(points), `choice-points ${points < 0 ? "loss" : "gain"}`));
    }
    return choice;
  }));
}

const selectedValue = name => byId("round").querySelector(`input[name="${name}"]:checked`)?.value;
const signedPoints = points => `${formatPoints(points * 6, true)} pts`;
const contractId = () => selectedValue("family") === "manual" ? "manual" : selectedValue("contract");

function updateResults() {
  const contract = contracts[contractId()];
  if (!contract) return;
  const manual = !contract.count;
  byId("automatic").hidden = manual;
  byId("manual").hidden = !manual;
  byId("note").textContent = manual
    ? "Saisis les quatre écarts. Leur somme doit faire 0. Les fractions comme 2/3 sont acceptées."
    : arbitration.has(contractId()) ? "Le barème indique de faire appel à l’arbitre pour cette annonce." : "";
  if (!manual) {
    const outcome = selectedValue("outcome");
    const results = outcome === "mixed" ? [] : contract[outcome];
    const direction = outcome === "lose" ? -1 : 1;
    radioChoices("results", "result", results.map(([label, points], index) => [label, index, points * direction]));
    byId("details").hidden = results.length < 2;
    byId("fixed-points").hidden = results.length !== 1;
    if (results.length === 1) {
      byId("fixed-points").textContent = `${signedPoints(results[0][1] * direction)} par joueur de l’annonce`;
    }
    byId("detail-label").textContent = contract.mixed ? "Nombre de joueurs"
      : results.some(([label]) => label.endsWith(" plis")) ? "Plis réalisés" : "Type de résultat";
    updatePicks();
  }
  updatePreview();
}

function updateContract() {
  const contract = contracts[contractId()];
  byId("round-fields").hidden = !contract;
  if (!contract) return;
  const outcomes = [["Réussi", "win"], ["Perdu", "lose"]];
  if (contract.mixed) outcomes.push(["Un réussi et un perdu", "mixed"]);
  radioChoices("outcomes", "outcome", outcomes);
  byId("picks").replaceChildren();
  updateResults();
}

function updatePicks() {
  const outcome = selectedValue("outcome");
  const contract = contracts[contractId()];
  byId("role").textContent = outcome === "mixed" ? "Choisis qui a réussi et qui a perdu" : "Qui a fait l’annonce ?";
  const picks = byId("picks");
  if (outcome === "mixed") {
    picks.replaceChildren(...["Réussi", "Perdu"].map(role => {
      const label = element("label", role);
      const select = element("select");
      select.add(new Option("Choisir", ""));
      state.names.forEach((name, i) => select.add(new Option(name, i)));
      label.append(select);
      return label;
    }));
    return;
  }
  const count = contract[outcome][Number(selectedValue("result"))][2] ?? contract.count;
  const checked = [...picks.querySelectorAll("input:checked")].map(input => Number(input.value)).slice(0, count);
  picks.replaceChildren(...seats.map(seat => {
    const label = element("label", undefined, "pick");
    const input = element("input");
    input.type = count === 1 ? "radio" : "checkbox";
    input.name = "declarer";
    input.value = seat;
    input.checked = checked.includes(seat);
    label.append(input, state.names[seat]);
    return label;
  }));
}

function updateManual() {
  byId("manual").replaceChildren(...seats.map(seat => {
    const label = element("label", state.names[seat]);
    const input = element("input");
    input.type = "text";
    input.value = "0";
    input.maxLength = 16;
    label.append(input);
    return label;
  }));
}

function parsePoints(value) {
  const match = /^([+-]?\d+)(?:\/([236]))?$/.exec(value.trim().replace("−", "-"));
  if (!match) return NaN;
  return Number(match[1]) * (6 / Number(match[2] ?? 1));
}

function getDraft() {
  const contract = contracts[contractId()];
  if (!contract) return {};
  if (!contract.count) {
    const points = [...byId("manual").querySelectorAll("input")].map(input => parsePoints(input.value));
    if (!points.every(value => Number.isSafeInteger(value) && Math.abs(value) <= 6000000)) {
      return { message: "Utilise des nombres entiers ou des fractions simples, jusqu’à 1 000 000 de points." };
    }
    if (sum(points) !== 0) return { message: `Total ${formatPoints(sum(points), true)}. La somme doit faire 0.` };
    return { points, title: contract.name };
  }

  const outcome = selectedValue("outcome");
  if (outcome === "mixed") {
    const [winner, loser] = [...byId("picks").querySelectorAll("select")].map(select => select.value);
    if (winner === "" || loser === "" || winner === loser) return { message: "Choisis deux joueurs différents." };
    const win = contract.win[0][1] * 6;
    const loss = contract.lose[0][1] * -6;
    const points = seats.map(seat => seat === Number(winner) ? win : seat === Number(loser) ? loss : -(win + loss) / 2);
    return { points, title: `${contract.name} · 1 réussi et 1 perdu` };
  }

  const [detail, pointsPerPlayer, count = contract.count] = contract[outcome][Number(selectedValue("result"))];
  const selected = [...byId("picks").querySelectorAll("input:checked")].map(input => Number(input.value));
  if (selected.length !== count) return { message: count === 1 ? "Choisis le joueur qui a fait l’annonce." : "Choisis les deux joueurs qui ont fait l’annonce." };
  const won = outcome === "win";
  return {
    points: balancedTransfer(selected, pointsPerPlayer, won),
    title: [contract.name, won ? "Réussi" : "Perdu", detail === "Simple" ? "" : detail].filter(Boolean).join(" · ")
  };
}

function updatePreview() {
  const { points, message } = getDraft();
  byId("preview").replaceChildren(...(points ? seats.map(seat => {
    const node = element("span", state.names[seat]);
    const value = points[seat];
    node.append(element("strong", formatPoints(value, true), value > 0 ? "gain" : value < 0 ? "loss" : ""));
    return node;
  }) : [element("span", message, "message")]));
  byId("save").disabled = !points;
}

function openSettings() {
  const names = byId("names");
  names.replaceChildren(...seats.map(seat => {
    const label = element("label", `Joueur ${seat + 1}`);
    const input = element("input");
    input.value = state.names[seat];
    input.maxLength = 28;
    input.required = true;
    label.append(input);
    return label;
  }));
  const updateFirst = () => {
    const selected = byId("first").value || state.first;
    byId("first").replaceChildren(...[...names.querySelectorAll("input")].map((input, seat) =>
      new Option(input.value.trim() || `Joueur ${seat + 1}`, seat)));
    byId("first").value = selected;
  };
  byId("first").value = state.first;
  updateFirst();
  names.oninput = updateFirst;
  byId("setup").showModal();
}

const announcementGroups = {
  solo: ["s6", "s7", "s8"],
  duo: ["e8", "e9", "e10", "e11", "e12", "e13", "trou"],
  misere: ["pm", "gm", "gme"],
  other: ["a9", "a10", "a11", "pc", "gc"]
};

function updateFamily() {
  const ids = announcementGroups[selectedValue("family")] ?? [];
  byId("announcement").hidden = !ids.length;
  radioChoices("contracts", "contract", ids.map(id => {
    const contract = contracts[id];
    return [contract.name, id, contract.win[0][1]];
  }), false);
  updateContract();
}

radioChoices("families", "family", [
  ["Seul", "solo"], ["À deux", "duo"], ["Misères", "misere"],
  ["Abondances et chelems", "other"], ["Saisie manuelle", "manual"]
], false);
byId("families").onchange = updateFamily;
byId("contracts").onchange = updateContract;
byId("outcomes").onchange = updateResults;
byId("results").onchange = () => {
  updatePicks();
  updatePreview();
};
byId("picks").onchange = updatePreview;
byId("manual").oninput = updatePreview;
byId("round").onsubmit = event => {
  event.preventDefault();
  const draft = getDraft();
  if (!draft.points || !draft.points.every(Number.isSafeInteger) || sum(draft.points) !== 0) return;
  state.rounds.push({ ...draft, first: state.first });
  state.first = (state.first + 1) % 4;
  persist();
  renderSheet();
  byId("picks").replaceChildren();
  updatePicksAfterRound();
};

function updatePicksAfterRound() {
  if (!contractId()) return;
  if (contractId() === "manual") updateManual();
  else updatePicks();
  updatePreview();
}

byId("undo").onclick = () => {
  const round = state.rounds.pop();
  if (!round) return;
  state.first = round.first;
  persist();
  renderSheet();
};
byId("settings").onclick = openSettings;
byId("close-settings").onclick = () => byId("setup").close();
byId("setup-form").onsubmit = event => {
  event.preventDefault();
  state.names = [...byId("names").querySelectorAll("input")].map((input, i) => input.value.trim() || `Joueur ${i + 1}`);
  state.first = Number(byId("first").value);
  persist();
  renderSheet();
  updateManual();
  updateResults();
  byId("setup").close();
};
byId("reset").onclick = () => {
  if (!confirm("Effacer toutes les manches et repartir à zéro ?")) return;
  state = { ...state, first: 0, rounds: [] };
  persist();
  renderSheet();
  byId("picks").replaceChildren();
  updatePicksAfterRound();
  byId("setup").close();
};

renderSheet();
updateManual();
updateContract();
if (!localStorageAvailable()) byId("storage-status").textContent = "Sauvegarde indisponible dans ce navigateur.";

function localStorageAvailable() {
  try {
    localStorage.getItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

