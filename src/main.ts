import { getWikipediaUrl, SPECIES_LIST } from './data/species';
import { DinoScene } from './three/DinoScene';
import type { BoneRecord, PreservationStatus, SpeciesSpec, ViewMode } from './types/dino';
import { CladeTreeView } from './ui/cladeTreeView';
import { TextView } from './ui/textView';

type AppView = '3d' | 'text';

const STATUS_LABELS: Record<PreservationStatus, string> = {
  found: 'Found (Fossil)',
  partial: 'Partial / Referred',
  speculated: 'Speculated',
};

const REGION_LABELS: Record<BoneRecord['region'], string> = {
  skull: 'Skull & Jaw',
  axial: 'Axial Skeleton (Spine & Ribs)',
  girdle: 'Pelvic & Shoulder Girdles',
  forelimb: 'Forelimb',
  hindlimb: 'Hindlimb',
};

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const canvasContainer = getEl<HTMLDivElement>('canvas-container');
const workspace3d = getEl<HTMLDivElement>('workspace-3d');
const textViewContainer = getEl<HTMLElement>('text-view');
const openTextViewBtn = getEl<HTMLButtonElement>('open-text-view-btn');
const speciesSelect = getEl<HTMLSelectElement>('species-select');
const openCladeTreeBtn = getEl<HTMLButtonElement>('open-clade-tree-btn');
const sidebarCladeBtn = getEl<HTMLButtonElement>('sidebar-clade-btn');
const toggleScaleBtn = getEl<HTMLButtonElement>('toggle-scale-btn');
const themeToggleBtn = getEl<HTMLButtonElement>('theme-toggle-btn');
const resetCamBtn = getEl<HTMLButtonElement>('reset-cam-btn');

const speciesNameEl = getEl<HTMLHeadingElement>('species-name');
const speciesSciEl = getEl<HTMLSpanElement>('species-scientific');
const speciesCladeTextEl = getEl<HTMLSpanElement>('species-clade-text');
const factPeriodEl = getEl<HTMLElement>('fact-period');
const factLengthEl = getEl<HTMLElement>('fact-length');
const factMassEl = getEl<HTMLElement>('fact-mass');
const factLocationEl = getEl<HTMLElement>('fact-location');
const completenessPctEl = getEl<HTMLElement>('completeness-pct');
const completenessFillEl = getEl<HTMLDivElement>('completeness-fill');
const completenessCountsEl = getEl<HTMLParagraphElement>('completeness-counts');
const speciesSummaryEl = getEl<HTMLParagraphElement>('species-summary');
const speciesSpecimenEl = getEl<HTMLParagraphElement>('species-specimen');
const speciesWikiLinkEl = getEl<HTMLAnchorElement>('species-wiki-link');

const boneDetailCard = getEl<HTMLElement>('bone-detail-card');
const boneDetailEmpty = getEl<HTMLDivElement>('bone-detail-empty');
const boneDetailContent = getEl<HTMLDivElement>('bone-detail-content');
const detailStatusBadge = getEl<HTMLSpanElement>('detail-status-badge');
const detailBoneName = getEl<HTMLHeadingElement>('detail-bone-name');
const detailBoneRegion = getEl<HTMLParagraphElement>('detail-bone-region');
const detailSpecimen = getEl<HTMLElement>('detail-specimen');
const detailDimensions = getEl<HTMLElement>('detail-dimensions');
const detailDescription = getEl<HTMLParagraphElement>('detail-description');
const clearBoneBtn = getEl<HTMLButtonElement>('clear-bone-btn');
const focusBoneBtn = getEl<HTMLButtonElement>('focus-bone-btn');

const inventoryList = getEl<HTMLUListElement>('bone-inventory-list');
const inspectorPanel = document.querySelector<HTMLElement>('.inspector-panel');
const hoverTooltip = getEl<HTMLDivElement>('hover-tooltip');
const hoverTooltipStatus = getEl<HTMLSpanElement>('hover-tooltip-status');
const hoverTooltipName = getEl<HTMLSpanElement>('hover-tooltip-name');
const srAnnouncer = getEl<HTMLDivElement>('sr-announcer');

let currentSpecies: SpeciesSpec = SPECIES_LIST[0];
let appView: AppView = '3d';
let selectedBoneId: string | null = null;
let listFilter: 'all' | 'found' | 'speculated' = 'all';
let showHumanScale = true;
let themeMode: 'system' | 'dark' | 'light' = 'system';

