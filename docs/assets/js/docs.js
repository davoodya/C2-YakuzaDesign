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
let renderCounter = 0;

function isLightTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light';
}

function loadScriptOnce(src, globalName) {
  if (window[globalName]) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector(`script[data-docs-dependency="${globalName}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.docsDependency = globalName;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Unable to load ${globalName}.`));
      document.head.append(script);
      return;
    }
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error(`Unable to load ${globalName}.`)), { once: true });
  });
}

async function loadDiagramLibraries() {
  if (!mermaidModulePromise) {
    mermaidModulePromise = Promise.all([
      import('https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.esm.min.mjs'),
      loadScriptOnce('https://cdn.jsdelivr.net/npm/svg-pan-zoom@3.6.1/dist/svg-pan-zoom.min.js', 'svgPanZoom')
    ]).then(([module]) => module.default || module).catch((error) => {
      mermaidModulePromise = null;
      throw error;
    });
  }
  return mermaidModulePromise;
}

function mermaidThemeConfig() {
  const common = {
    fontFamily: 'Inter, Arial, sans-serif',
    fontSize: '14px'
  };

  if (isLightTheme()) {
    return {
      theme: 'base',
      themeVariables: {
        ...common,
        background: '#ffffff',
        primaryColor: '#eaf2ff',
        primaryTextColor: '#17283e',
        primaryBorderColor: '#3569a8',
        secondaryColor: '#e8f6ef',
        secondaryTextColor: '#173b2a',
        secondaryBorderColor: '#39805b',
        tertiaryColor: '#f5edff',
        tertiaryTextColor: '#38234f',
        tertiaryBorderColor: '#8060a5',
        lineColor: '#52657d',
        textColor: '#253246',
        mainBkg: '#ffffff',
        secondBkg: '#f2f6fb',
        tertiaryBkg: '#f7f1ff',
        nodeBorder: '#3569a8',
        nodeTextColor: '#17283e',
        clusterBkg: '#f3f6fa',
        clusterBorder: '#aebdce',
        edgeLabelBackground: '#ffffff',
        actorBkg: '#eaf2ff',
        actorBorder: '#3569a8',
        actorTextColor: '#17283e',
        actorLineColor: '#52657d',
        signalColor: '#34495e',
        signalTextColor: '#17283e',
        labelBoxBkgColor: '#ffffff',
        labelBoxBorderColor: '#aebdce',
        loopTextColor: '#26374b',
        noteBkgColor: '#fff8db',
        noteTextColor: '#493b12',
        noteBorderColor: '#c8a84b',
        activationBkgColor: '#dce9f8',
        activationBorderColor: '#3569a8'
      }
    };
  }

  return {
    theme: 'base',
    themeVariables: {
      ...common,
      darkMode: true,
      background: '#20252c',
      primaryColor: '#293b52',
      primaryTextColor: '#f2f6fc',
      primaryBorderColor: '#83a9d8',
      secondaryColor: '#263f36',
      secondaryTextColor: '#e7f6ec',
      secondaryBorderColor: '#76b895',
      tertiaryColor: '#3d304f',
      tertiaryTextColor: '#f4eaff',
      tertiaryBorderColor: '#b59ad8',
      lineColor: '#b7c8dd',
      textColor: '#e5eaf1',
      mainBkg: '#252d37',
      secondBkg: '#2b3541',
      tertiaryBkg: '#393047',
      nodeBorder: '#83a9d8',
      nodeTextColor: '#f2f6fc',
      clusterBkg: '#252d37',
      clusterBorder: '#64748b',
      edgeLabelBackground: '#20252c',
      actorBkg: '#293b52',
      actorBorder: '#83a9d8',
      actorTextColor: '#f2f6fc',
      actorLineColor: '#b7c8dd',
      signalColor: '#d1dceb',
      signalTextColor: '#f2f6fc',
      labelBoxBkgColor: '#252d37',
      labelBoxBorderColor: '#64748b',
      loopTextColor: '#e5eaf1',
      noteBkgColor: '#4b4229',
      noteTextColor: '#fff4cf',
      noteBorderColor: '#c5a75a',
      activationBkgColor: '#34465d',
      activationBorderColor: '#83a9d8'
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
    useMaxWidth: false,
    // Mermaid's intrinsic SVG dimensions are retained. The host only scales down
    // diagrams when their natural width exceeds the article's available width.
    flowchart: { useMaxWidth: false, htmlLabels: true },
    sequence: { useMaxWidth: false },
    gantt: { useMaxWidth: false },
    journey: { useMaxWidth: false },
    mindmap: { useMaxWidth: false },
    class: { useMaxWidth: false },
    state: { useMaxWidth: false },
    er: { useMaxWidth: false }
  });
}

function runProgrammaticPan(entry, action) {
  entry.programmatic = true;
  try { action(); } finally {
    requestAnimationFrame(() => { entry.programmatic = false; });
  }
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

  addButton('＋', 'Zoom in', () => {
    if (!entry.pan) return;
    entry.userInteracted = true;
    entry.pan.zoomIn();
  });
  addButton('－', 'Zoom out', () => {
    if (!entry.pan) return;
    entry.userInteracted = true;
    entry.pan.zoomOut();
  });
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
    entry.userInteracted = false;
    runProgrammaticPan(entry, () => {
      entry.pan.resize();
      entry.pan.fit();
      entry.pan.center();
    });
  });
  addButton('↺', 'Reset zoom and position', () => {
    if (!entry.pan) return;
    entry.userInteracted = false;
    runProgrammaticPan(entry, () => {
      entry.pan.reset();
      entry.pan.fit();
      entry.pan.center();
    });
  });
  wrapper.append(toolbar);
}

