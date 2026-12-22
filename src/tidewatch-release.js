/**
 * Immutable art URLs keep a returning browser from feeding a previous portrait catalog
 * into a new model bundle. On art changes, rename the changed file and update its
 * content digest here. The build contract checks the names, full hashes and scope.
 */
export const TIDEWATCH_MANIFEST_SHA = 'e82b6702aca12ec3626138888bf97f72b6e77e3065afa6e737d6e5a7990e360d';
export const TIDEWATCH_NEUTRAL_SHA = '119593b43fc781e32ecdfdc28b34294f9c3ecc806cd63c95d3223a8c8ca7d0c4';
export const TIDEWATCH_MANIFEST = 'manifest-e82b6702aca12.json';
export const TIDEWATCH_NEUTRAL = 'neutral-composite-119593b43fc7.png';

export function resolveTidewatchURLs(projectBase, documentURL) {
  const manifestURL = new URL(projectBase + 'assets/tidewatch/' + TIDEWATCH_MANIFEST, documentURL);
  return { manifestURL, neutralURL: new URL(TIDEWATCH_NEUTRAL, manifestURL) };
}
