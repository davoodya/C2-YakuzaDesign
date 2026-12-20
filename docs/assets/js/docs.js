'use strict';

const article = document.getElementById('article');
const toc = document.getElementById('toc');
const slugify = (value) => value.toLowerCase().trim().replace(/[`'"“”]/g, '').replace(/[^\p{L}\p{N}\-_ ]/gu, '').replace(/\s+/g, '-');

// Build the page-local table of contents.
if (article && toc) {
  const headings = [...article.querySelectorAll('h2, h3, h4')];
  if (headings.length) {
    const title = document.createElement('div');
    title.className = 'toc-title';
    title.textContent = 'On this page';
    toc.append(title);
    const used = new Map();
    headings.forEach((heading) => {
      if (!heading.id) {
        const base = slugify(heading.textContent) || 'section';
        const count = (used.get(base) || 0) + 1;
        used.set(base, count);
        heading.id = count > 1 ? `${base}-${count}` : base;
      }
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent;
      link.className = `toc-${heading.tagName.toLowerCase()}`;
      toc.append(link);
    });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            toc.querySelectorAll('a').forEach((link) => link.classList.toggle('current', link.hash === `#${entry.target.id}`));
          }
        });
      }, { rootMargin: '-15% 0px -75% 0px' });
      headings.forEach((heading) => observer.observe(heading));
    }
  } else {
    toc.hidden = true;
  }
}

const diagramEntries = [];
let mermaidModulePromise;
let renderSequence = 0;

function isLightTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light';
}

async function loadMermaid() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = import('https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.esm.min.mjs')
      .then((module) => module.default || module)
      .catch((error) => {
        mermaidModulePromise = null;
        throw error;
      });
  }
  return mermaidModulePromise;
}

function mermaidThemeConfig() {
  const common = { fontFamily: 'Inter, Arial, sans-serif', fontSize: '14px' };
  if (isLightTheme()) {
    return {
      theme: 'base',
      themeVariables: {
        ...common,
        background: '#ffffff', primaryColor: '#eaf2ff', primaryTextColor: '#17283e', primaryBorderColor: '#3569a8',
        secondaryColor: '#e8f6ef', secondaryTextColor: '#173b2a', secondaryBorderColor: '#39805b',
        tertiaryColor: '#f5edff', tertiaryTextColor: '#38234f', tertiaryBorderColor: '#8060a5',
        lineColor: '#52657d', textColor: '#253246', mainBkg: '#ffffff', secondBkg: '#f2f6fb', tertiaryBkg: '#f7f1ff',
        nodeBorder: '#3569a8', nodeTextColor: '#17283e', clusterBkg: '#f3f6fa', clusterBorder: '#aebdce',
        edgeLabelBackground: '#ffffff', actorBkg: '#eaf2ff', actorBorder: '#3569a8', actorTextColor: '#17283e',
        actorLineColor: '#52657d', signalColor: '#34495e', signalTextColor: '#17283e', labelBoxBkgColor: '#ffffff',
        labelBoxBorderColor: '#aebdce', loopTextColor: '#26374b', noteBkgColor: '#fff8db', noteTextColor: '#493b12',
        noteBorderColor: '#c8a84b', activationBkgColor: '#dce9f8', activationBorderColor: '#3569a8'
      }
    };
  }
  return {
    theme: 'base',
    themeVariables: {
      ...common, darkMode: true,
      background: '#20252c', primaryColor: '#293b52', primaryTextColor: '#f2f6fc', primaryBorderColor: '#83a9d8',
      secondaryColor: '#263f36', secondaryTextColor: '#e7f6ec', secondaryBorderColor: '#76b895',
      tertiaryColor: '#3d304f', tertiaryTextColor: '#f4eaff', tertiaryBorderColor: '#b59ad8',
      lineColor: '#b7c8dd', textColor: '#e5eaf1', mainBkg: '#252d37', secondBkg: '#2b3541', tertiaryBkg: '#393047',
      nodeBorder: '#83a9d8', nodeTextColor: '#f2f6fc', clusterBkg: '#252d37', clusterBorder: '#64748b',
      edgeLabelBackground: '#20252c', actorBkg: '#293b52', actorBorder: '#83a9d8', actorTextColor: '#f2f6fc',
      actorLineColor: '#b7c8dd', signalColor: '#d1dceb', signalTextColor: '#f2f6fc', labelBoxBkgColor: '#252d37',
      labelBoxBorderColor: '#64748b', loopTextColor: '#e5eaf1', noteBkgColor: '#4b4229', noteTextColor: '#fff4cf',
      noteBorderColor: '#c5a75a', activationBkgColor: '#34465d', activationBorderColor: '#83a9d8'
    }
  };
}

