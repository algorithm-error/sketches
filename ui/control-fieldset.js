const template = document.createElement('template');
template.innerHTML = `
    <style>
        :host {
            font-size: var(--font-size);
            position: relative;
            box-sizing: border-box;
            border: 1px solid color-mix(in srgb, var(--foreground) 50%, transparent);
            border-radius: 0.25em;
            /* Cancels the side padding and border, so the content lines up with controls outside the fieldset. */
            margin: 0 calc(-0.75em - 1px);
            padding: 1.25em 0.75em 1em 0.75em;
            display: flex;
            flex-direction: column;
            gap: 1.5em;
        }
        .label {
            position: absolute;
            top: -0.65em;
            left: 1em;
            color: var(--color);
            background: var(--background);
            padding: 0 0.5em;
        }
    </style>
    <div class="label" part="label"></div>
    <slot></slot>
`;

class ControlFieldset extends HTMLElement {
    static get observedAttributes() {
        return ['label'];
    }

    labelEl;

    constructor() {
        super();
        const shadow = this.attachShadow({ mode: 'open' });
        shadow.appendChild(template.content.cloneNode(true));
        this.labelEl = shadow.querySelector('.label');
    }

    connectedCallback() {
        this.sync();
    }

    attributeChangedCallback() {
        this.sync();
    }

    sync() {
        this.labelEl.textContent = this.getAttribute('label') || '';
    }
}

customElements.define('control-fieldset', ControlFieldset);
