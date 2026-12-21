import { useEffect, useRef, useState } from 'react';
import { loadScenarios, saveScenarios } from './scenarioStore.js';

// The saved scenarios, mirrored in localStorage.
export function useScenarios() {
  const [scenarios, setScenarios] = useState(() => loadScenarios());
  const first = useRef(true);
  useEffect(() => {
    // Loading does not need to be written back.
    if (first.current) {
      first.current = false;
      return;
    }
    saveScenarios(scenarios);
  }, [scenarios]);
  return [scenarios, setScenarios];
}
