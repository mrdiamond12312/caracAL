import { X } from '@phosphor-icons/react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { LogLine } from '@/components/LogLine';

const POLL_MS = 2_000;
const CARACAL = 'caracAL';

export type TLogModalProps = {
  onClose: () => void;
};

/** caracAL's whole log, as the cmd window shows it, large enough to read */
export const LogModal: React.FC<TLogModalProps> = ({ onClose }) => {
  const [lines, setLines] = useState<API.TLogLine[]>([]);
  const [who, setWho] = useState<string>();
  const bodyRef = useRef<HTMLDivElement>(null);
  const isAtBottom = useRef(true);
  // the page re-renders 20 times a second, a fresh onClose must not restart the polling
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const poll = () =>
      fetch('/log')
        .then((res) => res.json())
        .then(setLines)
        .catch(() => undefined);
    poll();
    const timer = setInterval(poll, POLL_MS);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close.current();
    addEventListener('keydown', onKey);
    return () => (clearInterval(timer), removeEventListener('keydown', onKey));
  }, []);

  // follow new lines, unless you scrolled up to read
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (body && isAtBottom.current) body.scrollTop = body.scrollHeight;
  }, [lines, who]);

  const names = [CARACAL, ...new Set(lines.map((line) => line.cname).filter(Boolean) as string[])];
  const shown = who ? lines.filter((line) => (line.cname ?? CARACAL) === who) : lines;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-[min(1100px,90vw)] h-[80vh] bg-hud-panel/95 border-r-4 border-hud-accent font-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3 py-2 border-b border-white/10">
          <span className="small-caps text-lg text-hud-accent">caracAL log</span>
          <div className="flex flex-wrap gap-1 ml-4">
            {[undefined, ...names].map((name) => (
              <button
                key={name ?? 'all'}
                type="button"
                onClick={() => setWho(name)}
                className={`px-2 small-caps ${
                  who === name ? 'bg-hud-accent text-hud-ink' : 'text-neutral-300 hover:text-white'
                }`}
              >
                {name ?? 'All'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto text-neutral-300 hover:text-white"
          >
            <X size={20} weight="bold" />
          </button>
        </div>
        <div
          ref={bodyRef}
          onScroll={(event) => {
            const body = event.currentTarget;
            isAtBottom.current = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
          }}
          className="flex-1 overflow-auto p-3 text-base leading-relaxed"
        >
          {shown.map((line, index) => (
            <LogLine key={index} line={line} isFull />
          ))}
        </div>
      </div>
    </div>
  );
};
