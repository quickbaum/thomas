'use strict';

const poem    = document.getElementById('poem');
const tooltip = document.getElementById('tooltip');

// ── Tooltip ──────────────────────────────────────────────────────────────────

function showTooltip(e, text) {
  tooltip.textContent = text;
  tooltip.classList.add('visible');
  moveTooltip(e);
}

function moveTooltip(e) {
  const pad = 10;
  let x = e.clientX + pad;
  let y = e.clientY - 32;
  // keep inside viewport
  if (x + tooltip.offsetWidth + pad > window.innerWidth) {
    x = e.clientX - tooltip.offsetWidth - pad;
  }
  if (y < 4) y = e.clientY + pad;
  tooltip.style.left = x + 'px';
  tooltip.style.top  = y + 'px';
}

function hideTooltip() {
  tooltip.classList.remove('visible');
}

document.addEventListener('mousemove', e => {
  if (tooltip.classList.contains('visible')) moveTooltip(e);
});

const bylineImg = document.getElementById('byline-img');
if (bylineImg) {
  bylineImg.addEventListener('mouseenter', e => showTooltip(e, 'Annotated by Bregalad\nlæs ᚛ᚄᚔ᚜\nPage Of Rowans To The Elven King'));
  bylineImg.addEventListener('mouseleave', hideTooltip);
}

const leavesBtn = document.getElementById('leaves-toggle');
if (leavesBtn) {
  leavesBtn.classList.add('on');
  leavesBtn.addEventListener('click', () => {
    const on = window.Leaves.toggle();
    leavesBtn.classList.toggle('on', on);
  });
}

// ── Title sizing ─────────────────────────────────────────────────────────

function fitTitle() {
  const el = document.getElementById('app-title');
  if (!el) return;
  el.style.fontSize = '100px';
  const available = window.innerWidth - 148; // 74px margin × 2
  el.style.fontSize = Math.floor(100 * available / el.scrollWidth) + 'px';
}

document.fonts.ready.then(fitTitle);
window.addEventListener('resize', fitTitle);

// ── Puck dialog ───────────────────────────────────────────────────────────────

let dialogData = null;
dialogData = window.__DIALOG_DATA__;

let puckFixed         = null;
let dialogBox         = null;
let currentPuckDeco   = null;
let currentPuckStanza = null;
let dialogHistory     = [];
let currentDialogNode = null;

// Compute top of the puck within #poem for a given stanza.
// Uses offsetTop (document-space, scroll-independent) rather than getBoundingClientRect.
function puckTopFor(stanza) {
  const ph = currentPuckDeco ? (currentPuckDeco.offsetHeight || 70) : 70;
  return stanza.offsetTop + 6 - ph;
}

function puckDegFor(stanza) {
  return stanza === poem.querySelector('.stanza') ? 0 : 45;
}

function puckRightFor(stanza) {
  return puckDegFor(stanza) === 0 ? 12 : -18;
}

function applyPuckState(puck, stanza) {
  const deg = puckDegFor(stanza);
  puck.style.transform = `rotate(${deg}deg)`;
  puck.style.zIndex    = deg === 0 ? '3' : '1';
  puck.style.right     = puckRightFor(stanza) + 'px';
}

function makePuckDecoration(stanza) {
  if (currentPuckDeco) { currentPuckDeco.remove(); currentPuckDeco = null; }
  const puck = document.createElement('img');
  puck.src = 'puck.png';
  puck.className = 'puck-decoration';
  puck.addEventListener('click', () => activatePuck(puck));
  poem.appendChild(puck);
  currentPuckDeco   = puck;
  currentPuckStanza = stanza;
  puck.style.top = puckTopFor(stanza) + 'px';
  puck.addEventListener('load', () => {
    if (puck === currentPuckDeco) puck.style.top = puckTopFor(stanza) + 'px';
  }, { once: true });
  applyPuckState(puck, stanza);
  return puck;
}

// ── Puck scroll tracking ──────────────────────────────────────────────────────

