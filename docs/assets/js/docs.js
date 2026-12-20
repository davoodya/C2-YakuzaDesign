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

/*
 * Mermaid is deliberately loaded only on pages that contain Mermaid fences,
 * and each diagram is rendered shortly before it enters the viewport.
 * The SVG keeps Mermaid's intrinsic width, height and viewBox; CSS only caps
 * its width to the article column, matching normal Markdown/GitHub behaviour.
 */
const diagramElements = [];
const renderedDiagrams = new Set();
let mermaidModulePromise;
let renderQueue = Promise.resolve();
let activeTheme = null;

function prepareDiagrams() {
  const blocks = [...document.querySelectorAll('pre > code.language-mermaid, pre > code.lang-mermaid')];
  blocks.forEach((code) => {
    const pre = code.parentElement;
    const source = code.textContent.trim();
    pre.replaceChildren(document.createTextNode(source));
    pre.className = 'mermaid';
    pre.setAttribute('role', 'img');
    pre.setAttribute('aria-label', 'Mermaid diagram');
    pre.dataset.mermaidSource = source;
    diagramElements.push(pre);
  });
}

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'default' : 'dark';
}

function mermaidConfig(theme) {
  const light = theme === 'default';
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    theme,
    fontFamily: 'Inter, system-ui, sans-serif',
    flowchart: { useMaxWidth: true, htmlLabels: true, curve: 'basis' },
    sequence: { useMaxWidth: true },
    gantt: { useMaxWidth: true },
    journey: { useMaxWidth: true },
    mindmap: { useMaxWidth: true },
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
  };
}

async function getMermaid() {
  if (!mermaidModulePromise) {
    // Mermaid v12's ESM CDN build loads diagram-type chunks on demand.
    mermaidModulePromise = import('https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs');
  }
  return mermaidModulePromise;
}

async function renderBatch(elements) {
  if (!elements.length) return;
  try {
    const mermaid = await getMermaid();
    const theme = currentTheme();
    if (activeTheme !== theme) {
      mermaid.default.initialize(mermaidConfig(theme));
      activeTheme = theme;
    }
    await mermaid.default.run({ nodes: elements, suppressErrors: true });
    elements.forEach((element) => renderedDiagrams.add(element));

    // If the user switched themes while Mermaid was rendering, immediately
    // render this batch once more with the latest theme instead of leaving a
    // stale light/dark SVG on screen.
    if (currentTheme() !== theme) {
      elements.forEach((element) => {
        element.removeAttribute('data-processed');
        element.textContent = element.dataset.mermaidSource || '';
      });
      activeTheme = null;
      await renderBatch(elements);
    }
  } catch (error) {
    console.error('Mermaid rendering failed:', error);
    elements.forEach((element) => {
      element.classList.add('mermaid-error');
      element.setAttribute('role', 'group');
      element.setAttribute('aria-label', 'Mermaid source; rendering failed');
    });
  }
}

function queueRender(elements) {
  if (!elements.length) return;
  renderQueue = renderQueue.then(() => renderBatch(elements));
}

function observeDiagrams() {
  if (!diagramElements.length) return;
  if (!('IntersectionObserver' in window)) {
    queueRender(diagramElements);
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    const ready = entries
      .filter((entry) => entry.isIntersecting)
      .map((entry) => entry.target);
    ready.forEach((element) => observer.unobserve(element));
    queueRender(ready);
  }, { rootMargin: '500px 0px', threshold: 0 });

  diagramElements.forEach((element) => observer.observe(element));
}

prepareDiagrams();
observeDiagrams();

document.addEventListener('docs:themechange', () => {
  if (!renderedDiagrams.size) return;
  const elements = [...renderedDiagrams];
  elements.forEach((element) => {
    element.removeAttribute('data-processed');
    element.classList.remove('mermaid-error');
    element.textContent = element.dataset.mermaidSource || '';
  });
  activeTheme = null;
  queueRender(elements);
});
