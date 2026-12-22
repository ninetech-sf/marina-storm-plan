/**
 * Hungarian algorithm: gives each row a different column at the lowest total cost.
 * Needs at least as many columns as rows. Runs in rows² × columns steps.
 */
export function assign(cost: number[][]): number[] {
  const rows = cost.length;
  const cols = cost[0]?.length ?? 0;
  const rowPrice = new Array<number>(rows + 1).fill(0);
  const colPrice = new Array<number>(cols + 1).fill(0);
  const rowOf = new Array<number>(cols + 1).fill(0); // 0 = free; rows and columns count from 1 here
  const previous = new Array<number>(cols + 1).fill(0);

  for (let row = 1; row <= rows; row++) {
    rowOf[0] = row;
    let col = 0;
    const slack = new Array<number>(cols + 1).fill(Infinity);
    const seen = new Array<boolean>(cols + 1).fill(false);
    // Grow a path of cheapest swaps until it reaches a free column.
    do {
      seen[col] = true;
      const r = rowOf[col];
      let step = Infinity;
      let next = 0;
      for (let c = 1; c <= cols; c++) {
        if (seen[c]) continue;
        const reduced = cost[r - 1][c - 1] - rowPrice[r] - colPrice[c];
        if (reduced < slack[c]) {
          slack[c] = reduced;
          previous[c] = col;
        }
        if (slack[c] < step) {
          step = slack[c];
          next = c;
        }
      }
      for (let c = 0; c <= cols; c++) {
        if (seen[c]) {
          rowPrice[rowOf[c]] += step;
          colPrice[c] -= step;
        } else slack[c] -= step;
      }
      col = next;
    } while (rowOf[col] !== 0);
    // Apply the swaps along the path.
    while (col !== 0) {
      rowOf[col] = rowOf[previous[col]];
      col = previous[col];
    }
  }

  const result = new Array<number>(rows);
  for (let c = 1; c <= cols; c++) if (rowOf[c]) result[rowOf[c] - 1] = c - 1;
  return result;
}
