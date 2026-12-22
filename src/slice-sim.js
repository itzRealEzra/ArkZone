import { WORLD, MAPS, DIFFICULTIES, OPERATORS, ENEMIES } from './slice-data.js';

const STEP = 1 / 60;
export const SLICE_WAVE_TIMING = Object.freeze({ initial:12, intermission:7 });
const FACING_DEADBAND = 6;
const EPS = 1e-8;
const range2 = (x, y, u, v) => (x-u)**2 + (y-v)**2;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const reject = (code, reason) => ({ ok: false, code, reason });

function preparePath(path) {
  let length = 0;
  const segments = path.points.slice(1).map(([bx, by], i) => {
    const [ax, ay] = path.points[i], dx = bx - ax, dy = by - ay;
    const start = length, size = Math.hypot(dx, dy);
    length += size;
    return { ax, ay, dx, dy, start, size };
  });
  return { id:path.id, segments, length };
}
function nearPath(x, y, r, paths) {
  return paths.some(path => path.segments.some(s => {
    const p = clamp(((x-s.ax)*s.dx + (y-s.ay)*s.dy)/(s.size*s.size), 0, 1);
    return range2(x,y,s.ax+p*s.dx,s.ay+p*s.dy) < r*r;
  }));
}
function atDistance(path, distance) {
  const s = path.segments.find(v => distance < v.start+v.size) ?? path.segments.at(-1);
  const t = clamp((distance-s.start)/s.size, 0, 1);
  return [s.ax+s.dx*t,s.ay+s.dy*t];
}
function compileWave(groups, nPaths) {
  return groups.flatMap((g,j) => Array.from({ length:g.count }, (_,i) => ({
    type:g.type, at:g.at+g.interval*i, route:g.route==='alternate' ? i%nPaths : g.route,
    serial:j*100+i
  }))).sort((a,b) => a.at-b.at || a.serial-b.serial);
}
function summarizeWave(queue, paths, wave) {
  const counts = new Map();
  const routeCounts = paths.map(path => ({ routeId: path.id, count: 0 }));
  for (const entry of queue) {
    counts.set(entry.type, (counts.get(entry.type) ?? 0) + 1);
    routeCounts[entry.route].count++;
  }
  const groups = [...counts].map(([type,count]) => Object.freeze({ type, count }));
  const boss = counts.has('boss');
  return Object.freeze({
    wave, total: queue.length, groups: Object.freeze(groups),
    routeCounts: Object.freeze(routeCounts.map(entry => Object.freeze(entry))),
    boss, bossPhaseCount: boss ? 2 : 0,
    firstSpawnAt: queue.at(0)?.at ?? 0,
    lastSpawnAt: queue.at(-1)?.at ?? 0
  });
}
const fixed = n => Math.round(n * 1e6) / 1e6;