function bestVisibleStanza() {
  let best = null, bestTop = -Infinity;
  for (const s of document.querySelectorAll('.stanza')) {
    const r = s.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight && r.top > bestTop) {
      bestTop = r.top;
      best = s;
    }
  }
  return best;
}

function flipPuckTo(target) {
  // Record old center (center is rotation-invariant, so FLIP delta is accurate)
  const rOld  = currentPuckDeco.getBoundingClientRect();
  const oldDeg = puckDegFor(currentPuckStanza);
  const newDeg = puckDegFor(target);

  // Snap to new position + new rotation/z-index
  currentPuckStanza = target;
  currentPuckDeco.style.transition = 'none';
  currentPuckDeco.style.top        = puckTopFor(target) + 'px';
  applyPuckState(currentPuckDeco, target);

  // Measure new center, compute delta between old and new centers
  const rNew = currentPuckDeco.getBoundingClientRect();
  const dx = (rOld.left + rOld.width  / 2) - (rNew.left + rNew.width  / 2);
  const dy = (rOld.top  + rOld.height / 2) - (rNew.top  + rNew.height / 2);

  // Snap back to old visual position (using old rotation so it looks right at start)
  currentPuckDeco.style.transform = `translate(${dx}px,${dy}px) rotate(${oldDeg}deg)`;

  // Force reflow, animate to new position + new rotation simultaneously
  currentPuckDeco.getBoundingClientRect();
  currentPuckDeco.style.transition = 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)';
  currentPuckDeco.style.transform  = `rotate(${newDeg}deg)`;
}

function updatePuckPosition() {
  if (puckFixed || !currentPuckDeco) return;
  const target = bestVisibleStanza();
  if (!target || target === currentPuckStanza) return;
  flipPuckTo(target);
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && puckFixed) farewellPuck();
});

let scrollPending = false;
window.addEventListener('scroll', () => {
  if (scrollPending) return;
  scrollPending = true;
  requestAnimationFrame(() => { updatePuckPosition(); scrollPending = false; });
}, { passive: true });

function parseDialogText(text) {
  const frag = document.createDocumentFragment();
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
    const nodeId = m[1].trim().replace(/\s+/g, '-').toLowerCase();
    const label  = m[2] ? m[2].trim() : m[1].trim();
    const span = document.createElement('span');
    span.className = 'puck-dialog-link';
    span.textContent = label;
    span.addEventListener('click', () => showDialogNode(nodeId));
    frag.appendChild(span);
    last = re.lastIndex;
  }
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  return frag;
}

function showDialogNode(nodeId, addToHistory = true) {
  if (!dialogData) return;
  const node = dialogData.nodes[nodeId];
  if (!node) return;

  if (addToHistory && currentDialogNode && currentDialogNode !== nodeId) {
    dialogHistory.push(currentDialogNode);
  }
  if (nodeId === dialogData.root) dialogHistory = [];
  currentDialogNode = nodeId;

  if (!dialogBox) {
    dialogBox = document.createElement('div');
    dialogBox.id = 'puck-dialog';
    document.body.appendChild(dialogBox);
  }

  dialogBox.innerHTML = '';

  if (dialogHistory.length > 0) {
    const backBtn = document.createElement('div');
    backBtn.className = 'puck-dialog-back';
    backBtn.textContent = '← back';
    backBtn.addEventListener('click', () => {
      showDialogNode(dialogHistory.pop(), false);
    });
    dialogBox.appendChild(backBtn);
  }

  const textEl = document.createElement('div');
  textEl.className = 'puck-dialog-text';
  textEl.appendChild(parseDialogText(node.text));
  dialogBox.appendChild(textEl);

  const choices = [...(node.choices || [])];
  const hasRoot = choices.some(c => c.next === dialogData.root);
  const hasExit = choices.some(c => c.next === null);
  if (!hasRoot && nodeId !== dialogData.root)
    choices.push({ label: 'Ask about something else.', next: dialogData.root });
  if (!hasExit)
    choices.push({ label: 'Farewell, good fellow!', next: null });

  const choicesEl = document.createElement('div');
  choicesEl.className = 'puck-dialog-choices';
  for (const choice of choices) {
    const btn = document.createElement('div');
    btn.className = 'puck-dialog-choice';
    btn.textContent = choice.label;
    btn.addEventListener('click', () => {
      if (choice.next === null) {
        farewellPuck();
      } else {
        showDialogNode(choice.next);
      }
    });
    choicesEl.appendChild(btn);
  }
  dialogBox.appendChild(choicesEl);

  requestAnimationFrame(() => dialogBox.classList.add('visible'));
}

