export type TGlow = { distance: number; strength: number; color: string };

/**
 * PIXI's GlowFilter (pixi-filters 2.6, quality 0.1, outer glow only) on an image's RGBA pixels, as
 * enhance-comm-ui's `glowPixels`: the shader walks rays 10/distance rad apart, each step weighted
 * (distance - reach). The weighted share of covered pixels times `strength` goes over 1 near the
 * shape. There the glow is solid and the rest goes into its colour: a dull gold burns bright yellow.
 */
export const glowPixels = (
  source: Uint8ClampedArray,
  width: number,
  height: number,
  { distance, strength, color }: TGlow,
) => {
  // the shader samples between pixels, so each sample counts for the four around it
  const weights = new Map<string, number>();
  const add = (x: number, y: number, weight: number) =>
    weights.set(`${x},${y}`, (weights.get(`${x},${y}`) ?? 0) + weight);
  let total = 0;
  for (let angle = 0; angle <= Math.PI * 2; angle += 10 / distance)
    for (let reach = 1; reach <= distance; reach++) {
      const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
      const [left, top] = [Math.floor(x), Math.floor(y)];
      const [dx, dy] = [x - left, y - top];
      const weight = distance - reach;
      add(left, top, weight * (1 - dx) * (1 - dy));
      add(left + 1, top, weight * dx * (1 - dy));
      add(left, top + 1, weight * (1 - dx) * dy);
      add(left + 1, top + 1, weight * dx * dy);
      total += weight * 255;
    }
  const neighbours = [...weights].map(([key, weight]) => [...key.split(',').map(Number), weight]);

  // from each solid pixel outwards: most of the image is empty
  const covered = new Float32Array(width * height);
  for (let i = 0; i < covered.length; i++) {
    const solid = source[i * 4 + 3];
    if (!solid) continue;
    for (const [dx, dy, weight] of neighbours) {
      const x = (i % width) - dx;
      const y = Math.floor(i / width) - dy;
      if (x >= 0 && y >= 0 && x < width && y < height) covered[y * width + x] += solid * weight;
    }
  }

  const rgb = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < covered.length; i++) {
    const own = source[i * 4 + 3] / 255;
    const glow = (covered[i] / total) * strength * (1 - own);
    const alpha = own + glow;
    if (!alpha) continue;
    const boost = Math.max(1, alpha);
    for (let channel = 0; channel < 3; channel++)
      pixels[i * 4 + channel] =
        ((source[i * 4 + channel] * own + rgb[channel] * glow) / alpha) * boost;
    pixels[i * 4 + 3] = alpha * 255;
  }
  return pixels;
};
