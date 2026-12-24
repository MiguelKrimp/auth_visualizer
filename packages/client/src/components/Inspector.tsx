import { useEffect, useRef } from 'react';
import { LuArrowUpRight, LuChevronRight, LuListOrdered, LuShieldAlert } from 'react-icons/lu';

import type { AuthFlow, Step } from '../authflow/AuthFlow';
import { StepDetail } from './StepDetail';

type Props = {
  flow: AuthFlow;
  steps: Step[];
  index: number;
  select: (index: number | null) => void;
  live: boolean;
  setImage: (image: string) => void;
};

export function Inspector({ flow, steps, index, select, live, setImage }: Props) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const container = list.current;
    const item = container?.children[index];
    if (container && item) {
      const bounds = container.getBoundingClientRect();
      const rect = item.getBoundingClientRect();
      if (rect.top < bounds.top || rect.bottom > bounds.bottom)
        container.scrollTop += rect.top - bounds.top;
    }
  }, [index, steps]);
  return (
    <aside className="panel inspector">
      <div className="summary">
        <div className="row">
          <h3>
            <span>
              <flow.icon />
            </span>
            {flow.label}
          </h3>
          <a
            href={flow.infoLink}
            aria-label={'Read the ' + flow.label + ' specification'}
            target="_blank"
            rel="noreferrer"
          >
            Docs <LuArrowUpRight />
          </a>
        </div>
        <p>{flow.description}</p>
      </div>
      <section className="steps">
        <h3>
          <LuListOrdered />
          {live ? 'Live steps' : 'Flow steps'} <span>{steps.length}</span>
        </h3>
        <ol ref={list}>
          {steps.map((step, i) => (
            <li key={i} className={(i === index ? 'selected' : '') + (step.error ? ' error' : '')}>
              <button aria-expanded={i === index} onClick={() => select(i === index ? -1 : i)}>
                <b>{i + 1}</b>
                {step.label}
                <LuChevronRight />
              </button>
              {i === index && <StepDetail step={step} setImage={setImage} />}
            </li>
          ))}
        </ol>
      </section>
      <div className="note">
        <h4>
          <LuShieldAlert />
          Security note
        </h4>
        <p>{flow.note}</p>
      </div>
    </aside>
  );
}