function farewellPuck() {
  if (dialogBox) dialogBox.classList.remove('visible');
  if (!puckFixed) return;

  const target = bestVisibleStanza();

  if (!target) {
    puckFixed.style.transition = 'opacity 0.3s';
    puckFixed.style.opacity = '0';
    setTimeout(() => { puckFixed && puckFixed.remove(); puckFixed = null; }, 350);
    return;
  }

  const sr  = target.getBoundingClientRect();
  const pr  = poem.getBoundingClientRect();
  const tw  = 70;  // small puck width
  const cw  = 120; // current puck width

  // right: R → puck right edge = poem.right - R
  const targetCX = pr.right - puckRightFor(target) - tw / 2;
  const targetCY = sr.top + 6 - tw / 2;

  const currentCX = window.innerWidth  - 24 - cw / 2;
  const currentCY = window.innerHeight - 24 - cw / 2;

  puckFixed.style.transition = 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
  puckFixed.style.transform  = `translate(${targetCX - currentCX}px, ${targetCY - currentCY}px) scale(${tw / cw})`;

  setTimeout(() => {
    if (!puckFixed) return;
    puckFixed.remove();
    puckFixed = null;

    const newPuck = makePuckDecoration(target);
    const deg = puckDegFor(target);
    newPuck.style.transform = `translateY(-30px) scale(0.8) rotate(${deg}deg)`;
    newPuck.getBoundingClientRect();
    newPuck.style.transition = 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)';
    newPuck.style.transform  = `rotate(${deg}deg)`;
  }, 530);
}

function activatePuck(puckEl) {
  if (puckFixed) {
    farewellPuck();
    return;
  }

  const rect   = puckEl.getBoundingClientRect();
  const startCX = rect.left + rect.width / 2;
  const startCY = rect.top  + rect.height / 2;

  puckFixed     = document.createElement('img');
  puckFixed.src = 'puck.png';
  puckFixed.id  = 'puck-fixed';
  document.body.appendChild(puckFixed);

  // Target: fixed at bottom-right, 120px wide
  const tw = 120, tr = 24, tb = 24;
  const targetCX = window.innerWidth  - tr - tw / 2;
  const targetCY = window.innerHeight - tb - tw / 2;
  const dx = startCX - targetCX;
  const dy = startCY - targetCY;
  const sc = rect.width / tw;

  puckFixed.style.transition = 'none';
  puckFixed.style.transform  = `translate(${dx}px, ${dy}px) scale(${sc})`;

  // Force reflow, then fly to corner
  puckFixed.getBoundingClientRect();
  puckFixed.style.transition = 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
  puckFixed.style.transform  = 'translate(0,0) scale(1)';

  puckEl.classList.add('hidden');

  puckFixed.addEventListener('click', farewellPuck);

  // Open dialog after the jump lands
  setTimeout(() => {
    dialogHistory = [];
    currentDialogNode = null;
    showDialogNode(dialogData ? dialogData.root : 'greeting');
  }, 450);
}

// ── Word rendering ────────────────────────────────────────────────────────────

function buildWordLookup(words) {
  // Map lowercased word key → translation string
  const map = {};
  for (const obj of words) {
    const key = Object.keys(obj)[0];
    map[key.toLowerCase()] = obj[key].translation;
  }
  return map;
}

