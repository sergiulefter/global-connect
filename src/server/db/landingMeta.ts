import { buildMeta } from "../../app/api/meta/meta";
import { loadDataset } from "./seedFiles";
import { sorted } from "./snapshot";

/** Build the public tour from the bundled Dataset, without a Store connection. */
export function landingMeta() {
  const data = sorted(loadDataset("data/seed"));
  const meta = buildMeta({ data, dataVersion: 1, pendingProposalCount: 0 });
  const hidden = new Set(["tal_theo_zeciu", "tal_albert_nbn", "tal_iraffael"]);
  meta.talents = meta.talents.filter(t => !hidden.has(t.id));
  const excluded = new Set(meta.projects
    .filter(p => p.brandId || /theo\s*zeciu|albert\s*nbn|iraffael|iraphahell/i.test(p.title))
    .map(p => p.id));
  // Parents may sort after their children. Remove the entire hidden subtree.
  let previous;
  do {
    previous = excluded.size;
    for (const p of meta.projects) if (p.parentId && excluded.has(p.parentId)) excluded.add(p.id);
  } while (previous !== excluded.size);
  meta.projects = meta.projects.filter(p => !excluded.has(p.id))
    .map(p => ({ ...p, talentIds: p.talentIds.filter(id => !hidden.has(id)) }));
  meta.brands = [];
  return meta;
}
