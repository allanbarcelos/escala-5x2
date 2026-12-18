import { useServices } from '../../hooks/useServices.js';
import { formatDate } from '../../lib/format.js';
import { scrollToSection } from '../../lib/scroll.js';
import { fillTemplate } from '../../lib/template.js';
import Icon from '../ui/Icon.jsx';
import { faGithub } from '../ui/icons.js';
import BrandMark from './BrandMark.jsx';
import Container from './Container.jsx';
import { SECTIONS } from './navigation.js';

export default function SiteFooter() {
  const { meta, repositories } = useServices();
  const label = (id, vars) => fillTemplate(repositories.content.label(id), vars);
  const external = { target: '_blank', rel: 'noreferrer' };
  const heading = 'mb-3 mt-0 text-sm font-bold uppercase tracking-wide text-muted';
  const list = 'm-0 grid list-none gap-2 p-0';

  return (
    <footer className="mt-8 border-t border-line bg-surface py-10 no-print">
      <Container className="grid gap-8">
        <div className="grid gap-8 md:grid-cols-[2fr_1fr_1fr]">
          <div>
            <p className="m-0 flex items-center gap-2 text-lg font-extrabold"><BrandMark size={28} /> {meta.siteName}</p>
            <p className="mt-2 text-muted">{label('footerTagline')}</p>
            {meta.sisterSite && (
              <p className="m-0 text-sm text-muted">
                Veja também: <a href={meta.sisterSite.url} {...external}>{meta.sisterSite.name}</a>
              </p>
            )}
          </div>
          <nav aria-labelledby="footer-nav-title">
            <h2 id="footer-nav-title" className={heading}>{label('footerNavTitle')}</h2>
            <ul className={list}>
              {SECTIONS.map((s) => <li key={s.href}><a href={s.href} onClick={scrollToSection}>{label(s.label)}</a></li>)}
            </ul>
          </nav>
          <div>
            <h2 className={heading}>{label('footerProjectTitle')}</h2>
            <ul className={list}>
              <li><a href={meta.repository} {...external}>{label('footerRepository')}</a></li>
              <li><a href={`${meta.repository}/issues`} {...external}>{label('footerIssues')}</a></li>
              <li className="text-muted">{label('footerReview', { date: formatDate(meta.lastReview) })}</li>
            </ul>
          </div>
        </div>
        <p className="m-0 border-t border-line pt-6 text-sm text-muted">{repositories.content.footer()}</p>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>© {meta.lastReview.slice(0, 4)} {meta.siteName}</span>
          <span className="flex items-center gap-3">
            {label('footerDevelopedBy')} <a href={meta.developer.url} {...external}>{meta.developer.name}</a>
            <a className="text-xl text-ink hover:text-brand" href={meta.repository} {...external}>
              <Icon icon={faGithub} label={label('footerRepository')} />
            </a>
          </span>
        </div>
      </Container>
    </footer>
  );
}