export function createSliceBattle({ mapId='harbor', difficultyId='standard', rosterIds=Object.keys(OPERATORS) }={}) {
  const map=Object.hasOwn(MAPS,mapId) ? MAPS[mapId] : null;
  const tuning=Object.hasOwn(DIFFICULTIES,difficultyId) ? DIFFICULTIES[difficultyId] : null;
  if(!map || !tuning) throw new RangeError('Choose a known ArkZone map and difficulty.');
  if(!Array.isArray(rosterIds) || !rosterIds.length || new Set(rosterIds).size!==rosterIds.length ||
      rosterIds.some(id=>!Object.hasOwn(OPERATORS,id))) throw new RangeError('Choose at least one known, unique operator.');
  const paths=map.paths.map(preparePath);
  const waveQueues=map.waves.map(groups=>compileWave(groups,paths.length));
  // The preview and real queue share one schedule, so intel never goes stale after tuning.
  const waveIntel=waveQueues.map((schedule,i)=>summarizeWave(schedule,paths,i+1));
  const state={
    phase:'prepare',mapId,difficultyId,rosterIds:[...rosterIds],
    dp:tuning.startDp,maxDp:tuning.maxDp,dpRate:tuning.dpRate,
    integrity:tuning.maxIntegrity,maxIntegrity:tuning.maxIntegrity,unitCap:tuning.unitCap,
    wave:1,totalWaves:map.waves.length,waveSpawned:0,waveTotal:0,
    prepRemaining:SLICE_WAVE_TIMING.initial,prepDuration:SLICE_WAVE_TIMING.initial,
    units:[],enemies:[],events:[],time:0,telegraph:null,outcomeReason:null,
    stats:{ kills:0, leaks:0, spent:0, retreats:0, bossPhaseSeen:0, defeatedBoss:false }
  };
  let nextId=1,nextEvent=1,accumulator=0,stepCounter=0,waveTime=0,queue=[];
  let prepSteps=Math.round(SLICE_WAVE_TIMING.initial/STEP);
  const recentLimit=100;
  function event(type, payload={}) {
    state.events.push({ id:nextEvent++, type, time:state.time, ...payload });
    if(state.events.length>recentLimit) state.events.splice(0,state.events.length-recentLimit);
  }
  function placement(opId,x,y) {
    const op=Object.hasOwn(OPERATORS,opId) ? OPERATORS[opId] : null;
    if(!op || !state.rosterIds.includes(opId)) return reject('roster','Operator is not in this squad.');
    if(!['prepare','wave'].includes(state.phase)) return reject('ended','This defense has ended.');
    if(!Number.isFinite(x) || !Number.isFinite(y)) return reject('bounds','Choose a position on the board.');
    const edge=op.radius+WORLD.edgeClearance;
    if(x<edge||x>WORLD.width-edge||y<edge||y>WORLD.height-edge) {
      return reject('bounds','Move fully inside the deployment area.');
    }
    if(nearPath(x,y,op.radius+map.trackWidth/2+2,paths)) return reject('track','Keep the enemy routes clear.');
    if(map.obstacles.some(o => range2(x,y,clamp(x,o.x,o.x+o.width),clamp(y,o.y,o.y+o.height)) < (op.radius+2)**2)) {
      return reject('obstacle','The harbor structure blocks this position.');
    }
    if(state.units.some(u => range2(x,y,u.x,u.y) < (op.radius+u.radius+WORLD.unitSpacing)**2)) {
      return reject('overlap','Leave room around that operator.');
    }
    if(state.units.length>=tuning.unitCap) return reject('limit','Deployment limit reached.');
    if(state.units.filter(u=>u.operatorId===opId).length>=op.maxCopies) return reject('copies','No more copies of this operator.');
    if(state.dp+EPS<op.cost) return reject('dp','Not enough deployment points.');
    return { ok:true,x,y,cost:op.cost,range:op.range,radius:op.radius };
  }
  function deploy(opId,x,y) {
    const result=placement(opId,x,y);
    if(!result.ok) return result;
    const op=OPERATORS[opId], id=nextId++;
    state.dp=fixed(state.dp-op.cost);
    state.stats.spent+=op.cost;
    const unit={ id,operatorId:opId,x,y,radius:op.radius,range:op.range,spent:op.cost,cost:op.cost,
      maxHp:op.hp,hp:op.hp,cooldown:.34,skillCharge:0,skillRemaining:0,
      facing:1,targetId:null,targetX:null,targetY:null };
    if(state.phase==='wave') trackTarget(unit,target(unit));
    state.units.push(unit);
    event('deploy',{ unitId:id,operatorId:opId,x,y });
    return { ok:true,unitId:id };
  }
  function retreat(unitId) {
    if(!['prepare','wave'].includes(state.phase)) return reject('ended','This defense has ended.');
    const i=state.units.findIndex(u=>u.id===unitId);
    if(i<0) return reject('unit','Choose an operator on the board.');
    const [u]=state.units.splice(i,1);
    const refund=Math.floor(u.spent*.48);
    state.dp=fixed(Math.min(state.maxDp,state.dp+refund));
    state.stats.retreats++;
    event('retreat',{ unitId:u.id,operatorId:u.operatorId,x:u.x,y:u.y,refund });
    return { ok:true,refund,unitId:u.id };
  }
  function previewWave(wave=state.wave) {
    return Number.isInteger(wave) && wave>0 && wave<=waveIntel.length ? waveIntel[wave-1] : null;
  }
  function activateSkill(unitId) {
    if(state.phase!=='wave') return reject('phase','Keelmark requires an active wave.');
    const u=state.units.find(candidate=>candidate.id===unitId);
    if(!u) return reject('unit','Choose a deployed operator.');
    const skill=OPERATORS[u.operatorId].skill;
    if(!skill) return reject('skill','This operator does not have a charged skill.');
    if(u.skillRemaining>EPS) return reject('active','Keelmark is already firing.');
    if(u.skillCharge+EPS<1) return reject('charge','Keelmark is still charging.');
    u.skillCharge=0;
    u.skillRemaining=skill.duration;
    event('skill-start',{ unitId:u.id,operatorId:u.operatorId,skillId:skill.id,
      x:u.x,y:u.y,duration:skill.duration });
    return { ok:true,unitId:u.id,skillId:skill.id,duration:skill.duration };
  }
  function updateSkill(u,op) {
    if(!op.skill) return;
    if(u.skillRemaining>EPS) {
      u.skillRemaining=Math.max(0,u.skillRemaining-STEP);
      if(u.skillRemaining<=EPS) {
        u.skillRemaining=0;
        event('skill-end',{ unitId:u.id,operatorId:u.operatorId,skillId:op.skill.id,x:u.x,y:u.y });
      }
    } else {
      u.skillCharge=Math.min(1,u.skillCharge+STEP/op.skill.chargeTime);
    }
  }
  function beginWave() {
    queue=[...waveQueues[state.wave-1]];
    waveTime=0;
    prepSteps=0;
    state.prepRemaining=0;
    state.prepDuration=0;
    state.waveSpawned=0;
    state.waveTotal=queue.length;
    state.phase='wave';
    event('wave-start',{ wave:state.wave,count:queue.length });
    return { ok:true,wave:state.wave };
  }
  // Compatibility for deterministic scripts. The game does not call this or require a button.
  function startWave() {
    if(state.phase!=='prepare') return reject('phase','The next wave cannot start yet.');
    accumulator=0;
    return beginWave();
  }
  function spawn(entry) {
    const spec=ENEMIES[entry.type], route=paths[entry.route];
    const maxHp=Math.ceil(spec.hp*tuning.healthScale);
    const [x,y]=atDistance(route,0);
    const enemy={
      id:nextId++,type:entry.type,x,y,radius:spec.radius,hp:maxHp,maxHp,
      speed:spec.speed*tuning.speedScale,phase:1,routeId:route.id,routeIndex:entry.route,
      distance:0,routeLength:route.length,slowRemaining:0,slowFactor:1,nextPulse:4.65
    };
    state.enemies.push(enemy);
    state.waveSpawned++;
    event('spawn',{ enemyId:enemy.id,enemyType:enemy.type,x,y });
    if(entry.type==='boss') state.stats.bossPhaseSeen=1;
  }
  function target(u) {
    let best=null;
    for(const e of state.enemies) {
      if(e.hp<=0 || e.x<0 || range2(u.x,u.y,e.x,e.y) > (u.range+e.radius*.42)**2) continue;
      if(!best||e.distance/e.routeLength > best.distance/best.routeLength+EPS) best=e;
    }
    return best;
  }
  function trackTarget(u, enemy) {
    u.targetId=enemy?.id ?? null;
    u.targetX=enemy?.x ?? null;
    u.targetY=enemy?.y ?? null;
    if(!enemy) return;
    // Keep the previous facing within a narrow center band and when nothing is in range.
    const dx=enemy.x-u.x;
    if(dx>FACING_DEADBAND) u.facing=1;
    else if(dx < -FACING_DEADBAND) u.facing=-1;
  }
  function strike(u, victim, spec) {
    const enemies=spec.splash ? state.enemies.filter(e=>e.hp>0 && range2(e.x,e.y,victim.x,victim.y)<=spec.splash**2) : [victim];
    const skill=u.skillRemaining>EPS ? spec.skill : null;
    const multiplier=skill?.damageMultiplier ?? 1;
    let directDamage=0;
    const hits=[];
    for(const e of enemies) {
      const armor=e.type==='boss'&&e.phase===2 ? .8 : 1;
      const before=e.hp;
      e.hp=fixed(Math.max(0,e.hp-spec.damage*multiplier*armor*(e===victim ? 1 : .82)));
      if(e===victim) directDamage=fixed(before-e.hp);
      if(spec.slowTime) {
        e.slowRemaining=e.type==='boss' ? spec.slowTime*.7 : spec.slowTime;
        e.slowFactor=e.type==='boss' ? .81 : spec.slowFactor;
      }
      const killed=e.hp<=0;
      hits.push({ enemyId:e.id,x:e.x,y:e.y,damage:fixed(before-e.hp),killed,
        slowRemaining:spec.slowTime&&!killed ? e.slowRemaining : 0,
        slowFactor:spec.slowTime&&!killed ? e.slowFactor : 1 });
      if(e.type==='boss'&&e.phase===1&&e.hp>0&&e.hp/e.maxHp<=.55) {
        e.phase=2;
        e.nextPulse=Math.min(e.nextPulse,1.5);
        state.stats.bossPhaseSeen=2;
        event('boss-phase',{ phase:2,enemyId:e.id,x:e.x,y:e.y,name:'Furnace wake' });
      }
    }
    event('shot',{ unitId:u.id,operatorId:u.operatorId,x:u.x,y:u.y,targetX:victim.x,targetY:victim.y,
      enemyId:victim.id,splash:spec.splash||0,damage:directDamage,skillId:skill?.id??null,
      facing:u.facing,hits });
  }
  function bossPulse() {
    const boss=state.enemies.find(e=>e.type==='boss'&&e.hp>0);
    if(!boss) { state.telegraph=null; return; }
    if(boss.x<0) return;
    if(state.telegraph) {
      const t=state.telegraph;
      t.remaining=Math.max(0,t.remaining-STEP);
      if(t.remaining<=EPS) {
        state.telegraph=null;
        const damage=Math.round(t.damage*tuning.pulseScale);
        event('impact',{ x:t.x,y:t.y,radius:t.radius,enemyId:boss.id,damage });
        state.units=state.units.filter(u=>{
          if(range2(u.x,u.y,t.x,t.y)>(t.radius+u.radius*.28)**2) return true;
          u.hp=Math.max(0,u.hp-damage);
          if(u.hp>0) return true;
          event('destroy',{ unitId:u.id,operatorId:u.operatorId,x:u.x,y:u.y });
          return false;
        });
      }
      return;
    }
    boss.nextPulse-=STEP;
    if(boss.nextPulse>0) return;
    const phase2=boss.phase===2,radius=phase2?79:68,total=phase2?1.18:1.48;
    const eligible=state.units.filter(u=>range2(u.x,u.y,boss.x,boss.y) <= (phase2?268:235)**2);
    const aim=eligible.map(u=>({ u,score:eligible.filter(other=>range2(u.x,u.y,other.x,other.y)<=radius**2).length }))
      .sort((a,b)=>b.score-a.score || range2(a.u.x,a.u.y,boss.x,boss.y)-range2(b.u.x,b.u.y,boss.x,boss.y) || a.u.id-b.u.id)[0]?.u;
    if(!aim) { boss.nextPulse=.9; return; }
    const { x,y }=aim,damage=phase2?56:32;
    state.telegraph={ x,y,radius,remaining:total,total,enemyId:boss.id,damage,phase:boss.phase };
    event('telegraph',{ x,y,radius,total,enemyId:boss.id,phase:boss.phase });
    boss.nextPulse=phase2?3.35:4.55;
  }
  function outcome(phase, reason) {
    state.phase=phase;
    state.outcomeReason=reason;
    state.telegraph=null;
    for(const u of state.units) trackTarget(u,null);
    event('battle-end',{ phase, reason, integrity:state.integrity,wave:state.wave });
  }
  function step() {
    state.time=fixed(++stepCounter*STEP);
    waveTime+=STEP;
    state.dp=fixed(Math.min(state.maxDp,state.dp+tuning.dpRate*STEP));
    while(queue.length&&queue[0].at<=waveTime+EPS) spawn(queue.shift());
    bossPulse();
    for(const u of state.units) {
      const spec=OPERATORS[u.operatorId];
      updateSkill(u,spec);
      u.cooldown=Math.max(0,u.cooldown-STEP);
      if(u.cooldown>EPS) continue;
      const victim=target(u);
      if(!victim) continue;
      trackTarget(u,victim);
      strike(u,victim,spec);
      u.cooldown=spec.attackInterval;
    }
    const alive=[];
    let bossEscaped=false;
    for(const e of state.enemies) {
      if(e.hp<=0) {
        state.stats.kills++;
        if(e.type==='boss') state.stats.defeatedBoss=true;
        state.dp=fixed(Math.min(state.maxDp,state.dp+ENEMIES[e.type].bounty));
        event('kill',{ enemyId:e.id,enemyType:e.type,x:e.x,y:e.y });
        continue;
      }
      const speed=e.speed*(e.phase===2?1.29:1)*(e.slowRemaining>0?e.slowFactor:1);
      e.slowRemaining=Math.max(0,e.slowRemaining-STEP);
      e.distance+=speed*STEP;
      const route=paths[e.routeIndex];
      [e.x,e.y]=atDistance(route,e.distance);
      if(e.distance+EPS>=route.length) {
        const spec=ENEMIES[e.type];
        state.stats.leaks++;
        if(spec.defeatOnEscape) {
          bossEscaped=true;
          event('boss-escaped',{ enemyId:e.id,enemyType:e.type,x:map.base.x,y:map.base.y });
        } else {
          const loss=Math.ceil(spec.leak*tuning.leakScale-EPS);
          state.integrity=Math.max(0,state.integrity-loss);
          event('leak',{ enemyId:e.id,enemyType:e.type,x:map.base.x,y:map.base.y,loss });
        }
      } else alive.push(e);
    }
    state.enemies=alive;
    // Presentation sees the current live target, not the snapshot just hit or leaked.
    for(const u of state.units) trackTarget(u,target(u));
    if(state.telegraph&&!state.enemies.some(e=>e.id===state.telegraph.enemyId)) state.telegraph=null;
    if(bossEscaped) { outcome('lost','boss-escaped'); return; }
    if(state.integrity<=0) { outcome('lost','integrity-depleted'); return; }
    if(queue.length||alive.length) return;
    event('wave-clear',{ wave:state.wave });
    if(state.wave>=state.totalWaves) { outcome('won','quay-secured'); return; }
    state.phase='prepare';
    state.wave++;
    prepSteps=Math.round(SLICE_WAVE_TIMING.intermission/STEP);
    state.prepDuration=SLICE_WAVE_TIMING.intermission;
    state.prepRemaining=SLICE_WAVE_TIMING.intermission;
    state.waveSpawned=0;
    state.waveTotal=0;
    state.dp=fixed(Math.min(state.maxDp,state.dp+tuning.breakDp));
    for(const u of state.units) {
      u.hp=Math.min(u.maxHp,u.hp+12);
      u.skillRemaining=0;
    }
  }
  const live=()=>state.phase==='prepare'||state.phase==='wave';
  function tick(dt) {
    if(!live()||!Number.isFinite(dt)||dt<=0) return state;
    // Preserve fractional time across auto wave transitions; do not bank hidden-tab time.
    accumulator+=Math.min(dt,1);
    while(accumulator+EPS>=STEP && live()) {
      accumulator-=STEP;
      if(state.phase==='prepare') {
        if(--prepSteps===0) beginWave();
        else state.prepRemaining=fixed(prepSteps*STEP);
      } else step();
    }
    if(!live()) accumulator=0;
    return state;
  }
  return { state,placement,deploy,retreat,previewWave,activateSkill,startWave,tick };
}
