// No APK o áudio é do serviço nativo; no navegador, do <audio>.
import { native } from './native.js';
import * as web from './player-web.js';
import * as app from './player-native.js';

export const { audio, player, current, init, playList, toggle, next, prev, jump, enqueue, dequeue,
  toggleShuffle, cycleRepeat, setVolume, seek } = native ? app : web;
