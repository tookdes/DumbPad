export function createPadSaves(write, delay = 300) {
    const pending = new Map();
    const running = new Map();

    function save(id, ...args) {
        const queued = pending.get(id);
        if (queued) clearTimeout(queued.timer);
        pending.delete(id);
        const result = (running.get(id) || Promise.resolve()).then(() => write(id, ...args));
        // A failed save must not block later edits.
        const settled = result.catch(() => {}).finally(() => {
            if (running.get(id) === settled) running.delete(id);
        });
        running.set(id, settled);
        return result;
    }
    function flush(id) {
        const queued = pending.get(id);
        return queued ? save(id, ...queued.args) : running.get(id);
    }
    function schedule(id, ...args) {
        clearTimeout(pending.get(id)?.timer);
        pending.set(id, { args, timer: setTimeout(() => flush(id), delay) });
    }
    return { save, flush, schedule };
}