const scene = new DinoScene(canvasContainer, {
  onBoneSelect: (boneId) => {
    selectBone(boneId, false);
  },
  onBoneHover: (boneId, clientX, clientY) => {
    if (!boneId) {
      hoverTooltip.hidden = true;
      return;
    }
    const bone = currentSpecies.bones[boneId];
    if (!bone) {
      hoverTooltip.hidden = true;
      return;
    }
    hoverTooltipStatus.textContent = STATUS_LABELS[bone.status];
    hoverTooltipStatus.className = `status-pill is-${bone.status}`;
    hoverTooltipName.textContent = bone.name;
    hoverTooltip.hidden = false;

    const pad = 14;
    const maxLeft = window.innerWidth - hoverTooltip.offsetWidth - 12;
    const left = Math.min(clientX + pad, Math.max(12, maxLeft));
    const top = Math.max(12, clientY - hoverTooltip.offsetHeight - 10);
    hoverTooltip.style.left = `${left}px`;
    hoverTooltip.style.top = `${top}px`;
  },
});

const cladeTreeView = new CladeTreeView({
  speciesList: SPECIES_LIST,
  onSelectSpecies: (speciesId) => {
    speciesSelect.value = speciesId;
    loadSpeciesById(speciesId);
  },
  onAnnounce: announce,
});

const textView = new TextView({
  container: textViewContainer,
  speciesList: SPECIES_LIST,
  onSwitchTo3D: (boneId) => {
    setAppView('3d', 'push');
    if (boneId) {
      requestAnimationFrame(() => {
        selectBone(boneId, true);
      });
    }
  },
  onOpenCladeTree: (speciesId) => {
    cladeTreeView.open(speciesId);
  },
  onSelectSpecies: (speciesId) => {
    speciesSelect.value = speciesId;
    loadSpeciesById(speciesId);
  },
  onAnnounce: announce,
});

function announce(message: string): void {
  srAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    srAnnouncer.textContent = message;
  });
}

function populateSpeciesSelect(): void {
  const sorted = [...SPECIES_LIST].sort((a, b) => a.name.localeCompare(b.name));
  for (const sp of sorted) {
    const option = document.createElement('option');
    option.value = sp.id;
    option.textContent = `${sp.name} (${sp.completenessPercent}% known)`;
    if (sp.id === currentSpecies.id) {
      option.selected = true;
    }
    speciesSelect.appendChild(option);
  }
}

function applyStatusPill(el: HTMLElement, status: PreservationStatus): void {
  el.textContent = STATUS_LABELS[status];
  el.className = `status-pill is-${status}`;
}

function renderSpeciesInfo(sp: SpeciesSpec): void {
  document.title = `${sp.name} | Dinosaur Fossil Completeness 3D Atlas`;
  speciesNameEl.textContent = sp.name;
  speciesSciEl.textContent = sp.scientificName;
  speciesCladeTextEl.textContent = sp.clade;
  factPeriodEl.textContent = sp.period;
  factLengthEl.textContent = `${sp.lengthMeters} m (${sp.heightMeters} m tall)`;
  factMassEl.textContent = sp.massTonnes;
  factLocationEl.textContent = sp.location;

  completenessPctEl.textContent = `${sp.completenessPercent}%`;
  completenessFillEl.style.width = `${sp.completenessPercent}%`;

  const allBones = Object.values(sp.bones);
  const foundCount = allBones.filter((b) => b.status === 'found').length;
  const partialCount = allBones.filter((b) => b.status === 'partial').length;
  const specCount = allBones.filter((b) => b.status === 'speculated').length;

  completenessCountsEl.textContent = `${sp.completenessLabel} · ${foundCount} found, ${partialCount} partial, ${specCount} speculated regions`;
  speciesSummaryEl.textContent = sp.summary;
  speciesSpecimenEl.textContent = `Reference: ${sp.primarySpecimen}`;
  speciesWikiLinkEl.href = getWikipediaUrl(sp);
  speciesWikiLinkEl.setAttribute('aria-label', `Read about ${sp.name} on Wikipedia (opens in a new tab)`);
}

