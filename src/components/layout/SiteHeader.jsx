import { useEffect, useState } from 'react';
import { useServices } from '../../hooks/useServices.js';
import { scrollToSection } from '../../lib/scroll.js';
import Icon from '../ui/Icon.jsx';
import { faBars, faXmark } from '../ui/icons.js';
import BrandMark from './BrandMark.jsx';
import Container from './Container.jsx';
import { SECTIONS } from './navigation.js';

export default function SiteHeader({ siteName }) {
  const content = useServices().repositories.content;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (e) => {
    setOpen(false);
    scrollToSection(e);
  };

  const links = SECTIONS.map((s) => (
    <li key={s.href}>
      <a href={s.href} onClick={go} className="block rounded-lg px-3 py-2 font-medium text-muted no-underline hover:bg-surface-2 hover:text-ink">
        {content.label(s.label)}
      </a>
    </li>
  ));

  return (
    <>
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:font-semibold focus:text-on-brand"
        href="#escala"
        onClick={scrollToSection}
      >
        {content.label('skipToCalculator')}
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur no-print">
        <Container className="flex min-h-16 items-center justify-between gap-4">
          <a className="flex items-center gap-2.5 text-lg font-extrabold text-ink no-underline" href="#topo" onClick={go} aria-label={`${siteName}, início`}>
            <BrandMark />
            <span>{siteName}</span>
          </a>
          <nav aria-label={content.label('navAria')} className="hidden md:block">
            <ul className="flex gap-1">{links}</ul>
          </nav>
          <button
            type="button"
            className="btn btn-ghost btn-sm md:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((v) => !v)}
          >
            <Icon icon={open ? faXmark : faBars} />
            Menu
          </button>
        </Container>
        {open && (
          <nav id="mobile-nav" aria-label={content.label('navAria')} className="border-t border-line bg-surface md:hidden motion-safe:animate-fade-in">
            <Container as="ul" className="grid gap-1 py-3">{links}</Container>
          </nav>
        )}
      </header>
    </>
  );
}
