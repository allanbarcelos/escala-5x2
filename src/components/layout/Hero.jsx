import { useServices } from '../../hooks/useServices.js';
import { formatDate } from '../../lib/format.js';
import Icon from '../ui/Icon.jsx';
import { faCalendarDays, faClock, faFileExcel, faShieldHalved } from '../ui/icons.js';
import Container from './Container.jsx';

export default function Hero() {
  const { referenceDate, repositories } = useServices();
  const workweek = repositories.laborRules.workweek();
  const rest = `${workweek.restDaysPerWeek} ${workweek.restDaysPerWeek > 1 ? 'repousos' : 'repouso'}`;
  const highlights = [
    { icon: faClock, text: `Até ${workweek.weeklyHours} h por semana e ${rest} semanais` },
    { icon: faCalendarDays, text: 'Rodízio de domingos e 11 h entre jornadas' },
    { icon: faFileExcel, text: 'Cadastro e escala em planilha do Excel' },
  ];
  return (
    <section className="border-b border-line bg-gradient-to-b from-brand-soft/60 to-canvas py-10 sm:py-14">
      <Container className="grid gap-5">
        <p className="m-0 w-fit rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand">
          Regras em vigor em {formatDate(referenceDate)}
        </p>
        <h1 className="m-0 max-w-3xl text-3xl tracking-tight sm:text-5xl">Monte a escala 5x2 da sua equipe sem hora extra desnecessária</h1>
        <p className="m-0 max-w-3xl text-lg text-muted">
          Escolha o ramo da empresa, informe o horário de funcionamento e cadastre os funcionários. O site distribui folgas e turnos respeitando a EC 141/2026 e mostra quanta hora extra sobra e quantas contratações a eliminariam.
        </p>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {highlights.map((h) => (
            <li key={h.text} className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium">
              <Icon icon={h.icon} className="text-brand" />
              {h.text}
            </li>
          ))}
        </ul>
        <p className="m-0 flex max-w-3xl items-start gap-3 rounded-xl border-2 border-ok bg-ok-soft p-4 font-semibold">
          <Icon icon={faShieldHalved} className="mt-1 text-xl text-ok" />
          <span>Os dados dos funcionários ficam só no seu navegador. Nada é enviado a nenhum servidor: não há cadastro, login nem banco de dados.</span>
        </p>
      </Container>
    </section>
  );
}
