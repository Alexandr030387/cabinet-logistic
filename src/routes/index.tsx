import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { DispatchDashboard } from '@/components/DispatchDashboard';
import { DEMO_DATE } from '@/lib/dispatchTypes';

export const Route = createFileRoute('/')({
  validateSearch: z.object({
    tab: z.string().default('dispatch').catch('dispatch'),
    role: z.string().default('scheduler').catch('scheduler'),
    installer: z.string().default('truck-1').catch('truck-1'),
    mobileTab: z.string().default('route').catch('route'),
    date: z.string().default(DEMO_DATE).catch(DEMO_DATE),
    q: z.string().default('').catch(''),
  }),
  head: () => ({
    meta: [
      { title: 'Cabinet Dispatch | Calgary Operations' },
      {
        name: 'description',
        content:
          'Coordinate-based cabinet installation scheduling, truck loads and field dispatch for Greater Calgary.',
      },
      { property: 'og:title', content: 'Cabinet Dispatch' },
      { property: 'og:description', content: 'One board. Ten trucks. A better day in the field.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Index,
});

function Index() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <DispatchDashboard
      search={search}
      updateSearch={(patch) => {
        void navigate({
          to: '.',
          search: (previous) => ({ ...previous, ...patch }),
          replace: true,
        });
      }}
    />
  );
}
