import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import type { Pair } from '@/domain/pairs';

/** Fallback for a pair type we don't have a specialised quick look for yet. */
export function UnknownQuickLook({ pair }: { pair: Pair }) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">
        This device type does not support quick look.
      </p>
      <Accordion type="single" collapsible>
        <AccordionItem value="raw-details">
          <AccordionTrigger className="text-xs">Raw details</AccordionTrigger>
          <AccordionContent>
            <pre className="overflow-x-auto rounded-md bg-muted p-2 text-xs">
              {JSON.stringify(pair, null, 2)}
            </pre>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
