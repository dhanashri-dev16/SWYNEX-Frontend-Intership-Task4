import { Button, Card, Text } from "./components.js";

const app = document.getElementById("app");
const GROUPS = {
  PCM: ["Physics", "Chemistry", "Mathematics"],
  PCB: ["Physics", "Chemistry", "Biology"],
};
let bank = {};
let timer;

const show = (...nodes) => {
  app.replaceChildren(...nodes);
  if (app.getBoundingClientRect().top < 0) app.scrollIntoView();
};
const marks = subject => (subject === "Mathematics" ? 2 : 1);
const shuffle = list => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Saving data in the browser
function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage blocked */ }
}

// Dark mode
const themeButton = document.getElementById("theme");
function setTheme(dark) {
  document.body.classList.toggle("dark", dark);
  themeButton.textContent = dark ? "Light mode" : "Dark mode";
  save("theme", dark ? "dark" : "light");
}
themeButton.addEventListener("click", () => setTheme(!document.body.classList.contains("dark")));
setTheme(read("theme") === "dark");

async function loadQuestions() {
  show(Text("Loading questions..."));
  try {
    const res = await fetch("questions.json");
    if (!res.ok) throw new Error(res.status);
    bank = await res.json();
    home();
  } catch {
    show(Card(Text("Could not load questions. Check your internet."),
      Button("Try again", loadQuestions, "primary")));
  }
}

function home() {
  clearInterval(timer);
  const total = Object.values(bank).reduce((n, list) => n + list.length, 0);
  show(Card(Text("Choose your group", "h2"),
    Text(`${total} practice questions. Practice by subject or take a timed mock test.`),
    ...Object.keys(GROUPS).map(g => Button(g, () => menu(g), "primary"))));
}

function menu(group) {
  clearInterval(timer);
  const practice = GROUPS[group].map(s => {
    const best = read(`best-${s}`);
    return Button(best ? `${s} (best: ${best}%)` : s, () => startPractice(group, s));
  });
  show(
    Card(Text(`${group}: practice by subject`, "h2"), ...practice),
    Card(Text("Chapter-wise practice", "h2"),
      Button("Choose a chapter", () => chapters(group), "primary")),
    Card(Text("Mock test", "h2"),
      Text("All subjects, with a timer. Answers are shown after you submit."),
      Button("Start mock test", () => startTest(group), "primary")),
    Button("Back", home));
}

const prepare = subject => shuffle(bank[subject] ?? []).map(q => ({ ...q, subject }));

function chapters(group) {
  const cards = GROUPS[group].map(subject => {
    const names = [...new Set((bank[subject] ?? []).map(q => q.chapter))];
    return Card(Text(subject, "h2"),
      ...names.map(name => Button(name, () => startPractice(group, subject, name))));
  });
  show(...cards, Button("Back", () => menu(group)));
}

function startPractice(group, subject, chapter) {
  const list = prepare(subject).filter(q => !chapter || q.chapter === chapter);
  if (!list.length) {
    return show(Card(Text("No questions added yet."), Button("Home", home, "primary")));
  }
  run({ group, subject, chapter, list, chosen: [], index: 0, test: false });
}

function startTest(group) {
  const list = GROUPS[group].flatMap(prepare);
  // about 1 minute per 1-mark question, 2 minutes per 2-mark question
  const seconds = list.reduce((n, q) => n + marks(q.subject) * 60, 0);
  const state = { group, list, chosen: [], index: 0, test: true, end: Date.now() + seconds * 1000 };
  clearInterval(timer);
  timer = setInterval(() => {
    if (Date.now() >= state.end) return result(state);
    const clock = document.getElementById("clock");
    if (clock) clock.textContent = timeLeft(state);
  }, 500);
  run(state);
}

