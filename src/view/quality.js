// Rendering presets. PC Mode defaults to High, Chromebook Mode to Low.
export const QUALITY = {
  low: { name: 'Low', lite: true, scale: 0.8, shadow: 0, shadowR: 0, tex: 128, groundMap: 1024, aniso: 2, detail: 42, far: 420, treeR: 260, treeLod: 26, bushR: 70, cropR: 45, grass: 0, grassR: 0, post: false, msaa: 0, env: false, rain: 500, particles: 500, debris: 50, charFar: 170 },
  medium: { name: 'Medium', lite: false, scale: 1, shadow: 1024, shadowR: 46, tex: 256, groundMap: 2048, aniso: 4, detail: 70, far: 620, treeR: 420, treeLod: 46, bushR: 130, cropR: 80, grass: 7000, grassR: 26, post: false, msaa: 0, env: true, rain: 1200, particles: 1000, debris: 110, charFar: 260 },
  high: { name: 'High', lite: false, scale: 1, shadow: 2048, shadowR: 70, tex: 256, groundMap: 2048, aniso: 8, detail: 105, far: 1100, treeR: 720, treeLod: 72, bushR: 220, cropR: 120, grass: 20000, grassR: 36, post: true, msaa: 4, env: true, rain: 2200, particles: 1800, debris: 200, charFar: 400 },
  ultra: { name: 'Ultra', lite: false, scale: 1.25, shadow: 4096, shadowR: 95, tex: 256, groundMap: 4096, aniso: 16, detail: 150, far: 1500, treeR: 1000, treeLod: 110, bushR: 300, cropR: 150, grass: 42000, grassR: 48, post: true, msaa: 4, env: true, rain: 3000, particles: 2600, debris: 300, charFar: 600 },
};
export const QKEYS = Object.keys(QUALITY);
