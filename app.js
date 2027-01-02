import { books } from "./books.js?v=calanit";

const gallery = document.querySelector("#gallery");
const reader = document.querySelector("#reader");
const title = document.querySelector("#reader-title");
const view = document.querySelector("#page-view");
const status = document.querySelector("#status");
const canvas = document.querySelector("#page");
const counter = document.querySelector("#counter");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const pdfLink = document.querySelector("#pdf-link");

const pdfBase = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
let library;
let active;

function loadPdfLibrary() {
  library ??= import(pdfBase + "pdf.mjs").then(pdfjs => {
    pdfjs.GlobalWorkerOptions.workerSrc = pdfBase + "pdf.worker.mjs";
    return pdfjs;
  }).catch(error => {
    library = undefined;
    throw error;
  });
  return library;
}

for (const [index, book] of books.entries()) {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "cover";
  tile.dataset.book = book.file;
  tile.setAttribute("aria-haspopup", "dialog");
  const image = document.createElement("img");
  image.src = "covers/" + encodeURIComponent(book.file.replace(/\.pdf$/i, ".jpg"));
  image.alt = book.title;
  image.loading = index < 3 ? "eager" : "lazy";
  image.decoding = "async";
  tile.append(image);
  tile.addEventListener("click", () => openBook(book));
  gallery.append(tile);
}

function applyPublishedBookOrder() {
  const order = getComputedStyle(document.documentElement)
    .getPropertyValue("--book-order").trim().replace(/^["']|["']$/g, "").split(/\s+/);
  const tiles = new Map(Array.from(gallery.children, tile => [encodeURIComponent(tile.dataset.book), tile]));
  for (const key of order) {
    if (!tiles.has(key)) continue;
    gallery.append(tiles.get(key));
    tiles.delete(key);
  }
  gallery.append(...tiles.values());
}

window.addEventListener("load", applyPublishedBookOrder, { once: true });

async function openBook(book) {
  const state = { number: 1 };
  active = state;
  const url = "books/" + encodeURIComponent(book.file);
  title.textContent = book.title;
  pdfLink.href = url;
  status.textContent = "טוען את הספר…";
  canvas.hidden = true;
  counter.textContent = "";
  previous.disabled = next.disabled = true;
  reader.showModal();

  try {
    const pdfjs = await loadPdfLibrary();
    if (state !== active) return;
    state.loading = pdfjs.getDocument({ url, isEvalSupported: false });
    state.pdf = await state.loading.promise;
    if (state === active) await renderPage();
  } catch {
    if (state === active) status.textContent = "הספר לא נטען בחלון. אפשר לפתוח את קובץ ה־PDF בקישור למטה.";
  }
}

async function renderPage() {
  const state = active;
  if (!state?.pdf) return;
  const number = state.number;
  const request = Symbol();
  state.request = request;
  state.render?.cancel();
  counter.textContent = number + " מתוך " + state.pdf.numPages;
  previous.disabled = number === 1;
  next.disabled = number === state.pdf.numPages;

  try {
    const page = await state.pdf.getPage(number);
    if (active !== state || request !== state.request) return;
    const size = page.getViewport({ scale: 1 });
    const width = view.clientWidth - 24;
    const height = view.clientHeight - 24;
    const scale = Math.max(.1, Math.min(width / size.width, height / size.height));
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: scale * pixelRatio });
    const buffer = document.createElement("canvas");
    buffer.width = Math.ceil(viewport.width);
    buffer.height = Math.ceil(viewport.height);
    state.render = page.render({ canvasContext: buffer.getContext("2d"), viewport });
    await state.render.promise;
    if (active !== state || request !== state.request) return;

    canvas.width = buffer.width;
    canvas.height = buffer.height;
    canvas.style.width = Math.floor(viewport.width / pixelRatio) + "px";
    canvas.style.height = Math.floor(viewport.height / pixelRatio) + "px";
    canvas.getContext("2d").drawImage(buffer, 0, 0);
    canvas.setAttribute("aria-label", "עמוד " + number);
    canvas.hidden = false;
    status.textContent = "";
  } catch (error) {
    if (error.name !== "RenderingCancelledException" && active === state && request === state.request) {
      canvas.hidden = true;
      status.textContent = "העמוד לא נטען. אפשר לצפות בו בקובץ ה־PDF.";
    }
  }
}

function move(delta) {
  if (!active?.pdf) return;
  const number = active.number + delta;
  if (number < 1 || number > active.pdf.numPages) return;
  active.number = number;
  renderPage();
}

previous.addEventListener("click", () => move(-1));
next.addEventListener("click", () => move(1));
reader.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    move(event.key === "ArrowLeft" ? 1 : -1);
  }
});
reader.addEventListener("click", event => {
  if (event.target === reader) reader.close();
});
reader.addEventListener("close", () => {
  const state = active;
  active = undefined;
  state?.render?.cancel();
  state?.loading?.destroy().catch(() => {});
  canvas.width = canvas.height = 0;
});
window.addEventListener("resize", () => {
  if (reader.open) renderPage();
});