// Wrap each token in the original text with a hoverable span if it has
// a non-trivial translation. Preserves punctuation around words.
function renderOriginal(originalText, wordLookup) {
  const container = document.createElement('span');

  // Split on whitespace, keeping the spaces as separate tokens
  const parts = originalText.split(/(\s+)/);

  for (const part of parts) {
    if (/^\s*$/.test(part)) {
      container.appendChild(document.createTextNode(part));
      continue;
    }

    // Pull off leading and trailing non-alpha punctuation
    const m = part.match(/^([^A-Za-z\[]*)([A-Za-z\-']+[A-Za-z\-'[\]]*)([^A-Za-z]*)$/);
    if (!m) {
      container.appendChild(document.createTextNode(part));
      continue;
    }

    const [, pre, word, post] = m;

    if (pre) container.appendChild(document.createTextNode(pre));

    const tr = wordLookup[word.toLowerCase()];
    const hasGloss = tr && tr.trim() && tr.toLowerCase() !== word.toLowerCase();

    if (hasGloss) {
      const span = document.createElement('span');
      span.className = 'word';
      span.textContent = word;
      span.addEventListener('mouseenter', e => showTooltip(e, tr));
      span.addEventListener('mouseleave', hideTooltip);
      container.appendChild(span);
    } else {
      container.appendChild(document.createTextNode(word));
    }

    if (post) container.appendChild(document.createTextNode(post));
  }

  return container;
}

// ── Stanza rendering ──────────────────────────────────────────────────────────

function renderStanza(stanza) {
  const div = document.createElement('div');
  div.className = 'stanza';

  // Number label
  const numEl = document.createElement('div');
  numEl.className = 'stanza-num';
  numEl.textContent = String(stanza.number).replace(/\s*\(.*$/, '');
  div.appendChild(numEl);

  // Stanza-level note (e.g. missing stanza, incomplete)
  if (stanza.note) {
    const noteEl = document.createElement('div');
    noteEl.className = 'stanza-note';
    noteEl.textContent = stanza.note;
    div.appendChild(noteEl);
  }

  // Lines
  for (const line of (stanza.lines || [])) {
    const lookup = buildWordLookup(line.words || []);

    const pair = document.createElement('div');
    pair.className = 'line-pair';

    // Original (left)
    const origEl = document.createElement('div');
    origEl.className = 'line-original';
    origEl.appendChild(renderOriginal(line.original, lookup));
    pair.appendChild(origEl);

    // Translation (right)
    const trEl = document.createElement('div');
    trEl.className = 'line-translation';
    trEl.textContent = line.translation || '';
    pair.appendChild(trEl);

    // Explanation — third column, always present to hold the grid slot
    const expEl = document.createElement('div');
    expEl.className = 'line-explanation';
    if (line.explanation && line.explanation.trim()) {
      expEl.textContent = line.explanation;
    }
    pair.appendChild(expEl);

    div.appendChild(pair);
  }

  return div;
}

// ── Main ──────────────────────────────────────────────────────────────────────

Promise.resolve(window.__POEM_DATA__)
  .then(data => {
    let currentFit = null;

    for (const stanza of data.stanzas) {
      const fit = stanza.fit || 'I';

      if (fit !== currentFit) {
        currentFit = fit;
        const heading = document.createElement('div');
        heading.className = 'fit-heading';
        heading.textContent = `Fit ${fit}`;
        poem.appendChild(heading);
      }

      poem.appendChild(renderStanza(stanza));
    }

    const firstStanza = poem.querySelector('.stanza');
    if (firstStanza) makePuckDecoration(firstStanza);

    // After layout settles, mark overflowing explanations as clickable
    requestAnimationFrame(() => requestAnimationFrame(() => {
      for (const expEl of document.querySelectorAll('.line-explanation')) {
        if (expEl.scrollHeight > expEl.clientHeight + 2) {
          expEl.classList.add('has-overflow');
          const pair = expEl.closest('.line-pair');
          expEl.addEventListener('click', () => pair.classList.toggle('expanded'));
        }
      }
    }));
  })
  .catch(err => {
    poem.innerHTML = `<p style="color:#a44;padding:32px">Failed to load data: ${err}</p>`;
  });
