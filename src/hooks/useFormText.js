import { useServices } from './useServices.js';

export function useFormText() {
  return useServices().repositories.formText;
}
