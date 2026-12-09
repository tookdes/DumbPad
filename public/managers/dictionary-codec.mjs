export function escapeDictionaryCell(value) {
    return String(value ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/\|/g, '\\|')
        .replace(/<br\s*\/?\s*>/gi, match => '\\' + match)
        .replace(/\r?\n/g, '<br>');
}

function unescapeDictionaryCell(value) {
    let result = '';
    let escaped = false;
    const input = String(value ?? '');
    for (let i = 0; i < input.length; i++) {
        const char = input[i];
        if (escaped) {
            result += char;
            escaped = false;
        } else if (char === '\\') {
            escaped = true;
        } else if (char === '<' && /^<br\s*\/?\s*>/i.test(input.slice(i))) {
            const match = input.slice(i).match(/^<br\s*\/?\s*>/i)[0];
            result += '\n';
            i += match.length - 1;
        } else {
            result += char;
        }
    }
    if (escaped) result += '\\';
    return result;
}

function splitDictionaryRow(line) {
    const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    const cells = [];
    let current = '';
    let escaped = false;
    for (let i = 0; i < trimmed.length; i++) {
        const char = trimmed[i];
        if (escaped) {
            current += '\\' + char;
            escaped = false;
        } else if (char === '\\') {
            escaped = true;
        } else if (char === '|') {
            cells.push(unescapeDictionaryCell(current.replace(/^ | $/g, '')));
            current = '';
        } else {
            current += char;
        }
    }
    if (escaped) current += '\\';
    cells.push(unescapeDictionaryCell(current.replace(/^ | $/g, '')));
    return cells;
}

export function parseDictionaryContent(content) {
    const lines = String(content || '').split(/\r?\n/);
    let afterHeader = false;
    const rows = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line.startsWith('|')) continue;
        const cells = splitDictionaryRow(line);
        if (cells.length < 2) continue;
        if (i === 0 && cells[0].toLowerCase() === 'key' && cells[1].toLowerCase() === 'value') {
            afterHeader = true;
            continue;
        }
        const isSeparator = afterHeader;
        afterHeader = false;
        if (isSeparator && /^:?-{3,}:?$/.test(cells[0]) && /^:?-{3,}:?$/.test(cells[1])) continue;
        rows.push({ key: cells[0], value: cells[1] });
    }
    return rows;
}
