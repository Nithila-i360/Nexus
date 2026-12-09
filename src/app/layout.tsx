import type { Metadata } from 'next';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Roboto, IBM_Plex_Sans } from 'next/font/google';
import './globals.css';
import QueryProvider from '@/components/providers/query-provider';

const ibmPlexSans = IBM_Plex_Sans({
  variable: '--font-ibm-plex-sans',
  subsets: ['latin'],
});

const roboto = Roboto({ variable: '--font-roboto', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Nexus',
  description: 'Support Portal',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${ibmPlexSans.variable} ${roboto.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <QueryProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
