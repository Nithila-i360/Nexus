import React from 'react';
import { cn } from 'cn';

interface NexusLogoProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  subtitle?: string;
  badge?: string;
}

export function NexusLogo({
  size = 'md',
  showText = true,
  subtitle,
  badge,
  className,
  ...props
}: NexusLogoProps) {
  const iconSizes = {
    sm: 'size-8',
    md: 'size-16',
    lg: 'size-32',
    xl: 'size-64',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
    xl: 'text-2xl',
  };

  return (
    <div
      className={cn(
        'inline-flex select-none items-center gap-2 font-heading',
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'flex shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-primary via-primary/90 to-primary/75 text-primary-foreground shadow-sm ring-1 ring-primary/20 transition-transform duration-200 hover:scale-105',
          iconSizes[size],
        )}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="size-full p-1"
        >
          <path
            d="M8 8L16 5L24 8V16L16 27L8 16V8Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="opacity-40"
          />
          <path
            d="M10 20V12L22 20V12"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="10" cy="12" r="2" fill="currentColor" />
          <circle cx="22" cy="12" r="2" fill="currentColor" />
          <circle cx="10" cy="20" r="2" fill="currentColor" />
          <circle cx="22" cy="20" r="2" fill="currentColor" />
          <circle
            cx="16"
            cy="16"
            r="1.5"
            fill="currentColor"
            className="opacity-90"
          />
        </svg>
      </div>

      {showText && (
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'font-bold tracking-tight text-foreground',
                textSizes[size],
              )}
            >
              Nexus
            </span>

            {badge && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                {badge}
              </span>
            )}
          </div>

          {subtitle && (
            <span className="text-xs font-normal text-muted-foreground">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
