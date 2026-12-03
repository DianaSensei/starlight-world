import { DevtoolPlatform } from '@starlight/platform';
import { VillageRpg } from '@starlight/ui/VillageRpg';

/** DevTool loads the default export; DevtoolPlatform feeds the game the host's SDK. */
export default function Plugin() {
  return (
    <DevtoolPlatform>
      <VillageRpg />
    </DevtoolPlatform>
  );
}
