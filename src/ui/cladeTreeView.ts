import { buildCompleteCladeTree, type CladeNode } from '../data/cladeTree';
import { getWikipediaUrl } from '../data/species';
import type { SpeciesSpec } from '../types/dino';

type CladeFilter = 'all' | 'dinosaurs' | 'marine-flying' | 'high' | 'sparse';

interface CladeTreeViewOptions {
  speciesList: SpeciesSpec[];
  onSelectSpecies: (speciesId: string) => void;
  onAnnounce: (message: string) => void;
}

const MARINE_CLADES = new Set(['mosasaurus', 'liopleurodon', 'elasmosaurus']);
const FLYING_CLADES = new Set(['quetzalcoatlus']);

function getCompletenessBand(pct: number): 'found' | 'partial' | 'speculated' {
  if (pct >= 70) return 'found';
  if (pct >= 30) return 'partial';
  return 'speculated';
}

function getSpecimenCategoryTag(sp: SpeciesSpec): 'Marine' | 'Flying' | null {
  if (MARINE_CLADES.has(sp.id) || sp.isAquatic) return 'Marine';
  if (FLYING_CLADES.has(sp.id)) return 'Flying';
  return null;
}

function shortPeriod(period: string): string {
  return period.replace(/\s*\(.*?\)\s*/g, '').trim();
}

function countCladeNodes(node: CladeNode): number {
  let total = 1;
  for (const child of node.children ?? []) {
    total += countCladeNodes(child);
  }
  return total;
}

function collectSpeciesInNode(node: CladeNode, map: Map<string, SpeciesSpec>): SpeciesSpec[] {
  const results: SpeciesSpec[] = [];
  if (node.speciesIds) {
    for (const id of node.speciesIds) {
      const sp = map.get(id);
      if (sp) results.push(sp);
    }
  }
  if (node.children) {
    for (const child of node.children) {
      results.push(...collectSpeciesInNode(child, map));
    }
  }
  return results;
}

export class CladeTreeView {
  private readonly dialog: HTMLDialogElement;
  private readonly treeContainer: HTMLDivElement;
  private readonly searchInput: HTMLInputElement;
  private readonly statsEl: HTMLElement;
  private readonly previewBar: HTMLElement;
  private readonly expandAllBtn: HTMLButtonElement;
  private readonly collapseAllBtn: HTMLButtonElement;
  private readonly speciesMap: Map<string, SpeciesSpec>;
  private readonly rootNode: CladeNode;
  private readonly onSelectSpecies: (speciesId: string) => void;
  private readonly onAnnounce: (message: string) => void;

  private activeSpeciesId: string;
  private searchQuery = '';
  private activeFilter: CladeFilter = 'all';
  private collapsedNodes = new Set<string>();
  private previewSpeciesId: string | null = null;

  constructor(options: CladeTreeViewOptions) {
    this.speciesMap = new Map(options.speciesList.map((s) => [s.id, s]));
    this.rootNode = buildCompleteCladeTree(options.speciesList);
    this.onSelectSpecies = options.onSelectSpecies;
    this.onAnnounce = options.onAnnounce;
    this.activeSpeciesId = options.speciesList[0]?.id ?? '';
    this.previewSpeciesId = this.activeSpeciesId;

    const dialog = document.getElementById('clade-tree-dialog');
    const treeContainer = document.getElementById('clade-tree-container');
    const searchInput = document.getElementById('clade-search-input');
    const statsEl = document.getElementById('clade-tree-stats');
    const previewBar = document.getElementById('clade-preview-bar');
    const expandAllBtn = document.getElementById('clade-expand-all-btn');
    const collapseAllBtn = document.getElementById('clade-collapse-all-btn');

    if (
      !(dialog instanceof HTMLDialogElement) ||
      !(treeContainer instanceof HTMLDivElement) ||
      !(searchInput instanceof HTMLInputElement) ||
      !statsEl ||
      !previewBar ||
      !(expandAllBtn instanceof HTMLButtonElement) ||
      !(collapseAllBtn instanceof HTMLButtonElement)
    ) {
      throw new Error('Missing required clade tree dialog elements');
    }

    this.dialog = dialog;
    this.treeContainer = treeContainer;
    this.searchInput = searchInput;
    this.statsEl = statsEl;
    this.previewBar = previewBar;
    this.expandAllBtn = expandAllBtn;
    this.collapseAllBtn = collapseAllBtn;

    this.bindEvents();
  }

