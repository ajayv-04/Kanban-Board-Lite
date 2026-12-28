const KEY = "kanban:state";
const LABELS = { "": "None", "#d64545": "Red", "#e8871e": "Orange", "#d9b310": "Yellow", "#2e9e62": "Green", "#2f7fd1": "Blue", "#8a55c4": "Purple" };
const $ = (s) => document.querySelector(s);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const defaults = () => ({
  columns: [
    { id: "todo", title: "To Do", wipLimit: 0 },
    { id: "doing", title: "Doing", wipLimit: 3 },
    { id: "done", title: "Done", wipLimit: 0 }
  ],
  cards: []
});

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.cards) && Array.isArray(saved.columns)) return saved;
  } catch (e) { console.warn("Could not read saved board", e); }
  return defaults();
}

let state = load();
let editing = null;   // id of the card open in the modal
let draft = [];       // checklist being edited

const findCard = (id) => state.cards.find((c) => c.id === id);
const column = (id) => state.columns.find((c) => c.id === id);
const cardsIn = (id) => state.cards.filter((c) => c.columnId === id).sort((a, b) => a.order - b.order);
const announce = (text) => { $("#live").textContent = text; };

function today() {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
const isOverdue = (c) => c.due && c.columnId !== "done" && c.due < today();

function commit() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { announce("Could not save. Browser storage is unavailable."); }
  render();
}

function reorder(list) { list.forEach((c, i) => { c.order = i; }); }

function hasRoom(columnId) {
  const col = column(columnId);
  if (!col.wipLimit || cardsIn(columnId).length < col.wipLimit) return true;
  const msg = `${col.title} is full (limit ${col.wipLimit}). Finish a card first.`;
  announce(msg);
  alert(msg);
  return false;
}

function moveCard(cardId, columnId, index) {
  const card = findCard(cardId);
  if (!card) return false;
  const from = card.columnId;
  if (from !== columnId && !hasRoom(columnId)) return false;
  const list = cardsIn(columnId).filter((c) => c !== card);
  list.splice(index, 0, card);
  card.columnId = columnId;
  if (columnId === "done" && from !== "done") card.doneAt = Date.now();
  if (columnId !== "done") delete card.doneAt;
  reorder(list);
  if (from !== columnId) reorder(cardsIn(from));
  commit();
  announce(`${card.title} moved to ${column(columnId).title}, position ${list.indexOf(card) + 1} of ${list.length}.`);
  return true;
}

function removeCard(id) {
  const card = findCard(id);
  if (!card || !confirm(`Delete "${card.title}"?`)) return false;
  state.cards = state.cards.filter((c) => c !== card);
  reorder(cardsIn(card.columnId));
  commit();
  announce(`${card.title} deleted.`);
  return true;
}

function focusCard(id) { document.querySelector(`.card[data-id="${id}"]`)?.focus(); }

/* ---------- rendering ---------- */
function cardNode(c) {
  const query = $("#search").value.trim().toLowerCase();
  const filter = $("#filter").value;
  const li = el("li", { className: "card", draggable: true, tabIndex: 0 }, el("h3", { textContent: c.title }));
  li.dataset.id = c.id;
  if (c.label) li.style.setProperty("--label", c.label);
  if (filter && c.label !== filter) li.classList.add("dim");
  li.hidden = !!query && !`${c.title} ${c.desc}`.toLowerCase().includes(query);
  if (c.desc) li.append(el("p", { textContent: c.desc }));
  if (c.label) li.append(el("span", { className: "badge", textContent: LABELS[c.label] }));
  if (c.due) li.append(el("span", { className: "badge" + (isOverdue(c) ? " late" : ""), textContent: (isOverdue(c) ? "Overdue: " : "Due: ") + c.due }));
  if (c.checklist.length) {
    const done = c.checklist.filter((i) => i.done).length;
    li.append(el("p", { textContent: `${done} of ${c.checklist.length} tasks done` }),
      el("progress", { max: c.checklist.length, value: done, ariaLabel: "Checklist progress" }));
  }
  return li;
}

function render() {
  $("#board").replaceChildren(...state.columns.map((col) => {
    const cards = cardsIn(col.id);
    const count = col.wipLimit ? `${cards.length} / ${col.wipLimit}` : `${cards.length}`;
    const add = el("button", { type: "button", className: "plus", textContent: "+", ariaLabel: `Add card to ${col.title}` });
    const section = el("section", { className: "column" },
      el("div", { className: "head" }, el("h2", { textContent: col.title }), el("span", { className: "count", textContent: count }), add),
      el("ul", { className: "list" }, ...cards.map(cardNode)));
    section.dataset.id = col.id;
    if (col.wipLimit && cards.length >= col.wipLimit) section.classList.add("full");
    return section;
  }));

  const weekAgo = Date.now() - 7 * 86400000;
  const stats = state.columns.map((c) => `${c.title}: ${cardsIn(c.id).length}`);
  stats.push(`Completed in last 7 days: ${state.cards.filter((c) => c.doneAt > weekAgo).length}`,
    `Overdue: ${state.cards.filter(isOverdue).length}`);
  $("#stats").replaceChildren(...stats.map((t) => el("span", { textContent: t })));

  const n = document.querySelectorAll(".card:not([hidden])").length;
  $("#results").textContent = $("#search").value.trim() ? `${n} result${n === 1 ? "" : "s"}` : "";
}

