import { Config } from '@remotion/cli/config';
import { browserExecutable } from './src/video/browser';
Config.setEntryPoint('src/video/index.ts');
Config.setVideoImageFormat('jpeg');
Config.setChromiumOpenGlRenderer('swangle');
Config.setBrowserExecutable(browserExecutable());
