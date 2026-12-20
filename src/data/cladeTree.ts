import type { SpeciesSpec } from '../types/dino';

export interface CladeNode {
  id: string;
  name: string;
  subtitle?: string;
  /** Optional short scientific caveat shown as a tooltip/subtitle when clade placement is debated */
  note?: string;
  /** Species IDs attached directly to this clade (leaf specimens) */
  speciesIds?: string[];
  /** Nested child clades */
  children?: CladeNode[];
}

export const CLADE_TREE: CladeNode = {
  id: 'diapsida',
  name: 'Diapsida',
  subtitle: 'Mesozoic reptiles represented in PaleoBone 3D',
  children: [
    {
      id: 'lepidosauromorpha',
      name: 'Lepidosauromorpha',
      subtitle: 'Lizards, snakes & marine mosasaurs',
      children: [
        {
          id: 'mosasauridae',
          name: 'Mosasauridae',
          subtitle: 'Squamata · Marine',
          speciesIds: ['mosasaurus'],
        },
      ],
    },
    {
      id: 'sauropterygia',
      name: 'Plesiosauria',
      subtitle: 'Sauropterygia · Marine reptiles',
      note: 'Placement of Sauropterygia within Diapsida is debated across studies.',
      children: [
        {
          id: 'pliosauridae',
          name: 'Pliosauridae',
          subtitle: 'Short-necked apex predators',
          speciesIds: ['liopleurodon'],
        },
        {
          id: 'elasmosauridae',
          name: 'Elasmosauridae',
          subtitle: 'Extreme long-necked swimmers',
          speciesIds: ['elasmosaurus'],
        },
      ],
    },
    {
      id: 'ornithodira',
      name: 'Ornithodira',
      subtitle: 'Archosauria · Pterosaurs & dinosaurs',
      children: [
        {
          id: 'pterosauria',
          name: 'Pterosauria',
          subtitle: 'Azhdarchidae · Flying reptiles',
          speciesIds: ['quetzalcoatlus'],
        },
        {
          id: 'dinosauria',
          name: 'Dinosauria',
          subtitle: 'Non-avian dinosaurs',
          children: [
            {
              id: 'ornithischia',
              name: 'Ornithischia',
              subtitle: 'Bird-hipped herbivores',
              children: [
                {
                  id: 'thyreophora',
                  name: 'Thyreophora',
                  subtitle: 'Armored dinosaurs',
                  children: [
                    {
                      id: 'stegosauria',
                      name: 'Stegosauria',
                      subtitle: 'Dorsal-plated browsers',
                      speciesIds: ['dacentrurus', 'stegosaurus'],
                    },
                    {
                      id: 'ankylosauria',
                      name: 'Ankylosauria',
                      subtitle: 'Heavy osteoderm armor',
                      children: [
                        {
                          id: 'nodosauridae',
                          name: 'Nodosauridae',
                          subtitle: 'Spiked shoulders, no tail club',
                          speciesIds: ['sauropelta'],
                        },
                        {
                          id: 'ankylosauridae',
                          name: 'Ankylosauridae',
                          subtitle: 'Broad skulls & tail clubs',
                          speciesIds: ['ankylosaurus', 'euoplocephalus'],
                        },
                      ],
                    },
                  ],
                },
                {
                  id: 'cerapoda',
                  name: 'Cerapoda',
                  subtitle: 'Ornithopods & marginocephalians',
                  children: [
                    {
                      id: 'hadrosauridae',
                      name: 'Hadrosauridae',
                      subtitle: 'Ornithopoda · Duck-billed',
                      speciesIds: ['parasaurolophus'],
                    },
                    {
                      id: 'marginocephalia',
                      name: 'Marginocephalia',
                      subtitle: 'Cranial domes & frills',
                      children: [
                        {
                          id: 'pachycephalosauria',
                          name: 'Pachycephalosauria',
                          subtitle: 'Dome-headed bipeds',
                          speciesIds: ['pachycephalosaurus'],
                        },
                        {
                          id: 'ceratopsia',
                          name: 'Ceratopsia',
                          subtitle: 'Horned & frilled dinosaurs',
                          children: [
                            {
                              id: 'protoceratopsidae',
                              name: 'Protoceratopsidae',
                              subtitle: 'Basal frilled ceratopsians',
                              speciesIds: ['protoceratops'],
                            },
                            {
                              id: 'centrosaurinae',
                              name: 'Centrosaurinae',
                              subtitle: 'Ceratopsidae · Ornate frills & nasal horns',
                              speciesIds: ['diabloceratops'],
                            },
                            {
                              id: 'chasmosaurinae',
                              name: 'Chasmosaurinae',
                              subtitle: 'Ceratopsidae · Long frills',
                              speciesIds: ['triceratops'],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              id: 'saurischia',
              name: 'Saurischia',
              subtitle: 'Lizard-hipped dinosaurs',
              children: [
                {
                  id: 'herrerasauridae',
                  name: 'Herrerasauridae',
                  subtitle: 'Early Late Triassic carnivores',
                  note: 'Debated placement: recovered variously as basal saurischians or very early theropods.',
                  speciesIds: ['staurikosaurus'],
                },
                {
                  id: 'sauropodomorpha',
                  name: 'Sauropodomorpha',
                  subtitle: 'Long-necked herbivores',
                  children: [
                    {
                      id: 'plateosauridae',
                      name: 'Plateosauridae',
                      subtitle: 'Late Triassic prosauropods',
                      speciesIds: ['plateosaurus'],
                    },
                    {
                      id: 'sauropoda',
                      name: 'Sauropoda',
                      subtitle: 'Columnar-limbed giants',
                      children: [
                        {
                          id: 'diplodocoidea',
                          name: 'Diplodocoidea',
                          subtitle: 'Slender, whip-tailed sauropods',
                          children: [
                            {
                              id: 'rebbachisauridae',
                              name: 'Rebbachisauridae',
                              subtitle: 'Tall-spined diplodocoids',
                              note: 'Carpenter (2018) reclassified Maraapunisaurus as a basal rebbachisaurid based on Cope’s 1878 sketch.',
                              speciesIds: ['maraapunisaurus'],
                            },
                            {
                              id: 'dicraeosauridae',
                              name: 'Dicraeosauridae',
                              subtitle: 'Tall bifurcated neural spines',
                              speciesIds: ['amargasaurus'],
                            },
                            {
                              id: 'diplodocidae',
                              name: 'Diplodocidae',
                              subtitle: 'Elongated low-grazing giants',
                              speciesIds: ['diplodocus'],
                            },
                          ],
                        },
                        {
                          id: 'titanosauriformes',
                          name: 'Titanosauriformes',
                          subtitle: 'Macronaria · Deep-chested giants',
                          children: [
                            {
                              id: 'brachiosauridae',
                              name: 'Brachiosauridae',
                              subtitle: 'Giraffe-like high browsers',
                              speciesIds: ['brachiosaurus', 'giraffatitan'],
                            },
                            {
                              id: 'somphospondyli',
                              name: 'Somphospondyli',
                              subtitle: 'Pneumatized colossal sauropods',
                              speciesIds: ['sauroposeidon'],
                              children: [
                                {
                                  id: 'lognkosauria',
                                  name: 'Titanosauria · Lognkosauria',
                                  subtitle: 'Widest-bodied land giants',
                                  speciesIds: ['argentinosaurus'],
                                },
                              ],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
                {
                  id: 'theropoda',
                  name: 'Theropoda',
                  subtitle: 'Bipedal carnivorous (and secondary herbivorous) dinosaurs',
                  children: [
                    {
                      id: 'early-neotheropoda',
                      name: 'Early Neotheropoda',
                      subtitle: 'Early Jurassic crested theropods',
                      note: 'Debated placement: sometimes recovered in Dilophosauridae or as a stem averostran.',
                      speciesIds: ['cryolophosaurus'],
                    },
                    {
                      id: 'ceratosauria',
                      name: 'Ceratosauria',
                      subtitle: 'Horned & slender southern theropods',
                      children: [
                        {
                          id: 'abelisauridae',
                          name: 'Abelisauridae',
                          subtitle: 'Short-armed apex predators',
                          speciesIds: ['carnotaurus', 'rajasaurus'],
                        },
                        {
                          id: 'noasauridae',
                          name: 'Noasauridae',
                          subtitle: 'Small slender ceratosaurs',
                          speciesIds: ['masiakasaurus'],
                        },
                      ],
                    },
                    {
                      id: 'tetanurae',
                      name: 'Tetanurae',
                      subtitle: 'Stiff-tailed derived theropods',
                      speciesIds: ['monolophosaurus'],
                      note: 'Monolophosaurus is placed as a basal tetanuran of uncertain closer affinity.',
                      children: [
                        {
                          id: 'megalosauroidea',
                          name: 'Megalosauroidea',
                          subtitle: 'Early large predators & fish-eaters',
                          children: [
                            {
                              id: 'megalosauridae',
                              name: 'Megalosauridae',
                              subtitle: 'Classic Jurassic theropods',
                              speciesIds: ['megalosaurus', 'torvosaurus'],
                            },
                            {
                              id: 'spinosauridae',
                              name: 'Spinosauridae',
                              subtitle: 'Semi-aquatic sail-backed theropods',
                              speciesIds: ['ichthyovenator', 'irritator', 'spinosaurus'],
                            },
                          ],
                        },
                        {
                          id: 'allosauroidea',
                          name: 'Allosauroidea',
                          subtitle: 'Carnosauria · Broad-skulled hunters',
                          children: [
                            {
                              id: 'allosauridae',
                              name: 'Allosauridae',
                              subtitle: 'Late Jurassic apex carnivores',
                              speciesIds: ['allosaurus'],
                            },
                            {
                              id: 'carcharodontosauridae',
                              name: 'Carcharodontosauridae',
                              subtitle: 'Blade-toothed Cretaceous giants',
                              speciesIds: ['carcharodontosaurus'],
                            },
                          ],
                        },
                        {
                          id: 'coelurosauria',
                          name: 'Coelurosauria',
                          subtitle: 'Feathered & tyrannosauroid lineages',
                          children: [
                            {
                              id: 'megaraptora',
                              name: 'Megaraptora',
                              subtitle: 'Long-clawed Southern hunters',
                              note: 'Debated placement: commonly placed inside Coelurosauria near Tyrannosauroidea, though some studies favor Allosauroidea.',
                              speciesIds: ['maip', 'megaraptor'],
                            },
                            {
                              id: 'ornithomimosauria',
                              name: 'Ornithomimosauria',
                              subtitle: 'Ostrich-like beaked theropods',
                              speciesIds: ['deinocheirus'],
                            },
                            {
                              id: 'tyrannosauroidea',
                              name: 'Tyrannosauroidea',
                              subtitle: 'Bone-crushing apex predators',
                              speciesIds: ['dryptosaurus'],
                              children: [
                                {
                                  id: 'tyrannosauridae',
                                  name: 'Tyrannosauridae',
                                  subtitle: 'Massive Late Cretaceous tyrants',
                                  speciesIds: ['tyrannosaurus'],
                                },
                              ],
                            },
                            {
                              id: 'maniraptora',
                              name: 'Maniraptora',
                              subtitle: 'Bird-line derived theropods',
                              children: [
                                {
                                  id: 'therizinosauria',
                                  name: 'Therizinosauria',
                                  subtitle: 'Herbivorous giant-clawed theropods',
                                  speciesIds: ['therizinosaurus'],
                                },
                                {
                                  id: 'oviraptorosauria',
                                  name: 'Oviraptorosauria',
                                  subtitle: 'Beaked feathered omnivores',
                                  speciesIds: ['gigantoraptor'],
                                },
                                {
                                  id: 'dromaeosauridae',
                                  name: 'Dromaeosauridae',
                                  subtitle: 'Sickle-clawed raptors',
                                  speciesIds: ['utahraptor', 'velociraptor'],
                                },
                              ],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

function collectIds(node: CladeNode, out: Set<string>): void {
  if (node.speciesIds) {
    for (const id of node.speciesIds) out.add(id);
  }
  if (node.children) {
    for (const child of node.children) collectIds(child, out);
  }
}

/**
 * Returns CLADE_TREE enriched with a fallback branch if any species in
 * `speciesList` has not been mapped yet, guaranteeing all specimens appear.
 */
export function buildCompleteCladeTree(speciesList: SpeciesSpec[]): CladeNode {
  const mapped = new Set<string>();
  collectIds(CLADE_TREE, mapped);
  const unmapped = speciesList.filter((sp) => !mapped.has(sp.id)).map((sp) => sp.id);
  if (unmapped.length === 0) return CLADE_TREE;

  return {
    ...CLADE_TREE,
    children: [
      ...(CLADE_TREE.children ?? []),
      {
        id: 'unclassified',
        name: 'Newly Added Specimens',
        subtitle: 'Awaiting clade assignment',
        speciesIds: unmapped,
      },
    ],
  };
}
