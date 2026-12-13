export interface StarPoint {
  x: number;
  y: number;
  size: number;
  hit: number;
  tilt: number;
}

// Seeded sampling keeps the sky still while choices and translations change.
// Bins are only used for distance checks, not for positioning the stars.
export function layoutStars(count: number, width: number, height: number): StarPoint[] {
  if (!count || !width || !height) return [];
  const mobile = width <= 720;
  const top = mobile ? 59 : 68;
  const titleY = height * (height <= 680 ? .36 : mobile ? .37 : .34);
  const titleW = mobile ? Math.min(width * .52, 250) : Math.min(width * .278, 475);
  const titleH = mobile ? Math.min(85, height * .14) : Math.min(142, height * .163);
  const catW = mobile ? Math.min(123, Math.max(75, height * .12)) : Math.min(165, height * .15);
  const binSize = Math.min(80, Math.sqrt(width * height * .22 / count));
  const columns = Math.ceil(width / binSize);
  const bins = new Map<number, StarPoint[]>();
  const points: StarPoint[] = [];
  let seed = 7321;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const maxSize = Math.min(mobile ? 25 : 38, binSize * .92);

  for (let i = 0; i < count; i++) {
    // A few large foreground stars, many small distant ones.
    const depth = random() ** 2.3;
    const size = Math.max(1.6, maxSize * (.23 + .77 * depth));
    const pad = size / 2 + 4;
    for (let attempt = 0; ; attempt++) {
      const x = pad + random() * (width - 2 * pad);
      const y = top + pad + random() * (height * .82 - top - pad);
      const dx = Math.abs(x - width / 2);
      const edge = height * ((mobile ? .71 : .69) + (mobile ? .22 : .52) * (dx / width) ** 2);
      if (y > edge - pad - random() * 18) continue;

      // Soft edges around the copy and the cat, with extra room for the main actions.
      const distance = Math.hypot(dx / (titleW + pad), (y - titleY) / (titleH + pad));
      if (distance < 1 + random() * .38) continue;
      if (Math.abs(y - titleY) < titleH && dx < Math.min(width * .48, 213) + pad) continue;
      if (Math.hypot(dx / (catW + pad), (y - height * .735) / (height * .165 + pad)) < 1 + random() * .26) continue;

      const col = Math.floor(x / binSize);
      const row = Math.floor(y / binSize);
      const key = col + row * columns;
      const hit = Math.min(46, binSize * (.72 + .28 * depth)) * (attempt > 60 ? .64 : 1);
      let crowded = false;
      for (let c = Math.max(0, col - 1); c <= Math.min(columns - 1, col + 1) && !crowded; c++) {
        for (let r = row - 1; r <= row + 1; r++) {
          const neighbors = bins.get(c + r * columns);
          if (neighbors?.some(p => Math.hypot(p.x - x, p.y - y) < (p.hit + hit) / 2)) {
            crowded = true;
            break;
          }
        }
      }
      if (crowded && attempt < 240) continue;
      const point = { x, y, size, hit, tilt: random() * 36 - 18 };
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key)!.push(point);
      points.push(point);
      break;
    }
  }
  return points;
}
