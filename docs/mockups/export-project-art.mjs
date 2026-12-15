// Writes src/ui/project-art.json from the mockup's drawings (age-projects.html), so the mockup stays where they're drawn.
// Run: node docs/mockups/export-project-art.mjs. BOX is each stage's bounds (getBBox over its shapes, plus 1), used to
// uncover a stage as it goes up: measure it again in a browser if a stage's shapes move.
import { readFileSync, writeFileSync } from 'node:fs';
const BOX = {"smithy":[[71,175,218,14],[83,109,194,68],[65,71,230,45],[115,29,38,148],[37,103,158,74]],"furnace":[[91,159,138,32],[109,33,102,128],[117.3,27,85.4,84],[193,59,152,130],[13,103,100,86]],"bridge":[[-1,109,362,106],[101,109,158,64],[42,109,276,50],[-1,96,362,15],[-1,35,362,63]],"ferry":[[-1,133,90,76],[105,132,242,69],[102,126,249,33],[142,53,90,100],[223,115,78,80.5]],"highPass":[[110,136.6,140,78.4],[81,125.6,202,81.4],[81,118.6,202,49.8],[13,82.9,306,91.5],[281,31,74,84]],"ashRoad":[[49,57,252,140],[-1,57,362,148.5],[-1,51,362,146.5],[146,72.2,66,51.3],[21,7,305,186]],"gorgeBridge":[[-1,35,362,100],[7,31,346,81.5],[75,53,210,90],[49,114,262,11],[83,77,202,39.3]],"oldWay":[[105,85,150,106],[40,23,280,168],[86,29,188,138],[115,123,130,92],[91.5,76,177,133]],"oldForge":[[83,92,194,97],[95,-1,170,108],[-1,23,362,189],[4,10,350,202],[58.8,117,242.4,72]]};
const html = readFileSync(new URL('./age-projects.html', import.meta.url), 'utf8');
const js = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
const { setP, S, BACK, UNDER, DONE, RUIN, FRONT } = new Function('document', `let P=0;const setP=(x)=>{P=x};${js.slice(0, js.indexOf("let cur='bridge'"))};return{setP,S,BACK,UNDER,DONE,RUIN,FRONT}`)({ getElementById: () => null });
const ID = { furnace: 'blastFurnace' };
const out = {};
// Some backgrounds change as stages go up (light through the old way's gate): [from how many stages, svg], each only when it differs.
const backOf = (k) => {
  const all = [];
  for (let h = 0; h <= 10; h++) {
    setP(h / 2);
    const svg = BACK[k]();
    if (svg !== all.at(-1)?.[1]) all.push([h % 2 ? (h - 1) / 2 + 0.001 : h / 2, svg]);
  }
  return all;
};
for (const [k, v] of Object.entries(S)) {
  const ruin = (i, at) => RUIN[k]?.[i]?.[at]?.() ?? '';
  out[ID[k] ?? k] = { back: backOf(k), under: UNDER[k]?.() ?? '', done: DONE[k]?.() ?? '', front: FRONT(k), color: v[4],
    stages: v[5].map((st, i) => ({ box: BOX[k][i], ruinBack: ruin(i, 'back'), ruinFront: ruin(i, 'front'), shapes: st[2] })) };
}
const text = JSON.stringify(out);
writeFileSync(new URL('../../src/ui/project-art.json', import.meta.url), text);
console.log(Object.keys(out).join(' '), Math.round(text.length / 1024), 'KB');
