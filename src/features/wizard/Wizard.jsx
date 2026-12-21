import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useFormText } from '../../hooks/useFormText.js';
import { usePersistentState } from '../../hooks/usePersistentState.js';
import { useServices } from '../../hooks/useServices.js';
import { Icon } from '../../components/ui/index.js';
import { faCircleExclamation } from '../../components/ui/icons.js';
import Container from '../../components/layout/Container.jsx';
import LiveSummary from './LiveSummary.jsx';
import StepNav from './StepNav.jsx';
import Stepper from './Stepper.jsx';
import { STEPS } from './steps.js';

// Everything typed here is kept in this browser's localStorage under this key, and nowhere else.
export const STORAGE_KEY = 'escala-5x2:v1';

export default function Wizard() {
  const { calculator, formDefaults, formState } = useServices();
  const t = useFormText();
  const defaults = useMemo(() => formDefaults.defaults(), [formDefaults]);
  const [data, setData] = usePersistentState(STORAGE_KEY, defaults, (stored) => formState.restore(stored));
  const steps = STEPS.map((s) => ({ ...s, ...t.step(s.id) }));
  const [step, setStep] = useState(() => (data.employees.length && data.activityId ? STEPS.length - 1 : 0));
  const [blocked, setBlocked] = useState(null);
  const headingRef = useRef(null);
  const firstRender = useRef(true);

  const set = (patch) => setData((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) }));
  // The schedule is rebuilt as the form changes; deferring keeps typing smooth on big teams.
  // The staffing advice rebuilds each role many times: it runs only on the result step.
  const deferred = useDeferredValue(data);
  const withAdvice = Boolean(steps[step]?.isResult);
  const result = useMemo(() => calculator.calculate(deferred, { withAdvice }), [calculator, deferred, withAdvice]);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const goTo = (target) => {
    // Going forward needs every step before the target to be complete.
    for (let i = 0; i < target; i += 1) {
      const message = steps[i].canLeave?.(data);
      if (message) {
        setBlocked({ step: i, message });
        setStep(i);
        return;
      }
    }
    setBlocked(null);
    setStep(target);
  };

  const reset = () => {
    setData(defaults);
    setBlocked(null);
    setStep(0);
  };

  const current = steps[Math.min(step, steps.length - 1)];
  // The message follows the form: it changes or goes away as the user fixes what blocked them.
  const blockedMessage = blocked?.step === step ? current.canLeave?.(data) ?? null : null;
  const { Component } = current;

  return (
    <Container as="section" id="escala" className="grid gap-5 py-8" aria-labelledby="step-heading">
      <Stepper steps={steps} current={step} onSelect={goTo} />
      <div className={`grid items-start gap-5 ${current.isResult ? '' : 'lg:grid-cols-[minmax(0,1fr)_18rem]'}`}>
        <form className="card grid gap-6" noValidate onSubmit={(e) => { e.preventDefault(); goTo(Math.min(step + 1, steps.length - 1)); }}>
          <header className="grid gap-1.5 border-b border-line pb-5">
            <p className="m-0 text-sm font-semibold text-brand">Etapa {step + 1} de {steps.length}</p>
            <h2 id="step-heading" ref={headingRef} tabIndex={-1} className="m-0 text-2xl sm:text-3xl">{current.heading}</h2>
            <p className="m-0 text-muted">{current.intro}</p>
          </header>
          <div key={current.id} className="grid gap-6 motion-safe:animate-fade-in">
            <Component data={data} set={set} setData={setData} result={result} onReset={reset} />
          </div>
          {blockedMessage && (
            <p className="m-0 flex items-center gap-2 rounded-xl bg-danger-soft p-3 font-semibold text-danger" role="alert">
              <Icon icon={faCircleExclamation} />
              {blockedMessage}
            </p>
          )}
          <StepNav
            canGoBack={step > 0}
            isLast={step === steps.length - 1}
            isBeforeLast={step === steps.length - 2}
            onBack={() => goTo(step - 1)}
            onReset={() => goTo(0)}
          />
        </form>
        {!current.isResult && <LiveSummary data={data} result={result} onReset={reset} />}
      </div>
    </Container>
  );
}
