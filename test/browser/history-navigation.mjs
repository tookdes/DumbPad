// Against a disposable local checkout: npm ci; npm start.
// Install Playwright and its Chromium first, then run:
// DUMBPAD_BROWSER_TEST_URL=http://127.0.0.1:3000 node --test test/browser/history-navigation.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

const url = process.env.DUMBPAD_BROWSER_TEST_URL;

test('real back/forward navigation recovers the editor and respects switch ordering', { skip: !url }, async () => {
    const origin = new URL(url).origin;
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
    const { chromium } = await import('playwright');
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    try {
        const context = await browser.newContext({ serviceWorkers: 'block' });
        const page = await context.newPage();
        // Isolate both read and write routes. Never read or change a real pad.
        const pads = ['a', 'b', 'c'].map(id => ({ id, name: id, mode: 'text' }));
        const saved = new Map(pads.map(({ id }) => [id, 'note-' + id]));
        await page.route('**/api/notepads', route => route.fulfill({ json: { notepads_list: pads, note_history: 'a' } }));
        let waitForA, waitForSave;
        const reads = [];
        await page.route('**/api/notes/*', async route => {
            const id = new URL(route.request().url()).pathname.split('/').pop();
            if (route.request().method() === 'POST') {
                if (waitForSave) await waitForSave;
                saved.set(id, route.request().postDataJSON().content);
                return route.fulfill({ json: { success: true } });
            }
            reads.push(id);
            if (id === 'c') return route.fulfill({ status: 503, json: { error: 'test read failure' } });
            if (id === 'a' && waitForA) await waitForA;
            return route.fulfill({ json: { content: saved.get(id) } });
        });
        const ready = (id, text) => page.waitForFunction(([id, text]) =>
            document.querySelector('#notepad-selector').value === id &&
            !document.querySelector('#editor').inert && !document.querySelector('#dictionary-editor').inert &&
            document.querySelector('#editor').value === text, [id, text]);

        await page.goto(origin + '/?id=a');
        await ready('a', 'note-a');
        const selector = page.locator('#notepad-selector');
        await selector.selectOption('b');
        await ready('b', 'note-b');
        const historyLength = await page.evaluate(() => history.length);
        const failure = page.waitForResponse(r => r.url().endsWith('/api/notes/c') && r.status() === 503);
        await selector.selectOption('c');
        await failure;
        await page.waitForFunction(() => document.querySelector('#editor').inert);
        await page.evaluate(() => history.back());
        await ready('a', 'note-a');
        assert.equal(await page.evaluate(() => history.length), historyLength);

        // Hold an old history load in flight until a newer selection has won.
        await page.evaluate(() => history.forward());
        await ready('b', 'note-b');
        let release;
        waitForA = new Promise(resolve => { release = resolve; });
        const aRequest = page.waitForRequest(r => r.url().endsWith('/api/notes/a'));
        const aResponse = page.waitForResponse(r => r.url().endsWith('/api/notes/a'));
        await page.evaluate(() => history.back());
        await aRequest;
        await page.evaluate(() => history.forward());
        await ready('b', 'note-b');
        release();
        await (await aResponse).finished();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await ready('b', 'note-b');
        assert.equal(await page.evaluate(() => history.length), historyLength);

        // Reselect a pad before its autosave completes: the GET must see the new draft.
        let releaseSave;
        waitForSave = new Promise(resolve => { releaseSave = resolve; });
        const pendingSave = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/notes/b'));
        await page.locator('#editor').fill('draft-b');
        await page.evaluate(() => history.back());
        await ready('a', 'note-a');
        const beforeForward = reads.filter(id => id === 'b').length;
        await page.evaluate(() => history.forward());
        await pendingSave;
        await page.waitForFunction(() => document.querySelector('#editor').inert);
        assert.equal(reads.filter(id => id === 'b').length, beforeForward);
        releaseSave();
        await ready('b', 'draft-b');
        assert.equal(saved.get('a'), 'note-a');
        assert.equal(saved.get('b'), 'draft-b');
    } finally {
        await browser.close();
    }
});
