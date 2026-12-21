import { isValidIsoDate } from '../../lib/referenceDate.js';
import { isValidTime } from '../../lib/time.js';

const DAY_NAMES = ['segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado', 'domingo'];

const key = (name) => String(name ?? '').trim().toLocaleLowerCase('pt-BR');

// Problems that block leaving the operation step, keyed by what they belong to, so each field
// shows its own message and "Continuar" shows the first one.
export function operationErrors(data) {
  const days = {};
  const roles = {};
  const bands = {};
  const holidays = {};
  const messages = [];

  data.days.forEach((d, i) => {
    if (d.open && (!isValidTime(d.from) || !isValidTime(d.to))) {
      days[i] = `Informe a abertura e o fechamento de ${DAY_NAMES[i]} (ex.: 08:00).`;
      messages.push(days[i]);
    }
  });

  const seen = new Set();
  for (const r of data.roles) {
    const name = key(r.name);
    const label = name ? `Função “${r.name.trim()}”` : 'Função sem nome';
    if (!name) roles[r.id] = 'Dê um nome à função.';
    else if (seen.has(name)) roles[r.id] = 'Já existe uma função com este nome. Use outro.';
    seen.add(name);
    if (roles[r.id]) messages.push(`${label}: ${roles[r.id]}`);
    for (const b of r.bands ?? []) {
      if (!isValidTime(b.from) || !isValidTime(b.to)) bands[b.id] = 'Informe o início e o fim da faixa.';
      else if (b.from === b.to) bands[b.id] = 'O início e o fim da faixa são iguais: ajuste um dos horários.';
      if (bands[b.id]) messages.push(`${label}, faixa de horário: ${bands[b.id]}`);
    }
  }

  for (const h of data.holidays?.custom ?? []) {
    if (!isValidIsoDate(h.date)) {
      holidays[h.id] = 'Informe uma data válida.';
      messages.push(`Feriado ${h.name ? `“${h.name}”` : 'sem nome'}: ${holidays[h.id]}`);
    }
  }

  return { days, roles, bands, holidays, first: messages[0] ?? null };
}

// Message that blocks leaving the operation step, or null.
export function operationBlocker(data) {
  if (!data.days.some((d) => d.open)) return 'Marque ao menos um dia de funcionamento.';
  const { first } = operationErrors(data);
  return first ? `${first} Corrija para continuar.` : null;
}

// "Caixa 3" → the first "Caixa N" not taken yet, so quick add never repeats a name.
export function nextFreeNames(base, taken, count) {
  const used = new Set(taken.map(key));
  const names = [];
  for (let n = 1; names.length < count; n += 1) {
    const name = `${base} ${n}`;
    if (!used.has(key(name))) {
      names.push(name);
      used.add(key(name));
    }
  }
  return names;
}
