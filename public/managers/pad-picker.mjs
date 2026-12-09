// Rebuild the options before resolving a stale history cookie or URL.
export function replacePadOptions(select, pads, requested) {
    const chosen = pads.find(pad => pad.id === requested)
        || pads.find(pad => pad.id === 'default') || pads[0];
    select.replaceChildren(...pads.map(pad => {
        const option = select.ownerDocument.createElement('option');
        option.value = pad.id;
        option.textContent = pad.name;
        return option;
    }));
    if (chosen) select.value = chosen.id;
    return chosen?.id;
}
