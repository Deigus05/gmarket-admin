import type { ReactNode } from 'react';
import { Plus, X } from 'lucide-react';

export function CatalogToolbar({
  title,
  count,
  addLabel,
  formOpen,
  onAdd,
  onCancel,
  extra,
}: {
  title: string;
  count?: number;
  addLabel: string;
  formOpen: boolean;
  onAdd: () => void;
  onCancel?: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className="gm-catalog-toolbar">
      <h4 className="gm-catalog-toolbar-title">
        {title}
        {typeof count === 'number' ? <span> ({count})</span> : null}
      </h4>
      <div className="gm-catalog-toolbar-actions">
        {extra}
        {formOpen ? (
          <button type="button" className="gm-catalog-cancel" onClick={onCancel}>
            <X size={11} /> Fechar formulário
          </button>
        ) : (
          <button type="button" className="gm-catalog-add" onClick={onAdd}>
            <Plus size={11} /> {addLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function CatalogGrid({ children }: { children: ReactNode }) {
  return <div className="gm-catalog-grid">{children}</div>;
}

export function CatalogCard({
  image,
  logo,
  title,
  subtitle,
  badges,
  actions,
  faded,
}: {
  image?: string | null;
  logo?: string | null;
  title: ReactNode;
  subtitle?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
  faded?: boolean;
}) {
  return (
    <article className={`gm-catalog-card${faded ? ' is-faded' : ''}${logo ? ' has-logo' : ''}`}>
      <div className="gm-catalog-card-cover">
        {image ? <img src={image} alt="" /> : <div className="gm-catalog-card-placeholder" />}
        {logo ? <img src={logo} alt="" className="gm-catalog-card-logo" /> : null}
      </div>
      <div className="gm-catalog-card-body">
        <div className="gm-catalog-card-title">{title}</div>
        {subtitle ? <div className="gm-catalog-card-sub">{subtitle}</div> : null}
        {badges ? <div className="gm-catalog-card-badges">{badges}</div> : null}
        {actions ? <div className="gm-catalog-card-actions">{actions}</div> : null}
      </div>
    </article>
  );
}

export function CatalogEmpty({ children }: { children: ReactNode }) {
  return <p className="gm-catalog-empty">{children}</p>;
}

export function CatalogBadge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'ok' | 'warn' | 'info' | 'danger' | 'purple';
}) {
  return <span className={`gm-catalog-badge tone-${tone}`}>{children}</span>;
}

export function CatalogChip({
  children,
  onClick,
  disabled,
  tone = 'info',
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'info' | 'ghost' | 'danger' | 'success';
  title?: string;
}) {
  return (
    <button
      type="button"
      className={`gm-catalog-chip tone-${tone}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}
