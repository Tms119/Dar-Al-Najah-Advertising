import Photo from './Photo';
import IntentLink from './IntentLink';
import Mock from './Mock';

/* `eager`: the card is in the first row, on screen when the page opens, so
   it loads first and skips the scroll-in animation (shows straight away). */
export default function ProductCard({ p, i = 0, eager = false }) {
  return (
    <IntentLink href={p.href ?? `/products/${p.id}`} className="p-card" data-reveal={eager ? undefined : true} style={{ '--d': `${(i % 4) * 70}ms`, '--c': p.color, '--t': p.tint }}>
      <div className={`p-card-media ${p.image ? 'has-photo' : ''}`}>
        {p.badge && <span className="p-badge">{p.badge}</span>}
        {p.image ? (
          <Photo src={p.image} alt={p.name} fill eager={eager} sizes="(max-width: 760px) 50vw, (max-width: 1180px) 33vw, 25vw" className="p-photo" />
        ) : (
          <Mock shape={p.shape} color={p.color} className="p-mock" title={p.name} />
        )}
        <span className="p-cta">View <b>↗</b></span>
      </div>
      <div className="p-card-body">
        <h3>{p.name}</h3>
        <span className="p-cat">{p.group}</span>
      </div>
    </IntentLink>
  );
}
