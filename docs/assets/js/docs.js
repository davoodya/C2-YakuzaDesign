import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';

const article = document.getElementById('article');
const toc = document.getElementById('toc');
const slugify = (value) => value.toLowerCase().trim().replace(/[`'"“”]/g, '').replace(/[^\p{L}\p{N}\-_ ]/gu, '').replace(/\s+/g, '-');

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

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          toc.querySelectorAll('a').forEach((link) => link.classList.toggle('current', link.hash === `#${entry.target.id}`));
        }
      });
    }, { rootMargin: '-15% 0px -75% 0px' });
    headings.forEach((heading) => observer.observe(heading));
  } else {
    toc.hidden = true;
  }
}

const themeName = () => document.documentElement.getAttribute('data-theme') === 'light' ? 'default' : 'dark';
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: themeName(), fontFamily: 'Inter, sans-serif' });

async function renderMermaid() {
  const blocks = [...document.querySelectorAll('pre > code.language-mermaid')];
  if (!blocks.length) return;
  blocks.forEach((code, index) => {
    const pre = code.parentElement;
    const wrapper = document.createElement('section');
    wrapper.className = 'mermaid-wrap';
    wrapper.dataset.diagram = String(index);
    const toolbar = document.createElement('div');
    toolbar.className = 'mermaid-toolbar';
    const canvas = document.createElement('div');
    canvas.className = 'mermaid-canvas';
    const graph = document.createElement('div');
    graph.className = 'mermaid';
    graph.textContent = code.textContent;
    canvas.append(graph);
    wrapper.append(toolbar, canvas);
    pre.replaceWith(wrapper);
    [['＋', 'Zoom in'], ['－', 'Zoom out'], ['↔', 'Fit'], ['⟲', 'Reset']].forEach(([symbol, name]) => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = symbol; button.title = name; button.setAttribute('aria-label', name);
      toolbar.append(button);
    });
  });
  try {
    await mermaid.run({ querySelector: '.mermaid' });
    document.querySelectorAll('.mermaid-wrap').forEach((wrapper) => {
      const svg = wrapper.querySelector('svg');
      const buttons = wrapper.querySelectorAll('.mermaid-toolbar button');
      if (!svg || !window.svgPanZoom) return;
      const pan = window.svgPanZoom(svg, { zoomEnabled: true, panEnabled: true, controlIconsEnabled: false, fit: true, center: true, minZoom: 0.25, maxZoom: 12, zoomScaleSensitivity: 0.35 });
      buttons[0].addEventListener('click', () => pan.zoomIn());
      buttons[1].addEventListener('click', () => pan.zoomOut());
      buttons[2].addEventListener('click', () => { pan.fit(); pan.center(); });
      buttons[3].addEventListener('click', () => { pan.resetZoom(); pan.fit(); pan.center(); });
    });
  } catch (error) {
    console.error('Mermaid rendering failed:', error);
  }
}

renderMermaid();
document.addEventListener('docs:themechange', async (event) => {
  const theme = event.detail.theme === 'light' ? 'default' : 'dark';
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme, fontFamily: 'Inter, sans-serif' });
  // Re-rendering is intentionally skipped: existing diagrams remain readable and theme switch stays instant.
});