function initializeMermaid(mermaid) {
  const theme = mermaidThemeConfig();
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: theme.theme,
    themeVariables: theme.themeVariables,
    fontFamily: 'Inter, Arial, sans-serif',
    // Responsive width is handled by Mermaid itself. Keep the SVG's viewBox intact
    // so the diagram remains measurable and can be panned/zoomed independently.
    flowchart: { useMaxWidth: true, htmlLabels: true },
    sequence: { useMaxWidth: true },
    gantt: { useMaxWidth: true },
    journey: { useMaxWidth: true },
    mindmap: { useMaxWidth: true },
    class: { useMaxWidth: true },
    state: { useMaxWidth: true },
    er: { useMaxWidth: true }
  });
}

function createToolbar(wrapper, entry) {
  const toolbar = document.createElement('div');
  toolbar.className = 'mermaid-toolbar';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Diagram controls');

  const addButton = (label, title, action, className = '') => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    if (className) button.className = className;
    button.addEventListener('click', action);
    toolbar.append(button);
    return button;
  };

  addButton('＋', 'Zoom in', () => zoomDiagram(entry, 0.8));
  addButton('－', 'Zoom out', () => zoomDiagram(entry, 1.25));
  entry.moveButton = addButton('Move: On', 'Toggle diagram move / pan mode', () => {
    entry.moveEnabled = !entry.moveEnabled;
    entry.moveButton.textContent = entry.moveEnabled ? 'Move: On' : 'Move: Off';
    entry.moveButton.setAttribute('aria-pressed', String(entry.moveEnabled));
    entry.svg?.classList.toggle('pan-enabled', entry.moveEnabled);
  }, 'mermaid-move-toggle');
  entry.moveButton.setAttribute('aria-pressed', 'true');
  addButton('Fit', 'Fit diagram to view', () => resetDiagramView(entry));
  addButton('↺', 'Reset zoom and position', () => resetDiagramView(entry));
  wrapper.append(toolbar);
}

function getCurrentViewBox(entry) {
  return entry.svg?.viewBox?.baseVal;
}

function setViewBox(entry, viewBox) {
  if (!entry.svg || !viewBox) return;
  entry.svg.setAttribute('viewBox', `${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`);
}

function resetDiagramView(entry) {
  if (!entry.svg || !entry.initialViewBox) return;
  setViewBox(entry, { ...entry.initialViewBox });
}

// Zoom changes the SVG viewBox, not the SVG element's CSS dimensions. This avoids
// the sizing/transform conflicts that can make an otherwise rendered graph disappear.
function zoomDiagram(entry, factor, clientX = null, clientY = null) {
  const current = getCurrentViewBox(entry);
  if (!current || !entry.initialViewBox) return;
  const initial = entry.initialViewBox;
  const minWidth = initial.width / 12;
  const maxWidth = initial.width * 8;
  const nextWidth = Math.min(maxWidth, Math.max(minWidth, current.width * factor));
  const actualFactor = nextWidth / current.width;
  let anchorX = current.x + current.width / 2;
  let anchorY = current.y + current.height / 2;

  if (clientX !== null && clientY !== null) {
    const rect = entry.svg.getBoundingClientRect();
    if (rect.width && rect.height) {
      anchorX = current.x + ((clientX - rect.left) / rect.width) * current.width;
      anchorY = current.y + ((clientY - rect.top) / rect.height) * current.height;
    }
  }

  const width = nextWidth;
  const height = current.height * actualFactor;
  setViewBox(entry, {
    x: anchorX - (anchorX - current.x) * actualFactor,
    y: anchorY - (anchorY - current.y) * actualFactor,
    width,
    height
  });
}

