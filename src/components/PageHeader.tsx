import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  titleId?: string;
  subtitle?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  titleId,
  subtitle,
  actions,
  children,
  className = '',
}: PageHeaderProps) {
  const actionContent = actions ?? children;

  return (
    <div className={`page-heading ${className}`.trim()}>
      <div className="page-heading-main">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 id={titleId}>{title}</h1>
        {subtitle && <p className="subheading">{subtitle}</p>}
      </div>
      {actionContent && <div className="heading-actions">{actionContent}</div>}
    </div>
  );
}
