// Builds the persistent island once; matches borrow it and restore it afterwards.
import { Terrain } from './terrain.js'; import { World } from './world.js'; import { buildMap } from './mapgen.js'; import { Nav } from './nav.js';
export function createIsland() { const terrain = new Terrain(), world = new World(terrain), map = buildMap(world), nav = new Nav(world); map.objList = world.objs.slice(); return { terrain, world, map, nav }; }
