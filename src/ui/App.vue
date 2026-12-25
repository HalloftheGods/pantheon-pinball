<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import { Game } from '@/game/game';
import { insertScore, isHighScore, loadScores, saveScores } from '@/game/scores';
import type { Phase } from '@/game/types';
import { bindControls } from '@/input/controls';
import GameOver from './GameOver.vue';
import PausePanel from './PausePanel.vue';
import { useSettings } from './settings';
import TitleMenu from './TitleMenu.vue';

const canvas = ref<HTMLCanvasElement | null>(null);
const game = shallowRef<Game | null>(null);
const phase = ref<Phase>('attract');
const isPaused = ref(false);
const failure = ref('');
const rows = ref(loadScores());
const result = ref({ score: 0, bestCombo: 0, canEnter: false });
const cleanups: (() => void)[] = [];

const settings = useSettings((s) => applySettings(s));
function applySettings(s: { sfx: number; music: number; calm: boolean }): void {
  if (!game.value) return;
  game.value.fx.calm = s.calm;
  game.value.setVolumes(s);
}

const setPaused = (value: boolean): void => {
  isPaused.value = value;
  game.value?.setPaused(value);
};
const togglePause = (): void => {
  const isPlaying = phase.value === 'live' || phase.value === 'ready' || phase.value === 'tally';
  if (isPlaying) setPaused(!isPaused.value);
};
const play = (): void => {
  if (result.value.canEnter) return;
  isPaused.value = false;
  game.value?.start();
};
const toMenu = (): void => {
  isPaused.value = false;
  game.value?.toAttract();
};
const saveName = (name: string): void => {
  rows.value = insertScore(rows.value, { name, score: result.value.score });
  saveScores(rows.value);
  result.value.canEnter = false;
};

function listen(target: EventTarget, type: string, handler: () => void): void {
  target.addEventListener(type, handler);
  cleanups.push(() => target.removeEventListener(type, handler));
}

function boot(element: HTMLCanvasElement): void {
  const created = new Game(element, {
    onPhase: (next, state) => {
      phase.value = next;
      if (next === 'over') result.value = { score: state.score, bestCombo: state.bestCombo, canEnter: isHighScore(rows.value, state.score) };
    },
  });
  game.value = created;
  applySettings(settings);
  cleanups.push(bindControls({ target: created, canvas: element, phase: () => phase.value, onPause: togglePause, onStart: play }));
  listen(window, 'resize', () => created.resize());
  listen(document, 'visibilitychange', () => {
    if (document.hidden && (phase.value === 'live' || phase.value === 'ready')) setPaused(true);
  });
  if (import.meta.env.DEV) Object.assign(window, { pinball: created });
}

onMounted(() => {
  try {
    boot(canvas.value!);
  } catch (error) {
    failure.value = error instanceof Error ? error.message : 'Unknown error';
  }
});
onBeforeUnmount(() => {
  cleanups.forEach((clean) => clean());
  game.value?.destroy();
});
</script>

<template>
  <canvas ref="canvas" aria-label="Pantheon Pinball table" />
  <p v-if="failure" class="failure">This game needs WebGL2, and this browser could not start it. ({{ failure }})</p>
  <template v-else>
    <TitleMenu v-if="phase === 'attract'" v-model:settings="settings" :rows @play="play" />
    <GameOver v-else-if="phase === 'over'" v-bind="result" :rows @again="play" @menu="toMenu" @save="saveName" />
    <button v-else-if="!isPaused" class="pause" aria-label="Pause" @click="togglePause"><i /><i /></button>
    <PausePanel v-if="isPaused" v-model:settings="settings" @resume="setPaused(false)" @quit="toMenu" />
  </template>
</template>
