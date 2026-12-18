// Agent B: cum arată `connection` în top 10 la Talent Anchor (people): direct vs colaborator comun.
import { loadData, run, q } from "./b-common";
(async () => {
  const { data } = await loadData();
  let d1 = 0, d2 = 0, dn = 0, top1d1 = 0, top1d2 = 0, ceil = 0, ceilCount = 0, directOutOfTop = 0, directTotal = 0;
  for (const t of data.talents) {
    const all = run(q({ anchorType: "talent", anchorId: t.id, limit: 1000 } as never), data).opportunities;
    const top = all.slice(0, 10);
    for (const o of top) { const d = o.connectionPaths[0]?.distance; if (d === 1) d1++; else if (d === 2) d2++; else dn++; }
    const d0 = all[0].connectionPaths[0]?.distance; if (d0 === 1) top1d1++; if (d0 === 2) top1d2++;
    if (all[0].score === 84) { ceil++; ceilCount += all.filter((o) => o.score === 84).length; }
    const direct = all.filter((o) => o.connectionPaths[0]?.distance === 1);
    directTotal += direct.length; directOutOfTop += direct.filter((o) => !top.includes(o)).length;
  }
  console.log({ top10_direct: d1, top10_via: d2, top10_none: dn, top1_direct: top1d1, top1_via: top1d2, searchesTopAt84: ceil, candidatesAt84: ceilCount, directCollaborators: directTotal, directOutsideTop10: directOutOfTop });
})();
