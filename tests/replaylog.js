// node tests/replaylog.js game.json   (one logged game, as saved under plays/ by the test page)
// rebuild a game from its log and check every throw against what was recorded
const E=require('../game/engine.js');module.exports=function(d,X){const E=X||require('../game/engine.js');const s=E.init(E.gen(d.level,d.ease)),out=[];let tr=d.tray.slice(),bad=0;
for(let i=0;i<=d.throws.length;i++){while(tr.length&&tr[0].at==i){const t=tr.shift();
 if(t.tool=='quake'){const q=[];for(let k=0;k<s.N;k++)q.push(E.isBrick(s.T[k])?Math.max(1,Math.round(s.H[k]*.2)):0);q.forEach((v,k)=>v&&E.damage(s,k,v))}
 if(t.tool=='line'){const r=E.lowest(s);for(let c=0;c<s.W;c++){const k=r*s.W+c;if(E.isBrick(s.T[k]))s.left--;s.balls+=E.plusOf(s.T[k]);s.T[k]=0;s.H[k]=0}}
 if(t.tool=='lasers')t.put.forEach(([p,k])=>s.T[p]=k);
 if(s.left&&E.lowest(s)<0){const k=Math.min(4,s.q.length);for(let j=0;j<k;j++)E.advance(s)}}
 const t=d.throws[i];if(!t||t.ticks==null)break;const hp=s.H.reduce((a,b)=>a+b,0),v=E.volley(s,t.a,t.n,t.r);if(hp!=t.hp||Math.abs(s.x-t.x)>1e-9)bad++;
 if(t.recalled){while(v.t<t.ticks)E.tick(s,v);if(v.first<0)v.first=s.x}else while(E.tick(s,v));
 const h2=s.H.reduce((a,b)=>a+b,0);if(h2!=t.hpAfter)bad++;out.push([i+1,t.n,hp,h2]);const e=E.endTurn(s,v);if(e){return{bad,end:e,out}}}
return{bad,end:'unfinished',out}};
if(require.main===module){const d=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8')),r=module.exports(d.data||d);console.log('throws replayed',r.out.length,'| mismatches',r.bad,'| ended',r.end);if(r.bad||!r.out.length)process.exit(1)}
