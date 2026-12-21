// Every code the ComplianceService can report. Each one needs a text in content.json
// (issues.<code>); scripts/validate-db.mjs checks that.
export const ISSUE_CODES = [
  'restDays',
  'dailyLimit',
  'weeklyLimit',
  'overtimeCap',
  'interShift',
  'sunday',
  'unavailable',
  'contractAboveLimit',
  'fewerDays',
  'noEmployees',
  'uncovered',
  // Added with the legal review of December 2026.
  'weeklyRest',
  'consecutiveDays',
  'breakShort',
  'dailyTotal',
  'partTimeOvertime',
  'minorNight',
  'minorOvertime',
  'alternatingRest',
  'shortPost',
  'fixedRestIgnored',
  'holidayWork',
];
