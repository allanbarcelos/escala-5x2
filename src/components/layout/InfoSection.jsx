import Container from './Container.jsx';

export default function InfoSection({ id, title, intro, children }) {
  return (
    <Container as="section" id={id} className="grid gap-5 py-12 no-print" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="m-0 text-2xl sm:text-3xl">{title}</h2>
      {intro && <p className="m-0 max-w-3xl text-muted">{intro}</p>}
      {children}
    </Container>
  );
}