function renderBoneDetail(boneId: string | null): void {
  if (!boneId || !currentSpecies.bones[boneId]) {
    boneDetailEmpty.hidden = false;
    boneDetailContent.hidden = true;
    return;
  }

  const bone = currentSpecies.bones[boneId];
  boneDetailEmpty.hidden = true;
  boneDetailContent.hidden = false;

  applyStatusPill(detailStatusBadge, bone.status);
  detailBoneName.textContent = bone.name;
  detailBoneRegion.textContent = REGION_LABELS[bone.region];
  detailSpecimen.textContent = bone.specimen;
  detailDimensions.textContent = bone.preservationNote
    ? `${bone.dimensions} (${bone.preservationNote})`
    : bone.dimensions;
  detailDescription.textContent = bone.description;
}

function renderInventoryList(): void {
  inventoryList.textContent = '';
  const allBones = Object.values(currentSpecies.bones);

  // Order found -> partial -> speculated so discovered fossils appear prominently first
  const priority: Record<PreservationStatus, number> = { found: 0, partial: 1, speculated: 2 };
  const sorted = [...allBones].sort((a, b) => priority[a.status] - priority[b.status]);

  const filtered = sorted.filter((b) => {
    if (listFilter === 'found') return b.status === 'found' || b.status === 'partial';
    if (listFilter === 'speculated') return b.status === 'speculated';
    return true;
  });

  for (const bone of filtered) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bone-item-btn';
    btn.dataset.boneId = bone.id;
    if (bone.id === selectedBoneId) {
      btn.setAttribute('aria-current', 'true');
    }

    const nameSpan = document.createElement('span');
    nameSpan.className = 'bone-item-name';
    nameSpan.textContent = bone.name;

    const pill = document.createElement('span');
    applyStatusPill(pill, bone.status);

    btn.append(nameSpan, pill);
    btn.addEventListener('click', () => {
      selectBone(bone.id, true);
    });
    li.appendChild(btn);
    inventoryList.appendChild(li);
  }
}

function selectBone(boneId: string | null, focusCamera: boolean): void {
  selectedBoneId = boneId;
  scene.selectBone(boneId, focusCamera);
  renderBoneDetail(boneId);

  const buttons = inventoryList.querySelectorAll<HTMLButtonElement>('.bone-item-btn');
  for (const btn of buttons) {
    if (btn.dataset.boneId === boneId) {
      btn.setAttribute('aria-current', 'true');
    } else {
      btn.removeAttribute('aria-current');
    }
  }

  if (boneId && currentSpecies.bones[boneId]) {
    const b = currentSpecies.bones[boneId];
    boneDetailCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    announce(`Selected ${b.name}: ${STATUS_LABELS[b.status]}.`);
  }
}

function getInitialSpecies(): SpeciesSpec {
  const param = new URLSearchParams(window.location.search).get('species');
  if (param) {
    const match = SPECIES_LIST.find((s) => s.id === param);
    if (match) return match;
  }
  return SPECIES_LIST[0];
}

function getInitialAppView(): AppView {
  const param = new URLSearchParams(window.location.search).get('view');
  return param === 'text' ? 'text' : '3d';
}

function setAppView(next: AppView, historyMode: 'push' | 'replace' | 'none' = 'push'): void {
  appView = next;
  const isText = next === 'text';

  document.body.dataset.layout = next;
  workspace3d.hidden = isText;
  textViewContainer.hidden = !isText;
  hoverTooltip.hidden = true;

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-app-view]')) {
    btn.setAttribute('aria-pressed', btn.dataset.appView === next ? 'true' : 'false');
  }

  scene.setPaused(isText);

  if (historyMode !== 'none') {
    syncUrlState(currentSpecies.id, next, historyMode);
  }

  announce(isText ? `Switched to text reading view for ${currentSpecies.name}.` : `Switched to 3D skeleton view for ${currentSpecies.name}.`);
}

function syncUrlState(speciesId: string, view: AppView, mode: 'push' | 'replace'): void {
  const url = new URL(window.location.href);
  const currentParam = url.searchParams.get('species');
  const currentViewParam = url.searchParams.get('view') === 'text' ? 'text' : '3d';
  if (currentParam === speciesId && currentViewParam === view && mode === 'push') return;

  url.searchParams.set('species', speciesId);
  if (view === 'text') {
    url.searchParams.set('view', 'text');
  } else {
    url.searchParams.delete('view');
  }

  if (mode === 'push') {
    window.history.pushState({ species: speciesId, view }, '', url);
  } else {
    window.history.replaceState({ species: speciesId, view }, '', url);
  }
}

