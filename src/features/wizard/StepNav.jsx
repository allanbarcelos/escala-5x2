import { Icon } from '../../components/ui/index.js';
import { faArrowLeft, faArrowRight, faArrowRotateLeft, faWandMagicSparkles } from '../../components/ui/icons.js';

export default function StepNav({ canGoBack, isLast, isBeforeLast, onBack, onReset }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5 no-print">
      {canGoBack ? (
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <Icon icon={faArrowLeft} />
          Voltar
        </button>
      ) : <span />}
      {/* Distinct keys: otherwise React reuses the same <button> and, once the reset re-renders
          the first step, the click finishes on a submit button and advances one step. */}
      {isLast ? (
        <button key="reset" type="button" className="btn btn-ghost" onClick={(e) => { e.preventDefault(); onReset(); }}>
          <Icon icon={faArrowRotateLeft} />
          Voltar ao início
        </button>
      ) : (
        <button key="next" type="submit" className="btn btn-primary">
          {isBeforeLast ? <><Icon icon={faWandMagicSparkles} /> Montar a escala</> : <>Continuar <Icon icon={faArrowRight} /></>}
        </button>
      )}
    </div>
  );
}
