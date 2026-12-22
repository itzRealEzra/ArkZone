import { OPERATORS } from './slice-data.js';

export const LOBBY_OPERATOR_KEY = 'arkzone.lobby-operator.v1';
export const starterOwnedIds = Object.freeze(Object.values(OPERATORS)
  .filter(op => op.starterOwned === true).map(op => op.id));

export function localPreferenceStorage(win) {
  try { return win.localStorage ?? null; } catch { return null; }
}

export function createLobbyOperatorPreference(storage, ownedIds=starterOwnedIds) {
  const owned = new Set(ownedIds.filter(id => Object.hasOwn(OPERATORS,id)));
  if (!owned.size) throw new RangeError('An owned lobby operator is required');
  const read = () => { try { return storage?.getItem(LOBBY_OPERATOR_KEY) ?? null; } catch { return null; } };
  const write = value => { try { storage?.setItem(LOBBY_OPERATOR_KEY,value); } catch { /* Session-only when storage is unavailable. */ } };
  const previous = read();
  let selected = owned.has(previous) ? previous : owned.values().next().value;
  if(previous !== selected) write(selected);
  return {
    get id(){return selected;},
    get operator(){return OPERATORS[selected];},
    ids:Object.freeze([...owned]),
    owns:id=>owned.has(id),
    select(id){
      if (!owned.has(id)) return false;
      if (selected !== id) { selected=id; write(id); }
      return true;
    }
  };
}

export function operatorArtURL(asset, baseURL, documentURL) {
  if (!/^assets\/operators\/[a-z0-9-]+-(?:chibi|portrait)-[0-9a-f]{12}\.webp$/.test(asset ?? '')) {
    throw new Error('Invalid original operator artwork path');
  }
  return new URL(baseURL+asset,documentURL).href;
}
