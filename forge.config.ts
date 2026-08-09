import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { VitePlugin } from '@electron-forge/plugin-vite';

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    // @ts-expect-error Forge's type omits Electron Packager's fileAssociations option.
    fileAssociations: [
      { ext: 'md', name: 'Markdown document', description: 'Markdown document' },
      { ext: 'markdown', name: 'Markdown document', description: 'Markdown document' },
    ],
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      authors: 'SoraWriter contributors',
      description: 'An open-source, local-first Markdown editor.',
    }),
    new MakerZIP({}, ['win32']),
    new MakerDeb({}),
    new MakerRpm({}),
  ],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'src/main.ts',
          config: 'vite.main.config.ts',
        },
        {
          entry: 'src/preload.ts',
          config: 'vite.preload.config.ts',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
  ],
};

export default config;
