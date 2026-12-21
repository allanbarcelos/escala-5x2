// Composition root: wires repositories and services for one reference date.
import { ContentRepository } from '../repositories/ContentRepository.js';
import { FormTextRepository } from '../repositories/FormTextRepository.js';
import { LaborRulesRepository } from '../repositories/LaborRulesRepository.js';
import { RegimeRepository } from '../repositories/RegimeRepository.js';
import { SectorRepository } from '../repositories/SectorRepository.js';
import { SourceRepository } from '../repositories/SourceRepository.js';
import { AlternatingPlanner } from './AlternatingPlanner.js';
import { ComplianceService } from './ComplianceService.js';
import { FormDefaultsService } from './FormDefaultsService.js';
import { FormStateService } from './FormStateService.js';
import { LimitsService } from './LimitsService.js';
import { OvertimeService } from './OvertimeService.js';
import { RestDayPlanner } from './RestDayPlanner.js';
import { ScheduleBuilder } from './ScheduleBuilder.js';
import { ScheduleCalculator } from './ScheduleCalculator.js';
import { SectorService } from './SectorService.js';
import { ShiftPlacementService } from './ShiftPlacementService.js';
import { SpreadsheetService } from './SpreadsheetService.js';
import { StaffingAdvisor } from './StaffingAdvisor.js';

export function createServices(database, referenceDate) {
  const laborRulesRepository = new LaborRulesRepository(database.laborRules, referenceDate);
  const regimeRepository = new RegimeRepository(database.regimes, referenceDate);
  const sectorRepository = new SectorRepository(database.sectors, referenceDate);
  const sourceRepository = new SourceRepository(database.sources, referenceDate);
  const contentRepository = new ContentRepository(database.content, referenceDate);
  const formTextRepository = new FormTextRepository(database.formText, referenceDate);

  const sectorService = new SectorService(sectorRepository, regimeRepository, laborRulesRepository);
  const limitsService = new LimitsService(laborRulesRepository, regimeRepository);
  const placement = new ShiftPlacementService(limitsService);
  const scheduleBuilder = new ScheduleBuilder({
    limitsService,
    placement,
    restDayPlanner: new RestDayPlanner(),
    alternatingPlanner: new AlternatingPlanner(),
  });
  const overtimeService = new OvertimeService(limitsService);
  const formDefaultsService = new FormDefaultsService(sectorService, limitsService);
  const formStateService = new FormStateService(formDefaultsService, sectorService);

  return {
    meta: database.meta,
    referenceDate,
    repositories: {
      laborRules: laborRulesRepository,
      regimes: regimeRepository,
      sectors: sectorRepository,
      sources: sourceRepository,
      content: contentRepository,
      formText: formTextRepository,
    },
    sectors: sectorService,
    limits: limitsService,
    builder: scheduleBuilder,
    calculator: new ScheduleCalculator({
      sectorService,
      limitsService,
      scheduleBuilder,
      overtimeService,
      complianceService: new ComplianceService(limitsService),
      staffingAdvisor: new StaffingAdvisor(scheduleBuilder, overtimeService),
      laborRulesRepository,
      referenceDate,
    }),
    formDefaults: formDefaultsService,
    formState: formStateService,
    spreadsheets: new SpreadsheetService({ formTextRepository, formStateService, formDefaultsService, sectorService, limitsService }),
  };
}
