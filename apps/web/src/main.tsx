import { createRoot } from 'react-dom/client';
import { createBrowserSdk, PlatformProvider } from '@starlight/platform';
import { VillageRpg } from '@starlight/ui/VillageRpg';

createRoot(document.getElementById('root')!).render(
  <PlatformProvider sdk={createBrowserSdk()}>
    <VillageRpg />
  </PlatformProvider>,
);
