import { useState } from 'react';
import { Icon, Tabs } from '../../components/ui/index.js';
import { faCalendarDays } from '../../components/ui/icons.js';
import IndividualSchedule from '../steps/schedule/IndividualSchedule.jsx';
import MonthCalendar from '../steps/schedule/MonthCalendar.jsx';
import { PRINT_CSS } from './print.js';
import ScenariosPanel from './ScenariosPanel.jsx';

const TABS = [
  { id: 'month', label: 'Calendário do mês' },
  { id: 'person', label: 'Escala individual' },
  { id: 'scenarios', label: 'Cenários e backup' },
];

// The schedule on real dates, per person, and saved scenarios, in tabs to keep the page short.
export default function ScheduleTools({ result, data, set }) {
  const [tab, setTab] = useState('month');
  return (
    <section aria-labelledby="tools-title" className="schedule-tools grid gap-3">
      <style>{PRINT_CSS}</style>
      <h3 id="tools-title" className="m-0 flex items-center gap-2 text-xl">
        <Icon icon={faCalendarDays} className="text-brand" />
        Calendário, escala individual e cenários
      </h3>
      <Tabs label="Ferramentas da escala" tabs={TABS} active={tab} onChange={setTab}>
        {(id) => {
          if (id === 'person') return <IndividualSchedule result={result} data={data} />;
          if (id === 'scenarios') return <ScenariosPanel result={result} data={data} set={set} />;
          return <MonthCalendar result={result} data={data} />;
        }}
      </Tabs>
    </section>
  );
}
