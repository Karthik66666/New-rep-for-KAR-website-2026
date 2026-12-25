/* Small, independent appearance controls. Removing this module removes the effects. */
(() => {
  'use strict';
  const root = document.documentElement;
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key,value) => { try { localStorage.setItem(key,value); } catch { /* Private browsing still works. */ } };
  const system = matchMedia('(prefers-color-scheme: dark)');
  let theme = read('kar-theme');
  if (!['light','dark'].includes(theme)) theme = system.matches ? 'dark' : 'light';
  root.dataset.theme = theme;
  root.dataset.effects = read('kar-effects') === 'off' ? 'off' : 'on';
  function initialize() {
    const translate = text => window.karI18n?.t(text) ?? text;
    const panel = document.querySelector('.site-preferences');
    const language = panel?.querySelector('#language-select');
    const paths = {
      sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
      moon: 'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z',
      sparkle: 'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2v6m-3-3h6',
      globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2C6 7 6 17 12 22C18 17 18 7 12 2Z'
    };
    function icon(path) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      const line = document.createElementNS(svg.namespaceURI,'path');
      line.setAttribute('d',path);
      svg.append(line);
      return svg;
    }
    if (language) {
      const wrapper = document.createElement('span');
      wrapper.className = 'language-icon';
      language.before(wrapper);
      wrapper.append(icon(paths.globe),language);
    }
    function render(button,label,path) {
      if (!panel?.contains(button)) { button.textContent = label; return; }
      button.title = label;
      button.setAttribute('aria-label',label);
      button.replaceChildren(icon(path));
    }
    function updateControls() {
      if (language && !language.disabled) {
        language.setAttribute('aria-label',translate('Website language'));
        language.title = translate('Website language') + ' · ' + language.selectedOptions[0].text;
      }
      document.querySelectorAll('[data-theme-toggle]').forEach(button => {
        button.setAttribute('aria-pressed',String(root.dataset.theme === 'dark'));
        const dark = root.dataset.theme === 'dark';
        render(button,translate(dark ? 'Light theme' : 'Dark theme'),dark ? paths.sun : paths.moon);
        if (panel?.contains(button)) button.removeAttribute('aria-pressed');
      });
      document.querySelectorAll('[data-effects-toggle]').forEach(button => {
        button.setAttribute('aria-pressed',String(root.dataset.effects === 'on'));
        const on = root.dataset.effects === 'on';
        render(button,translate(on ? 'Effects on' : 'Effects off'),paths.sparkle + (on ? '' : 'M3 3L21 21'));
      });
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content',root.dataset.theme === 'dark' ? '#101722' : '#ffffff');
    }
    document.querySelectorAll('[data-theme-toggle]').forEach(button => button.addEventListener('click',() => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      write('kar-theme',root.dataset.theme); updateControls();
    }));
    document.querySelectorAll('[data-effects-toggle]').forEach(button => button.addEventListener('click',() => {
      root.dataset.effects = root.dataset.effects === 'on' ? 'off' : 'on';
      write('kar-effects',root.dataset.effects); updateControls();
    }));
    system.addEventListener('change',event => {
      if (!read('kar-theme')) { root.dataset.theme = event.matches ? 'dark' : 'light'; updateControls(); }
    });
    const sections = [...document.querySelectorAll('main > section')];
    sections.forEach(section => {
      const glow = document.createElement('div');
      glow.className = 'ambient-glow'; glow.setAttribute('aria-hidden','true');
      const texture=document.createElement('span');
      texture.className='ambient-grain';
      glow.append(texture);
      section.prepend(glow);
    });
    const visibility = () => root.classList.toggle('page-hidden',document.hidden);
    document.addEventListener('visibilitychange',visibility); visibility();
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => entries.forEach(entry => {
        entry.target.classList.toggle('ambient-visible',entry.isIntersecting);
      }));
      sections.forEach(section => observer.observe(section));
    }
    document.addEventListener('kar:languagechange',updateControls);
    updateControls();
    panel?.classList.add('icon-panel');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initialize);
  else initialize();
})();
