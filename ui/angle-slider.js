const CENTER = 50;
const RADIUS = 38;
const DEFAULT_DEBOUNCE = 100;

const template = document.createElement('template');
template.innerHTML = `
    <style>
        :host {
            font-size: var(--font-size);
            display: inline-block;
            width: 4em;
            aspect-ratio: 1;
        }
        :host([disabled]) svg { opacity: 0.4; pointer-events: none; }
        /* The box is the track's own box, so the dial lines up with what sits next
           to it; the knob rides on the track and spills out of it. */
        svg {
            display: block;
            width: 100%;
            height: 100%;
            overflow: visible;
            touch-action: none;
        }
        /* Measured on screen rather than in the drawing, so dials and pads of any
           size share one track weight. */
        .track {
            fill: none;
            stroke: #dcdcdc;
            stroke-width: 0.29em;
            vector-effect: non-scaling-stroke;
        }
        .hand {
            stroke: var(--fill, var(--primary));
            stroke-width: 2;
        }
        .hub {
            fill: var(--fill, var(--primary));
        }
        .knob {
            fill: var(--fill, var(--primary));
            cursor: grab;
        }
        .knob:focus {
            outline: none;
        }
        .knob:focus-visible {
            outline: 2px solid var(--highlight);
            outline-offset: 1px;
        }
    </style>
    <svg viewBox="${CENTER - RADIUS - 3} ${CENTER - RADIUS - 3} ${(RADIUS + 3) * 2} ${(RADIUS + 3) * 2}">
        <circle class="track" cx="${CENTER}" cy="${CENTER}" r="${RADIUS}"/>
        <line class="hand" x1="${CENTER}" y1="${CENTER}" x2="${CENTER}" y2="${CENTER - RADIUS}"/>
        <circle class="hub" cx="${CENTER}" cy="${CENTER}" r="2.5"/>
        <circle class="knob" tabindex="0" role="slider" cx="${CENTER}" cy="${CENTER - RADIUS}" r="7"/>
    </svg>
`;

export class AngleSlider extends HTMLElement {
    static get observedAttributes() {
        return ['min', 'max', 'step', 'value', 'disabled', 'debounce'];
    }

    svg;
    knob;
    hand;
    dragging = false;
    debounceTimer = null;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.appendChild(template.content.cloneNode(true));
        this.svg = shadow.querySelector('svg');
        this.knob = shadow.querySelector('.knob');
        this.hand = shadow.querySelector('.hand');

        this.knob.addEventListener('pointerdown', (event) => this.startDrag(event));
        this.svg.querySelector('.track').addEventListener('pointerdown', (event) => this.startDrag(event));
        this.knob.addEventListener('keydown', (event) => this.onKeydown(event));
    }

    connectedCallback() {
        this.sync();
    }

    disconnectedCallback() {
        clearTimeout(this.debounceTimer);
    }

    attributeChangedCallback() {
        this.sync();
    }

    get min() {
        return this.hasAttribute('min') ? Number(this.getAttribute('min')) : 0;
    }

    get max() {
        return this.hasAttribute('max') ? Number(this.getAttribute('max')) : 360;
    }

    get step() {
        return this.hasAttribute('step') ? Number(this.getAttribute('step')) : 1;
    }

    get wraps() {
        return this.max - this.min >= 360;
    }

    get value() {
        return Number(this.getAttribute('value') ?? 0);
    }

    set value(v) {
        this.setAttribute('value', v);
    }

    startDrag(event) {
        if (this.hasAttribute('disabled')) return;
        event.preventDefault();
        this.dragging = true;
        this.knob.setPointerCapture(event.pointerId);
        this.knob.focus();
        this.updateFromPointer(event);

        const onMove = (e) => {
            if (this.dragging) this.updateFromPointer(e);
        };
        const onUp = (e) => {
            if (!this.dragging) return;
            this.dragging = false;
            this.updateFromPointer(e);
            this.emit('change');
            this.knob.removeEventListener('pointermove', onMove);
            this.knob.removeEventListener('pointerup', onUp);
        };
        this.knob.addEventListener('pointermove', onMove);
        this.knob.addEventListener('pointerup', onUp);
    }

    updateFromPointer(event) {
        const rect = this.svg.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = event.clientX - cx;
        const dy = event.clientY - cy;
        const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
        const angle = ((rawDeg % 360) + 360) % 360;
        this.value = this.snapAngle(angle);
        this.emitDebounced('input');
    }

    onKeydown(event) {
        if (this.hasAttribute('disabled')) return;
        const step = this.step || 1;
        if (event.key === 'Home') {
            this.value = this.snapAngle(this.min);
        } else if (event.key === 'End') {
            this.value = this.snapAngle(this.max);
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
            this.value = this.snapAngle(this.value + step);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
            this.value = this.snapAngle(this.value - step);
        } else {
            return;
        }
        event.preventDefault();
        this.emit('input');
        this.emit('change');
    }

    snapAngle(angle) {
        const step = this.step || 1;
        // Multiplying back by a fractional step leaves float noise (28.8 comes out
        // as 28.800000000000001), so the result keeps only the step's decimals.
        const decimals = (String(step).split('.')[1] ?? '').length;
        const snap = (value) => Number((Math.round(value / step) * step).toFixed(decimals));
        // Angles are taken one turn on from min, so a -180..180 dial reads 350 as -10
        // where a 0..360 dial keeps it. The snap can round up to min + 360, which is
        // min again.
        const turn = (value) => this.min + ((((value - this.min) % 360) + 360) % 360);
        if (this.wraps) {
            const a = snap(turn(angle));
            return a >= this.min + 360 ? this.min : a;
        }
        let a = turn(angle);
        if (a > this.max) {
            a = a - this.max <= this.min + 360 - a ? this.max : this.min;
        }
        return Math.min(this.max, Math.max(this.min, snap(a)));
    }

    sync() {
        const rad = (this.value * Math.PI) / 180;
        const x = CENTER + RADIUS * Math.cos(rad);
        const y = CENTER + RADIUS * Math.sin(rad);
        this.knob.setAttribute('cx', x);
        this.knob.setAttribute('cy', y);
        this.hand.setAttribute('x2', x);
        this.hand.setAttribute('y2', y);
        this.knob.setAttribute('aria-valuenow', this.value);
        this.knob.setAttribute('aria-valuemin', this.min);
        this.knob.setAttribute('aria-valuemax', this.max);
        this.knob.setAttribute('aria-disabled', this.hasAttribute('disabled'));
        this.knob.tabIndex = this.hasAttribute('disabled') ? -1 : 0;
    }

    emitDebounced(kind) {
        const wait = this.hasAttribute('debounce') ? Number(this.getAttribute('debounce')) : DEFAULT_DEBOUNCE;
        clearTimeout(this.debounceTimer);
        if (!wait) {
            this.emit(kind);
            return;
        }
        this.debounceTimer = setTimeout(() => this.emit(kind), wait);
    }

    emit(kind) {
        const valueEvent = new CustomEvent(kind, {
            detail: { value: this.value },
            bubbles: true,
            composed: true,
        });
        // `value` sits on the event itself too, so handlers can read `event.value`.
        valueEvent.value = this.value;
        this.dispatchEvent(valueEvent);
    }
}

customElements.define('angle-slider', AngleSlider);
