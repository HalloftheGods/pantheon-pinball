<script setup lang="ts">
import { vFocus } from './focus';
import HowToPlay from './HowToPlay.vue';
import SettingsForm from './SettingsForm.vue';
import type { Settings } from './settings';

defineEmits<{ resume: []; quit: [] }>();
const settings = defineModel<Settings>('settings', { required: true });
</script>

<template>
  <section class="cover" aria-label="Paused">
    <div class="panel">
      <h2>Paused</h2>
      <div class="actions">
        <button v-focus class="play" @click="$emit('resume')">Resume</button>
        <button @click="$emit('quit')">End game</button>
      </div>
      <SettingsForm v-model="settings" />
      <HowToPlay />
    </div>
  </section>
</template>
