export function PageHeading({title, children, action}) {
  return <header className="page-heading">
    <div><h1>{title}</h1>{children && <p>{children}</p>}</div>
    {action}
  </header>;
}

export function Switcher({items, value, onChange, label}) {
  return <div className="switcher" role="group" aria-label={label}>
    {items.map(([id,name]) => <button type="button" key={id} aria-pressed={value === id}
      onClick={() => onChange(id)}>{name}</button>)}
  </div>;
}

export function Metrics({items}) {
  return <dl className="ledger-metrics">{items.map(([name,value]) =>
    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

export function Status({children}) {
  return <span className="ledger-state" data-state={children}>{children}</span>;
}
