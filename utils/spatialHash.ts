// @lat: [[lat.md/movement#Movement model#The spatial hash]]
import { Unit } from '../types';

// Uniform grid over the battlefield: `add` every unit once a tick, then ask for
// everyone near a point.
//
// Cells are keyed by one integer, not by an "x,y" string. The tick makes a few
// hundred queries, some with a 600px radius (441 cells), and building a string
// per cell was half the cost of the whole simulation.
//
// Results come back cell by cell (x, then y) and in the order units were added
// within a cell. That order decides ties in targeting, so it is simulation
// state: both lockstep peers must see the same one.
const OFFSET = 512;          // cells go negative just off the field's edge
const ROW = 2048;

export class SpatialHash {
    cellSize: number;
    private buckets = new Map<number, Unit[]>();
    // The occupied part of the grid: a wide query only has to walk this much
    private minX = Infinity;
    private maxX = -Infinity;
    private minY = Infinity;
    private maxY = -Infinity;

    constructor(cellSize: number) {
        this.cellSize = cellSize;
    }

    clear() {
        this.buckets.clear();
        this.minX = this.minY = Infinity;
        this.maxX = this.maxY = -Infinity;
    }

    add(unit: Unit) {
        const i = Math.floor(unit.position.x / this.cellSize);
        const j = Math.floor(unit.position.y / this.cellSize);
        if (i < this.minX) this.minX = i;
        if (i > this.maxX) this.maxX = i;
        if (j < this.minY) this.minY = j;
        if (j > this.maxY) this.maxY = j;
        const key = (i + OFFSET) * ROW + j + OFFSET;
        const bucket = this.buckets.get(key);
        if (bucket) bucket.push(unit);
        else this.buckets.set(key, [unit]);
    }

    query(x: number, y: number, radius: number): Unit[] {
        const results: Unit[] = [];
        this.queryCallback(x, y, radius, (u) => { results.push(u); });
        return results;
    }

    queryCallback(x: number, y: number, radius: number, callback: (unit: Unit) => void) {
        const startX = Math.max(this.minX, Math.floor((x - radius) / this.cellSize));
        const endX = Math.min(this.maxX, Math.floor((x + radius) / this.cellSize));
        const startY = Math.max(this.minY, Math.floor((y - radius) / this.cellSize));
        const endY = Math.min(this.maxY, Math.floor((y + radius) / this.cellSize));

        for (let i = startX; i <= endX; i++) {
            for (let j = startY; j <= endY; j++) {
                const bucket = this.buckets.get((i + OFFSET) * ROW + j + OFFSET);
                if (bucket) for (let k = 0; k < bucket.length; k++) callback(bucket[k]);
            }
        }
    }
}
