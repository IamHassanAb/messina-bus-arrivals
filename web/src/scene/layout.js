// Where things stand. Coordinates are x to the east, z to the south, in the drawing's own units.
export const coast = (z) => -4 + 4 * Math.sin(z * .045) + (z < -60 ? (-z - 60) * .45 : 0);
export const roadX = (z) => coast(z) - 4.2;
export const church = { x: roadX(12) - 8, z: 7 };
export const tower = { x: church.x - 5.2, z: church.z + 3.4 };
export const campus = { x: roadX(34) - 11.8, z: 32 };
export const column = { x: coast(27) + 19.6, z: 24 };
