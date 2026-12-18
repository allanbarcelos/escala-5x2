import { VersionedRepository } from './VersionedRepository.js';

export class RegimeRepository extends VersionedRepository {
  all() { return this.collection('regimes'); }
  get(id) { return this.all().find((r) => r.id === id) ?? null; }
}
