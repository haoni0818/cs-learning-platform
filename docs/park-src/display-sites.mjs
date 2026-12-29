// Display coordinates are local to the scene. Never renumber a published slot.
// Each tuple is [x, z, half-width of the clear square]. Bank-side plots have
// less space. Only move an existing exhibit if a built-in object occupies it.
export const sites=[
  [[.64,1.17,.54],[1.87,4.8,.74]],
  [[-3.72,1.58,.91],[-2.95,5.72,.85]],
  [[.21,-2.68,.78],[1.32,6.64,.87]],
  [[5.99,-2.1,1],[-1.98,7.51,.87]],
  [[-4.9,-1.65,1],[-4.13,7.64,.87]],
  [[-.32,3.68,1],[.05,4.78,.83]],
  [[5.92,1.34,.69]]
];

// Reserved for a private import or Solstice, even when all seven slots are in use.
export const previewSite=[-3.58,3.72,1.06];

export function layout(slot,extent,obstacles){
  const preview=slot===null;
  const [original,alternate]=preview?[previewSite]:sites[slot];
  const [ox,oz,r]=original;
  const occupied=alternate&&obstacles.some(({min,max})=>
    max.x>=ox-r&&min.x<=ox+r&&max.z>=oz-r&&min.z<=oz+r);
  const [x,z,room]=occupied?alternate:original;
  return {x,z,scale:Math.min(preview?.88:.72,room/extent)};
}
