const collatz = (number, roundness = 2) => {
    return number % 2 === 0 ? number / 2 : Math.max((number * 3 + 1) / roundness, 2);
};

export const getCollatzSequence = (from = 100, to = 2, roundness = 2) => {
    const sequence = [];
    let hardLimit = 0;
    for (let number = from; number >= to && hardLimit < 1000; number = collatz(number, roundness)) {
        hardLimit++;
        sequence.push(number);
    }
    sequence.push(1);
    return sequence.reverse();
};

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
            vertices.push({ x: previous.x + Math.cos(angle) * length, y: previous.y + Math.sin(angle) * length });
        } else {
            const { x, y } = origin;
            vertices.push({ x, y });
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
