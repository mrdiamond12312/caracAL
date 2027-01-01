/** The column, 0 or 1, of each card: the first two on top, the others tallest first into the shorter column */
export const balance = (heights: number[]) => {
  const sides = [0, 1];
  const totals = heights.slice(0, 2);
  heights
    .map((height, index) => ({ height, index }))
    .slice(2)
    .sort((a, b) => b.height - a.height)
    .forEach(({ height, index }) => {
      const side = totals[0] <= totals[1] ? 0 : 1;
      sides[index] = side;
      totals[side] += height;
    });
  return sides;
};
