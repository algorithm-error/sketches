/*
 * A caption followed by three periods that blink in turn: "Playing...", "Loading...".
 * Takes the caption as its content and the size and color from around it; the
 * periods are text in the same font, so they sit on the caption's baseline.
 */

const template = document.createElement('template');
template.innerHTML = `
    <style>
        :host {
            display: inline;
            font-family: var(--monospace, monospace);
            text-transform: uppercase;
            white-space: nowrap;
        }
        .dot {
            animation: dot-blink 1.2s infinite;
        }
        .dot:nth-child(2) {
            animation-delay: 0.2s;
        }
        .dot:nth-child(3) {
            animation-delay: 0.4s;
        }
        @keyframes dot-blink {
            0% { opacity: 0.25; }
            33% { opacity: 1; }
            100% { opacity: 0.25; }
        }
    </style><slot></slot>&nbsp;<span aria-hidden="true"><span class="dot">.</span><span class="dot">.</span><span class="dot">.</span></span>`;

export class LoadingLabel extends HTMLElement {
    constructor() {
        super();
        this.attachShadow({ mode: 'open' }).appendChild(template.content.cloneNode(true));
    }
}

customElements.define('loading-label', LoadingLabel);
