import { EyeOff } from 'lucide-react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { SettingList } from './setting-list';
import type { ConfigurationSnapshot } from '@/types/configuration';

/**
 * Everything the overview deliberately leaves out, behind one collapsed
 * disclosure: the full resolved key list with raw keys, descriptions and TTL
 * hints, the site-override summary, the withheld credentials and any key this
 * build does not recognise.
 *
 * Collapsed by default — a support agent opens it when a normal answer was
 * not enough, and it never dominates the page. It renders the same resolved
 * snapshot as the overview above it, so the two can never disagree.
 */
export function AdvancedConfigurationDetails({
  snapshot,
}: {
  snapshot: ConfigurationSnapshot;
}) {
  const hasContent =
    snapshot.settings.length > 0 ||
    snapshot.siteOverrides.length > 0 ||
    snapshot.restricted.length > 0 ||
    snapshot.unknownKeys.length > 0;
  if (!hasContent) return null;

  return (
    <Accordion type="single" collapsible className="border-t">
      <AccordionItem value="advanced" className="border-b-0">
        <AccordionTrigger className="text-xs font-medium text-muted-foreground hover:no-underline">
          <span className="flex items-center gap-2">
            Advanced configuration details
            <Badge variant="secondary" className="tabular-nums">
              {snapshot.settings.length} keys
            </Badge>
          </span>
        </AccordionTrigger>
        <AccordionContent className="space-y-5 pb-1">
          <p className="text-xs text-muted-foreground">
            Every configuration record that resolves for this scope, with the
            key the configuration service owns. The deepest scope with a record
            wins: gate over site over organisation over global.
          </p>

          <SettingList
            settings={snapshot.settings}
            level={snapshot.level}
            detailed
          />

          <SiteOverrides snapshot={snapshot} />
          <Withheld snapshot={snapshot} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

/** Organisation level only: evidence that an organisation value does not
 *  automatically apply to every site under it. */
function SiteOverrides({ snapshot }: { snapshot: ConfigurationSnapshot }) {
  if (snapshot.level !== 'organization' || !snapshot.siteOverrides.length)
    return null;

  return (
    <section className="space-y-1.5">
      <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Overridden by sites
      </h4>
      <p className="text-xs text-muted-foreground">
        These keys are set again at site scope somewhere under this
        organisation, so the organisation value above is not what every site
        uses.
      </p>
      <div className="divide-y">
        {snapshot.siteOverrides.map((override) => (
          <div
            key={override.key}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <div className="min-w-0">
              <span className="text-sm">{override.label}</span>{' '}
              <code className="font-mono text-[10px] text-muted-foreground">
                {override.key}
              </code>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {override.values.map((value) => (
                <Badge key={value} variant="secondary" className="font-mono">
                  {value}
                </Badge>
              ))}
              <Badge variant="outline" className="tabular-nums">
                {override.sites} {override.sites === 1 ? 'site' : 'sites'}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Withheld({ snapshot }: { snapshot: ConfigurationSnapshot }) {
  if (!snapshot.restricted.length && !snapshot.unknownKeys.length) return null;

  return (
    <section className="space-y-2">
      {snapshot.restricted.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <EyeOff className="size-3.5" />
            Withheld ({snapshot.restricted.length})
          </span>
          {snapshot.restricted.map((item, index) => (
            <Badge
              key={item.key ?? `withheld-${index}`}
              variant="secondary"
              className="text-muted-foreground"
            >
              {item.label}
            </Badge>
          ))}
        </div>
      )}
      {snapshot.unknownKeys.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Not catalogued ({snapshot.unknownKeys.length})
          </span>
          {snapshot.unknownKeys.map((key) => (
            <code
              key={key}
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
            >
              {key}
            </code>
          ))}
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">
        Credentials, tokens and values the service marks secure are removed on
        the server and never reach this page. Keys this build does not recognise
        are listed by name only; their values are not read.
      </p>
    </section>
  );
}
