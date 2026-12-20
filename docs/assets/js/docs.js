import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';

const article = document.getElementById('article');
const toc = document.getElementById('toc');
const slugify = (value) => value.toLowerCase().trim().replace(/[`'"“”]/g, '').replace(/[^\p{L}\p{N}\-_ ]/gu, '').replace(/\s+/g, '-');

// Build a page-local table of contents from the actual Markdown headings.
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

const themeName = () => document.documentElement.getAttribute('data-theme') === 'light' ? 'default' : 'dark';
const diagramNodes = [];
let renderSequence = 0;

function initializeMermaid() {
  const light = themeName() === 'default';
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: light ? 'default' : 'dark',
    fontFamily: 'Inter, system-ui, sans-serif',
    flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis', padding: 20 },
    sequence: { useMaxWidth: false, diagramMarginX: 24, diagramMarginY: 24 },
    gantt: { useMaxWidth: false },
    journey: { useMaxWidth: false },
    mindmap: { useMaxWidth: false },
    themeVariables: light ? {
      fontFamily: 'Inter, system-ui, sans-serif',
      primaryColor: '#eaf2ff', primaryTextColor: '#202a38', primaryBorderColor: '#6c98d5',
      lineColor: '#718096', secondaryColor: '#f5f7fb', tertiaryColor: '#ffffff',
      background: '#ffffff', mainBkg: '#eaf2ff', nodeBorder: '#6c98d5', clusterBkg: '#f5f7fb',
      titleColor: '#202a38', edgeLabelBackground: '#ffffff'
    } : {
      fontFamily: 'Inter, system-ui, sans-serif',
      primaryColor: '#26384f', primaryTextColor: '#e6edf7', primaryBorderColor: '#70a5f5',
      lineColor: '#9aa9bd', secondaryColor: '#252d38', tertiaryColor: '#1e252e',
      background: '#20252c', mainBkg: '#26384f', nodeBorder: '#70a5f5', clusterBkg: '#252d38',
      titleColor: '#edf2fa', edgeLabelBackground: '#20252c'
    }
  });
}

function makeToolbar(wrapper, panState) {
  const toolbar = document.createElement('div');
  toolbar.className = 'mermaid-toolbar';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Diagram controls');
  const controls = [
    ['＋', 'Zoom in', () => panState.instance?.zoomIn()],
    ['－', 'Zoom out', () => panState.instance?.zoomOut()],
    ['Fit', 'Fit diagram to view', () => { panState.instance?.fit(); panState.instance?.center(); }],
    ['↺', 'Reset zoom', () => { panState.instance?.resetZoom(); panState.instance?.fit(); panState.instance?.center(); }]
  ];
  controls.forEach(([label, title, action]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-label', title);
    button.addEventListener('click', action);
    toolbar.append(button);
  });
  wrapper.append(toolbar);
}

function getViewBox(svg) {
  const raw = svg.getAttribute('viewBox');
  if (raw) {
    const values = raw.trim().split(/[ ,]+/).map(Number);
    if (values.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0) return values;
  }
  const width = parseFloat(svg.getAttribute('width')) || 900;
  const height = parseFloat(svg.getAttribute('height')) || 520;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return [0, 0, width, height];
}

function sizeDiagram(wrapper, svg) {
  const canvas = wrapper.querySelector('.mermaid-canvas');
  const [, , viewWidth, viewHeight] = getViewBox(svg);
  const ratio = viewWidth / viewHeight;
  const availableWidth = Math.max(280, canvas.clientWidth || wrapper.clientWidth || 900);
  // Height follows the SVG's real aspect ratio. The bounds keep tall graphs usable
  // while preventing wide graphs from creating an enormous empty viewport.
  const targetHeight = Math.min(820, Math.max(300, availableWidth / ratio));
  canvas.style.height = `${Math.round(targetHeight)}px`;
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.style.width = '100%';
  svg.style.height = '100%';
  svg.style.maxWidth = 'none';
  svg.style.display = 'block';
}

async function renderOne(entry) {
  const { wrapper, source, panState } = entry;
  panState.instance?.destroy();
  panState.instance = null;
  const canvas = wrapper.querySelector('.mermaid-canvas');
  canvas.replaceChildren();
  const id = `docs-mermaid-${++renderSequence}`;
  try {
    const result = await mermaid.render(id, source);
    canvas.innerHTML = result.svg;
    if (typeof result.bindFunctions === 'function') result.bindFunctions(canvas);
    const svg = canvas.querySelector('svg');
    if (!svg) throw new Error('Mermaid returned no SVG element.');
    sizeDiagram(wrapper, svg);
    if (window.svgPanZoom) {
      panState.instance = window.svgPanZoom(svg, {
        zoomEnabled: true,
        panEnabled: true,
        controlIconsEnabled: false,
        fit: true,
        center: true,
        contain: true,
        minZoom: 0.15,
        maxZoom: 10,
        zoomScaleSensitivity: 0.3
      });
      requestAnimationFrame(() => {
        panState.instance?.resize();
        panState.instance?.fit();
        panState.instance?.center();
      });
    }
  } catch (error) {
    console.error('Mermaid rendering failed:', error);
    const fallback = document.createElement('pre');
    fallback.className = 'mermaid-error';
    fallback.textContent = `Unable to render this Mermaid diagram.\n\n${error.message}\n\n${source}`;
    canvas.replaceChildren(fallback);
    canvas.style.height = 'auto';
  }
}

function prepareDiagrams() {
  const blocks = [...document.querySelectorAll('pre > code.language-mermaid, pre > code.lang-mermaid')];
  blocks.forEach((code) => {
    const pre = code.parentElement;
    const wrapper = document.createElement('section');
    wrapper.className = 'mermaid-wrap';
    wrapper.setAttribute('aria-label', 'Mermaid diagram');
    const panState = { instance: null };
    makeToolbar(wrapper, panState);
    const canvas = document.createElement('div');
    canvas.className = 'mermaid-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Rendered diagram; use the controls to zoom and pan');
    wrapper.append(canvas);
    pre.replaceWith(wrapper);
    diagramNodes.push({ wrapper, source: code.textContent.trim(), panState });
  });
}

async function renderAllDiagrams() {
  if (!diagramNodes.length) return;
  initializeMermaid();
  // Render sequentially to avoid Mermaid ID collisions and layout races on pages
  // containing several large diagrams.
  for (const entry of diagramNodes) await renderOne(entry);
}

prepareDiagrams();
renderAllDiagrams();
document.addEventListener('docs:themechange', () => renderAllDiagrams());

// Re-fit each diagram when its container changes width (responsive layout/sidebar).
if ('ResizeObserver' in window && diagramNodes.length) {
  const resizeObserver = new ResizeObserver((entries) => {
    entries.forEach(({ target }) => {
      const entry = diagramNodes.find((item) => item.wrapper === target);
      const svg = target.querySelector('svg');
      if (!entry || !svg || !entry.panState.instance) return;
      sizeDiagram(target, svg);
      entry.panState.instance.resize();
      entry.panState.instance.fit();
      entry.panState.instance.center();
    });
  });
  diagramNodes.forEach(({ wrapper }) => resizeObserver.observe(wrapper));
}
