import { getWikipediaUrl } from '../data/species';
import type { BoneRecord, BoneRegion, PreservationStatus, SpeciesSpec } from '../types/dino';

type StatusFilter = 'all' | PreservationStatus;

interface TextViewOptions {
  container: HTMLElement;
  speciesList: SpeciesSpec[];
  onSwitchTo3D: (boneId?: string) => void;
  onOpenCladeTree: (speciesId: string) => void;
  onSelectSpecies: (speciesId: string) => void;
  onAnnounce: (message: string) => void;
}

const STATUS_LABELS: Record<PreservationStatus, string> = {
  found: 'Found (Fossil)',
  partial: 'Partial / Referred',
  speculated: 'Speculated',
};

const REGION_ORDER: BoneRegion[] = ['skull', 'axial', 'girdle', 'forelimb', 'hindlimb'];

const REGION_HEADINGS: Record<BoneRegion, string> = {
  skull: 'Skull & Jaw',
  axial: 'Axial Skeleton',
  girdle: 'Pelvic & Shoulder Girdles',
  forelimb: 'Forelimb',
  hindlimb: 'Hindlimb',
};

const REGION_SHORT_LABELS: Record<BoneRegion, string> = {
  skull: 'Skull & Jaw',
  axial: 'Spine & Ribs',
  girdle: 'Girdles',
  forelimb: 'Forelimb',
  hindlimb: 'Hindlimb',
};

const REGION_DESCRIPTIONS: Record<BoneRegion, string> = {
  skull: 'Cranial bones, facial architecture, and lower jaw elements.',
  axial: 'Neck, back, hip, and tail vertebrae, ribs, gastralia, and dermal armor where present.',
  girdle: 'Pelvis (ilium, pubis, ischium) and shoulder blades anchoring the limbs.',
  forelimb: 'Upper arm, forearm, and hand or flipper elements.',
  hindlimb: 'Thigh, shin, calf, and hind foot or flipper elements.',
};

const MARINE_IDS = new Set(['mosasaurus', 'liopleurodon', 'elasmosaurus']);
const FLYING_IDS = new Set(['quetzalcoatlus']);

