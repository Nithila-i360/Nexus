import { Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/utils';
import { featureState, settingSource } from '@/domain/configuration/resolve';
import { FeatureBadge, SourceBadge } from './status-badges';
import type {
  ConfigSetting,
  ConfigurationSnapshot,
} from '@/types/configuration';

/**
 * One resolved setting, rendered the same way wherever it appears.
 *
 * The row decides nothing about scope: `settingSource()` and
 * `featureState()` in the domain layer own that, so a value shown on the
 * organisation page and the same value shown on a site page always agree
 * about where it came from.
 *
 * `detailed` is the only difference between the compact overview lists and
 * the advanced section — it adds the raw key, the description and the
 * record's cache-TTL hint.
 */

function ValueChip({ setting }: { setting: ConfigSetting }) {
  const { effective, kind, state } = setting;

  if (!effective || state === 'missing')
    return <FeatureBadge state="not-configured" />;
  // A record exists but will not parse as its declared kind: a fault, which
  // is not the same as the setting being off.
  if (state === 'invalid') return <FeatureBadge state="unknown" />;

  // Only a boolean gets a status badge. `ACCESS_METHOD` is an enumerated
  // value, and printing "Enabled" for `internalIdentifier` would be a lie.
  if (kind === 'boolean') return <FeatureBadge state={featureState(setting)} />;

  return (
    <span className="max-w-64 truncate font-mono text-xs break-all">
      {kind === 'timestamp' ? formatDateTime(effective.value) : effective.value}
    </span>
  );
}

/** The one line that says why this value applies, beyond the source badge. */
function SourceNote({ setting }: { setting: ConfigSetting }) {
  const { effective, scopes } = setting;
  if (!effective) return null;

  const notes: string[] = [];
  const displaced = scopes.slice(1);

  if (displaced.length)
    notes.push(
      `Overrides ${displaced
        .map((value) => `${value.scope} ${value.value || 'empty'}`)
        .join(', ')}.`,
    );
  if (effective.records > 1)
    notes.push(
      `${effective.records} records share this scope; the most recently updated one is shown.`,
    );

  if (!notes.length) return null;
  return (
    <p className="mt-0.5 text-[11px] text-muted-foreground">
      {notes.join(' ')}
    </p>
  );
}

export function SettingRow({
  setting,
  level,
  detailed = false,
}: {
  setting: ConfigSetting;
  level: ConfigurationSnapshot['level'];
  detailed?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-medium">{setting.label}</span>
          {detailed && (
            // Labels are descriptive; the key is what the service owns.
            <code className="font-mono text-[10px] text-muted-foreground">
              {setting.key}
            </code>
          )}
        </div>
        {detailed && (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {setting.description}
          </p>
        )}
        {detailed && setting.note && (
          <p className="mt-1 flex items-start gap-1 text-[11px] text-amber-700 dark:text-amber-500">
            <Info className="mt-0.5 size-3 shrink-0" />
            <span>{setting.note}</span>
          </p>
        )}
        {detailed && <SourceNote setting={setting} />}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <ValueChip setting={setting} />
        <SourceBadge source={settingSource(setting, level)} />
        {detailed && setting.effective?.validity && (
          <span className="text-[10px] text-muted-foreground tabular-nums">
            TTL {setting.effective.validity}
          </span>
        )}
      </div>
    </div>
  );
}

export function SettingList({
  settings,
  level,
  detailed = false,
}: {
  settings: ConfigSetting[];
  level: ConfigurationSnapshot['level'];
  detailed?: boolean;
}) {
  if (!settings.length) return null;
  return (
    <div className="divide-y">
      {settings.map((setting) => (
        <SettingRow
          key={setting.key}
          setting={setting}
          level={level}
          detailed={detailed}
        />
      ))}
    </div>
  );
}

/** Used where a list would otherwise render nothing at all. */
export function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="py-3 text-xs text-muted-foreground">
      <Badge variant="outline" className="mr-2 border-dashed">
        None
      </Badge>
      {children}
    </p>
  );
}