function timeLeft(state) {
  const s = Math.max(0, Math.ceil((state.end - Date.now()) / 1000));
  return `Time left ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function run(state) {
  const { list, index, chosen, test } = state;
  const q = list[index];
  const go = i => { state.index = i; run(state); };
  const last = index === list.length - 1;

  const bar = document.createElement("progress");
  bar.max = list.length;
  bar.value = index + 1;

  const feedback = document.createElement("div");
  const options = q.options.map((option, i) => Button(option, () => {
    chosen[index] = i;
    if (test) return run(state);
    answered();
  }, test && chosen[index] === i ? "selected" : ""));

  function answered() {
    const right = chosen[index] === q.answer;
    options.forEach(b => (b.disabled = true));
    options[q.answer].classList.add("correct");
    if (!right) options[chosen[index]].classList.add("wrong");
    feedback.append(
      Text(`${right ? "Correct!" : "Not correct."} ${q.explanation}`),
      Button("Learn more about this topic", e => learnMore(q.topic, e.target)),
      Button(last ? "See result" : "Next", () => (last ? result(state) : go(index + 1)), "primary"));
  }
  if (!test && chosen[index] !== undefined) answered();

  const head = [Text(`${q.subject}: question ${index + 1} of ${list.length} (${marks(q.subject)} mark)`), bar];
  if (test) {
    const clock = Text(timeLeft(state), "strong");
    clock.id = "clock";
    head.unshift(clock);
  }
  const card = Card(...head, Text(q.question, "h2"), ...options, feedback);
  const nodes = [card];

  if (test) {
    const palette = document.createElement("div");
    palette.className = "palette";
    list.forEach((_, i) => {
      const done = chosen[i] !== undefined ? "done" : "";
      palette.append(Button(i + 1, () => go(i), `${done} ${i === index ? "current" : ""}`));
    });
    if (index > 0) card.append(Button("Previous", () => go(index - 1)));
    if (!last) card.append(Button("Next", () => go(index + 1), "primary"));
    nodes.push(Card(Text("Questions (blue = answered)"), palette,
      Button("Submit test", () => {
        const left = list.length - chosen.filter(c => c !== undefined).length;
        if (confirm(`Submit test? Unanswered: ${left}`)) result(state);
      }, "primary")));
  }
  show(...nodes, Button("Quit", () => menu(state.group)));
}

// API integration: Wikipedia summary
async function learnMore(topic, button) {
  button.disabled = true;
  const info = Text("Loading...");
  button.after(info);
  try {
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`);
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    info.textContent = `${data.extract} (Source: Wikipedia)`;
  } catch {
    info.textContent = "Could not load information. Please try again.";
    button.disabled = false;
    button.addEventListener("click", () => info.remove(), { once: true });
  }
}

function result(state) {
  clearInterval(timer);
  const { list, chosen, group, subject, chapter, test } = state;
  const key = chapter ? `best-${subject}-${chapter}` : `best-${subject}`;
  let score = 0, total = 0;
  const bySubject = {};
  list.forEach((q, i) => {
    const s = (bySubject[q.subject] ??= { score: 0, total: 0 });
    const m = marks(q.subject);
    total += m;
    s.total += m;
    if (chosen[i] === q.answer) { score += m; s.score += m; }
  });
  const percent = Math.round((score / total) * 100);
  if (!test && percent >= Number(read(key) ?? 0)) save(key, percent);

  const review = list.map((q, i) => Card(
    Text(`${i + 1}. ${q.question}`, "strong"),
    Text(`Your answer: ${chosen[i] === undefined ? "Not answered" : q.options[chosen[i]]}`),
    Text(`Correct answer: ${q.options[q.answer]}`),
    Text(q.explanation)));
  review.forEach((card, i) => card.classList.add(chosen[i] === list[i].answer ? "right" : "missed"));

  show(
    Card(Text("Your result", "h2"),
      Text(`${score} / ${total} marks (${percent}%)`, "h2"),
      ...Object.entries(bySubject).map(([name, s]) => Text(`${name}: ${s.score} / ${s.total}`)),
      Text(percent >= 75 ? "Great work!" : percent >= 40 ? "Good try. Revise the missed questions." : "Keep practising."),
      Button("Try again", () => (test ? startTest(group) : startPractice(group, subject, chapter)), "primary"),
      Button("Choose another", () => menu(group))),
    Text("Review answers", "h2"),
    ...review);
}

loadQuestions();
