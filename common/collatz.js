const collatz = (number, roundness = 2) => {
    return number % 2 === 0 ? number / 2 : Math.max((number * 3 + 1) / roundness, 2);
};

export const getCollatzSequence = (from = 100, to = 2, roundness = 2) => {
    const sequence = [];
    let hardLimit = 0;
    // 1 is pushed below; stopping at 1 itself would go round 1, 4, 2, 1 to the hard limit.
    const stop = Math.max(to, 2);
    for (let number = from; number >= stop && hardLimit < 1000; number = collatz(number, roundness)) {
        hardLimit++;
        sequence.push(number);
    }
    sequence.push(1);
    return sequence.reverse();
};

// Build the Collatz tree as nested arrays.
// Numbers are chain nodes, a 2-element array is a fork.
// Example: [1, 2, 4, 8, 16, [[5, 10, ...], [32, 64, ...]]]
// roundness=1 gives the standard 3n+1 rule, 2 halves the odd step to (3n+1)/2.
// `root` keeps only the sequences that pass through it, and only up to it.
export function getTree(to, from = 2, roundness = 1, root = 1) {
    const parent = new Map();
    for (let number = from; number <= to; number++) {
        const sequence = getCollatzSequence(number, 2, roundness).reverse();
        const end = sequence.indexOf(root);
        for (let i = 0; i < end; i++) {
            parent.set(sequence[i], sequence[i + 1]);
        }
    }

    const children = new Map();
    for (const [node, parentNode] of parent) {
        if (!children.has(parentNode)) children.set(parentNode, []);
        children.get(parentNode).push(node);
    }
    for (const [, siblings] of children) {
        siblings.sort((a, b) => a - b);
    }

    function buildBranch(node) {
        const chain = [node];
        let current = node;
        while ((children.get(current) || []).length === 1) {
            current = children.get(current)[0];
            chain.push(current);
        }
        const forks = children.get(current) || [];
        if (forks.length === 2) {
            chain.push(forks.map(buildBranch));
        }
        return chain;
    }

    return buildBranch(root);
}

