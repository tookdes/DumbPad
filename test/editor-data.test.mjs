import assert from 'node:assert/strict';
import test from 'node:test';
import {createPadSaves} from '../public/managers/pad-saves.mjs';
import {escapeDictionaryCell,parseDictionaryContent} from '../public/managers/dictionary-codec.mjs';

test('two pads retain independent edits when switching within the debounce window', async () => {
    const calls = [];
    const q = createPadSaves((...args) => calls.push(args));
    q.schedule('a', 'old'); q.schedule('b', 'keep b'); q.schedule('a', 'new');
    await q.flush('a'); await q.flush('b');
    assert.deepEqual(calls, [['a','new'],['b','keep b']]);
});
test('saving the same pad respects completion order', async () => {
    let release;
    const calls = [];
    const q = createPadSaves(async (id, value) => {
        calls.push(value);
        if (value === 1) await new Promise(r => {release = r});
    });
    const a=q.save('a',1); const b=q.save('a',2);
    await Promise.resolve();
    assert.deepEqual(calls,[1]); release();
    await Promise.all([a,b]); assert.deepEqual(calls,[1,2]);
});
test('dictionary data survives round trips including Markdown-like or padded values', () => {
    const rows = [['---','---'],['Key','Value'],[' spaces ', '  '],['pipe|slash\\','<bR />\n\\<br>']];
    const table='| Key | Value |\n| --- | --- |\n'+rows.map(r=>'| '+r.map(escapeDictionaryCell).join(' | ')+' |').join('\n');
    assert.deepEqual(parseDictionaryContent(table), rows.map(([key,value])=>({key,value})));
    assert.deepEqual(parseDictionaryContent('| Key | Value |\n| --- | --- |\n| A | old<br>line |'), [{key:'A',value:'old\nline'}]);
});

import {replacePadOptions} from '../public/managers/pad-picker.mjs';
test('a stale history cookie falls back to the default pad; names stay plain text', () => {
    const select = { ownerDocument: {createElement: () => ({})}, replaceChildren(...options) {this.options=options} };
    const pads = [{id:'other',name:'Plan <2027>'},{id:'default',name:'Default'}];
    assert.equal(replacePadOptions(select,pads,'gone'), 'default');
    assert.equal(select.value,'default');
    assert.equal(select.options[0].textContent,'Plan <2027>');
    assert.equal(replacePadOptions(select,pads,'other'), 'other');
    assert.equal(replacePadOptions(select,[],'gone'), undefined);
});
