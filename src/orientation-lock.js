import './orientation-lock.css';

// Only the game's coordinate space rotates; portrait and landscape screenshots
// remain normal device screenshots. No fullscreen or OS orientation permission.
export function landscapeFrame(physicalWidth, physicalHeight, portraitViewport) {
  const angle = portraitViewport && physicalHeight > physicalWidth ? 90 : 0;
  return {
    angle,
    width: angle ? physicalHeight : physicalWidth,
    height: angle ? physicalWidth : physicalHeight,
  };
}

// Translation cancels out for deltas. A rightward swipe is logical up at +90°.
export function logicalDragPoint(clientX, clientY, angle) {
  return angle === 90 ? {x: clientY, y: -clientX} : {x: clientX, y: clientY};
}