  private bindEvents(): void {
    // Fallback light-dismiss for browsers lacking <dialog closedby="any"> (e.g. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent): boolean => {
        const r = this.dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      this.dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e);
      });
      this.dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) {
          this.dialog.close();
        }
      });
    }

    this.dialog.addEventListener('close', () => {
      // Clear returnValue per modern dialog guidance so stale values do not leak
      this.dialog.returnValue = '';
    });

    this.searchInput.addEventListener('input', () => {
      this.searchQuery = this.searchInput.value.trim().toLowerCase();
      this.render();
    });

    for (const pill of this.dialog.querySelectorAll<HTMLButtonElement>('[data-clade-filter]')) {
      pill.addEventListener('click', () => {
        this.activeFilter = (pill.dataset.cladeFilter as CladeFilter) ?? 'all';
        for (const other of this.dialog.querySelectorAll<HTMLButtonElement>('[data-clade-filter]')) {
          other.setAttribute('aria-pressed', other === pill ? 'true' : 'false');
        }
        this.render();
      });
    }

    this.expandAllBtn.addEventListener('click', () => {
      this.collapsedNodes.clear();
      this.render();
      this.onAnnounce('Expanded all clades.');
    });

    this.collapseAllBtn.addEventListener('click', () => {
      this.collapsedNodes.clear();
      const collapseDescendants = (node: CladeNode, depth: number): void => {
        // Keep root and immediate major clades visible so the tree never collapses to a single dot
        if (depth >= 2 && node.children && node.children.length > 0) {
          this.collapsedNodes.add(node.id);
        }
        if (node.children) {
          for (const child of node.children) collapseDescendants(child, depth + 1);
        }
      };
      collapseDescendants(this.rootNode, 0);
      this.render();
      this.onAnnounce('Collapsed sub-clades to major branches.');
    });
  }

  public setActiveSpecies(speciesId: string): void {
    this.activeSpeciesId = speciesId;
    this.previewSpeciesId = speciesId;
    if (this.dialog.open) {
      this.render();
    }
  }

  public open(currentSpeciesId?: string): void {
    if (currentSpeciesId) {
      this.activeSpeciesId = currentSpeciesId;
      this.previewSpeciesId = currentSpeciesId;
    }
    this.ensureSpeciesBranchExpanded(this.activeSpeciesId);
    this.render();
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
    // Scroll the currently viewed specimen into view inside the cladogram canvas
    requestAnimationFrame(() => {
      const currentBtn = this.treeContainer.querySelector<HTMLButtonElement>(
        '.clade-specimen-btn[aria-current="true"]',
      );
      currentBtn?.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'center' });
    });
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  private ensureSpeciesBranchExpanded(speciesId: string): void {
    const path: string[] = [];
    const findPath = (node: CladeNode): boolean => {
      path.push(node.id);
      if (node.speciesIds?.includes(speciesId)) return true;
      if (node.children) {
        for (const child of node.children) {
          if (findPath(child)) return true;
        }
      }
      path.pop();
      return false;
    };
    if (findPath(this.rootNode)) {
      for (const id of path) {
        this.collapsedNodes.delete(id);
      }
    }
  }

  private matchesFilter(sp: SpeciesSpec, ancestorMatchedQuery: boolean): boolean {
    const isNonDino = MARINE_CLADES.has(sp.id) || FLYING_CLADES.has(sp.id) || Boolean(sp.isAquatic);

    if (this.activeFilter === 'dinosaurs' && isNonDino) return false;
    if (this.activeFilter === 'marine-flying' && !isNonDino) return false;
    if (this.activeFilter === 'high' && sp.completenessPercent < 65) return false;
    if (this.activeFilter === 'sparse' && sp.completenessPercent >= 25) return false;

    if (!this.searchQuery || ancestorMatchedQuery) return true;

    const haystack = [sp.name, sp.scientificName, sp.clade, sp.period, sp.location, sp.formation]
      .join(' ')
      .toLowerCase();
    return haystack.includes(this.searchQuery);
  }

  private filterNode(node: CladeNode, ancestorMatchedQuery: boolean): CladeNode | null {
    const q = this.searchQuery;
    const nodeText = `${node.name} ${node.subtitle ?? ''}`.toLowerCase();
    const selfMatchesQuery = Boolean(q && nodeText.includes(q));
    const querySatisfied = ancestorMatchedQuery || selfMatchesQuery;

    const keptSpeciesIds = (node.speciesIds ?? []).filter((id) => {
      const sp = this.speciesMap.get(id);
      return sp ? this.matchesFilter(sp, querySatisfied) : false;
    });

    const keptChildren: CladeNode[] = [];
    for (const child of node.children ?? []) {
      const filteredChild = this.filterNode(child, querySatisfied);
      if (filteredChild) keptChildren.push(filteredChild);
    }

    if (keptSpeciesIds.length === 0 && keptChildren.length === 0) {
      return null;
    }

    return {
      ...node,
      speciesIds: keptSpeciesIds,
      children: keptChildren,
    };
  }

  private renderPreviewBar(): void {
    const sp = this.previewSpeciesId ? this.speciesMap.get(this.previewSpeciesId) : undefined;
    this.previewBar.textContent = '';
    if (!sp) {
      const hint = document.createElement('p');
      hint.className = 'clade-preview-hint';
      hint.textContent = 'Hover or focus a specimen to preview details. Click to load it in the 3D viewport.';
      this.previewBar.appendChild(hint);
      return;
    }

    const band = getCompletenessBand(sp.completenessPercent);
    const meta = document.createElement('div');
    meta.className = 'clade-preview-meta';

    const titleLine = document.createElement('div');
    titleLine.className = 'clade-preview-title-row';

    const name = document.createElement('strong');
    name.className = 'clade-preview-name';
    name.textContent = sp.name;

    const sci = document.createElement('span');
    sci.className = 'clade-preview-sci';
    sci.textContent = sp.scientificName;

    const pill = document.createElement('span');
    pill.className = `status-pill is-${band}`;
    pill.textContent = `${sp.completenessPercent}% known`;

    titleLine.append(name, sci, pill);

    const details = document.createElement('p');
    details.className = 'clade-preview-details';
    details.textContent = `${sp.clade} · ${sp.period} · ${sp.lengthMeters} m · ${sp.location} · ${sp.primarySpecimen}`;

    meta.append(titleLine, details);

    const actions = document.createElement('div');
    actions.className = 'clade-preview-actions';

    const wikiLink = document.createElement('a');
    wikiLink.className = 'wiki-link wiki-link-bar';
    wikiLink.href = getWikipediaUrl(sp);
    wikiLink.target = '_blank';
    wikiLink.rel = 'noopener noreferrer';
    wikiLink.setAttribute('aria-label', `Read about ${sp.name} on Wikipedia (opens in a new tab)`);
    const wikiText = document.createElement('span');
    wikiText.textContent = 'Wikipedia';
    const wikiArrow = document.createElement('span');
    wikiArrow.setAttribute('aria-hidden', 'true');
    wikiArrow.textContent = '↗';
    wikiLink.append(wikiText, wikiArrow);

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'clade-load-btn';
    actionBtn.textContent = sp.id === this.activeSpeciesId ? 'Currently Viewing' : 'Inspect in 3D';
    actionBtn.addEventListener('click', () => {
      if (sp.id !== this.activeSpeciesId) {
        this.onSelectSpecies(sp.id);
      }
      this.close();
    });

    actions.append(wikiLink, actionBtn);
    this.previewBar.append(meta, actions);
  }

  private renderSpecimenItem(sp: SpeciesSpec): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'clade-branch-item clade-leaf-item';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clade-specimen-btn';
    const band = getCompletenessBand(sp.completenessPercent);
    btn.dataset.band = band;
    btn.dataset.speciesId = sp.id;
    if (sp.id === this.activeSpeciesId) {
      btn.setAttribute('aria-current', 'true');
    }

    const topRow = document.createElement('div');
    topRow.className = 'clade-specimen-top';

    const nameEl = document.createElement('span');
    nameEl.className = 'clade-specimen-name';
    nameEl.textContent = sp.name;

    const pctEl = document.createElement('span');
    pctEl.className = `status-pill is-${band} clade-pct-pill`;
    pctEl.textContent = `${sp.completenessPercent}%`;

    topRow.append(nameEl, pctEl);

    const subRow = document.createElement('div');
    subRow.className = 'clade-specimen-sub';

    const periodEl = document.createElement('span');
    periodEl.className = 'clade-specimen-period';
    periodEl.textContent = shortPeriod(sp.period);
    subRow.appendChild(periodEl);

    const tag = getSpecimenCategoryTag(sp);
    if (tag) {
      const tagEl = document.createElement('span');
      tagEl.className = `clade-habitat-tag is-${tag.toLowerCase()}`;
      tagEl.textContent = tag;
      subRow.appendChild(tagEl);
    }

    if (sp.id === this.activeSpeciesId) {
      const activeTag = document.createElement('span');
      activeTag.className = 'clade-current-tag';
      activeTag.textContent = 'Viewing';
      subRow.appendChild(activeTag);
    }

    const bar = document.createElement('div');
    bar.className = 'clade-mini-bar';
    bar.setAttribute('aria-hidden', 'true');
    const barFill = document.createElement('span');
    barFill.className = `clade-mini-fill is-${band}`;
    barFill.style.width = `${sp.completenessPercent}%`;
    bar.appendChild(barFill);

    btn.append(topRow, subRow, bar);

    const updatePreview = (): void => {
      if (this.previewSpeciesId !== sp.id) {
        this.previewSpeciesId = sp.id;
        this.renderPreviewBar();
      }
    };

    btn.addEventListener('mouseenter', updatePreview);
    btn.addEventListener('focus', updatePreview);
    btn.addEventListener('click', () => {
      this.onSelectSpecies(sp.id);
      this.close();
    });

    li.appendChild(btn);
    return li;
  }

  private renderCladeNode(node: CladeNode, depth: number, forceExpand: boolean): HTMLLIElement {
    const li = document.createElement('li');
    li.className = depth === 0 ? 'clade-root-item' : 'clade-branch-item';

    const allSpecies = collectSpeciesInNode(node, this.speciesMap);
    const avgPct =
      allSpecies.length > 0
        ? Math.round(allSpecies.reduce((acc, s) => acc + s.completenessPercent, 0) / allSpecies.length)
        : 0;

    const hasChildren = (node.children?.length ?? 0) > 0 || (node.speciesIds?.length ?? 0) > 0;
    const isCollapsed = !forceExpand && depth > 0 && this.collapsedNodes.has(node.id);

    const branchWrap = document.createElement('div');
    branchWrap.className = 'clade-node-row';

    const card = document.createElement('div');
    card.className = depth === 0 ? 'clade-card is-root' : 'clade-card';

    const headerBtn = hasChildren ? document.createElement('button') : document.createElement('div');
    if (headerBtn instanceof HTMLButtonElement) {
      headerBtn.type = 'button';
      headerBtn.className = 'clade-card-toggle';
      headerBtn.setAttribute('aria-expanded', String(!isCollapsed));
      headerBtn.addEventListener('click', () => {
        if (this.collapsedNodes.has(node.id)) {
          this.collapsedNodes.delete(node.id);
        } else {
          this.collapsedNodes.add(node.id);
        }
        this.render();
      });
    } else {
      headerBtn.className = 'clade-card-toggle';
    }

    const titleRow = document.createElement('div');
    titleRow.className = 'clade-card-title-row';

    const nameEl = document.createElement('span');
    nameEl.className = 'clade-card-name';
    nameEl.textContent = node.name;

    if (node.note) {
      const debateBadge = document.createElement('span');
      debateBadge.className = 'clade-note-badge';
      debateBadge.title = node.note;
      debateBadge.textContent = '?';
      debateBadge.setAttribute('aria-label', node.note);
      nameEl.append(' ', debateBadge);
    }

    const countEl = document.createElement('span');
    countEl.className = 'clade-card-count';
    countEl.textContent = `${allSpecies.length} · ${avgPct}%`;
    countEl.title = `${allSpecies.length} specimen${allSpecies.length === 1 ? '' : 's'}, average ${avgPct}% skeleton completeness`;

    titleRow.append(nameEl, countEl);
    headerBtn.appendChild(titleRow);

    if (node.subtitle) {
      const sub = document.createElement('span');
      sub.className = 'clade-card-sub';
      sub.textContent = node.subtitle;
      headerBtn.appendChild(sub);
    }

    if (isCollapsed) {
      const collapsedHint = document.createElement('span');
      collapsedHint.className = 'clade-collapsed-hint';
      collapsedHint.textContent = `+${allSpecies.length} hidden`;
      headerBtn.appendChild(collapsedHint);
    }

    card.appendChild(headerBtn);
    branchWrap.appendChild(card);

    if (hasChildren && !isCollapsed) {
      const list = document.createElement('ul');
      list.className = 'clade-children';

      for (const spId of node.speciesIds ?? []) {
        const sp = this.speciesMap.get(spId);
        if (sp) list.appendChild(this.renderSpecimenItem(sp));
      }

      for (const child of node.children ?? []) {
        list.appendChild(this.renderCladeNode(child, depth + 1, forceExpand));
      }

      branchWrap.appendChild(list);
    }

    li.appendChild(branchWrap);
    return li;
  }

  public render(): void {
    const isFiltering = Boolean(this.searchQuery) || this.activeFilter !== 'all';
    const filteredRoot = isFiltering ? this.filterNode(this.rootNode, false) : this.rootNode;

    this.treeContainer.textContent = '';

    const totalCount = this.speciesMap.size;
    if (!filteredRoot) {
      this.statsEl.textContent = `0 of ${totalCount} specimens match`;
      const empty = document.createElement('div');
      empty.className = 'clade-empty';
      const title = document.createElement('p');
      title.textContent = 'No specimens match the current search or filter.';
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'icon-btn';
      resetBtn.textContent = 'Reset filters';
      resetBtn.addEventListener('click', () => {
        this.searchQuery = '';
        this.searchInput.value = '';
        this.activeFilter = 'all';
        for (const pill of this.dialog.querySelectorAll<HTMLButtonElement>('[data-clade-filter]')) {
          pill.setAttribute('aria-pressed', pill.dataset.cladeFilter === 'all' ? 'true' : 'false');
        }
        this.render();
      });
      empty.append(title, resetBtn);
      this.treeContainer.appendChild(empty);
      this.renderPreviewBar();
      return;
    }

    const visibleSpecies = collectSpeciesInNode(filteredRoot, this.speciesMap);
    const avgPct =
      visibleSpecies.length > 0
        ? Math.round(
            visibleSpecies.reduce((acc, s) => acc + s.completenessPercent, 0) /
              visibleSpecies.length,
          )
        : 0;

    const cladeCount = countCladeNodes(this.rootNode);
    this.statsEl.textContent = isFiltering
      ? `${visibleSpecies.length} of ${totalCount} specimens · avg ${avgPct}% known`
      : `${totalCount} specimens across ${cladeCount} clades · avg ${avgPct}% known`;

    const rootList = document.createElement('ul');
    rootList.className = 'clade-tree';
    rootList.setAttribute('aria-label', 'Phylogenetic clade tree of specimens');
    rootList.appendChild(this.renderCladeNode(filteredRoot, 0, isFiltering));
    this.treeContainer.appendChild(rootList);

    this.renderPreviewBar();
  }
}
