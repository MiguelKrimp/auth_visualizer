import { useEffect, useRef, useState } from 'react';
import { LuMaximize, LuMinimize, LuMinus, LuPlus, LuSettings2, LuWorkflow } from 'react-icons/lu';

import type { AuthFlow, Party, Step } from '../authflow/AuthFlow';
import { StepDetail } from './StepDetail';

const laneStart = 14;
const laneSpacing = 36;
const lanePosition = (index: number) => laneStart + laneSpacing * index + '%';

const artwork: Record<Party, string> = {
  Client: 'client',
  Server: 'server',
  Database: 'database',
  Authenticator: 'authenticator',
  'Identity provider': 'provider',
};
type Props = {
  flow: AuthFlow;
  steps: Step[];
  index: number;
  select: (index: number) => void;
  status: string;
  setImage: (image: string) => void;
};

export function Diagram({ flow, steps, index, select, status, setImage }: Props) {
  const [zoom, setZoom] = useState(100);
  const [expanded, setExpanded] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const actors = useRef<HTMLDivElement>(null);
  const selected = steps[index];
  const parties: Party[] = ['Client', 'Server', flow.thirdParty];
  useEffect(() => {
    const area = board.current;
    if (!area) return;
    const target = area.querySelector<HTMLElement>('.message.active');
    if (!target) {
      area.scrollTop = 0;
      return;
    }
    const rect = target.getBoundingClientRect();
    const viewport = area.getBoundingClientRect();
    if (rect.top < viewport.top + 90 || rect.bottom > viewport.bottom - 18) {
      area.scrollTop += rect.top - viewport.top - viewport.height / 2;
    }
    if (rect.left < viewport.left || rect.right > viewport.right) {
      area.scrollLeft += rect.left - viewport.left + (rect.width - viewport.width) / 2;
    }
  }, [index, steps]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  return (
    <section
      className={'panel diagram' + (expanded ? ' expanded' : '')}
      aria-label="Sequence diagram"
    >
      <div className="row bar">
        <h3>
          <LuWorkflow />
          Sequence diagram
          <span role="status" className={'badge ' + status}>
            {status}
          </span>
        </h3>
        <div className="tools zoom">
          <button
            className="icon"
            aria-label="Zoom out"
            disabled={zoom <= 70}
            onClick={() => setZoom(zoom - 10)}
          >
            <LuMinus />
          </button>
          <button aria-label="Reset zoom" onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <button
            className="icon"
            aria-label="Zoom in"
            disabled={zoom >= 150}
            onClick={() => setZoom(zoom + 10)}
          >
            <LuPlus />
          </button>
          <button
            className="icon"
            aria-label={expanded ? 'Exit expanded view' : 'Expand diagram'}
            title={expanded ? 'Exit expanded view' : 'Expand diagram'}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <LuMinimize /> : <LuMaximize />}
          </button>
        </div>
      </div>
      <div
        ref={board}
        className="board"
        onScroll={(e) =>
          e.currentTarget.classList.toggle(
            'scrolled',
            e.currentTarget.scrollTop > (actors.current?.clientHeight ?? 0),
          )
        }
      >
        <div className="chart" style={{ fontSize: zoom + '%', width: Math.max(100, zoom) + '%' }}>
          <div ref={actors} className="actors">
            {parties.map((name, i) => (
              <div className={'party p' + i} key={name}>
                <img src={'/actors/' + artwork[name] + '.svg'} alt="" />
              </div>
            ))}
          </div>
          <div className="names">
            {parties.map((name, i) => (
              <strong key={name} className={'p' + i}>
                {name}
              </strong>
            ))}
          </div>
          <div className="sequence">
            {parties.map((name, i) => (
              <i key={name} className={'lane p' + i} style={{ left: lanePosition(i) }} />
            ))}
            {steps.map((step, i) => {
              const from = parties.indexOf(step.from);
              const to = parties.indexOf(step.to);
              const local = from === to;
              const direction = local ? 'local' : from < to ? 'forward' : 'backward';
              return (
                <div key={i} className={'event p' + from + (step.error ? ' error' : '')}>
                  <button
                    className={'message ' + direction + (i === index ? ' active' : '')}
                    style={{
                      left: lanePosition(Math.min(from, to)),
                      width: local ? 'auto' : Math.abs(from - to) * laneSpacing + '%',
                    }}
                    onClick={() => select(i === index ? -1 : i)}
                    aria-pressed={i === index}
                  >
                    <span className="caption">
                      <b>{i + 1}</b>
                      {local && <LuSettings2 />}
                      <span>{step.label}</span>
                    </span>
                    {!local && <i className="arrow" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {selected && (
        <div className="compact-detail" key={index}>
          <StepDetail step={selected} setImage={setImage} />
        </div>
      )}
      <div className="legend">
        <span>
          <i />
          Request
        </span>
        <span>
          <i />
          Response
        </span>
        <span>
          <LuSettings2 />
          Internal step
        </span>
      </div>
    </section>
  );
}
