(function () {
  'use strict';
  var root = document.documentElement;
  var button = document.getElementById('theme-toggle');
  var label;

  function readTheme() {
    try {
      var stored = localStorage.getItem('docs-theme');
      return stored === 'light' || stored === 'dark' ? stored : 'dark';
    } catch (error) { return root.getAttribute('data-theme') || 'dark'; }
  }

  function applyTheme(theme, persist) {
    theme = theme === 'light' ? 'light' : 'dark';
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    if (button) {
      label = button.querySelector('.theme-label');
      var toLight = theme === 'dark';
      button.setAttribute('aria-pressed', String(theme === 'light'));
      button.setAttribute('aria-label', toLight ? 'Switch to light theme' : 'Switch to dark theme');
      if (label) label.textContent = toLight ? 'Light mode' : 'Dark mode';
    }
    if (persist) {
      try { localStorage.setItem('docs-theme', theme); } catch (error) { /* Theme still changes for this page view. */ }
    }
    document.dispatchEvent(new CustomEvent('docs:themechange', { detail: { theme: theme } }));
  }

  applyTheme(readTheme(), false);
  if (button) {
    button.addEventListener('click', function () {
      var current = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      applyTheme(current === 'dark' ? 'light' : 'dark', true);
    });
  }

  var menu = document.getElementById('menu-toggle');
  var sidebar = document.getElementById('sidebar');
  if (menu && sidebar) {
    menu.addEventListener('click', function () {
      var open = document.body.classList.toggle('nav-open');
      menu.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    });
    document.addEventListener('click', function (event) {
      if (document.body.classList.contains('nav-open') && !sidebar.contains(event.target) && !menu.contains(event.target)) {
        document.body.classList.remove('nav-open');
        menu.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        document.body.classList.remove('nav-open');
        menu.setAttribute('aria-expanded', 'false');
      }
    });
  }
}());
