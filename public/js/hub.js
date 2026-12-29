/**
 * StudyHub controller — renders the config-driven tool grid and roadmap modal.
 */
import { HUB_BRAND, TOOLS } from './hub-tools.js?v=4';

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const $ = (id) => document.getElementById(id);

const THEME_KEY = 'attend75_theme';
const LIGHT_THEMES = new Set(['light', 'sunset', 'sakura']);

function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && LIGHT_THEMES.has(saved)) {
      document.documentElement.setAttribute('data-theme', 'light');
      return;
    }
  } catch {
    // ignore storage errors
  }
  // Hub defaults to high-contrast dark mode to match Attend75
  document.documentElement.setAttribute('data-theme', 'dark');
}

function toggleHubTheme() {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore storage errors
  }
}

function renderStats() {
  const live = TOOLS.filter((t) => t.status === 'live').length;
  const inProgress = TOOLS.filter((t) => t.status === 'in_progress').length;
  const comingSoon = TOOLS.filter((t) => t.status === 'coming_soon').length;

  $('hub-meta-live').textContent = `${live} Live`;
  $('hub-meta-progress').textContent = `${inProgress} In Progress`;
  $('hub-meta-soon').textContent = `${comingSoon} Coming Soon`;
}

function renderTools() {
  const grid = $('hub-tool-grid');
  grid.innerHTML = TOOLS.map((tool) => {
    const isLive = tool.status === 'live' && Boolean(tool.href);
    const badgeClass =
      tool.status === 'live'
        ? 'badge-live'
        : tool.status === 'in_progress'
        ? 'badge-progress'
        : 'badge-soon';

    const actionHtml = isLive
      ? `<a class="hub-card-cta primary" href="${esc(tool.href)}">${esc(tool.ctaLabel)} <span aria-hidden="true">→</span></a>`
      : `<button class="hub-card-cta secondary" type="button" data-roadmap-id="${esc(tool.id)}">${esc(tool.ctaLabel)}</button>`;

    return `
      <article class="hub-card ${isLive ? 'is-live' : ''}" style="--card-accent: ${esc(tool.accent)}">
        <div class="hub-card-top">
          <div class="hub-card-icon" aria-hidden="true">${tool.icon}</div>
          <span class="hub-badge ${badgeClass}">${esc(tool.statusLabel)}</span>
        </div>
        <div class="hub-card-cat">${esc(tool.category)}</div>
        <h3 class="hub-card-title">${esc(tool.name)}</h3>
        <p class="hub-card-desc">${esc(tool.description)}</p>
        <div class="hub-card-footer">
          ${actionHtml}
        </div>
      </article>
    `;
  }).join('');
}

function openRoadmapModal(toolId) {
  const tool = TOOLS.find((t) => t.id === toolId);
  if (!tool) return;
  const badge = $('roadmap-badge');
  badge.textContent = tool.statusLabel;
  badge.className = `hub-badge ${tool.status === 'in_progress' ? 'badge-progress' : 'badge-soon'}`;
  $('roadmap-title').textContent = tool.name;
  $('roadmap-desc').textContent = tool.description;
  $('roadmap-list').innerHTML = (tool.roadmap || [])
    .map((item) => `<li>${esc(item)}</li>`)
    .join('');

  const dlg = $('dialog-roadmap');
  if (dlg && typeof dlg.showModal === 'function' && !dlg.open) {
    dlg.showModal();
  }
}

function wireEvents() {
  $('btn-hub-theme')?.addEventListener('click', toggleHubTheme);

  $('hub-tool-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-roadmap-id]');
    if (btn) openRoadmapModal(btn.dataset.roadmapId);
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = $(btn.dataset.closeModal);
      if (dlg?.open) dlg.close();
    });
  });

  $('dialog-roadmap')?.addEventListener('click', (e) => {
    if (e.target.id === 'dialog-roadmap') e.target.close();
  });
}

initTheme();
$('hub-brand-name').textContent = HUB_BRAND.name;
$('hub-hero-title').textContent = HUB_BRAND.tagline;
$('hub-hero-sub').textContent = HUB_BRAND.subtitle;
renderStats();
renderTools();
wireEvents();
