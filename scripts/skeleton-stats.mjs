import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';

const args = process.argv.slice(2);
const showBreakdown = args.includes('--breakdown');
const requestedIds = args.filter((arg) => arg !== '--breakdown');

const rootDir = resolve(process.cwd());
const skeletonBuilderPath = join(rootDir, 'src/three/skeletonBuilder.ts');
const speciesPath = join(rootDir, 'src/data/species.ts');

const tempDir = mkdtempSync(join(tmpdir(), 'dino-stats-'));
const entryFile = join(tempDir, 'entry.ts');
const bundleFile = join(tempDir, 'bundle.mjs');

const entrySource = `
import { buildSkeleton } from ${JSON.stringify(skeletonBuilderPath)};
import { SPECIES_LIST } from ${JSON.stringify(speciesPath)};

export function runStats(ids, breakdown) {
  const targets =
    ids.length > 0
      ? ids.map((id) => {
          const match = SPECIES_LIST.find((s) => s.id === id);
          if (!match) {
            throw new Error(\`Unknown species id: \${id}\`);
          }
          return match;
        })
      : SPECIES_LIST;

  const summaryRows = [];
  for (const species of targets) {
    const built = buildSkeleton(species);
    let meshes = 0;
    let boneMeshes = 0;
    let tris = 0;
    const perBone = new Map();

    built.root.traverse((obj) => {
      if (!obj.isMesh) return;
      meshes += 1;
      const g = obj.geometry;
      const triCount = Math.round(
        g.index ? g.index.count / 3 : g.attributes.position.count / 3,
      );
      tris += triCount;
      const boneId = obj.userData?.boneId;
      if (boneId) {
        boneMeshes += 1;
        perBone.set(boneId, (perBone.get(boneId) ?? 0) + triCount);
      }
    });

    summaryRows.push({
      id: species.id,
      meshes,
      boneMeshes,
      tris,
      minY: Number(built.bounds.min.y.toFixed(4)),
      maxY: Number(built.bounds.max.y.toFixed(4)),
    });

    if (breakdown) {
      const boneRows = [...perBone.entries()]
        .map(([boneId, boneTris]) => ({ boneId, tris: boneTris }))
        .sort((a, b) => b.tris - a.tris);
      console.log(\`\\nPer-bone breakdown for \${species.id} (\${tris} tris, \${meshes} meshes):\`);
      console.table(boneRows);
    }

    built.dispose();
  }

  console.table(summaryRows);
  if (summaryRows.length > 1) {
    const totalTris = summaryRows.reduce((acc, r) => acc + r.tris, 0);
    const totalMeshes = summaryRows.reduce((acc, r) => acc + r.meshes, 0);
    const minTris = Math.min(...summaryRows.map((r) => r.tris));
    const maxTris = Math.max(...summaryRows.map((r) => r.tris));
    const minMeshes = Math.min(...summaryRows.map((r) => r.meshes));
    const maxMeshes = Math.max(...summaryRows.map((r) => r.meshes));
    console.log(
      \`Summary (\${summaryRows.length} species): avg \${Math.round(totalTris / summaryRows.length)} tris (min \${minTris}, max \${maxTris}), avg \${Math.round(totalMeshes / summaryRows.length)} meshes (min \${minMeshes}, max \${maxMeshes})\`,
    );
  }
}
`;

try {
  writeFileSync(entryFile, entrySource, 'utf8');
  const bundle = await rolldown({ input: entryFile, platform: 'node' });
  const { output } = await bundle.generate({ format: 'esm' });
  writeFileSync(bundleFile, output[0].code, 'utf8');
  await bundle.close();

  const mod = await import(pathToFileURL(bundleFile).href);
  mod.runStats(requestedIds, showBreakdown);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
