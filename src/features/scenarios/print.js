// Class on <body> while one person's schedule is printed.
export const PRINT_CLASS = 'print-individual';

// Normal printing (the whole schedule) leaves the tools out; printing one person's
// schedule hides everything that does not contain it.
export const PRINT_CSS = `@media print {
  body:not(.${PRINT_CLASS}) .schedule-tools { display: none !important; }
  body.${PRINT_CLASS} :not(:has(.individual-print), .individual-print, .individual-print *) { display: none !important; }
  body.${PRINT_CLASS} .individual-print .overflow-x-auto { overflow: visible; border: 0; }
}`;