// Forks above `root` in the tree of `numbers`. By 'split', the ones that split most evenly
// come first: scored by the smaller side, so a trunk with a short twig ranks low.
// By 'size', the ones with the most numbers above them.
export function getForks(numbers, roundness = 1, root = 1, count = 3, by = 'split') {
    const through = new Map();
    const children = new Map();
    for (const number of numbers) {
        const sequence = getCollatzSequence(number, 2, roundness);
        const start = sequence.indexOf(root);
        if (start === -1) {
            continue;
        }
        for (let index = start; index < sequence.length; index++) {
            through.set(sequence[index], (through.get(sequence[index]) ?? 0) + 1);
            if (index > start) {
                const parent = sequence[index - 1];
                children.set(parent, (children.get(parent) ?? new Set()).add(sequence[index]));
            }
        }
    }
    return [...children]
        .filter(([value, next]) => value !== root && next.size === 2)
        .map(([value, next]) => ({
            value,
            score: by === 'size' ? through.get(value) : Math.min(...[...next].map((n) => through.get(n))),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, count)
        .map(({ value }) => value);
}

// Lay out the nested tree, returning pixel positions and edges.
// Each row lists its nodes smallest number first, which is not always left to right.
// A node's `column` is the number of branch ends to its left.
export function getGraph(tree, { horizontalSpacing, verticalSpacing }) {
    const positions = {};
    const edges = [];

    function branchWidth(branch) {
        const last = branch[branch.length - 1];
        if (Array.isArray(last)) {
            return last.reduce((sum, child) => sum + branchWidth(child), 0);
        }
        return 1;
    }

    function layoutBranch(branch, leftEdge, startRow, depth) {
        const last = branch[branch.length - 1];
        const hasFork = Array.isArray(last);
        const chainLength = hasFork ? branch.length - 1 : branch.length;

        // Layout fork children first so we can center the chain above them
        let x;
        if (hasFork) {
            const [left, right] = last;
            const leftWidth = branchWidth(left);
            layoutBranch(left, leftEdge, startRow + chainLength, depth + 1);
            layoutBranch(right, leftEdge + leftWidth, startRow + chainLength, depth + 1);
            edges.push([left[0], branch[chainLength - 1]]);
            edges.push([right[0], branch[chainLength - 1]]);
            x = (positions[left[0]].x + positions[right[0]].x) / 2;
        } else {
            x = leftEdge * horizontalSpacing;
        }

        // Place chain nodes vertically aligned above the fork
        const branches = branchWidth(branch);
        for (let i = 0; i < chainLength; i++) {
            if (i > 0) edges.push([branch[i], branch[i - 1]]);
            positions[branch[i]] = {
                value: branch[i],
                depth,
                branches,
                column: leftEdge,
                x,
                y: (startRow + i) * verticalSpacing,
            };
        }
    }

    layoutBranch(tree, 0, 0, 0);

    let maxX = 0,
        maxY = 0;
    const rows = {};
    for (const node of Object.values(positions)) {
        if (node.x > maxX) maxX = node.x;
        if (node.y > maxY) maxY = node.y;
        if (!rows[node.y]) rows[node.y] = [];
        rows[node.y].push(node);
    }

    return { positions, edges, rows, width: maxX, height: maxY };
}

export const getCurve = (
    p5,
    {
        from = 100,
        to = 2,
        origin = { x: 0, y: 0 },
        initialAngle = 0,
        oddAngle = 0.15,
        evenAngle = 0.15,
        step = 20,
        roundness = 2,
        accumulateAngle = true,
        getSequence = getCollatzSequence,
    } = {},
) => {
    const sequence = getSequence(from, to, roundness);
    const vertices = [];
    let angle = initialAngle;
    sequence.forEach((number, index, sequence) => {
        const previous = vertices[index - 1];
        if (previous) {
            if (accumulateAngle) {
                angle += number % 2 === 0 ? evenAngle : -oddAngle;
            } else {
                angle = number % 2 === 0 ? initialAngle + evenAngle : initialAngle - oddAngle;
            }
            // Plain arithmetic rather than p5 vectors: a big growth makes millions of these.
            // A step function also gets the number, so a length can depend on it.
            const length = typeof step === 'function' ? step(index, number) : -step;
            vertices.push({
                x: previous.x + Math.cos(angle) * length,
                y: previous.y + Math.sin(angle) * length,
                number,
            });
        } else {
            const { x, y } = origin;
            vertices.push({ x, y, number });
        }
    });
    return vertices;
};

const curvesMatch = (first, second, threshold = 2, strict = true) => {
    if (strict && first.length !== second.length) {
        return false;
    }
    for (let index = 0; index < first.length; index++) {
        if (!strict && !second[index]) {
            return true;
        }
        const { x: x1, y: y1 } = first[index];
        const { x: x2, y: y2 } = second[index];
        if (Math.abs(x1 - x2) > threshold || Math.abs(y1 - y2) > threshold) {
            return false;
        }
    }
    return true;
};

// `count` distinct whole numbers from `min` up to `max`, the same for the same seed.
export const sampleSeeds = (p5, seed, count, min, max) => {
    p5.randomSeed(seed);
    const seeds = new Set();
    const target = Math.min(count, max - min);
    while (seeds.size < target) {
        seeds.add(Math.floor(p5.random(min, max)));
    }
    return [...seeds];
};

export const getGrowth = (
    p5,
    {
        from = 1000,
        to = 2,
        origin = { x: 0, y: 0 },
        initialAngle = 0,
        oddAngle = 0.15,
        evenAngle = 0.15,
        step = 20,
        roundness = 2,
        accumulateAngle = true,
        filter = (index) => true,
        optimized = false,
        // Starting numbers to draw instead of every one from 2 up to `from`,
        // e.g. a random sample from a range too big to walk.
        seeds: chosenSeeds,
        getSequence = getCollatzSequence,
    } = {},
) => {
    const seeds = [];
    if (chosenSeeds) {
        seeds.push(...chosenSeeds.filter((seed) => filter(seed)));
    } else {
        for (let index = 2; index < from; index++) {
            if (filter(index)) {
                seeds.push(index);
            }
        }
    }
    // With real Collatz sequences a seed's curve is the start of another curve
    // exactly when its number turns up inside that other seed's sequence: from
    // there on both follow the same numbers, so the same vertices. Dropping those
    // seeds before building any curve is linear, and leaves the pairwise
    // comparison below far fewer curves to check.
    if (optimized && getSequence === getCollatzSequence) {
        const passed = new Set();
        const ends = seeds.map((seed) => {
            const sequence = getSequence(seed, to, roundness);
            for (let index = 0; index < sequence.length - 1; index++) {
                passed.add(sequence[index]);
            }
            return sequence[sequence.length - 1];
        });
        const kept = new Set();
        const keptSeeds = seeds.filter((seed, index) => {
            const end = ends[index];
            if (passed.has(end) || kept.has(end)) {
                return false;
            }
            kept.add(end);
            return true;
        });
        seeds.length = 0;
        seeds.push(...keptSeeds);
    }

    const growth = [];
    for (const index of seeds) {
        const curve = getCurve(p5, {
            from: index,
            to,
            origin,
            initialAngle,
            oddAngle,
            evenAngle,
            step,
            roundness,
            accumulateAngle,
            getSequence,
        });
        growth.push(curve);
    }
    // Starting from longer curves to be able to remove subset curves.
    growth.sort((first, second) => first.length - second.length);
    if (!optimized) {
        return growth;
    }
    // Longest first, each curve is dropped when it runs within 2px of a curve
    // already kept. Kept curves' vertices are indexed by vertex number and 2px
    // cell, so a candidate is only compared with the curves passing near its
    // last vertex rather than with every kept curve.
    const threshold = 2;
    const cellOf = (value) => Math.floor(value / threshold);
    const index = new Map();
    const uniqueCurves = [];
    let curve;
    while ((curve = growth.pop())) {
        const last = curve.length - 1;
        const { x, y } = curve[last];
        const column = cellOf(x);
        const row = cellOf(y);
        const nearby = new Set();
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                index.get(`${last}:${column + dx}:${row + dy}`)?.forEach((kept) => nearby.add(kept));
            }
        }
        if ([...nearby].some((kept) => curvesMatch(kept, curve, threshold, false))) {
            continue;
        }
        uniqueCurves.push(curve);
        curve.forEach(({ x, y }, vertexIndex) => {
            const key = `${vertexIndex}:${cellOf(x)}:${cellOf(y)}`;
            const bucket = index.get(key);
            if (bucket) {
                bucket.push(curve);
            } else {
                index.set(key, [curve]);
            }
        });
    }
    return uniqueCurves;
};

export const getMesh = (p5, options) => {
    return getGrowth(p5, { ...options, accumulateAngle: false });
};