function getHabitatTag(sp: SpeciesSpec): 'Marine' | 'Flying' | null {
  if (MARINE_IDS.has(sp.id) || sp.isAquatic) return 'Marine';
  if (FLYING_IDS.has(sp.id)) return 'Flying';
  return null;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeStatusPill(status: PreservationStatus): HTMLSpanElement {
  const pill = el('span', `status-pill is-${status}`, STATUS_LABELS[status]);
  return pill;
}

export class TextView {
  private readonly container: HTMLElement;
  private readonly sortedSpecies: SpeciesSpec[];
  private readonly onSwitchTo3D: (boneId?: string) => void;
  private readonly onOpenCladeTree: (speciesId: string) => void;
  private readonly onSelectSpecies: (speciesId: string) => void;
  private readonly onAnnounce: (message: string) => void;

  private currentSpecies: SpeciesSpec;
  private statusFilter: StatusFilter = 'all';
  private searchQuery = '';
  private catalogContainer: HTMLElement | null = null;
  private countEl: HTMLElement | null = null;
  private filterButtons: HTMLButtonElement[] = [];
  private jumpNav: HTMLElement | null = null;
  private highlightTimer = 0;

  constructor(options: TextViewOptions) {
    this.container = options.container;
    this.sortedSpecies = [...options.speciesList].sort((a, b) => a.name.localeCompare(b.name));
    this.onSwitchTo3D = options.onSwitchTo3D;
    this.onOpenCladeTree = options.onOpenCladeTree;
    this.onSelectSpecies = options.onSelectSpecies;
    this.onAnnounce = options.onAnnounce;
    this.currentSpecies = options.speciesList[0];
  }

  public setSpecies(species: SpeciesSpec, resetScroll = true): void {
    this.currentSpecies = species;
    this.statusFilter = 'all';
    this.searchQuery = '';
    this.render();
    if (resetScroll) {
      this.container.scrollTop = 0;
    }
  }

  public scrollToBone(boneId: string): void {
    // Ensure the target bone is visible even if filters were active
    if (this.statusFilter !== 'all' || this.searchQuery !== '') {
      this.statusFilter = 'all';
      this.searchQuery = '';
      this.render();
    }

    const card = this.container.querySelector<HTMLElement>(`[data-tv-bone-id="${CSS.escape(boneId)}"]`);
    if (!card) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    card.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
    card.classList.remove('is-highlighted');
    // Force reflow so the pulse animation restarts cleanly if re-triggered
    void card.offsetWidth;
    card.classList.add('is-highlighted');

    window.clearTimeout(this.highlightTimer);
    this.highlightTimer = window.setTimeout(() => {
      card.classList.remove('is-highlighted');
    }, 1800);
  }

  private render(): void {
    const sp = this.currentSpecies;
    this.container.textContent = '';

    const article = el('article', 'tv-article');
    article.setAttribute('aria-labelledby', 'tv-species-title');

    article.append(
      this.buildHero(sp),
      this.buildFactsGrid(sp),
      this.buildCompletenessCard(sp),
      this.buildCatalogSection(sp),
      this.buildSpeciesNav(sp),
    );

    this.container.appendChild(article);
  }

  private buildHero(sp: SpeciesSpec): HTMLElement {
    const header = el('header', 'tv-hero');

    const eyebrow = el('div', 'tv-eyebrow');
    const cladeBtn = el('button', 'clade-inline-btn tv-clade-btn');
    cladeBtn.type = 'button';
    cladeBtn.title = 'View this specimen in the clade tree';
    cladeBtn.append(el('span', undefined, sp.clade), Object.assign(el('span', undefined, ' ↗'), { ariaHidden: 'true' }));
    cladeBtn.addEventListener('click', () => this.onOpenCladeTree(sp.id));
    eyebrow.appendChild(cladeBtn);

    const habitat = getHabitatTag(sp);
    if (habitat) {
      const tag = el('span', `clade-habitat-tag ${habitat === 'Marine' ? 'is-marine' : 'is-flying'}`, habitat);
      eyebrow.appendChild(tag);
    }

    const title = el('h2', 'tv-title', sp.name);
    title.id = 'tv-species-title';

    const scientific = el('p', 'tv-scientific', sp.scientificName);

    const actions = el('div', 'tv-hero-actions');
    const open3DBtn = el('button', 'tv-primary-btn', 'View in 3D Skeleton');
    open3DBtn.type = 'button';
    open3DBtn.addEventListener('click', () => this.onSwitchTo3D());

    const cladeActionBtn = el('button', 'icon-btn', 'Open in Clade Tree');
    cladeActionBtn.type = 'button';
    cladeActionBtn.addEventListener('click', () => this.onOpenCladeTree(sp.id));

    const wikiLink = el('a', 'wiki-link tv-wiki-link');
    wikiLink.href = getWikipediaUrl(sp);
    wikiLink.target = '_blank';
    wikiLink.rel = 'noopener noreferrer';
    wikiLink.setAttribute('aria-label', `Read about ${sp.name} on Wikipedia (opens in a new tab)`);
    wikiLink.append(el('span', undefined, 'Wikipedia'), Object.assign(el('span', undefined, '↗'), { ariaHidden: 'true' }));

    actions.append(open3DBtn, cladeActionBtn, wikiLink);

    const summary = el('p', 'tv-summary', sp.summary);
    const specimen = el('p', 'tv-specimen', `Primary Reference: ${sp.primarySpecimen}`);

    header.append(eyebrow, title, scientific, actions, summary, specimen);
    return header;
  }

  private buildFactsGrid(sp: SpeciesSpec): HTMLElement {
    const section = el('section', 'tv-facts-section');
    section.setAttribute('aria-label', 'Specimen quick facts');

    const dl = el('dl', 'tv-facts-grid');
    const facts: Array<[string, string]> = [
      ['Era / Period', sp.period],
      ['Formation', sp.formation],
      ['Location', sp.location],
      ['Body Size', `${sp.lengthMeters} m long · ${sp.heightMeters} m tall`],
      ['Estimated Mass', sp.massTonnes],
      ['Taxonomy', sp.clade],
    ];

    for (const [label, value] of facts) {
      const item = el('div', 'tv-fact-item');
      item.append(el('dt', undefined, label), el('dd', undefined, value));
      dl.appendChild(item);
    }

    section.appendChild(dl);
    return section;
  }

  private buildCompletenessCard(sp: SpeciesSpec): HTMLElement {
    const allBones = Object.values(sp.bones);
    const total = allBones.length || 1;
    const foundCount = allBones.filter((b) => b.status === 'found').length;
    const partialCount = allBones.filter((b) => b.status === 'partial').length;
    const specCount = allBones.filter((b) => b.status === 'speculated').length;

    const section = el('section', 'tv-completeness-card');
    section.setAttribute('aria-labelledby', 'tv-completeness-heading');

    const top = el('div', 'tv-completeness-top');
    const headingWrap = el('div');
    const heading = el('h3', 'tv-card-heading', 'Fossil Record Completeness');
    heading.id = 'tv-completeness-heading';
    const sub = el('p', 'tv-muted-note', sp.completenessLabel);
    headingWrap.append(heading, sub);

    const pct = el('strong', 'tv-completeness-pct', `${sp.completenessPercent}%`);
    top.append(headingWrap, pct);

    const track = el('div', 'tv-stacked-bar');
    track.setAttribute('role', 'img');
    track.setAttribute(
      'aria-label',
      `Bone region breakdown: ${foundCount} found, ${partialCount} partial or referred, ${specCount} speculated out of ${allBones.length} regions.`,
    );

    const segs: Array<[string, number]> = [
      ['is-found', foundCount],
      ['is-partial', partialCount],
      ['is-speculated', specCount],
    ];
    for (const [cls, count] of segs) {
      if (count <= 0) continue;
      const seg = el('div', `tv-bar-seg ${cls}`);
      seg.style.width = `${(count / total) * 100}%`;
      track.appendChild(seg);
    }

    const breakdown = el('ul', 'tv-breakdown-legend');
    const entries: Array<[PreservationStatus, number]> = [
      ['found', foundCount],
      ['partial', partialCount],
      ['speculated', specCount],
    ];
    for (const [status, count] of entries) {
      const li = el('li', 'tv-breakdown-item');
      li.append(
        makeStatusPill(status),
        el('span', 'tv-breakdown-count', `${count} ${count === 1 ? 'region' : 'regions'}`),
      );
      breakdown.appendChild(li);
    }

    section.append(top, track, breakdown);
    return section;
  }

  private buildCatalogSection(sp: SpeciesSpec): HTMLElement {
    const allBones = Object.values(sp.bones);
    const section = el('section', 'tv-catalog-section');
    section.setAttribute('aria-labelledby', 'tv-catalog-heading');

    const header = el('div', 'tv-catalog-header');
    const headingWrap = el('div');
    const heading = el('h3', 'tv-section-heading', 'Skeletal Bones & Fossil Evidence');
    heading.id = 'tv-catalog-heading';
    const countEl = el('p', 'tv-muted-note');
    this.countEl = countEl;
    headingWrap.append(heading, countEl);
    header.appendChild(headingWrap);

    const controls = el('div', 'tv-controls');

    const filterGroup = el('div', 'tv-filter-group');
    filterGroup.setAttribute('role', 'group');
    filterGroup.setAttribute('aria-label', 'Filter bones by preservation status');

    const counts: Record<StatusFilter, number> = {
      all: allBones.length,
      found: allBones.filter((b) => b.status === 'found').length,
      partial: allBones.filter((b) => b.status === 'partial').length,
      speculated: allBones.filter((b) => b.status === 'speculated').length,
    };

    const filterDefs: Array<[StatusFilter, string]> = [
      ['all', `All (${counts.all})`],
      ['found', `Found (${counts.found})`],
      ['partial', `Partial (${counts.partial})`],
      ['speculated', `Speculated (${counts.speculated})`],
    ];

    this.filterButtons = [];
    for (const [value, label] of filterDefs) {
      const btn = el('button', 'filter-pill tv-filter-pill', label);
      btn.type = 'button';
      btn.dataset.tvFilter = value;
      btn.setAttribute('aria-pressed', String(value === this.statusFilter));
      btn.addEventListener('click', () => {
        this.statusFilter = value;
        for (const other of this.filterButtons) {
          other.setAttribute('aria-pressed', String(other === btn));
        }
        this.renderCatalogBody();
        this.onAnnounce(`Filtered bones to ${label}.`);
      });
      this.filterButtons.push(btn);
      filterGroup.appendChild(btn);
    }

    const searchWrap = el('div', 'tv-search-wrap');
    const searchLabel = el('label', 'visually-hidden', 'Search bones, specimens, or descriptions');
    searchLabel.htmlFor = 'tv-bone-search';
    const searchInput = el('input', 'tv-search-input');
    searchInput.type = 'search';
    searchInput.id = 'tv-bone-search';
    searchInput.placeholder = 'Search bones, specimens, notes...';
    searchInput.autocomplete = 'off';
    searchInput.value = this.searchQuery;
    searchInput.addEventListener('input', () => {
      this.searchQuery = searchInput.value.trim().toLowerCase();
      this.renderCatalogBody();
    });
    searchWrap.append(searchLabel, searchInput);

    const jumpNav = el('nav', 'tv-jump-nav');
    jumpNav.setAttribute('aria-label', 'Jump to anatomical region');
    this.jumpNav = jumpNav;

    controls.append(filterGroup, searchWrap);

    const catalogContainer = el('div', 'tv-catalog-body');
    this.catalogContainer = catalogContainer;

    section.append(header, controls, jumpNav, catalogContainer);
    this.renderCatalogBody();
    return section;
  }

  private renderCatalogBody(): void {
    const container = this.catalogContainer;
    if (!container) return;
    container.textContent = '';

    const allBones = Object.values(this.currentSpecies.bones);
    const filtered = allBones.filter((bone) => {
      if (this.statusFilter !== 'all' && bone.status !== this.statusFilter) return false;
      if (this.searchQuery) {
        const hay = `${bone.name} ${bone.specimen} ${bone.dimensions} ${bone.preservationNote ?? ''} ${bone.description} ${REGION_HEADINGS[bone.region]}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) return false;
      }
      return true;
    });

    if (this.countEl) {
      if (filtered.length === allBones.length) {
        this.countEl.textContent = `Showing all ${allBones.length} skeletal regions grouped from skull to hindlimb.`;
      } else {
        this.countEl.textContent = `Showing ${filtered.length} of ${allBones.length} skeletal regions.`;
      }
    }

    // Group matching bones by anatomical region
    const byRegion = new Map<BoneRegion, BoneRecord[]>();
    for (const region of REGION_ORDER) {
      const items = filtered.filter((b) => b.region === region);
      if (items.length > 0) byRegion.set(region, items);
    }

    // Update jump links
    if (this.jumpNav) {
      this.jumpNav.textContent = '';
      if (byRegion.size > 1) {
        this.jumpNav.hidden = false;
        for (const [region, items] of byRegion) {
          const btn = el('button', 'tv-jump-btn', `${REGION_SHORT_LABELS[region]} (${items.length})`);
          btn.type = 'button';
          btn.addEventListener('click', () => {
            const target = container.querySelector<HTMLElement>(`#tv-region-${region}`);
            if (!target) return;
            const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
          });
          this.jumpNav.appendChild(btn);
        }
      } else {
        this.jumpNav.hidden = true;
      }
    }

    if (filtered.length === 0) {
      const empty = el('div', 'tv-empty');
      empty.append(el('p', undefined, 'No bones match the current filter or search.'));
      const resetBtn = el('button', 'icon-btn', 'Clear Filters');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => {
        this.statusFilter = 'all';
        this.searchQuery = '';
        const input = this.container.querySelector<HTMLInputElement>('#tv-bone-search');
        if (input) input.value = '';
        for (const btn of this.filterButtons) {
          btn.setAttribute('aria-pressed', String(btn.dataset.tvFilter === 'all'));
        }
        this.renderCatalogBody();
      });
      empty.appendChild(resetBtn);
      container.appendChild(empty);
      return;
    }

    for (const [region, bones] of byRegion) {
      const regionSection = el('section', 'tv-region-section');
      regionSection.id = `tv-region-${region}`;
      regionSection.setAttribute('aria-labelledby', `tv-region-heading-${region}`);

      const regionHeader = el('div', 'tv-region-header');
      const regionTitleRow = el('div', 'tv-region-title-row');
      const h4 = el('h4', 'tv-region-heading', REGION_HEADINGS[region]);
      h4.id = `tv-region-heading-${region}`;

      const fCount = bones.filter((b) => b.status === 'found').length;
      const pCount = bones.filter((b) => b.status === 'partial').length;
      const sCount = bones.filter((b) => b.status === 'speculated').length;
      const parts: string[] = [];
      if (fCount) parts.push(`${fCount} found`);
      if (pCount) parts.push(`${pCount} partial`);
      if (sCount) parts.push(`${sCount} speculated`);
      const statsPill = el('span', 'tv-region-stats', `${bones.length} · ${parts.join(', ')}`);
      regionTitleRow.append(h4, statsPill);

      const regionDesc = el('p', 'tv-region-desc', REGION_DESCRIPTIONS[region]);
      regionHeader.append(regionTitleRow, regionDesc);

      const list = el('div', 'tv-bone-list');
      for (const bone of bones) {
        list.appendChild(this.buildBoneCard(bone));
      }

      regionSection.append(regionHeader, list);
      container.appendChild(regionSection);
    }
  }

  private buildBoneCard(bone: BoneRecord): HTMLElement {
    const card = el('article', `tv-bone-card is-${bone.status}`);
    card.dataset.tvBoneId = bone.id;

    const top = el('div', 'tv-bone-card-top');
    const titleWrap = el('div', 'tv-bone-title-wrap');
    titleWrap.append(makeStatusPill(bone.status), el('h5', 'tv-bone-name', bone.name));

    const inspectBtn = el('button', 'tv-inspect-btn', 'Inspect in 3D →');
    inspectBtn.type = 'button';
    inspectBtn.setAttribute('aria-label', `Inspect ${bone.name} in 3D view`);
    inspectBtn.addEventListener('click', () => this.onSwitchTo3D(bone.id));

    top.append(titleWrap, inspectBtn);

    const desc = el('p', 'tv-bone-desc', bone.description);

    const specs = el('dl', 'tv-bone-specs');
    const specimenItem = el('div');
    specimenItem.append(el('dt', undefined, 'Specimen / Source'), el('dd', undefined, bone.specimen));

    const dimItem = el('div');
    dimItem.append(el('dt', undefined, 'Dimensions'), el('dd', undefined, bone.dimensions));

    specs.append(specimenItem, dimItem);

    if (bone.preservationNote) {
      const noteItem = el('div');
      noteItem.append(el('dt', undefined, 'Preservation'), el('dd', undefined, bone.preservationNote));
      specs.appendChild(noteItem);
    }

    card.append(top, desc, specs);
    return card;
  }

  private buildSpeciesNav(sp: SpeciesSpec): HTMLElement {
    const nav = el('nav', 'tv-species-nav');
    nav.setAttribute('aria-label', 'Browse species');

    const idx = this.sortedSpecies.findIndex((s) => s.id === sp.id);
    const prev = idx > 0 ? this.sortedSpecies[idx - 1] : null;
    const next = idx >= 0 && idx < this.sortedSpecies.length - 1 ? this.sortedSpecies[idx + 1] : null;

    if (prev) {
      const prevBtn = el('button', 'tv-nav-card is-prev');
      prevBtn.type = 'button';
      prevBtn.append(
        el('span', 'tv-nav-label', '← Previous Species'),
        el('strong', 'tv-nav-name', prev.name),
        el('span', 'tv-nav-meta', `${prev.completenessPercent}% known · ${prev.period.replace(/\s*\(.*?\)\s*/g, '').trim()}`),
      );
      prevBtn.addEventListener('click', () => this.onSelectSpecies(prev.id));
      nav.appendChild(prevBtn);
    } else {
      nav.appendChild(el('div'));
    }

    if (next) {
      const nextBtn = el('button', 'tv-nav-card is-next');
      nextBtn.type = 'button';
      nextBtn.append(
        el('span', 'tv-nav-label', 'Next Species →'),
        el('strong', 'tv-nav-name', next.name),
        el('span', 'tv-nav-meta', `${next.completenessPercent}% known · ${next.period.replace(/\s*\(.*?\)\s*/g, '').trim()}`),
      );
      nextBtn.addEventListener('click', () => this.onSelectSpecies(next.id));
      nav.appendChild(nextBtn);
    }

    return nav;
  }
}
