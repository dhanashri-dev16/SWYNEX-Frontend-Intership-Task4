// Reusable components
export function Button(text, onClick, className = "") {
  const b = document.createElement("button");
  b.textContent = text;
  b.className = className;
  b.addEventListener("click", onClick);
  return b;
}

export function Card(...children) {
  const d = document.createElement("div");
  d.className = "card";
  d.append(...children);
  return d;
}

export function Text(text, tag = "p") {
  const e = document.createElement(tag);
  e.textContent = text;
  return e;
}
