/*
 * Makes p5's window wheel and touch listeners passive. p5 adds them with passive: false,
 * so before scrolling the browser waits for the sketch's thread in case a listener
 * cancels it. Embedded in an article, a sketch shares that thread with the page, and
 * a slow draw in any of them freezes scrolling over every sketch for seconds. None of
 * the sketches cancel scrolling. scripts/site.mjs loads this before p5 on every published page.
 */
{
    const scrollEvents = new Set(['wheel', 'mousewheel', 'touchstart', 'touchmove']);
    const addEventListener = window.addEventListener;
    window.addEventListener = function (type, listener, options) {
        if (scrollEvents.has(type)) {
            options = { ...(typeof options === 'object' ? options : { capture: Boolean(options) }), passive: true };
        }
        return addEventListener.call(this, type, listener, options);
    };
}