function loadSpeciesById(speciesId: string, historyMode: 'push' | 'replace' | 'none' = 'push'): void {
  const found = SPECIES_LIST.find((s) => s.id === speciesId);
  if (!found) return;
  currentSpecies = found;
  speciesSelect.value = found.id;
  selectedBoneId = null;
  hoverTooltip.hidden = true;
  scene.loadSpecies(found);
  cladeTreeView.setActiveSpecies(found.id);
  renderSpeciesInfo(found);
  renderBoneDetail(null);
  renderInventoryList();
  textView.setSpecies(found, true);
  if (historyMode !== 'none') {
    syncUrlState(found.id, appView, historyMode);
  }
  if (inspectorPanel) {
    inspectorPanel.scrollTop = 0;
  }
  announce(`Loaded ${found.name}, ${found.completenessLabel}.`);
}

// Event Listeners
speciesSelect.addEventListener('change', () => {
  loadSpeciesById(speciesSelect.value);
});

openCladeTreeBtn.addEventListener('click', () => {
  cladeTreeView.open(currentSpecies.id);
});

sidebarCladeBtn.addEventListener('click', () => {
  cladeTreeView.open(currentSpecies.id);
});

openTextViewBtn.addEventListener('click', () => {
  const boneToReveal = selectedBoneId;
  setAppView('text', 'push');
  if (boneToReveal) {
    requestAnimationFrame(() => {
      textView.scrollToBone(boneToReveal);
    });
  }
});

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-app-view]')) {
  btn.addEventListener('click', () => {
    const next = btn.dataset.appView as AppView;
    if (next !== appView) {
      setAppView(next, 'push');
    }
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-view-mode]')) {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.viewMode as ViewMode;
    scene.setViewMode(mode);
    for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-view-mode]')) {
      sibling.setAttribute('aria-pressed', sibling === btn ? 'true' : 'false');
    }
    announce(`Skeleton view set to ${btn.textContent?.trim()}.`);
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-cam]')) {
  btn.addEventListener('click', () => {
    const preset = btn.dataset.cam as 'profile' | 'three-quarter' | 'front' | 'top';
    scene.setCameraPreset(preset);
  });
}

resetCamBtn.addEventListener('click', () => {
  scene.resetCamera(false);
});

toggleScaleBtn.addEventListener('click', () => {
  showHumanScale = !showHumanScale;
  toggleScaleBtn.setAttribute('aria-pressed', String(showHumanScale));
  scene.setShowHumanScale(showHumanScale);
});

themeToggleBtn.addEventListener('click', () => {
  if (themeMode === 'system') {
    themeMode = 'dark';
    document.documentElement.dataset.theme = 'dark';
    themeToggleBtn.textContent = 'Theme: Dark';
  } else if (themeMode === 'dark') {
    themeMode = 'light';
    document.documentElement.dataset.theme = 'light';
    themeToggleBtn.textContent = 'Theme: Light';
  } else {
    themeMode = 'system';
    delete document.documentElement.dataset.theme;
    themeToggleBtn.textContent = 'Theme: Auto';
  }
  scene.setThemeMode(themeMode);
});

clearBoneBtn.addEventListener('click', () => {
  selectBone(null, false);
});

focusBoneBtn.addEventListener('click', () => {
  if (selectedBoneId) {
    scene.selectBone(selectedBoneId, true);
  }
});

for (const pill of document.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
  pill.addEventListener('click', () => {
    listFilter = pill.dataset.filter as 'all' | 'found' | 'speculated';
    for (const other of document.querySelectorAll<HTMLButtonElement>('[data-filter]')) {
      other.setAttribute('aria-pressed', other === pill ? 'true' : 'false');
    }
    renderInventoryList();
  });
}

window.addEventListener('keydown', (e) => {
  const cladeDialog = document.getElementById('clade-tree-dialog');
  if (cladeDialog instanceof HTMLDialogElement && cladeDialog.open) {
    return;
  }
  if (e.key === 'Escape' && appView === '3d' && selectedBoneId) {
    selectBone(null, false);
  }
});

window.addEventListener('popstate', () => {
  const nextSpecies = getInitialSpecies();
  const nextView = getInitialAppView();
  if (nextSpecies.id !== currentSpecies.id) {
    loadSpeciesById(nextSpecies.id, 'none');
  }
  if (nextView !== appView) {
    setAppView(nextView, 'none');
  }
});

// Initialize
currentSpecies = getInitialSpecies();
appView = getInitialAppView();
populateSpeciesSelect();
loadSpeciesById(currentSpecies.id, 'none');
setAppView(appView, 'replace');
