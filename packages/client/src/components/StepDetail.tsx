import { LuImage } from 'react-icons/lu';

import type { Step } from '../authflow/AuthFlow';

export function StepDetail({ step, setImage }: { step: Step; setImage: (image: string) => void }) {
  const { image } = step;
  return (
    <div className="detail">
      <strong>
        {step.from}
        {step.to !== step.from ? ' → ' + step.to : ' · Internal'}
      </strong>
      {step.detail && <p>{step.detail}</p>}
      {step.data !== undefined && (
        <details>
          <summary>Inspect data</summary>
          <pre>{JSON.stringify(step.data, null, 2)}</pre>
        </details>
      )}
      {image && (
        <button className="link" onClick={() => setImage(image)}>
          <LuImage />
          View image
        </button>
      )}
    </div>
  );
}
