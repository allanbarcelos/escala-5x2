import { VersionedRepository } from './VersionedRepository.js';

export class FormTextRepository extends VersionedRepository {
  step(id) {
    const step = this.section.steps[id];
    if (!step) throw new Error(`form-text.json: "steps.${id}" not found`);
    return step;
  }
  dayShort(i) { return this.section.days.short[i]; }
  dayLong(i) { return this.section.days.long[i]; }
  shiftPreferences() { return this.section.shiftPreferences; }
  spreadsheet() { return this.section.spreadsheet; }
}