function enableNativeDiagramControls(entry) {
  const svg = entry.svg;
  if (!svg || !entry.initialViewBox) return;

  svg.classList.toggle('pan-enabled', entry.moveEnabled);
  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoomDiagram(entry, event.deltaY < 0 ? 0.9 : 1.1, event.clientX, event.clientY);
  }, { passive: false });

  let drag = null;
  svg.addEventListener('pointerdown', (event) => {
    if (!entry.moveEnabled || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY };
    svg.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener('pointermove', (event) => {
    if (!drag || !entry.moveEnabled) return;
    const current = getCurrentViewBox(entry);
    const rect = svg.getBoundingClientRect();
    if (!current || !rect.width || !rect.height) return;
    const dx = (event.clientX - drag.x) * current.width / rect.width;
    const dy = (event.clientY - drag.y) * current.height / rect.height;
    setViewBox(entry, { x: current.x - dx, y: current.y - dy, width: current.width, height: current.height });
    drag = { x: event.clientX, y: event.clientY };
  });
  const endDrag = () => { drag = null; };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('lostpointercapture', endDrag);
}

function showDiagramError(entry, error) {
  const fallback = document.createElement('pre');
  fallback.className = 'mermaid-error';
  fallback.textContent = `Unable to render this Mermaid diagram.\n\n${error?.message || String(error)}\n\n${entry.source}`;
  entry.canvas.replaceChildren(fallback);
  entry.svg = null;
}

async function renderDiagrams() {
  if (!diagramEntries.length) return;
  const sequence = ++renderSequence;
  try {
    const mermaid = await loadMermaid();
    if (sequence !== renderSequence) return;
    initializeMermaid(mermaid);

    for (const entry of diagramEntries) {
      if (sequence !== renderSequence) return;
      entry.svg = null;
      entry.initialViewBox = null;
      entry.graph.replaceChildren();
      entry.graph.removeAttribute('data-processed');
      entry.graph.textContent = entry.source;

      try {
        // mermaid.run is Mermaid's documented integration path for rendering DOM nodes.
        // Rendering one node at a time isolates a malformed diagram from its siblings.
        await mermaid.run({ nodes: [entry.graph], suppressErrors: true });
        if (sequence !== renderSequence) return;
        const svg = entry.graph.querySelector('svg');
        const viewBox = svg?.viewBox?.baseVal;
        if (!svg || !viewBox || !(viewBox.width > 0) || !(viewBox.height > 0)) {
          throw new Error('Mermaid did not produce a measurable SVG viewBox.');
        }
        entry.svg = svg;
        entry.initialViewBox = { x: viewBox.x, y: viewBox.y, width: viewBox.width, height: viewBox.height };
        svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'Rendered Mermaid diagram');
        enableNativeDiagramControls(entry);
      } catch (error) {
        console.error('Mermaid diagram failed:', error);
        showDiagramError(entry, error);
      }
    }
  } catch (error) {
    console.error('Mermaid library could not be loaded:', error);
    diagramEntries.forEach((entry) => showDiagramError(entry, error));
  }
}

function prepareDiagrams() {
  const blocks = [...document.querySelectorAll('pre > code.language-mermaid, pre > code.lang-mermaid')];
  blocks.forEach((code) => {
    const wrapper = document.createElement('section');
    wrapper.className = 'mermaid-wrap';
    wrapper.setAttribute('aria-label', 'Mermaid diagram');
    const entry = {
      source: code.textContent.trim(),
      wrapper,
      canvas: document.createElement('div'),
      graph: document.createElement('div'),
      svg: null,
      initialViewBox: null,
      moveEnabled: true,
      moveButton: null
    };
    entry.canvas.className = 'mermaid-canvas';
    entry.canvas.setAttribute('aria-label', 'Rendered diagram; use toolbar controls to zoom and move');
    entry.graph.className = 'mermaid';
    createToolbar(wrapper, entry);
    entry.canvas.append(entry.graph);
    wrapper.append(entry.canvas);
    code.parentElement.replaceWith(wrapper);
    diagramEntries.push(entry);
  });
}

prepareDiagrams();
renderDiagrams();
document.addEventListener('docs:themechange', () => renderDiagrams());
