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
let mermaidModule;
let renderCounter = 0;

function themeName() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'default' : 'dark';
}

function loadScriptOnce(src, globalName) {
  if (window[globalName]) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-docs-dependency="${globalName}"]`);
    const script = existing || document.createElement('script');
    if (!existing) {
      script.src = src;
      script.async = true;
      script.dataset.docsDependency = globalName;
      document.head.append(script);
    }
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error(`Unable to load ${globalName}.`)), { once: true });
  });
}

async function loadDiagramLibraries() {
  // Heavy diagram dependencies are requested only on pages that actually contain diagrams.
  const [module] = await Promise.all([
    mermaidModule || (mermaidModule = import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs')),
    loadScriptOnce('https://cdn.jsdelivr.net/npm/svg-pan-zoom@3.6.1/dist/svg-pan-zoom.min.js', 'svgPanZoom')
  ]);
  return module.default || module;
}

function initializeMermaid(mermaid) {
  const light = themeName() === 'default';
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: light ? 'default' : 'dark',
    fontFamily: 'Inter, system-ui, sans-serif',
    // Keep Mermaid's native sizing behavior. Do not force 100% width/height or disable max-width.
    flowchart: { useMaxWidth: true, htmlLabels: true },
    sequence: { useMaxWidth: true },
    gantt: { useMaxWidth: true },
    journey: { useMaxWidth: true },
    mindmap: { useMaxWidth: true }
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

  addButton('＋', 'Zoom in', () => entry.pan?.zoomIn());
  addButton('－', 'Zoom out', () => entry.pan?.zoomOut());
  entry.moveButton = addButton('Move: On', 'Toggle diagram move / pan mode', () => {
    entry.moveEnabled = !entry.moveEnabled;
    if (entry.moveEnabled) entry.pan?.enablePan();
    else entry.pan?.disablePan();
    entry.moveButton.textContent = entry.moveEnabled ? 'Move: On' : 'Move: Off';
    entry.moveButton.setAttribute('aria-pressed', String(entry.moveEnabled));
  }, 'mermaid-move-toggle');
  entry.moveButton.setAttribute('aria-pressed', 'true');
  addButton('Fit', 'Fit diagram to view', () => {
    if (!entry.pan) return;
    entry.pan.resize();
    entry.pan.fit();
    entry.pan.center();
  });
  addButton('↺', 'Reset zoom and position', () => {
    if (!entry.pan) return;
    entry.pan.resetZoom();
    entry.pan.fit();
    entry.pan.center();
  });
  wrapper.append(toolbar);
}

function makePanZoom(entry, svg) {
  if (!window.svgPanZoom || !svg) return;
  entry.pan?.destroy();
  entry.pan = window.svgPanZoom(svg, {
    zoomEnabled: true,
    panEnabled: entry.moveEnabled,
    controlIconsEnabled: false,
    fit: true,
    center: true,
    contain: true,
    minZoom: 0.25,
    maxZoom: 12,
    zoomScaleSensitivity: 0.25,
    dblClickZoomEnabled: true,
    mouseWheelZoomEnabled: true
  });
  // Let the browser finish the layout before measuring the SVG viewport.
  requestAnimationFrame(() => {
    if (!entry.pan) return;
    entry.pan.resize();
    entry.pan.fit();
    entry.pan.center();
  });
}

async function renderDiagrams() {
  if (!diagramEntries.length) return;
  try {
    const mermaid = await loadDiagramLibraries();
    initializeMermaid(mermaid);

    for (const entry of diagramEntries) {
      entry.pan?.destroy();
      entry.pan = null;
      entry.canvas.replaceChildren();
      const graph = document.createElement('div');
      graph.className = 'mermaid';
      graph.textContent = entry.source;
      entry.canvas.append(graph);
    }

    await mermaid.run({ querySelector: '.mermaid-wrap .mermaid' });

    diagramEntries.forEach((entry) => {
      const svg = entry.canvas.querySelector('svg');
      if (svg) makePanZoom(entry, svg);
    });
  } catch (error) {
    console.error('Mermaid rendering failed:', error);
    diagramEntries.forEach((entry) => {
      const fallback = document.createElement('pre');
      fallback.className = 'mermaid-error';
      fallback.textContent = `Unable to render this Mermaid diagram.\n\n${error.message}\n\n${entry.source}`;
      entry.canvas.replaceChildren(fallback);
    });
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
      pan: null,
      moveEnabled: true,
      moveButton: null
    };
    entry.canvas.className = 'mermaid-canvas';
    entry.canvas.setAttribute('aria-label', 'Rendered diagram; use toolbar controls to zoom and move');
    createToolbar(wrapper, entry);
    wrapper.append(entry.canvas);
    code.parentElement.replaceWith(wrapper);
    diagramEntries.push(entry);
  });
}

prepareDiagrams();
renderDiagrams();
document.addEventListener('docs:themechange', () => renderDiagrams());

// Re-fit only when the available width changes; never rewrite SVG dimensions.
if ('ResizeObserver' in window && diagramEntries.length) {
  let resizeFrame = 0;
  const resizeObserver = new ResizeObserver((entries) => {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      entries.forEach(({ target }) => {
        const entry = diagramEntries.find((item) => item.wrapper === target);
        if (!entry?.pan) return;
        entry.pan.resize();
        entry.pan.fit();
        entry.pan.center();
      });
    });
  });
  diagramEntries.forEach(({ wrapper }) => resizeObserver.observe(wrapper));
}
