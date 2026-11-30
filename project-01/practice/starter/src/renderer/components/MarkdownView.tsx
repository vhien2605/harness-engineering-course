import { Fragment, type ReactNode } from 'react';

type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'code'; language: string; code: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string }
  | { kind: 'hr' }
  | { kind: 'table'; header: string[]; rows: string[][] };

const BLOCK_START = [
  /^\s{0,3}#{1,6}\s+/,
  /^\s*```/,
  /^\s{0,3}>\s?/,
  /^\s{0,3}[-*+]\s+/,
  /^\s{0,3}\d+[.)]\s+/,
  /^\s{0,3}((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/,
];

function isBlockStart(line: string): boolean {
  return BLOCK_START.some((pattern) => pattern.test(line));
}

function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (/^\s*$/.test(line)) {
      index += 1;
      continue;
    }

    const fence = /^\s*```\s*([\w+#.-]*)\s*$/.exec(line);
    if (fence) {
      index += 1;
      const code: string[] = [];
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ kind: 'code', language: fence[1] ?? '', code: code.join('\n') });
      continue;
    }

    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      blocks.push({
        kind: 'heading',
        level: heading[1].length,
        text: heading[2],
      });
      index += 1;
      continue;
    }

    if (/^\s{0,3}((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/.test(line)) {
      blocks.push({ kind: 'hr' });
      index += 1;
      continue;
    }

    if (/^\s{0,3}>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s{0,3}>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s{0,3}>\s?/, ''));
        index += 1;
      }
      blocks.push({ kind: 'quote', text: quote.join(' ').trim() });
      continue;
    }

    const unordered = /^\s{0,3}[-*+]\s+(.*)$/.exec(line);
    const ordered = /^\s{0,3}\d+[.)]\s+(.*)$/.exec(line);
    if (unordered || ordered) {
      const orderedList = Boolean(ordered);
      const matcher = orderedList ? /^\s{0,3}\d+[.)]\s+(.*)$/ : /^\s{0,3}[-*+]\s+(.*)$/;
      const items: string[] = [];
      while (index < lines.length) {
        const item = matcher.exec(lines[index]);
        if (!item) {
          break;
        }
        items.push(item[1]);
        index += 1;
        while (
          index < lines.length &&
          /^\s{2,}\S/.test(lines[index]) &&
          !isBlockStart(lines[index])
        ) {
          items[items.length - 1] = `${items[items.length - 1]} ${lines[index].trim()}`;
          index += 1;
        }
      }
      blocks.push({ kind: 'list', ordered: orderedList, items });
      continue;
    }

    if (line.includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index + 1] ?? '')) {
      const tableLines: string[] = [line];
      index += 1;
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        tableLines.push(lines[index]);
        index += 1;
      }
      const header = splitRow(tableLines[0]);
      const rows = tableLines.slice(2).map(splitRow);
      blocks.push({ kind: 'table', header, rows });
      continue;
    }

    const paragraph: string[] = [line];
    index += 1;
    while (
      index < lines.length &&
      !/^\s*$/.test(lines[index]) &&
      !isBlockStart(lines[index]) &&
      !(lines[index].includes('|') && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index + 1] ?? ''))
    ) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push({ kind: 'paragraph', text: paragraph.join(' ').trim() });
  }

  return blocks;
}

function splitRow(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const pattern =
    /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_|\[[^\]]+\]\([^)\s]+\))/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${tokenIndex}`;
    tokenIndex += 1;

    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
    if (link) {
      const label = renderInline(link[1], `${key}-label`);
      if (/^https?:\/\//i.test(link[2])) {
        const url = link[2];
        nodes.push(
          <a
            key={key}
            href={url}
            onClick={(event) => {
              event.preventDefault();
              void window.api.app.openExternal(url);
            }}
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(<span key={key}>{label}</span>);
      }
    } else if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith('`')) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('*') || token.startsWith('_')) {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderBlock(block: Block, index: number): ReactNode {
  switch (block.kind) {
    case 'heading': {
      const level = Math.min(6, Math.max(1, block.level));
      const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      return <Tag key={index}>{renderInline(block.text, `h-${index}`)}</Tag>;
    }
    case 'paragraph':
      return <p key={index}>{renderInline(block.text, `p-${index}`)}</p>;
    case 'code':
      return (
        <div className="code-block" key={index}>
          {block.language ? <span className="code-language">{block.language}</span> : null}
          <pre>
            <code>{block.code}</code>
          </pre>
        </div>
      );
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag key={index}>
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{renderInline(item, `li-${index}-${itemIndex}`)}</li>
          ))}
        </ListTag>
      );
    }
    case 'quote':
      return <blockquote key={index}>{renderInline(block.text, `q-${index}`)}</blockquote>;
    case 'hr':
      return <hr key={index} />;
    case 'table':
      return (
        <div className="table-wrap" key={index}>
          <table>
            <thead>
              <tr>
                {block.header.map((cell, cellIndex) => (
                  <th key={cellIndex}>{renderInline(cell, `th-${index}-${cellIndex}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{renderInline(cell, `td-${index}-${rowIndex}-${cellIndex}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function MarkdownView({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return <div className="markdown">{blocks.map((block, index) => <Fragment key={index}>{renderBlock(block, index)}</Fragment>)}</div>;
}