function readSvgDimensions(svg) {
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
    return { width: viewBox.width, height: viewBox.height };
  }
  try {
    const box = svg.getBBox();
    if (box.width > 0 && box.height > 0) return { width: box.width, height: box.height };
  } catch (_) { /* SVG is not measurable yet; use explicit numeric dimensions below. */ }
  const parseDimension = (name) => {
    const raw = svg.getAttribute(name) || '';
    if (!/^\s*\d+(?:\.\d+)?(?:px)?\s*$/i.test(raw)) return 0;
    const value = Number.parseFloat(raw);
    return Number.isFinite(value) && value > 0 ? value : 0;
  };
  return { width: parseDimension('width'), height: parseDimension('height') };
}

function sizeDiagramToItsContent(entry, svg) {
  const { width, height } = readSvgDimensions(svg);
  if (!width || !height) {
    // Preserve the SVG's own intrinsic sizing if Mermaid did not provide a viewBox.
    svg.style.maxWidth = '100%';
    svg.style.height = 'auto';
    return;
  }

  // Give each diagram its own viewport, sized from its real SVG dimensions.
  // Width is capped by the available article space and natural SVG width; the
  // aspect ratio determines the corresponding height (never a shared fixed height).
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  entry.graph.style.width = `min(100%, ${width}px)`;
  entry.graph.style.maxWidth = '100%';
  entry.graph.style.aspectRatio = `${width} / ${height}`;
  entry.graph.style.height = 'auto';
  entry.graph.style.marginInline = 'auto';
  svg.style.display = 'block';
  svg.style.width = '100%';
  svg.style.height = '100%';
  svg.style.maxWidth = 'none';
  entry.canvas.dataset.diagramWidth = String(width);
  entry.canvas.dataset.diagramHeight = String(height);
}

function makePanZoom(entry, svg) {
  if (!window.svgPanZoom || !svg) return;
  entry.pan?.destroy();
  entry.pan = window.svgPanZoom(svg, {
    zoomEnabled: true,
    panEnabled: entry.moveEnabled,
    controlIconsEnabled: false,
    // Start at the diagram's natural scale. The SVG viewport itself has the
    // same aspect ratio as its viewBox, so no artificial fit-height is needed.
    fit: true,
    contain: true,
    center: true,
    minZoom: 0.25,
    maxZoom: 12,
    zoomScaleSensitivity: 0.25,
    dblClickZoomEnabled: true,
    mouseWheelZoomEnabled: true,
    onZoom: () => { if (!entry.programmatic) entry.userInteracted = true; },
    onPan: () => { if (!entry.programmatic) entry.userInteracted = true; }
  });
  requestAnimationFrame(() => {
    if (!entry.pan) return;
    runProgrammaticPan(entry, () => {
      entry.pan.resize();
      entry.pan.fit();
      entry.pan.center();
    });
  });
}

function showDiagramError(entry, error) {
  const fallback = document.createElement('pre');
  fallback.className = 'mermaid-error';
  const message = error?.message || String(error);
  fallback.textContent = `Unable to render this Mermaid diagram.\n\n${message}\n\n${entry.source}`;
  entry.canvas.replaceChildren(fallback);
}

async function renderDiagrams() {
  if (!diagramEntries.length) return;
  const sequence = ++renderSequence;

  try {
    const mermaid = await loadDiagramLibraries();
    if (sequence !== renderSequence) return;
    initializeMermaid(mermaid);

    for (const entry of diagramEntries) {
      if (sequence !== renderSequence) return;
      entry.pan?.destroy();
      entry.pan = null;
      entry.userInteracted = false;
      entry.graph.replaceChildren();
      try {
        const id = `docs-mermaid-${++renderCounter}`;
        const result = await mermaid.render(id, entry.source);
        if (sequence !== renderSequence) return;
        entry.graph.innerHTML = result.svg;
        result.bindFunctions?.(entry.graph);
        const svg = entry.graph.querySelector('svg');
        if (!svg) throw new Error('Mermaid did not return an SVG diagram.');
        sizeDiagramToItsContent(entry, svg);
        makePanZoom(entry, svg);
      } catch (error) {
        console.error('Mermaid diagram failed:', error);
        showDiagramError(entry, error);
      }
    }
  } catch (error) {
    console.error('Mermaid libraries could not be loaded:', error);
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
      pan: null,
      moveEnabled: true,
      moveButton: null,
      userInteracted: false,
      programmatic: false
    };
    entry.canvas.className = 'mermaid-canvas';
    entry.canvas.setAttribute('aria-label', 'Rendered diagram; use toolbar controls to zoom and move');
    entry.graph.className = 'mermaid';
    createToolbar(wrapper, entry);
    entry.canvas.append(entry.graph);
    code.parentElement.replaceWith(wrapper);
    diagramEntries.push(entry);
  });
}

prepareDiagrams();
renderDiagrams();
document.addEventListener('docs:themechange', () => renderDiagrams());

// Keep the pan/zoom library's cached viewport in sync with responsive layout.
// A resize never overwrites a zoom/pan state the reader has chosen.
if ('ResizeObserver' in window && diagramEntries.length) {
  let resizeFrame = 0;
  const resizeObserver = new ResizeObserver((entries) => {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      entries.forEach(({ target }) => {
        const entry = diagramEntries.find((item) => item.canvas === target);
        if (!entry?.pan) return;
        entry.pan.resize();
        if (!entry.userInteracted) {
          runProgrammaticPan(entry, () => {
            entry.pan.fit();
            entry.pan.center();
          });
        }
      });
    });
  });
  diagramEntries.forEach(({ canvas }) => resizeObserver.observe(canvas));
}
