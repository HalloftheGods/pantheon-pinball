<script setup lang="ts">
import { ref } from 'vue';
import type { ScoreRow } from '@/game/scores';
import HowToPlay from './HowToPlay.vue';
import { vFocus } from './focus';
import ScoreList from './ScoreList.vue';
import SettingsForm from './SettingsForm.vue';
import type { Settings } from './settings';

defineProps<{ rows: ScoreRow[] }>();
defineEmits<{ play: [] }>();
const settings = defineModel<Settings>('settings', { required: true });

const tabs = ['How to play', 'Scores', 'Settings'] as const;
const open = ref<(typeof tabs)[number] | null>(null);
const toggle = (tab: (typeof tabs)[number]): void => {
  open.value = open.value === tab ? null : tab;
};
</script>

<template>
  <section class="title">
    <h1><span>Pantheon</span><small>Pinball</small></h1>
    <button v-focus class="play" @click="$emit('play')">Play</button>
    <nav>
      <button v-for="tab in tabs" :key="tab" :aria-expanded="open === tab" @click="toggle(tab)">{{ tab }}</button>
    </nav>
    <div v-if="open" class="panel">
      <HowToPlay v-if="open === 'How to play'" />
      <ScoreList v-if="open === 'Scores'" :rows />
      <SettingsForm v-if="open === 'Settings'" v-model="settings" />
    </div>
    <footer>A Hall of the Gods, Inc. game</footer>
  </section>
</template>
