<script setup lang="ts">
import type { Settings } from './settings';

const settings = defineModel<Settings>({ required: true });
</script>

<template>
  <div class="settings">
    <label>Sounds <input v-model.number="settings.sfx" type="range" min="0" max="1" step="0.05" /></label>
    <label>Music <input v-model.number="settings.music" type="range" min="0" max="1" step="0.05" /></label>
    <label class="check"><input v-model="settings.calm" type="checkbox" /> Less motion and flashing</label>
  </div>
</template>
