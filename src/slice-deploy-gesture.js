/** A pinned draft maps to one exact world coordinate; wider touch targets never snap or move it. */
export function placementGesture(pinned, point, viewport = {}) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return {kind:'ignore'};
  if (!pinned) return {kind:'preview',point};
  const {width,height,rotation,worldWidth,worldHeight,pointerType='mouse'}=viewport;
  if (pointerType==='keyboard') {
    return Math.hypot(point.x-pinned.x,point.y-pinned.y)<.01
      ? {kind:'commit',point:pinned} : {kind:'preview',point};
  }
  const projectedWidth=rotation===90?height:width;
  const projectedHeight=rotation===90?width:height;
  if (!(projectedWidth>0 && projectedHeight>0 && worldWidth>0 && worldHeight>0)) return {kind:'preview',point};
  const sx=projectedWidth/worldWidth, sy=projectedHeight/worldHeight;
  // The preview chibi is rooted at the footing and extends above it. Taps on
  // its body or its footing can confirm; its entire range circle cannot.
  const cross=(point.x-pinned.x)*sx;
  const stemY=Math.max(pinned.y-34,Math.min(pinned.y,point.y));
  const along=(point.y-stemY)*sy;
  const limit=pointerType==='mouse'?14:23;
  return Math.hypot(cross,along)<=limit ? {kind:'commit',point:pinned} : {kind:'preview',point};
}

export function waveClock(phase, wave, remaining, paused=false) {
  if(phase==='prepare'){
    const seconds=Number.isFinite(remaining)?Math.max(0,Math.ceil(remaining)):0;
    const clock=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
    const label=wave===1?'Wave 1 in':`Wave ${wave} in`;
    return {kind:paused?'hold':'ready',label:paused?'Clock paused':label,clock,
      summary:`${label} ${clock}${paused?' (paused)':''}`};
  }
  if(phase==='wave')return {kind:paused?'hold':'active',label:paused?'Clock paused':'Live wave',clock:'',
    summary:`Wave ${wave} ${paused?'paused':'in progress'}`};
  return {kind:'done',label:'Round ended',clock:'',summary:'Round ended'};
}