/* ---------- create inside a column ---------- */
function showNewForm(section) {
  if (section.querySelector(".new") || !hasRoom(section.dataset.id)) return;
  const input = el("input", { placeholder: "Card title", ariaLabel: "New card title", maxLength: 100 });
  const form = el("form", { className: "new" }, input, el("button", { className: "primary", textContent: "Add card" }));
  form.style.flexDirection = "row";
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    const columnId = section.dataset.id;
    const card = { id: "c" + Date.now(), columnId, order: cardsIn(columnId).length, title, desc: "", label: "", due: "", checklist: [] };
    if (columnId === "done") card.doneAt = Date.now();
    state.cards.push(card);
    commit();
    announce(`${title} added.`);
    focusCard(card.id);
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") form.remove(); });
  section.querySelector(".head").after(form);
  input.focus();
}

/* ---------- modal ---------- */
function renderChecklist() {
  $("#fList").replaceChildren(...draft.map((item, i) => {
    const box = el("input", { type: "checkbox", checked: item.done, ariaLabel: "Done" });
    const text = el("input", { type: "text", value: item.text, ariaLabel: "Item text" });
    const del = el("button", { type: "button", textContent: "Remove" });
    box.onchange = () => { item.done = box.checked; };
    text.oninput = () => { item.text = text.value; };
    del.onclick = () => { draft.splice(i, 1); renderChecklist(); };
    return el("li", {}, box, text, del);
  }));
}

function openModal(id) {
  const c = findCard(id);
  editing = id;
  draft = c.checklist.map((i) => ({ ...i }));
  $("#fTitle").value = c.title;
  $("#fDesc").value = c.desc;
  $("#fDue").value = c.due;
  $("#fLabel").value = c.label;
  $("#fColumn").value = c.columnId;
  $("#fItem").value = "";
  renderChecklist();
  $("#modal").showModal();
}

function addItem() {
  const text = $("#fItem").value.trim();
  if (!text) return;
  draft.push({ text, done: false });
  $("#fItem").value = "";
  renderChecklist();
}

$("#form").addEventListener("submit", (e) => {
  e.preventDefault();
  const c = findCard(editing);
  const title = $("#fTitle").value.trim();
  if (!title) return $("#fTitle").focus();
  addItem();
  Object.assign(c, { title, desc: $("#fDesc").value.trim(), due: $("#fDue").value, label: $("#fLabel").value,
    checklist: draft.filter((i) => i.text.trim()) });
  const target = $("#fColumn").value;
  if (target === c.columnId) commit();
  else if (!moveCard(c.id, target, cardsIn(target).length)) commit();
  $("#modal").close();
  focusCard(c.id);
});
$("#addItem").onclick = addItem;
$("#fItem").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addItem(); } };
$("#cancel").onclick = () => $("#modal").close();
$("#delete").onclick = () => { if (removeCard(editing)) $("#modal").close(); };

/* ---------- board events ---------- */
const board = $("#board");
const clearMarks = () => document.querySelectorAll(".over, .above").forEach((n) => n.classList.remove("over", "above"));

board.addEventListener("click", (e) => {
  if (e.target.closest(".plus")) return showNewForm(e.target.closest(".column"));
  const card = e.target.closest(".card");
  if (card) openModal(card.dataset.id);
});

board.addEventListener("dragstart", (e) => {
  const card = e.target.closest(".card");
  if (!card) return;
  e.dataTransfer.setData("text/plain", card.dataset.id);
  card.classList.add("dragging");
});

board.addEventListener("dragover", (e) => {
  const col = e.target.closest(".column");
  if (!col) return;
  e.preventDefault();
  clearMarks();
  col.classList.add("over");
  e.target.closest(".card")?.classList.add("above");
});

board.addEventListener("drop", (e) => {
  const col = e.target.closest(".column");
  if (!col) return;
  e.preventDefault();
  clearMarks();
  const cardId = e.dataTransfer.getData("text/plain");
  const target = e.target.closest(".card");
  if (target?.dataset.id === cardId) return;
  // index is counted without the dragged card, so moving downwards lands correctly
  const list = cardsIn(col.dataset.id).filter((c) => c.id !== cardId);
  const index = target ? list.indexOf(findCard(target.dataset.id)) : list.length;
  moveCard(cardId, col.dataset.id, index);
});

board.addEventListener("dragend", (e) => { clearMarks(); e.target.classList.remove("dragging"); });

board.addEventListener("keydown", (e) => {
  if (!e.target.classList.contains("card")) return;
  const card = findCard(e.target.dataset.id);
  const col = state.columns.findIndex((c) => c.id === card.columnId);
  const pos = cardsIn(card.columnId).indexOf(card);
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (e.key === "Enter") { e.preventDefault(); return openModal(card.id); }
  if (e.key === "Delete") { e.preventDefault(); removeCard(card.id); return; }
  if (!step) return;
  e.preventDefault();
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const next = state.columns[col + step];
    if (next) moveCard(card.id, next.id, cardsIn(next.id).length);
  } else if (pos + step >= 0 && pos + step < cardsIn(card.columnId).length) {
    moveCard(card.id, card.columnId, pos + step);
  }
  focusCard(card.id);
});

/* ---------- top bar ---------- */
for (const [value, name] of Object.entries(LABELS)) {
  $("#fLabel").append(new Option(name, value));
  $("#filter").append(new Option(value ? name : "All labels", value));
}
state.columns.forEach((c) => $("#fColumn").append(new Option(c.title, c.id)));
$("#search").oninput = render;
$("#filter").onchange = render;
$("#clearDone").onclick = () => {
  const n = cardsIn("done").length;
  if (!n || !confirm(`Delete ${n} done card(s)?`)) return;
  state.cards = state.cards.filter((c) => c.columnId !== "done");
  commit();
  announce("Done column cleared.");
};

render();
