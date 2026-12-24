import { Check, PenTool } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import type { BlockAnnotationRecord } from '../../services/db';
import { buildLineAnnotationMap } from './blockAnnotations';
import { BlockStrokeLayer } from './BlockStrokeLayer';

interface RichPreviewProps {
  content: string;
  sketchDataUrl?: string;
  blockAnnotations?: readonly BlockAnnotationRecord[];
  onToggleCheckbox?: (lineIndex: number) => void;
  onEditSketch?: () => void;
  onSwitchToWrite?: () => void;
}

/**
 * Parses ==highlight==, **bold**, *italic*, ~~strike~~, `code`, and <u>underline</u>
 * safely into React nodes without dangerouslySetInnerHTML.
 */
function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern =
    /(<span data-ink="(?:slate|terracotta|sage|ocean|plum|amber)">[\s\S]*?<\/span>|<u>[\s\S]*?<\/u>|`[^`]+`|~~[^~]+~~|==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*)/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  let keyIdx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const raw = match[0];
    const spanMatch = /^<span data-ink="(slate|terracotta|sage|ocean|plum|amber)">([\s\S]*?)<\/span>$/i.exec(raw);
    if (spanMatch) {
      const color = (spanMatch[1] ?? '').toLowerCase();
      tokens.push(
        <span key={`ink-${keyIdx}`} data-ink={color} className={`ink-${color}`}>
          {renderInline(spanMatch[2] ?? '')}
        </span>,
      );
    } else if (/^<u>/i.test(raw) && /<\/u>$/i.test(raw)) {
      tokens.push(
        <u key={`u-${keyIdx}`} className="underline decoration-1 underline-offset-4">
          {renderInline(raw.slice(3, -4))}
        </u>,
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push(
        <code key={`c-${keyIdx}`} className="inline-code">
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (raw.startsWith('~~') && raw.endsWith('~~')) {
      tokens.push(
        <s key={`s-${keyIdx}`} className="line-through opacity-75">
          {renderInline(raw.slice(2, -2))}
        </s>,
      );
    } else if (raw.startsWith('==') && raw.endsWith('==')) {
      tokens.push(
        <mark key={`m-${keyIdx}`} className="mark-highlight font-medium">
          {renderInline(raw.slice(2, -2))}
        </mark>,
      );
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push(
        <strong key={`b-${keyIdx}`} className="font-semibold">
          {renderInline(raw.slice(2, -2))}
        </strong>,
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      tokens.push(
        <em key={`i-${keyIdx}`} className="italic">
          {renderInline(raw.slice(1, -1))}
        </em>,
      );
    }
    keyIdx += 1;
    lastIndex = match.index + raw.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

export function RichPreview({
  content,
  sketchDataUrl,
  blockAnnotations,
  onToggleCheckbox,
  onEditSketch,
  onSwitchToWrite,
}: RichPreviewProps) {
  const hasText = content.trim().length > 0;
  const lines = useMemo(() => content.split('\n'), [content]);
  const lineAnnotations = useMemo(
    () => buildLineAnnotationMap(lines, blockAnnotations),
    [lines, blockAnnotations],
  );

  if (!hasText && !sketchDataUrl) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-12 text-center">
        <p
          className="font-serif-italic"
          style={{ fontSize: 'var(--text-base)', color: 'var(--muted)' }}
        >
          Nothing on this page yet.
        </p>
        {onSwitchToWrite && (
          <button
            type="button"
            onClick={onSwitchToWrite}
            className="ghost-btn min-h-[48px] rounded-full border px-6"
            style={{
              borderColor: 'var(--line)',
              color: 'var(--ink)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Start writing
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col gap-2.5 overflow-x-hidden py-1">
      {hasText && (
        <div className="flex flex-col gap-2">
          {lines.map((line, index) => {
            if (line.trim().length === 0) {
              return <div key={`sp-${index}`} className="h-2" aria-hidden="true" />;
            }

            if (/^---+$/.test(line.trim())) {
              return (
                <hr
                  key={`hr-${index}`}
                  className="my-2 border-0 border-t"
                  style={{ borderColor: 'var(--line)' }}
                />
              );
            }

            const lineStrokes = lineAnnotations.get(index);
            const headingMatch = /^(#{1,4})\s+(.*)$/.exec(line);
            if (headingMatch) {
              const level = (headingMatch[1] ?? '#').length;
              const text = headingMatch[2] ?? '';
              if (level === 1) {
                return (
                  <h1
                    key={`h1-${index}`}
                    className="relative border-b pb-2 font-semibold tracking-[-0.025em]"
                    style={{
                      fontSize: '26px',
                      lineHeight: 1.25,
                      borderColor: 'var(--line)',
                      color: 'var(--ink)',
                    }}
                  >
                    {renderInline(text)}
                    {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                  </h1>
                );
              }
              if (level === 2) {
                return (
                  <h2
                    key={`h2-${index}`}
                    className="relative pt-2 font-semibold tracking-[-0.02em]"
                    style={{
                      fontSize: '22px',
                      lineHeight: 1.3,
                      color: 'var(--ink)',
                    }}
                  >
                    {renderInline(text)}
                    {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                  </h2>
                );
              }
              if (level === 3) {
                return (
                  <h3
                    key={`h3-${index}`}
                    className="relative pt-1 font-semibold tracking-[-0.01em]"
                    style={{
                      fontSize: '18px',
                      lineHeight: 1.35,
                      color: 'var(--ink)',
                    }}
                  >
                    {renderInline(text)}
                    {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                  </h3>
                );
              }
              return (
                <h4
                  key={`h4-${index}`}
                  className="relative pt-1 font-medium uppercase tracking-[0.06em]"
                  style={{
                    fontSize: 'var(--text-sm)',
                    lineHeight: 1.4,
                    color: 'var(--muted)',
                  }}
                >
                  {renderInline(text)}
                  {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                </h4>
              );
            }

            const checkMatch = /^-\s+\[([ xX])\]\s*(.*)$/.exec(line);
            if (checkMatch) {
              const checked = (checkMatch[1] ?? ' ').toLowerCase() === 'x';
              const text = checkMatch[2] ?? '';
              return (
                <button
                  key={`chk-${index}`}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => onToggleCheckbox?.(index)}
                  className="ghost-btn flex min-h-[44px] w-full min-w-0 items-start gap-2.5 rounded-[12px] border-0 bg-transparent px-1 py-1.5 text-left"
                >
                  <span
                    aria-hidden="true"
                    data-checked={checked}
                    className="rich-check-box mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-[6px] border"
                    style={{
                      borderColor: checked ? 'var(--sage)' : 'var(--muted)',
                      backgroundColor: checked ? 'var(--sage)' : 'transparent',
                      color: '#ffffff',
                    }}
                  >
                    {checked && <Check size={13} strokeWidth={2.5} />}
                  </span>
                  <span
                    className={`relative ${checked ? 'line-through opacity-55' : ''}`}
                    style={{
                      fontSize: 'var(--text-base)',
                      lineHeight: 1.6,
                      color: 'var(--ink)',
                      transition: 'opacity 200ms ease',
                    }}
                  >
                    {renderInline(text)}
                    {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                  </span>
                </button>
              );
            }

            const bulletMatch = /^-\s+(.*)$/.exec(line);
            if (bulletMatch) {
              return (
                <div
                  key={`li-${index}`}
                  className="flex items-start gap-3 pl-1"
                  style={{ fontSize: 'var(--text-base)', lineHeight: 1.75 }}
                >
                  <span
                    aria-hidden="true"
                    className="mt-[11px] h-1.5 w-1.5 flex-none rounded-full"
                    style={{ backgroundColor: 'var(--pen-blue)' }}
                  />
                  <span className="relative">
                    {renderInline(bulletMatch[1] ?? '')}
                    {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                  </span>
                </div>
              );
            }

            const quoteMatch = /^>\s+(.*)$/.exec(line);
            if (quoteMatch) {
              return (
                <blockquote
                  key={`qt-${index}`}
                  className="font-serif-italic relative border-l-2 pl-4"
                  style={{
                    borderColor: 'var(--sage)',
                    fontSize: 'var(--text-base)',
                    lineHeight: 1.75,
                    color: 'var(--muted)',
                  }}
                >
                  {renderInline(quoteMatch[1] ?? '')}
                  {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
                </blockquote>
              );
            }

            return (
              <p
                key={`p-${index}`}
                className="relative break-words"
                style={{
                  fontSize: 'var(--text-base)',
                  lineHeight: 1.8,
                  color: 'var(--ink)',
                }}
              >
                {renderInline(line)}
                {lineStrokes && <BlockStrokeLayer strokes={lineStrokes} />}
              </p>
            );
          })}
        </div>
      )}

      {sketchDataUrl && (
        <button
          type="button"
          onClick={onEditSketch}
          aria-label="Edit sketch"
          className="dot-grid-paper paper-note-btn mt-2 flex w-full flex-col gap-2 rounded-[20px] p-3 text-left"
        >
          {onEditSketch && (
            <span
              className="flex items-center gap-1.5 px-1"
              style={{ fontSize: 'var(--text-sm)', color: 'var(--muted)' }}
            >
              <PenTool size={13} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--pen-blue)' }} />
              <span>Doodle · tap to edit</span>
            </span>
          )}
          <img
            src={sketchDataUrl}
            alt="Freehand sketch attached to this journal page"
            className="sketch-ink-layer max-h-[260px] w-full rounded-[14px] object-contain"
          />
        </button>
      )}
    </div>
  );
}
