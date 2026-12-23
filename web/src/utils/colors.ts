/** A dark #rrggbb mixed toward white up to `minLuma` (0-255), so it stands off dark text or outlines */
export const brighten = (color: string, minLuma = 130) => {
  const rgb = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  const luma = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
  // not a #rrggbb color gives NaN and stays as it is
  if (!(luma < minLuma)) return color;
  const mix = (minLuma - luma) / (255 - luma);
  return `rgb(${rgb.map((value) => Math.round(value + (255 - value) * mix)).join(' ')})`;
};
